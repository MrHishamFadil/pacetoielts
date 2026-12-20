/* Pace to IELTS — Phase 1 Interactive Student Journey Controller (P01–P13)
 * Amendments:
 *  1. Account-isolated storage via auth.js 'iyp-auth' event + setActiveUser(uid|null)
 *  2. Honest mastery labels ("Warm-up complete" vs multi-question + spaced-review "Mastered")
 *  3. Strict General Training vs Academic track fidelity across every screen
 *  4. Clean student copy (no pricing/currency strings); tier preview removed for Phase 1
 */
(function () {
  'use strict';

  const D = window.PTI_JOURNEY_DATA;
  const E = window.PTI_JOURNEY_ENGINE;
  if (!D || !E) return;

  const $ = (id) => document.getElementById(id);
  const screenEl = $('screen');
  const controlsEl = $('controls');
  const stepLabelEl = $('step-label');
  const stepDotsEl = $('step-dots');
  const confettiEl = $('confetti-layer');

  const STEP_NAMES = [
    'Welcome',
    'Discover IELTS',
    'Choose Track',
    'Exam Breakdown',
    'Personalise',
    'Choose Skill',
    'Worked Example',
    'Guided Practice',
    'Your Plan',
    'My Dashboard'
  ];

  const SKILL_ICONS = {
    listening: '<path d="M8 34v-4a24 24 0 0 1 48 0v4"/><rect x="4" y="30" width="13" height="24" rx="5" fill="#51438c"/><rect x="47" y="30" width="13" height="24" rx="5" fill="#51438c"/>',
    reading: '<path fill="#fff" d="M3 10l29 8 29-8v39l-29 8-29-8zM32 18v39M10 23l14 4m-14 6 14 4m16-10 14-4m-14 14 14-4"/>',
    writing: '<path fill="#fff" d="M5 59l4-16L48 4l12 12-39 39zM9 43l12 12M40 12l12 12"/>',
    speaking: '<rect x="4" y="8" width="56" height="39" rx="14" fill="#51438c"/><path fill="#51438c" d="M19 46v10l13-10"/><path stroke="#fff" stroke-width="6" d="M19 28h.1M32 28h.1M45 28h.1"/>'
  };

  function iconSvg(skillId) {
    return '<svg class="skill-icon" aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="#51438c" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">' + (SKILL_ICONS[skillId] || '') + '</svg>';
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  const personalMountEl = $('personal-practice-mount');
  let activeUserProfile = (window.IYP_USER && window.IYP_USER.uid) ? { ...window.IYP_USER } : null;
  let studentData = { loaded: false, assignments: [], attempts: [], scores: {}, mistakes: [], tutorPlan: null };
  let coachHistory = [];

  function syncTrackChrome() {
    const isGT = state.track === 'general';
    const gtSamplesUrl = D.meta.officialLinks.testFormat;
    const gtGuideUrl = D.meta.officialLinks.generalTraining;

    document.querySelectorAll('[data-track-link="diagnostic"]').forEach(a => {
      if (isGT) {
        a.setAttribute('href', gtSamplesUrl);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener');
        a.textContent = 'GT Official Samples ↗';
      } else {
        a.setAttribute('href', 'diagnostic.html');
        a.removeAttribute('target');
        a.removeAttribute('rel');
        a.textContent = a.dataset.academicLabel || 'Diagnostic';
      }
    });

    document.querySelectorAll('[data-track-link="practice"]').forEach(a => {
      if (isGT) {
        a.setAttribute('href', 'listening.html');
        a.textContent = 'Listening & Speaking';
      } else {
        a.setAttribute('href', 'reading.html');
        a.textContent = a.dataset.academicLabel || 'Practice';
      }
    });

    document.querySelectorAll('[data-track-link="feedback"]').forEach(a => {
      if (isGT) {
        a.setAttribute('href', gtGuideUrl);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener');
        a.textContent = 'General Training Guide ↗';
      } else {
        a.setAttribute('href', 'how-marking-works.html');
        a.removeAttribute('target');
        a.removeAttribute('rel');
        a.textContent = a.dataset.academicLabel || 'Tutor feedback';
      }
    });
  }

  function clearCoachState() {
    coachHistory = [];
    if (coachMsgs) coachMsgs.innerHTML = '';
    if (coachInput) coachInput.value = '';
    closeCoach();
  }

  function formatShortDate(iso) {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    } catch (_) {
      return '';
    }
  }

  function buildCompletedKeys(attempts, scores) {
    const done = new Set();
    for (const a of (attempts || [])) {
      if (a && a.section) done.add(String(a.section).toLowerCase());
    }
    for (const k of Object.keys(scores || {})) {
      done.add(String(k).toLowerCase());
    }
    return done;
  }

  function isTaskCompleted(task, doneSet) {
    if (!task) return false;
    const key = String(task.sectionKey || '').toLowerCase();
    if (key && doneSet.has(key)) return true;
    const base = key.replace(/_drill\d+$/, '');
    if (base && doneSet.has(base)) return true;
    return false;
  }

  function computeSmartSuggestions(plan, attempts, doneSet) {
    const tips = [];
    const lowAtt = (attempts || []).filter(a => a.max >= 3 && a.pct < 75).sort((a, b) => a.pct - b.pct)[0];
    if (lowAtt) {
      tips.push({
        label: 'Fix lowest recorded section',
        text: lowAtt.section + ' (' + lowAtt.score + '/' + lowAtt.max + ', ' + lowAtt.pct + '%) — review distractors & re-attempt similar tasks.',
        href: 'mistakes.html'
      });
    }
    const skillsSeen = new Set((attempts || []).map(a => {
      const s = String(a.section || '').toLowerCase();
      if (s.includes('read') || s.startsWith('r-')) return 'Reading';
      if (s.includes('listen') || s.startsWith('l-')) return 'Listening';
      if (s.includes('writ')) return 'Writing';
      if (s.includes('speak')) return 'Speaking';
      return '';
    }).filter(Boolean));
    for (const sk of ['Reading', 'Writing', 'Speaking']) {
      if (!skillsSeen.has(sk)) {
        const nextForSkill = (plan.weeks || []).flatMap(w => w.tasks || []).find(t => t.skill === sk && !isTaskCompleted(t, doneSet));
        if (nextForSkill) {
          tips.push({
            label: 'Launch untouched skill: ' + sk,
            text: nextForSkill.title + ' (' + (nextForSkill.estMinutes || 40) + ' min)',
            href: nextForSkill.link
          });
        }
      }
      if (tips.length >= 3) break;
    }
    const nextHeavy = (plan.weeks || []).flatMap(w => w.tasks || []).find(t => !isTaskCompleted(t, doneSet));
    if (nextHeavy && !tips.some(x => x.href === nextHeavy.link)) {
      tips.push({
        label: 'Next heavy-session task',
        text: nextHeavy.title + ' (' + (nextHeavy.estMinutes || 45) + ' min · ' + (nextHeavy.intensity || 'Heavy') + ')',
        href: nextHeavy.link
      });
    }
    return tips.slice(0, 3);
  }

  function renderProjectionSvg(curve) {
    const pts = Array.isArray(curve) && curve.length >= 2 ? curve : [
      { label: 'Start', overall: 6.5 },
      { label: 'Week 7', overall: 7.5 },
      { label: 'Week 14', overall: 8.0 }
    ];
    const W = 520, H = 138, padL = 36, padR = 20, padT = 18, padB = 28;
    const minB = 5.5, maxB = 9.0;
    const xOf = (i) => padL + (i * (W - padL - padR)) / Math.max(1, pts.length - 1);
    const yOf = (b) => padT + ((maxB - Math.max(minB, Math.min(maxB, Number(b || 6.5)))) / (maxB - minB)) * (H - padT - padB);
    const poly = pts.map((p, i) => xOf(i).toFixed(1) + ',' + yOf(p.overall).toFixed(1)).join(' ');
    const grid = [6.0, 7.0, 8.0, 9.0].map(b => {
      const y = yOf(b).toFixed(1);
      return '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="rgba(255,255,255,0.16)" stroke-dasharray="3 3"/>' +
        '<text x="4" y="' + (Number(y) + 4) + '" fill="rgba(255,255,255,0.75)" font-size="10">B' + b.toFixed(0) + '</text>';
    }).join('');
    const dots = pts.map((p, i) => {
      const x = xOf(i).toFixed(1), y = yOf(p.overall).toFixed(1);
      return '<circle cx="' + x + '" cy="' + y + '" r="4.5" fill="#d7ff64" stroke="#0c2419" stroke-width="1.5"/>' +
        '<text x="' + x + '" y="' + (Number(y) - 8) + '" text-anchor="middle" fill="#d7ff64" font-size="10" font-weight="700">' + Number(p.overall).toFixed(1) + '</text>' +
        '<text x="' + x + '" y="' + (H - 8) + '" text-anchor="middle" fill="rgba(255,255,255,0.85)" font-size="10">' + esc(p.label || ('W' + p.week)) + '</text>';
    }).join('');
    return '<svg class="pp-proj-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Projected IELTS Band Progression Timeline">' +
      grid +
      '<polyline fill="none" stroke="#d7ff64" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="' + poly + '"/>' +
      dots + '</svg>';
  }

  // HOLD A: an assignment counts as completed when any completion flag/status is set, even without a score.
  function isAssignmentCompleted(a) {
    if (!a) return false;
    const st = String(a.status || '').toLowerCase();
    return Boolean(a.done || a.completed || a.completedAt || a.submitted || a.submittedAt || st === 'completed' || st === 'done' || st === 'submitted');
  }

  function assignmentHref(a) {
    return String((a && (a.href || a.link || a.page || a.url)) || '');
  }

  // HOLD B: one shared General Training vs Academic track guard for every recommendation source
  // (pending assignments, tutor-plan tasks, smart suggestions and the catalogue fallback).
  // Academic-only on this site: the diagnostic, every Reading page (reading*.html, r-*.html),
  // Academic Writing Task 1 pages (writing-task1-*.html), the Academic Writing hub, mocks and Academic guides.
  // Shared by both tracks: Listening, Speaking (incl. Speaking Lab), Vocabulary, Writing Task 2, homework, mistakes, tips.
  function isGeneralTrack(track) {
    const t = String(track || '').toLowerCase();
    return t === 'gt' || t.indexOf('general') === 0;
  }

  function isTrackCompatible(itemOrUrl, track) {
    if (!isGeneralTrack(track)) return true;
    const raw = typeof itemOrUrl === 'string' ? itemOrUrl : assignmentHref(itemOrUrl);
    if (!raw) return true;
    // Absolute and relative links get the same page rules: an https:// pacetoielts.com
    // or external Academic URL must not bypass the GT filter. Official IELTS GT resources
    // (ielts.org general-training / sample-test-questions) still pass the rules below.
    const clean = raw.split('#')[0].split('?')[0].toLowerCase();
    const page = clean.replace(/\/+$/, '').split('/').pop() || '';
    if (!page) return true;
    if (/^(reading|r-)/.test(page)) return false;
    if (/^writing-task1/.test(page)) return false;
    if (['diagnostic.html', 'writing.html', 'writing-sampler.html', 'mocks.html', 'ielts-band-7-academic.html', 'free-ielts-academic-practice.html'].indexOf(page) !== -1) return false;
    if (clean.indexOf('-academic') !== -1 || /(^|\/)academic(-|\/|\.)/.test(clean)) return false;
    return true;
  }

  function renderTutorPlanBlock(plan, attempts, scores) {
    if (!plan || !Array.isArray(plan.weeks) || !plan.weeks.length) return '';
    const doneSet = buildCompletedKeys(attempts, scores);
    const planTrack = state.track === 'general' ? 'general' : (plan.track || 'academic');
    const visibleTasks = (w) => (w.tasks || []).filter(t => isTrackCompatible(t.link || t, planTrack));
    const visibleWeeks = plan.weeks.filter(w => visibleTasks(w).length);
    const allTasks = visibleWeeks.flatMap(w => visibleTasks(w));
    const doneCount = allTasks.filter(t => isTaskCompleted(t, doneSet)).length;
    const totalCount = allTasks.length;
    const pct = totalCount ? Math.round((100 * doneCount) / totalCount) : 0;

    const currentWeek = visibleWeeks.find(w => visibleTasks(w).some(t => !isTaskCompleted(t, doneSet))) || visibleWeeks[0] || plan.weeks[0];
    const suggestions = computeSmartSuggestions(plan, attempts, doneSet).filter(sg => isTrackCompatible(sg.href, planTrack));
    const lastPt = (plan.projectionCurve && plan.projectionCurve.length) ? plan.projectionCurve[plan.projectionCurve.length - 1] : null;

    return `
      <div class="pp-plan-wrap" id="tutor-14w-plan">
        <div class="pp-plan-head">
          <div>
            <span class="pp-badge">Tutor-Designed Intensive Plan · ${esc(plan.totalWeeks || plan.weeks.length)} Weeks</span>
            <h3 style="margin:6px 0 2px;font-size:1.12rem">${esc(plan.title || 'My 14-Week Intensive Plan & Progress Projection')}</h3>
            ${plan.targetGoal ? '<p style="margin:0;font-size:0.86rem;opacity:0.9">' + esc(plan.targetGoal) + '</p>' : ''}
          </div>
          <a class="pp-speaking-cta" href="speaking.html#speaking-lab">🎙️ Speaking Lab (72h review) →</a>
        </div>

        <div class="pp-progress-row">
          <div style="display:flex;justify-content:space-between;font-size:0.85rem;margin-bottom:4px">
            <strong>Live Plan Completion</strong>
            <span>${doneCount} / ${totalCount} heavy tasks (${pct}%)</span>
          </div>
          <div class="pp-progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="pp-progress-fill" style="width:${Math.max(pct, 3)}%"></div>
          </div>
        </div>

        <div class="pp-grid" style="margin-top:12px">
          <div class="pp-panel">
            <h4 style="margin:0 0 6px;font-size:0.95rem;color:#fff">Band Projection Timeline</h4>
            ${renderProjectionSvg(plan.projectionCurve)}
            <p class="small-note pp-projection-disclaimer" style="margin:6px 0 0;font-size:0.76rem;opacity:0.85">Estimate only: this projected band path is an illustrative study-pace estimate. It assumes steady weekly completion of the planned tasks and tutor-marked feedback. It is not an official IELTS score and does not guarantee a result.</p>
            ${lastPt ? '<p style="margin:6px 0 0;font-size:0.78rem;opacity:0.88">Week 14 Targets: Reading ' + lastPt.reading + ' · Listening ' + lastPt.listening + ' · Writing ' + lastPt.writing + ' · Speaking ' + lastPt.speaking + '</p>' : ''}
          </div>

          <div class="pp-panel">
            <h4 style="margin:0 0 6px;font-size:0.95rem;color:#fff">What to do next to boost your band</h4>
            <ul class="pp-list">
              ${suggestions.map(s => `
                <li>
                  <div>
                    <div style="font-size:0.75rem;color:var(--lime);font-weight:700">${esc(s.label)}</div>
                    <div style="font-size:0.84rem">${esc(s.text)}</div>
                  </div>
                  <a href="${esc(s.href)}" style="font-weight:700;white-space:nowrap">Start →</a>
                </li>
              `).join('')}
            </ul>
          </div>
        </div>

        <div class="pp-week-card">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:center">
            <div>
              <span style="font-size:0.76rem;color:var(--lime);font-weight:700">CURRENT HEAVY SESSION · WEEK ${currentWeek.week} (${esc(currentWeek.dateRange || '')})</span>
              <h4 style="margin:2px 0;font-size:1rem;color:#fff">${esc(currentWeek.phase || '')}</h4>
            </div>
            ${currentWeek.projectedBand ? '<span class="pp-badge">Target Overall: Band ' + currentWeek.projectedBand.overall + '</span>' : ''}
          </div>
          <p style="margin:4px 0 10px;font-size:0.85rem;opacity:0.9">${esc(currentWeek.focus || '')}</p>
          <div class="pp-task-list">
            ${visibleTasks(currentWeek).map(t => {
              const done = isTaskCompleted(t, doneSet);
              return `
                <a class="pp-task-row ${done ? 'is-done' : ''}" href="${esc(t.link)}">
                  <div>
                    <strong>${done ? '✓ ' : ''}${esc(t.title)}</strong>
                    <div style="font-size:0.76rem;opacity:0.8">${esc(t.skill)} · ~${t.estMinutes || 40} min · ${esc(t.intensity || 'Heavy')}</div>
                  </div>
                  <span style="font-weight:700;white-space:nowrap">${done ? 'Review →' : 'Launch →'}</span>
                </a>
              `;
            }).join('')}
          </div>
        </div>

        <details class="pp-accordion">
          <summary>View full ${visibleWeeks.length}-week timeline (${esc(plan.startDate || '')} → ${esc(plan.endDate || '')})</summary>
          <div class="pp-accordion-body">
            ${visibleWeeks.map(w => {
              const wTasks = visibleTasks(w);
              const wDone = wTasks.filter(t => isTaskCompleted(t, doneSet)).length;
              const wTot = wTasks.length;
              return `
                <div class="pp-mini-week">
                  <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px">
                    <strong>Week ${w.week}: ${esc(w.dateRange || '')} — ${esc(w.phase || '')}</strong>
                    <span style="font-size:0.78rem;color:var(--lime)">${wDone}/${wTot} done · Proj. Band ${w.projectedBand ? w.projectedBand.overall : '–'}</span>
                  </div>
                  <p style="margin:3px 0 6px;font-size:0.8rem;opacity:0.86">${esc(w.focus || '')}</p>
                  <ul class="pp-list">
                    ${wTasks.map(t => {
                      const done = isTaskCompleted(t, doneSet);
                      return `<li><span>${done ? '✓ ' : ''}${esc(t.title)} <em style="opacity:0.75">(${esc(t.skill)}, ${t.estMinutes || 40}m)</em></span><a href="${esc(t.link)}">${done ? 'Done' : 'Open →'}</a></li>`;
                    }).join('')}
                  </ul>
                </div>
              `;
            }).join('')}
          </div>
        </details>
      </div>
    `;
  }

  function renderPersonalPractice() {
    if (!personalMountEl) return;
    if (!activeUserProfile || !activeUserProfile.uid) {
      personalMountEl.hidden = true;
      personalMountEl.innerHTML = '';
      return;
    }

    const isGT = state.track === 'general';
    const rawName = String(activeUserProfile.name || '').trim();
    const firstName = rawName ? rawName.split(/\s+/)[0] : '';
    const greeting = firstName ? ('Welcome back, ' + firstName) : 'Welcome back';

    const visibleAsg = (studentData.assignments || []).filter(a => isTrackCompatible(a, state.track));
    const pendingAsg = visibleAsg.slice(0, 12);
    const statusOf = (a) => a.status || (isAssignmentCompleted(a) ? 'Submitted' : 'To do');
    const statusStyle = (st) => st === 'Marked' ? 'background:#1d6b3a;color:#fff' : (st === 'Submitted' ? 'background:#1f4f8f;color:#fff' : 'background:#f1c84b;color:#1b1b1b');
    const latestAtt = (studentData.attempts || [])[0] || null;
    const scoreKeys = Object.keys(studentData.scores || {});
    const latestScoreObj = !latestAtt && scoreKeys.length ? studentData.scores[scoreKeys[0]] : null;

  // History-aware daily pack: derived from the learner's real attempts, scores, assignments and tutor plan.
  // Excludes anything already covered (attempts/scores done, completed plan tasks, plan.excludedCovered).
  function skillOfText(t) {
    const s = String(t || '').toLowerCase();
    if (s.includes('read') || /(^|[^a-z])r-|reading-test/.test(s)) return 'reading';
    if (s.includes('listen') || /(^|[^a-z])l-|listening-test/.test(s)) return 'listening';
    if (s.includes('writ') || /(^|[^a-z])w[12]\b/.test(s)) return 'writing';
    if (s.includes('speak') || /(^|[^a-z])s[123]\b/.test(s)) return 'speaking';
    if (s.includes('vocab')) return 'vocabulary';
    return '';
  }

  function normKey(t) {
    return String(t || '').toLowerCase().replace(/\.html.*$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function buildCoveredSet(sd) {
    const covered = buildCompletedKeys(sd.attempts, sd.scores);
    for (const k of Object.keys(sd.scores || {})) {
      const sc = sd.scores[k] || {};
      if (sc.title) covered.add(String(sc.title).toLowerCase());
    }
    // Completed assignments (even scoreless) are covered work.
    for (const a of (sd.assignments || [])) {
      if (!isAssignmentCompleted(a)) continue;
      for (const f of [assignmentHref(a), a.title, a.id, a.sectionKey]) {
        if (!f) continue;
        covered.add(String(f).toLowerCase());
        covered.add(normKey(f));
        const base = String(f).toLowerCase().split('#')[0].replace(/\.html$/, '');
        if (base) { covered.add(base); covered.add(normKey(base)); }
      }
    }
    const plan = sd.tutorPlan;
    if (plan && Array.isArray(plan.excludedCovered)) {
      for (const x of plan.excludedCovered) {
        if (!x) continue;
        if (typeof x === 'string') { covered.add(x.toLowerCase()); covered.add(normKey(x)); }
        else if (typeof x === 'object') {
          for (const f of ['sectionKey', 'link', 'title', 'id']) if (x[f]) { covered.add(String(x[f]).toLowerCase()); covered.add(normKey(x[f])); }
        }
      }
    }
    return covered;
  }

  function isCoveredItem(item, covered, doneSet) {
    if (item.task && isTaskCompleted(item.task, doneSet)) return true;
    const cands = [item.href, item.title, item.sectionKey, item.task && item.task.sectionKey, item.task && item.task.title]
      .filter(Boolean).map(x => String(x).toLowerCase());
    for (const c of cands) {
      if (covered.has(c) || covered.has(normKey(c))) return true;
      const base = c.replace(/\.html.*$/, '');
      if (base && base !== c && (covered.has(base) || covered.has(normKey(base)))) return true;
    }
    // Match by page slug appearing inside a recorded section name, e.g. "listening-test-1"
    const slug = normKey(String(item.href || '').replace(/\.html.*$/, ''));
    if (slug && slug.length > 5) {
      for (const c of covered) if (normKey(c).includes(slug)) return true;
    }
    return false;
  }

  function computeHistoryAwarePack(sd, isGT) {
    const attempts = sd.attempts || [];
    const scores = sd.scores || {};
    const plan = sd.tutorPlan;
    const doneSet = buildCompletedKeys(attempts, scores);
    const covered = buildCoveredSet(sd);

    // Per-skill evidence from real history
    const stats = {};
    const note = (skill, pct) => {
      if (!skill) return;
      stats[skill] = stats[skill] || { n: 0, sum: 0 };
      stats[skill].n += 1;
      if (typeof pct === 'number' && !Number.isNaN(pct)) stats[skill].sum += pct;
    };
    for (const a of attempts) note(skillOfText(a.section), Number(a.pct));
    for (const k of Object.keys(scores)) {
      const sc = scores[k] || {};
      const pct = sc.total ? Math.round(100 * Number(sc.score || 0) / Number(sc.total)) : null;
      note(skillOfText(k + ' ' + (sc.title || '')), pct);
    }
    const skillRank = (skill) => {
      const st = stats[skill];
      if (!st || !st.n) return 0;            // untouched skill: highest priority
      return 1 + (st.sum / st.n) / 100;      // practised: weaker average first
    };
    const skillNote = (skill) => {
      const st = stats[skill];
      if (!st || !st.n) return 'not practised yet in your recorded history';
      return 'your recorded average ' + Math.round(st.sum / st.n) + '% across ' + st.n + ' item' + (st.n === 1 ? '' : 's');
    };

    const pool = [];
    // 1. Pending tutor assignments first
    for (const a of (sd.assignments || [])) {
      if (isAssignmentCompleted(a)) continue;
      pool.push({ title: a.title, href: assignmentHref(a), skill: skillOfText(a.kind + ' ' + a.title + ' ' + a.href), why: 'Assigned by Mr Hisham' + (a.due ? ' · due ' + formatShortDate(a.due) : ''), source: 0 });
    }
    // 2. Next incomplete tutor-plan tasks (plan already excludes covered work)
    if (plan && Array.isArray(plan.weeks)) {
      for (const t of plan.weeks.flatMap(w => w.tasks || [])) {
        pool.push({ title: t.title, href: t.link, skill: skillOfText(t.skill) || skillOfText(t.link), why: 'From your tutor plan · ' + (t.estMinutes || 40) + ' min', source: 1, task: t, sectionKey: t.sectionKey });
      }
    }
    // 3. Catalogue fallback (original site pages / official GT samples)
    const catalogue = isGT ? [
      { title: 'Listening Precision Drill', href: 'listening.html', skill: 'listening', why: 'Same format in GT & Academic · distractors & spelling' },
      { title: 'Speaking Part 3 Reasoning', href: 'speaking.html', skill: 'speaking', why: 'Same format in GT & Academic · extended answers' },
      { title: 'Speaking Lab: record & get 72h feedback', href: 'speaking.html#speaking-lab', skill: 'speaking', why: 'Record a timed answer for tutor lab feedback' },
      { title: 'Official GT Reading Samples ↗', href: D.meta.officialLinks.testFormat, skill: 'reading', why: 'Everyday & workplace texts on IELTS.org', ext: true },
      { title: 'Official GT Writing Letters ↗', href: D.meta.officialLinks.generalTraining, skill: 'writing', why: 'Formal, semi-formal & informal letters', ext: true },
      { title: 'Vocabulary Builder', href: 'vocabulary.html', skill: 'vocabulary', why: 'Topic vocabulary for all four skills' }
    ] : [
      { title: 'Academic Reading Test 4 (40 questions)', href: 'reading-test-4.html', skill: 'reading', why: 'Full timed Academic Reading paper' },
      { title: 'Academic Reading Test 5 (40 questions)', href: 'reading-test-5.html', skill: 'reading', why: 'Full timed Academic Reading paper' },
      { title: 'Academic Reading: TFNG, Headings & Matching', href: 'reading.html', skill: 'reading', why: 'Evidence checks under passage pacing' },
      { title: 'Listening Test 4 (40 questions)', href: 'listening-test-4.html', skill: 'listening', why: 'Full four-part Listening paper' },
      { title: 'Listening Test 2 (40 questions)', href: 'listening-test-2.html', skill: 'listening', why: 'Full four-part Listening paper' },
      { title: 'Listening Test 3 (40 questions)', href: 'listening-test-3.html', skill: 'listening', why: 'Full four-part Listening paper' },
      { title: 'Listening Distractor Traps', href: 'listening-distractors.html', skill: 'listening', why: 'Spot corrections and distractors' },
      { title: 'Writing Task 2: Argument & Structure', href: 'writing-task2-structure.html', skill: 'writing', why: 'Claim → Reason → Concrete Example paragraphs' },
      { title: 'Writing Task 1: Data & Process', href: 'writing-task1-data.html', skill: 'writing', why: 'Overview sentence and key comparisons' },
      { title: 'Speaking Part 3 Extended Reasoning', href: 'speaking.html', skill: 'speaking', why: 'Structured opinion, nuance & comparison' },
      { title: 'Speaking Lab: record & get 72h feedback', href: 'speaking.html#speaking-lab', skill: 'speaking', why: 'Record a timed answer for tutor lab feedback' },
      { title: 'Vocabulary Builder', href: 'vocabulary.html', skill: 'vocabulary', why: 'Academic topic vocabulary' }
    ];
    for (const c of catalogue) pool.push({ ...c, source: 2 });

    const seen = new Set();
    const filtered = pool.filter(it => {
      if (!it.href) return false;
      if (!isTrackCompatible(it, isGT ? 'general' : 'academic')) return false;
      if (isCoveredItem(it, covered, doneSet)) return false;
      const key = normKey(it.href) + '|' + normKey(it.title);
      const hrefKey = String(it.href).toLowerCase();
      if (seen.has(hrefKey) || seen.has(key)) return false;
      seen.add(hrefKey); seen.add(key);
      return true;
    });

    filtered.sort((a, b) => (a.source - b.source) || (skillRank(a.skill) - skillRank(b.skill)));

    // Prefer skill variety: one per skill first, then fill
    const picked = [], usedSkills = new Set();
    for (const it of filtered) {
      if (picked.length >= 4) break;
      if (it.skill && usedSkills.has(it.skill)) continue;
      picked.push(it); if (it.skill) usedSkills.add(it.skill);
    }
    for (const it of filtered) {
      if (picked.length >= 4) break;
      if (!picked.includes(it)) picked.push(it);
    }
    return picked.map((it, i) => ({
      title: (i + 1) + '. ' + it.title,
      sub: it.why + (it.skill ? ' · ' + cap(it.skill) + ': ' + skillNote(it.skill) : ''),
      href: it.href,
      ext: !!it.ext
    }));
  }

    const packItems = computeHistoryAwarePack(studentData, isGT);
    const loadError = !!studentData.error;
    const historyEmpty = !loadError && (studentData.attempts || []).length === 0 && Object.keys(studentData.scores || {}).length === 0
      && !(studentData.assignments || []).some(isAssignmentCompleted);

    personalMountEl.hidden = false;
    personalMountEl.innerHTML = `
      <section class="personal-practice-card" id="personal-practice-section" aria-label="My Personal Practice">
        <div class="pp-top">
          <div>
            <span class="pp-badge">My Personal Practice · ${isGT ? 'General Training' : 'Academic IELTS'}</span>
            <h2 style="margin:6px 0 2px">${esc(greeting)}</h2>
            <p style="margin:0;font-size:0.9rem;opacity:0.9">Your signed-in practice hub — assigned tasks, recent scores, and today’s recommended session.</p>
          </div>
          <a class="pill-btn" href="dashboard.html" style="color:var(--ink)">Full progress tracker →</a>
        </div>

        <div class="pp-grid">
          <div class="pp-panel">
            <h3 style="margin:0;font-size:1rem">Assigned Exams &amp; Practice</h3>
            ${pendingAsg.length > 0
              ? '<ul class="pp-list pp-assigned-list">' + pendingAsg.map(a => {
                  const st = statusOf(a);
                  const dateTxt = a.due ? 'Due ' + formatShortDate(a.due) : (a.createdAt ? 'Assigned ' + formatShortDate(a.createdAt) : '');
                  const speaking = a.kind === 'speaking';
                  const href = speaking ? 'speaking.html' + (a.id ? '?assignment=' + encodeURIComponent(a.id) : '') + '#speaking-lab' : a.href;
                  return `
                  <li class="pp-assigned-item" data-status="${esc(st)}">
                    <div>
                      <strong>${esc(a.title)}</strong>
                      <div style="font-size:0.78rem;opacity:0.85">${esc(dateTxt)}${dateTxt ? ' · ' : ''}<span class="pp-status-badge" style="display:inline-block;padding:1px 8px;border-radius:999px;font-weight:700;${statusStyle(st)}">${esc(st)}</span></div>
                      ${speaking ? '<div style="font-size:0.76rem;opacity:0.8">Prompt → record → listen back → submit → receive your feedback</div>' : ''}
                    </div>
                    <a href="${esc(href)}" style="font-weight:700">${st === 'To do' || String(st).startsWith('In progress') ? 'Open →' : 'Review →'}</a>
                  </li>
                `; }).join('') + '</ul>'
              : '<p style="margin:8px 0 0;font-size:0.88rem;opacity:0.9">Check <a href="homework.html">My Homework</a> or <a href="lessons.html">Tutor Lessons</a> for any new assignments from Mr Hisham.</p>'}
          </div>

          <div class="pp-panel">
            <h3 style="margin:0;font-size:1rem">Recent Score &amp; Momentum</h3>
            ${latestAtt
              ? `<p style="margin:8px 0 0;font-size:0.92rem">Latest checked practice: <strong>${esc(latestAtt.section)} — ${latestAtt.score}/${latestAtt.max} (${latestAtt.pct}%)</strong>${latestAtt.date ? ' on ' + esc(formatShortDate(latestAtt.date)) : ''}.</p>
                 <p style="margin:6px 0 0;font-size:0.84rem;opacity:0.88">Keep your momentum going with today’s focused 4-step session below.</p>`
              : (latestScoreObj
                ? `<p style="margin:8px 0 0;font-size:0.92rem">Latest saved score: <strong>${esc(latestScoreObj.title || scoreKeys[0])} — ${latestScoreObj.score}/${latestScoreObj.total}</strong>.</p>`
                : (loadError
                  ? '<p class="pp-load-error" role="alert" style="margin:8px 0 0;font-size:0.88rem">We couldn’t load your saved scores right now, so your history is not shown. Please refresh in a moment — this does <strong>not</strong> mean you have no practice yet.</p>'
                  : (!studentData.loaded
                    ? '<p style="margin:8px 0 0;font-size:0.88rem;opacity:0.9">Loading your saved practice history…</p>'
                    : '<p style="margin:8px 0 0;font-size:0.88rem;opacity:0.9">No checked scores synced yet — complete a timed section or open <a href="dashboard.html">My progress</a> to view your full history.</p>')))}
          </div>
        </div>

        ${renderTutorPlanBlock(studentData.tutorPlan, studentData.attempts, studentData.scores)}

        <h3 style="margin:16px 0 0;font-size:0.98rem">Today’s Tutor-Recommended Practice</h3>
        <p class="small-note pp-pack-basis" style="margin:2px 0 0">${loadError
          ? 'Some of your history could not be loaded, so these suggestions may not reflect everything you have done. Refresh to update.'
          : (historyEmpty ? 'Based on your tutor plan and assignments — no completed practice recorded yet.' : 'Chosen from your recorded attempts, scores, assignments and tutor plan — items you already covered are skipped.')}</p>
        <div class="pp-pack">
          ${packItems.length ? packItems.map(it => `
            <a class="pp-step-link" href="${esc(it.href)}" ${it.ext ? 'target="_blank" rel="noopener"' : ''}>
              <strong>${esc(it.title)}</strong>
              <span>${esc(it.sub)}</span>
            </a>
          `).join('') : '<p class="small-note">You have completed every suggested item — ask Mr Hisham for your next set.</p>'}
        </div>
        <p class="pp-tip"><strong>Study tip:</strong> Do each section in one sitting, and check your answers once at the end.</p>
      </section>
    `;
  }

  function loadPersonalPracticeData(profile) {
    if (!profile || !profile.uid) {
      studentData = { loaded: false, assignments: [], attempts: [], scores: {}, mistakes: [], tutorPlan: null };
      renderPersonalPractice();
      return;
    }
    const targetUid = profile.uid;
    renderPersonalPractice();
    if (typeof window.PTI_LOAD_STUDENT_PRACTICE === 'function') {
      window.PTI_LOAD_STUDENT_PRACTICE(profile).then((res) => {
        if (!activeUserProfile || activeUserProfile.uid !== targetUid) return;
        studentData = { loaded: true, error: false, errorMessage: '', ...(res || { assignments: [], attempts: [], scores: {}, mistakes: [], tutorPlan: null }) };
        renderPersonalPractice();
      }).catch(() => {
        if (!activeUserProfile || activeUserProfile.uid !== targetUid) return;
        studentData = { loaded: true, error: true, errorMessage: 'Could not load your practice data right now.', assignments: [], attempts: [], scores: {}, mistakes: [], tutorPlan: null };
        renderPersonalPractice();
      });
    }
  }

  function storageNoticeText() {
    const uid = E.getActiveUser();
    return uid
      ? 'Signed in · Progress is isolated to your account and saved on this device only.'
      : 'Guest mode · Saved on this device only.';
  }

  // Initialise active user from auth.js if already resolved
  const initialUid = (window.IYP_USER && window.IYP_USER.uid) ? window.IYP_USER.uid : null;
  let state = E.setActiveUser(initialUid);
  let persIndex = 0;
  let exerciseSolved = false;
  let selectedRoadmapId = 'discover';
  let activeAudio = null;

  // Interactive Explainer Player state (P02)
  let expSceneIdx = 0;
  let expPlaying = false;
  let expSpeed = 1;
  let expCaptions = true;
  let expTranscript = false;
  let expProgress = 0;
  let expTimer = null;
  let expCpResult = {};

  function stopMedia() {
    if (expTimer) { clearInterval(expTimer); expTimer = null; expPlaying = false; }
    if (activeAudio) {
      try { activeAudio.pause(); activeAudio.currentTime = 0; } catch (_) {}
      activeAudio = null;
    }
    if (window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  function switchAccount(userOrNull) {
    stopMedia();
    const nextUid = (userOrNull && userOrNull.uid) ? String(userOrNull.uid) : null;
    const prevUid = E.getActiveUser();
    activeUserProfile = nextUid ? { uid: nextUid, name: userOrNull.name || '', email: userOrNull.email || '' } : null;

    if (nextUid !== prevUid) {
      state = E.setActiveUser(nextUid);
      // Reset ALL transient UI & Coach state so zero data leaks between accounts or after sign-out
      persIndex = 0;
      exerciseSolved = false;
      selectedRoadmapId = 'discover';
      expSceneIdx = 0;
      expCpResult = {};
      clearCoachState();
      gradedReviewOpenSkill = null;
      gradedReviewResult = null;
      studentData = { loaded: false, assignments: [], attempts: [], scores: {}, mistakes: [], tutorPlan: null, error: false };
    }

    if (activeUserProfile) {
      loadPersonalPracticeData(activeUserProfile);
    } else {
      renderPersonalPractice();
    }
    render(false);
  }

  // Wire cleanly to auth.js without touching auth.js
  document.addEventListener('iyp-auth', (ev) => {
    const detail = ev && ev.detail;
    switchAccount(detail && detail.uid ? detail : null);
  });

  function renderStepDots() {
    const isStep = state.step > 0 && state.step <= 8;
    controlsEl.hidden = state.step === 0;
    if (state.step === 9) {
      stepLabelEl.textContent = 'My Dashboard & Roadmap';
      stepDotsEl.innerHTML = '';
      return;
    }
    stepLabelEl.textContent = 'My journey · Step ' + state.step + ' of 8 · ' + (STEP_NAMES[state.step] || '');
    if (!isStep) { stepDotsEl.innerHTML = ''; return; }
    let dots = '';
    for (let i = 1; i <= 8; i++) {
      const cls = i < state.step ? 'done' : (i === state.step ? 'active' : '');
      dots += '<span class="step-dot ' + cls + '" aria-hidden="true"></span>';
    }
    stepDotsEl.innerHTML = dots;
  }

  function launchConfetti() {
    if (!confettiEl) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    confettiEl.innerHTML = '';
    const colors = ['#51438c', '#dded8a', '#ffb386', '#c4e9d7', '#ded9fa', '#fc805a'];
    for (let i = 0; i < 42; i++) {
      const piece = document.createElement('span');
      piece.className = 'confetti-piece';
      piece.style.left = (Math.random() * 98) + '%';
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = (Math.random() * 0.65) + 's';
      piece.style.animationDuration = (1.8 + Math.random() * 1.2) + 's';
      confettiEl.appendChild(piece);
    }
    setTimeout(() => { if (confettiEl) confettiEl.innerHTML = ''; }, 3400);
  }

  // =========================================================================
  // RENDERERS (P01 – P13)
  // =========================================================================

  function renderHero() {
    const saved = E.hasProgress(state);
    return `
      <section class="hero-card" aria-label="Welcome to Pace to IELTS guided start">
        <div class="hero-art">
          <svg viewBox="0 0 800 440" role="img" aria-label="Animated stairs leading to an achievement flag with clouds and a paper plane">
            <rect width="800" height="440" fill="#ded9fa"/>
            <circle cx="536" cy="162" r="122" fill="#fff4ce"/>
            <defs>
              <g id="hero-cloud" fill="#ffffff"><circle r="21"/><circle cx="30" cy="-12" r="32"/><circle cx="65" r="21"/><rect width="65" height="21"/></g>
              <path id="hero-spark" d="M0 -20 L5 -5 20 0 5 5 0 20 -5 5 -20 0 -5 -5Z" fill="#ffffff"/>
              <g id="hero-step"><path fill="#7564bd" d="M0 0L154 64V450H0Z"/><path fill="#51438c" d="M154 64L309 0V450H154Z"/><path d="M0 0L155 -64 309 0 154 64Z"/></g>
            </defs>
            <g class="cloud"><use href="#hero-cloud" x="132" y="210"/><use href="#hero-cloud" x="675" y="122"/></g>
            <use href="#hero-step" x="40" y="376" fill="#9990d7"/>
            <use href="#hero-step" x="125" y="330" fill="#aaa2e5"/>
            <use href="#hero-step" x="210" y="284" fill="#bbb2f1"/>
            <use href="#hero-step" x="295" y="238" fill="#c8bef6"/>
            <use href="#hero-step" x="380" y="192" fill="#eee9ff"/>
            <use href="#hero-step" x="465" y="146" fill="#dded8a"/>
            <path d="M616 143V34" stroke="#222129" stroke-width="5" stroke-linecap="round"/>
            <circle cx="616" cy="34" r="6" fill="#222129"/>
            <path d="M619 39L696 57 619 84Z" fill="#fc805a"/>
            <g class="spark"><use href="#hero-spark" x="94" y="72"/><use href="#hero-spark" x="364" y="92"/><use href="#hero-spark" x="728" y="195"/></g>
            <g class="plane">
              <path d="M80 212 Q178 280 245 184" stroke="#51438c" stroke-width="3" stroke-dasharray="7 9" fill="none"/>
              <path fill="#51438c" d="M180 154L381 86 223 200 221 168Z"/>
              <path fill="#ffffff" d="M180 154L381 86 223 168Z"/>
              <path fill="#8674ca" d="M223 200L381 86 267 172Z"/>
              <path fill="#ffffff" d="M244 167L381 86 320 208Z"/>
            </g>
          </svg>
        </div>

        <div class="hero-copy">
          <span class="eyebrow">FREE GUIDED START</span>
          <h1 tabindex="-1">Your first step<br><em>towards IELTS.</em></h1>
          <p class="lead">Meet the exam, choose your Academic or General Training track, try your first guided question with instant trap-spotting hints, and unlock a personal study roadmap.</p>

          <div class="btn-row">
            <button type="button" class="btn-primary" data-act="start">Start my journey →</button>
            ${state.track === 'general'
              ? '<a class="btn-secondary" href="' + D.meta.officialLinks.testFormat + '" target="_blank" rel="noopener">Official GT Samples ↗</a>'
              : '<a class="btn-secondary" href="diagnostic.html">Take the free diagnostic</a>'}
          </div>

          <div class="btn-row" style="margin-top:10px">
            ${saved ? '<button type="button" class="btn-secondary" data-act="dashboard">Continue my journey</button>' : ''}
            ${state.track === 'general'
              ? '<a class="btn-ghost" href="listening.html">Practise Listening &amp; Speaking →</a>'
              : '<a class="btn-ghost" href="reading.html">Explore practice tests →</a>'}
          </div>

          <div class="hero-trust">
            <span>✓ No account needed</span>
            <span>✓ Go at your own pace</span>
            <span>✓ Saved on this device only</span>
          </div>
        </div>
      </section>
    `;
  }

  function renderExplainerInner() {
    const scenes = D.discover.explainerScenes;
    const sc = scenes[expSceneIdx] || scenes[0];
    const cp = sc.checkpoint;
    const cpRes = expCpResult[sc.id];

    return `
      <div class="explainer-top">
        <span class="explainer-tag">Interactive Explainer · Scene ${expSceneIdx + 1} of ${scenes.length}</span>
        <span style="font-size:0.82rem;opacity:0.85">Speed: ${expSpeed}x · Ready for video</span>
      </div>
      <div class="explainer-stage">
        <h3>${esc(sc.title)}</h3>
        ${expCaptions ? '<div class="explainer-caption">' + esc(sc.caption) + '</div>' : '<div style="font-size:0.85rem;opacity:0.75">(Captions hidden — toggle CC below to show)</div>'}
        ${cp ? `
          <div class="exp-checkpoint">
            <p>${esc(cp.question)}</p>
            <div class="exp-cp-opts">
              ${cp.options.map((opt, idx) => `
                <button type="button" class="exp-btn ${cpRes && cpRes.chosen === idx ? 'active' : ''}" data-act="exp-cp" data-scene="${sc.id}" data-idx="${idx}">${esc(opt)}</button>
              `).join('')}
            </div>
            ${cpRes ? '<div class="exp-cp-fb">' + esc(cpRes.ok ? cp.feedbackRight : cp.feedbackWrong) + '</div>' : ''}
          </div>
        ` : ''}
      </div>
      <div class="explainer-controls">
        <button type="button" class="exp-btn ${expPlaying ? 'active' : ''}" data-act="exp-toggle">${expPlaying ? '⏸ Pause' : '▶ Play'}</button>
        <button type="button" class="exp-btn" data-act="exp-replay">↺ Replay</button>
        <input type="range" class="exp-scrubber" id="exp-scrub" min="0" max="${scenes.length - 1}" step="1" value="${expSceneIdx}" aria-label="Explainer scene scrubber">
        <button type="button" class="exp-btn" data-act="exp-next">Next scene →</button>
        <button type="button" class="exp-btn ${expCaptions ? 'active' : ''}" data-act="exp-captions">CC</button>
        <button type="button" class="exp-btn ${expTranscript ? 'active' : ''}" data-act="exp-transcript">Transcript</button>
        ${[0.75, 1, 1.25, 1.5].map(sp => `
          <button type="button" class="exp-btn ${expSpeed === sp ? 'active' : ''}" data-act="exp-speed" data-sp="${sp}">${sp}x</button>
        `).join('')}
      </div>
      ${expTranscript ? '<div class="exp-transcript"><strong>Transcript:</strong> ' + esc(sc.transcript) + '</div>' : ''}
    `;
  }

  function renderStep1Discover() {
    return `
      <section class="surface-card">
        <span class="eyebrow">Step 1 · Discover IELTS</span>
        <h1 tabindex="-1">What is IELTS, in plain English?</h1>
        <p class="lead"><strong>${esc(D.discover.fullName)}</strong> — ${esc(D.discover.owners)} ${esc(D.discover.acceptance)}</p>

        <div class="explainer-box" id="explainer-box">
          ${renderExplainerInner()}
        </div>

        <h2 style="margin-top:22px">The 0–9 IELTS Band Scale</h2>
        <p class="small-note" style="margin-top:0">There is no pass or fail. Each skill is graded in whole or half bands (e.g. 6.5, 7.0); Band 0 means the test was not attempted.</p>
        <div class="band-strip">
          ${D.discover.bandScale.map(b => `
            <div class="band-pill"><strong>${esc(b.band)}</strong><span>${esc(b.label)}</span><small>${esc(b.desc)}</small></div>
          `).join('')}
        </div>

        <h2 style="margin-top:22px">Four real-world skills</h2>
        <div class="grid-2" style="margin-top:10px">
          ${D.skills.map(sk => `
            <details class="exam-card ${sk.color}">
              <summary>
                <span style="display:inline-flex;align-items:center;gap:10px">${iconSvg(sk.id)} ${esc(sk.name)}</span>
                <span class="exam-meta">${esc(sk.timing)}</span>
              </summary>
              <div class="exam-body">
                <p><strong>Format:</strong> ${esc(sk.structure)}</p>
                <p><strong>Key tip:</strong> ${esc(sk.strategy)}</p>
              </div>
            </details>
          `).join('')}
        </div>

        <div class="btn-row">
          <button type="button" class="btn-primary" data-act="next">Choose my IELTS track →</button>
          <a class="btn-ghost" href="${D.meta.officialLinks.scoring}" target="_blank" rel="noopener">Official IELTS scoring ↗</a>
        </div>
      </section>
    `;
  }

  function renderStep2Selector() {
    const chosen = D.examReasons.find(r => r.id === state.examReasonId) || null;
    const isAcademic = !chosen || chosen.track === 'academic';

    return `
      <section class="surface-card">
        <span class="eyebrow">Step 2 · Examination Selector</span>
        <h1 tabindex="-1">Why are you taking IELTS?</h1>
        <p class="lead">Select your main goal below. We will recommend either <strong>IELTS Academic</strong> or <strong>IELTS General Training</strong> and tailor your roadmap accordingly.</p>

        <div class="choice-list two-col">
          ${D.examReasons.map(r => `
            <button type="button" class="choice-card ${state.examReasonId === r.id ? 'selected' : ''}" data-act="reason" data-id="${r.id}">
              <strong>${esc(r.label)}</strong>
              <span>${esc(r.sub)}</span>
            </button>
          `).join('')}
        </div>

        ${chosen ? `
          <div class="callout-box ${isAcademic ? 'success' : ''}">
            <strong>Recommended track: ${isAcademic ? 'IELTS Academic' : 'IELTS General Training'}</strong>
            <p style="margin:6px 0 0">${esc(chosen.summary)}</p>
            ${!isAcademic
              ? '<p class="small-note"><strong>How Pace to IELTS supports General Training:</strong> Listening and Speaking are identical in both versions, so you can practise them freely here. For General Training Reading and Task 1 letters, your roadmap will link you directly to official IELTS General Training resources instead of Academic-only tests. <a href="' + D.meta.officialLinks.generalTraining + '" target="_blank" rel="noopener">Official GT guide ↗</a></p>'
              : '<p class="small-note">Great match — Pace to IELTS provides original IELTS Academic tests, diagnostics, and guided drills.</p>'}
          </div>
        ` : ''}

        <div class="callout-box warn">
          <strong>Important UKVI &amp; official verification note</strong>
          <p style="margin:6px 0 0;font-size:0.9rem">If you are applying for certain UK visa routes, you may specifically need <strong>IELTS for UKVI</strong> (a Secure English Language Test taken at an approved centre). Always verify the exact test type and minimum band scores directly with your university, employer, or visa authority. <a href="${D.meta.officialLinks.ukvi}" target="_blank" rel="noopener">Official UKVI guidance ↗</a></p>
        </div>

        <div class="btn-row">
          <button type="button" class="btn-primary" data-act="next">${chosen ? 'Continue with ' + (isAcademic ? 'Academic' : 'General Training') + ' →' : 'Continue (IELTS Academic) →'}</button>
        </div>
      </section>
    `;
  }

  function renderStep3Understand() {
    const isGT = state.track === 'general';
    return `
      <section class="surface-card">
        <span class="eyebrow">Step 3 · Understand the Exam · ${isGT ? 'General Training Track' : 'Academic Track'}</span>
        <h1 tabindex="-1">Inside the 4 IELTS sections</h1>
        <p class="lead">Open any skill card to inspect official timings, question types, assessment criteria, common traps, and a worked strategy.</p>

        <div class="grid-2" style="margin-top:14px">
          ${D.skills.map((sk, idx) => `
            <details class="exam-card ${sk.color}" ${idx === 1 ? 'open' : ''}>
              <summary>
                <span style="display:inline-flex;align-items:center;gap:10px">${iconSvg(sk.id)} ${esc(sk.name)}</span>
                <span class="exam-meta">${esc(sk.timing)}</span>
              </summary>
              <div class="exam-body">
                <p><strong>Timing:</strong> ${esc(sk.timingDetail)}</p>
                <p><strong>Structure:</strong> ${esc(sk.structure)}</p>
                <div><strong>Common question types:</strong><ul>${sk.questionTypes.map(q => '<li>' + esc(q) + '</li>').join('')}</ul></div>
                <p><strong>How it is assessed:</strong> ${esc(sk.criteria)}</p>
                <p><strong>Classic challenge:</strong> ${esc(sk.challenge)}</p>
                <p><strong>Mini example:</strong> ${esc(sk.sampleQ)}</p>
                <p><strong>Winning strategy:</strong> ${esc(sk.strategy)}</p>
              </div>
            </details>
          `).join('')}
        </div>

        <div class="btn-row">
          <button type="button" class="btn-primary" data-act="next">Personalise my study plan →</button>
          <button type="button" class="btn-ghost" data-act="skip-personalize">Skip personalisation</button>
        </div>
      </section>
    `;
  }

  function renderStep4Personalize() {
    const qs = D.personalizationQuestions;
    const q = qs[persIndex] || qs[0];
    const currentVal = state.personalization[q.key];

    let bodyHtml = '';
    if (q.type === 'choice') {
      bodyHtml = `
        <div class="choice-list two-col">
          ${q.options.map(opt => `
            <button type="button" class="choice-card ${String(currentVal) === String(opt.value) ? 'selected' : ''}" data-act="pers-pick" data-key="${q.key}" data-val="${esc(opt.value)}">
              <strong>${esc(opt.label)}</strong>
              <span>${esc(opt.note)}</span>
            </button>
          `).join('')}
        </div>
      `;
    } else if (q.type === 'date-or-choice') {
      bodyHtml = `
        <div class="choice-list two-col">
          ${q.presets.map(pr => `
            <button type="button" class="choice-card ${state.personalization.examPreset === pr.value ? 'selected' : ''}" data-act="pers-date-preset" data-val="${pr.value}">
              <strong>${esc(pr.label)}</strong>
              <span>${pr.days ? 'Sets a ' + pr.days + '-day countdown target' : 'Keep your schedule flexible'}</span>
            </button>
          `).join('')}
        </div>
        <div style="margin-top:12px">
          <label for="pers-exact-date" style="font-size:0.86rem;font-weight:700;display:block;margin-bottom:5px">Or pick your exact exam date (optional):</label>
          <input id="pers-exact-date" type="date" value="${esc(state.personalization.examDate || '')}" style="padding:9px 12px;border:1.5px solid var(--border);border-radius:10px;font:inherit">
        </div>
      `;
    }

    return `
      <section class="surface-card">
        <span class="eyebrow">Step 4 · Personalise · Question ${persIndex + 1} of ${qs.length}</span>
        <h1 tabindex="-1">${esc(q.title)}</h1>
        <p class="lead">${esc(q.sub)}</p>
        ${bodyHtml}
        <div class="btn-row">
          ${persIndex > 0 ? '<button type="button" class="btn-secondary" data-act="pers-prev">← Previous</button>' : ''}
          <button type="button" class="btn-primary" data-act="pers-next">${persIndex < qs.length - 1 ? 'Next question →' : 'Save & choose my first skill →'}</button>
          <button type="button" class="btn-ghost" data-act="skip-personalize">Skip for now</button>
        </div>
      </section>
    `;
  }

  function renderStep5ChooseSkill() {
    const rec = (state.personalization && state.personalization.hardestSkill) || 'reading';
    const isGT = state.track === 'general';
    return `
      <section class="surface-card">
        <span class="eyebrow">Step 5 · Choose Your First Skill · ${isGT ? 'General Training' : 'Academic'}</span>
        <h1 tabindex="-1">What feels hardest right now?</h1>
        <p class="lead">Pick one skill to try a 2-minute guided warm-up with a worked example and instant hint feedback. You can try all four anytime.</p>

        <div class="grid-2" style="margin-top:14px">
          ${D.skills.map(sk => {
            const isRec = sk.id === rec;
            const done = state.skills[sk.id] && state.skills[sk.id].solved;
            return `
              <button type="button" class="skill-tile ${sk.color} ${isRec ? 'recommended' : ''}" data-act="pick-skill" data-skill="${sk.id}">
                <div style="display:flex;align-items:center;justify-content:space-between;width:100%">
                  ${iconSvg(sk.id)}
                  ${done ? '<span class="skill-badge">✓ Warm-up done</span>' : (isRec ? '<span class="skill-badge">Recommended for you</span>' : '')}
                </div>
                <strong style="font-size:1.15rem">${esc(sk.name)}</strong>
                <span style="font-size:0.9rem;color:var(--ink)">“${esc(sk.challengeLabel)}”</span>
                <span style="font-size:0.8rem;color:var(--purple-deep);font-weight:700">${esc(sk.timing)} · Start warm-up →</span>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  function renderStep6Coach() {
    const ex = D.exercises[state.selectedSkill] || D.exercises.reading;
    return `
      <section class="surface-card">
        <span class="eyebrow">Step 6 · ${esc(ex.skillName)} Coach · ${esc(ex.badge)}</span>
        <h1 tabindex="-1">${esc(ex.coachTitle)}</h1>
        <p class="lead">${esc(ex.coachWhy)}</p>

        <div class="callout-box">
          <div style="font-size:0.78rem;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:var(--purple);margin-bottom:6px">Worked Example</div>
          <p style="margin:0 0 8px;font-size:1.05rem;font-weight:700">${esc(ex.workedPassage)}</p>
          <p style="margin:0 0 8px"><strong>${esc(ex.workedQuestion)}</strong> <span style="background:var(--lime);padding:2px 8px;border-radius:999px;font-weight:800">${esc(ex.workedAnswer)}</span></p>
          <p style="margin:0;color:var(--muted)">${esc(ex.workedExplain)}</p>
        </div>

        <div class="btn-row">
          <button type="button" class="btn-primary" data-act="next">Try my first ${esc(ex.skillName)} question →</button>
          <button type="button" class="btn-ghost" data-act="choose-skill">Pick a different skill</button>
        </div>
      </section>
    `;
  }

  function renderStep7Practice() {
    const ex = D.exercises[state.selectedSkill] || D.exercises.reading;
    exerciseSolved = false;

    let stimulusHtml = '';
    if (ex.skillId === 'reading') {
      const passageHtml = ex.passageParts.map(p => {
        if (!p.hl) return esc(p.text);
        return '<span class="hl-seg hl-' + p.hl + '">' + esc(p.text) + '</span>';
      }).join('');
      stimulusHtml = `
        <div class="passage-box" id="passage-box" aria-label="Reading passage">
          ${passageHtml}
        </div>
      `;
    } else if (ex.skillId === 'listening') {
      stimulusHtml = `
        <div class="audio-panel">
          <div style="font-size:0.82rem;font-weight:800;color:var(--purple-deep);margin-bottom:8px">British two-voice dialogue · Listen carefully for corrections</div>
          <div class="audio-controls">
            <button type="button" class="btn-primary purple" style="padding:9px 16px;font-size:0.88rem" id="audio-play-btn" data-act="audio-play">▶ Play audio</button>
            <button type="button" class="btn-secondary" style="padding:8px 13px;font-size:0.84rem" data-act="audio-replay">↺ Replay</button>
            <button type="button" class="btn-secondary" style="padding:8px 11px;font-size:0.82rem" data-act="audio-rate" data-rate="0.85">0.85x</button>
            <button type="button" class="btn-secondary" style="padding:8px 11px;font-size:0.82rem" data-act="audio-rate" data-rate="1">1x</button>
            <button type="button" class="btn-secondary" style="padding:8px 11px;font-size:0.82rem" data-act="audio-rate" data-rate="1.25">1.25x</button>
          </div>
          <audio id="journey-audio" preload="metadata" src="${esc(ex.audioSrc)}" style="width:100%;margin-top:10px" controls></audio>
          <div id="audio-status" class="audio-status">Press Play to hear the dialogue (transcript is hidden until you open it).</div>
          <details class="transcript-box" id="listening-transcript">
            <summary style="cursor:pointer;font-weight:700;color:var(--purple)">Show transcript (hidden by default)</summary>
            <div style="margin-top:8px">
              ${ex.transcriptLines.map(l => '<p><strong>' + esc(l.speaker) + ':</strong> “' + esc(l.text) + '”</p>').join('')}
            </div>
          </details>
        </div>
      `;
    } else if (ex.skillId === 'writing') {
      stimulusHtml = `
        <div class="passage-box">
          <div style="font-size:0.85rem;color:var(--muted);margin-bottom:6px">${esc(ex.promptContext)}</div>
          <strong>${esc(ex.topicSentence)}</strong>
        </div>
      `;
    } else if (ex.skillId === 'speaking') {
      stimulusHtml = `
        <div class="passage-box">
          <strong>${esc(ex.promptContext)}</strong>
        </div>
      `;
    }

    return `
      <section class="surface-card">
        <span class="eyebrow">Step 7 · ${esc(ex.skillName)} Practice · ${esc(ex.badge)}</span>
        <h1 tabindex="-1">Your turn — spot the proof</h1>

        ${stimulusHtml}

        <div class="statement-box">${esc(ex.statement)}</div>

        <div class="answer-options" id="answer-options" role="group" aria-label="Answer choices">
          ${ex.choices.map((ch, idx) => `
            <button type="button" class="answer-btn" data-act="answer" data-idx="${idx}">
              <span>${esc(ch)}</span>
              <span class="ans-mark" aria-hidden="true"></span>
            </button>
          `).join('')}
        </div>

        <div id="exercise-feedback" class="feedback-box" role="status" aria-live="polite" hidden></div>

        ${ex.selfCheck ? `
          <div class="callout-box" style="margin-top:14px">
            <strong>Speaking 3-point self-check (say your own answer aloud!):</strong>
            <div style="display:grid;gap:6px;margin-top:8px;font-size:0.9rem">
              ${ex.selfCheck.map((c, i) => '<label style="display:flex;align-items:center;gap:8px;cursor:pointer"><input type="checkbox" id="sc-' + i + '"> ' + esc(c) + '</label>').join('')}
            </div>
          </div>
        ` : ''}

        <div id="exercise-forward" class="btn-row"></div>
        <p class="small-note">One question is a warm-up — Pace to IELTS never estimates an official IELTS band score from a single question.</p>
      </section>
    `;
  }

  function renderStep8Complete() {
    const isGT = state.track === 'general';
    const sk = D.skills.find(s => s.id === state.selectedSkill) || D.skills[1];
    const ex = D.exercises[sk.id] || D.exercises.reading;
    const evalRes = E.evaluateAdaptiveBand(state.skills[sk.id], state.track);
    const planSteps = (isGT && sk.planStepsGeneral) ? sk.planStepsGeneral : sk.planSteps;
    const nextHref = isGT ? ex.nextHrefGeneral : ex.nextHref;
    const nextLabel = isGT ? ex.nextActionLabelGeneral : ex.nextActionLabel;
    const nextExt = isGT && ex.nextExternalGeneral;

    return `
      <section class="surface-card">
        <span class="eyebrow">Step 8 · Warm-Up Complete · ${isGT ? 'General Training Track' : 'Academic Track'}</span>
        <h1 tabindex="-1">Nice work — you spotted the IELTS trap.</h1>
        <p class="lead">You completed your guided <strong>${esc(sk.name)}</strong> warm-up. ${esc(storageNoticeText())}</p>

        <div class="plan-dark-card" aria-label="Personal skill study plan">
          <div class="plan-dark-eyebrow">MY ${esc(sk.name.toUpperCase())} PLAN (${isGT ? 'GENERAL TRAINING' : 'ACADEMIC'})</div>
          <h2 style="color:#fff;margin:0">Your 4-step ${esc(sk.name)} checklist</h2>
          <ul class="plan-checklist">
            ${planSteps.map((st, idx) => `
              <li class="${idx === 0 ? 'done' : ''}">
                <span class="plan-check">${idx === 0 ? '✓' : (idx + 1)}</span>
                <span>${esc(st)}</span>
              </li>
            `).join('')}
          </ul>
        </div>

        <div class="callout-box" id="adaptive-rec-box">
          <strong>Adaptive Engine · ${esc(evalRes.label)}</strong>
          <p style="margin:6px 0 0;font-size:0.93rem">${esc(evalRes.recommendation)}</p>
        </div>

        <div class="btn-row">
          <button type="button" class="btn-primary purple" data-act="dashboard">Open my dashboard &amp; roadmap →</button>
          <a class="btn-secondary" href="${esc(nextHref)}" ${nextExt ? 'target="_blank" rel="noopener"' : ''}>${esc(nextLabel)}</a>
          <button type="button" class="btn-ghost" data-act="choose-skill">Try another skill</button>
        </div>
      </section>
    `;
  }

  // ---- Graded spaced-review check (learner UI caller for E.recordGradedReview) ----
  // Original verification items (one fresh question per skill), separate from the warm-up questions.
  const GRADED_REVIEW_ITEMS = {
    reading: {
      context: 'Passage extract: “Although the pilot scheme was announced in 2018, the new cycle lanes were not opened to the public until the spring of 2020.”',
      question: 'Statement: The cycle lanes opened to the public in 2018.',
      choices: ['True', 'False', 'Not Given'],
      correctIndex: 1,
      why: 'The passage says the lanes opened in spring 2020; 2018 is only when the scheme was announced, so the statement contradicts the passage (False).'
    },
    listening: {
      context: 'You hear: “The museum tour was supposed to start at ten fifteen, but because the guide is running late it will now begin at ten forty-five.”',
      question: 'What time will the museum tour now begin?',
      choices: ['10:15', '10:40', '10:45'],
      correctIndex: 2,
      why: 'The speaker corrects the original time (ten fifteen) to ten forty-five; 10:40 is a near-miss distractor.'
    },
    writing: {
      context: 'Task 2 topic sentence: “Remote working can reduce daily commuting stress.”',
      question: 'Which sentence best develops this topic sentence with a clear reason and example?',
      choices: [
        'Many people work remotely and commuting is a popular topic nowadays.',
        'For example, employees who no longer spend two hours a day in traffic often report feeling calmer and more focused when they start work.',
        'Offices in large cities usually have meeting rooms, kitchens and lifts.'
      ],
      correctIndex: 1,
      why: 'Only the second sentence gives a concrete example that directly supports the claim about reduced commuting stress.'
    },
    speaking: {
      context: 'Speaking Part 1 question: “Do you prefer studying in the morning or in the evening?”',
      question: 'Which answer best extends the response with a reason and a personal detail?',
      choices: [
        'Morning.',
        'I prefer the morning, because my mind feels clearest then — last term I revised vocabulary before breakfast and remembered it much better.',
        'Studying is an indispensable facet of contemporary existence.'
      ],
      correctIndex: 1,
      why: 'The second answer gives a direct preference, a reason and a specific personal example, which shows natural extended speech.'
    }
  };

  let gradedReviewOpenSkill = null;
  let gradedReviewResult = null; // { skill, kind: 'pass'|'fail'|'locked'|'early', text }

  function gradedReviewStatus(skillId, nowMs) {
    const sk = state.skills[skillId];
    const cfg = E.MASTERY_CONFIG || { minDistinctQuestions: 3, minAccuracyPct: 85, minReviewGapDays: 1 };
    const now = typeof nowMs === 'number' ? nowMs : Date.now();
    if (!sk || !sk.attempts || !sk.firstAttemptAt) return { code: 'none' };
    const ev = E.evaluateAdaptiveBand(sk, state.track);
    if (ev.tier === 'mastered') return { code: 'mastered' };
    const gapMs = (cfg.minReviewGapDays || 1) * 24 * 3600 * 1000;
    const first = Date.parse(sk.firstAttemptAt);
    const remaining = first + gapMs - now;
    if (remaining > 0) return { code: 'early', hoursLeft: Math.max(1, Math.ceil(remaining / 3600000)) };
    return { code: 'ready', tier: ev.tier };
  }

  function renderGradedReviewBlock(skillId) {
    const st = gradedReviewStatus(skillId);
    const item = GRADED_REVIEW_ITEMS[skillId];
    if (!item || st.code === 'none') return '';
    const sk = state.skills[skillId];
    const ev = E.evaluateAdaptiveBand(sk, state.track);
    const res = gradedReviewResult && gradedReviewResult.skill === skillId ? gradedReviewResult : null;
    let body = '';
    if (st.code === 'mastered') {
      body = '<span class="graded-review-status mastered" data-skill="' + esc(skillId) + '" style="font-size:0.82rem;font-weight:700;color:var(--green)">✓ Mastered — spaced review passed</span>';
    } else if (st.code === 'early') {
      body = '<button type="button" class="pill-btn graded-review-btn" disabled aria-disabled="true" data-skill="' + esc(skillId) + '">Take graded review check</button>' +
        '<div class="graded-review-lock" style="font-size:0.78rem;color:var(--muted)">Available in ' + st.hoursLeft + 'h — spaced review opens 24h after your first attempt.</div>';
    } else {
      body = '<button type="button" class="pill-btn graded-review-btn" data-act="graded-open" data-skill="' + esc(skillId) + '">Take graded review check</button>';
    }
    let panel = '';
    if (gradedReviewOpenSkill === skillId && st.code === 'ready') {
      panel = '<div class="graded-review-panel" data-skill="' + esc(skillId) + '" style="margin-top:8px;padding:10px;border:1px solid var(--line,#ddd);border-radius:10px">' +
        '<div style="font-size:0.85rem;margin-bottom:4px"><em>' + esc(item.context) + '</em></div>' +
        '<strong style="font-size:0.9rem">' + esc(item.question) + '</strong>' +
        '<div style="display:grid;gap:6px;margin-top:8px">' +
        item.choices.map((c, i) => '<button type="button" class="pill-btn graded-review-choice" data-act="graded-answer" data-skill="' + esc(skillId) + '" data-idx="' + i + '" style="text-align:left">' + esc(c) + '</button>').join('') +
        '</div></div>';
    }
    const resHtml = res ? '<div class="graded-review-result ' + esc(res.kind) + '" role="status" style="font-size:0.82rem;margin-top:6px">' + esc(res.text) + '</div>' : '';
    return '<div class="graded-review" data-skill="' + esc(skillId) + '" style="display:grid;gap:4px;justify-items:start">' +
      '<div style="font-size:0.78rem;color:var(--muted)">Status: ' + esc(ev.label) + '</div>' + body + panel + resHtml + '</div>';
  }

  function renderStep9Dashboard() {
    const isGT = state.track === 'general';
    const p = state.personalization || {};
    const indicator = E.getProvisionalIndicator(state);
    const countdown = E.getExamCountdown(state);
    const mission = E.getTodaysMission(state);
    const nodes = isGT ? D.roadmapNodesGeneral : D.roadmapNodes;
    const activeNode = nodes.find(n => n.id === selectedRoadmapId) || nodes[0];

    const solvedCount = Object.values(state.skills).filter(s => s.solved).length;
    const weeklyPct = Math.min(100, Math.round(((solvedCount + (p.completed ? 1 : 0)) / 5) * 100));

    function nodeStatus(node) {
      if (state.completedNodes.includes(node.id)) return 'completed';
      if (node.id === 'discover' && state.step > 1) return 'completed';
      if (node.id === 'first-guided' && solvedCount > 0) return 'completed';
      if ((node.id === 'diagnostic' || node.id === 'gt-shared-skills') && solvedCount > 0) return 'current';
      if (node.id === 'first-guided' && solvedCount === 0) return 'current';
      return 'upcoming';
    }


    return `
      <section class="surface-card">
        <span class="eyebrow">My IELTS Dashboard · ${isGT ? 'General Training Track' : 'Academic Track'}</span>
        <h1 tabindex="-1">Your personal ${isGT ? 'General Training' : 'Academic'} roadmap</h1>
        <p class="lead">${esc(storageNoticeText())} Pick up where you left off, clear mistakes, or launch your next step.</p>

        ${isGT ? `
          <div class="callout-box" style="margin-bottom:16px">
            <strong>General Training Track Active</strong>
            <p style="margin:6px 0 0;font-size:0.9rem">Your roadmap highlights Listening and Speaking practice (identical across both IELTS versions) and links directly to official IELTS.org General Training Reading &amp; Writing materials rather than Academic-only tests.</p>
          </div>
        ` : ''}

        <div class="dash-metrics">
          <div class="metric-card">
            <div class="metric-label">Target Band</div>
            <div class="metric-val">Band ${esc(p.targetBand || '7.0')}</div>
            <div class="metric-sub">Track: ${isGT ? 'General Training' : 'Academic'}</div>
          </div>
          <div class="metric-card">
            <div class="metric-label">Practice Indicator</div>
            <div class="metric-val" style="font-size:1.05rem">${esc(indicator.display)}</div>
            <div class="metric-sub">${esc(indicator.sub)}</div>
          </div>
          <div class="metric-card">
            <div class="metric-label">Exam Countdown</div>
            <div class="metric-val">${esc(countdown)}</div>
            <div class="metric-sub">Daily goal: ${esc(p.dailyMinutes || 30)} min/day</div>
          </div>
          <div class="metric-card">
            <div class="metric-label">Weekly Progress</div>
            <div class="metric-val">${weeklyPct}%</div>
            <div class="metric-sub">${solvedCount}/4 guided skill warm-ups complete</div>
          </div>
        </div>

        <div class="mission-card">
          <div>
            <div style="font-size:0.75rem;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:var(--purple)">Today’s Mission</div>
            <h2 style="margin:4px 0 4px;font-size:1.25rem">${esc(mission.title)}</h2>
            <p style="margin:0;color:var(--muted);font-size:0.93rem">${esc(mission.detail)}</p>
          </div>
          <div>
            ${mission.action === 'link'
              ? '<a class="btn-primary purple" href="' + esc(mission.href) + '">' + esc(mission.ctaLabel) + '</a>'
              : (mission.action === 'skill'
                ? '<button type="button" class="btn-primary purple" data-act="pick-skill" data-skill="' + esc(mission.skillId) + '">' + esc(mission.ctaLabel) + '</button>'
                : '<a class="btn-primary purple" href="#' + esc(mission.targetId) + '">' + esc(mission.ctaLabel) + '</a>')}
          </div>
        </div>

        <h2 style="margin-top:24px">Interactive Learning Roadmap</h2>
        <p class="small-note" style="margin-top:0">Select any milestone to inspect details and jump straight in.</p>
        <div class="roadmap-track">
          ${nodes.map(node => {
            const st = nodeStatus(node);
            const isSel = node.id === activeNode.id;
            return `
              <button type="button" class="roadmap-node ${st} ${isSel ? 'selected' : ''}" data-act="roadmap-select" data-id="${node.id}">
                <span class="node-status">${st === 'completed' ? '✓ Completed' : (st === 'current' ? '● Next Up' : 'Step ' + node.step)}</span>
                <strong>${esc(node.title)}</strong>
                <span style="font-size:0.83rem;color:var(--muted)">${esc(node.skill)} · ${esc(node.est)}</span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="roadmap-detail" id="roadmap-detail">
          <h3 style="margin:0 0 6px">${esc(activeNode.title)}</h3>
          <p style="margin:0 0 12px;color:var(--muted);font-size:0.93rem">${esc(activeNode.desc)}</p>
          ${activeNode.actionType === 'link'
            ? '<a class="btn-primary" href="' + esc(activeNode.href) + '">' + esc(activeNode.actionLabel) + '</a>'
            : (activeNode.actionType === 'external'
              ? '<a class="btn-primary" href="' + esc(activeNode.href) + '" target="_blank" rel="noopener">' + esc(activeNode.actionLabel) + '</a>'
              : '<button type="button" class="btn-primary" data-act="goto-step" data-step="' + activeNode.targetStep + '">' + esc(activeNode.actionLabel) + '</button>')}
        </div>

        <div class="grid-2" style="margin-top:24px">
          <div id="dash-mistakes" class="surface-card" style="padding:18px">
            <h2 style="font-size:1.15rem">Personal Mistake Notebook</h2>
            ${state.mistakes.length === 0
              ? '<p class="small-note">No mistakes logged yet — any wrong attempt during guided practice is saved here with its trap explanation.</p>'
              : '<div style="display:grid;gap:10px;margin-top:10px">' + state.mistakes.slice(0, 5).map(m => `
                  <div class="list-item-card">
                    <div>
                      <strong style="font-size:0.9rem">${esc(cap(m.skill))} · ${esc(m.tag)}</strong>
                      <div style="font-size:0.82rem;color:var(--muted)">${esc(m.tip)}</div>
                    </div>
                    ${m.resolved
                      ? '<span style="font-size:0.8rem;font-weight:700;color:var(--green)">✓ Reviewed</span>'
                      : '<button type="button" class="pill-btn" data-act="resolve-mistake" data-id="' + esc(m.id) + '">Mark reviewed</button>'}
                  </div>
                `).join('') + '</div>'}
          </div>

          <div class="surface-card" style="padding:18px">
            <h2 style="font-size:1.15rem">Spaced Revision Schedule</h2>
            <p class="small-note" style="margin-top:0">Intervals: 1, 3, 7, 14, and 30 days. Dismissing a reminder does not award Mastered status — pass a graded follow-up review.</p>
            ${state.revisionQueue.length === 0
              ? '<p class="small-note">Complete your first guided question to populate your spaced revision queue.</p>'
              : '<div style="display:grid;gap:10px;margin-top:10px">' + state.revisionQueue.slice(0, 5).map(r => `
                  <div class="list-item-card">
                    <div>
                      <strong style="font-size:0.9rem">${esc(cap(r.skill))} · ${esc(r.topic)}</strong>
                      <div style="font-size:0.82rem;color:var(--muted)">Next review in ${r.intervalDays} day${r.intervalDays === 1 ? '' : 's'}</div>
                    </div>
                    <div style="display:grid;gap:6px;justify-items:end">
                      <button type="button" class="pill-btn" data-act="advance-rev" data-id="${esc(r.id)}">Mark reminder seen</button>
                      ${renderGradedReviewBlock(r.skill)}
                    </div>
                  </div>
                `).join('') + '</div>'}
          </div>
        </div>


        <div class="btn-row">
          <button type="button" class="btn-secondary" data-act="choose-skill">Practise another skill</button>
          <button type="button" class="btn-ghost" data-act="goto-step" data-step="2">Switch track</button>
          <button type="button" class="btn-ghost" data-act="goto-step" data-step="4">Edit study preferences</button>
        </div>
      </section>
    `;
  }

  // =========================================================================
  // MAIN RENDER DISPATCH
  // =========================================================================
  function render(shouldSave) {
    stopMedia();
    syncTrackChrome();
    renderPersonalPractice();
    renderStepDots();

    let html = '';
    switch (state.step) {
      case 0: html = renderHero(); break;
      case 1: html = renderStep1Discover(); break;
      case 2: html = renderStep2Selector(); break;
      case 3: html = renderStep3Understand(); break;
      case 4: html = renderStep4Personalize(); break;
      case 5: html = renderStep5ChooseSkill(); break;
      case 6: html = renderStep6Coach(); break;
      case 7: html = renderStep7Practice(); break;
      case 8: html = renderStep8Complete(); break;
      case 9: html = renderStep9Dashboard(); break;
      default: state.step = 0; html = renderHero();
    }

    screenEl.innerHTML = html;
    if (state.step === 8) launchConfetti();

    const h1 = screenEl.querySelector('h1');
    if (h1) {
      h1.setAttribute('tabindex', '-1');
      h1.focus({ preventScroll: true });
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (shouldSave !== false) E.save(state);
  }

  // =========================================================================
  // INTERACTION HANDLERS
  // =========================================================================
  function refreshExplainer() {
    const box = $('explainer-box');
    if (box) box.innerHTML = renderExplainerInner();
  }

  function startExplainerTimer() {
    if (expTimer) clearInterval(expTimer);
    expPlaying = true;
    expTimer = setInterval(() => {
      expProgress += 1;
      const sc = D.discover.explainerScenes[expSceneIdx];
      const limit = Math.max(4, Math.round((sc ? sc.duration : 10) / expSpeed));
      if (expProgress >= limit) {
        expProgress = 0;
        if (expSceneIdx < D.discover.explainerScenes.length - 1) {
          expSceneIdx += 1;
        } else {
          expPlaying = false;
          state.explainerCompleted = true;
          clearInterval(expTimer);
          expTimer = null;
        }
        refreshExplainer();
      }
    }, 1000);
    refreshExplainer();
  }

  function handleAnswer(btn, idx) {
    if (exerciseSolved) return;
    const ex = D.exercises[state.selectedSkill] || D.exercises.reading;
    const ok = idx === ex.correctIndex;
    const fb = $('exercise-feedback');
    const opts = $('answer-options');

    E.recordAttempt(state, {
      skillId: ex.skillId,
      questionId: ex.questionId,
      isCorrect: ok,
      question: ex.statement,
      chosen: ex.choices[idx],
      tag: ex.mistakeTag,
      tip: ok ? ex.successProof : (ex.hints[idx] || ex.coachWhy)
    });

    if (!ok) {
      btn.classList.add('wrong');
      const mark = btn.querySelector('.ans-mark');
      if (mark) mark.textContent = '✕';
      const pBox = $('passage-box');
      if (pBox) pBox.classList.add('show-highlights');

      fb.hidden = false;
      fb.className = 'feedback-box hint';
      fb.innerHTML = '<strong>Not quite — take another look!</strong>' + esc(ex.hints[idx] || 'Check the exact wording carefully and try again.');
      return;
    }

    exerciseSolved = true;
    btn.classList.add('correct');
    const mark = btn.querySelector('.ans-mark');
    if (mark) mark.textContent = '✓';
    if (opts) {
      opts.querySelectorAll('button').forEach(b => { b.disabled = true; });
    }
    const pBox = $('passage-box');
    if (pBox) pBox.classList.add('show-highlights');

    fb.hidden = false;
    fb.className = 'feedback-box ok';
    fb.innerHTML = '<strong>✓ ' + esc(ex.successTitle) + '</strong>' + esc(ex.successProof);

    const fwd = $('exercise-forward');
    if (fwd) {
      fwd.innerHTML = '<button type="button" class="btn-primary purple" data-act="complete">See my next step →</button>';
    }
  }

  function playListeningSample(rate) {
    const ex = D.exercises.listening;
    const audioEl = $('journey-audio');
    const statusEl = $('audio-status');
    const setStatus = (t) => { if (statusEl) statusEl.textContent = t; };

    function fallbackSpeech() {
      if (!window.speechSynthesis) {
        setStatus('Audio unavailable in this browser — open the transcript below.');
        return;
      }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(ex.fallbackSpeech);
      u.lang = 'en-GB';
      u.rate = rate || 0.95;
      u.onstart = () => setStatus('Playing via browser en-GB speech fallback…');
      u.onend = () => setStatus('Finished. Replay anytime or open the transcript.');
      u.onerror = () => setStatus('Audio unavailable — open the transcript below.');
      window.speechSynthesis.speak(u);
    }

    if (!audioEl) return fallbackSpeech();
    activeAudio = audioEl;
    if (rate) audioEl.playbackRate = rate;
    audioEl.play().then(() => {
      setStatus('Playing British two-voice dialogue (' + audioEl.playbackRate + 'x)…');
    }).catch(() => {
      fallbackSpeech();
    });
  }

  screenEl.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;

    switch (act) {
      case 'start':
        state.step = 1;
        E.markNodeComplete(state, 'discover');
        render();
        break;
      case 'next':
        if (state.step === 1) E.markNodeComplete(state, 'discover');
        state.step = Math.min(9, state.step + 1);
        render();
        break;
      case 'complete':
        state.step = 8;
        render();
        break;
      case 'dashboard':
        state.step = 9;
        render();
        break;
      case 'goto-step':
        state.step = Number(btn.dataset.step) || 0;
        render();
        break;
      case 'choose-skill':
        state.step = 5;
        render();
        break;
      case 'reason': {
        const r = D.examReasons.find(x => x.id === btn.dataset.id);
        if (r) {
          state.examReasonId = r.id;
          state.track = r.track;
          E.save(state);
          render();
        }
        break;
      }
      case 'pers-pick': {
        const key = btn.dataset.key;
        const val = key === 'dailyMinutes' ? Number(btn.dataset.val) : btn.dataset.val;
        state.personalization[key] = val;
        if (key === 'hardestSkill') state.selectedSkill = val;
        E.save(state);
        if (persIndex < D.personalizationQuestions.length - 1) {
          persIndex += 1;
        } else {
          state.personalization.completed = true;
          E.markNodeComplete(state, 'personalize');
          state.step = 5;
        }
        render();
        break;
      }
      case 'pers-date-preset':
        state.personalization.examPreset = btn.dataset.val;
        state.personalization.examDate = null;
        E.save(state);
        render();
        break;
      case 'pers-prev':
        persIndex = Math.max(0, persIndex - 1);
        render();
        break;
      case 'pers-next': {
        const dateInp = $('pers-exact-date');
        if (dateInp && dateInp.value) state.personalization.examDate = dateInp.value;
        if (persIndex < D.personalizationQuestions.length - 1) {
          persIndex += 1;
        } else {
          state.personalization.completed = true;
          E.markNodeComplete(state, 'personalize');
          state.step = 5;
        }
        render();
        break;
      }
      case 'skip-personalize':
        state.step = 5;
        render();
        break;
      case 'pick-skill':
        state.selectedSkill = btn.dataset.skill || 'reading';
        state.step = 6;
        render();
        break;
      case 'answer':
        handleAnswer(btn, Number(btn.dataset.idx));
        break;
      case 'audio-play':
        playListeningSample();
        break;
      case 'audio-replay': {
        const a = $('journey-audio');
        if (a) a.currentTime = 0;
        playListeningSample();
        break;
      }
      case 'audio-rate':
        playListeningSample(Number(btn.dataset.rate) || 1);
        break;
      case 'exp-toggle':
        if (expPlaying) {
          if (expTimer) clearInterval(expTimer);
          expTimer = null; expPlaying = false; refreshExplainer();
        } else {
          startExplainerTimer();
        }
        break;
      case 'exp-replay':
        expSceneIdx = 0; expProgress = 0; startExplainerTimer();
        break;
      case 'exp-next':
        expSceneIdx = (expSceneIdx + 1) % D.discover.explainerScenes.length;
        expProgress = 0; refreshExplainer();
        break;
      case 'exp-captions':
        expCaptions = !expCaptions; refreshExplainer();
        break;
      case 'exp-transcript':
        expTranscript = !expTranscript; refreshExplainer();
        break;
      case 'exp-speed':
        expSpeed = Number(btn.dataset.sp) || 1; refreshExplainer();
        break;
      case 'exp-cp': {
        const sc = D.discover.explainerScenes.find(s => s.id === btn.dataset.scene);
        if (sc && sc.checkpoint) {
          const idx = Number(btn.dataset.idx);
          expCpResult[sc.id] = { chosen: idx, ok: idx === sc.checkpoint.correct };
          refreshExplainer();
        }
        break;
      }
      case 'roadmap-select':
        selectedRoadmapId = btn.dataset.id;
        render();
        break;
      case 'resolve-mistake':
        E.resolveMistake(state, btn.dataset.id);
        render();
        break;
      case 'advance-rev':
        E.advanceRevision(state, btn.dataset.id);
        gradedReviewResult = null;
        render();
        break;
      case 'graded-open': {
        const sk = btn.dataset.skill;
        const st = gradedReviewStatus(sk);
        gradedReviewResult = null;
        if (st.code === 'ready') gradedReviewOpenSkill = sk;
        else if (st.code === 'early') gradedReviewResult = { skill: sk, kind: 'early', text: 'Available in ' + st.hoursLeft + 'h.' };
        render();
        break;
      }
      case 'graded-answer': {
        const sk = btn.dataset.skill;
        const item = GRADED_REVIEW_ITEMS[sk];
        if (!item) break;
        const st = gradedReviewStatus(sk);
        if (st.code !== 'ready') {
          gradedReviewOpenSkill = null;
          gradedReviewResult = { skill: sk, kind: 'early', text: st.code === 'early' ? 'Available in ' + st.hoursLeft + 'h — the graded review cannot be taken yet.' : 'This graded review is not available.' };
          render();
          break;
        }
        const isCorrect = Number(btn.dataset.idx) === item.correctIndex;
        const out = E.recordGradedReview(state, sk, isCorrect, Date.now());
        const tier = E.evaluateAdaptiveBand(state.skills[sk], state.track);
        gradedReviewOpenSkill = null;
        if (!isCorrect) {
          gradedReviewResult = { skill: sk, kind: 'fail', text: 'Not quite — ' + item.why + ' Status stays “' + tier.label + '”. Try the graded review again.' };
        } else if (out && out.accepted && tier.tier === 'mastered') {
          gradedReviewResult = { skill: sk, kind: 'pass', text: '✓ Correct — ' + item.why + ' Mastered! Spaced review passed.' };
        } else if (out && out.accepted) {
          gradedReviewResult = { skill: sk, kind: 'pass', text: '✓ Correct — spaced review passed. Status: ' + tier.label + ' (Mastered needs 3+ distinct questions at 85%+ raw accuracy).' };
        } else {
          gradedReviewResult = { skill: sk, kind: 'locked', text: 'Graded review not accepted' + (out && out.reason === 'too-soon' ? ' — available 24h after your first attempt.' : '.') };
        }
        render();
        break;
      }
    }
  });

  screenEl.addEventListener('input', (ev) => {
    if (ev.target && ev.target.id === 'exp-scrub') {
      expSceneIdx = Number(ev.target.value) || 0;
      expProgress = 0;
      refreshExplainer();
    }
  });

  $('back').addEventListener('click', () => {
    if (state.step === 4 && persIndex > 0) {
      persIndex -= 1;
      render();
      return;
    }
    state.step = Math.max(0, state.step - 1);
    render();
  });

  $('reset').addEventListener('click', () => {
    state = E.reset();
    persIndex = 0;
    expSceneIdx = 0;
    expCpResult = {};
    render();
  });

  $('open-dashboard-btn').addEventListener('click', () => {
    state.step = 9;
    render();
  });

  // =========================================================================
  // "ASK MR HISHAM" RULES-BASED COACH DRAWER (P12)
  // =========================================================================
  const coachDrawer = $('coach-drawer');
  const coachBackdrop = $('coach-backdrop');
  const coachMsgs = $('coach-messages');
  const coachForm = $('coach-form');
  const coachInput = $('coach-input');

  function initCoach() {
    if (!coachMsgs) return;
    coachMsgs.innerHTML = `
      <div class="coach-msg bot">
        <strong>Welcome!</strong> Ask a quick IELTS question or tap a topic below.
      </div>
      <div class="coach-chips">
        ${D.coachQA.map(q => '<button type="button" class="coach-chip" data-coach-id="' + q.id + '">' + esc(q.prompt) + '</button>').join('')}
      </div>
    `;
  }

  function appendCoachMsg(role, text) {
    coachHistory.push({ role, text });
    const div = document.createElement('div');
    div.className = 'coach-msg ' + role;
    div.textContent = text.replace(/[*]/g, '');
    coachMsgs.appendChild(div);
    coachMsgs.scrollTop = coachMsgs.scrollHeight;
  }

  function openCoach() {
    if (!coachMsgs.children.length) initCoach();
    coachBackdrop.hidden = false;
    coachDrawer.hidden = false;
    coachInput.focus();
  }

  function closeCoach() {
    coachBackdrop.hidden = true;
    coachDrawer.hidden = true;
  }

  $('open-coach-btn').addEventListener('click', openCoach);
  $('close-coach-btn').addEventListener('click', closeCoach);
  coachBackdrop.addEventListener('click', closeCoach);

  coachMsgs.addEventListener('click', (ev) => {
    const chip = ev.target.closest('button[data-coach-id]');
    if (!chip) return;
    const item = D.coachQA.find(q => q.id === chip.dataset.coachId);
    if (!item) return;
    appendCoachMsg('user', item.prompt);
    appendCoachMsg('bot', item.answer);
  });

  coachForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const q = coachInput.value.trim();
    if (!q) return;
    coachInput.value = '';
    appendCoachMsg('user', q);
    appendCoachMsg('bot', E.matchCoachAnswer(q, D.coachQA));
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !coachDrawer.hidden) closeCoach();
  });

  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'dashboard') state.step = 9;
  } catch (_) {}

  if (activeUserProfile) loadPersonalPracticeData(activeUserProfile);
  render(false);
})();
