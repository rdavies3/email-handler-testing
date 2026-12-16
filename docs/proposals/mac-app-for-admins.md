# Proposal: a Mac app for Salesforce admins

## Problem
The setup takes about 12 manual steps (Homebrew, Node, sf CLI, org login, config folder, Google app password, optional second SMTP server, the AI agent). Admins such as the QA tester should be able to run a test, see PASS, FAIL or SKIPPED by Confluence test number, and export a report, without a terminal.

## Options
1. **Thin app around the existing tools** (SwiftUI): a health screen (Node, sf version, org login, config present, SMTP test, org preflight), a run screen (environment, tier, tests listed by Confluence number), a results screen (PASS, FAIL, SKIPPED, MANUAL with links, PDF export through `report-generator.js`). It only launches `node run-suite.js --json-lines` and `sf apex run --json`; it never parses mail.
2. **Keep the agent as the interface.** No new code; admins still need the agent and the terminal.
3. A web page served locally. Cross-platform, but a local server and Keychain access are harder.

## Recommendation
Option 1, but only after B1 (a deterministic runner) and the preflight, because an app on top of wrong or agent-judged results only automates wrong answers. Secrets in the macOS Keychain, injected as environment variables for the child process (needs a small change so `smtp-sender.js` can read them from the environment instead of `credentials.json`). Drop the Keybase dependency. This fits the ASU Fork app plan (Mac and Windows, ASU-owned code) so the owner should decide whether this becomes a view inside the Fork app rather than a separate app.

## Effort
5 to 8 working days for a thin SwiftUI shell after B1 exists; Windows would need a second shell.

## Decision needed
Separate app or a Fork app view, and not before B1.
