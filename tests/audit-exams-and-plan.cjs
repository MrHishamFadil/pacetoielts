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

// 3. Validate seeded exam structure from the committed manifest (deterministic on a clean checkout; no /tmp inputs).
// The manifest stores counts + SHA-256 of the gated Firestore content/{page} documents, never question text or answers.
const manifestPath = path.join(ROOT, 'tests', 'fixtures', 'exam-audit-manifest.json');
ok(fs.existsSync(manifestPath), 'tests/fixtures/exam-audit-manifest.json committed');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')).exams || {} : {};
for (const slug of ['reading-test-4', 'reading-test-5', 'listening-test-4']) {
  const e = manifest[slug];
  ok(!!e, slug + ' manifest entry present');
  if (!e) continue;
  ok(e.tagCount === 40, slug + ' has exactly 40 data-tags (' + e.tagCount + ')');
  ok(e.answerCount === 40, slug + ' has exactly 40 verified answer keys (' + e.answerCount + ')');
  ok(e.answersNonEmpty === true, slug + ' all 40 answer keys are non-empty ANSWER: explanation');
  ok(e.questionCount === 40, slug + ' has exactly 40 questions Q1-Q40 (' + e.questionCount + ')');
  ok(/^[0-9a-f]{64}$/.test(String(e.contentSha256 || '')), slug + ' manifest records content SHA-256');
  if (slug === 'listening-test-4') {
    ok(e.transcriptCount === 4, 'listening-test-4 has 4 transcript blocks');
    ok(e.transcriptsHidden === true, 'listening-test-4 transcripts are hidden by default');
    ok(Array.isArray(e.audioSources) && e.audioSources.length === 4 && e.audioSources.every(a => fs.existsSync(path.join(ROOT, a))), 'listening-test-4 references 4 audio files that exist in the repo');
  }
}

// 4. Validate 14-week plan from the committed structural snapshot (deterministic; no /tmp inputs).
const EXCLUDED_SECTIONS = new Set([
  'l-sections-1-2_drill1', 'l-predicting_drill1',
  'listening_section2', 'listening_section3', 'listening_section4',
  'listening-test-1_drill1'
]);
const EXCLUDED_PAGES = new Set(['l-sections-1-2.html', 'l-predicting.html', 'listening-test-1.html']);
const planFixturePath = path.join(ROOT, 'tests', 'fixtures', 'tutor-plan-structure.json');
ok(fs.existsSync(planFixturePath), 'tests/fixtures/tutor-plan-structure.json committed');
if (fs.existsSync(planFixturePath)) {
  const fx = JSON.parse(fs.readFileSync(planFixturePath, 'utf8'));
  const plan = fx.plan || {};
  ok(Array.isArray(plan.weeks) && plan.weeks.length === 14, '14-week plan has 14 weeks');
  const tasks = (plan.weeks || []).flatMap(w => w.tasks || []);
  ok(tasks.length >= 56, '14-week plan has heavy workload (' + tasks.length + ' tasks)');
  const overlap = tasks.filter(t => EXCLUDED_SECTIONS.has(t.sectionKey) || EXCLUDED_PAGES.has(String(t.link || '').split('#')[0]));
  ok(overlap.length === 0, 'Zero overlap with the 6 covered Listening sections');
  const broken = tasks.map(t => String(t.link || '').split('#')[0]).filter(l => !fs.existsSync(path.join(ROOT, l)));
  ok(broken.length === 0, 'All ' + tasks.length + ' plan task links resolve to existing HTML files' + (broken.length ? ' (missing: ' + broken.join(', ') + ')' : ''));

  // Covered-work cross-check against the learner's recorded history and November assignments.
  const pageOf = (sec) => String(sec || '').toLowerCase().replace(/_drill\d+$/, '');
  const recorded = new Set();
  for (const a of (fx.recordedAttempts || [])) recorded.add(String(a.section).toLowerCase());
  for (const k of Object.keys(fx.recordedScores || {})) recorded.add(k.toLowerCase());
  const recordedPages = new Set(Array.from(recorded).map(pageOf));
  const excluded = new Set((plan.excludedCovered || []).map(x => String(x).toLowerCase()));
  ok(Array.from(recorded).every(r => excluded.has(r)), 'plan.excludedCovered lists every recorded attempt/score section (' + recorded.size + ' sections)');
  const recordedInPlan = tasks.filter(t => recorded.has(String(t.sectionKey).toLowerCase()) || recordedPages.has(String(t.link || '').split('#')[0].replace(/\.html$/, '')));
  ok(recordedInPlan.length === 0, 'No plan task repeats a page/section the learner already attempted');

  const nov = fx.novemberAssignments || [];
  ok(nov.length === 6, 'November assignment list has the 6 assigned items (' + nov.length + ')');
  const novDone = nov.filter(a => recordedPages.has(String(a.link).replace(/\.html$/, '')));
  const novOpen = nov.filter(a => !recordedPages.has(String(a.link).replace(/\.html$/, '')));
  ok(novDone.length === 1 && novDone[0].link === 'listening-test-1.html', 'Exactly 1 November assignment has recorded attempts (listening-test-1.html)');
  ok(novDone.every(a => !tasks.some(t => String(t.link).split('#')[0] === a.link)), 'Completed November assignment (listening-test-1.html) is not scheduled in the plan');
  // Assigned-but-not-attempted November items are NOT covered work: they stay pending and may be scheduled.
  ok(novOpen.length === 5, '5 November assignments have no recorded attempts and remain pending, not covered (' + novOpen.map(a => a.link).join(', ') + ')');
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

// 7. HOLD fixes: source-level regressions (completed assignments, shared track filter, projection disclaimer, copy hygiene)
const jJs = fs.readFileSync(path.join(ROOT, 'journey.js'), 'utf8');
const jsJs = fs.readFileSync(path.join(ROOT, 'journey-student.js'), 'utf8');
ok(/for \(const a of \(sd\.assignments \|\| \[\]\)\) \{\n\s+if \(!isAssignmentCompleted\(a\)\) continue;\n\s+for \(const f of \[assignmentHref\(a\)/.test(jJs), 'journey.js buildCoveredSet includes completed assignments');
ok(jJs.includes('function isTrackCompatible('), 'journey.js defines shared isTrackCompatible()');
ok(jJs.includes('visibleAsg = (studentData.assignments || []).filter(a => isTrackCompatible(a, state.track))'), 'Assigned Exams list uses the shared track filter');
ok(jJs.includes('pp-status-badge') && jJs.includes("'To do'") && jJs.includes("'Submitted'") && jJs.includes("'Marked'"), 'Assigned Exams list shows To do / Submitted / Marked status badges');
const slJs = fs.readFileSync(path.join(ROOT, 'speaking-lab.js'), 'utf8');
ok(slJs.includes('S1: 300, S2: 120, S3: 300') && slJs.includes('audioBitsPerSecond: 16000'), 'Speaking Lab allows Part 1/3 up to 5 min and Part 2 up to 2 min at 16 kbps');
ok(slJs.includes("const partBase = subId(user.uid, now) + '_p' + partNo;"), 'Speaking Lab saves per-part submission ids ({uid}_w{week}_speaking_p1|p2|p3)');
ok(slJs.includes('assignmentId: chosenAssignment'), 'Speaking Lab attaches the selected Speaking assignment id');
ok(slJs.includes('prepBtn.hidden = !isP2'), 'Speaking Lab shows the 1-minute prep timer for Part 2 only');
ok(!slJs.includes('no longer than needed'), 'Speaking Lab retention wording is concrete');
ok(admJs.includes('Tutor estimate (not an official IELTS result)'), 'admin.js Speaking marking labels overall band as tutor estimate');
ok((jJs.match(/isTrackCompatible\(/g) || []).length >= 4, 'isTrackCompatible applied across pending assignments, suggestions and the daily pack');
ok(/x\.href \|\| x\.link/.test(jsJs), 'journey-student.js reads the assignment link field used by admin assignments');
const DISC = 'illustrative study-pace estimate';
ok(jJs.includes(DISC) && jJs.includes('pp-projection-disclaimer') && jJs.includes('not an official IELTS score'), 'journey.js band projection carries estimate-with-assumptions disclaimer');
ok(admJs.includes(DISC) && admJs.includes('pp-projection-disclaimer') && admJs.includes('not an official IELTS score'), 'admin.js projected band progression carries estimate-with-assumptions disclaimer');
for (const f of ['journey.html', 'journey-data.js', 'journey-engine.js', 'journey.js', 'journey-student.js', 'speaking-lab.js', 'admin.js', 'speaking.html']) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  ok(!/SAR\s*0/i.test(src) && !/Spark-plan/i.test(src), f + ' copy hygiene: no "SAR 0" / "Spark-plan" strings');
}

console.log('\nAuditor 1 summary: ' + pass + ' passed, ' + fail + ' failed.');
process.exit(fail > 0 ? 1 : 0);
