import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import path from 'path';
import fs from 'fs';
import os from 'os';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

import reportGenerator from './report-generator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const {
  generateReport,
  buildCaseUrl,
  parseArgs,
  normalizeCases,
  applyLinksOption,
  normalizeFailure,
  resolveSummary,
} = reportGenerator;

/**
 * Extract text and link URIs from a pdfkit-generated PDF.
 * Inflates content streams and decodes the hex strings used by standard fonts.
 * Whitespace is removed so wrapped lines can be matched as one string.
 */
function readPdf(file) {
  const buf = fs.readFileSync(file);
  const raw = buf.toString('latin1');
  let text = '';
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const start = m.index + m[0].length;
    const end = raw.indexOf('endstream', start);
    let content;
    try {
      content = zlib.inflateSync(buf.subarray(start, end)).toString('latin1');
    } catch (e) {
      continue;
    }
    for (const hex of content.match(/<[0-9a-fA-F]+>/g) || []) {
      text += Buffer.from(hex.slice(1, -1), 'hex').toString('latin1');
    }
  }
  const uris = [...raw.matchAll(/\/URI \(([^)]*)\)/g)].map((x) => x[1]);
  return { text: text.replace(/\s+/g, ''), uris, pages: (raw.match(/\/Type \/Page\b/g) || []).length };
}

const squash = (s) => s.replace(/\s+/g, '');

const INSTANCE = 'https://asu--qa.sandbox.lightning.force.com';

function makeSession(results, extra = {}) {
  return {
    environment: 'QA',
    orgAlias: 'entQaSB',
    instanceUrl: INSTANCE,
    date: '2026-12-09',
    duration: '~5 minutes',
    results,
    ...extra,
  };
}

describe('report-generator helpers', () => {
  it('buildCaseUrl builds a Lightning URL and handles missing input', () => {
    expect(buildCaseUrl(INSTANCE + '/', '500ABC')).toBe(`${INSTANCE}/lightning/r/Case/500ABC/view`);
    expect(buildCaseUrl('', '500ABC')).toBeNull();
    expect(buildCaseUrl(INSTANCE, null)).toBeNull();
  });

  it('parseArgs defaults links to all and accepts --links and --first-link-only', () => {
    expect(parseArgs(['--input', 'a.json']).links).toBe('all');
    expect(parseArgs(['--input', 'a.json', '--links', 'first']).links).toBe('first');
    expect(parseArgs(['--first-link-only']).links).toBe('first');
    expect(parseArgs(['--output', 'x.pdf', '--input', 'a.json'])).toEqual({ input: 'a.json', output: 'x.pdf', links: 'all' });
  });

  it('normalizeCases reads the cases array, or a legacy single caseId', () => {
    expect(normalizeCases({ cases: [{ caseId: 'A', caseNumber: '1' }, { caseId: 'B', caseNumber: '2', label: 'second' }] }))
      .toEqual([
        { caseId: 'A', caseNumber: '1', label: null },
        { caseId: 'B', caseNumber: '2', label: 'second' },
      ]);
    expect(normalizeCases({ caseId: 'A', caseNumber: '1' })).toEqual([{ caseId: 'A', caseNumber: '1', label: null }]);
    expect(normalizeCases({ caseId: null, caseNumber: null })).toEqual([]);
    expect(normalizeCases({})).toEqual([]);
  });

  it('applyLinksOption returns all by default and only the first when limited', () => {
    const list = [1, 2, 3];
    expect(applyLinksOption(list, 'all')).toEqual([1, 2, 3]);
    expect(applyLinksOption(list, undefined)).toEqual([1, 2, 3]);
    expect(applyLinksOption(list, 'first')).toEqual([1]);
    expect(applyLinksOption([], 'first')).toEqual([]);
  });

  it('normalizeFailure uses structured fields, joins detail arrays, and falls back to note', () => {
    expect(normalizeFailure({ failure: { expected: 'e', actual: 'a', details: ['l1', 'l2'] } }))
      .toEqual({ expected: 'e', actual: 'a', details: 'l1\nl2' });
    expect(normalizeFailure({ note: 'old note' })).toEqual({ expected: '', actual: '', details: 'old note' });
    expect(normalizeFailure({})).toBeNull();
  });

  describe('resolveSummary', () => {
    let dir;
    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'report-tc-'));
      fs.writeFileSync(path.join(dir, 'test-22a-from-name.json'), JSON.stringify({ id: '22A', plainSummary: 'From the test case.' }));
      fs.writeFileSync(path.join(dir, 'test-02-empty.json'), JSON.stringify({ id: '02' }));
    });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    it('prefers result.summary, then the test case plainSummary, then the name', () => {
      expect(resolveSummary({ id: '22A', name: 'N', summary: 'Explicit' }, dir)).toBe('Explicit');
      expect(resolveSummary({ id: '22A', name: 'N' }, dir)).toBe('From the test case.');
      expect(resolveSummary({ id: '02', name: 'Fallback name' }, dir)).toBe('Fallback name');
      expect(resolveSummary({ id: '99', name: 'Unknown test' }, dir)).toBe('Unknown test');
      expect(resolveSummary({ id: '02', name: 'Nm' }, path.join(dir, 'missing'))).toBe('Nm');
    });
  });

  it('every test case JSON has a plainSummary', () => {
    const casesDir = path.resolve(__dirname, '..', 'tests', 'cases');
    const files = fs.readdirSync(casesDir).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const tc = JSON.parse(fs.readFileSync(path.join(casesDir, f), 'utf8'));
      expect(typeof tc.plainSummary, f).toBe('string');
      expect(tc.plainSummary.length, f).toBeGreaterThan(10);
    }
  });
});

describe('generateReport', () => {
  let tmp;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'report-gen-'));
  });
  afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const longDetails = 'SOQL: SELECT Id, Status FROM Case WHERE Subject = \'Test-07-123\' ' + 'x'.repeat(10) + ' END-OF-DETAILS';
  const longNote = 'Attachments were stored as ContentVersion files linked to the EmailMessage, not as Attachment records on the Case. END-OF-NOTE';

  const results = [
    {
      id: '11', name: 'Exact duplicate email creates only one Case', status: 'PASS',
      summary: 'Sends the same email twice and checks one Case.',
      cases: [
        { caseId: '500AAAAAAAAAAAAAAA', caseNumber: '1001' },
        { caseId: '500BBBBBBBBBBBBBBB', caseNumber: '1002', label: 'second check' },
      ],
    },
    {
      id: '07', name: 'Reply to closed Case reopens it', status: 'FAIL',
      summary: 'Replies to a Closed Case and checks it reopens.',
      cases: [{ caseId: '500FAILFAILFAILFAI', caseNumber: '2001' }],
      failure: {
        expected: 'Status equals New after reply',
        actual: 'Status stayed Closed',
        details: longDetails,
      },
    },
    {
      id: '05', name: 'Legacy old-format failure', status: 'FAIL',
      caseId: '500OLDOLDOLDOLDOLD', caseNumber: '3001', note: longNote,
    },
    { id: '02', name: 'Legacy old-format pass', status: 'PASS', caseId: '500LEGACYLEGACYLEG', caseNumber: '4001', note: '' },
    { id: '01', name: 'Errored before querying', status: 'ERROR', caseId: null, caseNumber: null, note: 'Not run: missing credentials.' },
  ];

  it('renders all links, summaries and structured failure details in the default mode', async () => {
    const out = path.join(tmp, 'all.pdf');
    await generateReport(makeSession(results, {
      rootCauses: [{ category: 'Closed handling', description: 'Reopen logic missing.', tests: '07' }],
    }), out, { testCasesDir: tmp });
    const pdf = readPdf(out);

    // Titles and summaries
    expect(pdf.text).toContain(squash('Test 11: Exact duplicate email creates only one Case'));
    expect(pdf.text).toContain(squash('Sends the same email twice and checks one Case.'));
    // All pass links, including the label
    expect(pdf.text).toContain(squash('Case 1001 (500AAAAAAAAAAAAAAA)'));
    expect(pdf.text).toContain(squash('Case 1002 (500BBBBBBBBBBBBBBB) - second check'));
    expect(pdf.uris).toContain(`${INSTANCE}/lightning/r/Case/500AAAAAAAAAAAAAAA/view`);
    expect(pdf.uris).toContain(`${INSTANCE}/lightning/r/Case/500BBBBBBBBBBBBBBB/view`);
    // Legacy single-case pass still links
    expect(pdf.uris).toContain(`${INSTANCE}/lightning/r/Case/500LEGACYLEGACYLEG/view`);
    // Failures: deep dive, no Case links
    expect(pdf.text).toContain(squash('Expected:'));
    expect(pdf.text).toContain(squash('Status equals New after reply'));
    expect(pdf.text).toContain(squash('Status stayed Closed'));
    expect(pdf.text).toContain(squash(longDetails));
    expect(pdf.uris.some((u) => u.includes('500FAILFAILFAILFAI'))).toBe(false);
    expect(pdf.uris.some((u) => u.includes('500OLDOLDOLDOLDOLD'))).toBe(false);
    // Legacy note appears complete (not truncated)
    expect(pdf.text).toContain(squash(longNote));
    // Error entry and root causes
    expect(pdf.text).toContain(squash('Not run: missing credentials.'));
    expect(pdf.text).toContain(squash('Reopen logic missing.'));
  });

  it('limited mode shows only the first link per passing test', async () => {
    const out = path.join(tmp, 'first.pdf');
    await generateReport(makeSession(results), out, { links: 'first', testCasesDir: tmp });
    const pdf = readPdf(out);
    expect(pdf.uris).toContain(`${INSTANCE}/lightning/r/Case/500AAAAAAAAAAAAAAA/view`);
    expect(pdf.uris.some((u) => u.includes('500BBBBBBBBBBBBBBB'))).toBe(false);
    expect(pdf.text).not.toContain(squash('Case 1002'));
    expect(pdf.text).toContain(squash('Case to verify:'));
  });

  it('renders a pure old-format session file (single caseId, note only)', async () => {
    const out = path.join(tmp, 'old.pdf');
    const old = makeSession([
      { id: '02', name: 'Empty body creates case with subject', status: 'PASS', caseId: '500OLDPASSOLDPASS12', caseNumber: '36784394', note: '' },
      { id: '15', name: 'Small attachment', status: 'FAIL', caseId: '500OLDFAILOLDFAIL12', caseNumber: '36784399', note: 'Stored as ContentVersion.' },
    ]);
    await generateReport(old, out, { testCasesDir: tmp });
    const pdf = readPdf(out);
    expect(pdf.text).toContain(squash('Test 02: Empty body creates case with subject'));
    expect(pdf.text).toContain(squash('Case 36784394'));
    expect(pdf.text).toContain(squash('Stored as ContentVersion.'));
    expect(pdf.uris).toContain(`${INSTANCE}/lightning/r/Case/500OLDPASSOLDPASS12/view`);
  });

  it('uses letter landscape and paginates many results without losing the last one', async () => {
    const many = [];
    for (let i = 0; i < 40; i++) {
      many.push({
        id: String(i + 100), name: `Generated test number ${i}`, status: i % 2 ? 'FAIL' : 'PASS',
        summary: 'A plain summary line.',
        cases: [{ caseId: `500${String(i).padStart(15, '0')}`, caseNumber: String(5000 + i) }],
        failure: { expected: 'exp', actual: 'act', details: 'det' },
      });
    }
    const out = path.join(tmp, 'many.pdf');
    await generateReport(makeSession(many), out, { testCasesDir: tmp });
    const raw = fs.readFileSync(out, 'latin1');
    expect(raw).toMatch(/\/MediaBox \[0 0 792 612\]/);
    const pdf = readPdf(out);
    expect(pdf.pages).toBeGreaterThan(1);
    expect(pdf.text).toContain(squash('Test 139: Generated test number 39'));
  });
});
