# QA full-suite results (2026-12-09)
Org entQaSB (rdavies3@asu.edu.qa). Handler CaseInboundEmailHandler last modified 2026-10-21T23:16:08Z by JENKINS ASU (older than DEV, which was modified 2026-12-07). Test case JSONs unchanged.
Totals: PASS 25, FAIL 13, ERROR 1 (39 tests). DEV was PASS 30, FAIL 8, ERROR 1.
Artifacts: generated-emails/session-2026-12-09-QA.json, generated-emails/test-report-QA-2026-12-09.pdf.

## Method
Same as DEV: throwaway driver (/tmp/suite-qa/run-suite.js, a copy of the DEV driver pointed at entQaSB / --env QA, outside the repo). smtp-sender (manipulated mode for 10, 14, 22*, 23*), 30s initial delay, poll every 10s up to 5 retries, negative/count tests re-checked once. Preconditions via sf data create record, with Origin mapped to Origin__c (Case.Origin does not exist in QA either), {{thread_id}} = Case.Thread_Id__c. Test 01 not run (no SFMC credentials). smtp-sender ignores inlineImages, so test 06 sent the PNG as a normal attachment.

## DEV vs QA differences
- Attachment tests 05, 06, 15, 16, 20 PASS in DEV but FAIL in QA. Cause: the QA handler stores files as ContentVersion (linked by ContentDocumentLink to the inbound EmailMessage); the DEV handler still writes Attachment records on the Case. Test queries check Attachment, so they match DEV only.
- QA Apex body: ContentVersion x22, ContentDocumentLink x7, `new Attachment` x1. DEV body: ContentVersion 0, ContentDocumentLink 0, `new Attachment` 3.
- Test 19 fails in both, but for different reasons in QA: attachment query also finds nothing (file is a ContentVersion). The Status=3 count check fails in both.
- Test 17 (p7s only) passes in both. Everything else (07, 08, 10, 18, 21, 27, 28, 01) fails/errors identically in DEV and QA.
- Note the files are linked to the EmailMessage, never to the Case (ContentDocumentLink on the Case id returned 0 rows in every test).

## Per-test results
| Test | QA | DEV | Case | Case Id | Note |
|---|---|---|---|---|---|
| 01 | ERROR | ERROR |  |  | Not run: needs SFMC API credentials; credentials.json has no SFMC section. |
| 02 | PASS | PASS | 36784394 | 500WH00000gPvNwYAK |  |
| 03 | PASS | PASS | 36784395 | 500WH00000gRULCYA4 |  |
| 04 | PASS | PASS | 36784396 | 500WH00000gRbzNYAS |  |
| 05 | FAIL | PASS | 36784397 | 500WH00000gRctpYAC | Attachments (test-small.txt, test-1mb.pdf) were stored as ContentVersion files linked via ContentDocumentLink to the inbound EmailMessage, not as Attachment records on the Case. Test queries look for Attachment. |
| 06 | FAIL | PASS | 36784400 | 500WH00000gQz4WYAS | smtp-sender ignores inlineImages (PNG sent as regular attachment). test-2mb.png stored as ContentVersion linked to the EmailMessage; test queries look for Attachment. |
| 07 | FAIL | FAIL | 36784401 | 500WH00000gRhS5YAK | Reply to Closed Case did not reopen it; handler created new Case 36784402 with the reply as its EmailMessage. Same as DEV. |
| 08 | FAIL | FAIL | 36784403 | 500WH00000gRjnFYAS | Reply threaded as EmailMessage but Status stayed New (expected Customer Replied). Same as DEV. |
| 09 | PASS | PASS | 36784404 | 500WH00000gRmI5YAK |  |
| 10 | FAIL | FAIL | 36784405 | 500WH00000gRnPRYA0 | Case created from org-wide sender qa_sandbox@asu.edu (plus auto-response). Loop prevention did not block it. Same as DEV. |
| 11 | PASS | PASS | 36784409 | 500WH00000gRctqYAC |  |
| 12 | PASS | PASS | 36784410 | 500WH00000gRtUrYAK |  |
| 13 | PASS | PASS | 36784412 | 500WH00000gRuQvYAK |  |
| 14 | PASS | PASS | 36784415 | 500WH00000gPk16YAC |  |
| 15 | FAIL | PASS | 36784416 | 500WH00000gRusLYAS | test-small.txt stored as ContentVersion linked to EmailMessage; no Attachment record. Test queries look for Attachment. |
| 16 | FAIL | PASS | 36784417 | 500WH00000gRvJmYAK | test-large.pdf (5767168 bytes) stored as ContentVersion linked to EmailMessage; no Attachment record. |
| 17 | PASS | PASS | 36784419 | 500WH00000gRv6sYAC |  |
| 18 | FAIL | FAIL | 36784420 | 500WH00000gRxBtYAK | Reply with .xyz attachment not threaded: no EmailMessage, LostEmail__c written. Same as DEV. |
| 19 | FAIL | FAIL | 36784422 | 500WH00000gQ2qtYAC | Reply threaded; test-small.txt stored as ContentVersion on the EmailMessage (no Attachment). Also the Status=3 count check expects 0 but finds the inbound reply (1). Same Status check failure as DEV. |
| 20 | FAIL | PASS | 36784423 | 500WH00000gPljXYAS | Only valid test-small.txt stored (p7s filtered), as ContentVersion on EmailMessage; test expects 1 Attachment record. |
| 21 | FAIL | FAIL | 36784424 | 500WH00000gS5UPYA0 | Case created despite UNSUBSCRIBE in subject; no LostEmail__c. Same as DEV. |
| 22A | PASS | PASS | 36784425 | 500WH00000gS845YAC |  |
| 22B | PASS | PASS | 36784427 | 500WH00000gS8nFYAS |  |
| 22C | PASS | PASS | 36784428 | 500WH00000gS9TBYA0 |  |
| 23A | PASS | PASS | 36784429 | 500WH00000gSAM1YAO |  |
| 23B | PASS | PASS | 36784430 | 500WH00000gQnY1YAK |  |
| 23C | PASS | PASS | 36784431 | 500WH00000gRmegYAC |  |
| 24 | PASS | PASS | 36784433 | 500WH00000gS8nGYAS |  |
| 25 | PASS | PASS | 36784434 | 500WH00000gPtNiYAK |  |
| 26 | PASS | PASS | 36784435 | 500WH00000gS6iEYAS |  |
| 27 | FAIL | FAIL | 36784436 | 500WH00000gSFf3YAG | Case Description 31562 chars (expected 32000); inbound TextBody 33999 (expected 34000). Same as DEV. |
| 28 | FAIL | FAIL | 36784437 | 500WH00000gSHvOYAW | Inbound TextBody 33999 chars (expected 34000). Same as DEV. |
| 29 | PASS | PASS | 36784439 | 500WH00000gRvusYAC |  |
| 30 | PASS | PASS | 36784441 | 500WH00000gSLVxYAO |  |
| 31 | PASS | PASS | 36784442 | 500WH00000gSMVFYA4 |  |
| 32 | PASS | PASS | 36784443 | 500WH00000gRpr5YAC |  |
| 33 | PASS | PASS | 36784444 | 500WH00000gSOqPYAW |  |
| 34 | PASS | PASS | 36784445 | 500WH00000gSPXxYAO |  |
| 35 | PASS | PASS |  |  |  |

## Attachment storage evidence (QA)
Queries: ContentDocumentLink WHERE LinkedEntityId = <Case or EmailMessage Id>; ContentVersion/ContentDocument WHERE ContentDocumentId IN (...); Attachment WHERE ParentId IN (Case, EmailMessages). Attachment returned 0 rows in every test.
| Test | Case | Linked entity | ContentVersion Title | ContentSize |
|---|---|---|---|---|
| 05 | 36784397 | EmailMessage 02sWH00000OlOQrYAN | test-small.txt; test-1mb.pdf | 524288; 1048576 |
| 06 | 36784400 | EmailMessage 02sWH00000OlOaXYAV | test-2mb.png | 2097152 |
| 15 | 36784416 | EmailMessage 02sWH00000OlPrZYAV | test-small.txt | 524288 |
| 16 | 36784417 | EmailMessage 02sWH00000OlQ1FYAV | test-large.pdf | 5767168 |
| 17 | 36784419 | none (p7s filtered) | | |
| 18 | 36784420 | none (rejected .xyz; LostEmail__c a01WH00000wnSxpYAE) | | |
| 19 | 36784422 | EmailMessage 02sWH00000OlQIzYAN (the inbound reply) | test-small.txt | 524288 |
| 20 | 36784423 | EmailMessage 02sWH00000OlPA2YAN | test-small.txt (p7s filtered) | 524288 |
Visibility AllUsers, ShareType V on all links. For the tests to pass against QA, queries would become ContentDocumentLink WHERE LinkedEntityId IN (SELECT Id FROM EmailMessage WHERE ParentId = '{{caseId}}') joined to ContentVersion (Title, ContentSize).

## Failure diagnostics
- 05, 06, 15, 16, 20: failed checks are the Attachment queries (recordCount / Name / BodyLength "no records"). Evidence in the table above.
- 07 (Case 36784401, 500WH00000gRhS5YAK): Status stays Closed. Reply landed on new Case 36784402 (500WH00000gRhdNYAS), subject "Re: Test-07-... ref:_00DWH7EiI5._500WHgRhS5:ref". Failed: Status equals Reopened; EmailMessage ParentId on original not found.
- 08 (36784403, 500WH00000gRjnFYAS): inbound reply EmailMessage 02sWH00000OlOqfYAF threaded on the Case; Status "New", expected "Customer Replied".
- 10 (36784405, 500WH00000gRnPRYA0): Case created from qa_sandbox@asu.edu; 3 EmailMessages including auto-response "Email Received Request Number 36784405" and an incoming "Sandbox: Email Received Request Number ..." reply. Both COUNT=0 checks got 1.
- 18 (36784420, 500WH00000gRxBtYAK): no EmailMessage on the Case, LostEmail__c a01WH00000wnSxpYAE (Subject__c is the reply subject, Sender__c rdavies3@asu.edu). Test expects an EmailMessage with Status 3.
- 19 (36784422, 500WH00000gQ2qtYAC): reply EmailMessage 02sWH00000OlQIzYAN (Status 3, HasAttachment true) with the file as ContentVersion; Attachment checks find none, and recordCount=0 for Status 3 EmailMessages finds 1.
- 21 (36784424, 500WH00000gS5UPYA0): Case created despite UNSUBSCRIBE; no LostEmail__c.
- 27 (36784436, 500WH00000gSFf3YAG): Description 31562 chars (expected 32000); TextBody lengths 33999 and 32282 (expected 34000).
- 28 (36784437, 500WH00000gSHvOYAW): inbound TextBody 33999 chars (expected 34000).
- 01: not run, no SFMC section in credentials.json.
