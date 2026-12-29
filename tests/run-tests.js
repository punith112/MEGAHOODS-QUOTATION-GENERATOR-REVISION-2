/* MEGAHOODS — repo test suite (no browser needed; run: node tests/run-tests.js)
   Covers: repo hygiene, GAS single-source-of-truth, and the pure calculation
   functions extracted live from index.html so they cannot drift from the app. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log('  PASS  ' + name); }
                            else { fail++; console.log('  FAIL  ' + name); } };

/* ---------- helpers ---------- */
// Pull the inline <script> body out of index.html
function inlineScript(){
  const m = html.match(/<script>([\s\S]*)<\/script>\s*<\/body>/);
  if (!m) throw new Error('inline script not found');
  return m[1];
}
// Extract a top-level `function name(...){ ... }` with balanced braces
function extractFn(src, name){
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('function ' + name + ' not found');
  let i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++){
    if (src[i] === '{') depth++;
    else if (src[i] === '}'){ depth--; if (!depth) return src.slice(start, i + 1); }
  }
  throw new Error('function ' + name + ' unbalanced');
}
// Extract a single-line `const name = ...;`
function extractConst(src, name){
  const re = new RegExp('const ' + name + '\\s*= [^;]+;');
  const m = src.match(re);
  if (!m) throw new Error('const ' + name + ' not found');
  return m[0];
}
function runSandbox(extraSetup){
  const src = inlineScript();
  const names = ['quoteNoUsed', 'nextQuoteNo'];
  const parts = [extractConst(src, 'N')];
  names.forEach(n => parts.push(extractFn(src, n)));
  const sandbox = { console };
  if (extraSetup) extraSetup(sandbox);
  vm.createContext(sandbox);
  vm.runInContext(parts.join('\n') + '\n' + sandbox.__test, sandbox);
}
const FIXED = '2026-12-28T10:00:00+05:30';
function fixedDateSandbox(sandbox){
  sandbox.Date = class extends Date {
    constructor(...a){ super(...(a.length ? a : [FIXED])); }
    static now(){ return new Date(FIXED).getTime(); }
  };
}

/* ---------- 1. repo hygiene ---------- */
console.log('\n[1] Repo hygiene');
{
  const rootHtml = fs.readdirSync(ROOT).filter(f => /\.html$/i.test(f) && f !== 'index.html');
  ok(rootHtml.length === 0, 'index.html is the only HTML file at repo root'
     + (rootHtml.length ? ' (found: ' + rootHtml.join(', ') + ')' : ''));
  ok(fs.existsSync(path.join(ROOT, 'MEGAHOODS_Google_Drive_Sync_v3.txt')), 'canonical GAS script file exists');
}

/* ---------- 2. GAS single source of truth ---------- */
console.log('\n[2] Sync script single source of truth');
{
  const gas = fs.readFileSync(path.join(ROOT, 'MEGAHOODS_Google_Drive_Sync_v3.txt'), 'utf8').trim();
  const m = html.match(/const GAS_SOURCE = `([\s\S]*?)`;/);
  ok(!!m, 'GAS_SOURCE is embedded in index.html');
  if (m) ok(m[1].trim() === gas, 'embedded GAS_SOURCE matches MEGAHOODS_Google_Drive_Sync_v3.txt exactly');
  ok(gas.includes("if(a==='read_sheet')"), 'GAS exposes read_sheet (needed for cloud-safe quote numbers)');
  ok(gas.includes("if(a==='lead')") && gas.includes("if(a==='siteop')"), 'GAS exposes lead + siteop actions');
}

/* ---------- 3. pure functions, extracted from the live source ---------- */
console.log('\n[3] Calculation functions (extracted from index.html)');
try {
  const src = inlineScript();
  const sandbox = { console };
  vm.createContext(sandbox);
  vm.runInContext(
    [extractConst(src, 'N'), extractFn(src, 'words')].join('\n') + `
      const t = [];
      t.push(['N blank -> 0',        N('') === 0]);
      t.push(['N junk  -> 0',        N('abc') === 0]);
      t.push(['N num   -> num',      N('4800') === 4800 && N(13) === 13]);
      t.push(['words 0',             words(0) === 'Zero Rupees Only']);
      t.push(['words 653479',        words(653479) === 'Six Lakh Fifty Three Thousand Four Hundred Seventy Nine Rupees Only']);
      t.push(['words 105610',        words(105610) === 'One Lakh Five Thousand Six Hundred Ten Rupees Only']);
      t.push(['words 138200',        words(138200) === 'One Lakh Thirty Eight Thousand Two Hundred Rupees Only']);
      globalThis.__results = t;`, sandbox);
  sandbox.__results.forEach(([n, r]) => ok(r, n));
} catch (e) { ok(false, 'words/N tests threw: ' + e.message); }

try {
  const results = [];
  const run = (setup, label, expect) => {
    const src = inlineScript();
    const sandbox = { console, RECORDS: [], CLOUD_QUOTE_NOS: new Set() };
    fixedDateSandbox(sandbox);
    setup && setup(sandbox);
    vm.createContext(sandbox);
    vm.runInContext(
      [extractConst(src, 'N'), extractFn(src, 'quoteNoUsed'), extractFn(src, 'nextQuoteNo')].join('\n') +
      `\n globalThis.__r = nextQuoteNo();`, sandbox);
    ok(sandbox.__r === expect, label + ' -> ' + sandbox.__r + (sandbox.__r === expect ? '' : ' (expected ' + expect + ')'));
  };
  run(null, 'first number of the day', 'MEGA/QT/2812/2026/01');
  run(s => s.RECORDS = [{ meta: { quoteNo: 'MEGA/QT/2812/2026/01' } }],
      'skips number used locally', 'MEGA/QT/2812/2026/02');
  run(s => s.CLOUD_QUOTE_NOS = new Set(['MEGA/QT/2812/2026/01', 'MEGA/QT/2812/2026/02']),
      'skips numbers used on other devices', 'MEGA/QT/2812/2026/03');
} catch (e) { ok(false, 'nextQuoteNo tests threw: ' + e.message); }

/* ---------- 4. feature wiring (static checks on the shipped source) ---------- */
console.log('\n[4] Feature wiring');
ok(/S\.cust\.poref\|\|'—'/.test(html), 'Project Ref on the MEGAVERKS quote comes from cust.poref');
ok(html.includes("bind('cust.poref'"), 'customer form has a Project ref input');
ok(/@media print\{[\s\S]*print-color-adjust:exact/.test(html), 'quote stylesheet has print-colour + page-break rules');
ok(/async function newQuote\(\)[\s\S]*?await refreshCloudQuoteNos\(\)/.test(html) && /S\.meta\.quoteNo = nextQuoteNo\(\)/.test(html),
   'newQuote refreshes cloud numbers before assigning the quote number');
ok(/CLOUD_QUOTE_NOS\.add\(rec\.meta\.quoteNo\)/.test(html), 'Drive pull feeds the used-number set');
ok(/function backupNag\(\)/.test(html) && /setTimeout\(backupNag, 2500\)/.test(html), 'backup nag runs at startup');
ok(/function stampExport\(\)/.test(html) && /stampExport\(\);/.test(html), 'exports stamp the backup date');
ok(/requestIdleCallback\(clipBoot/.test(html), 'CLIP mascot boots on browser idle, not on the startup path');

/* ---------- summary ---------- */
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
