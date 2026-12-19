// Pace to IELTS — Privacy-safe live Firestore loader for signed-in students (reuses auth.js Firebase app)
// Zero hardcoded PII: reads only the authenticated student's own assignments, attempts, scores, mistakes, and tutor plan.
import { getApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, getDoc, getDocs, collection, query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

function toDateIso(v) {
  if (!v) return null;
  if (typeof v.toDate === 'function') return v.toDate().toISOString();
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string') return v;
  return null;
}


function assignmentFlagDone(x) {
  const st = String(x.status || '').toLowerCase();
  return Boolean(x.done || x.completed || x.completedAt || x.submitted || x.submittedAt || st === 'completed' || st === 'done' || st === 'submitted');
}

// Mirrors tracker-core.js: an assignment counts as done when the student recorded attempts on its page
// (or submitted the writing/speaking task) after it was created. Assignments never store a score themselves.
const PAGE_DRILLS = {'reading':3,'listening':6,'writing-task1-overview':3,'writing-task1-data':3,'writing-task1-process':3,'writing-task2-structure':3,'listening-note-completion':3,'listening-multiple-choice':3,'listening-matching':3,'listening-map-labelling':3,'listening-sentence-completion':3,'listening-distractors':2,'reading-tfng':3,'reading-headings':3,'reading-matching-info':3,'reading-completion':3,'reading-multiple-choice':3,'reading-short-answer':2};
function sectionPage(section) { const s = String(section || '').toLowerCase(); const i = s.lastIndexOf('_'); return i > 0 ? s.slice(0, i) : s; }
// Full 3-part Speaking mock: partsRequired === 3, or id/title/type naming Parts 1-3 or a full mock.
function isFullSpeakingMock(a) {
  if (!a || a.kind !== 'speaking') return false;
  if (Number(a.partsRequired) === 3) return true;
  const blob = [a.id, a.title, a.type].map(v => String(v || '')).join(' ').toLowerCase();
  return /parts?\s*1\s*(?:-|–|—|to|&|\+|,)\s*(?:2\s*(?:-|–|—|to|&|\+|,)\s*)?3\b/.test(blob) || /\bfull[-\s]*(?:speaking[-\s]*)?mock\b/.test(blob);
}
// Which Speaking part a submission belongs to: per-part id suffix (_speaking_p1|p2|p3, optional _1/_2 take), else task S1/S2/S3.
function speakingPartOf(sb) {
  const m = String(sb.id || '').match(/_speaking_p([123])(?:_[12])?$/);
  if (m) return Number(m[1]);
  const t = String(sb.task || '').toUpperCase();
  return t === 'S1' ? 1 : t === 'S2' ? 2 : t === 'S3' ? 3 : 0;
}

function markAssignmentsDoneFromHistory(assignments, attempts, scores, submissions) {
  for (const a of assignments) {
    if (a.done) { a.completed = true; continue; }
    const page = String(a.href || '').split('#')[0].split('?')[0].replace(/^.*\//, '').replace(/\.html$/i, '').toLowerCase();
    const since = a.createdAt ? Date.parse(a.createdAt) : 0;
    const seen = new Set();
    for (const at of attempts) {
      const t = at.date ? Date.parse(at.date) : NaN;
      if (page && sectionPage(at.section) === page && (Number.isNaN(t) || !since || t >= since)) seen.add(String(at.section).toLowerCase());
    }
    for (const k of Object.keys(scores || {})) {
      const sc = scores[k] || {};
      const t = sc.date ? Date.parse(toDateIso(sc.date) || '') : NaN;
      if (page && sectionPage(k) === page && (Number.isNaN(t) || !since || t >= since)) seen.add(String(k).toLowerCase());
    }
    const total = PAGE_DRILLS[page] || null;
    let complete = total ? seen.size >= total : seen.size > 0;
    if (a.kind === 'writing' || a.kind === 'speaking') complete = (submissions || []).some(sb => sb.assignmentId === a.id);
    a.done = complete;
    a.completed = complete;
  }
  return assignments;
}

window.PTI_LOAD_STUDENT_PRACTICE = async function (user) {
  const empty = { assignments: [], attempts: [], scores: {}, mistakes: [], tutorPlan: null, error: false, errorMessage: '' };
  if (!user || !user.uid) return empty;
  // Track partial Firestore failures so the UI never mistakes a load error for "no practice yet".
  const failures = [];
  const noteFail = (label) => (err) => { failures.push(label); return null; };
  try {
    const [attempts, scores] = await Promise.all([
      typeof window.IYP_LOADATT === 'function' ? window.IYP_LOADATT().catch((e) => { noteFail('attempts')(e); return []; }) : Promise.resolve([]),
      typeof window.IYP_LOADP === 'function' ? window.IYP_LOADP().catch((e) => { noteFail('scores')(e); return {}; }) : Promise.resolve({})
    ]);

    let assignments = [];
    let mistakes = [];
    let tutorPlan = null;

    if (getApps().length > 0) {
      const db = getFirestore(getApp());
      // Assignment query parity with hw.js: studentUid, classId == 'all', the student's own class, and verified studentEmail.
      const memSnap = await getDoc(doc(db, 'members', user.uid)).catch(() => null);
      const classId = memSnap && typeof memSnap.exists === 'function' && memSnap.exists() ? String(memSnap.data().classId || '') : '';
      const emailLc = String(user.email || '').toLowerCase();
      const [asgStudent, asgAll, planSnap, misSnap, subSnap, fbSnap, asgClass, asgEmail] = await Promise.all([
        getDocs(query(collection(db, 'assignments'), where('studentUid', '==', user.uid))).catch((e) => { noteFail('assignments')(e); return { docs: [] }; }),
        getDocs(query(collection(db, 'assignments'), where('classId', '==', 'all'))).catch((e) => { noteFail('assignments')(e); return { docs: [] }; }),
        getDoc(doc(db, 'users', user.uid, 'plan', 'tutor')).catch((e) => { noteFail('plan')(e); return null; }),
        getDocs(collection(db, 'users', user.uid, 'mistakes')).catch((e) => { noteFail('mistakes')(e); return { docs: [] }; }),
        getDocs(query(collection(db, 'submissions'), where('uid', '==', user.uid))).catch(() => ({ docs: [] })),
        getDocs(query(collection(db, 'feedback'), where('uid', '==', user.uid))).catch(() => ({ docs: [], failed: true })),
        classId && classId !== 'all' ? getDocs(query(collection(db, 'assignments'), where('classId', '==', classId))).catch(() => ({ docs: [] })) : Promise.resolve({ docs: [] }),
        emailLc && user.emailVerified ? getDocs(query(collection(db, 'assignments'), where('studentEmail', '==', emailLc))).catch(() => ({ docs: [] })) : Promise.resolve({ docs: [] })
      ]);

      const seen = new Set();
      for (const snap of [asgStudent, asgAll, asgClass, asgEmail]) {
        for (const d of (snap.docs || [])) {
          if (seen.has(d.id)) continue;
          seen.add(d.id);
          const x = d.data() || {};
          assignments.push({
            id: d.id,
            title: x.title || x.lesson || x.task || 'Assigned practice',
            href: x.href || x.link || x.page || x.url || (x.kind === 'writing' || x.kind === 'speaking' ? 'homework.html' : 'lessons.html'),
            due: toDateIso(x.due),
            createdAt: toDateIso(x.createdAt),
            kind: x.kind || x.skill || 'practice',
            task: x.task || '',
            type: x.type || '',
            partsRequired: Number(x.partsRequired) || 0,
            // Completion flags stored on the assignment itself (if any). Attempt-based completion is inferred below.
            done: assignmentFlagDone(x)
          });
        }
      }
      assignments.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
      var submissions = ((subSnap && subSnap.docs) || []).map(d => ({ id: d.id, assignmentId: (d.data() || {}).assignmentId || '', task: (d.data() || {}).task || '' }));
      var markedIds = new Set(((fbSnap && fbSnap.docs) || []).map(d => d.id));

      if (planSnap && typeof planSnap.exists === 'function' && planSnap.exists()) {
        tutorPlan = planSnap.data() || null;
      }

      mistakes = (misSnap.docs || []).map(d => {
        const m = d.data() || {};
        return {
          id: d.id,
          section: m.section || '',
          tag: m.tag || '',
          count: Number(m.count || 1)
        };
      });
    }

    const normAttempts = (Array.isArray(attempts) ? attempts : []).map(a => ({
      section: a.section || 'Practice',
      score: Number(a.score || 0),
      max: Number(a.max || 0),
      pct: a.pct != null ? Number(a.pct) : (a.max ? Math.round(100 * Number(a.score || 0) / Number(a.max)) : 0),
      date: toDateIso(a.date)
    })).sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    markAssignmentsDoneFromHistory(assignments, normAttempts, scores || {}, typeof submissions !== 'undefined' ? submissions : []);
    // Dashboard status per assignment: Marked (tutor feedback saved) > Submitted (submission sent or practice completed) > To do.
    for (const a of assignments) {
      const subs = (typeof submissions !== 'undefined' ? submissions : []).filter(sb => sb.assignmentId && sb.assignmentId === a.id);
      const marked = typeof markedIds !== 'undefined' && subs.some(sb => markedIds.has(sb.id));
      a.submitted = subs.length > 0;
      const ws = a.kind === 'writing' || a.kind === 'speaking';
      a.status = marked ? 'Marked' : ((subs.length > 0 || (!ws && a.done)) ? 'Submitted' : 'To do');
      // ChatGPT: a full 3-part Speaking mock is Submitted only when Parts 1, 2 and 3 are all submitted,
      // and Marked only when all three parts have tutor feedback.
      if (isFullSpeakingMock(a)) {
        const parts = new Set(), markedParts = new Set();
        let unknown = 0;
        for (const sb of subs) {
          const p = speakingPartOf(sb);
          if (p) { parts.add(p); if (typeof markedIds !== 'undefined' && markedIds.has(sb.id)) markedParts.add(p); }
          else unknown++;
        }
        const n = Math.min(3, parts.size + (parts.size < 3 && unknown ? 1 : 0));
        a.speakingPartsDone = n;
        if (markedParts.size === 3) a.status = 'Marked';
        else if (parts.size === 3) a.status = 'Submitted';
        else if (n > 0) a.status = 'In progress (' + n + '/3)';
        else a.status = 'To do';
        a.submitted = parts.size === 3;
        if (parts.size < 3) { a.done = false; a.completed = false; }
      }
    }

    return {
      assignments, attempts: normAttempts, scores: scores || {}, mistakes, tutorPlan,
      error: failures.length > 0,
      errorMessage: failures.length > 0 ? ('Could not load: ' + Array.from(new Set(failures)).join(', ')) : ''
    };
  } catch (_) {
    return { ...empty, error: true, errorMessage: 'Could not load your practice data right now.' };
  }
};

// Personal home redirect: only a signed-in student whose own tutor plan has customHome === true is sent to pulse.html.
// Add classic=1 to the URL to stay on this classic journey view. No effect on any other account or on signed-out visitors.
(function () {
  if (new URLSearchParams(location.search).get('classic') === '1') return;
  let redirected = false;
  document.addEventListener('iyp-auth', async (ev) => {
    const u = ev && ev.detail;
    if (redirected || !u || !u.uid || !getApps().length) return;
    if (new URLSearchParams(location.search).get('classic') === '1') return;
    try {
      const s = await getDoc(doc(getFirestore(getApp()), 'users', u.uid, 'plan', 'tutor'));
      if (s.exists() && (s.data() || {}).customHome === true) { redirected = true; location.replace('pulse.html'); }
    } catch (_) {}
  });
})();
