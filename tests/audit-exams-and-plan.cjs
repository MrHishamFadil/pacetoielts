#!/usr/bin/env node
// Auditor 1 — Automated & Domain Accuracy Audit for New 40-Q Exams, Audio, 14-Week Plan, Speaking Lab & Privacy
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  PASS:', msg); }
  else { fail++; console.error('  FAIL:', msg); }
}

console.log('=== Auditor 1: Exams, Audio, Plan, Speaking Lab & Zero-PII Audit ===');

// 1. New exam HTML shells
for (const slug of ['reading-test-4', 'reading-test-5', 'listening-test-4']) {
  const p = path.join(ROOT, slug + '.html');
  ok(fs.existsSync(p), slug + '.html shell exists');
  if (fs.existsSync(p)) {
    const h = fs.readFileSync(p, 'utf8');
    ok(h.includes('data-gated="1"'), slug + '.html has data-gated="1"');
    ok(h.includes('pacetoielts.com/' + slug + '.html'), slug + '.html has canonical URL');
  }
}

// 2. Listening Test 4 multi-voice British MP3 files
for (let i = 1; i <= 4; i++) {
  const mp3 = path.join(ROOT, 'audio', 'listening-test-4-p' + i + '.mp3');
  ok(fs.existsSync(mp3), 'audio/listening-test-4-p' + i + '.mp3 exists');
  if (fs.existsSync(mp3)) {
    const buf = fs.readFileSync(mp3);
    ok(buf.length > 100000, 'listening-test-4-p' + i + '.mp3 size > 100KB (' + Math.round(buf.length / 1024) + ' KB)');
    const isId3 = buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33;
    const isMpeg = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
    ok(isId3 || isMpeg, 'listening-test-4-p' + i + '.mp3 has valid MP3/ID3 header');
  }
}

// 3. Validate seeded exam HTML structure (if /tmp snapshots present)
for (const slug of ['reading-test-4', 'reading-test-5', 'listening-test-4']) {
  const tmpHtml = '/tmp/pti-' + slug + '.html';
  if (fs.existsSync(tmpHtml)) {
    const h = fs.readFileSync(tmpHtml, 'utf8');
    const tags = (h.match(/data-tags="([^"]+)"/) || ['', ''])[1].split(',').filter(Boolean);
    ok(tags.length === 40, slug + ' has exactly 40 data-tags (' + tags.length + ')');
    const ansMatch = h.match(/<details class="answers"><summary>Show all answers<\/summary><ol>([\s\S]*?)<\/ol><\/details>/);
    const ansItems = ansMatch ? (ansMatch[1].match(/<li>[\s\S]*?<\/li>/g) || []) : [];
    ok(ansItems.length === 40, slug + ' has exactly 40 verified answer keys (' + ansItems.length + ')');
    const nonEmptyAns = ansItems.every(li => {
      const t = li.replace(/<\/?li>/g, '').trim();
      return t.includes(':') && t.split(':')[0].trim().length > 0;
    });
    ok(nonEmptyAns, slug + ' all 40 answer keys are non-empty ANSWER: explanation');
    const quizBeforeAns = h.slice(h.indexOf('<section class="quiz'), h.indexOf('<details class="answers">'));
    const ols = quizBeforeAns.match(/<ol[^>]*>[\s\S]*?<\/ol>/g) || [];
    const qCount = ols.reduce((acc, ol) => acc + (ol.match(/<li>[\s\S]*?<\/li>/g) || []).length, 0);
    ok(qCount === 40, slug + ' has exactly 40 questions Q1-Q40 (' + qCount + ')');
    if (slug === 'listening-test-4') {
      const transcripts = h.match(/<details class="transcript"[^>]*>/g) || [];
      ok(transcripts.length === 4, 'listening-test-4 has 4 transcript blocks');
      ok(transcripts.every(t => !/\bopen\b/i.test(t)), 'listening-test-4 transcripts are hidden by default');
    }
  }
}

// 4. Validate 14-week plan (if /tmp/pti-seeded-plan.json present)
const EXCLUDED_SECTIONS = new Set([
  'l-sections-1-2_drill1', 'l-predicting_drill1',
  'listening_section2', 'listening_section3', 'listening_section4',
  'listening-test-1_drill1'
]);
const EXCLUDED_PAGES = new Set(['l-sections-1-2.html', 'l-predicting.html', 'listening-test-1.html']);

if (fs.existsSync('/tmp/pti-seeded-plan.json')) {
  const plan = JSON.parse(fs.readFileSync('/tmp/pti-seeded-plan.json', 'utf8'));
  ok(Array.isArray(plan.weeks) && plan.weeks.length === 14, '14-week plan has 14 weeks');
  const tasks = plan.weeks.flatMap(w => w.tasks || []);
  ok(tasks.length >= 56, '14-week plan has heavy workload (' + tasks.length + ' tasks)');
  const overlap = tasks.filter(t => EXCLUDED_SECTIONS.has(t.sectionKey) || EXCLUDED_PAGES.has(String(t.link || '').split('#')[0]));
  ok(overlap.length === 0, 'Zero overlap with the 6 covered Listening sections');
  const broken = tasks.map(t => String(t.link || '').split('#')[0]).filter(l => !fs.existsSync(path.join(ROOT, l)));
  ok(broken.length === 0, 'All ' + tasks.length + ' plan task links resolve to existing HTML files' + (broken.length ? ' (missing: ' + broken.join(', ') + ')' : ''));
}

// 5. Speaking Lab & Admin Plans wiring + syntax checks
const spkHtml = fs.readFileSync(path.join(ROOT, 'speaking.html'), 'utf8');
ok(spkHtml.includes('speaking-lab.js'), 'speaking.html loads speaking-lab.js');
const spkJs = fs.readFileSync(path.join(ROOT, 'speaking-lab.js'), 'utf8');
ok(spkJs.includes('MediaRecorder') && spkJs.includes('72 hours'), 'speaking-lab.js has MediaRecorder and 72-hour feedback copy');
const admJs = fs.readFileSync(path.join(ROOT, 'admin.js'), 'utf8');
ok(admJs.includes("'Plans'") && admJs.includes('function Plans(') && admJs.includes('Download audio for lab') && admJs.includes('72 hours'), 'admin.js has Plans tab, Download audio for lab, and 72-hour copy');

for (const jsFile of ['journey.js', 'journey-student.js', 'admin.js', 'speaking-lab.js']) {
  try {
    execSync('node --check ' + JSON.stringify(path.join(ROOT, jsFile)), { stdio: 'pipe' });
    ok(true, jsFile + ' passes node --check syntax validation');
  } catch (e) {
    ok(false, jsFile + ' syntax check failed: ' + e.message);
  }
}

// 6. Zero hardcoded student PII in all tracked & untracked repo files
const piiNeedles = ['aXNoYXRh', 'U2hhdGE=', 'eVZueDBHVTBadGh3T0VRc3U0NEJUWkp4aURKMw=='].map(s => Buffer.from(s, 'base64').toString('utf8'));
const repoFiles = execSync('git ls-files -co --exclude-standard', { cwd: ROOT, encoding: 'utf8' })
  .split(/\r?\n/).filter(Boolean).filter(f => !/\.(mp3|png|jpg|jpeg|webp|woff2?|pdf|ico)$/i.test(f));
const piiHits = [];
for (const rel of repoFiles) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) continue;
  const txt = fs.readFileSync(full, 'utf8');
  for (const n of piiNeedles) {
    if (txt.toLowerCase().includes(n.toLowerCase())) {
      piiHits.push(rel);
    }
  }
}
ok(piiHits.length === 0, 'Zero hardcoded student PII in all repo files' + (piiHits.length ? ' (hits: ' + piiHits.join(', ') + ')' : ''));

console.log('\nAuditor 1 summary: ' + pass + ' passed, ' + fail + ' failed.');
process.exit(fail > 0 ? 1 : 0);
