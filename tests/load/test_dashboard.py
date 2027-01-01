from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import dashboard


class ReportsTest(unittest.TestCase):
    def test_only_regular_jsonl_files_are_listed(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(dashboard, "REPORTS", Path(tmp)):
            directory = Path(tmp)
            (directory / "report.jsonl").write_text("{}")
            (directory / "ignore.txt").touch()
            (directory / "folder.jsonl").mkdir()
            (directory / "link.jsonl").symlink_to(directory / "report.jsonl")
            self.assertEqual([f["name"] for f in dashboard.reports()], ["report.jsonl"])

    def test_stdout_matches_snapshot_even_on_interrupt(self):
        script = """
import run, sys
from pathlib import Path
run.REPORTS = Path(sys.argv[1])
run.available_mib = lambda: 4096
try:
    run.guarded([sys.executable, "-c", "print('{}'); exit(1)"], report=True)
except run.subprocess.CalledProcessError:
    sys.exit(1)
"""
        with tempfile.TemporaryDirectory() as tmp:
            result = subprocess.run([sys.executable, "-B", "-c", script, tmp],
                                    cwd=Path(__file__).parent, capture_output=True)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(result.stdout, b"{}\n")
            self.assertEqual(next(Path(tmp).glob("*.jsonl")).read_bytes(), result.stdout)
