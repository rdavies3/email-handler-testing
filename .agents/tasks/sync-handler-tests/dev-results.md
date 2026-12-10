# DEV full-suite results (2026-12-09)

Org entDevSB. Handler CaseInboundEmailHandler last modified 2026-12-07T20:36:26Z by JENKINS ASU. Test case JSONs unchanged.

Totals: PASS 30, FAIL 8, ERROR 1 (39 tests). Previous run: 29 pass / 7 fail (06, 07, 08, 10, 21, 22B, 23B).

## Method notes
- Sent with src/smtp-sender.js (manipulated mode for 10, 14, 22*, 23*), 30s initial delay, then polling every 10s up to 5 retries; negative/count tests re-checked once after 10s.
- Driver was a throwaway script outside the repo (/tmp/suite/run-suite.js). It substituted {{thread_id}} with Case.Thread_Id__c, generated large bodies, and wrote precondition Cases via sf data create record.
- Case.Origin does not exist in DEV (the field is Origin__c). Preconditions for 24, 25, 29 failed first (ERROR) and were rerun with Origin mapped to Origin__c; they passed.
- smtp-sender ignores inlineImages, so test 06 sent the PNG as a normal attachment.
- Test 01 was not run: no SFMC credentials.
- Test 10 was also run once as a probe earlier (Case created, same outcome).

## Per-test results

| Test | Result | Case | Case Id | Note |
|---|---|---|---|---|
| 01 | ERROR |  |  | Not run: needs SFMC API credentials; credentials.json has no SFMC section. |
| 02 | PASS | 37938906 | 500WH00000gQcClYAK |  |
| 03 | PASS | 37938907 | 500WH00000gREl3YAG |  |
| 04 | PASS | 37938908 | 500WH00000gR7QEYA0 |  |
| 05 | PASS | 37938909 | 500WH00000gQBzQYAW | Attachment stored as legacy Attachment record on the Case (no ContentDocumentLink). |
| 06 | PASS | 37938910 | 500WH00000gRF4PYAW | PASS, but smtp-sender ignores inlineImages, so the PNG was sent as a regular attachment (no cid). Stored as an Attachment record on the Case. Inline-image extraction is not really exercised. |
| 07 | FAIL | 37938911 | 500WH00000gQUiFYAW | Reply to a Closed Case did not reopen it. Original Case stays Closed; handler created a new Case 37938912 with the reply as its EmailMessage. |
| 08 | FAIL | 37938913 | 500WH00000gQInWYAW | Reply threaded to the Case as an EmailMessage, but Status stayed New (expected Customer Replied). |
| 09 | PASS | 37938914 | 500WH00000gRFVpYAO |  |
| 10 | FAIL | 37938915 | 500WH00000gRFafYAG | Case 37938915 was created from the org-wide sender dev_sandbox@asu.edu, plus an auto-response EmailMessage. Loop prevention did not block it. |
| 11 | PASS | 37938916 | 500WH00000gRGy9YAG |  |
| 12 | PASS | 37938917 | 500WH00000gQ2KZYA0 |  |
| 13 | PASS | 37938919 | 500WH00000gRH6DYAW |  |
| 14 | PASS | 37938921 | 500WH00000gQFUgYAO |  |
| 15 | PASS | 37938923 | 500WH00000gR6XOYA0 | Attachment stored as legacy Attachment record on the Case (no ContentDocumentLink). |
| 16 | PASS | 37938924 | 500WH00000gRIofYAG | Attachment stored as legacy Attachment record on the Case (no ContentDocumentLink). |
| 17 | PASS | 37938925 | 500WH00000gRIv7YAG |  |
| 18 | FAIL | 37938926 | 500WH00000gQATOYA4 | Reply with a .xyz attachment was not threaded: no EmailMessage on the Case, no Attachment, and a LostEmail__c record was written. Test expects an EmailMessage with Status 3. |
| 19 | FAIL | 37938928 | 500WH00000gPv4ZYAS | Reply threaded and test-small.txt (524288 bytes) stored as an Attachment, but the Status=3 EmailMessage query expects 0 and finds 1 (the inbound reply has Status 3). Attachment stored as legacy Attachment record on the Case (no ContentDocumentLink). |
| 20 | PASS | 37938929 | 500WH00000gQvdcYAC | Attachment stored as legacy Attachment record on the Case (no ContentDocumentLink). |
| 21 | FAIL | 37938930 | 500WH00000gRIjrYAG | Case 37938930 was created despite UNSUBSCRIBE in the subject; no LostEmail__c record. |
| 22A | PASS | 37938931 | 500WH00000gQUiGYAW |  |
| 22B | PASS | 37938932 | 500WH00000gRMc9YAG |  |
| 22C | PASS | 37938933 | 500WH00000gRMp3YAG |  |
| 23A | PASS | 37938934 | 500WH00000gRIbmYAG |  |
| 23B | PASS | 37938935 | 500WH00000gRFE6YAO |  |
| 23C | PASS | 37938936 | 500WH00000gPve3YAC |  |
| 24 | PASS | 37938945 | 500WH00000gRShZYAW | Passed after workaround: precondition Case.Origin does not exist in DEV, driver used Origin__c. |
| 25 | PASS | 37938947 | 500WH00000gRTVZYA4 | Passed after workaround: precondition Case.Origin does not exist in DEV, driver used Origin__c. |
| 26 | PASS | 37938937 | 500WH00000gROZ7YAO |  |
| 27 | FAIL | 37938938 | 500WH00000gROinYAG | Case Description is 31562 chars (expected 32000). Inbound TextBody is 33999 chars (expected 34000). |
| 28 | FAIL | 37938939 | 500WH00000gRP0XYAW | Inbound TextBody is 33999 chars (expected 34000); Case and Contact otherwise correct. |
| 29 | PASS | 37938948 | 500WH00000gRP3oYAG | Passed after workaround: precondition Case.Origin does not exist in DEV, driver used Origin__c. |
| 30 | PASS | 37938940 | 500WH00000gRPyDYAW |  |
| 31 | PASS | 37938941 | 500WH00000gRO66YAG |  |
| 32 | PASS | 37938942 | 500WH00000gRQuHYAW |  |
| 33 | PASS | 37938943 | 500WH00000gPt5zYAC |  |
| 34 | PASS | 37938944 | 500WH00000gROkQYAW |  |
| 35 | PASS |  |  |  |

## Attachment storage evidence

The handler still stores attachments as Attachment records. No ContentDocumentLink or ContentVersion files exist for any attachment test.

- Tooling query `SELECT Body FROM ApexClass WHERE Name='CaseInboundEmailHandler'` (DEV): occurrences of ContentVersion = 0, ContentDocumentLink = 0, `new Attachment` = 3.
- `SELECT ... FROM ContentVersion WHERE CreatedDate = TODAY` returned 0 rows after the whole run.
- For each attachment test, `ContentDocumentLink WHERE LinkedEntityId = <CaseId>` and `= <each EmailMessage Id>` returned 0 rows, so there were no ContentDocument or ContentVersion rows to query.
- `Attachment WHERE ParentId IN (<Case>, <EmailMessages>)` returned (ParentId is always the Case, never the EmailMessage):

| Test | Case | Attachment Name | BodyLength |
|---|---|---|---|
| 15 | 37938923 | test-small.txt 524288 |
| 16 | 37938924 | test-large.pdf 5767168 |
| 17 | 37938925 | none (p7s filtered) |
| 18 | 37938926 | none (email went to LostEmail__c) |
| 19 | 37938928 | test-small.txt 524288 |
| 20 | 37938929 | test-small.txt 524288 (p7s filtered) |
| 05 | 37938909 | test-small.txt 524288<br> test-1mb.pdf 1048576 |
| 06 | 37938910 | test-2mb.png 2097152 |

If attachments are expected to be Lightning files, the change is not in the DEV handler deployed on 2026-12-07. Once it is deployed, the queries should become `ContentDocumentLink WHERE LinkedEntityId = '{{caseId}}'` joined to ContentVersion (Title, FileExtension, ContentSize).

## Failure and error diagnostics

### Test 01 ERROR (Case n/a, n/a)
Not run: needs SFMC API credentials; credentials.json has no SFMC section.


### Test 07 FAIL (Case 37938911, 500WH00000gQUiFYAW)
Reply to a Closed Case did not reopen it. Original Case stays Closed; handler created a new Case 37938912 with the reply as its EmailMessage.

- Failed check: `Status equals Reopened` actual ["Closed"]
    - Query: `SELECT Id, Status FROM Case WHERE Subject = 'Test-07-1796859326743' LIMIT 200`
- Failed check: `ParentId not_null` actual "no records"
    - Query: `SELECT Id, ParentId FROM EmailMessage WHERE ParentId = '500WH00000gQUiFYAW' LIMIT 200`
- Diagnostic `SELECT Id, CaseNumber, Subject, Status, Origin__c, ContactId, CreatedDate FROM Case WHERE Subject LIKE '%1796859326743%' ORDER BY CreatedDate` returned 2 row(s): `[{"Id":"500WH00000gQUiFYAW","CaseNumber":"37938911","Subject":"Test-07-1796859326743","Status":"Closed","Origin__c":null,"ContactId":null,},{"Id":"500WH00000gPk15YAC","CaseNumber":"37938912","Subject":"Re: Test-07-1796859326743 ref:_00DWH8ZQuH._500WHgQUiF:ref","Status":"New","Origin__c":"My ASU","ContactId":"003WH000015IRLbYAO",}]`
- Diagnostic `SELECT Id, ParentId, Subject, Status, Incoming, HasAttachment, CreatedDate FROM EmailMessage WHERE ParentId IN ('500WH00000gQUiFYAW','500WH00000gPk15YAC')` returned 2 row(s): `[{"Id":"02sWH00000OlLeHYAV","ParentId":"500WH00000gPk15YAC","Subject":"Re: Test-07-1796859326743 ref:_00DWH8ZQuH._500WHgQUiF:ref","Status":"3","Incoming":true,"HasAttachment":false,},{"Id":"02sWH00000OlLeIYAV","ParentId":"500WH00000gPk15YAC","Subject":"Email Received Request Number 37938912","Status":"3","Incoming":false,"HasAttachment":false,}]`
- Diagnostic `SELECT Id, FirstName, LastName, Email, CreatedDate FROM Contact WHERE Id IN ('003WH000015IRLbYAO')` returned 1 row(s): `[{"Id":"003WH000015IRLbYAO","FirstName":"Test","LastName":"Sender","Email":"rdavies3@asu.edu",}]`

### Test 08 FAIL (Case 37938913, 500WH00000gQInWYAW)
Reply threaded to the Case as an EmailMessage, but Status stayed New (expected Customer Replied).

- Failed check: `Status equals Customer Replied` actual ["New"]
    - Query: `SELECT Id, Status FROM Case WHERE Subject = 'Test-08-1796859431378' LIMIT 200`
- Diagnostic `SELECT Id, CaseNumber, Subject, Status, Origin__c, ContactId, CreatedDate FROM Case WHERE Subject LIKE '%1796859431378%' ORDER BY CreatedDate` returned 1 row(s): `[{"Id":"500WH00000gQInWYAW","CaseNumber":"37938913","Subject":"Test-08-1796859431378","Status":"New","Origin__c":null,"ContactId":null,}]`
- Diagnostic `SELECT Id, ParentId, Subject, Status, Incoming, HasAttachment, CreatedDate FROM EmailMessage WHERE ParentId IN ('500WH00000gQInWYAW')` returned 1 row(s): `[{"Id":"02sWH00000OlLhVYAV","ParentId":"500WH00000gQInWYAW","Subject":"Re: Test-08-1796859431378 ref:_00DWH8ZQuH._500WHgQInW:ref","Status":"3","Incoming":true,"HasAttachment":false,}]`

### Test 10 FAIL (Case 37938915, 500WH00000gRFafYAG)
Case 37938915 was created from the org-wide sender dev_sandbox@asu.edu, plus an auto-response EmailMessage. Loop prevention did not block it.

- Failed check: `COUNT equals 0` actual 1
    - Query: `SELECT Id FROM Case WHERE Subject = 'Test-10-1796859585974 Loop Prevention Test' LIMIT 200`
- Failed check: `COUNT equals 0` actual 1
    - Query: `SELECT Id FROM EmailMessage WHERE Subject = 'Test-10-1796859585974 Loop Prevention Test' AND Status = '3' LIMIT 200`
- Diagnostic `SELECT Id, CaseNumber, Subject, Status, Origin__c, ContactId, CreatedDate FROM Case WHERE Subject LIKE '%1796859585974%' ORDER BY CreatedDate` returned 1 row(s): `[{"Id":"500WH00000gRFafYAG","CaseNumber":"37938915","Subject":"Test-10-1796859585974 Loop Prevention Test","Status":"New","Origin__c":"My ASU","ContactId":"003WH000015ISaEYAW",}]`
- Diagnostic `SELECT Id, ParentId, Subject, Status, Incoming, HasAttachment, CreatedDate FROM EmailMessage WHERE ParentId IN ('500WH00000gRFafYAG')` returned 3 row(s): `[{"Id":"02sWH00000OlLmLYAV","ParentId":"500WH00000gRFafYAG","Subject":"Test-10-1796859585974 Loop Prevention Test","Status":"3","Incoming":true,"HasAttachment":false,},{"Id":"02sWH00000OlLmMYAV","ParentId":"500WH00000gRFafYAG","Subject":"Email Received Request Number 37938915","Status":"3","Incoming":false,"HasAttachment":false,},{"Id":"02sWH00000OlLnxYAF","ParentId":"500WH00000gRFafYAG","Subject":"Sandbox: Email Received Request Number 37938915","Status":"3","Incoming":true,"HasAttachment":fals`
- Diagnostic `SELECT Id, FirstName, LastName, Email, CreatedDate FROM Contact WHERE Id IN ('003WH000015ISaEYAW')` returned 1 row(s): `[{"Id":"003WH000015ISaEYAW","FirstName":"Test","LastName":"Sender","Email":"dev_sandbox@asu.edu",}]`

### Test 18 FAIL (Case 37938926, 500WH00000gQATOYA4)
Reply with a .xyz attachment was not threaded: no EmailMessage on the Case, no Attachment, and a LostEmail__c record was written. Test expects an EmailMessage with Status 3.

- Failed check: `Id not_null` actual "no records"
    - Query: `SELECT Id FROM EmailMessage WHERE ParentId = '500WH00000gQATOYA4' AND Status = '3' LIMIT 200`
- Diagnostic `SELECT Id, CaseNumber, Subject, Status, Origin__c, ContactId, CreatedDate FROM Case WHERE Subject LIKE '%1796860100486%' ORDER BY CreatedDate` returned 1 row(s): `[{"Id":"500WH00000gQATOYA4","CaseNumber":"37938926","Subject":"Test-18-1796860100486","Status":"New","Origin__c":null,"ContactId":null,}]`
- Diagnostic `SELECT Id, Subject__c, Sender__c, CreatedDate FROM LostEmail__c WHERE Subject__c LIKE '%1796860100486%'` returned 1 row(s): `[{"Id":"a01WH00000wnG8fYAE","Subject__c":"Re: Test-18-1796860100486 ref:_00DWH8ZQuH._500WHgQATO:ref","Sender__c":"rdavies3@asu.edu",}]`

### Test 19 FAIL (Case 37938928, 500WH00000gPv4ZYAS)
Reply threaded and test-small.txt (524288 bytes) stored as an Attachment, but the Status=3 EmailMessage query expects 0 and finds 1 (the inbound reply has Status 3). Attachment stored as legacy Attachment record on the Case (no ContentDocumentLink).

- Failed check: `recordCount equals 0` actual 1
    - Query: `SELECT Id FROM EmailMessage WHERE ParentId = '500WH00000gPv4ZYAS' AND Status = '3' LIMIT 200`
- Diagnostic `SELECT Id, CaseNumber, Subject, Status, Origin__c, ContactId, CreatedDate FROM Case WHERE Subject LIKE '%1796860212768%' ORDER BY CreatedDate` returned 1 row(s): `[{"Id":"500WH00000gPv4ZYAS","CaseNumber":"37938928","Subject":"Test-19-1796860212768","Status":"New","Origin__c":null,"ContactId":null,}]`
- Diagnostic `SELECT Id, ParentId, Subject, Status, Incoming, HasAttachment, CreatedDate FROM EmailMessage WHERE ParentId IN ('500WH00000gPv4ZYAS')` returned 1 row(s): `[{"Id":"02sWH00000OlMX7YAN","ParentId":"500WH00000gPv4ZYAS","Subject":"Re: Test-19-1796860212768 ref:_00DWH8ZQuH._500WHgPv4Z:ref","Status":"3","Incoming":true,"HasAttachment":false,}]`
- Diagnostic `SELECT Id, ParentId, Name, BodyLength, ContentType FROM Attachment WHERE ParentId IN ('500WH00000gPv4ZYAS','02sWH00000OlMX7YAN')` returned 1 row(s): `[{"Id":"00PWH00000GQLu12AH","ParentId":"500WH00000gPv4ZYAS","Name":"test-small.txt","BodyLength":524288,"ContentType":null}]`

### Test 21 FAIL (Case 37938930, 500WH00000gRIjrYAG)
Case 37938930 was created despite UNSUBSCRIBE in the subject; no LostEmail__c record.

- Failed check: `recordCount equals 0` actual 1
    - Query: `SELECT Id FROM Case WHERE Subject = 'Test-21-1796860386139 UNSUBSCRIBE from list' LIMIT 200`
- Failed check: `Id not_null` actual "no records"
    - Query: `SELECT Id, Subject__c FROM LostEmail__c WHERE Subject__c = 'Test-21-1796860386139 UNSUBSCRIBE from list' LIMIT 200`
- Failed check: `Subject__c equals Test-21-1796860386139 UNSUBSCRIBE from list` actual "no records"
    - Query: `SELECT Id, Subject__c FROM LostEmail__c WHERE Subject__c = 'Test-21-1796860386139 UNSUBSCRIBE from list' LIMIT 200`
- Diagnostic `SELECT Id, CaseNumber, Subject, Status, Origin__c, ContactId, CreatedDate FROM Case WHERE Subject LIKE '%1796860386139%' ORDER BY CreatedDate` returned 1 row(s): `[{"Id":"500WH00000gRIjrYAG","CaseNumber":"37938930","Subject":"Test-21-1796860386139 UNSUBSCRIBE from list","Status":"New","Origin__c":"My ASU","ContactId":"003WH000015IRLbYAO",}]`
- Diagnostic `SELECT Id, ParentId, Subject, Status, Incoming, HasAttachment, CreatedDate FROM EmailMessage WHERE ParentId IN ('500WH00000gRIjrYAG')` returned 2 row(s): `[{"Id":"02sWH00000OlMgnYAF","ParentId":"500WH00000gRIjrYAG","Subject":"Test-21-1796860386139 UNSUBSCRIBE from list","Status":"3","Incoming":true,"HasAttachment":false,},{"Id":"02sWH00000OlMgoYAF","ParentId":"500WH00000gRIjrYAG","Subject":"Email Received Request Number 37938930","Status":"3","Incoming":false,"HasAttachment":false,}]`
- Diagnostic `SELECT Id, FirstName, LastName, Email, CreatedDate FROM Contact WHERE Id IN ('003WH000015IRLbYAO')` returned 1 row(s): `[{"Id":"003WH000015IRLbYAO","FirstName":"Test","LastName":"Sender","Email":"rdavies3@asu.edu",}]`

### Test 27 FAIL (Case 37938938, 500WH00000gROinYAG)
Case Description is 31562 chars (expected 32000). Inbound TextBody is 33999 chars (expected 34000).

- Failed check: `Description char_length_equals 32000` actual ["length 31562"]
    - Query: `SELECT Id, Subject, Description, ContactId FROM Case WHERE Subject = 'Test-27-1796860746220' LIMIT 200`
- Failed check: `TextBody char_length_equals 34000` actual ["length 33999","length 32291"]
    - Query: `SELECT Id, ParentId, TextBody FROM EmailMessage WHERE ParentId = '500WH00000gROinYAG' LIMIT 200`
- Diagnostic `SELECT Id, CaseNumber, Subject, Status, Origin__c, ContactId, CreatedDate FROM Case WHERE Subject LIKE '%1796860746220%' ORDER BY CreatedDate` returned 1 row(s): `[{"Id":"500WH00000gROinYAG","CaseNumber":"37938938","Subject":"Test-27-1796860746220","Status":"New","Origin__c":"My ASU","ContactId":"003WH000015IRLbYAO",}]`
- Diagnostic `SELECT Id, ParentId, Subject, Status, Incoming, HasAttachment, CreatedDate FROM EmailMessage WHERE ParentId IN ('500WH00000gROinYAG')` returned 2 row(s): `[{"Id":"02sWH00000OlMyXYAV","ParentId":"500WH00000gROinYAG","Subject":"Test-27-1796860746220","Status":"3","Incoming":true,"HasAttachment":false,},{"Id":"02sWH00000OlMyYYAV","ParentId":"500WH00000gROinYAG","Subject":"Email Received Request Number 37938938","Status":"3","Incoming":false,"HasAttachment":false,}]`
- Diagnostic `SELECT Id, FirstName, LastName, Email, CreatedDate FROM Contact WHERE Id IN ('003WH000015IRLbYAO')` returned 1 row(s): `[{"Id":"003WH000015IRLbYAO","FirstName":"Test","LastName":"Sender","Email":"rdavies3@asu.edu",}]`

### Test 28 FAIL (Case 37938939, 500WH00000gRP0XYAW)
Inbound TextBody is 33999 chars (expected 34000); Case and Contact otherwise correct.

- Failed check: `TextBody char_length_equals 34000` actual ["length 33999","length 32291"]
    - Query: `SELECT Id, ParentId, TextBody FROM EmailMessage WHERE ParentId = '500WH00000gRP0XYAW' LIMIT 200`
- Diagnostic `SELECT Id, CaseNumber, Subject, Status, Origin__c, ContactId, CreatedDate FROM Case WHERE Subject LIKE '%1796860861547%' ORDER BY CreatedDate` returned 1 row(s): `[{"Id":"500WH00000gRP0XYAW","CaseNumber":"37938939","Subject":"Test-28-1796860861547","Status":"New","Origin__c":"My ASU","ContactId":"003WH000015IRLbYAO",}]`
- Diagnostic `SELECT Id, ParentId, Subject, Status, Incoming, HasAttachment, CreatedDate FROM EmailMessage WHERE ParentId IN ('500WH00000gRP0XYAW')` returned 2 row(s): `[{"Id":"02sWH00000OlIV9YAN","ParentId":"500WH00000gRP0XYAW","Subject":"Test-28-1796860861547","Status":"3","Incoming":true,"HasAttachment":false,},{"Id":"02sWH00000OlIVAYA3","ParentId":"500WH00000gRP0XYAW","Subject":"Email Received Request Number 37938939","Status":"3","Incoming":false,"HasAttachment":false,}]`
- Diagnostic `SELECT Id, FirstName, LastName, Email, CreatedDate FROM Contact WHERE Id IN ('003WH000015IRLbYAO')` returned 1 row(s): `[{"Id":"003WH000015IRLbYAO","FirstName":"Test","LastName":"Sender","Email":"rdavies3@asu.edu",}]`

## Other facts
- Tests 22B and 23B now pass (previously failing). Tests 22A/C, 23A/C pass.
- Test 18 LostEmail__c record: Subject__c is the reply subject, Sender__c is the sender address.
