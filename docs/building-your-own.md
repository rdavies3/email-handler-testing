# Building Your Own Inbound-Email Test Framework

This guide is for Salesforce admins and developers who want a test framework like this one for a different inbound-email handler, org, or channel. It assumes you are comfortable in a terminal. Everything here reflects the real code in this repo; file names are given so you can read the originals.

## 1. The core pattern

Every test does the same four things:

1. **Prepare**: create any records the test needs (an existing Case, a Contact).
2. **Send** a real email to the routing address of a sandbox, over SMTP.
3. **Wait** for Salesforce to process it (initial delay, then poll).
4. **Verify** outcomes with SOQL through SF CLI, and compare the results to assertions in the test file.

Real delivery is the point. An Apex unit test can call the handler directly, but it cannot show you what happens with real mail headers, Gmail rewriting, attachments, or the Salesforce email queue.

### Architecture

| Piece | Where | Role |
|-------|-------|------|
| Test case JSON | `tests/cases/test-XX-*.json` | One file per test: email to send, preconditions, SOQL checks and assertions |
| SMTP sender | `src/smtp-sender.js` | Resolves template variables, builds the message, sends it. Prints JSON with `messageId`, `subject`, `timestamp` |
| SMTP modes | `standardSmtp` / `manipulatedSmtp` in `credentials.json` | `standard` sends from your authenticated account. `manipulated` is a separate SMTP server that lets you control the From header |
| External config | `env-config.json`, `credentials.json` outside the repo | Per-environment addresses, org alias, timing, SMTP secrets. Validated by `src/config-loader.js` against `config/schema.json` |
| Config pointer | `.config-path` (gitignored) | One line pointing at the external config directory; managed by `src/config-resolver.js` |
| Orchestration | Kiro agent steering in `AGENTS.md` | Tells the agent how to run the loop: pick tests, create preconditions, send, poll, evaluate assertions, record results |
| Session JSON | `generated-emails/session-YYYY-MM-DD.json` | Per-test results, written as the session runs |
| PDF report | `src/report-generator.js` | Turns the session JSON into a shareable PDF (see the README's PDF Reports section) |

The test JSON files are the integration tests. The code in `src/` sends mail and builds reports; the agent (following `AGENTS.md`) reads each test file, runs its queries with `sf data query`, and judges the assertions. If you do not use Kiro, the same steps can be scripted in any language; the JSON format is the contract.

## 2. Building yours, step by step

### Step 1: Decide what to test

List the handler's behaviors as one sentence each ("reply to a closed Case creates a new Case", "a `.p7s` attachment is dropped"). Group them into categories. Each sentence becomes one test with one clear pass/fail outcome. Read the handler code or its spec first, so you test what it actually does.

### Step 2: Set up sandboxes and routing addresses

You need an address that routes to the handler in each sandbox. This repo uses `{env}_sandbox@asu.edu` (plus `1` and `2` variants as secondary and tertiary addresses for tests that need several). Configure the routing in Setup (Email-to-Case or your Email Service), and note any org-wide address the handler treats specially.

### Step 3: Authenticate SF CLI and pick aliases

```bash
sf org login web --alias myDevSB --instance-url https://mycompany--dev.sandbox.my.salesforce.com/
sf org display --target-org myDevSB --json
```

The alias goes in `orgAlias` in `env-config.json`. All Salesforce access in this project goes through `sf data query` and `sf data create record`; there is no REST or JSforce code to maintain.

### Step 4: External config and credentials safety

- Keep `env-config.json` and `credentials.json` outside the repo and point to them with `node src/config-resolver.js --set <dir>`.
- Both file names (and `credentials.*.json`, `.env*`, `.config-path`) are in `.gitignore`. Only `env-config.template.json` and `credentials.template.json` are tracked. Never paste real values into a template.
- Never type passwords into a chat or an agent prompt. Create the file with placeholders, open it in your editor, fill it in, then validate:

```bash
node src/config-loader.js --env DEV \
  --config /path/to/env-config.json \
  --credentials /path/to/credentials.json
```

- For Gmail, use an App Password (needs Google 2-Step Verification on the account), not your normal password.

### Step 5: Write a test case JSON

A minimal test (`tests/cases/test-04-text-body.json`, trimmed):

```json
{
  "id": "04",
  "name": "Text body creates case with full description",
  "category": "basic-creation",
  "description": "Technical description of what is verified",
  "plainSummary": "One sentence for admins; this is what the PDF report shows.",
  "emailProperties": {
    "to": "{{primary_email}}",
    "subject": "Test-04-{{timestamp}}",
    "textBody": "Body text for test 04.",
    "htmlBody": "<p>Body text for test 04.</p>",
    "attachments": [],
    "inlineImages": [],
    "fromNameOverride": null
  },
  "sendMethod": "eml",
  "preconditions": [],
  "verification": {
    "type": "case-created",
    "queries": [
      {
        "object": "Case",
        "filter": "Subject = 'Test-04-{{timestamp}}'",
        "assertions": [
          { "field": "Subject", "operator": "equals", "value": "Test-04-{{timestamp}}" }
        ]
      },
      {
        "object": "EmailMessage",
        "filter": "ParentId = '{{caseId}}'",
        "assertions": [
          { "field": "ParentId", "operator": "not_null" }
        ]
      }
    ]
  }
}
```

**Top-level fields**

| Field | Meaning |
|-------|---------|
| `id`, `name`, `category` | Identity. `id` is a zero-padded number with an optional A-C suffix (`22A`); this pattern is enforced for the `categories` map in `config/schema.json` |
| `description`, `plainSummary` | Technical text, and the one-sentence admin text the report uses |
| `emailProperties` | The email to send (single-email tests) |
| `emails` + `sendDelay` | Replaces `emailProperties` for multi-email tests. `sendDelay` is seconds between sends (default 10) |
| `sendMethod` | Informational. The agent chooses the SMTP mode from the category |
| `preconditions` | Records to create before sending |
| `verification` | `type` (hint: `case-created`, `no-case-created`, `no-new-case`, `case-status-changed`, `count-based`) and the `queries` list |

**Template variables**

| Variable | Resolved by | Value |
|----------|-------------|-------|
| `{{timestamp}}` | smtp-sender (printed in its JSON output) | Epoch milliseconds, generated per run, so every run has a unique subject |
| `{{primary_email}}`, `{{secondary_email}}`, `{{tertiary_email}}`, `{{org_wide_email}}` | smtp-sender, from `env-config.json` | Addresses for the target environment |
| `{{smtp_sender_email}}`, `{{sender_email}}` | smtp-sender and the agent, from `credentials.json` `senderEmail` | The account the mail is sent from |
| `{{smtp_sender_email_alt}}` | smtp-sender and the agent, from `environments.<ENV>.senderEmailAlt` | A second sender address. Optional: tests that use it are SKIPPED (exit code 4) when it is not set |
| `{{open_case_status}}` | The agent, from `environments.<ENV>.openCaseStatus` | An open Case Status that is neither New nor Re-Opened (default `Waiting on Customer`) |
| `{{caseId}}`, `{{thread_id}}`, `{{contactId}}` | The agent, from precondition outputs or an earlier query | IDs for records created before or during the test |
| `{{startTime}}` | The agent | Session start time, used in `CreatedDate >=` filters |

**Preconditions** are objects with a `type` and `fields`, for example (from test 24):

```json
{
  "type": "create-case",
  "fields": { "Subject": "Test-24-{{timestamp}} Original Case", "Status": "New", "Origin__c": "Email" },
  "outputs": ["caseId", "thread_id"]
}
```

Types in use: `create-case`, `create-case-null-checksum` (a Case made by CLI so it has no checksum, test 29), `ensure-contact` (find or create a Contact), `ensure-contacts`, `ensure-car`. `outputs` names the values later queries can use as template variables.

**Verification queries** have an `object`, a `filter` (the SOQL WHERE clause) and `assertions`. Each assertion has a `field`, an `operator` and usually a `value`.

- Operators used across the test files: `equals`, `not_null`, `contains`, `not_contains`, `starts_with`, `greater_than_or_equal`, `char_length_equals`, `char_length_gte`, plus `any` and `report_observed` for checks that only record what was seen. The operators are evaluated by the agent from the list in `AGENTS.md` (Step 3.6), and `config/schema.json` only validates `env-config.json`, so a new operator must be added to `AGENTS.md`, not to the schema.
- Count checks use a pseudo-field: `recordCount` (number of rows returned, for any object), and in some tests `COUNT` or `cnt`.
- Generated bodies: put `{{body_generator:chars=N}}`, `{{body_generator:size=N}}` or `{{body_generator:html=N}}` in `textBody` or `htmlBody`; `smtp-sender.js` expands them at send time, and text around the placeholder is kept.
- A field can be a relationship path, such as `ContentDocument.Title`. Read it from the nested object in `result.records`; a runner that reads only flat keys will see `null` and report a false failure.

**Multi-email tests** (11-14): put the messages in `emails`. Each entry takes the same properties as `emailProperties`, and may add `fromAddress` (a template variable or literal address) to send from different senders. Test 14 uses `{{secondary_email}}` and `{{tertiary_email}}`. A single-email test can set `from` inside `emailProperties` (test 10 uses `{{org_wide_email}}`).

**Attachments** are listed in `emailProperties.attachments` with `filename`, `path` (under `generated-emails/attachments/`, built by `src/attachment-generator.js`), `contentType` and `size`. Test 16 shows the full verification, including `ContentDocument.ContentSize`.

### Step 6: Pick the SMTP mode

| Need | Mode |
|------|------|
| Plain test mail from your own account | `standard` (Gmail with an App Password works) |
| A From address or From name that differs from the account (loop prevention, different senders, name-to-Contact matching) | `manipulated`, pointing at an SMTP server you control |

Choose `manipulated` only when the From header is the thing under test. The agent picks the mode from the category, so add the new category to that rule in `AGENTS.md` if it needs `manipulated`.

### Step 7: Add a category

1. Add the category name and its test IDs to `categories` in `env-config.json` (names match `^[a-z][a-z0-9-]*$`; IDs match `^[0-9]+[A-C]?$`). Update `env-config.template.json` too.
2. Set the same `category` in each test file.
3. Add the category and its SMTP mode to the tables in `AGENTS.md` and the README if it differs from the defaults.

### Step 8: Extend the report

The report reads the session JSON, so new tests appear with no code change as long as the agent writes their result (`id`, `name`, `status`, `cases[]`, and a `failure` object with `expected`, `actual`, `details` on FAIL/ERROR). `plainSummary` in the test file supplies the description. To change the layout, edit `src/report-generator.js`. Use `rootCauses[]` in the session JSON to group related failures.

## 3. What is ASU-specific and what is reusable

**Reusable as-is**

- `src/smtp-sender.js` (modes, template variables, multi-email, envelope handling), `src/config-loader.js`, `src/config-resolver.js`, `src/report-generator.js`, `src/attachment-generator.js`, `src/body-generator.js`
- The test JSON structure, the assertion model, and the session JSON and PDF flow
- The `.gitignore` patterns and template-file approach for secrets
- The run loop described in `AGENTS.md`

**Replace for your org**

| Item | Where | Change to |
|------|-------|-----------|
| Aliases `entDevSB`, `entQaSB`, `entUatSB` | README, `AGENTS.md`, session examples | Your SF CLI aliases |
| Routing addresses `{env}_sandbox@asu.edu` and instance URLs | README, `AGENTS.md`, `env-config.json` | Your addresses and Lightning URLs |
| Environment names `DEV`, `QA`, `UAT` | `config/schema.json` (`^(DEV\|QA\|UAT)$`) | Edit the pattern if you use other names |
| Objects and fields: `Origin__c`, `Thread_Id__c`, `Email_Case_Filter__c` (the handler's spam/filter records, a precondition for test 21), `LostEmail__c` (`Subject__c`, `Sender__c`, `Cause__c`), `Initial_Request_Sent_To_Addresses__c`, `Email_Logging__c.Attachment_Logging__c` | `tests/cases/*.json`, preconditions | Your own objects and fields (confirm with describe, see below) |
| Handler behaviors: `ref:_XXXXX._YYYYY:ref` thread IDs, dedup on subject + body + sender, spam terms, accepted attachment types, Case Assignment Rules, rejection email and LostEmail logging | The tests themselves | Rewrite the tests to match your handler |
| SMTP hosts for the manipulated server | `credentials.json` | Your own server |
| Test Contacts such as `Test Contact Alpha` | Preconditions in 22/23 | Contacts that suit your data |

## 4. Lessons learned and pitfalls

- **Check storage models against the real org.** The current handler stores attachments as `ContentVersion` files linked to the inbound **EmailMessage** through `ContentDocumentLink`. Older handlers wrote `Attachment` records on the Case. Querying the Case id returns 0 rows for the new model. Query:

  ```sql
  SELECT ContentDocument.Title, ContentDocument.ContentSize
  FROM ContentDocumentLink
  WHERE LinkedEntityId IN (SELECT Id FROM EmailMessage WHERE ParentId = '<CaseId>')
  ```

  Orgs on different handler versions will give different results for the same test.
- **Verify against evidence, not assumptions.** Describe the object before you write an assertion. A real example: tests used `Case.Origin`, which does not exist in these orgs; the field is `Origin__c`.

  ```bash
  sf sobject describe --sobject Case --target-org myDevSB --json
  ```

- **Do not assert on `EmailMessage.Status`.** The handler never sets it, so every EmailMessage in the orgs checked (inbound, auto-replies, replies) has the same value (`3`, Sent). Assert on `Incoming` or on counts instead.
- **Gmail overwrites the From address.** Sending through Gmail always shows your account as the sender. Spoofing a From address or name needs a separate SMTP server (the `manipulatedSmtp` block).
- **Envelope sender vs From header.** `smtp-sender.js` uses the SMTP login as the envelope sender and puts the test's address in the From header. Handlers read the header, but your mail server may check the envelope. If a spoofed sender is rejected or rewritten, look at both.
- **Duplicate detection swallows repeat emails.** Handlers that checksum subject and body will drop a second identical send. Keep `{{timestamp}}` in every subject, and use unique body content when you rerun large-body tests on the same day.
- **Queue lag for large bodies.** Bodies from 512KB to 16MB can take about 5 minutes to arrive, and smaller ones sometimes arrive after larger ones. Use a longer total poll window for those tests (`timing.bodySizePollWindow`, default 300 seconds, minimum 30) instead of the normal 5 retries at 10 seconds.
- **Preconditions need a realistic setup.** A reply test whose precondition Case had no Contact failed inside the handler (a null Contact in the auto-reply code), so the reply was never logged. Give precondition Cases the Contact a real customer would have.
- **Read nested JSON for relationship fields.** See the operators section above.
- **A failed run is not always a handler bug.** Before reporting one, check the field names, the org's handler version, the sender, and the poll window.

## 5. Checklist: adding a new test

1. Write the expected behavior in one sentence and choose the category.
2. Describe every object and field you will query; confirm the names exist in each target org.
3. Copy a similar test file as `tests/cases/test-XX-description.json` (zero-padded number).
4. Set `id`, `name`, `category`, `description` and `plainSummary`.
5. Put `{{timestamp}}` in the subject, and make the body unique if dedup applies.
6. Set `to` to `{{primary_email}}` (or secondary/tertiary). Add `from`, `fromAddress` or `fromNameOverride` only if the sender is under test, and then use `manipulated` mode.
7. Add preconditions, with `outputs` for any ID you will use later.
8. Write the queries and assertions. Use counts for "no Case created" tests, and relationship paths where needed.
9. Add the ID to the category in `env-config.json` and the template, and to the test table in the README.
10. Send it once against a sandbox, check the records in Salesforce by hand, and confirm the assertions match what you see.
11. Run it again to confirm the unique subject avoids dedup, and check the PDF row.
