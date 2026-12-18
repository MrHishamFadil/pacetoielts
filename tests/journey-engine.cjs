// Unit tests for Pace to IELTS Phase 1 Journey Engine (account isolation, mastery rules, track fidelity)
// Run: node tests/journey-engine.cjs
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

function createFakeLocalStorage() {
  const store = new Map();
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); },
    keys() { return Array.from(store.keys()); }
  };
}

function loadJourneyEnv() {
  const storage = createFakeLocalStorage();
  const sandbox = {
    window: {},
    localStorage: storage,
    Date,
    Math,
    JSON,
    Array,
    Object,
    String,
    Number,
    Boolean
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, 'journey-data.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, 'journey-engine.js'), 'utf8'), sandbox);
  return { E: sandbox.PTI_JOURNEY_ENGINE, D: sandbox.PTI_JOURNEY_DATA, storage };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log('PASS ' + name);
}

// 1. Account & progress isolation: guest -> Learner A -> sign out -> Learner B -> Learner A
test('isolation: guest -> Learner A -> sign out -> Learner B -> Learner A', () => {
  const { E, storage } = loadJourneyEnv();

  // Guest session
  let s = E.setActiveUser(null);
  assert.equal(E.getStorageKey(), 'pti_journey_v1:guest');
  s.personalization.targetBand = '6.0';
  s.step = 2;
  E.save(s);

  // Sign in as Learner A
  s = E.setActiveUser('learnerA');
  assert.equal(E.getStorageKey(), 'pti_journey_v1:uid:learnerA');
  assert.equal(s.personalization.targetBand, '7.0', 'Learner A must not inherit guest targetBand');
  assert.equal(s.step, 0, 'Learner A must start clean');
  s.track = 'general';
  s.personalization.targetBand = '8.0';
  E.recordAttempt(s, {
    skillId: 'reading',
    questionId: 'q-a1',
    isCorrect: false,
    question: 'Library Saturday hours',
    chosen: 'True',
    tag: 'Day mismatch',
    tip: 'Check Saturdays'
  });

  // Sign out -> returns to guest scope; Learner A data must NOT leak
  s = E.setActiveUser(null);
  assert.equal(E.getStorageKey(), 'pti_journey_v1:guest');
  assert.equal(s.track, 'academic', 'Guest must not inherit Learner A track');
  assert.equal(s.mistakes.length, 0, 'Guest must not see Learner A mistakes');
  assert.equal(s.personalization.targetBand, '6.0', 'Guest retains own guest state');

  // Sign in as Learner B -> completely fresh isolated state
  s = E.setActiveUser('learnerB');
  assert.equal(E.getStorageKey(), 'pti_journey_v1:uid:learnerB');
  assert.equal(s.track, 'academic', 'Learner B must not inherit Learner A GT track');
  assert.equal(s.mistakes.length, 0, 'Learner B must not inherit Learner A mistakes');
  assert.equal(s.skills.reading.attempts, 0, 'Learner B must have 0 reading attempts');
  s.personalization.targetBand = '6.5';
  E.recordAttempt(s, {
    skillId: 'listening',
    questionId: 'q-b1',
    isCorrect: true,
    question: 'Meeting time',
    chosen: '6:30',
    tag: 'Distractor'
  });

  // Sign back in as Learner A -> restores exact Learner A state with zero leakage from B
  s = E.setActiveUser('learnerA');
  assert.equal(s.track, 'general', 'Learner A GT track restored');
  assert.equal(s.personalization.targetBand, '8.0', 'Learner A targetBand restored');
  assert.equal(s.mistakes.length, 1, 'Learner A mistake restored');
  assert.equal(s.skills.listening.attempts, 0, 'Learner B listening attempt must not leak to Learner A');

  // Verify no legacy shared key was written
  assert.equal(storage.getItem('pti_journey_v1'), null, 'Legacy shared key must not be used');
});

// 2. Mastery classification rules (never premature mastery from 1 question)
test('mastery: single correct answer is "Warm-up complete", never "Mastered"', () => {
  const { E } = loadJourneyEnv();
  const s = E.setActiveUser('m-user');
  const t0 = Date.UTC(2026, 11, 18, 12, 0, 0);

  const r1 = E.recordAttempt(s, {
    skillId: 'reading',
    questionId: 'r-q1',
    isCorrect: true,
    question: 'Q1',
    chosen: 'False',
    nowMs: t0
  });
  assert.equal(r1.label, 'Warm-up complete');
  assert.doesNotMatch(r1.label, /master/i);
});

test('mastery: requires >=3 distinct questions at >=85% AND spaced review >=1 day later', () => {
  const { E } = loadJourneyEnv();
  const s = E.setActiveUser('m-user-2');
  const t0 = Date.UTC(2026, 11, 18, 12, 0, 0);

  // Answer 3 distinct questions correctly on Day 0
  E.recordAttempt(s, { skillId: 'reading', questionId: 'q1', isCorrect: true, question: 'Q1', chosen: 'A', nowMs: t0 });
  E.recordAttempt(s, { skillId: 'reading', questionId: 'q2', isCorrect: true, question: 'Q2', chosen: 'B', nowMs: t0 + 1000 });
  const r3 = E.recordAttempt(s, { skillId: 'reading', questionId: 'q3', isCorrect: true, question: 'Q3', chosen: 'C', nowMs: t0 + 2000 });

  assert.equal(r3.tier, 'review-pending', 'Must not be Mastered before spaced review');
  assert.notEqual(r3.label, 'Mastered');

  // Attempt spaced review too soon (2 hours later) -> rejected
  const tooSoon = E.recordSpacedReviewPass(s, 'reading', t0 + 2 * 3600 * 1000);
  assert.equal(tooSoon.accepted, false);
  assert.equal(tooSoon.reason, 'too-soon');

  // Pass spaced review 25 hours later -> Mastered!
  const onTime = E.recordSpacedReviewPass(s, 'reading', t0 + 25 * 3600 * 1000);
  assert.equal(onTime.accepted, true);
  assert.equal(onTime.evalRes.tier, 'mastered');
  assert.equal(onTime.evalRes.label, 'Mastered');
});

test('mastery: configurable threshold override works for Academic QA', () => {
  const { E } = loadJourneyEnv();
  const s = E.setActiveUser('m-cfg');
  const t0 = Date.UTC(2026, 11, 18, 12, 0, 0);
  E.recordAttempt(s, { skillId: 'listening', questionId: 'l1', isCorrect: true, question: 'L1', chosen: '6:30', nowMs: t0 });
  E.recordAttempt(s, { skillId: 'listening', questionId: 'l2', isCorrect: true, question: 'L2', chosen: '7:00', nowMs: t0 + 1000 });
  E.recordSpacedReviewPass(s, 'listening', t0 + 26 * 3600 * 1000);

  // Under default config (minDistinctQuestions=3), 2 questions is still Warm-up complete
  assert.equal(E.evaluateAdaptiveBand(s.skills.listening, 'academic').label, 'Warm-up complete');
  // Under custom config (minDistinctQuestions=2), it qualifies as Mastered
  assert.equal(E.evaluateAdaptiveBand(s.skills.listening, 'academic', { minDistinctQuestions: 2 }).label, 'Mastered');
});

// 3. General Training vs Academic track fidelity
test('track fidelity: GT learner never receives Academic-only mission or roadmap links', () => {
  const { E, D } = loadJourneyEnv();
  const s = E.setActiveUser('gt-user');
  s.track = 'general';
  s.personalization.hardestSkill = 'reading';
  E.recordAttempt(s, { skillId: 'reading', questionId: 'r1', isCorrect: true, question: 'Q1', chosen: 'False' });

  const mission = E.getTodaysMission(s);
  assert.notEqual(mission.href, 'diagnostic.html', 'GT mission must not send learner to Academic diagnostic');

  const academicOnlyHrefs = new Set(['diagnostic.html', 'reading.html', 'reading-tfng.html', 'writing.html', 'writing-sampler.html', 'how-marking-works.html']);
  for (const node of D.roadmapNodesGeneral) {
    assert.ok(!academicOnlyHrefs.has(node.href), 'GT roadmap node must not link to Academic-only page: ' + node.href);
  }
  assert.ok(D.exercises.reading.nextHrefGeneral.startsWith('https://ielts.org/'), 'GT Reading next link must point to official IELTS GT resource');
  assert.ok(D.exercises.writing.nextHrefGeneral.startsWith('https://ielts.org/'), 'GT Writing next link must point to official IELTS GT resource');
});

// 4. Reminder dismissal vs graded follow-up review (Codex finding #2)
test('mastery: reminder dismissal (advanceRevision) NEVER promotes review-pending to mastered; graded pass DOES', () => {
  const { E } = loadJourneyEnv();
  const s = E.setActiveUser('m-rev-gate');
  const t0 = Date.UTC(2026, 11, 18, 12, 0, 0);

  E.recordAttempt(s, { skillId: 'reading', questionId: 'q1', isCorrect: true, question: 'Q1', chosen: 'A', nowMs: t0 });
  E.recordAttempt(s, { skillId: 'reading', questionId: 'q2', isCorrect: true, question: 'Q2', chosen: 'B', nowMs: t0 + 1000 });
  const r3 = E.recordAttempt(s, { skillId: 'reading', questionId: 'q3', isCorrect: true, question: 'Q3', chosen: 'C', nowMs: t0 + 2000 });
  assert.equal(r3.tier, 'review-pending');

  // Clicking "Mark reminder seen" (advanceRevision) 25 hours later must NOT promote mastery
  const revId = s.revisionQueue[0].id;
  E.advanceRevision(s, revId, t0 + 25 * 3600 * 1000);
  assert.equal(s.skills.reading.passedSpacedReview, false, 'Reminder dismissal must not mark spaced review passed');
  assert.equal(E.evaluateAdaptiveBand(s.skills.reading, 'academic').tier, 'review-pending');

  // Failing a graded review 25 hours later must NOT promote mastery
  const failedRev = E.recordGradedReview(s, 'reading', false, t0 + 25 * 3600 * 1000);
  assert.equal(failedRev.accepted, false);
  assert.equal(E.evaluateAdaptiveBand(s.skills.reading, 'academic').tier, 'review-pending');

  // Passing a graded review 25 hours later DOES promote to Mastered
  const passedRev = E.recordGradedReview(s, 'reading', true, t0 + 25 * 3600 * 1000);
  assert.equal(passedRev.accepted, true);
  assert.equal(passedRev.evalRes.tier, 'mastered');
  assert.equal(passedRev.evalRes.label, 'Mastered');
});

// 5. Option A: tiersPreview removed for Phase 1
test('phase-1 scope: tiersPreview removed from journey-data.js', () => {
  const { D } = loadJourneyEnv();
  assert.equal(D.tiersPreview, undefined);
});

// 6. Clean student copy: zero "SAR 0" across journey files (with regex self-check)
test('copy hygiene: zero "SAR 0" in journey HTML/JS files', () => {
  const sarRegex = /SAR\s*0/i;
  assert.equal(sarRegex.test('SAR 0'), true, 'Regex self-check must match "SAR 0"');
  assert.equal(sarRegex.test('SAR0'), true, 'Regex self-check must match "SAR0"');
  for (const f of ['journey.html', 'journey-data.js', 'journey-engine.js', 'journey.js', 'journey-student.js']) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    assert.equal(sarRegex.test(src), false, 'Found "SAR 0" in ' + f);
  }
});

// 7. Raw integer 85% mastery gate (ChatGPT/Wabi hardening): rounding must never promote below-threshold accuracy
test('mastery gate: 11/13 (84.615%) FAILS the 85% gate; 17/20 (85.0%) PASSES (exact integer math before rounding)', () => {
  const { E } = loadJourneyEnv();
  assert.equal(Math.round((11 / 13) * 100), 85, 'Sanity: 11/13 rounds UP to 85 for display');

  const mk = (correct, attempts, distinct) => ({
    attempts, correct, wrong: attempts - correct, solved: correct > 0,
    distinctQuestions: Array.from({ length: distinct }, (_, i) => 'q' + (i + 1)),
    firstAttemptAt: new Date(Date.UTC(2026, 11, 1)).toISOString(),
    passedSpacedReview: true, repeatedDifficulty: false
  });

  const r1113 = E.evaluateAdaptiveBand(mk(11, 13, 4), 'academic');
  assert.notEqual(r1113.tier, 'mastered', '11/13 must not be Mastered');
  assert.notEqual(r1113.tier, 'review-pending', '11/13 must not reach review-pending');
  assert.equal(r1113.tier, 'tempo', '11/13 stays at Exam tempo');

  const r1720 = E.evaluateAdaptiveBand(mk(17, 20, 4), 'academic');
  assert.equal(r1720.tier, 'mastered', '17/20 (exactly 85%) passes the gate');

  // Without spaced review, 17/20 is review-pending, 11/13 still is not
  const p1720 = E.evaluateAdaptiveBand({ ...mk(17, 20, 4), passedSpacedReview: false }, 'academic');
  assert.equal(p1720.tier, 'review-pending');
  const p1113 = E.evaluateAdaptiveBand({ ...mk(11, 13, 4), passedSpacedReview: false }, 'academic');
  assert.equal(p1113.tier, 'tempo');

  // Graded review promotion path also respects the raw gate
  const s = E.setActiveUser('raw-gate');
  const t0 = Date.UTC(2026, 11, 1, 9, 0, 0);
  for (let i = 0; i < 13; i++) {
    E.recordAttempt(s, { skillId: 'listening', questionId: 'lq' + i, isCorrect: i < 11, question: 'LQ' + i, chosen: 'x', nowMs: t0 + i * 1000 });
  }
  assert.equal(s.skills.listening.correct, 11);
  assert.equal(s.skills.listening.attempts, 13);
  const g = E.recordGradedReview(s, 'listening', true, t0 + 26 * 3600 * 1000);
  assert.notEqual(s.skills.listening.masteryLevel, 'mastered', '11/13 cannot be promoted to Mastered by a graded review pass');
  assert.ok(!g.evalRes || g.evalRes.tier !== 'mastered');
});

console.log('\nSUMMARY: ' + passed + '/' + passed + ' journey-engine unit tests PASSED');
