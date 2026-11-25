#!/usr/bin/env node
/**
 * Automated UI/UX Quality Gates Auditor (POL-UIUX-GATE-002 / PRD-DS-2026-001)
 *
 * Usage:
 *   node scripts/audit-ui-gates.mjs               # Strict mode (exits 1 on violations)
 *   node scripts/audit-ui-gates.mjs --report-only # Baseline report mode (exits 0)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const WEB_SRC_DIR = path.join(ROOT_DIR, 'apps', 'web', 'src');
const TOKENS_DIR = path.join(WEB_SRC_DIR, 'design-system', 'tokens');
const DS_DIR = path.join(WEB_SRC_DIR, 'design-system');
const INDEX_HTML_PATH = path.join(ROOT_DIR, 'apps', 'web', 'index.html');

const reportOnly = process.argv.includes('--report-only');

function toPosixRelative(filePath) {
  return path.relative(ROOT_DIR, filePath).split(path.sep).join('/');
}

function walkFiles(dir, extensions) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, extensions));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * Replaces comments with spaces while preserving line breaks so line numbers stay accurate.
 */
function stripCommentsPreserveLines(content, isCss = false) {
  let out = content.replace(/\/\*[\s\S]*?\*\//g, (match) =>
    match.replace(/[^\n]/g, ' ')
  );
  if (!isCss) {
    // Strip // comments while avoiding URLs like https:// or http://
    out = out.replace(/(^|[^:])\/\/.*$/gm, (match, prefix) => {
      return prefix + ' '.repeat(match.length - prefix.length);
    });
  }
  return out;
}

/**
 * Strips JS regex literals while preserving line breaks so Gate 2 does not flag /[0-9]/ etc.
 */
function stripRegexLiteralsPreserveLines(content) {
  return content.replace(
    /(^|[=(,:;!&|?{}\s]|return)\s*(\/(?:\\.|\[(?:\\.|[^\]\n])*\]|[^/\n*])(?:\\.|\[(?:\\.|[^\]\n])*\]|[^/\n])*\/[gimsuy]*)/gm,
    (match, prefix, regexLit) => {
      const leading = match.slice(0, match.length - regexLit.length);
      return leading + ' '.repeat(regexLit.length);
    }
  );
}

const gates = {
  gate2FakeBrackets: [],
  outOfTokenHex: [],
  undefinedCssVars: [],
  rawHtmlControls: [],
  viewportZoomLocked: [],
};

// ---------------------------------------------------------------------------
// 1. Gate 2: Fake-bracket glyphs in JSX/UI strings
// ---------------------------------------------------------------------------
const GATE2_REGEX = /\[[A-ZÀ-Ỹ0-9\s→X\?V\.\-]+\]/g;
const tsFiles = walkFiles(WEB_SRC_DIR, ['.ts', '.tsx']);

for (const file of tsFiles) {
  const raw = fs.readFileSync(file, 'utf8');
  const stripped = stripRegexLiteralsPreserveLines(
    stripCommentsPreserveLines(raw, false)
  );
  const lines = stripped.split('\n');

  lines.forEach((line, idx) => {
    GATE2_REGEX.lastIndex = 0;
    let match;
    while ((match = GATE2_REGEX.exec(line)) !== null) {
      const charBefore = match.index > 0 ? line[match.index - 1] : '';
      // Skip array/object indexing such as arr[0], match[1], w[0], list[0]
      if (/[\w\)\]\.]/.test(charBefore)) {
        continue;
      }
      gates.gate2FakeBrackets.push({
        file: toPosixRelative(file),
        line: idx + 1,
        snippet: match[0],
      });
    }
  });
}

// ---------------------------------------------------------------------------
// 2. Hardcoded #hex colors outside apps/web/src/design-system/tokens/
// ---------------------------------------------------------------------------
const HEX_REGEX = /(?:^|[\s:,'"`(\[])(#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?(?:[0-9a-fA-F]{2})?)\b/g;
const sourceAndStyleFiles = walkFiles(WEB_SRC_DIR, ['.ts', '.tsx', '.css']);

for (const file of sourceAndStyleFiles) {
  if (file.startsWith(TOKENS_DIR + path.sep) || file === TOKENS_DIR) {
    continue;
  }

  const isCss = file.endsWith('.css');
  const raw = fs.readFileSync(file, 'utf8');
  const stripped = stripCommentsPreserveLines(raw, isCss);
  const lines = stripped.split('\n');

  lines.forEach((line, idx) => {
    // In CSS files, skip selector lines like `#id {` that have no declaration colon
    if (isCss && !line.includes(':') && line.includes('{')) {
      return;
    }
    HEX_REGEX.lastIndex = 0;
    let match;
    while ((match = HEX_REGEX.exec(line)) !== null) {
      gates.outOfTokenHex.push({
        file: toPosixRelative(file),
        line: idx + 1,
        snippet: match[1],
      });
    }
  });
}

// ---------------------------------------------------------------------------
// 3. Undefined CSS custom properties var(--...) across CSS files
// ---------------------------------------------------------------------------
const cssFiles = walkFiles(WEB_SRC_DIR, ['.css']);
const definedCssVars = new Set();

for (const file of cssFiles) {
  const raw = fs.readFileSync(file, 'utf8');
  const stripped = stripCommentsPreserveLines(raw, true);
  const defRegex = /(--[a-zA-Z0-9-]+)\s*:/g;
  let match;
  while ((match = defRegex.exec(stripped)) !== null) {
    definedCssVars.add(match[1]);
  }
}

for (const file of cssFiles) {
  const raw = fs.readFileSync(file, 'utf8');
  const stripped = stripCommentsPreserveLines(raw, true);
  const lines = stripped.split('\n');

  lines.forEach((line, idx) => {
    const varRegex = /var\(\s*(--[a-zA-Z0-9-]+)/g;
    let match;
    while ((match = varRegex.exec(line)) !== null) {
      const varName = match[1];
      if (!definedCssVars.has(varName)) {
        gates.undefinedCssVars.push({
          file: toPosixRelative(file),
          line: idx + 1,
          snippet: varName,
        });
      }
    }
  });
}

// ---------------------------------------------------------------------------
// 4. Raw <button and <input outside apps/web/src/design-system/
//    (Allow <input type="file" only inside EvidencePhotoPicker)
// ---------------------------------------------------------------------------
const tsxFiles = walkFiles(WEB_SRC_DIR, ['.tsx']);

for (const file of tsxFiles) {
  if (file.startsWith(DS_DIR + path.sep) || file === DS_DIR) {
    continue;
  }

  const raw = fs.readFileSync(file, 'utf8');
  const stripped = stripCommentsPreserveLines(raw, false);
  const tagRegex = /<(button|input)\b/g;
  let match;

  while ((match = tagRegex.exec(stripped)) !== null) {
    const tagName = match[1];
    const startIdx = match.index;
    const lineNum = stripped.slice(0, startIdx).split('\n').length;

    if (tagName === 'input' && path.basename(file).includes('EvidencePhotoPicker')) {
      // Inspect tag chunk up to '>' to confirm type="file"
      const tagEnd = stripped.indexOf('>', startIdx);
      const tagText = tagEnd !== -1 ? stripped.slice(startIdx, tagEnd + 1) : '';
      if (/type\s*=\s*["']file["']/.test(tagText)) {
        continue;
      }
    }

    gates.rawHtmlControls.push({
      file: toPosixRelative(file),
      line: lineNum,
      snippet: `<${tagName}>`,
    });
  }
}

// ---------------------------------------------------------------------------
// 5. Viewport user-scalable=no check in apps/web/index.html
// ---------------------------------------------------------------------------
if (fs.existsSync(INDEX_HTML_PATH)) {
  const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
  const lines = html.split('\n');
  lines.forEach((line, idx) => {
    if (/name\s*=\s*["']viewport["']/i.test(line) && /user-scalable\s*=\s*no/i.test(line)) {
      gates.viewportZoomLocked.push({
        file: toPosixRelative(INDEX_HTML_PATH),
        line: idx + 1,
        snippet: 'user-scalable=no',
      });
    }
  });
}

// ---------------------------------------------------------------------------
// Print Report
// ---------------------------------------------------------------------------
const sections = [
  { key: 'gate2FakeBrackets', label: 'Gate 2: Fake-bracket glyphs' },
  { key: 'outOfTokenHex', label: 'Token SSoT: Out-of-token #hex colors' },
  { key: 'undefinedCssVars', label: 'CSS Tokens: Undefined var(--...) in CSS' },
  { key: 'rawHtmlControls', label: 'Gate 3: Raw <button>/<input> outside design-system/' },
  { key: 'viewportZoomLocked', label: 'WCAG 2.1 AA: Viewport user-scalable=no' },
];

let totalViolations = 0;

console.log('=== UI/UX Quality Gate Audit ===');
for (const section of sections) {
  const items = gates[section.key];
  totalViolations += items.length;
  const status = items.length === 0 ? 'PASS' : 'FAIL';
  console.log(`\n[${status}] ${section.label}: ${items.length} violation(s)`);

  if (items.length > 0) {
    const byFile = new Map();
    for (const item of items) {
      if (!byFile.has(item.file)) byFile.set(item.file, []);
      byFile.get(item.file).push(item);
    }
    for (const [file, fileItems] of byFile.entries()) {
      const sample = fileItems
        .slice(0, 5)
        .map((i) => `L${i.line}:${i.snippet}`)
        .join(', ');
      const extra = fileItems.length > 5 ? ` (+${fileItems.length - 5} more)` : '';
      console.log(`  - ${file} (${fileItems.length}): ${sample}${extra}`);
    }
  }
}

console.log(`\nTotal UI Gate Violations: ${totalViolations}`);
if (reportOnly) {
  console.log('Mode: --report-only (exiting 0)');
  process.exit(0);
}

process.exit(totalViolations > 0 ? 1 : 0);
