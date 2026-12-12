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
  it('has at least the new regression tests 36 to 39', () => {
    const ids = cases.map((c) => c.tc.id);
    for (const id of ['36', '37', '38', '39']) expect(ids).toContain(id);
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
});
