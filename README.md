# Email Handler Testing Framework

Automated testing framework for validating a Salesforce Email-to-Case handler (`CaseInboundEmailHandler.cls`). The framework sends test emails via SMTP, orchestrates their delivery to Salesforce sandbox environments, and verifies expected outcomes via SF CLI SOQL queries.

## Getting Started

This project is designed to be set up interactively with the Kiro AI agent. Open the project in Kiro and use the following prompt to get started:

> **"Help me set up the email handler testing framework."**

The agent will walk you through:
1. Checking prerequisites (Node.js, SF CLI)
2. Authenticating to your Salesforce sandbox(es)
3. Choosing where to store config files (Keybase or local)
4. Creating your environment and credentials configuration
5. Validating everything works

Once set up, run the full test suite with:

> **"Run all tests against DEV."**

The rest of this README covers how things work under the hood — useful if you want to understand the architecture, troubleshoot, or run things manually.

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Quick Start (Manual)](#quick-start-manual)
- [Configuration](#configuration)
- [Salesforce Configuration](#salesforce-configuration)
- [Credentials Setup](#credentials-setup)
- [Running Tests](#running-tests)
- [How Verification Works](#how-verification-works)
- [Troubleshooting](#troubleshooting)
- [Test Case Reference](#test-case-reference)
- [Project Structure](#project-structure)
- [PDF Reports](#pdf-reports)
- [Building Your Own Test Framework](#building-your-own-test-framework)

---

## Prerequisites

The following software must be installed on your Mac before using this framework.

| Software | Minimum Version | Purpose |
|----------|----------------|---------|
| macOS | 13 (Ventura) | Operating system |
| Homebrew | any | Installing other tools |
| Salesforce CLI (sf) | 2.0 | Querying Salesforce, creating test data |
| Node.js | 18.0 | SMTP sending, config validation, report generation |

### Installing Prerequisites

```bash
# Check/install Homebrew
which brew || /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install Node.js
brew install node

# Install Salesforce CLI
brew install sf

# Verify
node --version   # v18+ required
sf --version     # @salesforce/cli/2.x.x required
```

### Install Node.js Dependencies

```bash
cd email-handler-testing
npm install
```

---

## Quick Start (Manual)

```bash
# 1. Clone the repository
git clone <repository-url>
cd email-handler-testing

# 2. Install dependencies
npm install

# 3. Set up external configuration (interactive — see Configuration section)
# The Kiro setup agent walks you through this interactively

# 4. Authenticate SF CLI to your sandbox(es)
sf org login web --alias entDevSB --instance-url https://asu--dev.sandbox.my.salesforce.com/
sf org login web --alias entQaSB --instance-url https://asu--qa.sandbox.my.salesforce.com/
sf org login web --alias entUatSB --instance-url https://asu--uat.sandbox.my.salesforce.com/

# 5. Run tests interactively via Kiro test execution agent
# Or run a single test directly:
node src/smtp-sender.js --test-case tests/cases/test-04-text-body.json \
  --env-config /path/to/env-config.json \
  --credentials /path/to/credentials.json \
  --env DEV --mode standard
```

---

## Configuration

Configuration files are stored **outside** the repository to protect credentials. A pointer file (`.config-path`) tells the framework where to find them.

### Config Directory Options

You can store your config files wherever makes sense for your workflow:

| Option | Path | Best for |
|--------|------|----------|
| **Keybase (recommended)** | `/Volumes/Keybase/private/<username>/` | Encrypted, syncs across machines |
| **Local user config** | `~/.config/email-handler-testing/` | Simple local setup, no extra tools |

Both options keep credentials out of the repo. Keybase is nice if you code on multiple machines — the config follows you. Otherwise `~/.config/` works perfectly.

### Config Directory Contents

| File | Purpose |
|------|---------|
| `env-config.json` | Environment-specific settings (email addresses, org aliases, timing) |
| `credentials.json` | SMTP credentials (Gmail App Password, manipulated SMTP) |

### Setting Up the Config Pointer

```bash
# Option A: Keybase (encrypted, portable across machines)
node src/config-resolver.js --set "/Volumes/Keybase/private/yourname/"

# Option B: Local ~/.config directory
mkdir -p ~/.config/email-handler-testing
node src/config-resolver.js --set ~/.config/email-handler-testing/

# Validate the pointer and config files
node src/config-resolver.js --validate
```

### Environment Configuration (env-config.json)

Each environment (DEV, QA, UAT) has:

| Field | Description |
|-------|-------------|
| `emailAddresses.primary` | Main Email-to-Case routing address |
| `emailAddresses.secondary` | Secondary routing address |
| `emailAddresses.tertiary` | Tertiary routing address |
| `orgAlias` | SF CLI alias for this org |
| `orgWideEmailAddress` | Org-wide email (used for loop prevention) |
| `senderEmailAlt` | Optional (`null` by default). A second sender address, used as the From address by tests 23A-23C (variable `{{smtp_sender_email_alt}}`). It must be a made-up or team-owned address you can send from through the `manipulated` SMTP server, never a real person's. **Required to run 23A-23C: when it is `null` or absent those tests report SKIPPED with the reason and nothing is sent.** |
| `openCaseStatus` | Optional. An open Case Status of the target org that is neither `New` nor `Re-Opened`; test 08 creates its precondition Case in this status (variable `{{open_case_status}}`). Default `Waiting on Customer`, taken from the Confluence plan (test 17: "something like Waiting on Customer"). **Unverified against the org's Status picklist: set it to a real value if the default is not in the picklist.** |
| `acceptedAttachmentTypes` | File extensions the handler accepts |
| `spamFilterTerms` | Keywords that block Case creation |
| `timing` | `initialDelay`, `maxRetries`, `retryInterval` for polling. Optional `bodySizePollWindow` (seconds, default 300, minimum 30) is the longer total poll window for body-size tests 30-35, whose emails lag about 5 minutes in the Salesforce queue. When absent, the default of 300 applies. |

#### Template variables for senders and statuses

| Variable | Value |
|----------|-------|
| `{{smtp_sender_email}}`, `{{sender_email}}` | `senderEmail` from `credentials.json` (the account the mail is sent from) |
| `{{smtp_sender_email_alt}}` | `environments.<ENV>.senderEmailAlt` in `env-config.json`; tests that use it are SKIPPED when it is not set |
| `{{open_case_status}}` | `environments.<ENV>.openCaseStatus` (default `Waiting on Customer`) |

`node src/config-loader.js --env <ENV>` prints all of them (`senderEmail`, `senderEmailAlt`, `openCaseStatus`). `node src/smtp-sender.js` exits with code 4 and prints `"status":"SKIPPED"` and a `reason` when a test needs a variable that is not configured; it sends nothing.

#### Email Address Convention

| Environment | Primary | Secondary | Tertiary |
|-------------|---------|-----------|----------|
| DEV | dev_sandbox@asu.edu | dev_sandbox1@asu.edu | dev_sandbox2@asu.edu |
| QA | qa_sandbox@asu.edu | qa_sandbox1@asu.edu | qa_sandbox2@asu.edu |
| UAT | uat_sandbox@asu.edu | uat_sandbox1@asu.edu | uat_sandbox2@asu.edu |

#### SF CLI Org Alias Mapping

| Environment | Alias | Login URL |
|-------------|-------|-----------|
| DEV | entDevSB | https://asu--dev.sandbox.my.salesforce.com/ |
| QA | entQaSB | https://asu--qa.sandbox.my.salesforce.com/ |
| UAT | entUatSB | https://asu--uat.sandbox.my.salesforce.com/ |

### Validating Configuration

```bash
# Validate config resolution (pointer + file existence)
node src/config-resolver.js --validate

# Validate config loading for a specific environment
node src/config-loader.js --env DEV \
  --config /path/to/env-config.json \
  --credentials /path/to/credentials.json
```

---

## Salesforce Configuration

### Authenticating SF CLI

```bash
# Authenticate to each sandbox (use the instance URL for your sandbox)
sf org login web --alias entDevSB --instance-url https://asu--dev.sandbox.my.salesforce.com/
sf org login web --alias entQaSB --instance-url https://asu--qa.sandbox.my.salesforce.com/
sf org login web --alias entUatSB --instance-url https://asu--uat.sandbox.my.salesforce.com/

# Verify authentication
sf org display --target-org entDevSB --json
```

### Email-to-Case Routing

Verify that Email-to-Case is configured in your sandbox:

1. **Setup > Feature Settings > Service > Email-to-Case** — ensure enabled
2. Routing addresses must match the `emailAddresses` in your `env-config.json`
3. The routing address must point to your `CaseInboundEmailHandler` Apex class

### Test Contacts

Several tests require specific Contacts:

```bash
# Create Contacts for contact-matching tests (22/23)
sf data create record --sobject Contact \
  --values "FirstName='Test' LastName='Contact Alpha' Email='salesforce@carl.me'" \
  --target-org entDevSB

sf data create record --sobject Contact \
  --values "FirstName='Test' LastName='Contact Beta' Email='salesforce@carl.me'" \
  --target-org entDevSB
```

### Org-Wide Email Address

Test 10 (loop prevention) uses the org-wide email address. Verify in **Setup > Email > Organization-Wide Addresses**.

---

## Credentials Setup

Credentials are stored in `credentials.json` in the external config directory.

### Structure

```json
{
  "senderEmail": "yourname@asu.edu",
  "standardSmtp": {
    "host": "smtp.gmail.com",
    "port": 587,
    "secure": false,
    "auth": {
      "username": "yourname@asu.edu",
      "password": "YOUR_GMAIL_APP_PASSWORD"
    }
  },
  "manipulatedSmtp": {
    "host": "mail.carl.me",
    "port": 465,
    "secure": false,
    "auth": {
      "username": "salesforce@carl.me",
      "password": "YOUR_SMTP_PASSWORD"
    }
  }
}
```

### SMTP Modes

| Mode | Config Block | Used By | Purpose |
|------|-------------|---------|---------|
| `standard` | `standardSmtp` | every test except those below (including 22A-22C, which change only the From display name) | Send from authenticated Gmail account |
| `manipulated` | `manipulatedSmtp` | Tests 10, 14, 23A-23C | Control the From address (spoofing) |

The mode is chosen from each test's `"sendMethod"` (`smtp-manipulated` selects the second server). `--mode` on the command line only overrides that for debugging.

### Gmail App Password Setup

The standard SMTP uses Gmail with an App Password (NOT your regular password):

1. **Enable 2-Step Verification**: https://myaccount.google.com/signinoptions/two-step-verification
2. **Create App Password**: https://myaccount.google.com/apppasswords — name it "Email Testing"
3. Paste the 16-character password into `credentials.json`

### Port 465 Auto-Secure

The smtp-sender automatically forces `secure: true` when port 465 is configured, regardless of the `secure` field in credentials. This means you can leave `"secure": false` in the config — port 465 always uses implicit TLS.

### Server certificates

`smtp-sender.js` verifies the SMTP server's TLS certificate (the app password crosses that connection). If your own test server uses a self-signed certificate, add `"allowSelfSignedCertificate": true` to that block (`standardSmtp` or `manipulatedSmtp`) in `credentials.json`. Never set it for Gmail.

### Security Notes

- `credentials.json` is stored on an encrypted volume outside the repo
- Never commit credentials to version control
- The `.config-path` pointer file is gitignored (it is machine-specific); each machine creates its own with `node src/config-resolver.js --set <dir>`
- `credentials.json` and `env-config.json` (and variants like `credentials.prod.json`) are gitignored. Only the `*.template.json` files are tracked. Never copy real values into a template.

---

## Confluence plan numbers

The QA plan on Confluence numbers its tests 1 to 30; this framework numbers them 02 to 40. `docs/confluence-test-mapping.md` maps one to the other and marks each plan test Covered, Partly, Not covered or Not automatable. Each test JSON has a `confluence` field with its plan number(s).

## Org Preflight (read-only)

`node src/org-preflight.js --env QA` reads the sandbox configuration the tests assume and lists which tests would be **SKIPPED** (never FAIL) because the org lacks it: `Email_Case_Filter__c` rows (test 21), `Email_Logging__c` flags (Spam, Attachment), `Valid Attachment Types`, `Attachment Limit`, `Reopen Closed Case Threshold`, the rejected-attachment template, Case Assignment Rules for the three aliases, the org-wide address, and the Case Status values of tests 07 and 08. It also refuses to continue on a non-sandbox org, and warns when a spam filter would reject every test email. It runs only SELECT queries; `--dry-run` prints them without connecting, `--json` prints a machine readable result. The AI agent runs it before the tests (AGENTS.md Step 1.5).

## Running Tests

### All Tests via SMTP

All 46 tests are sent via SMTP. The `smtp-sender.js` module handles email delivery and returns a JSON result with the generated timestamp for immediate verification:

```bash
node src/smtp-sender.js \
  --test-case tests/cases/test-04-text-body.json \
  --env-config /path/to/env-config.json \
  --credentials /path/to/credentials.json \
  --env DEV \
  --mode standard
```

Output:
```json
{"success":true,"messageId":"<abc@asu.edu>","subject":"Test-04-1784847763576","timestamp":"1784847763576"}
```

Pass `--timestamp <digits>` (alias `--run-id`) to fix the value of `{{timestamp}}`. The runner generates one value per test, uses it in the precondition Case subject, and passes the same value to the sender, so the precondition, the email and the queries all agree. Without it the sender uses `Date.now()`.

Attachment and inline image files are found relative to the project root (any working directory works). If a file under `generated-emails/attachments/` is missing, the sender generates the whole set first (the same files as `npm run generate-data`); a file that is still missing is an error.

The `timestamp` and `subject` fields allow immediate SOQL verification without guessing:

```bash
sf data query --query "SELECT Id, Subject FROM Case WHERE Subject = 'Test-04-1784847763576'" \
  --target-org entDevSB --json
```

### Interactive Test Execution (Kiro Agent)

The recommended way to run tests is via the Kiro test execution agent, which handles:
- Sending emails via the appropriate SMTP mode
- Creating precondition Cases (for lifecycle/threading tests)
- Polling Salesforce for results
- Evaluating assertions
- Generating PDF reports

### Multi-Email Tests

Tests with an `emails` array (e.g., test 11 for dedup, test 14 for different senders) are handled natively by the smtp-sender. It sends each email with a configurable `sendDelay` between them and shares a single timestamp across the batch.

### Test Modes by Category

| Category | SMTP Mode | Notes |
|----------|-----------|-------|
| basic-creation (02-06, 36, 41, 42) | standard | 36 sends a real inline image |
| lifecycle (07-09) | standard | Requires precondition Cases with thread IDs |
| loop-prevention (10) | **manipulated** | Spoofs From as org-wide address |
| duplicates (11-13, 39, 40) | standard | Multiple emails per test (39: two short bodies ending in CRLF, 30 s apart; 40: two 34K bodies, 30 s apart) |
| duplicates (14) | **manipulated** | Requires different From addresses |
| attachments (15-20, 38) | standard | Some require precondition Cases; 38 needs `Email_Logging__c.Attachment_Logging__c` on |
| spam-filter (21) | standard | |
| contact-matching (22) | standard | Controls From display name only |
| contact-matching (23) | **manipulated** | Sends from the alternate address and controls the display name |
| threading (24-26) | standard | Requires precondition Cases |
| long-body (27-28, 37) | standard | Uses large generated bodies (37: 33K HTML plus 33K text) |
| checksum-null (29) | standard | Requires precondition CLI-created Case |
| body-size (30-35) | standard | 512KB through 16MB bodies |

---

## How Verification Works

After sending an email, the framework queries Salesforce to verify the handler processed it correctly.

### Case Creation Verification

```bash
sf data query --query "SELECT Id, Subject, CaseNumber FROM Case WHERE Subject = 'Test-XX-{{timestamp}}'" \
  --target-org entDevSB --json
```

### Attachment Verification

**Important:** The current handler stores attachments as Lightning files (`ContentVersion`), linked by `ContentDocumentLink` to the inbound **EmailMessage**. Since SFE-105933 each file is linked to the inbound EmailMessage **only**, with `Visibility = 'AllUsers'`; there is no Case link (My ASU finds the files through the Case's emails; PR #9472 had linked them to the Case too). They are no longer legacy `Attachment` records. Before that change (QA handler modified 2026-10-21) files were linked only to the EmailMessage and a query on the Case id returned 0 rows; run these tests only against a handler that has SFE-105933, otherwise the no-Case-link checks fail. The DEV handler (modified 2026-12-07) still wrote legacy `Attachment` records on the Case when last run, so attachment tests 05, 06, 15, 16, 19 and 20 are expected to fail in DEV until the new storage is deployed there.

```sql
-- CORRECT: files are linked to the EmailMessage(s) on the Case
SELECT ContentDocument.Title, ContentDocument.FileExtension, ContentDocument.ContentSize
FROM ContentDocumentLink
WHERE LinkedEntityId IN (SELECT Id FROM EmailMessage WHERE ParentId = '<CaseId>')

-- Email files carry AllUsers
SELECT ContentDocument.Title, Visibility
FROM ContentDocumentLink
WHERE LinkedEntityId IN (SELECT Id FROM EmailMessage WHERE ParentId = '<CaseId>') AND Visibility = 'AllUsers'

-- Since SFE-105933 there is no Case link: this returns 0 rows for email files
SELECT ContentDocument.Title FROM ContentDocumentLink WHERE LinkedEntityId = '<CaseId>'

-- Not used any more (legacy): Attachment records on the Case
SELECT Id, Name, BodyLength FROM Attachment WHERE ParentId = '<CaseId>'
```

`ContentDocument.Title` includes the file extension (for example `test-small.txt`), and `ContentDocument.ContentSize` is the size in bytes. Filtered attachments (`.p7s`) and rejected types produce no `ContentDocumentLink` rows on the EmailMessage or on the Case, so tests 17 and 18 assert a count of 0 for both. Tests 05, 06, 15, 16, 19, 20 and 36 also assert one Case link per stored file with `Visibility = 'AllUsers'`. The lost-email path (tests 18 and 38) links its file only to the LostEmail__c. The test case JSON files use `"object": "ContentDocumentLink"` with this filter; assertion fields may use relationship paths such as `ContentDocument.Title`.

#### Inline Images (CID)

`src/smtp-sender.js` sends `emailProperties.inlineImages` as real inline MIME parts (`buildInlineAttachments`: nodemailer attachment with `cid` set to `contentId` and `contentDisposition: 'inline'`), so the email carries a `Content-ID` header and the HTML can reference it as `<img src="cid:...">`. This applies to single-email tests only: the `emails` array path (tests 11-14, 39, 40) sends text and HTML bodies but no attachments or inline images.

Test 06 uses it. In a QA run of test 06 the handler stored the image as a file linked to the inbound EmailMessage and rewrote the `cid:` reference in `HtmlBody` to `/sfc/servlet.shepherd/version/download/<ContentVersionId>` (recorded in `.agents/tasks/sync-handler-tests/status-and-gaps.md`). That form only downloads the file and Dawn's image did not display, so PR #9472 changes it to `/sfc/servlet.shepherd/version/renditionDownload?rendition=ORIGINAL_Png&versionId=<ContentVersionId>`, which does render inline. Tests 06 and 36 assert the new form and the Case link. Whether the rewritten URL actually renders as an image in the Case Feed is not something a SOQL check can prove.

### Threading Verification

The handler recognizes thread IDs in both subject and body:
- **Subject**: `ref:_XXXXX._YYYYY:ref` anywhere in the subject line
- **Body**: `ref:_XXXXX._YYYYY:ref` in the email body text

Thread IDs are stored on Cases in the `Thread_Id__c` custom field.

### Deduplication Verification

The handler deduplicates based on a combination of subject + body + sender address. Emails with identical content from the same sender produce only one Case. Different subjects, different bodies, or different senders each result in separate Cases.

### Polling Strategy

Salesforce processing takes 15-60 seconds. The framework uses:
- **Initial delay**: 30 seconds (configurable)
- **Retry polling**: Up to 5 attempts, 10 seconds apart
- **Large emails**: May take 2-5 minutes (especially body-size tests 30-35)

---

## Troubleshooting

### SF CLI Authentication Issues

```bash
# Re-authenticate
sf org login web --alias entDevSB --instance-url https://asu--dev.sandbox.my.salesforce.com/

# Verify
sf org display --target-org entDevSB --json
```

### SMTP Connection Timeout

**Port 465 (manipulated SMTP):** The smtp-sender auto-forces `secure: true` for port 465. If you still get timeouts:

```bash
# Check connectivity
nc -z -w 5 mail.carl.me 465

# Check for firewall/VPN blocking
```

**Port 587 (Gmail):** Ensure your App Password is valid. Gmail may revoke App Passwords if 2-Step Verification is disabled.

### Configuration Not Found

```bash
# Check config pointer
cat .config-path

# Verify the path is accessible
node src/config-resolver.js --validate

# Common issues:
# - Keybase users: volume not mounted (open Keybase app first)
# - Local users: ~/.config/email-handler-testing/ directory doesn't exist
```

### Attachments Not Found in Verification

If a query finds no attachments, check the storage model of the org. Newer handlers link files to the **EmailMessage**, older ones write `Attachment` records on the **Case**:
```bash
# Get the Case ID
sf data query --query "SELECT Id FROM Case WHERE Subject = 'Test-15-...'" --target-org entQaSB --json
# Newer handler: files linked to the EmailMessage
sf data query --query "SELECT ContentDocument.Title, ContentDocument.ContentSize FROM ContentDocumentLink WHERE LinkedEntityId IN (SELECT Id FROM EmailMessage WHERE ParentId = '<CaseId>')" --target-org entQaSB --json
# Older handler: legacy Attachment records on the Case
sf data query --query "SELECT Id, Name, BodyLength FROM Attachment WHERE ParentId = '<CaseId>'" --target-org entDevSB --json
```

### Body-Size Tests Processing Slowly

Tests 30-35 send bodies from 512KB to 16MB. Salesforce may take 2-5 minutes to process larger emails. The smaller emails (30-32) sometimes arrive *after* larger ones (33-35) due to Salesforce's email processing queue ordering. This is normal — just wait longer.

### Duplicate Detection Interference

If you run the same body-size tests multiple times in one day, deduplication may kick in (the handler checksums the body). Use unique body content for each run, or wait for the dedup window to expire.

---

## Test Case Reference

### Test Summary Table

| Test ID | Category | Description | SMTP Mode | Special Setup |
|---------|----------|-------------|-----------|---------------|
| 02 | basic-creation | Empty body creates Case with subject | standard | None |
| 03 | basic-creation | Empty subject → "Email Received From: sender" | standard | None |
| 04 | basic-creation | Text body stored in Case.Description | standard | None |
| 05 | basic-creation | Attachments stored as files linked to the EmailMessage | standard | None |
| 06 | basic-creation | Inline image (CID) stored as file on EmailMessage, `cid:` rewritten in HtmlBody | standard | Generated test files |
| 07 | lifecycle | Reply to closed Case — Case is reopened (Status `Re-Opened`) | standard | Closed Case precondition; `Reopen Closed Case Threshold` > 0 |
| 08 | lifecycle | Reply to open Case — Status becomes `Customer Replied` | standard | Open Case precondition in `openCaseStatus` (not New, not Re-Opened; default `Waiting on Customer`, unverified) |
| 09 | lifecycle | Reply with thread ID — no new Case | standard | Case precondition |
| 10 | loop-prevention | Email from org-wide address: one Case, one auto-response, no second Case or inbound reply (plan test 8) | **manipulated** | Org-wide email configured; the routing address has an auto-response |
| 11 | duplicates | Exact duplicate → 1 Case | standard | None |
| 12 | duplicates | Same subject, diff body → 2 Cases | standard | None |
| 13 | duplicates | Diff subject, same body → 2 Cases | standard | None |
| 14 | duplicates | Same content, diff senders → 2 Cases | **manipulated** | None |
| 15 | attachments | Small .txt attachment stored as file on EmailMessage | standard | Generated test files |
| 16 | attachments | Large .pdf attachment stored as file on EmailMessage | standard | Generated test files |
| 17 | attachments | .p7s attachment silently dropped | standard | Generated test files |
| 18 | attachments | Rejected type (.xyz) on reply → email dropped | standard | Case precondition |
| 19 | attachments | Accepted type (.txt) on reply → stored as file on EmailMessage | standard | Case precondition |
| 20 | attachments | .p7s dropped, valid attachment kept | standard | Generated test files |
| 21 | spam-filter | Spam term in subject blocks Case creation | standard | Spam filter records |
| 22A | contact-matching | Matching From Name → correct Contact | standard | Contact precondition |
| 22B | contact-matching | Non-matching From Name → new Contact created | standard | Contact precondition |
| 22C | contact-matching | Blank From Name → email-only match | standard | Contact precondition |
| 23A | contact-matching | Matching From Name (variant 2) | **manipulated** | Contact precondition |
| 23B | contact-matching | Non-matching From Name (variant 2) | **manipulated** | Contact precondition |
| 23C | contact-matching | Blank From Name (variant 2) | **manipulated** | Contact precondition |
| 24 | threading | Thread ID in subject → threads to Case | standard | Case precondition |
| 25 | threading | Thread ID in body → threads to Case | standard | Case precondition |
| 26 | threading | Invalid thread ID → new Case | standard | None |
| 27 | long-body | 34K char body — Description truncated at 31,500 characters | standard | Single Contact for the sender |
| 28 | long-body | 34K char body — multiple Contact match, Description is the 62-character duplicate-Contact note plus 31,500 characters (31,562) | standard | Multiple Contacts |
| 29 | checksum-null | CLI-created Case (null checksum, linked to the sender's Contact) doesn't block new Case | standard | Contact for the sender plus CLI Case precondition |
| 30 | body-size | 512KB body → Case created | standard | None |
| 31 | body-size | 1MB body → Case created | standard | None |
| 32 | body-size | 2MB body → Case created | standard | None |
| 33 | body-size | 4MB body → Case created | standard | None |
| 34 | body-size | 8MB body → Case, Description of at least 31,500 characters, one inbound EmailMessage | standard | None |
| 35 | body-size | 16MB body (exactly 16 MiB, the plan's boundary) → Case, Description of at least 31,500 characters, one inbound EmailMessage | standard | None; the mail provider must accept the message |
| 36 | basic-creation | Inline image in HTML email: stored as file on EmailMessage, `cid:` gone, `/sfc/servlet.shepherd/version/renditionDownload?rendition=ORIGINAL_Png&versionId=` URL in HtmlBody, file linked to the EmailMessage only, with AllUsers (Dawn's QA test 7) | standard | Generated test files |
| 37 | long-body | 33K HTML body plus 33K text body kept in full on the EmailMessage (Dawn's QA test 24) | standard | None |
| 38 | attachments | Lost email holds the accepted file as a File and has no legacy Attachment record (Dawn's QA test 25) | standard | `Attachment_Logging__c` on |
| 39 | duplicates | Same short (300 character) body ending in CRLF CRLF sent twice → 1 Case (plan test 9A with a trailing newline, Dawn's QA test 27). May fail: a failure is the finding | standard | Single Contact for the sender |
| 40 | duplicates | LONG-BODY variant: same 34K body sent twice → 1 Case. The trailing newlines are cut off at 31,500 characters, so this does not test trailing whitespace. May fail: a failure is the finding | standard | Single Contact for the sender |
| 41 | basic-creation | No subject, no body, one attachment: Description "Attachment received at" (Confluence plan test 4) | standard | `txt` valid in the org |
| 42 | basic-creation | No subject, no body, no attachment: Description "without email body or attachment" (plan test 5) | standard | None |

---

## Project Structure

```
email-handler-testing/
├── README.md                          # This file
├── AGENTS.md                          # AI agent steering configuration
├── package.json                       # Node.js dependencies and scripts
├── .config-path                       # Pointer to external config directory
├── env-config.template.json           # Template for env-config.json
├── credentials.template.json          # Template for credentials.json
│
├── src/                               # Node.js modules
│   ├── smtp-sender.js                 # SMTP sending (all tests)
│   ├── eml-generator.js               # EML file creation (legacy)
│   ├── config-loader.js               # Config loading & validation
│   ├── config-resolver.js             # External config path resolution
│   ├── report-generator.js            # PDF report generation
│   ├── attachment-generator.js        # Test file generation
│   ├── body-generator.js              # Large email body generation (text, HTML, {{body_generator:...}} placeholders)
│   └── utils/
│       ├── mime-helpers.js             # MIME encoding utilities
│       └── validators.js              # Schema validation
│
├── lib/                               # Shell utility functions
│   ├── config.sh                      # Config loading for shell
│   ├── soql-queries.sh                # SOQL query templates
│   ├── retry.sh                       # Retry/polling logic
│   ├── reporting.sh                   # Output formatting
│   └── test-setup.sh                  # Precondition data creation
│
├── tests/                             # Test case definitions
│   └── cases/                         # One JSON file per test case
│       ├── test-02-empty-body.json
│       └── ... (test-03 through test-40)
│
├── config/                            # Configuration schema
│   └── schema.json                    # JSON Schema for env-config (not test cases or assertion operators)
│
└── generated-emails/                  # Output directory (gitignored)
    ├── attachments/                   # Generated test attachment files
    ├── session-YYYY-MM-DD.json        # Session results JSON (input to report generator)
    └── test-report-ENV-YYYY-MM-DD.pdf # Generated PDF reports
```

---

## PDF Reports

After a test session, the framework generates a PDF report from a session JSON file.

### Session JSON File
The session JSON (`generated-emails/session-YYYY-MM-DD.json`) captures all test results and is the input to the PDF generator. Structure:
```json
{
  "environment": "DEV",
  "orgAlias": "entDevSB",
  "instanceUrl": "https://asu--dev.sandbox.lightning.force.com",
  "date": "2026-07-23",
  "duration": "~40 minutes",
  "results": [
    {
      "id": "11",
      "name": "Exact duplicate email creates only one Case",
      "status": "PASS",
      "cases": [
        { "caseId": "500W400000lC7c9IAC", "caseNumber": "35821079", "label": "the single Case" }
      ]
    },
    {
      "id": "08",
      "name": "Reply to open Case updates status to Customer Replied",
      "status": "FAIL",
      "cases": [
        { "caseId": "500W400000lC7caIAC", "caseNumber": "35821080" }
      ],
      "failure": {
        "expected": "Case Status equals Customer Replied",
        "actual": "Case Status stayed New",
        "details": "Case 35821080 was created but Status stayed New after 5/5 polls. Query: SELECT Id, Status FROM Case WHERE Id = '500W400000lC7caIAC'"
      }
    }
  ],
  "rootCauses": [
    {
      "category": "Category Name",
      "description": "Explanation of the failure pattern.",
      "tests": "05, 06, 15"
    }
  ]
}
```
| Field | Description |
|-------|-------------|
| `environment` | Target environment name (DEV, QA, UAT) |
| `orgAlias` | SF CLI alias used for queries |
| `instanceUrl` | Lightning base URL, used to generate clickable Case links in the PDF |
| `date` | Session date (YYYY-MM-DD) |
| `duration` | Approximate session duration |
| `results[]` | Array of per-test outcomes |
| `results[].id` | Test ID (e.g., "02", "22A") |
| `results[].name` | Test title shown in the PDF |
| `results[].status` | "PASS", "FAIL", or "ERROR" |
| `results[].summary` | Optional plain-language description. Normally omitted: the PDF reads `plainSummary` from the matching `tests/cases/test-<id>-*.json`, and falls back to `name` if that is missing |
| `results[].cases[]` | Every Case the test created or checked. Each has `caseId` (18-char ID), `caseNumber`, and an optional `label`. Empty or omitted if no Case was found |
| `results[].failure` | FAIL/ERROR only. `expected` (what the test wanted), `actual` (what was found), `details` (debug context: the failed SOQL, polling attempts, observations such as "Case was created but Status stayed New"; a string or an array of lines) |
| `results[].note` | Legacy free-form text. Shown as a note on a PASS, and as the details of a FAIL/ERROR that has no `failure` object |
| `results[].caseId`, `results[].caseNumber` | Legacy single-Case fields. Old session files that only have these still render as a one-entry `cases` list |
| `rootCauses[]` | Grouped failure analysis |

Every test in `tests/cases/*.json` carries a `plainSummary` field: a one-sentence description written for a Salesforce admin. The technical `description` field is not used in the report.

Passing tests link to each Case as `{instanceUrl}/lightning/r/Case/{caseId}/view`. Failing tests show the `failure` deep dive in place of Case links.

### Generating the PDF

```bash
node src/report-generator.js \
  --input generated-emails/session-2026-07-23.json \
  --output generated-emails/test-report-DEV-2026-07-23.pdf
```

Case links: by default every Case link is shown for each passing test. To show only the first link per test, add `--links first`:

```bash
node src/report-generator.js \
  --input generated-emails/session-2026-07-23.json \
  --output generated-emails/test-report-DEV-2026-07-23.pdf \
  --links first
```

From code: `generateReport(sessionData, outputPath, { links: 'all' | 'first' })`.

### Output Location

Both files live in `generated-emails/` which is gitignored:
- `generated-emails/session-YYYY-MM-DD.json` — raw results data
- `generated-emails/test-report-ENV-YYYY-MM-DD.pdf` — formatted PDF report

The PDF includes:
- Pass/fail summary with counts
- One block per test: title, plain-language description, result
- Passing tests: clickable links to every Case in Salesforce Lightning (or only the first with `--links first`)
- Failing tests: expected, actual and details instead of Case links
- Root cause analysis section grouping related failures

---

## Building Your Own Test Framework

Want a similar framework for a different inbound-email handler, org, or channel? The pattern is: send a real email over SMTP, wait, then verify the outcome with SOQL through SF CLI. The full guide is in [docs/building-your-own.md](docs/building-your-own.md). It covers:

- The architecture (test case JSON, SMTP modes, external config, session JSON, PDF report, Kiro agent steering)
- A step-by-step path: sandboxes and routing addresses, SF CLI aliases, config and credentials safety, writing test case JSON (template variables, preconditions, assertions, multi-email tests), new categories, report changes
- What is ASU-specific and must be replaced, and what is reusable
- Lessons learned (attachment storage model, Gmail From rewriting, duplicate detection, queue lag, checking field names with describe)
- A checklist for adding a new test

---

## License

ISC
