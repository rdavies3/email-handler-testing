# Report output improvements: per-test blocks, multi-Case links, body-size poll window

The test report, session JSON schema and AGENTS.md recording rules are changed together. The PDF now renders one block per test: title and status, a plain-language description, then Case links (PASS) or Expected/Actual/Details (FAIL/ERROR). Sessions record every Case in `cases[]` and structured `failure` fields. A new optional `timing.bodySizePollWindow` (default 300s) extends polling for body-size tests 30-35. Landscape letter is kept and the notes truncation is gone because all text wraps. No commits were made.

Watch for: the extended poll window is enforced only by AGENTS.md wording (no script reads it), so the agent must follow the text (confirmed, matches how the other timing values work). An unknown `--links` value silently falls back to "all" (confirmed, minor).

**Verdict**: APPROVED

## High-level view

The report generator replaces the table with stacked per-test blocks. Case links default to all and `--links first` or `{ links: 'first' }` limits to the first, which matches the previous behaviour. Old session files with only `caseId`/`caseNumber`/`note` still render through normalizers. Descriptions come from the session `summary` override, then the new `plainSummary` in each test case file, then `name`.

AGENTS.md Step 3.6 now tells the agent to record cases and failure fields as each test runs, and Step 4.2 and the README PDF Reports section document the same schema and flag, so the three stay aligned.

The body-size window is added to schema, template, loader validation (number >= 30) and default resolution (300 when absent) with the external config untouched. README, AGENTS.md and the steering default list mention it.

<details>
<summary>Issues (2)</summary>

1. **Silent fallback on bad `--links` value** (confirmed, minor) — `--links frist` renders all links with no warning. Optionally reject values other than all/first.
2. **Poll window not code-enforced** (confirmed, informational) — `bodySizePollWindow` and the tests 30-35 mapping live only in AGENTS.md instructions. Acceptable given the agent-driven design; no action required.

</details>

<details>
<summary>Details</summary>

## Failure blocks omit Case links by design

Per decision 2, FAIL/ERROR blocks show no Case links, so a reviewer must read Case numbers out of `failure.details`. AGENTS.md Step 4.2 tells the agent to put them there, and the change log raises it as an open point. `cases` is still recorded in the JSON.

## Legacy compatibility

`normalizeCases` maps a single `caseId`/`caseNumber` into a one-entry list. `normalizeFailure` uses a legacy `note` as details. The coder's recorded run of the old-format session file produced a PDF with all notes and case numbers present.

## Test coverage

The change log records `src/report-generator.test.js` (11 tests) and config-loader tests, with the full suite at 325 passing (not re-run). Covered: link URIs, limited mode, legacy files, landscape MediaBox, pagination. Not tested: a real end-to-end agent run recording `failure` fields, since that depends on the instructions being followed.

</details>

<details>
<summary>File map</summary>

- src/report-generator.js: per-test blocks, `--links`, normalizers
- src/report-generator.test.js: new tests
- tests/cases/*.json (39): `plainSummary` added to every file
- config/schema.json, env-config.template.json, src/config-loader.js(+test): `bodySizePollWindow`
- AGENTS.md, README.md, .kiro/steering/environment-defaults.md: docs and instructions

Full diff: `git diff` in the repo.

</details>
