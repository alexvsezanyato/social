"""Local read-only browser for the load test reports."""
import argparse
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parents[1] / "public"
REPORTS = HERE.parents[1] / "storage" / "load-tests"
MAX_BYTES = 8 * 1024 * 1024
ASSETS = {
    "/": (HERE / "ui/index.html", "text/html"),
    "/app.js": (HERE / "ui/app.js", "text/javascript"),
    "/style.css": (HERE / "ui/style.css", "text/css"),
    "/css/theme.css": (PUBLIC / "css/theme.css", "text/css"),
    "/css/fonts.css": (PUBLIC / "css/fonts.css", "text/css"),
}
for font in (PUBLIC / "fonts").glob("Roboto-*.ttf"):
    ASSETS["/fonts/" + font.name] = (font, "font/ttf")


def reports():
    for path in REPORTS.glob("*.jsonl"):
        if not path.is_symlink() and path.is_file():
            stat = path.stat()
            yield dict(name=path.name, modified=stat.st_mtime_ns // 1000000, size=stat.st_size)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host") not in self.server.hosts:
            return self.send_error(403)
        url = unquote(urlsplit(self.path).path)
        try:
            if url == "/reports":
                files = sorted(reports(), key=lambda f: f["modified"], reverse=True)
                body, mime = json.dumps(files).encode(), "application/json"
            elif url.startswith("/reports/"):
                name = url[len("/reports/"):]
                if Path(name).name != name or not name.endswith(".jsonl"):
                    return self.send_error(404)
                path = REPORTS / name
                if path.is_symlink() or not path.is_file():
                    return self.send_error(404)
                with path.open("rb") as source:
                    body = source.read(MAX_BYTES + 1)
                if len(body) > MAX_BYTES:
                    return self.send_error(413)
                mime = "text/plain"
            elif url in ASSETS:
                path, mime = ASSETS[url]
                body = path.read_bytes()
            else:
                return self.send_error(404)
        except (OSError, ValueError):
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Content-Type", mime + ("; charset=utf-8" if mime.startswith("text/") else ""))
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(body)

    def log_request(self, code="-", size="-"):
        if int(code) >= 400:
            super().log_request(code, size)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    with ThreadingHTTPServer(("127.0.0.1", parser.parse_args().port), Handler) as server:
        server.hosts = {f"{host}:{server.server_port}" for host in ("127.0.0.1", "localhost")}
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
