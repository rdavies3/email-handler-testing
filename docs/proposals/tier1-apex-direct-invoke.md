# Proposal: Tier 1 Apex direct-invoke harness

## Problem
Each test sends real mail and waits 30 to 300 seconds, needs an SMTP account, and cannot control the From address, names or headers. About 30 of the plan's scenarios are handler logic that does not depend on mail delivery.

## Options
1. **Anonymous Apex harness** run with `sf apex run`: set up data, build `Messaging.InboundEmail` and `InboundEnvelope`, call `new CaseInboundEmailHandler().handleInboundEmail(...)`, query the results, return JSON, then roll back (`Database.setSavepoint` and `rollback`). One scenario per call because of governor limits. Covers plan tests 2, 3, 4, 5, 6, 8 (logic), 9, 10, 11, 13, 14, 15, 16A/B, 18, 19, 20A/B, 21, 22, 23, 24A/B, 25, 26, 27, 28. Read the org, write only inside the rolled-back transaction.
2. **Real Apex tests** in the handler repo (it already has `CaseInboundEmailHandlerTest`). Best for developers, not usable by admins and not run against the sandbox's real configuration.
3. Skip it and rely on real mail only.

## What it cannot show
Email Services routing and the alias, MIME parsing (QA saw 33,999 against 34,000 characters from parsing), `Content-ID` handling, real threading headers, auto-reply delivery, size limits, and Case Feed rendering. It runs as the admin, not the Email Services context user (`UserInfo.getUserId()` differs). It may still send real auto-reply mail when the handler calls `sendEmail`; how rollback treats that is UNVERIFIED and must be tested first in a sandbox with a harmless recipient.

## Recommendation
Option 1, small first: one harness file and three scenarios (4, 5, 22) to learn how the handler behaves under rollback, then widen. Keep Tier 2 (real mail, about 12 tests) for the cases it cannot cover. A scenario file format shared with the JSON test cases would let the same assertions run on both tiers.

## Effort
6 to 10 working days for about 30 scenarios; 1 to 2 days for the pilot of three.

## Decision needed
Approval to build the pilot and to run it in a sandbox (it must run with the owner's explicit yes, because it writes records inside a transaction that is rolled back).
