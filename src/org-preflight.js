'use strict';

/**
 * Org preflight (audit B3): a READ-ONLY check of the org configuration the Email-to-Case tests assume.
 * It reports which tests would be SKIPPED (never FAIL) because the org lacks required configuration.
 *
 * Pure logic (buildQueries, evaluate) is unit tested. The CLI runs only SELECT queries through
 * `sf data query` (no writes, no email). Handler facts: CaseInboundEmailHandler.qa.cls.
 */

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { loadJsonFile } = require('./config-loader');

const ALL_EMAIL_TESTS = null; // marker: requirement applies to every test

// Tests that attach files, and the file types each one needs the org to accept (handler compares the
// extension WITHOUT a dot, lower case, against the comma separated 'Valid Attachment Types' setting).
const NEEDS_VALID_TYPES = {
  '05': ['txt', 'pdf'], '06': ['png'], '15': ['txt'], '16': ['pdf'], '17': ['p7s'],
  '19': ['txt'], '20': ['p7s', 'txt'], '36': ['png'], '38': ['txt'], '41': ['txt'],
};
const NEEDS_INVALID_TYPES = { '18': ['xyz'], '38': ['xyz'] };
const ATTACHMENT_TESTS = ['05', '06', '15', '16', '17', '18', '19', '20', '36', '38', '41'];

/**
 * Throw unless the query is a single read-only SELECT.
 * @param {string} q
 * @returns {string} q
 */
function assertReadOnly(q) {
  if (!/^\s*SELECT\s/i.test(q) || /;/.test(q) || /\b(INSERT|UPDATE|DELETE|UPSERT|MERGE)\b/i.test(q)) {
    throw new Error(`Refusing to run a query that is not a plain SELECT: ${q}`);
  }
  return q;
}

function soqlString(v) {
  return `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

/**
 * The read-only queries the preflight needs.
 * @param {{ emailAddresses: {primary:string,secondary:string,tertiary:string}, orgWideEmailAddress?: string }} env
 * @returns {Object<string,string>} name to SOQL
 */
function buildQueries(env) {
  const aliases = [env.emailAddresses.primary, env.emailAddresses.secondary, env.emailAddresses.tertiary]
    .filter(Boolean).map(soqlString).join(', ');
  const q = {
    organization: 'SELECT IsSandbox, Name FROM Organization LIMIT 1',
    config: 'SELECT Name, Value__c FROM Email_To_Case_Configuration__c',
    logging: "SELECT Name, Spam_Logging__c, Attachment_Logging__c, Attachment_Limit_Logging__c, Header_Logging__c FROM Email_Logging__c WHERE Name = 'Current_Settings'",
    filters: 'SELECT Name, Filter_Email_Body__c FROM Email_Case_Filter__c',
    rules: `SELECT Email_Address__c, Queue_ID__c FROM Case_Assignment_Rule__c WHERE Email_Address__c IN (${aliases})`,
    statuses: 'SELECT MasterLabel, IsClosed FROM CaseStatus',
  };
  if (env.orgWideEmailAddress) {
    q.orgWide = `SELECT Address FROM OrgWideEmailAddress WHERE Address = ${soqlString(env.orgWideEmailAddress)}`;
  }
  for (const v of Object.values(q)) assertReadOnly(v);
  return q;
}

function cfg(rows, name) {
  const r = (rows || []).find((x) => x.Name === name);
  return r && r.Value__c !== null && r.Value__c !== undefined ? String(r.Value__c) : '';
}

/**
 * Evaluate the org data. A data set may be { error: 'text' } when it could not be read; tests that
 * depend on it are then SKIPPED with that reason (not FAIL).
 * @param {object} env - environment settings (emailAddresses, orgWideEmailAddress, openCaseStatus)
 * @param {object} data - { organization, config, logging, filters, rules, statuses, orgWide } (arrays or {error})
 * @param {{ senders?: string[], testIds?: string[] }} [opts] - sender addresses (for address filters), test ids to report on
 * @returns {{ checks: object[], tests: Object<string,{status:string,reasons:string[]}>, skipped: string[] }}
 */
function evaluate(env, data, opts) {
  const options = opts || {};
  const checks = [];
  const reasonsByTest = {}; // id or '*' -> reasons
  const add = (ids, reason) => {
    for (const id of ids === ALL_EMAIL_TESTS ? ['*'] : ids) (reasonsByTest[id] = reasonsByTest[id] || []).push(reason);
  };
  const check = (id, status, message, ids) => {
    checks.push({ id, status, message, tests: ids === ALL_EMAIL_TESTS ? 'all' : ids });
    if (status === 'SKIPPED') add(ids, message);
  };
  const unreadable = (name) => data[name] && !Array.isArray(data[name]) && data[name].error;
  const rows = (name) => (Array.isArray(data[name]) ? data[name] : []);

  // 1. Sandbox only
  if (unreadable('organization') || !rows('organization').length) {
    check('sandbox', 'SKIPPED', `Could not confirm the org is a sandbox (${unreadable('organization') || 'no Organization row'}); nothing will be sent`, ALL_EMAIL_TESTS);
  } else if (rows('organization')[0].IsSandbox !== true) {
    check('sandbox', 'SKIPPED', 'The org is not a sandbox; the framework only runs against sandboxes', ALL_EMAIL_TESTS);
  } else {
    check('sandbox', 'OK', 'Org is a sandbox', []);
  }

  // 2. Routing alias (Case Assignment Rule) for the primary address
  const ruleAddrs = rows('rules').map((r) => String(r.Email_Address__c || '').toLowerCase());
  const has = (a) => ruleAddrs.includes(String(a || '').toLowerCase());
  if (unreadable('rules')) {
    check('car-primary', 'SKIPPED', `Could not read Case_Assignment_Rule__c (${unreadable('rules')})`, ALL_EMAIL_TESTS);
  } else if (!has(env.emailAddresses.primary)) {
    check('car-primary', 'SKIPPED', `No Case Assignment Rule for ${env.emailAddresses.primary}; mail to it cannot create Cases`, ALL_EMAIL_TESTS);
  } else {
    check('car-primary', 'OK', 'Primary alias has a Case Assignment Rule', []);
  }
  const missingAlt = ['secondary', 'tertiary'].filter((k) => !has(env.emailAddresses[k]));
  if (!unreadable('rules') && missingAlt.length) {
    check('car-alt', 'SKIPPED', `No Case Assignment Rule for the ${missingAlt.join(' and ')} alias; test 14 sends from them`, ['14']);
  } else {
    check('car-alt', 'OK', 'Secondary and tertiary aliases have rules', []);
  }

  // 3. Org-wide address (test 10)
  if (env.orgWideEmailAddress) {
    if (unreadable('orgWide')) check('org-wide', 'SKIPPED', `Could not read OrgWideEmailAddress (${unreadable('orgWide')})`, ['10']);
    else if (!rows('orgWide').length) check('org-wide', 'SKIPPED', `No Org-Wide Email Address ${env.orgWideEmailAddress}`, ['10']);
    else check('org-wide', 'OK', 'Org-wide address exists', []);
  }

  // 4. Logging flags
  const lg = rows('logging')[0];
  if (unreadable('logging')) {
    check('logging', 'SKIPPED', `Could not read Email_Logging__c (${unreadable('logging')})`, ALL_EMAIL_TESTS);
  } else if (!lg) {
    check('logging', 'SKIPPED', "Email_Logging__c record 'Current_Settings' is missing; the handler needs it", ALL_EMAIL_TESTS);
  } else {
    check('logging', 'OK', "Email_Logging__c 'Current_Settings' exists", []);
    if (lg.Spam_Logging__c !== true) check('spam-logging', 'SKIPPED', 'Spam_Logging__c is off, so a spam email leaves no LostEmail__c to assert on', ['21']);
    if (lg.Attachment_Logging__c !== true) check('attachment-logging', 'SKIPPED', 'Attachment_Logging__c is off, so a rejected attachment leaves no LostEmail__c', ['18', '38']);
  }

  // 5. Config settings: valid types, limit, reopen threshold, rejection template
  if (unreadable('config')) {
    check('config', 'SKIPPED', `Could not read Email_To_Case_Configuration__c (${unreadable('config')})`, ['07', '18', ...ATTACHMENT_TESTS]);
  } else {
    const limit = cfg(rows('config'), 'Attachment Limit');
    if (!/^\d+$/.test(limit.trim()) || Number(limit) <= 0) {
      check('attachment-limit', 'SKIPPED', `Setting 'Attachment Limit' is '${limit}', not a positive whole number; the handler fails on every email with a file`, ATTACHMENT_TESTS);
    } else check('attachment-limit', 'OK', `Attachment Limit is ${limit}`, []);

    const raw = cfg(rows('config'), 'Valid Attachment Types');
    const entries = raw.split(',');
    const usable = new Set(entries.filter((e) => e !== '' && e === e.trim() && !e.startsWith('.')).map((e) => e.toLowerCase()));
    const badFormat = entries.filter((e) => e !== '' && (e !== e.trim() || e.startsWith('.')));
    if (badFormat.length) {
      check('valid-types-format', 'WARN', `'Valid Attachment Types' entries with a dot or space never match: ${badFormat.map((e) => `'${e}'`).join(', ')} (the handler compares the bare extension)`, []);
    }
    for (const [id, types] of Object.entries(NEEDS_VALID_TYPES)) {
      const missing = types.filter((t) => !usable.has(t));
      if (missing.length) add([id], `'Valid Attachment Types' does not accept: ${missing.join(', ')}`);
    }
    for (const [id, types] of Object.entries(NEEDS_INVALID_TYPES)) {
      const accepted = types.filter((t) => usable.has(t));
      if (accepted.length) add([id], `'Valid Attachment Types' accepts ${accepted.join(', ')}, so the file would not be rejected`);
    }
    const typeSkips = Object.keys(reasonsByTest).filter((k) => k !== '*' && reasonsByTest[k].some((r) => r.startsWith("'Valid Attachment Types'")));
    checks.push({ id: 'valid-types', status: typeSkips.length ? 'SKIPPED' : 'OK', message: typeSkips.length ? `Valid Attachment Types is '${raw}'` : `Valid Attachment Types is '${raw}'`, tests: typeSkips });

    const th = cfg(rows('config'), 'Reopen Closed Case Threshold');
    if (!/^\d+$/.test(th.trim()) || Number(th) <= 0) check('reopen-threshold', 'SKIPPED', `'Reopen Closed Case Threshold' is '${th}', not greater than 0; a closed Case is never reopened`, ['07']);
    else check('reopen-threshold', 'OK', `Reopen Closed Case Threshold is ${th} days`, []);

    if (!cfg(rows('config'), 'Rejected Attachment Email Template ID').trim()) {
      check('rejected-template', 'SKIPPED', "'Rejected Attachment Email Template ID' is blank, so no rejection email is sent (test 18 expects one)", ['18']);
    } else check('rejected-template', 'OK', 'Rejected attachment email template is set', []);
  }

  // 6. Spam filter terms (test 21) and filters that would swallow ordinary test emails
  if (unreadable('filters')) {
    check('spam-filter', 'SKIPPED', `Could not read Email_Case_Filter__c (${unreadable('filters')})`, ['21']);
  } else {
    const isAddr = (n) => /^\S*@\S+\.\S+$/.test(n);
    const names = rows('filters').map((f) => String(f.Name || ''));
    const subj21 = 'test-21-0 unsubscribe from list';
    if (!names.some((n) => n && !isAddr(n) && subj21.includes(n.toLowerCase()))) {
      check('spam-filter', 'SKIPPED', "No Email_Case_Filter__c row matches test 21's subject (it contains 'UNSUBSCRIBE'); add a filter named UNSUBSCRIBE in the sandbox", ['21']);
    } else check('spam-filter', 'OK', 'A spam filter matches test 21', []);
    const ordinary = 'test-04-1765800000000';
    const swallow = names.filter((n) => n && !isAddr(n) && ordinary.includes(n.toLowerCase()));
    const senders = (options.senders || []).map((s) => String(s).toLowerCase());
    const swallowAddr = names.filter((n) => isAddr(n) && senders.some((s) => s.includes(n.toLowerCase())));
    if (swallow.length || swallowAddr.length) {
      const which = [...swallow, ...swallowAddr].map((n) => `'${n}'`).join(', ');
      check('spam-swallow', 'SKIPPED', `Spam filter ${which} would reject ordinary test emails, so no Case would be created`, ALL_EMAIL_TESTS);
    } else check('spam-swallow', 'OK', 'No filter swallows ordinary test emails', []);
  }

  // 7. Case Status values the tests rely on
  if (unreadable('statuses')) {
    check('statuses', 'SKIPPED', `Could not read CaseStatus (${unreadable('statuses')})`, ['07', '08']);
  } else {
    const st = rows('statuses');
    const label = (l) => st.find((s) => s.MasterLabel === l);
    const open = env.openCaseStatus || 'Waiting on Customer';
    const need = [['07', 'Closed'], ['07', 'Re-Opened'], ['08', 'Customer Replied'], ['08', open]];
    for (const [id, l] of need) if (!label(l)) add([id], `Case Status '${l}' does not exist`);
    if (label(open) && label(open).IsClosed === true) add(['08'], `openCaseStatus '${open}' is a closed status`);
    if (open === 'New' || open === 'Re-Opened') add(['08'], `openCaseStatus '${open}' is excluded by the handler (needs another open status)`);
    checks.push({ id: 'statuses', status: need.every(([, l]) => label(l)) ? 'OK' : 'SKIPPED', message: 'Case Status values for tests 07 and 08', tests: ['07', '08'] });
  }

  // Fold into per-test results
  const global = reasonsByTest['*'] || [];
  const ids = options.testIds || [...new Set(Object.keys(reasonsByTest).filter((k) => k !== '*'))];
  const tests = {};
  for (const id of ids) {
    const reasons = [...global, ...(reasonsByTest[id] || [])];
    tests[id] = { status: reasons.length ? 'SKIPPED' : 'READY', reasons };
  }
  return { checks, tests, skipped: ids.filter((i) => tests[i].status === 'SKIPPED') };
}

/** Run one read-only query through the sf CLI (no shell). */
function runQuery(alias, soql) {
  assertReadOnly(soql);
  try {
    const out = execFileSync('sf', ['data', 'query', '--query', soql, '--target-org', alias, '--json'], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
    return JSON.parse(out).result.records || [];
  } catch (err) {
    const text = String((err.stdout || '') + (err.message || ''));
    let msg = err.message;
    try { msg = JSON.parse(err.stdout).message || msg; } catch (e) { /* keep message */ }
    return { error: msg || text };
  }
}

/** Collect all data for an env. `query` is injectable for tests. */
function collect(alias, env, query) {
  const run = query || runQuery;
  const data = {};
  for (const [name, soql] of Object.entries(buildQueries(env))) data[name] = run(alias, soql);
  return data;
}

function parseArgs(args) {
  const r = { env: null, config: null, credentials: null, json: false, dryRun: false };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--env') r.env = args[++i] || null;
    else if (args[i] === '--config') r.config = args[++i] || null;
    else if (args[i] === '--credentials') r.credentials = args[++i] || null;
    else if (args[i] === '--json') r.json = true;
    else if (args[i] === '--dry-run') r.dryRun = true;
  }
  return r;
}

function testIdsFromDisk() {
  const dir = path.join(__dirname, '..', 'tests', 'cases');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).id.toUpperCase()).sort();
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.env) { process.stderr.write('ERROR: --env is required (DEV, QA, UAT)\n'); process.exit(1); }
  const cfgRes = loadJsonFile(args.config || 'env-config.json');
  if (cfgRes.error) { process.stderr.write(`ERROR: ${cfgRes.error}\n`); process.exit(1); }
  const env = cfgRes.data.environments && cfgRes.data.environments[args.env];
  if (!env) { process.stderr.write(`ERROR: environment ${args.env} not in env-config\n`); process.exit(1); }
  if (args.dryRun) {
    process.stdout.write(JSON.stringify({ orgAlias: env.orgAlias, queries: buildQueries(env) }, null, 2) + '\n');
    process.exit(0);
  }
  let senders = [];
  const credRes = loadJsonFile(args.credentials || 'credentials.json');
  if (!credRes.error && credRes.data.senderEmail) senders.push(credRes.data.senderEmail);
  if (env.senderEmailAlt) senders.push(env.senderEmailAlt);
  senders = senders.concat(Object.values(env.emailAddresses || {}));
  const data = collect(env.orgAlias, env, null);
  if (Object.values(data).every((d) => !Array.isArray(d))) {
    process.stderr.write(`ERROR: no query worked. Is the org '${env.orgAlias}' logged in? (sf org login web --alias ${env.orgAlias})\n`);
    process.exit(2);
  }
  const result = evaluate(env, data, { senders, testIds: testIdsFromDisk() });
  if (args.json) process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  else {
    for (const c of result.checks) process.stdout.write(`${c.status.padEnd(8)} ${c.id}: ${c.message}\n`);
    process.stdout.write(`\n${result.skipped.length} test(s) would be SKIPPED: ${result.skipped.join(', ') || 'none'}\n`);
  }
  process.exit(0);
}

module.exports = { assertReadOnly, buildQueries, evaluate, collect, parseArgs, NEEDS_VALID_TYPES, NEEDS_INVALID_TYPES };

if (require.main === module) main();
