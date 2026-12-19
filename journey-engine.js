/* Pace to IELTS — Phase 1 Adaptive Learning Engine, Account Isolation & Spaced Revision (P10)
 * Pure client-side rules-based engine.
 * Scoped storage keys:
 *   - Guest:      'pti_journey_v1:guest'
 *   - Signed-in:  'pti_journey_v1:uid:<uid>'
 * Never shares state across learners or accounts.
 */
(function (global) {
  'use strict';

  const STORAGE_PREFIX = 'pti_journey_v1';
  const REVISION_INTERVALS_DAYS = [1, 3, 7, 14, 30];

  // Configurable mastery rules (validated for Academic QA)
  const MASTERY_CONFIG = {
    minDistinctQuestions: 3,   // Require >= 3 distinct questions
    minAccuracyPct: 85,        // Require >= 85% accuracy
    requireSpacedReview: true, // Require at least 1 passed follow-up spaced review
    minReviewGapDays: 1        // Spaced review must be >= 1 day after first attempt
  };

  let activeUid = null;

  function normalizeUid(uid) {
    if (uid == null) return null;
    const s = String(uid).trim();
    return s ? s : null;
  }

  function getStorageKey(uidOverride) {
    const u = arguments.length > 0 ? normalizeUid(uidOverride) : activeUid;
    return u ? (STORAGE_PREFIX + ':uid:' + u) : (STORAGE_PREFIX + ':guest');
  }

  function defaultSkillStats() {
    return {
      attempts: 0,
      correct: 0,
      wrong: 0,
      solved: false,
      distinctQuestions: [],
      firstAttemptAt: null,
      passedSpacedReview: false,
      lastReviewPassedAt: null,
      repeatedDifficulty: false,
      masteryLevel: 'unstarted'
    };
  }

  function defaultState(uid) {
    const norm = normalizeUid(uid);
    return {
      version: 2,
      ownerUid: norm,
      step: 0,
      track: 'academic',
      examReasonId: null,
      selectedSkill: 'reading',
      explainerCompleted: false,
      personalization: {
        completed: false,
        targetBand: '7.0',
        currentLevel: 'intermediate',
        takenBefore: 'no',
        examDate: null,
        examPreset: '60d',
        dailyMinutes: 30,
        hardestSkill: 'reading',
        motivation: 'university',
        learningStyle: 'examples'
      },
      skills: {
        listening: defaultSkillStats(),
        reading:   defaultSkillStats(),
        writing:   defaultSkillStats(),
        speaking:  defaultSkillStats()
      },
      mistakes: [],
      revisionQueue: [],
      completedNodes: [],
      weeklySessions: 1,
      lastUpdatedAt: new Date().toISOString()
    };
  }

  function mergeSkill(saved) {
    const base = defaultSkillStats();
    if (!saved || typeof saved !== 'object') return base;
    return {
      ...base,
      ...saved,
      distinctQuestions: Array.isArray(saved.distinctQuestions) ? saved.distinctQuestions.slice() : []
    };
  }

  function safeRead(uidOverride) {
    const targetUid = arguments.length > 0 ? normalizeUid(uidOverride) : activeUid;
    const key = getStorageKey(targetUid);
    const base = defaultState(targetUid);
    try {
      const raw = global.localStorage && global.localStorage.getItem(key);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      return {
        ...base,
        ...parsed,
        ownerUid: targetUid,
        personalization: { ...base.personalization, ...(parsed.personalization || {}) },
        skills: {
          listening: mergeSkill(parsed.skills && parsed.skills.listening),
          reading:   mergeSkill(parsed.skills && parsed.skills.reading),
          writing:   mergeSkill(parsed.skills && parsed.skills.writing),
          speaking:  mergeSkill(parsed.skills && parsed.skills.speaking)
        },
        mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
        revisionQueue: Array.isArray(parsed.revisionQueue) ? parsed.revisionQueue : [],
        completedNodes: Array.isArray(parsed.completedNodes) ? parsed.completedNodes : []
      };
    } catch (_) {
      return base;
    }
  }

  function safeWrite(state) {
    if (!state || typeof state !== 'object') return;
    const targetUid = activeUid;
    state.ownerUid = targetUid;
    state.lastUpdatedAt = new Date().toISOString();
    const key = getStorageKey(targetUid);
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, JSON.stringify(state));
      }
    } catch (_) { /* ignore quota or private mode errors */ }

    if (typeof global.PTI_SYNC_JOURNEY === 'function') {
      try { global.PTI_SYNC_JOURNEY(state, targetUid); } catch (_) { /* never break UX */ }
    }
  }

  function setActiveUser(uidOrNull) {
    activeUid = normalizeUid(uidOrNull);
    return safeRead(activeUid);
  }

  function getActiveUser() {
    return activeUid;
  }

  function addDaysIso(days, nowMs) {
    const d = new Date(typeof nowMs === 'number' ? nowMs : Date.now());
    d.setDate(d.getDate() + days);
    return d.toISOString();
  }

  /**
   * Rules-based Adaptive Learning Engine (P10)
   * - Single-question warm-up completion is ALWAYS labelled "Warm-up complete" (never "Mastered").
   * - "Mastered" requires >= config.minDistinctQuestions distinct questions at >= config.minAccuracyPct%
   *   AND (when config.requireSpacedReview is true) a passed spaced review >= config.minReviewGapDays later.
   * - Recommendations respect track ('academic' vs 'general').
   */
  function evaluateAdaptiveBand(skillStats, track, customConfig) {
    const cfg = { ...MASTERY_CONFIG, ...(customConfig || {}) };
    const isGT = track === 'general';

    if (!skillStats || skillStats.attempts === 0) {
      return {
        tier: 'unstarted',
        accuracy: null,
        label: 'Ready to begin',
        recommendation: 'Start with the worked example, then try your first guided question.',
        nextAction: 'guided'
      };
    }

    // Display-only rounded percentage. Mastery decisions NEVER use this rounded value.
    const accuracy = Math.round((skillStats.correct / skillStats.attempts) * 100);
    const attemptsN = Number(skillStats.attempts) || 0;
    const correctN = Number(skillStats.correct) || 0;
    // Exact integer comparison BEFORE display rounding: e.g. 11/13 = 84.615% must FAIL an 85% gate.
    const meetsAccuracy = (thresholdPct) => attemptsN > 0 && (correctN * 100) >= (attemptsN * thresholdPct);
    const distinctCount = Array.isArray(skillStats.distinctQuestions) ? skillStats.distinctQuestions.length : 0;

    if (skillStats.repeatedDifficulty && accuracy < 70) {
      return {
        tier: 'reinforce-repeat',
        accuracy,
        label: 'Targeted review needed',
        recommendation: 'You hit a repeat trap here. Re-read the worked example slowly and complete a Day-1 spaced review.',
        nextAction: 'review'
      };
    }

    // Single-question or sub-threshold warm-up: NEVER call it "Mastered"
    if (distinctCount < cfg.minDistinctQuestions) {
      if (skillStats.solved && accuracy >= 70) {
        return {
          tier: 'warmup-complete',
          accuracy,
          label: 'Warm-up complete',
          recommendation: isGT
            ? 'Good start on your warm-up! Practise at least ' + cfg.minDistinctQuestions + ' distinct questions and pass a follow-up review (1+ day later) to confirm mastery.'
            : 'Good start on your warm-up! Practise at least ' + cfg.minDistinctQuestions + ' distinct questions and pass a follow-up review (1+ day later) to confirm mastery.',
          nextAction: 'guided'
        };
      }
      if (accuracy < 50) {
        return {
          tier: 'foundation',
          accuracy,
          label: 'Build foundation (<50%)',
          recommendation: 'Focus on the core rule before timing yourself. Review the strategy card and try another untimed question.',
          nextAction: 'foundation'
        };
      }
      return {
        tier: 'guided',
        accuracy,
        label: 'Guided practice (50–69%)',
        recommendation: 'You are spotting the main idea, with a few traps slipping through. Practise targeted questions with hints.',
        nextAction: 'guided'
      };
    }

    // >= minDistinctQuestions distinct questions completed
    if (accuracy < 50) {
      return {
        tier: 'foundation',
        accuracy,
        label: 'Build foundation (<50%)',
        recommendation: 'Focus on the core rule before timing yourself. Review your Mistake Notebook and drill untimed items.',
        nextAction: 'foundation'
      };
    }
    if (accuracy < 70) {
      return {
        tier: 'guided',
        accuracy,
        label: 'Guided practice (50–69%)',
        recommendation: 'Steady progress — keep drilling weak question types until your accuracy consistently passes 70%.',
        nextAction: 'guided'
      };
    }
    if (!meetsAccuracy(cfg.minAccuracyPct)) {
      return {
        tier: 'tempo',
        accuracy,
        label: 'Exam tempo (70–84%)',
        recommendation: isGT
          ? 'Solid accuracy! Practise under exam timing using Listening/Speaking drills or official IELTS General Training papers.'
          : 'Solid accuracy! Step up to a timed Academic section to build speed without losing precision.',
        nextAction: 'timed'
      };
    }

    // >= 85% across >= 3 distinct questions: check spaced review gate
    if (cfg.requireSpacedReview && !skillStats.passedSpacedReview) {
      return {
        tier: 'review-pending',
        accuracy,
        label: 'Strong accuracy · review pending',
        recommendation: 'Consistent ' + accuracy + '% accuracy across ' + distinctCount + ' distinct questions! Pass one follow-up spaced review (' + cfg.minReviewGapDays + '+ day later) to earn Mastered status.',
        nextAction: 'review'
      };
    }

    return {
      tier: 'mastered',
      accuracy,
      label: 'Mastered',
      recommendation: isGT
        ? 'Consistent mastery confirmed after spaced review. Continue with Listening/Speaking drills and official IELTS General Training sample papers.'
        : 'Consistent mastery confirmed after spaced review. Move on to the 30-minute Academic diagnostic or full timed Academic tests.',
      nextAction: isGT ? 'gt-practice' : 'diagnostic'
    };
  }

  function recordAttempt(state, payload) {
    const { skillId, questionId, isCorrect, question, chosen, tag, tip, nowMs } = payload;
    const s = state.skills[skillId];
    if (!s) return evaluateAdaptiveBand(null, state.track);

    const ts = typeof nowMs === 'number' ? nowMs : Date.now();
    if (!s.firstAttemptAt) s.firstAttemptAt = new Date(ts).toISOString();

    const qKey = String(questionId || question || ('q-' + s.attempts));
    if (!s.distinctQuestions.includes(qKey)) {
      s.distinctQuestions.push(qKey);
    }

    s.attempts += 1;
    if (isCorrect) {
      s.correct += 1;
      s.solved = true;
      markNodeComplete(state, 'first-guided');
      scheduleRevision(state, skillId, tag || (skillId + ' core strategy'), 0, ts);
    } else {
      s.wrong += 1;
      if (s.wrong >= 2) s.repeatedDifficulty = true;
      const existing = state.mistakes.find(m => m.skill === skillId && m.question === question && !m.resolved);
      if (!existing) {
        state.mistakes.unshift({
          id: 'm-' + ts + '-' + Math.random().toString(36).slice(2, 6),
          skill: skillId,
          question,
          chosen,
          tag: tag || 'Exam trap',
          tip: tip || 'Check qualifiers and confirmed details before choosing.',
          createdAt: new Date(ts).toISOString(),
          stageIndex: 0,
          nextReviewAt: addDaysIso(REVISION_INTERVALS_DAYS[0], ts),
          resolved: false
        });
      }
      scheduleRevision(state, skillId, tag || (skillId + ' trap review'), 0, ts);
    }

    const evalRes = evaluateAdaptiveBand(s, state.track);
    s.masteryLevel = evalRes.tier;
    safeWrite(state);
    return evalRes;
  }

  function recordGradedReview(state, skillId, passed, nowMs, customConfig) {
    const cfg = { ...MASTERY_CONFIG, ...(customConfig || {}) };
    const s = state.skills[skillId];
    if (!s || !s.firstAttemptAt) return { accepted: false, reason: 'no-prior-attempt' };
    if (!passed) return { accepted: false, reason: 'not-passed', evalRes: evaluateAdaptiveBand(s, state.track, cfg) };
    const ts = typeof nowMs === 'number' ? nowMs : Date.now();
    const firstMs = Date.parse(s.firstAttemptAt);
    const gapDays = (ts - firstMs) / (1000 * 60 * 60 * 24);
    if (gapDays < cfg.minReviewGapDays) {
      return { accepted: false, reason: 'too-soon', gapDays };
    }
    s.passedSpacedReview = true;
    s.lastReviewPassedAt = new Date(ts).toISOString();
    const evalRes = evaluateAdaptiveBand(s, state.track, cfg);
    s.masteryLevel = evalRes.tier;
    safeWrite(state);
    return { accepted: true, evalRes };
  }

  function recordSpacedReviewPass(state, skillId, nowMs, customConfig) {
    return recordGradedReview(state, skillId, true, nowMs, customConfig);
  }

  function scheduleRevision(state, skillId, topic, stageIndex, nowMs) {
    const idx = Math.max(0, Math.min(stageIndex, REVISION_INTERVALS_DAYS.length - 1));
    const days = REVISION_INTERVALS_DAYS[idx];
    const existing = state.revisionQueue.find(r => r.skill === skillId && r.topic === topic);
    if (existing) {
      existing.stageIndex = idx;
      existing.intervalDays = days;
      existing.nextReviewAt = addDaysIso(days, nowMs);
    } else {
      state.revisionQueue.push({
        id: 'rev-' + skillId + '-' + state.revisionQueue.length,
        skill: skillId,
        topic,
        stageIndex: idx,
        intervalDays: days,
        nextReviewAt: addDaysIso(days, nowMs)
      });
    }
  }

  // Reminder-only dismissal: advances the next reminder date but NEVER promotes mastery.
  function advanceRevision(state, revId, nowMs) {
    const item = state.revisionQueue.find(r => r.id === revId);
    if (!item) return;
    const nextIdx = Math.min(item.stageIndex + 1, REVISION_INTERVALS_DAYS.length - 1);
    item.stageIndex = nextIdx;
    item.intervalDays = REVISION_INTERVALS_DAYS[nextIdx];
    item.nextReviewAt = addDaysIso(item.intervalDays, nowMs);
    safeWrite(state);
  }

  function resolveMistake(state, mistakeId) {
    const m = state.mistakes.find(x => x.id === mistakeId);
    if (m) {
      m.resolved = true;
      safeWrite(state);
    }
  }

  function markNodeComplete(state, nodeId) {
    if (!state.completedNodes.includes(nodeId)) {
      state.completedNodes.push(nodeId);
    }
  }

  function getProvisionalIndicator(state) {
    const all = Object.values(state.skills);
    const totalAttempts = all.reduce((sum, s) => sum + s.attempts, 0);
    const totalCorrect = all.reduce((sum, s) => sum + s.correct, 0);
    const solvedCount = all.filter(s => s.solved).length;
    if (totalAttempts === 0) {
      return {
        display: 'Not started',
        sub: 'Complete a guided question to begin tracking practice accuracy.'
      };
    }
    const pct = Math.round((totalCorrect / totalAttempts) * 100);
    return {
      display: pct + '% accuracy (' + solvedCount + '/4 skills)',
      sub: 'Provisional practice indicator only — never an official IELTS band score.'
    };
  }

  function getExamCountdown(state) {
    const p = state.personalization || {};
    if (p.examDate) {
      const target = new Date(p.examDate + 'T00:00:00');
      const now = new Date();
      const diff = Math.ceil((target - now) / (1000 * 60 * 60 * 24));
      if (!Number.isNaN(diff)) {
        return diff > 0 ? diff + ' days left' : (diff === 0 ? 'Exam day!' : 'Date passed — update');
      }
    }
    if (p.examPreset === '30d') return '~30 days';
    if (p.examPreset === '60d') return '~60 days';
    if (p.examPreset === '90d') return '~90 days';
    return 'Flexible timeline';
  }

  function getTodaysMission(state) {
    const isGT = state.track === 'general';
    const hardest = (state.personalization && state.personalization.hardestSkill) || state.selectedSkill || 'reading';
    const stats = state.skills[hardest];
    const mins = (state.personalization && state.personalization.dailyMinutes) || 30;
    if (!stats || !stats.solved) {
      return {
        title: 'Finish your ' + cap(hardest) + ' guided warm-up',
        detail: 'Spot the #1 exam trap in ' + cap(hardest) + ' (' + Math.min(10, mins) + ' min of your ' + mins + '-min daily goal).',
        ctaLabel: 'Go to ' + cap(hardest) + ' warm-up',
        action: 'skill',
        skillId: hardest
      };
    }
    const unresolved = state.mistakes.filter(m => !m.resolved);
    if (unresolved.length > 0) {
      return {
        title: 'Clear ' + unresolved.length + ' item' + (unresolved.length > 1 ? 's' : '') + ' in your Mistake Notebook',
        detail: 'Review "' + unresolved[0].tag + '" before taking your next timed set.',
        ctaLabel: 'Jump to Mistake Notebook',
        action: 'scroll',
        targetId: 'dash-mistakes'
      };
    }
    if (isGT) {
      return {
        title: 'Practise Listening or Official General Training Samples',
        detail: 'Listening and Speaking are identical in General Training and Academic; use official IELTS.org samples for GT Reading & Letters.',
        ctaLabel: 'Open Listening Practice →',
        action: 'link',
        href: 'listening.html'
      };
    }
    return {
      title: 'Take the free 30-minute Academic Diagnostic Test',
      detail: 'Pinpoint your real Academic Reading & Listening profile and unlock a tailored study plan.',
      ctaLabel: 'Open Free Diagnostic →',
      action: 'link',
      href: 'diagnostic.html'
    };
  }

  function matchCoachAnswer(query, kb) {
    const q = String(query || '').toLowerCase().trim();
    if (!q) return null;
    let best = null;
    let bestScore = 0;
    for (const item of kb) {
      let score = 0;
      for (const kw of item.keywords) {
        if (q.includes(kw)) score += kw.length > 4 ? 3 : 2;
      }
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }
    if (best) return best.answer;
    return 'Good question! Focus on one skill at a time: check qualifiers in Reading, wait for speaker corrections in Listening, use Claim → Reason → Example in Writing, and extend Speaking answers naturally. Try one of the quick topics above or explore the full FAQ at faq.html.';
  }

  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  function hasProgress(state) {
    if (!state) return false;
    return state.step > 0 || state.completedNodes.length > 0 || Object.values(state.skills).some(s => s.attempts > 0);
  }

  function resetState() {
    const fresh = defaultState(activeUid);
    safeWrite(fresh);
    return fresh;
  }

  global.PTI_JOURNEY_ENGINE = {
    STORAGE_PREFIX,
    REVISION_INTERVALS_DAYS,
    MASTERY_CONFIG,
    getStorageKey,
    setActiveUser,
    getActiveUser,
    defaultState,
    load: safeRead,
    save: safeWrite,
    reset: resetState,
    evaluateAdaptiveBand,
    recordAttempt,
    recordGradedReview,
    recordSpacedReviewPass,
    scheduleRevision,
    advanceRevision,
    resolveMistake,
    markNodeComplete,
    getProvisionalIndicator,
    getExamCountdown,
    getTodaysMission,
    matchCoachAnswer,
    hasProgress
  };
})(window);
