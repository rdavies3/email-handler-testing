# Mapping: Confluence test plan (tests 1 to 30) to this framework

The Confluence page "Email to Case functionality" lists the numbered plan the QA tester (Dawn) runs by hand ("Recommended Test Cases for Front-End Testing", tests 1 to 30). This framework numbers its tests differently (`tests/cases/test-NN-*.json`, 02 to 52). **Never compare the two numbering schemes without this table.**

Status words:
- **Covered**: the framework test asserts what the plan's expected result says (as far as SOQL can show).
- **Partly**: a framework test exists but misses part of the expected result (the gap is named).
- **Not covered**: no framework test yet.
- **Not automatable**: needs something this framework cannot do (credentials for another system, a human looking at a screen, a sheet outside the repo).

"Needs org setup" means the org-preflight (`node src/org-preflight.js`) reports the test as SKIPPED when the org lacks the configuration.

| Plan test | What the plan checks | Framework test(s) | Status | Gap or note |
|---|---|---|---|---|
| 1 | Marketing Cloud RMM, 3 senders | 01 (SFMC stub) | Not automatable | Needs Marketing Cloud API credentials; `src/sfmc-sender.js` is an untested stub |
| 2 | No body, no attachment | 02 | Partly | Description text "without email body or attachment" is asserted; one auto-response and the "Initial Request Sent To Addresses" format are not |
| 3 | No subject, text body | 03 | Partly | Subject "Email Received From:" asserted; auto-response and address field not asserted |
| 4 | No subject, no body, one attachment | 41 | Covered | Description "Attachment received at", one inbound email, one auto-response. Needs `txt` in Valid Attachment Types |
| 5 | No subject, no body, no attachment | 42 | Covered | Description "without email body or attachment", one inbound email, one auto-response |
| 6 | Close, reply, re-open, back to the queue | 07 | Partly | Status `Re-Opened` asserted; owner back to the queue is not. Needs org setup (reopen threshold, Closed and Re-Opened statuses) |
| 7 | Inline images | 06, 36 | Partly | File stored on the EmailMessage only (AllUsers, no Case link), `cid:` replaced by the `renditionDownload` URL (PR 9472). Display in Case Feed and in the HTML view needs a human look |
| 8 | Send to and from the same address, no loop | 10 | Covered | One Case, one auto-response. Needs org-wide address; the sender must be spoofable (manipulated server) |
| 9A, 9B | Exact duplicate, one Case | 11 | Covered | "One auto-response" not asserted |
| 10A, 10B | Same subject, different body: two Cases | 12 | Covered | Two auto-responses not asserted |
| 11A, 11B | Different subject, same body: two Cases | 13 | Covered | |
| 12 | Small plus about 5.5 MB attachment together | 15, 16, 05 | Partly | Each size alone (512 KB, 5.5 MiB) and 1 MB plus small together; never the exact pair; "no problem-with-attachment email" not asserted |
| 13 | `.p7s` only | 17 | Partly | No file on the EmailMessage or the Case asserted; "no reject email" not asserted. Needs `p7s` in Valid Attachment Types |
| 14 | Reply with 2+ invalid attachments | 18 | Partly | One `.xyz` file, not 2+; a rejection email and the LostEmail are asserted; no new Case asserted. Needs org setup (Attachment_Logging, template, `xyz` not valid) |
| 15 | Reply with 2+ valid attachments | 19 | Partly | One file, not 2+; no new Case, no rejection email, file linked to the EmailMessage only (AllUsers) |
| 16A | Spam term in the subject | 21 | Covered | Needs a spam filter named UNSUBSCRIBE and Spam_Logging on (org setup) |
| 16B | Spam term in the body | none | Not covered | The handler checks only the HTML body for body filters |
| 17 | Customer Replied | 08 | Covered | Starts from `{{open_case_status}}` (not New). Needs that status in the org |
| 18 | 15+ valid attachments | none | Not covered | Attachment limit logic untested |
| 19 | Reply with 15+ attachments, 2+ invalid | none | Not covered | |
| 20A | `ref:` in the subject | 24 | Covered | `{{thread_id}}` is the complete `ref:<token>:ref` |
| 20B | `ref:` in the body | 25 | Covered | |
| 21 | Bad `ref:` creates a new Case | 26 | Covered | |
| 22 | Single contact, 3 From Name variants | 22A, 22B, 22C | Covered | Assert `Case.ContactId` equals the precondition Contact. The sender address is still the tester's own (see proposal B2) |
| 23 | Three contacts, same email, name picks one, "Note:" line | 23A, 23B, 23C, 28 | Partly | Needs `senderEmailAlt` (SKIPPED otherwise) and the manipulated server |
| 24A | 33K body, single contact | 27 | Covered | Description cut at 31,500 characters; fails if the sender matches 2+ Contacts (proposal B2) |
| 24B | 33K body, 2 contacts, From Name picks | 28 | Partly | Asserts a Contact exists and the Note line; the default From Name matches neither contact |
| 25 | Spam term plus valid attachments | 38 (nearest) | Partly | 38 covers a LostEmail that keeps its file only (Dawn's own observation), not a spam term plus attachment. Needs Spam_Logging |
| 26 | Spam term plus invalid attachments | none | Not covered | |
| 27 | Null checksum, manual Case, then email | 29 (original), 39 and 40 (follow-up duplicates) | Covered | 29: the email DOES create a Case. 39 and 40: a second identical email creates no second Case |
| 28 | Null checksum plus attachment | none | Not covered | |
| 29a to 29f | Body sizes up to 16 MB | 30, 31, 32, 33, 34, 35 | Partly | 30 to 33 assert; 34 and 35 assert what is observable, but the sending provider may refuse the size |
| 30 | Ed Plus Success Coach "last contact" fields (Email tab of the Ed Plus sheet "Last Contact Info Update Test Cases", 10 rows) | 43, 44, 45, 46, 47, 48, 49, 50, 51, 52 | Covered | Rows 1 to 10 in order. Needs `coachUserId` (a QA user with role SC Success Coach, Lead or Manager; SKIPPED otherwise). Outbound and draft rows (43 to 46, 50) insert the EmailMessage through the API (no real send). 48 points the tertiary alias rule at the coach for the run and restores it. The SMS, Call, Zoom, Slack and Event tabs are not covered |

## Framework tests with no plan counterpart

| Framework test | What it checks | Origin |
|---|---|---|
| 04 | Plain-text body | Near plan 3 |
| 09 | Reply threads to an existing Case | Near plan 20 |
| 14 | Same content from two senders gives two Cases | Duplicate rules |
| 20 | `.p7s` dropped, valid file kept | Plan 13 variant |
| 30 to 33 | Smaller body sizes | Plan 29 steps |
| 37 | 33K HTML body | QA tester's own observation (HtmlBody limit 131,072) |
| 38 | LostEmail keeps Files only | QA tester's remark on plan 25 |
| 39, 40 | Duplicate with trailing newlines, short and long | QA tester's follow-up to plan 27 |

## Keeping this table true

Every test JSON carries a `confluence` field naming its plan test number(s); a Vitest check (`src/test-cases.test.js`) fails when a test has none, when a number is outside the plan, or when this file does not mention the test. Update both when you add a test.
