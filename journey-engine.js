/* Pace to IELTS — Phase 1 Adaptive Learning Engine, Spaced Revision & Persistence (P10)
 * Pure client-side rules-based engine. Zero paid APIs.
 * Stores guest state in localStorage ('pti_journey_v1') with a non-breaking additive Firestore sync hook.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'pti_journey_v1';
  const REVISION_INTERVALS_DAYS = [1, 3, 7, 14, 30];

  function defaultState() {
    return {
      version: 1,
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
        listening: { attempts: 0, correct: 0, wrong: 0, solved: false, repeatedDifficulty: false, masteryLevel: 'unstarted' },
        reading:   { attempts: 0, correct: 0, wrong: 0, solved: false, repeatedDifficulty: false, masteryLevel: 'unstarted' },
        writing:   { attempts: 0, correct: 0, wrong: 0, solved: false, repeatedDifficulty: false, masteryLevel: 'unstarted' },
        speaking:  { attempts: 0, correct: 0, wrong: 0, solved: false, repeatedDifficulty: false, masteryLevel: 'unstarted' }
      },
      mistakes: [],       // { id, skill, question, chosen, tag, tip, createdAt, stageIndex, nextReviewAt, resolved }
      revisionQueue: [],  // { id, skill, topic, stageIndex, intervalDays, nextReviewAt }
      completedNodes: [], // roadmap node ids
      weeklySessions: 1,
      lastUpdatedAt: new Date().toISOString()
    };
  }

  function safeRead() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        ...base,
        ...parsed,
        personalization: { ...base.personalization, ...(parsed.personalization || {}) },
        skills: {
          listening: { ...base.skills.listening, ...(parsed.skills && parsed.skills.listening) },
          reading:   { ...base.skills.reading,   ...(parsed.skills && parsed.skills.reading) },
          writing:   { ...base.skills.writing,   ...(parsed.skills && parsed.skills.writing) },
          speaking:  { ...base.skills.speaking,  ...(parsed.skills && parsed.skills.speaking) }
        },
        mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
        revisionQueue: Array.isArray(parsed.revisionQueue) ? parsed.revisionQueue : [],
        completedNodes: Array.isArray(parsed.completedNodes) ? parsed.completedNodes : []
      };
    } catch (_) {
      return defaultState();
    }
  }

  function safeWrite(state) {
    state.lastUpdatedAt = new Date().toISOString();
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch (_) { /* ignore quota or privacy mode errors */ }

    // Non-breaking additive Firestore sync hook (only fires if an external authenticated sync adapter is registered)
    if (typeof global.PTI_SYNC_JOURNEY === 'function') {
      try { global.PTI_SYNC_JOURNEY(state); } catch (_) { /* never break UX */ }
    }
  }

  function addDaysIso(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString();
  }

  /**
   * Rules-based Adaptive Learning Engine (P10)
   * Band thresholds:
   * - < 50%: Reinforce foundation + worked example
   * - 50–69%: Guided practice + targeted trap hints
   * - 70–84%: Exam-tempo practice
   * - 85%+: Mastery badge + stretch challenge
   * - Repeated difficulty (wrong >= 2 in same skill): flag for spaced review + coach tip
   */
  function evaluateAdaptiveBand(skillStats) {
    if (!skillStats || skillStats.attempts === 0) {
      return {
        tier: 'unstarted',
        accuracy: null,
        label: 'Ready to begin',
        recommendation: 'Start with the worked example, then try your first guided question.',
        nextAction: 'guided'
      };
    }
    const accuracy = Math.round((skillStats.correct / skillStats.attempts) * 100);
    if (skillStats.repeatedDifficulty && accuracy < 70) {
      return {
        tier: 'reinforce-repeat',
        accuracy,
        label: 'Targeted review needed',
        recommendation: 'You hit a repeat trap here. Re-read the worked example slowly and schedule a Day-1 spaced review.',
        nextAction: 'review'
      };
    }
    if (accuracy < 50) {
      return {
        tier: 'foundation',
        accuracy,
        label: 'Build foundation (<50%)',
        recommendation: 'Focus on the core rule before timing yourself. Review the strategy card and try one untimed drill.',
        nextAction: 'foundation'
      };
    }
    if (accuracy < 70) {
      return {
        tier: 'guided',
        accuracy,
        label: 'Guided practice (50–69%)',
        recommendation: 'You are spotting the main idea, with a few traps slipping through. Practise 5 targeted questions with hints.',
        nextAction: 'guided'
      };
    }
    if (accuracy < 85) {
      return {
        tier: 'tempo',
        accuracy,
        label: 'Exam tempo (70–84%)',
        recommendation: 'Solid accuracy! Step up to a timed section to build speed without losing precision.',
        nextAction: 'timed'
      };
    }
    return {
      tier: 'mastery',
      accuracy,
      label: 'Warm-up mastered (85%+)',
      recommendation: 'Great accuracy on this warm-up. Move on to the 30-minute diagnostic or a full Academic test.',
      nextAction: 'diagnostic'
    };
  }

  function recordAttempt(state, payload) {
    const { skillId, isCorrect, question, chosen, tag, tip } = payload;
    const s = state.skills[skillId];
    if (!s) return state;

    s.attempts += 1;
    if (isCorrect) {
      s.correct += 1;
      s.solved = true;
      markNodeComplete(state, 'first-guided');
      scheduleRevision(state, skillId, tag || (skillId + ' core strategy'), 0);
    } else {
      s.wrong += 1;
      if (s.wrong >= 2) s.repeatedDifficulty = true;
      const existing = state.mistakes.find(m => m.skill === skillId && m.question === question && !m.resolved);
      if (!existing) {
        state.mistakes.unshift({
          id: 'm-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          skill: skillId,
          question,
          chosen,
          tag: tag || 'Exam trap',
          tip: tip || 'Check qualifiers and confirmed details before choosing.',
          createdAt: new Date().toISOString(),
          stageIndex: 0,
          nextReviewAt: addDaysIso(REVISION_INTERVALS_DAYS[0]),
          resolved: false
        });
      }
      scheduleRevision(state, skillId, tag || (skillId + ' trap review'), 0);
    }

    const evalRes = evaluateAdaptiveBand(s);
    s.masteryLevel = evalRes.tier;
    safeWrite(state);
    return evalRes;
  }

  function scheduleRevision(state, skillId, topic, stageIndex) {
    const idx = Math.max(0, Math.min(stageIndex, REVISION_INTERVALS_DAYS.length - 1));
    const days = REVISION_INTERVALS_DAYS[idx];
    const existing = state.revisionQueue.find(r => r.skill === skillId && r.topic === topic);
    if (existing) {
      existing.stageIndex = idx;
      existing.intervalDays = days;
      existing.nextReviewAt = addDaysIso(days);
    } else {
      state.revisionQueue.push({
        id: 'rev-' + skillId + '-' + state.revisionQueue.length,
        skill: skillId,
        topic,
        stageIndex: idx,
        intervalDays: days,
        nextReviewAt: addDaysIso(days)
      });
    }
  }

  function advanceRevision(state, revId) {
    const item = state.revisionQueue.find(r => r.id === revId);
    if (!item) return;
    const nextIdx = Math.min(item.stageIndex + 1, REVISION_INTERVALS_DAYS.length - 1);
    item.stageIndex = nextIdx;
    item.intervalDays = REVISION_INTERVALS_DAYS[nextIdx];
    item.nextReviewAt = addDaysIso(item.intervalDays);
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
    // NEVER claim this is an official IELTS band — explicitly provisional practice indicator only.
    const all = Object.values(state.skills);
    const totalAttempts = all.reduce((sum, s) => sum + s.attempts, 0);
    const totalCorrect = all.reduce((sum, s) => sum + s.correct, 0);
    const solvedCount = all.filter(s => s.solved).length;
    if (totalAttempts === 0) {
      return {
        display: 'Not started',
        sub: 'Complete a guided question or diagnostic to begin tracking practice accuracy.'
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
    return {
      title: 'Take the free 30-minute Diagnostic Test',
      detail: 'Pinpoint your real Reading & Listening profile and unlock a tailored study plan.',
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
    return 'Good question! For official IELTS Academic prep, focus on one skill at a time: check qualifiers in Reading, wait for speaker corrections in Listening, use Claim → Reason → Example in Writing, and extend Speaking answers naturally. Try one of the quick topics above or explore the full FAQ at faq.html.';
  }

  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  function hasProgress(state) {
    if (!state) return false;
    return state.step > 0 || state.completedNodes.length > 0 || Object.values(state.skills).some(s => s.attempts > 0);
  }

  function resetState() {
    const fresh = defaultState();
    safeWrite(fresh);
    return fresh;
  }

  global.PTI_JOURNEY_ENGINE = {
    STORAGE_KEY,
    REVISION_INTERVALS_DAYS,
    defaultState,
    load: safeRead,
    save: safeWrite,
    reset: resetState,
    evaluateAdaptiveBand,
    recordAttempt,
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
