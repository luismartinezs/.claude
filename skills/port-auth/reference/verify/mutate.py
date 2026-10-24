"""Breaks each auth guard in turn and expects the suite to fail. Re-point M, TEST_COMMAND
(and test_counts if the runner is not vitest or bun test) at the target. It first runs the suite
unmutated and stops unless that passes with tests run. A mutant is `caught` only when tests ran
and at least one failed: a non-zero exit alone is not a catch, since a CLI usage error or a
database that is down also exits non-zero.

Any failing test counts, so each `caught` line names the tests that failed: a catch by a test
unrelated to the guard (a flaky one, or the environment) shows there. A mutant may end with an
`expect` string; the catch then needs a failing test whose name contains it, and any other
failure prints CAUGHT-BY-OTHER (an error). After the last mutant the suite runs unmutated once
more; if it no longer passes, the environment drifted during the run and the run is
INCONCLUSIVE (exit 3)."""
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
M = [
 ("apps/api/src/platform/http.ts", "if (!isAllowedOrigin(origin, isProduction, env.APP_ORIGIN)) {", "if (false) {", "origin guard disabled"),
 ("apps/api/src/domains/auth/api.ts", 'if (!statesMatch(expectedState, c.req.query("state")))', "if (false)", "state check disabled"),
 ("apps/api/src/domains/auth/google.ts", 'if (!claims.data.email_verified) return { rejected: "unverified_email" }', "", "email_verified ignored"),
 ("apps/api/src/domains/auth/google.ts", 'if (claims.data.aud !== clientId) return { rejected: "audience" }', "", "audience ignored"),
 ("apps/api/src/domains/auth/service.ts", ".delete(loginTokens)\n    .where(", ".update(loginTokens).set({ createdAt: new Date() })\n    .where(", "link reusable"),
 ("apps/api/src/domains/auth/service.ts", "values({ tokenHash: hashToken(token), accountId, expiresAt })", "values({ tokenHash: token, accountId, expiresAt })", "session stored raw"),
 ("apps/api/src/domains/auth/api.ts", "  if (previous) await destroySession(previous)\n", "", "no session replacement"),
 ("apps/api/src/domains/auth/api.ts", "  if (token) await destroySession(token)\n  clearSessionCookie(c)", "  clearSessionCookie(c)", "signout only clears cookie"),
 ("apps/api/src/domains/auth/api.ts", "AUTH_LIMITS.emailRequestPerAddress)) {", "{ limit: 1000, windowSeconds: 1 })) {", "per-address limit disabled"),
 ("apps/api/src/app.ts", 'app.use("/api/*", requireSameOrigin)', 'app.use("/api/*", (await import("hono/cors")).cors({ origin: (o) => o, credentials: true }))', "reflective CORS reintroduced"),
 ("apps/api/src/domains/auth/api.ts", 'const email = body.success ? await consumeLoginToken(body.data.token) : null', 'const email = body.success ? await consumeLoginToken(body.data.token) : "attacker@example.com"', "bad token accepted"),
 ("apps/api/src/platform/http.ts", "  if (cloudflare) return cloudflare\n", "", "client IP taken from the local proxy hop behind the tunnel"),
 ("apps/api/src/domains/auth/api.ts", 'sameSite: "Lax", path: "/", maxAge: 600', 'sameSite: "Lax", path: "/api/auth/google", maxAge: 600', "OAuth cookies not host-wide (no __Host-)"),
 ("apps/api/src/domains/auth/session-cookie.ts", "(production ? `__Host-${name}` : name)", "name", "__Host- prefix dropped"),
]

TEST_COMMAND = ["pnpm", "exec", "vitest", "run", "apps/api"]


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


# A suite that fails or runs nothing unmutated would report every mutant caught.
verdict, tail, _ = run_suite(180)
if verdict != "passed":
    sys.exit(f"baseline {verdict} unmutated, so no mutant can be judged; fix the suite or TEST_COMMAND first:\n{tail}")
print("baseline passes")
bad = 0
for path, old, new, label, *expect in M:
    orig = open(path).read()
    if orig.count(old) != 1:
        print("SKIP (pattern):", label); bad += 1; continue
    try:
        open(path, "w").write(orig.replace(old, new))
        verdict, tail, failures = run_suite(180)
    finally:
        open(path, "w").write(orig)
        if open(path).read() != orig:
            sys.exit(f"could not restore {path}: it is left mutated, restore it with git")
    if verdict == "failed" and expect and not any(expect[0] in name for name in failures):
        print(f"CAUGHT-BY-OTHER: {label} (expected a failing test matching {expect[0]!r}; failed: {named(failures)})", flush=True); bad += 1
    elif verdict == "failed":
        print(f"caught:   {label} (by: {named(failures)})", flush=True)
    elif verdict == "passed":
        print("SURVIVED: " + label, flush=True); bad += 1
    else:
        # Tests did not run, or exited non-zero with none failing: proves nothing either way.
        print(f"ERROR:    {label} (no test failed; rewrite the mutant or fix the run)\n{tail}", flush=True); bad += 1
# A suite that no longer passes unmutated means the environment drifted (a database gone, a flaky
# test) during the run, so a `caught` above may be the drift and not the mutant.
verdict, tail, failures = run_suite(180)
if verdict != "passed":
    print(f"INCONCLUSIVE: the unmutated suite no longer passes after the last mutant (run {verdict}; failed: {named(failures)}), so the environment drifted and no line above can be trusted:\n{tail}", flush=True)
    sys.exit(3)
sys.exit(1 if bad else 0)
