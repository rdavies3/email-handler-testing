import { describe, it, expect } from 'vitest';
import path from 'path';
import smtpSender from './smtp-sender.js';
const { parseArgs, validateTimestamp, resolveFixturePath, collectFixturePaths, ensureFixtures, createTransport } = smtpSender;

// Nothing here sends mail or opens a connection.

describe('--timestamp / --run-id', () => {
  it('parses --timestamp and its alias --run-id', () => {
    expect(parseArgs(['--timestamp', '123']).timestamp).toBe('123');
    expect(parseArgs(['--run-id', '456']).timestamp).toBe('456');
    expect(parseArgs([]).timestamp).toBeNull();
  });
  it('accepts digits only', () => {
    expect(validateTimestamp('1765800000000')).toBe('1765800000000');
    expect(validateTimestamp(null)).toBeNull();
    expect(validateTimestamp('')).toBeNull();
    expect(() => validateTimestamp("1'; DROP")).toThrow(/digits only/);
    expect(() => validateTimestamp('abc')).toThrow(/digits only/);
  });
});

describe('attachment fixtures', () => {
  const tc = {
    emailProperties: {
      attachments: [{ filename: 'a.txt', path: 'generated-emails/attachments/test-small.txt' }, { filename: 'b', content: 'x' }],
      inlineImages: [{ filename: 'i.png', path: 'generated-emails/attachments/test-inline-1kb.png', contentId: 'c' }],
    },
  };
  it('collects attachment and inline image paths, skipping inline content', () => {
    expect(collectFixturePaths(tc)).toEqual([
      'generated-emails/attachments/test-small.txt',
      'generated-emails/attachments/test-inline-1kb.png',
    ]);
    expect(collectFixturePaths({ emails: [{ subject: 's' }] })).toEqual([]);
  });
  it('resolves relative paths against the project root, not the cwd', () => {
    const p = resolveFixturePath('generated-emails/attachments/x.txt');
    expect(path.isAbsolute(p)).toBe(true);
    expect(p.endsWith(path.join('generated-emails', 'attachments', 'x.txt'))).toBe(true);
    expect(resolveFixturePath('/tmp/y.txt')).toBe('/tmp/y.txt');
  });
  it('generates missing fixtures once and reports none missing afterwards', () => {
    const present = new Set();
    let calls = 0;
    const deps = { exists: (p) => present.has(p), generate: () => { calls++; collectFixturePaths(tc).forEach((x) => present.add(resolveFixturePath(x))); }, outputDir: '/nowhere' };
    expect(ensureFixtures(tc, deps)).toEqual({ generated: true, missing: [] });
    expect(calls).toBe(1);
    expect(ensureFixtures(tc, deps)).toEqual({ generated: false, missing: [] });
    expect(calls).toBe(1);
  });
  it('reports a missing file outside the fixture folder instead of generating it', () => {
    const odd = { emailProperties: { attachments: [{ path: 'somewhere/else.bin' }] } };
    let calls = 0;
    const r = ensureFixtures(odd, { exists: () => false, generate: () => { calls++; }, outputDir: '/nowhere' });
    expect(calls).toBe(0);
    expect(r.missing).toEqual(['somewhere/else.bin']);
  });
});

describe('TLS verification', () => {
  const base = { host: 'smtp.test.com', port: 587, secure: false, auth: { username: 'u', password: 'p' } };
  it('verifies the server certificate by default', () => {
    const t = createTransport(base);
    expect(t.options.tls.rejectUnauthorized).toBe(true);
    t.close();
  });
  it('allows a self-signed certificate only when the credentials block opts in', () => {
    const t = createTransport({ ...base, allowSelfSignedCertificate: true });
    expect(t.options.tls.rejectUnauthorized).toBe(false);
    t.close();
  });
});

describe('resolveMode', () => {
  const { resolveMode } = smtpSender;
  it('follows the test case sendMethod when --mode is not given', () => {
    expect(resolveMode(parseArgs([]), { sendMethod: 'smtp-manipulated' })).toBe('manipulated');
    expect(resolveMode(parseArgs([]), { sendMethod: 'smtp' })).toBe('standard');
    expect(resolveMode(parseArgs([]), { sendMethod: 'eml' })).toBe('standard');
    expect(resolveMode(parseArgs([]), null)).toBe('standard');
  });
  it('an explicit --mode wins', () => {
    expect(resolveMode(parseArgs(['--mode', 'standard']), { sendMethod: 'smtp-manipulated' })).toBe('standard');
    expect(resolveMode(parseArgs(['--mode', 'manipulated']), { sendMethod: 'smtp' })).toBe('manipulated');
  });
});
