import { describe, it, expect } from 'vitest';
import pf from './org-preflight.js';
const { assertReadOnly, buildQueries, evaluate, collect, parseArgs } = pf;

// Pure logic only: nothing here connects to Salesforce or sends mail. Data is made up.
const env = {
  emailAddresses: { primary: 'qa_sandbox@asu.edu', secondary: 'qa_sandbox1@asu.edu', tertiary: 'qa_sandbox2@asu.edu' },
  orgWideEmailAddress: 'qa_sandbox@asu.edu',
  openCaseStatus: 'Waiting on Customer',
};
const good = () => ({
  organization: [{ IsSandbox: true, Name: 'X' }],
  config: [
    { Name: 'Valid Attachment Types', Value__c: 'txt,pdf,png,p7s' },
    { Name: 'Attachment Limit', Value__c: '15' },
    { Name: 'Reopen Closed Case Threshold', Value__c: '30' },
    { Name: 'Rejected Attachment Email Template ID', Value__c: '00X000000000001' },
  ],
  logging: [{ Name: 'Current_Settings', Spam_Logging__c: true, Attachment_Logging__c: true, Attachment_Limit_Logging__c: true }],
  filters: [{ Name: 'UNSUBSCRIBE', Filter_Email_Body__c: false }],
  rules: env.emailAddresses && Object.values(env.emailAddresses).map((a) => ({ Email_Address__c: a })),
  statuses: ['Closed', 'Re-Opened', 'Customer Replied', 'Waiting on Customer', 'New'].map((l) => ({ MasterLabel: l, IsClosed: l === 'Closed' })),
  orgWide: [{ Address: 'qa_sandbox@asu.edu' }],
});
const ids = ['05', '07', '08', '10', '14', '17', '18', '20', '21', '36', '38', '22A'];

describe('buildQueries', () => {
  it('builds only plain SELECT queries', () => {
    for (const q of Object.values(buildQueries(env))) expect(q).toMatch(/^SELECT /);
  });
  it('escapes quotes in addresses', () => {
    const q = buildQueries({ ...env, emailAddresses: { ...env.emailAddresses, primary: "a'b@x.edu" } });
    expect(q.rules).toContain("a\\'b@x.edu");
  });
  it('refuses anything that is not a single SELECT', () => {
    expect(() => assertReadOnly('DELETE FROM Case')).toThrow();
    expect(() => assertReadOnly('SELECT Id FROM Case; DELETE FROM Case')).toThrow();
    expect(() => assertReadOnly('SELECT Id FROM Case')).not.toThrow();
  });
});

describe('sender contacts (tests 22B and 22C)', () => {
  const ids22 = ['22A', '22B', '22C', '05'];
  it('queries every email field the matcher uses, read-only and escaped', () => {
    const q = buildQueries(env, "O'Neil@Example.com").senderContacts;
    expect(q).toMatch(/^SELECT /);
    expect(q).toContain("Personal_Email__c = 'o\\'neil@example.com'");
    expect(q.match(/ = /g).length).toBe(8);
  });
  it('has no sender query when no sender is configured', () => {
    expect(buildQueries(env).senderContacts).toBeUndefined();
  });
  it('one Test / Contact Alpha, or none yet, is ready', () => {
    for (const rows of [[], [{ Id: '003A', FirstName: 'Test', LastName: 'Contact Alpha' }]]) {
      const d = good(); d.senderContacts = rows;
      expect(evaluate(env, d, { testIds: ids22 }).skipped).toEqual([]);
    }
  });
  it('another Contact on the sender address skips only 22B and 22C, naming the Contacts', () => {
    const d = good();
    d.senderContacts = [{ Id: '003A', FirstName: 'Test', LastName: 'Contact Alpha' }, { Id: '003B', FirstName: 'Carl', LastName: 'Salesforce' }];
    const r = evaluate(env, d, { testIds: ids22 });
    expect(r.skipped).toEqual(['22B', '22C']);
    expect(r.tests['22B'].reasons[0]).toContain('003B (Carl Salesforce)');
  });
  it('two Test / Contact Alpha Contacts also skip 22B and 22C', () => {
    const d = good();
    d.senderContacts = [{ Id: '003A', FirstName: 'Test', LastName: 'Contact Alpha' }, { Id: '003C', FirstName: 'Test', LastName: 'Contact Alpha' }];
    expect(evaluate(env, d, { testIds: ids22 }).skipped).toEqual(['22B', '22C']);
  });
});

describe('evaluate', () => {
  it('a fully configured sandbox has nothing SKIPPED', () => {
    const r = evaluate(env, good(), { testIds: ids });
    expect(r.skipped).toEqual([]);
  });
  it('a production org skips everything and never FAILs', () => {
    const d = good(); d.organization = [{ IsSandbox: false }];
    const r = evaluate(env, d, { testIds: ids });
    expect(r.skipped).toEqual(ids);
    expect(Object.values(r.tests).every((t) => t.status !== 'FAIL')).toBe(true);
  });
  it('missing reopen threshold skips only test 07', () => {
    const d = good(); d.config = d.config.filter((c) => c.Name !== 'Reopen Closed Case Threshold');
    expect(evaluate(env, d, { testIds: ids }).skipped).toEqual(['07']);
  });
  it('missing spam filter or Spam_Logging skips only test 21', () => {
    const a = good(); a.filters = [];
    expect(evaluate(env, a, { testIds: ids }).skipped).toEqual(['21']);
    const b = good(); b.logging[0].Spam_Logging__c = false;
    expect(evaluate(env, b, { testIds: ids }).skipped).toEqual(['21']);
  });
  it('Attachment_Logging off skips 18 and 38', () => {
    const d = good(); d.logging[0].Attachment_Logging__c = false;
    expect(evaluate(env, d, { testIds: ids }).skipped).toEqual(['18', '38']);
  });
  it('p7s not valid skips 17 and 20; xyz valid skips 18 and 38', () => {
    const a = good(); a.config[0].Value__c = 'txt,pdf,png';
    expect(evaluate(env, a, { testIds: ids }).skipped).toEqual(['17', '20']);
    const b = good(); b.config[0].Value__c = 'txt,pdf,png,p7s,xyz';
    expect(evaluate(env, b, { testIds: ids }).skipped).toEqual(['18', '38']);
  });
  it('entries with a dot or space never match the handler', () => {
    const d = good(); d.config[0].Value__c = '.txt, pdf,png,p7s';
    const r = evaluate(env, d, { testIds: ids });
    expect(r.checks.find((c) => c.id === 'valid-types-format').status).toBe('WARN');
    expect(r.skipped).toContain('05');
    expect(r.skipped).toContain('20');
  });
  it('a non numeric Attachment Limit skips every attachment test only', () => {
    const d = good(); d.config[1].Value__c = '';
    expect(evaluate(env, d, { testIds: ids }).skipped).toEqual(['05', '17', '18', '20', '36', '38']);
  });
  it('missing alias rules: primary skips all, secondary skips 14', () => {
    const a = good(); a.rules = a.rules.slice(1);
    expect(evaluate(env, a, { testIds: ids }).skipped).toEqual(ids);
    const b = good(); b.rules = b.rules.slice(0, 1);
    expect(evaluate(env, b, { testIds: ids }).skipped).toEqual(['14']);
  });
  it('missing org-wide address skips test 10', () => {
    const d = good(); d.orgWide = [];
    expect(evaluate(env, d, { testIds: ids }).skipped).toEqual(['10']);
  });
  it('a filter that matches every test subject, or the sender address, skips everything', () => {
    const a = good(); a.filters.push({ Name: 'test' });
    expect(evaluate(env, a, { testIds: ids }).skipped).toEqual(ids);
    const b = good(); b.filters.push({ Name: 'someone@asu.edu' });
    expect(evaluate(env, b, { testIds: ids, senders: ['someone@asu.edu'] }).skipped).toEqual(ids);
    expect(evaluate(env, b, { testIds: ids }).skipped).toEqual([]);
  });
  it('status checks: missing Re-Opened skips 07, closed openCaseStatus skips 08', () => {
    const a = good(); a.statuses = a.statuses.filter((s) => s.MasterLabel !== 'Re-Opened');
    expect(evaluate(env, a, { testIds: ids }).skipped).toEqual(['07']);
    expect(evaluate({ ...env, openCaseStatus: 'Closed' }, good(), { testIds: ids }).skipped).toEqual(['08']);
    expect(evaluate({ ...env, openCaseStatus: 'New' }, good(), { testIds: ids }).skipped).toEqual(['08']);
  });
  it('an unreadable object gives SKIPPED with the reason, not FAIL', () => {
    const d = good(); d.filters = { error: 'INSUFFICIENT_ACCESS' };
    const r = evaluate(env, d, { testIds: ids });
    expect(r.tests['21'].status).toBe('SKIPPED');
    expect(r.tests['21'].reasons.join(' ')).toContain('INSUFFICIENT_ACCESS');
    expect(r.skipped).toEqual(['21']);
  });
  it('a missing Email_Logging__c record skips everything', () => {
    const d = good(); d.logging = [];
    expect(evaluate(env, d, { testIds: ids }).skipped).toEqual(ids);
  });
});

describe('collect and parseArgs', () => {
  it('collect runs every query through the injected reader with the alias', () => {
    const seen = [];
    const data = collect('myAlias', env, (alias, q) => { seen.push([alias, q]); return []; });
    expect(Object.keys(data)).toContain('logging');
    expect(seen.every(([a]) => a === 'myAlias')).toBe(true);
  });
  it('parses flags', () => {
    expect(parseArgs(['--env', 'QA', '--json', '--dry-run'])).toMatchObject({ env: 'QA', json: true, dryRun: true });
  });
});
