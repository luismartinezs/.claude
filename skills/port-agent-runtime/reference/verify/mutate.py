#!/usr/bin/env python3
"""Break each guard the agent runtime depends on and prove a test goes red.

A ported test file that still passes with a guard removed did not port the guard, it ported a
description of one. Run this AFTER the tests are green, from the target repository root.

Edit PATHS to where the port actually put each file, and TEST_COMMAND to how the target runs its
unit tests. Anything printed as SURVIVED is a guard with no test behind it.

It first runs the suite unmutated and stops unless that passes with tests run. A mutation counts
as caught only when tests ran and at least one failed, read from the runner's summary
(test_counts: vitest and bun test). A non-zero exit alone is not a catch: a CLI usage error or a
database that is down also exits non-zero, and once made every mutation "caught" with no test run.

Any failing test counts, so each `caught` line names the tests that failed: a catch by a test
unrelated to the guard (a flaky one, or the environment) shows there. A mutation may end with an
`expect` string; the catch then needs a failing test whose name contains it, and any other
failure prints CAUGHT-BY-OTHER (an error). After the last mutation the suite runs unmutated once
more; if it no longer passes, the environment drifted during the run and the run is
INCONCLUSIVE (exit 3).
"""
import os, re, signal, subprocess, sys


def run_tests(command, timeout, **kwargs):
    """subprocess.run with capture_output, but the test command gets its own process group and the
    whole group is killed on a timeout, Ctrl-C or SIGTERM. Killing only the direct child (pnpm,
    bun run, bash) leaves the test workers running against the database into the next mutant."""
    with subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          start_new_session=True, **kwargs) as process:
        try:
            stdout, stderr = process.communicate(timeout=timeout)
        except BaseException:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
            raise
    return subprocess.CompletedProcess(command, process.returncode, stdout, stderr)


def exit_on_signal(signum, _frame):
    # SIGTERM / SIGHUP (a `timeout`, a closed terminal, an agent stopping the run) would otherwise
    # end Python without running `finally`, leaving the mutated file in the working tree.
    sys.exit(128 + signum)


for _signal in (signal.SIGTERM, signal.SIGHUP):
    signal.signal(_signal, exit_on_signal)

PATHS = {
    "invocation":  "apps/api/src/platform/agent/invocation.ts",
    "output":      "apps/api/src/platform/agent/output.ts",
    "availability":"apps/api/src/platform/agent/availability.ts",
    "run":         "apps/api/src/platform/agent/run.ts",
    "adapter":     "apps/api/src/platform/agent/process-adapter.ts",
    "contract":    "packages/contracts/src/agent.ts",
}
TEST_COMMAND = ["pnpm", "exec", "vitest", "run", "apps/api", "packages/contracts"]

# (file key, exact text to replace, replacement, what it breaks, which invariant)
MUTATIONS = [
    ("invocation",
     "const selection: AgentSelection = validateAgentSelection(selectionInput);",
     "const selection = selectionInput as AgentSelection;",
     "an unvalidated model string reaches argv", 9),
    ("invocation",
     "...claudeToolArgs(tools),",
     "",
     "Claude Code runs with every tool enabled", 6),
    ("invocation",
     "'--strict-mcp-config',",
     "",
     "the machine's own MCP servers are inherited", 7),
    ("invocation",
     "'--settings', '{\"disableAllHooks\":true}',",
     "",
     "the operator's hooks run inside a server request", 7),
    ("invocation",
     "'--ignore-user-config',",
     "",
     "Codex reads the machine's user config", 7),
    ("invocation",
     "'-c', 'approval_policy=\"never\"',",
     "",
     "a request can block on an approval prompt nobody answers", 6),
    ("adapter",
     "detached: true,",
     "detached: false,",
     "a cancel leaves the tool's children running", 3),
    ("adapter",
     "env: authenticationEnvironment(),",
     "env: process.env,",
     "the CLI can read the database URL and every API key", 2),
    ("adapter",
     "if (execution?.workingDirectory !== 'isolated-temporary-directory' || execution?.environment !== 'authentication-only') {",
     "if (false) {",
     "a caller can run the CLI in the repository", 1),
    ("adapter",
     "if (stdout.length > maximumOutputBytes) {",
     "if (false) {",
     "a runaway CLI grows the API process without limit", 4),
    ("adapter",
     "await rm(directory, { recursive: true, force: true });",
     "void directory;",
     "temporary directories and their contents accumulate", 1),
    ("availability",
     "  /is not installed or not on PATH/i,",
     "  /./,",
     "every failure counts as unavailable, so bad answers fall back", 10),
    ("output",
     "  if (!frames.some(frame => frame.type === 'turn.completed') || !messages.length) {",
     "  if (false) {",
     "half an answer from an interrupted turn is used as the answer", 13),
    ("output",
     "    return stdout.trim().length > 0;",
     "    return false;",
     "unparseable output is assumed to be no work, so work runs twice", 11),
    ("run",
     "  if (first.state !== 'failed' || first.didWork || !runtimeUnavailable(first.error)) return first;",
     "  if (first.state !== 'failed') return first;",
     "any failure falls back, including one that already did work", 10),
    ("run",
     "  if (!Number.isFinite(task.timeoutMs) || task.timeoutMs <= 0) {",
     "  if (false) {",
     "a task with no timeout can hang a request forever", 12),
    ("contract",
     "      const missing = labels[field].filter(label => !order[field].includes(label));",
     "      const missing: string[] = [];",
     "a label missing from the capability order is accepted, so it sorts weakest", 8),
    ("contract",
     "  if (new Set(contract.fallbackOrder).size !== contract.fallbackOrder.length) {",
     "  if (false) {",
     "a runtime repeated in the fallback order is accepted", 8),
]

def test_counts(output):
    """(tests run, tests failed) from the runner's own summary, or None when it printed none.

    Reads vitest (`Tests  1 failed | 41 passed (42)`) and bun test (` 41 pass` / ` 1 fail`);
    re-point this too if the target runs something else. A command that dies before running a
    test (a CLI usage error, a database that is down, a file that no longer parses) prints no
    summary, and its non-zero exit is not a catch.
    """
    text = re.sub(r"\x1b\[[0-9;]*m", "", output.decode(errors="replace"))
    lines = re.findall(r"^\s*Tests\s+(.+)$", text, re.M)  # vitest
    if lines:
        count = lambda word: sum(int(n) for n in re.findall(rf"(\d+) {word}\b", lines[-1]))
        return count("passed") + count("failed"), count("failed")
    passed = re.findall(r"^\s*(\d+) pass$", text, re.M)  # bun test
    if passed or re.search(r"^\s*\d+ fail$", text, re.M):
        # Count `(fail)` lines, not `N fail`: bun adds a file that failed to load to `N fail`.
        failed = len(re.findall(r"^\(fail\) ", text, re.M))
        return int((passed or ["0"])[-1]) + failed, failed
    return None


def failing_tests(output):
    """Names of the failed tests: vitest's `FAIL  file > test` and bun's `(fail) test [2ms]` lines."""
    text = re.sub(r"\x1b\[[0-9;]*m", "", output.decode(errors="replace"))
    names = re.findall(r"^ FAIL  (.+?)\s*$", text, re.M)  # vitest
    names += re.findall(r"^\(fail\) (.+?)(?: \[[\d.]+m?s\])?\s*$", text, re.M)  # bun test
    return list(dict.fromkeys(names))


def named(failures):
    """The failed tests, for a verdict line."""
    if not failures:
        return "no test names in the output"
    return ", ".join(failures[:5]) + (f" and {len(failures) - 5} more" if len(failures) > 5 else "")


def run_suite(timeout):
    """'passed', 'failed' (tests ran and at least one failed) or 'error' (anything else), with the
    output's tail and the names of the failed tests."""
    try:
        result = run_tests(TEST_COMMAND, timeout)
    except subprocess.TimeoutExpired:
        return "error", f"timed out after {timeout}s", []
    output = result.stdout + result.stderr
    tail = "\n".join(output.decode(errors="replace").strip().splitlines()[-15:])
    counts, failures = test_counts(output), failing_tests(output)
    if counts is None or counts[0] == 0:
        return "error", tail, failures
    if counts[1]:
        # A run that exits 0 is no catch, whatever a test printed that looks like a summary.
        return ("failed" if result.returncode else "error"), tail, failures
    return ("passed" if result.returncode == 0 else "error"), tail, failures

def main() -> int:
    # A suite that fails or runs nothing unmutated would report every mutation caught.
    verdict, tail, _ = run_suite(600)
    if verdict != "passed":
        print(f"baseline {verdict} unmutated, so no mutation can be judged; fix the suite or TEST_COMMAND first:\n{tail}")
        return 2
    print("baseline passes")
    survived, errors = [], []
    for key, old, new, label, invariant, *expect in MUTATIONS:
        path = PATHS[key]
        try:
            original = open(path).read()
        except OSError as error:
            print(f"SKIP (no file {path}): {label}"); errors.append((invariant, label)); continue
        if original.count(old) != 1:
            print(f"SKIP (pattern not unique in {path}): {label}")
            errors.append((invariant, label))
            continue
        try:
            open(path, "w").write(original.replace(old, new))
            verdict, tail, failures = run_suite(600)
        finally:
            open(path, "w").write(original)
            if open(path).read() != original:
                sys.exit(f"could not restore {path}: it is left mutated, restore it with git")
        if verdict == "failed" and expect and not any(expect[0] in name for name in failures):
            print(f"CAUGHT-BY-OTHER [inv {invariant}]: {label} (expected a failing test matching {expect[0]!r}; failed: {named(failures)})")
            errors.append((invariant, label))
        elif verdict == "failed":
            print(f"caught   [inv {invariant}]: {label} (by: {named(failures)})")
        elif verdict == "passed":
            print(f"SURVIVED [inv {invariant}]: {label}")
            survived.append((invariant, label))
        else:
            # The tests did not run, or exited non-zero with none failing: that proves nothing.
            print(f"ERROR    [inv {invariant}]: {label} (no test failed; rewrite the mutation or fix the run)\n{tail}")
            errors.append((invariant, label))
    print()
    if survived:
        print(f"{len(survived)} guard(s) have no test behind them:")
        for invariant, label in survived:
            print(f"  invariant {invariant}: {label}")
    if errors:
        print(f"{len(errors)} mutation(s) proved nothing (skipped, no test failed, or caught by another test):")
        for invariant, label in errors:
            print(f"  invariant {invariant}: {label}")
    # A suite that no longer passes unmutated means the environment drifted (a database gone, a
    # flaky test) during the run, so a `caught` above may be the drift and not the mutation.
    verdict, tail, failures = run_suite(600)
    if verdict != "passed":
        print(f"INCONCLUSIVE: the unmutated suite no longer passes after the last mutation (run {verdict}; failed: {named(failures)}), so the environment drifted and no line above can be trusted:\n{tail}")
        return 3
    if survived or errors:
        return 1
    print("Every mutation was caught.")
    return 0

if __name__ == "__main__":
    sys.exit(main())
