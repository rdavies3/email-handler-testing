import { describe, it, expect } from 'vitest';
const { toThreadReference, substituteThreadId } = require('./thread-id');

describe('toThreadReference', () => {
  it('wraps a bare token', () => {
    expect(toThreadReference('_00Dxx000._500xx000')).toBe('ref:_00Dxx000._500xx000:ref');
  });
  it('keeps an already complete reference unchanged', () => {
    expect(toThreadReference('ref:_00Dxx000._500xx000:ref')).toBe('ref:_00Dxx000._500xx000:ref');
  });
  it('completes a half-wrapped value', () => {
    expect(toThreadReference('ref:_abc')).toBe('ref:_abc:ref');
    expect(toThreadReference('_abc:ref')).toBe('ref:_abc:ref');
  });
  it('trims whitespace', () => {
    expect(toThreadReference('  _abc \n')).toBe('ref:_abc:ref');
  });
  it('returns null for nothing', () => {
    expect(toThreadReference(null)).toBeNull();
    expect(toThreadReference(undefined)).toBeNull();
    expect(toThreadReference('   ')).toBeNull();
    expect(toThreadReference('ref::ref')).toBeNull();
  });
});

describe('substituteThreadId', () => {
  it('replaces every occurrence with the complete reference', () => {
    expect(substituteThreadId('Re: x {{thread_id}} / {{thread_id}}', '_abc')).toBe('Re: x ref:_abc:ref / ref:_abc:ref');
  });
  it('leaves text alone when no thread id is known', () => {
    expect(substituteThreadId('Re: x {{thread_id}}', null)).toBe('Re: x {{thread_id}}');
  });
  it('the reference is found the way the handler finds it', () => {
    const body = substituteThreadId('Hello\n\n{{thread_id}}\n', '_abc');
    const start = body.indexOf('ref:') + 4;
    const end = body.indexOf(':ref');
    expect(end).toBeGreaterThan(start);
    expect(body.substring(start, end)).toBe('_abc');
  });
});
