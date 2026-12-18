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

window.PTI_LOAD_STUDENT_PRACTICE = async function (user) {
  const empty = { assignments: [], attempts: [], scores: {}, mistakes: [], tutorPlan: null };
  if (!user || !user.uid) return empty;
  try {
    const [attempts, scores] = await Promise.all([
      typeof window.IYP_LOADATT === 'function' ? window.IYP_LOADATT().catch(() => []) : Promise.resolve([]),
      typeof window.IYP_LOADP === 'function' ? window.IYP_LOADP().catch(() => ({})) : Promise.resolve({})
    ]);

    let assignments = [];
    let mistakes = [];
    let tutorPlan = null;

    if (getApps().length > 0) {
      const db = getFirestore(getApp());
      const [asgStudent, asgAll, planSnap, misSnap] = await Promise.all([
        getDocs(query(collection(db, 'assignments'), where('studentUid', '==', user.uid))).catch(() => ({ docs: [] })),
        getDocs(query(collection(db, 'assignments'), where('classId', '==', 'all'))).catch(() => ({ docs: [] })),
        getDoc(doc(db, 'users', user.uid, 'plan', 'tutor')).catch(() => null),
        getDocs(collection(db, 'users', user.uid, 'mistakes')).catch(() => ({ docs: [] }))
      ]);

      const seen = new Set();
      for (const snap of [asgStudent, asgAll]) {
        for (const d of (snap.docs || [])) {
          if (seen.has(d.id)) continue;
          seen.add(d.id);
          const x = d.data() || {};
          assignments.push({
            id: d.id,
            title: x.title || x.lesson || x.task || 'Assigned practice',
            kind: x.kind || x.skill || 'practice',
            href: x.href || x.page || x.url || (x.kind === 'writing' ? 'homework.html' : (x.kind === 'speaking' ? 'homework.html' : 'lessons.html')),
            due: toDateIso(x.due),
            done: Boolean(x.done || x.completed)
          });
        }
      }
      assignments.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));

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

    return { assignments, attempts: normAttempts, scores: scores || {}, mistakes, tutorPlan };
  } catch (_) {
    return empty;
  }
};
