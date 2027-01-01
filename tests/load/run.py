"""Run a disposable chat load test with a host-side memory watchdog."""
import fcntl
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import time

START_RESERVE = 2048
STOP_AT = 1536
PROJECT = f"social-load-{int(time.time())}-{os.getpid()}"
COMPOSE = ["docker", "compose", "-p", PROJECT, "-f", "compose.yaml"]
RUNNER = PROJECT + "-generator"
REPORTS = Path(__file__).resolve().parents[2] / "storage" / "load-tests"


class MemoryGuardError(Exception):
    pass


def available_mib():
    try:
        for line in Path("/proc/meminfo").read_text().splitlines():
            if line.startswith("MemAvailable:"):
                return int(line.split()[1]) // 1024
    except (OSError, ValueError, IndexError) as error:
        raise MemoryGuardError("Cannot read MemAvailable") from error
    raise MemoryGuardError("Missing MemAvailable in /proc/meminfo")


def check_memory(minimum):
    available = available_mib()
    if available < minimum:
        raise MemoryGuardError(f"{available} MiB available, need at least {minimum} MiB")


def guarded(args, *, report=False):
    if not report:
        return execute(args, sys.stderr)
    REPORTS.mkdir(parents=True, exist_ok=True)
    path = REPORTS / f"{PROJECT}.jsonl"
    print(f"Report {path}", file=sys.stderr)
    # Keep stdout compatible with pipes and flush each stage to the dashboard.
    with subprocess.Popen(["tee", str(path)], stdin=subprocess.PIPE) as tee:
        execute(args, tee.stdin)
    if tee.returncode:
        raise RuntimeError("Could not save report")


def execute(args, output):
    check_memory(STOP_AT)
    # Interrupt the entire Docker CLI process group, including Compose and Buildx.
    proc = subprocess.Popen(args, start_new_session=True, stdout=output)
    try:
        while proc.poll() is None:
            try:
                proc.wait(timeout=1)
            except subprocess.TimeoutExpired:
                check_memory(STOP_AT)
        if proc.returncode:
            raise subprocess.CalledProcessError(proc.returncode, args)
    finally:
        if proc.poll() is None:
            os.killpg(proc.pid, signal.SIGTERM)
            try:
                proc.wait(timeout=2)
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid, signal.SIGKILL)
                proc.wait()


def run(args, workers):
    config = json.loads(subprocess.check_output(
        COMPOSE + ["--profile", "run", "config", "--format", "json"]))
    services = config["services"]
    budget = sum(int(s["mem_limit"]) * (workers if name == "bot-worker" else 1)
                 for name, s in services.items()) // (1024 * 1024)
    check_memory(budget + START_RESERVE)
    limits = subprocess.check_output([
        "docker", "info", "--format",
        "{{.MemoryLimit}} {{.SwapLimit}} {{.CPUCfsQuota}} {{.PidsLimit}}"], text=True)
    if limits.strip() != "true true true true":
        raise RuntimeError("Docker must support CPU, memory, swap and PID limits")

    print(f"Test project {PROJECT}, memory budget {budget} MiB", file=sys.stderr)
    emergency = False
    completed = False
    try:
        guarded(COMPOSE + ["--parallel", "1", "--profile", "run", "build"])
        check_memory(budget + START_RESERVE)
        guarded(COMPOSE + ["up", "-d", "--no-build", "--scale", f"bot-worker={workers}"])
        guarded(COMPOSE + ["run", "--rm", "--no-deps", "-T", "--name", RUNNER,
                           "runner", *args], report=True)
        completed = True
    except (MemoryGuardError, KeyboardInterrupt):
        emergency = True
        raise
    finally:
        if emergency:
            # One-off containers can outlive a disconnected Compose client.
            subprocess.run(["docker", "stop", "-t", "0", RUNNER],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        else:
            subprocess.run(COMPOSE + ["ps", "-a"], stdout=sys.stderr)
            if not completed or os.getenv("SHOW_LOGS") == "1":
                subprocess.run(COMPOSE + ["logs", "--tail", "8"], stdout=sys.stderr)
        subprocess.run(COMPOSE + ["--profile", "run", "down", "--rmi", "local", "-v",
                                  "--timeout", "0" if emergency else "5"],
                       stdout=sys.stderr, check=True)


def interrupt(signum, frame):
    raise KeyboardInterrupt


def main():
    workers = os.environ.get("WORKERS") or "1"
    if workers not in ("1", "2", "3", "4"):
        print("WORKERS must be between 1 and 4", file=sys.stderr)
        return 2
    os.environ["WORKERS"] = workers
    lock = os.open(".", os.O_RDONLY)
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("Another load test is running", file=sys.stderr)
        return 1
    signal.signal(signal.SIGTERM, interrupt)
    try:
        run(sys.argv[1:], int(workers))
    except MemoryGuardError as error:
        print(f"Memory guard stopped the test: {error}", file=sys.stderr)
        return 3
    except KeyboardInterrupt:
        return 130
    except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
