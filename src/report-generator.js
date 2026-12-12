'use strict';

const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

/**
 * Parse CLI arguments for report-generator.
 * @param {string[]} args - Process argv (from index 2)
 * @returns {{ input: string|null, output: string|null, links: string }}
 *   links is "all" (default) or "first" (only the first Case link per test)
 */
function parseArgs(args) {
  const result = { input: null, output: null, links: 'all' };
  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--input':
        result.input = args[++i] || null;
        break;
      case '--output':
        result.output = args[++i] || null;
        break;
      case '--links':
        result.links = args[++i] || 'all';
        break;
      case '--first-link-only':
        result.links = 'first';
        break;
    }
  }
  return result;
}

/**
 * Status color mapping for PDF rendering.
 */
const STATUS_COLORS = {
  PASS: [34, 139, 34],   // Forest green
  FAIL: [220, 20, 60],   // Crimson
  ERROR: [255, 140, 0],  // Dark orange
  SKIPPED: [100, 100, 100], // Grey
};

const STATUS_BACKGROUNDS = {
  PASS: '#e8f5e9',
  FAIL: '#fdecee',
  ERROR: '#fff4e5',
  SKIPPED: '#f0f0f0',
};

const DEFAULT_TEST_CASES_DIR = path.resolve(__dirname, '..', 'tests', 'cases');

/**
 * Build a clickable Salesforce Case URL from instanceUrl and caseId.
 * @param {string} instanceUrl - e.g. "https://asu--dev.sandbox.lightning.force.com"
 * @param {string} caseId - 18-char Salesforce record ID
 * @returns {string} Full URL to the Case record
 */
function buildCaseUrl(instanceUrl, caseId) {
  if (!instanceUrl || !caseId) return null;
  // Ensure no trailing slash
  const base = instanceUrl.replace(/\/$/, '');
  return `${base}/lightning/r/Case/${caseId}/view`;
}

/**
 * Normalize a result's Case references to an array of { caseId, caseNumber, label }.
 * Supports the new `cases` array and old files with a single caseId/caseNumber.
 * @param {object} result - One entry of sessionData.results
 * @returns {Array<{caseId: string|null, caseNumber: string|null, label: string|null}>}
 */
function normalizeCases(result) {
  let list = [];
  if (Array.isArray(result.cases) && result.cases.length > 0) {
    list = result.cases.map((c) => ({
      caseId: c.caseId || null,
      caseNumber: c.caseNumber || null,
      label: c.label || null,
    }));
  } else if (result.caseId || result.caseNumber) {
    list = [{ caseId: result.caseId || null, caseNumber: result.caseNumber || null, label: null }];
  }
  return list.filter((c) => c.caseId || c.caseNumber);
}

/**
 * Apply the links option to a list of Cases.
 * @param {Array} cases - Normalized Cases
 * @param {string} links - "all" (default) or "first"
 * @returns {Array}
 */
function applyLinksOption(cases, links) {
  return links === 'first' ? cases.slice(0, 1) : cases;
}

/**
 * Normalize a failure description. Uses structured result.failure when present,
 * otherwise falls back to the legacy free-form note as details.
 * @param {object} result - One entry of sessionData.results
 * @returns {{expected: string, actual: string, details: string}|null}
 */
function normalizeFailure(result) {
  const f = result.failure;
  if (f && typeof f === 'object') {
    const details = Array.isArray(f.details) ? f.details.join('\n') : (f.details || '');
    return { expected: f.expected || '', actual: f.actual || '', details };
  }
  if (result.note) return { expected: '', actual: '', details: String(result.note) };
  return null;
}

/**
 * Find the plain-language summary for a test: result.summary, else the test case's
 * plainSummary field, else the result name.
 * @param {object} result - One entry of sessionData.results
 * @param {string} testCasesDir - Directory containing test-*.json files
 * @returns {string}
 */
function resolveSummary(result, testCasesDir) {
  if (result.summary) return result.summary;
  try {
    const id = String(result.id).toLowerCase();
    const file = fs.readdirSync(testCasesDir).find((f) => {
      const m = /^test-([0-9]+[a-z]?)-.*\.json$/i.exec(f);
      return m && m[1].toLowerCase() === id;
    });
    if (file) {
      const tc = JSON.parse(fs.readFileSync(path.join(testCasesDir, file), 'utf8'));
      if (tc.plainSummary) return tc.plainSummary;
    }
  } catch (e) {
    // fall through to name
  }
  return result.name || '';
}

/**
 * Generate a formatted PDF report from test session results.
 * @param {object} sessionData - The session results object
 * @param {string} outputPath - Path to write the PDF file
 * @param {{links?: string, testCasesDir?: string}} [options]
 *   links: "all" (default) shows every Case link on passing tests; "first" shows only the first.
 *   testCasesDir: where to read plainSummary from (default tests/cases).
 */
function generateReport(sessionData, outputPath, options = {}) {
  const links = options.links === 'first' ? 'first' : 'all';
  const testCasesDir = options.testCasesDir || DEFAULT_TEST_CASES_DIR;
  const doc = new PDFDocument({
    size: 'LETTER',
    layout: 'landscape',
    margins: { top: 40, bottom: 40, left: 40, right: 40 },
    info: {
      Title: `Test Session Report - ${sessionData.environment}`,
      Author: 'Email Handler Testing Framework',
      Subject: 'Salesforce Email-to-Case Handler Test Results',
      CreatedDate: new Date(),
    },
  });

  const pageWidth = 752; // letter landscape usable width (792 - 40 margins)
  const pageLeft = 40;
  const pageBottom = 572; // 612 - 40 bottom margin

  const stream = fs.createWriteStream(outputPath);
  doc.pipe(stream);

  // --- Header ---
  doc.fontSize(20).font('Helvetica-Bold')
    .text('Email-to-Case Handler Test Report', { align: 'center' });
  doc.moveDown(0.2);
  doc.fontSize(10).font('Helvetica')
    .fillColor('#555555')
    .text(`Generated: ${new Date().toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' })}`, { align: 'center' });
  doc.moveDown(1);

  // --- Summary Box ---
  const summaryY = doc.y;
  doc.rect(pageLeft, summaryY, pageWidth, 80).lineWidth(1).strokeColor('#cccccc').stroke();

  doc.fontSize(12).font('Helvetica-Bold').fillColor('#000000')
    .text('Session Summary', pageLeft + 15, summaryY + 10);
  doc.moveDown(0.2);

  doc.fontSize(10).font('Helvetica').fillColor('#333333');
  const col1X = pageLeft + 15;
  const col2X = pageLeft + 250;
  const col3X = pageLeft + 500;
  let infoY = doc.y;

  doc.text(`Environment: ${sessionData.environment}`, col1X, infoY);
  doc.text(`Org Alias: ${sessionData.orgAlias || 'N/A'}`, col2X, infoY);
  doc.text(`Instance: ${sessionData.instanceUrl || 'N/A'}`, col3X, infoY);
  infoY += 15;
  doc.text(`Date: ${sessionData.date || new Date().toISOString().split('T')[0]}`, col1X, infoY);
  doc.text(`Duration: ${sessionData.duration || 'N/A'}`, col2X, infoY);
  infoY += 15;

  // Result counts
  const passed = sessionData.results.filter(r => r.status === 'PASS').length;
  const failed = sessionData.results.filter(r => r.status === 'FAIL').length;
  const errors = sessionData.results.filter(r => r.status === 'ERROR').length;
  const skipped = sessionData.results.filter(r => r.status === 'SKIPPED').length;
  const total = sessionData.results.length;

  doc.font('Helvetica-Bold');
  doc.fillColor('#000000').text(`Total: ${total}`, col1X, infoY);
  doc.fillColor(...STATUS_COLORS.PASS).text(`Passed: ${passed}`, col1X + 80, infoY);
  doc.fillColor(...STATUS_COLORS.FAIL).text(`Failed: ${failed}`, col1X + 170, infoY);
  doc.fillColor(...STATUS_COLORS.ERROR).text(`Errors: ${errors}`, col1X + 260, infoY);
  doc.fillColor(...STATUS_COLORS.SKIPPED).text(`Skipped: ${skipped}`, col1X + 350, infoY);
  doc.fillColor('#000000');

  doc.y = summaryY + 88;
  doc.moveDown(0.8);

  // --- Per-test results ---
  doc.fontSize(13).font('Helvetica-Bold').fillColor('#000000')
    .text('Test Results', pageLeft, doc.y, { width: pageWidth });
  doc.moveDown(0.4);

  const instanceUrl = sessionData.instanceUrl || '';
  const innerX = pageLeft + 10;
  const innerWidth = pageWidth - 20;

  // Start a new page when fewer than `needed` points remain.
  const ensureSpace = (needed) => {
    if (doc.y + needed > pageBottom) doc.addPage();
  };

  sessionData.results.forEach((result) => {
    const status = result.status;
    const color = STATUS_COLORS[status] || [0, 0, 0];
    const title = `Test ${result.id}: ${result.name || ''}`;
    const summary = resolveSummary(result, testCasesDir);
    const statusWidth = 60;
    const titleWidth = innerWidth - statusWidth - 10;

    doc.font('Helvetica-Bold').fontSize(11);
    const titleHeight = doc.heightOfString(title, { width: titleWidth });
    const headerHeight = titleHeight + 10;
    doc.font('Helvetica').fontSize(9);
    const summaryHeight = summary ? doc.heightOfString(summary, { width: innerWidth }) : 0;

    // Keep the header, description and first body line together.
    ensureSpace(headerHeight + summaryHeight + 40);

    const top = doc.y;
    doc.rect(pageLeft, top, pageWidth, headerHeight).fill(STATUS_BACKGROUNDS[status] || '#eeeeee');
    doc.rect(pageLeft, top, 4, headerHeight).fill(color);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#000000')
      .text(title, innerX, top + 5, { width: titleWidth });
    doc.font('Helvetica-Bold').fontSize(11).fillColor(...color)
      .text(status, innerX + titleWidth + 10, top + 5, { width: statusWidth, align: 'right' });

    let y = top + headerHeight + 4;
    if (summary) {
      doc.font('Helvetica').fontSize(9).fillColor('#333333')
        .text(summary, innerX, y, { width: innerWidth });
      y = doc.y + 4;
    }

    if (status === 'PASS') {
      const cases = applyLinksOption(normalizeCases(result), links);
      if (cases.length > 0) {
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#555555')
          .text(cases.length > 1 ? 'Cases to verify:' : 'Case to verify:', innerX, y, { width: innerWidth });
        cases.forEach((c) => {
          const label = [c.caseNumber ? `Case ${c.caseNumber}` : 'Case', c.caseId ? `(${c.caseId})` : '', c.label ? `- ${c.label}` : '']
            .filter(Boolean).join(' ');
          const url = buildCaseUrl(instanceUrl, c.caseId);
          if (url) {
            doc.font('Helvetica').fontSize(9).fillColor('#1a73e8')
              .text(label, innerX + 10, doc.y, { width: innerWidth - 10, link: url, underline: true });
          } else {
            doc.font('Helvetica').fontSize(9).fillColor('#333333')
              .text(label, innerX + 10, doc.y, { width: innerWidth - 10 });
          }
        });
      } else {
        doc.font('Helvetica-Oblique').fontSize(8).fillColor('#999999')
          .text('No Case recorded for this test.', innerX, y, { width: innerWidth });
      }
      if (result.note) {
        doc.font('Helvetica').fontSize(8).fillColor('#666666')
          .text(`Note: ${result.note}`, innerX, doc.y + 2, { width: innerWidth });
      }
    } else {
      const failure = normalizeFailure(result);
      if (failure) {
        const rows = [
          ['Expected', failure.expected, 'Helvetica'],
          ['Actual', failure.actual, 'Helvetica'],
          ['Details', failure.details, 'Courier'],
        ];
        let first = true;
        rows.forEach(([label, value, font]) => {
          if (!value) return;
          doc.font('Helvetica-Bold').fontSize(8).fillColor(...color)
            .text(`${label}:`, innerX, first ? y : doc.y + 2, { width: innerWidth });
          first = false;
          doc.font(font).fontSize(font === 'Courier' ? 7.5 : 9).fillColor('#333333')
            .text(value, innerX + 10, doc.y, { width: innerWidth - 10 });
        });
      } else {
        doc.font('Helvetica-Oblique').fontSize(8).fillColor('#999999')
          .text('No failure details recorded.', innerX, y, { width: innerWidth });
      }
    }

    doc.fillColor('#000000');
    doc.y += 8;
  });

  // --- Root Causes Section ---
  if (sessionData.rootCauses && sessionData.rootCauses.length > 0) {
    ensureSpace(80);
    doc.y += 12;
    doc.fontSize(13).font('Helvetica-Bold')
      .text('Root Cause Analysis', pageLeft);
    doc.moveDown(0.4);

    sessionData.rootCauses.forEach((cause) => {
      if (doc.y > 520) doc.addPage();

      doc.fontSize(10).font('Helvetica-Bold').fillColor('#2c3e50')
        .text(cause.category, pageLeft);
      doc.fontSize(9).font('Helvetica').fillColor('#333333')
        .text(cause.description, pageLeft + 15, doc.y, { width: pageWidth - 15 });
      doc.fontSize(8).font('Helvetica').fillColor('#666666')
        .text(`Affected tests: ${cause.tests}`, pageLeft + 15);
      doc.moveDown(0.4);
    });
  }

  // --- Footer on last page ---
  if (doc.y > 540) doc.addPage();
  doc.fontSize(8).font('Helvetica').fillColor('#999999');
  doc.text(
    'Generated by email-handler-testing framework | Salesforce Email-to-Case Handler Tests',
    pageLeft, 560, { align: 'center', width: pageWidth }
  );

  doc.end();

  return new Promise((resolve, reject) => {
    stream.on('finish', () => resolve(outputPath));
    stream.on('error', reject);
  });
}

/**
 * Main entry point for CLI usage.
 */
async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!args.input) {
    console.error('Usage: node src/report-generator.js --input <session-results.json> [--output <report.pdf>] [--links all|first]');
    process.exit(1);
  }

  // Load session data
  const inputPath = path.resolve(args.input);
  if (!fs.existsSync(inputPath)) {
    console.error(`Input file not found: ${inputPath}`);
    process.exit(1);
  }

  const sessionData = JSON.parse(fs.readFileSync(inputPath, 'utf8'));

  // Determine output path
  const outputPath = args.output
    ? path.resolve(args.output)
    : path.resolve('generated-emails', `test-report-${sessionData.environment}-${Date.now()}.pdf`);

  // Ensure output directory exists
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const result = await generateReport(sessionData, outputPath, { links: args.links });
  console.log(JSON.stringify({ success: true, path: result }));
}

// Export for module use
module.exports = {
  generateReport,
  buildCaseUrl,
  parseArgs,
  normalizeCases,
  applyLinksOption,
  normalizeFailure,
  resolveSummary,
};

// Run as CLI if invoked directly
if (require.main === module) {
  main().catch((err) => {
    console.error(JSON.stringify({ success: false, error: err.message }));
    process.exit(1);
  });
}
