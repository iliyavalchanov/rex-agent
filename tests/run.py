"""Run all tests in several processes: python3 tests/run.py [PROCESSES]. Most tests wait more than they compute."""
import os
import subprocess
import sys
import tempfile
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))


def flat(suite):
    for test in suite:
        if isinstance(test, unittest.TestSuite):
            yield from flat(test)
        else:
            yield test


class Shared(unittest.TestSuite):
    """All tests, in the same order in each process. A process takes the next test that no other one took, so all end at about the same time."""
    _cleanup = False

    def __init__(self, tests, taken):
        super().__init__(tests)
        self.taken = taken

    def __iter__(self):
        for number, test in enumerate(self._tests):
            try:
                os.close(os.open(os.path.join(self.taken, str(number)), os.O_CREAT | os.O_EXCL))
            except FileExistsError:
                continue
            yield test


def part(taken):
    tests = sorted(flat(unittest.defaultTestLoader.discover(HERE)), key=lambda test: test.id())
    result = unittest.TextTestRunner(verbosity=2).run(Shared(tests, taken))
    print("PART %d of %d" % (result.testsRun, len(tests)))
    return 0 if result.wasSuccessful() else 1


def main(count):
    begun, runs = time.time(), []
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) if sys.version_info >= (3, 10) else tempfile.TemporaryDirectory() as folder:
        taken = os.path.join(folder, "taken")
        os.makedirs(taken)
        for number in range(count):
            own = os.path.join(folder, str(number))
            os.makedirs(own)
            log = open(os.path.join(folder, "%d.log" % number), "w+")
            runs.append((subprocess.Popen([sys.executable, os.path.abspath(__file__), "--part", taken], stdout=log,
                                          stderr=subprocess.STDOUT, env=dict(os.environ, TMPDIR=own, PYTHONDONTWRITEBYTECODE="1")), log))
        ran, total, failed = 0, None, False
        for process, log in runs:
            failed = process.wait() != 0 or failed
            log.seek(0)
            text = log.read()
            log.close()
            last = text.strip().splitlines()[-1:] or [""]
            if last[0].startswith("PART "):
                ran, total = ran + int(last[0].split()[1]), int(last[0].split()[3])
            if process.returncode or "-v" in sys.argv:
                print(text)
    failed = failed or not total or ran != total
    print("%s: %d of %s tests ran in %d seconds, in %d processes." % ("FAILED" if failed else "OK", ran, total, time.time() - begun, count))
    return 1 if failed else 0


if __name__ == "__main__":
    if sys.argv[1:2] == ["--part"]:
        sys.exit(part(sys.argv[2]))
    sys.exit(main(next((int(a) for a in sys.argv[1:] if a.isdigit()), min(12, max(6, os.cpu_count() or 6)))))
