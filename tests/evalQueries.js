/**
 * Offline accuracy eval for plain-language student queries.
 *
 * Usage:
 *   node tests/evalQueries.js                 # print report
 *   node tests/evalQueries.js --verbose       # also list passing queries
 *   node tests/evalQueries.js --min-top3=90   # exit 1 if top-3 hit rate < 90%
 *
 * Measures two things:
 *  1. Elective ranking: ElectiveMLEngine.recommend(electives, program, query, 3)
 *     with the program already known.
 *  2. Program detection: the same exact-phrase + typo-tolerant keyword lookup
 *     that app.js detectProgram() performs, with no program known yet.
 */
const path = require("node:path");
const { ElectiveMLEngine } = require("../src/mlEngine.js");

const data = require(path.join(__dirname, "..", "data", "data.json"));
const cases = require(path.join(__dirname, "test-queries.json"));

const args = process.argv.slice(2);
const verbose = args.includes("--verbose");
const minArg = args.find((a) => a.startsWith("--min-top3="));
const minTop3 = minArg ? Number(minArg.split("=")[1]) : null;

// ---- Program detection (mirrors app.js detectProgram, without the chat-history guard) ----
function rawWords(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function editDistance(s, t) {
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function maxAllowedTypos(len) {
  if (len <= 3) return 0;
  if (len <= 6) return 1;
  return 2;
}

const keywordToProgram = new Map();
for (const prog of data.programs) {
  keywordToProgram.set(prog.code.toLowerCase(), prog.code);
  for (const kw of prog.keywords || []) keywordToProgram.set(kw.toLowerCase().trim(), prog.code);
}

function detectProgramCode(text) {
  const words = rawWords(text);
  const candidates = [];
  for (let i = 0; i < words.length; i++) {
    candidates.push(words[i]);
    if (i + 1 < words.length) candidates.push(`${words[i]} ${words[i + 1]}`);
    if (i + 2 < words.length) candidates.push(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }
  for (const cand of candidates) {
    if (keywordToProgram.has(cand)) return keywordToProgram.get(cand);
  }
  let best = null;
  for (const cand of candidates) {
    for (const [kw, code] of keywordToProgram) {
      const limit = Math.min(maxAllowedTypos(cand.length), maxAllowedTypos(kw.length));
      if (limit === 0) continue;
      const dist = editDistance(cand, kw);
      if (dist > 0 && dist <= limit && (!best || dist < best.dist)) best = { code, dist };
    }
  }
  return best ? best.code : null;
}

// ---- Run ----
const engine = new ElectiveMLEngine();
const perProgram = {};
const failures = [];
const passes = [];
let top1 = 0;
let top3 = 0;
let noMatch = 0;
let detectOk = 0;
let detectWrong = 0;

for (const c of cases) {
  const bucket = (perProgram[c.program] ||= { n: 0, top1: 0, top3: 0, detect: 0 });
  bucket.n += 1;

  const ranked = engine.recommend(data.electives, c.program, c.query, 3);
  const codes = ranked.map((r) => r.subjectCode);
  const hit1 = codes.length > 0 && c.expectedCodes.includes(codes[0]);
  const hit3 = codes.some((code) => c.expectedCodes.includes(code));
  if (hit1) { top1 += 1; bucket.top1 += 1; }
  if (hit3) { top3 += 1; bucket.top3 += 1; }
  if (codes.length === 0) noMatch += 1;

  const detected = detectProgramCode(c.query);
  if (detected === c.program) { detectOk += 1; bucket.detect += 1; }
  else if (detected) detectWrong += 1;

  const line = `[${c.program}] "${c.query}" -> got [${codes.join(", ") || "none"}] expected [${c.expectedCodes.join(", ")}]` +
    ` | detect=${detected || "none"}`;
  (hit1 ? passes : failures).push(line);
}

const n = cases.length;
const pct = (x, d = n) => ((x / d) * 100).toFixed(1);

console.log(`Plain-language eval: ${n} queries, ${data.electives.length} electives`);
console.log("");
console.log("Elective ranking (program known)");
console.log(`  top-1 hit rate : ${pct(top1)}%  (${top1}/${n})`);
console.log(`  top-3 hit rate : ${pct(top3)}%  (${top3}/${n})`);
console.log(`  no match       : ${pct(noMatch)}%  (${noMatch}/${n})`);
console.log("");
console.log("Program detection (program unknown)");
console.log(`  correct        : ${pct(detectOk)}%  (${detectOk}/${n})`);
console.log(`  wrong program  : ${pct(detectWrong)}%  (${detectWrong}/${n})`);
console.log(`  not detected   : ${pct(n - detectOk - detectWrong)}%  (${n - detectOk - detectWrong}/${n})`);
console.log("");
console.log("Per program (top-1 / top-3 / detect)");
for (const [prog, b] of Object.entries(perProgram)) {
  console.log(`  ${prog.padEnd(7)} ${pct(b.top1, b.n)}% / ${pct(b.top3, b.n)}% / ${pct(b.detect, b.n)}%  (n=${b.n})`);
}
console.log("");
console.log(`Top-1 misses (${failures.length}):`);
failures.forEach((f) => console.log(`  ${f}`));
if (verbose) {
  console.log("");
  console.log(`Top-1 hits (${passes.length}):`);
  passes.forEach((p) => console.log(`  ${p}`));
}

if (minTop3 !== null && (top3 / n) * 100 < minTop3) {
  console.error(`\nFAIL: top-3 hit rate ${pct(top3)}% is below --min-top3=${minTop3}%`);
  process.exit(1);
}
