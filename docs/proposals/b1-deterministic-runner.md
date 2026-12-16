# Proposal B1: a deterministic runner without the AI agent

## Problem
The only complete test runner is the AI agent described in AGENTS.md. It creates preconditions, fills `{{...}}` variables, runs the SOQL, judges every assertion, retries and writes the session JSON, and it asks Continue/Re-run/Stop after each test. Results depend on the agent's behavior, it cannot run unattended, and an admin without the agent cannot run the suite at all. The shell runners (`bin/run-tests.sh`, `bin/run-single-test.sh`) can report false PASS and are now blocked unless `ALLOW_UNSAFE_SHELL_RUNNER=1`.

## Options
1. **Node `run-suite.js`** (CommonJS, like the rest): reads test JSON, runs the org preflight, creates preconditions with `sf data create record`, generates one timestamp per test, calls `smtp-sender.js --timestamp`, polls with `sf data query --json`, evaluates assertions with a pure `evaluate-assertions.js` (all 10 operators, `recordCount`, relationship paths), writes the session JSON that `report-generator.js` already reads. Vitest covers variable substitution, operators and the polling loop (with an injected query function).
2. Keep the agent and only harden its instructions. Cheapest, but nothing changes for admins without the agent.
3. Port the shell runners. Rejected: bash is the worst place for operator logic and it duplicates option 1.

## Recommendation
Option 1, built in this order: pure assertion evaluator and variable substitution (with tests), then preconditions, then the poller and session JSON, then `--json-lines` output so a later app can show progress. Keep the agent as the friendly front end: it calls the runner and explains results. Negative tests ("no Case") should wait a fixed long window or poll a later control email, so slow mail cannot give a false PASS. Delete the shell runners once it works.

## Effort
About 8 to 12 working days including tests. The evaluator and preflight are already separable, which is the smallest useful first slice (2 to 3 days).

## Decision needed
Go or no go on option 1, and whether the agent stays as the front end.
