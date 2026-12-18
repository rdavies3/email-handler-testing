import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

// Structural checks on tests/cases/*.json and tests/categories.json.
// Nothing here sends email or touches Salesforce.

const casesDir = path.join(__dirname, '..', 'tests', 'cases');
const categories = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tests', 'categories.json'), 'utf8'));
const OPERATORS = new Set([
  'equals', 'not_null', 'contains', 'not_contains', 'starts_with', 'greater_than_or_equal',
  'char_length_equals', 'char_length_gte', 'any', 'report_observed',
]);
const files = fs.readdirSync(casesDir).filter((f) => f.endsWith('.json')).sort();
const cases = files.map((f) => ({ file: f, tc: JSON.parse(fs.readFileSync(path.join(casesDir, f), 'utf8')) }));

describe('tests/cases', () => {
  it('has at least the new regression tests 36 to 40', () => {
    const ids = cases.map((c) => c.tc.id);
    for (const id of ['36', '37', '38', '39', '40']) expect(ids).toContain(id);
  });

  it.each(cases.map((c) => [c.file, c.tc]))('%s is well formed', (file, tc) => {
    expect(file.toLowerCase().startsWith(`test-${tc.id.toLowerCase()}-`)).toBe(true);
    for (const key of ['id', 'name', 'category', 'description', 'plainSummary', 'verification']) {
      expect(tc[key], `${file} missing ${key}`).toBeTruthy();
    }
    const hasEmail = tc.emailProperties || (Array.isArray(tc.emails) && tc.emails.length > 0);
    expect(hasEmail, `${file} needs emailProperties or emails`).toBeTruthy();
    expect(Array.isArray(tc.verification.queries)).toBe(true);
    expect(tc.verification.queries.length).toBeGreaterThan(0);
    for (const q of tc.verification.queries) {
      expect(q.object).toBeTruthy();
      expect(q.filter).toBeTruthy();
      expect(Array.isArray(q.assertions) && q.assertions.length > 0).toBe(true);
      for (const a of q.assertions) {
        expect(a.field).toBeTruthy();
        expect(OPERATORS.has(a.operator), `${file}: unknown operator ${a.operator}`).toBe(true);
        if (['equals', 'contains', 'not_contains', 'starts_with', 'greater_than_or_equal', 'char_length_equals', 'char_length_gte'].includes(a.operator)) {
          expect(a.value, `${file}: ${a.operator} needs a value`).not.toBeUndefined();
        }
      }
    }
  });

  it('has unique ids', () => {
    const ids = cases.map((c) => c.tc.id.toUpperCase());
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every test appears in categories.json under its own category, and vice versa', () => {
    for (const { file, tc } of cases) {
      if (tc.id === '01') continue; // SFMC test, not in the SMTP categories
      expect(categories[tc.category], `${file}: category ${tc.category}`).toBeDefined();
      expect(categories[tc.category], `${file} not listed in ${tc.category}`).toContain(tc.id.toUpperCase());
    }
    const known = new Set(cases.map((c) => c.tc.id.toUpperCase()));
    for (const [cat, ids] of Object.entries(categories)) {
      for (const id of ids) expect(known.has(id), `${cat} lists unknown test ${id}`).toBe(true);
    }
  });

  it('uses unique {{timestamp}} subjects', () => {
    for (const { file, tc } of cases) {
      if (tc.id === '01') continue; // SFMC test uses its own subject
      const subjects = tc.emails ? tc.emails.map((e) => e.subject) : [tc.emailProperties.subject];
      for (const s of subjects) {
        if (s === '') continue; // test 03 sends an empty subject
        expect(s, `${file} subject`).toContain('{{timestamp}}');
      }
    }
  });

  it('only uses template variables the framework defines', () => {
    const KNOWN = new Set([
      'timestamp', 'startTime', 'primary_email', 'secondary_email', 'tertiary_email', 'org_wide_email',
      'smtp_sender_email', 'sender_email', 'smtp_sender_email_alt', 'open_case_status',
      'caseId', 'thread_id', 'contactId', 'lostEmailId', 'body_generator',
      'coach_user_id', 'coach_user_id_short', 'emailMessageId', 'emailMessageDate',
    ]);
    for (const { file, tc } of cases) {
      const text = JSON.stringify(tc);
      for (const m of text.matchAll(/\{\{([A-Za-z_]+)/g)) {
        expect(KNOWN.has(m[1]), `${file} uses undefined variable {{${m[1]}}}`).toBe(true);
      }
    }
  });

  it('a test that uses {{contactId}} gets it from an ensure-contact or find-contact precondition output', () => {
    for (const { file, tc } of cases) {
      if (!JSON.stringify(tc.verification).includes('{{contactId}}') && !JSON.stringify(tc.preconditions || []).includes('{{contactId}}')) continue;
      const outputs = (tc.preconditions || []).filter((p) => ['ensure-contact', 'find-contact'].includes(p.type)).flatMap((p) => p.outputs || []);
      expect(outputs, `${file} needs an ensure-contact or find-contact precondition with outputs ["contactId"]`).toContain('contactId');
    }
  });

  it('every set-fields precondition saves what it changes and has a matching restore-fields cleanup', () => {
    for (const { file, tc } of cases) {
      for (const p of (tc.preconditions || []).filter((x) => x.type === 'set-fields')) {
        expect(p.object, `${file}: set-fields needs object`).toBeTruthy();
        expect(Boolean(p.id) !== Boolean(p.filter), `${file}: set-fields needs exactly one of id or filter`).toBe(true);
        for (const f of Object.keys(p.fields)) expect(p.saveFields, `${file}: ${f} is set but not saved`).toContain(f);
        const restore = (tc.cleanup || []).find((c) => c.type === 'restore-fields' && c.object === p.object && c.id === p.id && c.filter === p.filter);
        expect(restore, `${file}: no restore-fields cleanup for ${p.object}`).toBeDefined();
      }
    }
  });

  it('salesforce-api tests insert their EmailMessage through apiActions and use no SMTP-only fields', () => {
    for (const { file, tc } of cases) {
      if (tc.sendMethod !== 'salesforce-api') continue;
      expect(Array.isArray(tc.apiActions) && tc.apiActions.length > 0, `${file} needs apiActions`).toBe(true);
      const insert = tc.apiActions.find((a) => a.action === 'insert' && a.object === 'EmailMessage');
      expect(insert, `${file} needs an EmailMessage insert`).toBeDefined();
      expect(insert.fields.Incoming, `${file}: the inserted EmailMessage is outbound`).toBe(false);
      expect(insert.fields.ToAddress, `${file}: never address a real mailbox`).toMatch(/@example\.invalid$/);
      for (const a of tc.apiActions) expect(['insert', 'update', 'wait', 'check']).toContain(a.action);
    }
  });

  it('last-contact tests compare the Contact fields against the email date and restore the Contact', () => {
    for (const id of categories['last-contact']) {
      const { file, tc } = cases.find((c) => c.tc.id === id);
      const qs = tc.verification.queries;
      const em = qs.findIndex((q) => q.object === 'EmailMessage');
      const ct = qs.findIndex((q) => q.object === 'Contact');
      expect(em >= 0 && ct > em, `${file}: the EmailMessage query must come before the Contact query`).toBe(true);
      const fields = qs[ct].assertions.map((a) => a.field);
      for (const f of ['Success_Coach_Last_Contact_Made__c', 'Success_Coach_Last_Contact_Attempt__c', 'Success_Coach_Last_Contact_Method__c']) {
        expect(fields, `${file} must assert ${f}`).toContain(f);
      }
      expect((tc.cleanup || []).some((c) => c.type === 'restore-fields' && c.object === 'Contact'), `${file} must restore the Contact`).toBe(true);
    }
  });

  it('a test that needs {{smtp_sender_email_alt}} really sends from it, in manipulated mode', () => {
    for (const { file, tc } of cases) {
      if (!JSON.stringify(tc).includes('{{smtp_sender_email_alt}}')) continue;
      expect(tc.emailProperties.from, `${file} must set emailProperties.from`).toBe('{{smtp_sender_email_alt}}');
      expect(tc.sendMethod, `${file} needs the manipulated SMTP server`).toBe('smtp-manipulated');
    }
  });

  it('no assertion is a never-failing placeholder except where the test says it is informational', () => {
    for (const { file, tc } of cases) {
      for (const q of tc.verification.queries) {
        const real = q.assertions.some((a) => !['any', 'report_observed'].includes(a.operator));
        const informational = /^LostEmail__c$/.test(q.object);
        expect(real || informational, `${file}: query on ${q.object} can never fail`).toBe(true);
      }
    }
  });

  it('no test asserts the pre-PR-9472 inline image URL form', () => {
    for (const { file, tc } of cases) {
      const asserted = JSON.stringify(tc.verification);
      expect(asserted, `${file} still asserts /version/download/`).not.toContain('/version/download/');
    }
    const t36 = cases.find((c) => c.tc.id === '36').tc;
    expect(JSON.stringify(t36.verification)).toContain('renditionDownload?rendition=ORIGINAL_Png&versionId=');
  });

  it('every test that expects a stored email file asserts it on the EmailMessage with AllUsers and asserts no Case link; the rejected-file tests assert none anywhere', () => {
    const emailLink = (q) => q.object === 'ContentDocumentLink' && q.filter.includes('FROM EmailMessage');
    const caseLink = (q) => q.object === 'ContentDocumentLink' && /LinkedEntityId = '\{\{caseId\}\}'/.test(q.filter);
    const count = (q) => (q.assertions.find((a) => a.field === 'recordCount') || {}).value;
    for (const id of ['05', '06', '15', '16', '19', '20', '36']) {
      const tc = cases.find((c) => c.tc.id === id).tc;
      const eq = tc.verification.queries.find(emailLink);
      expect(eq, `test ${id} needs an EmailMessage-link query`).toBeDefined();
      expect(eq.filter, `test ${id}`).toContain("Visibility = 'AllUsers'");
      expect(count(eq), `test ${id}`).toBeGreaterThan(0);
      const cq = tc.verification.queries.filter(caseLink);
      expect(cq.length, `test ${id} needs a no-Case-link query`).toBe(1);
      expect(count(cq[0]), `test ${id} Case link`).toBe(0);
    }
    for (const id of ['17', '18']) {
      const tc = cases.find((c) => c.tc.id === id).tc;
      expect(tc.verification.queries.filter(emailLink).map(count)).toEqual([0]);
      expect(tc.verification.queries.filter(caseLink).map(count)).toEqual([0]);
    }
  });

  it('{{thread_id}} is always used bare (never wrapped in ref:..:ref) and comes from a create-case precondition', () => {
    for (const { file, tc } of cases) {
      const text = JSON.stringify(tc);
      if (!text.includes('{{thread_id}}')) continue;
      expect(text, `${file} wraps {{thread_id}}`).not.toMatch(/ref:_?\{\{thread_id\}\}/);
      expect(text, `${file} wraps {{thread_id}}`).not.toMatch(/\{\{thread_id\}\}:ref/);
      const outputs = (tc.preconditions || []).filter((p) => p.type === 'create-case').flatMap((p) => p.outputs || []);
      expect(outputs, `${file} needs a create-case precondition with outputs including thread_id`).toContain('thread_id');
    }
  });

  it('every test names its Confluence plan test(s) in "confluence" and appears in docs/confluence-test-mapping.md', () => {
    const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'confluence-test-mapping.md'), 'utf8');
    for (const { file, tc } of cases) {
      expect(Array.isArray(tc.confluence), `${file} needs a "confluence" array (may be empty)`).toBe(true);
      for (const n of tc.confluence) {
        const m = /^(\d{1,2})([A-Za-z]?)$/.exec(n);
        expect(m, `${file}: bad plan number ${n}`).not.toBeNull();
        expect(Number(m[1]) >= 1 && Number(m[1]) <= 30, `${file}: plan test ${n} is outside 1 to 30`).toBe(true);
      }
      expect(new RegExp(`(^|[^0-9A-Za-z])${tc.id}([^0-9A-Za-z]|$)`, 'm').test(doc), `${file}: id ${tc.id} missing from the mapping doc`).toBe(true);
    }
  });

  it('test 39 uses a short body that ends in CRLF newlines, below the 31,500 character cut', () => {
    const tc = cases.find((c) => c.tc.id === '39').tc;
    for (const e of tc.emails) {
      const m = /^\{\{body_generator:chars=(\d+)\}\}((?:\r\n)+)$/.exec(e.textBody);
      expect(m, 'textBody must be a generated body followed by CRLF newlines').not.toBeNull();
      expect(Number(m[1])).toBeLessThan(31500);
    }
    expect(tc.emails.length).toBe(2);
    expect(tc.emails[0].textBody).toBe(tc.emails[1].textBody);
  });
});
