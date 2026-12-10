
## Item A: EmailMessage Status in tests 18 and 19

### Conclusion
`Status = '3'` cannot be used as an assertion in either test. In both orgs every EmailMessage gets Status 3 ("Sent"), including inbound customer emails (Incoming = true), auto-responses and replies. The handler never sets EmailMessage.Status. The old assertion was therefore wrong in both directions (test 19 found the inbound reply; it would also match any outbound mail).

### Evidence
- Describe EmailMessage.Status (DEV and QA identical): `0:New, 1:Read, 2:Replied, 3:Sent, 4:Forwarded, 5:Draft`.
- `SELECT Status, Incoming, Subject, FromAddress FROM EmailMessage WHERE Parent.Subject LIKE 'Test-1%'` in DEV and QA: all rows Status 3, for inbound (`rdavies3@asu.edu`, Incoming=true) and the auto-responses from `customerservice@asu.edu` (Incoming=false).
- Apex (Tooling `SELECT Body FROM ApexClass WHERE Name='CaseInboundEmailHandler'`, both orgs): `createEmailMessage` (QA line 737) sets ParentId, Incoming=true, IsClientManaged, Subject, MessageDate, bodies, addresses, headers. It never assigns Status; the value comes from the org default.
- Rejection path (QA lines 537-558; DEV 528-549): `handleAttachments(theCase, emailContact, email)` calls `sendAutoReplyAttachment(...)` (Messaging.sendEmail with `setWhatId(case)`, so it is logged as an outgoing EmailMessage on the Case) then, if `Email_Logging__c.Attachment_Logging__c`, `generateLostEmail(email, theCase, 'Attachment is invalid')`.
- Confluence 196411845 ("Email-to-Case Functionality"): "If an attachment is rejected due to a bad file type, then a LostEmail record is created with cause 'Attachment is invalid'"; the rejection email "is sent to the sender's email address and associated with the Case record as an EmailMessage"; page test 14: reply with 2+ invalid attachments, verify "problem with attachment" email sent, LostEmail created, no new case.

### Why test 18 had no EmailMessage (root cause, not a handler change)
The precondition Case had no Contact. In the reply path `emailContact` stays an empty `new Contact()`, so `sendAutoReplyAttachment` throws "Argument cannot be null" at `emailContact.Preferred_First_Name__c` (QA line 869, DEV 779). The outer catch then writes a LostEmail__c with that stack trace as the Cause and the inbound reply never becomes an EmailMessage. Evidence: LostEmail__c.Cause__c for earlier Test-18 runs in both orgs. A real reply always comes from a Case that has a Contact, so this is a test-setup gap.

### Changes (uncommitted)
- `test-18-rejected-type-reply.json`: preconditions now `ensure-contact` (sender_email) then `create-case` with `ContactId = {{contactId}}`. The Status check is replaced by: EmailMessage `ParentId = {{caseId}} AND Incoming = false` recordCount = 1 (the rejection email), and `LostEmail__c` where `Subject__c LIKE '%Test-18-{{timestamp}}%'` has `Cause__c contains 'Attachment is invalid'`. Existing Case and ContentDocumentLink = 0 checks kept.
- `test-19-accepted-type-reply.json`: the Status=3 count check becomes `Incoming = false` recordCount = 0 (no rejection email). Everything else unchanged.
- Test 18 therefore asserts: reply is not threaded as a new Case, rejection email sent and logged on the Case, a LostEmail__c with cause "Attachment is invalid", no file linked. Note the reply itself is not an EmailMessage on the Case when the handler logs a LostEmail only; the rejection email is the one EmailMessage.

### Re-runs
| Test | QA | DEV |
|---|---|---|
| 18 | PASS (case 36784456) | PASS (case 37938959) |
| 19 | PASS (case 36784458) | FAIL (case 37938960): only the ContentDocumentLink check fails; the file is a legacy Attachment on the Case. Expected until DEV gets the new handler. Status/outgoing and single-case checks pass. |

### Open points
1. The first QA re-run of 19 failed only because my throwaway driver read assertion fields flat (`ContentDocument.Title` returned null although the record had `test-small.txt`, 524288). I patched the driver copy (`/tmp/itemA-qa/run-suite.js`) to follow relationship paths and 19 passed. The earlier QA FAILs of 05, 06, 15, 16, 20 in qa-results.md probably share this driver cause and should be re-evaluated with a path-aware runner. The repo's own shell/Node runner should be checked to confirm it reads nested paths (AGENTS.md says it must).
2. Test 18's rejection-email assertion (outgoing EmailMessage = 1) and the LostEmail check depend on `Email_Logging__c.Attachment_Logging__c` being on and on the Rejected Attachment template being configured. Both held in DEV and QA today. If an environment turns logging off, the LostEmail check will fail by design.
3. If you would rather keep a Status assertion, the only evidence-backed value is `3` for every message, which does not distinguish anything. Alternative: assert `Incoming` instead (done here).
4. `lib/test-setup.sh` documents `create-case` with top-level subject/status and may not support `ContactId` plus `{{contactId}}` substitution as used in the new test 18 preconditions. I did not change the shell code.

## Item B

### B1: inline images (src/smtp-sender.js)
- Change: new exported `buildInlineAttachments()`; `sendEmail` appends its output to `mailOptions.attachments`. Each `emailProperties.inlineImages` entry becomes a nodemailer attachment with `cid` = `contentId`, `contentDisposition: 'inline'`, plus filename/path/contentType. Multi-email (`emails[]`) path unchanged (no test uses inline images there).
- Unit tests: 3 new in `src/smtp-sender.test.js`; `npx vitest run src/smtp-sender.test.js` gives 46 passed.
- QA run of test 06 (case 36784459, `500WH00000gTa1YYAS`), sent with a real CID attachment:
  - Inbound EmailMessage `02sWH00000OlbvxYAB` has `HasAttachment=true`.
  - One ContentDocumentLink on that EmailMessage: ContentDocument Title `test-2mb.png`, ContentSize 2097152, ext png (ContentVersion `068WH00000E0VYPYA3`).
  - EmailMessage HtmlBody was rewritten by the handler to `<img src="/sfc/servlet.shepherd/version/download/068WH00000E0VYPYA3" ...>`. The `cid:` reference is replaced by a link to the stored file, so the handler does store and render the inline image.
  - The driver reported FAIL only because `/tmp/suite-qa/run-suite.js` cannot read the nested `ContentDocument.Title` path (it showed null). The record itself satisfies the original assertion.
- `tests/cases/test-06-inline-images.json`: kept the existing assertions and added ContentDocument.ContentSize equals 2097152, plus an EmailMessage query (ParentId = caseId, Incoming = true) asserting HtmlBody contains `/sfc/servlet.shepherd/version/download/`. The new assertions are evidence-based on QA only and not yet re-run through the driver. DEV is expected to fail until the new handler is deployed.

### B2: Case.Origin to Origin__c
- Describe of Case in entQaSB, entDevSB and entUatSB: `Origin` does not exist in any of them. `Origin__c` exists in all three, a picklist with identical values: Advising Community, Alteryx, Alteryx - Financial Intake, Automated, BBSS, Chat, Chatbot, Clone, Coach Initiated, EdPlus Salesforce, Email, Error Logger, Escalation, Fax, FC DPC, FC LOSAN, FC Poly, FC Tempe, FC Virtual, FC West, Financial Intake, Handshake, Help Desk, Incoming Call, In Person, Marketing Comms, My ASU, Orientation, Outgoing Call, Outreach, Qualtrics, Record Review, Resource, Slack, Student Profile, Text, U.S. Mail, Voicebot, Web, Zoom. Test 29's "Web" and tests 24/25's "Email" are valid.
- Changed `Origin` to `Origin__c` in: tests/cases/test-24-thread-subject.json, test-25-thread-body.json, test-29-checksum-null.json, and the AGENTS.md precondition command. `lib/test-setup.sh` does not exist and README has no Origin reference, so neither needed edits.
- QA run (driver with its inline-image workaround removed): 24 PASS, 25 PASS, 29 PASS.

### Open point: other references to fields that may not exist
Audit done by describing Case, EmailMessage, Contact, ContentDocumentLink, ContentDocument (QA) and LostEmail__c (QA and DEV), then comparing against every assertion field, filter field and precondition field in tests/cases/*.json.
- All precondition fields (Subject, Status, Description, ContactId, FirstName, LastName, Email) are standard fields that exist.
- LostEmail__c exists in QA and DEV with Subject__c, Sender__c and Cause__c, which tests 10, 18, 21, 27, 34 and 35 use.
- `Initial_Request_Sent_To_Addresses__c` (test 01) exists on Case in QA.
- No other missing fields found. Relationship-path fields (ContentDocument.Title, ContentDocument.ContentSize) are not checked by describe and rely on the driver/runner reading nested JSON.
- UAT and DEV were described only for Case.Origin__c and LostEmail__c (DEV); other objects were described in QA only.

## Vitest and open points
### Vitest
`npx vitest run` (v1.6.1): 9 files, 312 tests, all passed (smtp-sender 46, body-generator 22, validators 42, mime-helpers 33, eml-generator 46, config-resolver 34, config-loader 45, config-resolver.pbt 6, attachment-generator 38). No fixes were needed. Nothing was committed.

### Open points (need a user decision)
1. EmailMessage Status assertion (tests 18 and 19). The evidence is not ambiguous that `Status = '3'` is meaningless: the handler never sets it and every EmailMessage in DEV and QA is 3 (Sent), inbound or outbound. What is open is the replacement. Item A used `Incoming = false` counts (18: rejection email = 1, 19: = 0) plus a LostEmail__c cause check in 18. Options: keep that, or drop the status/direction check entirely. This is a change in what the tests assert and needs your confirmation. The Item A test 18 assertions also depend on `Email_Logging__c.Attachment_Logging__c` being on and the Rejected Attachment template being configured.
2. Test 18 precondition now uses `ensure-contact` then `create-case` with `ContactId = {{contactId}}`. Whether the repo's test runner supports that is unverified (Item A point 4).
3. Nested assertion fields (ContentDocument.Title / ContentSize) work only if the runner reads nested JSON. The earlier QA FAILs of 05, 06, 15, 16, 20 probably came from a throwaway driver that did not. They should be re-run with a path-aware runner.
4. Other tests referencing nonexistent fields. The audit found only `Case.Origin` (fixed to `Origin__c` in tests 24, 25, 29 and AGENTS.md). Coverage is incomplete: Case, EmailMessage, Contact, ContentDocumentLink and ContentDocument were described in QA only. DEV and UAT were checked only for Case.Origin__c and LostEmail__c (DEV). `Initial_Request_Sent_To_Addresses__c` (test 01) was confirmed in QA only. Describing those objects in DEV and UAT would close this.
5. Test 06 has new assertions (ContentSize 2097152, HtmlBody contains `/sfc/servlet.shepherd/version/download/`) based on QA evidence only and not re-run through a path-aware runner. DEV is expected to fail attachment tests (05, 06, 15-20) until the new handler is deployed.
