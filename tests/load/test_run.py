import json
import subprocess
import sys
import unittest
from unittest.mock import patch

import run


class MemoryGuardTest(unittest.TestCase):
    def test_start_requires_reserve_for_all_workers(self):
        services = {"base": {"mem_limit": str(1472 << 20)},
                    "bot-worker": {"mem_limit": str(64 << 20)}}
        with patch("run.subprocess.check_output", return_value=json.dumps({"services": services})), \
             patch("run.available_mib", return_value=3647), patch("run.guarded") as start:
            with self.assertRaisesRegex(run.MemoryGuardError, "3648 MiB"):
                run.run([], 2)
            start.assert_not_called()

    def test_low_memory_interrupts_a_running_command(self):
        with patch("run.available_mib", side_effect=[1536, 1535]), \
             patch("run.subprocess.Popen", wraps=subprocess.Popen) as launch:
            with self.assertRaisesRegex(run.MemoryGuardError, "1535 MiB"):
                run.guarded([sys.executable, "-c", "import time; time.sleep(5)"])
            launch.assert_called_once()

    def test_shutdown_skips_diagnostics_and_targets_only_test_project(self):
        config = json.dumps({"services": {"runner": {"mem_limit": str(384 << 20)}}})
        with patch("run.subprocess.check_output", side_effect=[config, "true true true true"]), \
             patch("run.available_mib", return_value=4096), \
             patch("run.guarded", side_effect=[None, None, run.MemoryGuardError()]), \
             patch("run.subprocess.run") as commands:
            with self.assertRaises(run.MemoryGuardError):
                run.run(["-continue"], 1)
            stop, down = commands.call_args_list
            self.assertEqual(stop.args[0], ["docker", "stop", "-t", "0", run.RUNNER])
            self.assertEqual(down.args[0][:len(run.COMPOSE)], run.COMPOSE)
            self.assertIn("down", down.args[0])
            self.assertEqual(down.args[0][-2:], ["--timeout", "0"])

    def test_missing_metric_stops_test(self):
        with patch("run.Path.read_text", return_value="MemFree: 2000 kB"):
            with self.assertRaises(run.MemoryGuardError):
                run.available_mib()


if __name__ == "__main__":
    unittest.main()
