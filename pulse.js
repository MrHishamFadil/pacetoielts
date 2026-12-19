// My IELTS Pulse — account-gated personal student home. Zero hardcoded student data:
// access is decided only by customHome === true on the signed-in student's own users/{uid}/plan/tutor doc.
import { getApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, addDoc, updateDoc, getDocs, collection, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const PREVIEW = params.get('preview') === '1';
const CLASSIC = 'journey.html?view=dashboard&classic=1';

const PROMPTS = {
  S1: [
    { id: 'S1-WORK', part: 'Part 1 (Work, Study & Goals)', text: '1. Are you currently working or studying? 2. What is the most intellectually demanding part of your field? 3. Why do you want to study or work internationally in the future?' },
    { id: 'S1-CITY', part: 'Part 1 (Home Town & Daily Life)', text: '1. Where do you live now, and what do you like most about it? 2. Has your home town changed much in recent years? 3. Would you prefer to live in a big city or a smaller town in the future? Why?' }
  ],
  S2: [
    { id: 'S2-LAW1', part: 'Part 2 Cue Card (Law & Policy)', text: 'Describe a law or public regulation in your country that you believe has had a positive impact. You should say: what the law is, why it was introduced, how it affects daily life, and explain why you consider it effective.' },
    { id: 'S2-ACAD1', part: 'Part 2 Cue Card (Academic Study)', text: 'Describe an academic subject or legal/policy topic you would like to research at postgraduate level. You should say: what the topic is, how you first became interested in it, what methods you would use to study it, and explain why it matters today.' },
    { id: 'S2-CITY1', part: 'Part 2 Cue Card (Urban Life)', text: 'Describe a public space or city improvement that made a neighbourhood more liveable. You should say: where it is, what changed, how residents use it, and explain why urban design matters for wellbeing.' }
  ],
  S3: [
    { id: 'S3-AI', part: 'Part 3 (Algorithmic Evidence & Justice)', text: '1. Should courts rely on artificial intelligence tools when assessing risk or reviewing evidence? 2. How can legal systems balance commercial trade secrets with a defendant\u2019s right to transparency? 3. Will automation replace or reshape legal professions over the next twenty years?' },
    { id: 'S3-EDU', part: 'Part 3 (Education & Opportunity)', text: '1. How does studying abroad change the way people see their own country? 2. Should universities teach practical skills or theory first? 3. What responsibilities do governments have to fund higher education?' }
  ]
};
const PART_LIMITS = { S1: 300, S2: 120, S3: 300 };
const WEEK_MS = 6048e5, WEEK0 = 2484e5;
const weekNo = (ms) => Math.floor((ms - WEEK0) / WEEK_MS);
const nextWeekDate = (now) => new Date(WEEK0 + (weekNo(now) + 1) * WEEK_MS).toLocaleDateString('en-GB', { timeZone: 'Asia/Riyadh', weekday: 'long', day: 'numeric', month: 'long' });

let currentUser = null;
let customHome = false;

// ---------------- Tabs ----------------
const TABS = ['pulse', 'career', 'journey'];
function showTab(name, focus) {
  if (!TABS.includes(name)) name = 'pulse';
  TABS.forEach((t) => {
    const b = $('tab-' + t), p = $('panel-' + t);
    const on = t === name;
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    b.tabIndex = on ? 0 : -1;
    p.hidden = !on;
  });
  if (focus) $('tab-' + name).focus();
  try { history.replaceState(null, '', location.pathname + location.search + (name === 'pulse' ? '' : '#' + name)); } catch (_) {}
}
document.querySelectorAll('.pulse-tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
document.querySelector('.pulse-tabs').addEventListener('keydown', (e) => {
  const i = TABS.indexOf((document.activeElement && document.activeElement.dataset && document.activeElement.dataset.tab) || 'pulse');
  if (e.key === 'ArrowRight') { showTab(TABS[(i + 1) % 3], true); e.preventDefault(); }
  if (e.key === 'ArrowLeft') { showTab(TABS[(i + 2) % 3], true); e.preventDefault(); }
});
document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => { showTab(b.dataset.goto, true); window.scrollTo({ top: 0 }); }));

// ---------------- Gate ----------------
function gate(html) { const g = $('pulse-gate'); g.hidden = false; g.innerHTML = html; g.querySelectorAll('[data-login]').forEach((b) => b.addEventListener('click', () => { if (typeof window.iypLogin === 'function') window.iypLogin(); })); }
function showApp(preview) {
  $('pulse-gate').hidden = true;
  $('pulse-app').hidden = false;
  $('pulse-preview-banner').hidden = !preview;
  const h = (location.hash || '').replace('#', '');
  showTab(TABS.includes(h) ? h : 'pulse');
}

// ---------------- Synthetic preview data (no real student data) ----------------
const PREVIEW_DATA = {
  tutorPlan: {
    targetGoal: 'Sample target: Band 7.5 overall', totalWeeks: 14, startDate: '2026-12-19',
    projectionCurve: [
      { week: 0, label: 'Baseline', overall: 6 }, { week: 3, label: 'Week 3', overall: 6.5 }, { week: 7, label: 'Week 7', overall: 7 },
      { week: 10, label: 'Week 10', overall: 7.5 }, { week: 14, label: 'Week 14', overall: 7.5 }
    ],
    weeks: [{ week: 1, dateRange: 'Sample week 1', focus: 'Sample focus: build a Listening and Reading baseline.', tasks: [
      { title: 'Sample Listening practice test', skill: 'Listening', link: 'listening-test-2.html', estMinutes: 45 },
      { title: 'Sample Academic Reading passage', skill: 'Reading', link: 'reading-test-2.html', estMinutes: 30 },
      { title: 'Sample Writing Task 2 plan', skill: 'Writing', link: 'writing.html', estMinutes: 40 },
      { title: 'Sample Speaking Part 2 recording', skill: 'Speaking', link: 'speaking.html', estMinutes: 20 }
    ] }]
  },
  assignments: [
    { id: 'sample-1', title: 'Sample Listening mock', kind: 'mock', href: 'listening-test-3.html', status: 'To do' },
    { id: 'sample-2', title: 'Sample Writing Task 1', kind: 'writing', href: 'homework.html', status: 'Submitted' },
    { id: 'sample-3', title: 'Sample Speaking mock (Parts 1\u20133)', kind: 'speaking', href: 'speaking.html', status: 'In progress (1/3)' },
    { id: 'sample-4', title: 'Sample Reading drill', kind: 'lesson', href: 'reading.html', status: 'Marked' }
  ],
  attempts: [{ section: 'sample_drill1', pct: 70 }, { section: 'sample_drill2', pct: 60 }],
  scores: {},
  submissions: [{ id: 'sample-sub', kind: 'speaking', task: 'S2', createdAt: '2026-12-18T10:00:00Z' }],
  feedback: [{ id: 'sample-sub', kind: 'speaking', task: 'S2', overall: 6.5, c1: 6.5, c2: 6, c3: 6.5, c4: 6.5, comments: 'Sample tutor comment: good structure; extend your answers with one more reason and example.', markedAt: '2026-12-19T10:00:00Z' }]
};

// ---------------- Data loading (signed-in, own data only) ----------------
const iso = (v) => { if (!v) return null; if (typeof v.toDate === 'function') return v.toDate().toISOString(); if (v instanceof Date) return v.toISOString(); return typeof v === 'string' ? v : null; };
const safeHref = (h) => { const s = String(h || ''); return /^[a-z0-9-]{1,60}\.html([#?][A-Za-z0-9=&_-]{0,60})?$/.test(s) ? s : ''; };

async function loadOwnData(user) {
  const db = getFirestore(getApp());
  const uid = user.uid;
  const safe = (p, fb) => p.catch(() => fb);
  const mem = await safe(getDoc(doc(db, 'members', uid)), null);
  const classId = mem && mem.exists() ? String(mem.data().classId || '') : '';
  const emailLc = String(user.email || '').toLowerCase();
  const [planSnap, attSnap, scSnap, subSnap, fbSnap, aStu, aAll, aCls, aEm] = await Promise.all([
    safe(getDoc(doc(db, 'users', uid, 'plan', 'tutor')), null),
    safe(getDocs(collection(db, 'users', uid, 'attempts')), { docs: [] }),
    safe(getDocs(collection(db, 'users', uid, 'scores')), { docs: [] }),
    safe(getDocs(query(collection(db, 'submissions'), where('uid', '==', uid))), { docs: [] }),
    safe(getDocs(query(collection(db, 'feedback'), where('uid', '==', uid))), { docs: [] }),
    safe(getDocs(query(collection(db, 'assignments'), where('studentUid', '==', uid))), { docs: [] }),
    safe(getDocs(query(collection(db, 'assignments'), where('classId', '==', 'all'))), { docs: [] }),
    classId && classId !== 'all' ? safe(getDocs(query(collection(db, 'assignments'), where('classId', '==', classId))), { docs: [] }) : Promise.resolve({ docs: [] }),
    emailLc && user.emailVerified ? safe(getDocs(query(collection(db, 'assignments'), where('studentEmail', '==', emailLc))), { docs: [] }) : Promise.resolve({ docs: [] })
  ]);
  const tutorPlan = planSnap && planSnap.exists() ? planSnap.data() : null;
  const attempts = attSnap.docs.map((d) => { const a = d.data() || {}; return { section: a.section || '', pct: a.pct != null ? Number(a.pct) : 0, date: iso(a.date) }; });
  const scores = {};
  scSnap.docs.forEach((d) => { const s = d.data() || {}; scores[d.id] = { score: s.score, total: s.total, title: s.title || '', date: iso(s.date) }; });
  const submissions = subSnap.docs.map((d) => { const s = d.data() || {}; return { id: d.id, kind: s.kind || '', task: s.task || '', assignmentId: s.assignmentId || '', createdAt: iso(s.createdAt) }; });
  const subById = new Map(submissions.map((s) => [s.id, s]));
  const feedback = fbSnap.docs.map((d) => { const f = d.data() || {}; const s = subById.get(d.id) || {}; return { id: d.id, kind: s.kind || '', task: s.task || '', overall: f.overall, c1: f.c1, c2: f.c2, c3: f.c3, c4: f.c4, comments: f.comments || '', markedAt: iso(f.markedAt) }; });
  const markedIds = new Set(feedback.map((f) => f.id));
  const seen = new Set(), assignments = [];
  for (const snap of [aStu, aAll, aCls, aEm]) for (const d of snap.docs) {
    if (seen.has(d.id)) continue; seen.add(d.id);
    const x = d.data() || {};
    assignments.push({ id: d.id, title: x.title || 'Assigned practice', kind: x.kind || 'lesson', task: x.task || '', href: safeHref(x.link) || (x.kind === 'writing' || x.kind === 'speaking' ? 'homework.html' : 'lessons.html'), due: iso(x.due), createdAt: iso(x.createdAt) });
  }
  // Status logic mirrors the student journey: Marked > Submitted > To do, with 3-part Speaking mocks counted per part.
  const pageOf = (s) => { const t = String(s || '').toLowerCase(); const i = t.lastIndexOf('_'); return i > 0 ? t.slice(0, i) : t; };
  const partOf = (sb) => { const m = String(sb.id).match(/_speaking_p([123])(?:_[12])?$/); if (m) return Number(m[1]); const t = String(sb.task).toUpperCase(); return t === 'S1' ? 1 : t === 'S2' ? 2 : t === 'S3' ? 3 : 0; };
  for (const a of assignments) {
    const subs = submissions.filter((sb) => sb.assignmentId && sb.assignmentId === a.id);
    const fullMock = a.kind === 'speaking' && (/parts?\s*1\s*(?:-|\u2013|\u2014|to|&|\+|,)\s*(?:2\s*(?:-|\u2013|\u2014|to|&|\+|,)\s*)?3\b/.test((a.id + ' ' + a.title).toLowerCase()) || /\bfull[-\s]*(?:speaking[-\s]*)?mock\b/.test((a.id + ' ' + a.title).toLowerCase()));
    if (fullMock) {
      const parts = new Set(), mp = new Set();
      subs.forEach((sb) => { const p = partOf(sb); if (p) { parts.add(p); if (markedIds.has(sb.id)) mp.add(p); } });
      a.status = mp.size === 3 ? 'Marked' : parts.size === 3 ? 'Submitted' : parts.size > 0 ? 'In progress (' + parts.size + '/3)' : 'To do';
    } else if (subs.some((sb) => markedIds.has(sb.id))) a.status = 'Marked';
    else if (subs.length) a.status = 'Submitted';
    else if (a.kind !== 'writing' && a.kind !== 'speaking') {
      const page = String(a.href).split(/[#?]/)[0].replace(/\.html$/, '').toLowerCase();
      const since = a.createdAt ? Date.parse(a.createdAt) : 0;
      const hit = attempts.some((at) => page && pageOf(at.section) === page && (!since || !at.date || Date.parse(at.date) >= since)) || Object.keys(scores).some((k) => page && pageOf(k) === page);
      a.status = hit ? 'Submitted' : 'To do';
    } else a.status = 'To do';
  }
  assignments.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  return { tutorPlan, attempts, scores, submissions, feedback, assignments };
}

// ---------------- Covered-work filter (same idea as the student journey) ----------------
const normKey = (s) => String(s || '').toLowerCase().replace(/\.html.*$/, '').replace(/[^a-z0-9]+/g, '');
function coveredSet(d) {
  const c = new Set();
  const add = (v) => { if (v) { c.add(String(v).toLowerCase()); c.add(normKey(v)); } };
  (d.attempts || []).forEach((a) => add(a.section));
  Object.keys(d.scores || {}).forEach((k) => { add(k); add((d.scores[k] || {}).title); });
  (d.assignments || []).forEach((a) => { if (a.status && a.status !== 'To do' && !/^In progress/.test(a.status)) { add(a.href); add(a.title); } });
  const p = d.tutorPlan || {};
  (Array.isArray(p.excludedCovered) ? p.excludedCovered : []).forEach((x) => { if (typeof x === 'string') add(x); else if (x) ['sectionKey', 'link', 'title', 'id'].forEach((f) => add(x[f])); });
  return c;
}
const isCovered = (t, c) => [t.sectionKey, t.link, t.title, t.id].some((v) => v && (c.has(String(v).toLowerCase()) || c.has(normKey(v))));

function currentWeekIndex(plan) {
  const weeks = Array.isArray(plan && plan.weeks) ? plan.weeks : [];
  if (!weeks.length) return -1;
  const start = plan.startDate ? Date.parse(plan.startDate + 'T00:00:00+03:00') : NaN;
  if (Number.isNaN(start)) return 0;
  return Math.max(0, Math.min(weeks.length - 1, Math.floor((Date.now() - start) / WEEK_MS)));
}

// ---------------- Rendering ----------------
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
function badge(st) { const k = st === 'Marked' ? ' marked' : st === 'Submitted' ? ' submitted' : ''; return '<span class="badge' + k + '">' + esc(st) + '</span>'; }

function renderProgress(d) {
  const plan = d.tutorPlan || {};
  const weeks = Array.isArray(plan.weeks) ? plan.weeks : [];
  const cov = coveredSet(d);
  let total = 0, done = 0;
  weeks.forEach((w) => (w.tasks || []).forEach((t) => { total++; if (isCovered(t, cov)) done++; }));
  const pct = total ? Math.round(100 * done / total) : 0;
  $('progress-ring').style.setProperty('--p', String(pct));
  $('progress-pct').textContent = pct + '%';
  const wi = currentWeekIndex(plan);
  $('progress-detail').textContent = total ? (done + ' of ' + total + ' plan tasks covered' + (wi >= 0 ? ' \u00b7 Week ' + (wi + 1) + ' of ' + weeks.length : '')) : ((d.attempts || []).length + ' practice attempts recorded');
  if (plan.targetGoal) $('career-target').textContent = plan.targetGoal;

  // Trajectory
  const curve = (Array.isArray(plan.projectionCurve) ? plan.projectionCurve : []).map((p) => ({ label: p.label || ('Week ' + p.week), v: Number(p.overall) })).filter((p) => p.v > 0);
  const box = $('trajectory');
  if (curve.length >= 2) {
    const W = 320, H = 170, L = 30, B = 28, T = 10;
    const xs = (i) => L + (i * (W - L - 10)) / (curve.length - 1);
    const ys = (v) => T + ((9 - v) * (H - T - B)) / 4.5;
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Projected overall band trajectory, illustrative estimate">';
    [5, 6, 7, 8, 9].forEach((b) => { s += '<line x1="' + L + '" x2="' + (W - 10) + '" y1="' + ys(b) + '" y2="' + ys(b) + '" stroke="#eee9ff"/><text x="4" y="' + (ys(b) + 4) + '" font-size="10" fill="#585566">' + b + '</text>'; });
    s += '<polyline fill="none" stroke="#51438c" stroke-width="3" stroke-linejoin="round" points="' + curve.map((p, i) => xs(i) + ',' + ys(Math.min(9, Math.max(4.5, p.v)))).join(' ') + '"/>';
    curve.forEach((p, i) => { s += '<circle cx="' + xs(i) + '" cy="' + ys(Math.min(9, Math.max(4.5, p.v))) + '" r="4" fill="#c99700"/>'; if (i === 0 || i === curve.length - 1 || curve.length <= 5) s += '<text x="' + xs(i) + '" y="' + (H - 8) + '" font-size="10" text-anchor="middle" fill="#585566">' + esc(p.label) + '</text>'; });
    box.innerHTML = s + '</svg>';
  } else box.innerHTML = '<p class="small">Your projected band path appears here once your tutor plan is set.</p>';

  // Latest feedback
  const fb = (d.feedback || []).slice().sort((a, b) => String(b.markedAt || '').localeCompare(String(a.markedAt || '')));
  const lf = $('latest-feedback');
  if (!fb.length) {
    const waiting = (d.submissions || []).length;
    lf.innerHTML = '<p class="small">' + (waiting ? 'Your submitted work is with Mr Hisham. Feedback is returned within 72 hours.' : 'No tutor feedback yet. Save a Speaking recording or submit Writing to get started.') + '</p>';
  } else {
    lf.innerHTML = fb.slice(0, 3).map((f) => {
      const sp = f.kind === 'speaking' || /^S[123]$/.test(f.task);
      let h = '<div class="fb-item"><p class="small"><strong>' + esc(sp ? 'Speaking' : f.kind === 'writing' ? 'Writing' : 'Tutor feedback') + '</strong>' + (f.overall != null ? ' \u00b7 Tutor estimate: band ' + esc(f.overall) : '') + '</p>';
      if (sp) h += '<ul class="small"><li>Content &amp; Flow: ' + esc(f.c1 ?? '\u2014') + '</li><li>Vocabulary: ' + esc(f.c2 ?? '\u2014') + '</li><li>Grammar: ' + esc(f.c3 ?? '\u2014') + '</li><li>Articulation: ' + esc(f.c4 ?? '\u2014') + '</li></ul>';
      if (f.comments) h += '<p class="small">' + esc(f.comments).slice(0, 600) + '</p>';
      return h + '<p class="disclaimer">Tutor estimate (not an official IELTS result).</p></div>';
    }).join('');
  }

  // Start My Journey tab
  const tl = $('plan-tasks');
  if (weeks.length && wi >= 0) {
    const w = weeks[wi] || {};
    $('plan-week-title').textContent = 'Week ' + (w.week || wi + 1) + (w.dateRange ? ' \u00b7 ' + w.dateRange : '');
    $('plan-week-focus').textContent = w.focus || '';
    const tasks = (w.tasks || []).filter((t) => !isCovered(t, cov));
    tl.innerHTML = tasks.length ? tasks.map((t) => '<li><span>' + esc(t.title || 'Plan task') + (t.estMinutes ? ' <span class="meta">(' + esc(t.estMinutes) + ' min)</span>' : '') + '</span>' + (safeHref(t.link) ? '<a class="btn small" href="' + esc(safeHref(t.link)) + '">Open</a>' : '') + '</li>').join('') : '<li class="small">All tasks for this week are covered. Great work!</li>';
    // Skill tile quick launch: next uncovered task of that skill, else the skill hub.
    ['Listening', 'Reading', 'Writing'].forEach((sk) => {
      const all = [];
      weeks.slice(wi).forEach((wk) => (wk.tasks || []).forEach((t) => all.push(t)));
      const nx = all.find((t) => String(t.skill || '').toLowerCase() === sk.toLowerCase() && !isCovered(t, cov) && safeHref(t.link));
      if (nx) { const a = $('launch-' + sk.toLowerCase()); a.href = safeHref(nx.link); a.textContent = 'Next: ' + String(nx.title || sk).slice(0, 60); }
    });
  } else { $('plan-week-title').textContent = 'Your plan'; tl.innerHTML = '<li class="small">Your tutor plan appears here once it is set. <a href="' + CLASSIC + '">Open your journey</a></li>'; }
  const al = $('assigned-list');
  const asg = d.assignments || [];
  al.innerHTML = asg.length ? asg.map((a) => '<li><span>' + esc(a.title) + '</span><span>' + badge(a.status || 'To do') + ' ' + (a.kind === 'speaking' ? '<button type="button" class="btn small" data-attach="' + esc(a.id) + '">Record</button>' : '<a class="btn small" href="' + esc(safeHref(a.href) || CLASSIC) + '">Open</a>') + '</span></li>').join('') : '<li class="small">No assigned exams right now.</li>';
  al.querySelectorAll('[data-attach]').forEach((b) => b.addEventListener('click', () => { const sel = $('pulse-assignment'); if ([...sel.options].some((o) => o.value === b.dataset.attach)) sel.value = b.dataset.attach; showTab('pulse'); $('examiner-card').scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
  // Speaking assignment dropdown
  const spk = asg.filter((a) => a.kind === 'speaking' && a.status !== 'Marked');
  const sel = $('pulse-assignment');
  sel.innerHTML = '<option value="">No assignment (free practice)</option>' + spk.map((a) => '<option value="' + esc(a.id) + '">' + esc(a.title) + '</option>').join('');
  $('pulse-assignment-label').hidden = spk.length === 0;
  if (spk.length === 1) sel.value = spk[0].id;
}

// ---------------- Speaking recorder (in tile) ----------------
let part = 'S2', pIdx = { S1: 0, S2: 0, S3: 0 };
let mr = null, chunks = [], recIv = null, recTo = null, prepIv = null, audioB64 = '', audioMime = '', recSec = 0, blobUrl = '', audioReady = false;
let audioTooLarge = false, tooLargeMsg = '', saving = false;
const fmtMS = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const curPrompt = () => { const list = PROMPTS[part]; return list[pIdx[part] % list.length]; };
function syncPromptUi() {
  const p = curPrompt();
  $('prompt-text').textContent = p.text;
  $('examiner-label').textContent = 'Examiner card \u00b7 ' + p.part;
  document.querySelectorAll('.part-btn').forEach((b) => b.setAttribute('aria-pressed', b.dataset.part === part ? 'true' : 'false'));
  const isP2 = part === 'S2';
  $('prep-btn').hidden = !isP2; $('prep-out').hidden = !isP2;
  if (!mr || mr.state !== 'recording') { $('rec-btn').textContent = '\u25cf Record (max ' + PART_LIMITS[part] / 60 + ' min)'; $('rec-out').textContent = 'Rec: 0:00 / ' + fmtMS(PART_LIMITS[part]); }
}
document.querySelectorAll('.part-btn').forEach((b) => b.addEventListener('click', () => { if (starting || finalizing || saving || (mr && mr.state === 'recording')) return; if (part !== b.dataset.part) { audioReady = false; audioB64 = ''; audioTooLarge = false; $('speak-status').textContent = 'Record a new answer for this prompt.'; syncSave(); } part = b.dataset.part; syncPromptUi(); }));
$('next-prompt').addEventListener('click', () => { if (starting || finalizing || saving || (mr && mr.state === 'recording')) return; audioReady = false; audioB64 = ''; audioTooLarge = false; $('speak-status').textContent = 'Record a new answer for this prompt.'; syncSave(); pIdx[part]++; syncPromptUi(); });
$('prep-btn').addEventListener('click', () => {
  if (prepIv) { clearInterval(prepIv); prepIv = null; $('prep-btn').textContent = 'Start 1-min prep timer'; return; }
  let left = 60; $('prep-btn').textContent = 'Stop prep timer'; $('prep-out').textContent = 'Prep: 1:00';
  prepIv = setInterval(() => { left--; $('prep-out').textContent = 'Prep: 0:' + String(Math.max(0, left)).padStart(2, '0'); if (left <= 0) { clearInterval(prepIv); prepIv = null; $('prep-btn').textContent = 'Start 1-min prep timer'; $('prep-out').textContent = 'Prep done \u2014 start speaking!'; } }, 1000);
});
// Save stays clickable at all times (a disabled button gives no feedback on iPad); it only explains what is missing.
const syncSave = () => {
  const b = $('save-btn');
  b.disabled = saving;
  const ready = audioReady && !!audioB64 && $('consent').checked && !audioTooLarge;
  b.setAttribute('aria-disabled', ready ? 'false' : 'true');
  b.classList.toggle('is-ready', ready);
  if ($('consent').checked) $('consent').closest('.consent').classList.remove('needs-tick');
};
$('consent').addEventListener('change', syncSave);
$('consent').addEventListener('input', syncSave);

function pickMime() {
  // iPadOS Safari records MP4/AAC; Chrome/Firefox record WebM/Opus. Try in order, then browser default.
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', ''];
  for (const t of types) { if (!t) return ''; try { if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t; } catch (_) {} }
  return '';
}
function normMime(m) {
  m = String(m || '').split(';')[0].trim().toLowerCase();
  // Always returns a value accepted by the Firestore rule: audioMime in ['', 'audio/webm', 'audio/ogg', 'audio/mp4'].
  if (m.includes('mp4') || m.includes('m4a') || m === 'audio/aac' || m === 'audio/x-aac') return 'audio/mp4';
  if (m.includes('ogg') || m === 'audio/opus') return 'audio/ogg';
  if (m.includes('webm')) return 'audio/webm';
  return '';
}

let starting = false, finalizing = false; // ignore double taps while the microphone permission prompt is open
$('rec-btn').addEventListener('click', async () => {
  if (mr && mr.state === 'recording') { finalizing = true; try { mr.stop(); } catch (_) { finalizing = false; } return; }
  if (starting || finalizing || saving) return;
  starting = true;
  audioB64 = ''; audioReady = false; audioTooLarge = false; tooLargeMsg = ''; $('consent').checked = false; syncSave();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ty = pickMime();
    const opts = { audioBitsPerSecond: 16000 }; if (ty) opts.mimeType = ty; // ~16 kbps reduces the risk of exceeding the submission size limit
    try { mr = new MediaRecorder(stream, opts); } catch (_) { mr = new MediaRecorder(stream); }
    chunks = []; recSec = 0;
    const limit = PART_LIMITS[part];
    $('rec-out').textContent = 'Rec: 0:00 / ' + fmtMS(limit);
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = async () => {
      finalizing = true;
      $('rec-btn').disabled = true;
      $('speak-status').textContent = 'Preparing your recording…';
      try {
      clearInterval(recIv); clearTimeout(recTo);
      stream.getTracks().forEach((t) => t.stop());
      $('rec-btn').textContent = '\u25cf Record again (max ' + PART_LIMITS[part] / 60 + ' min)';
      // Some Safari/iPadOS versions can deliver the final dataavailable just after the stop event: wait briefly for it.
      for (let i = 0; i < 10 && !chunks.some((c) => c && c.size); i++) await new Promise((r) => setTimeout(r, 50));
      const rawType = mr.mimeType || (chunks[0] && chunks[0].type) || ty || 'audio/mp4';
      const bl = new Blob(chunks, { type: rawType });
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = URL.createObjectURL(bl);
      const player = $('player'); player.src = blobUrl; try { player.load(); } catch (_) {} // iPad Safari needs load() to pick up a new blob source
      player.hidden = false;
      audioMime = normMime(rawType);
      const dl = $('dl-link'); dl.href = blobUrl; dl.download = 'my-speaking-practice.' + (audioMime === 'audio/mp4' ? 'm4a' : audioMime === 'audio/ogg' ? 'ogg' : 'webm'); dl.hidden = false;
      $('listen-label').hidden = false;
      const b64 = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result || '').split(',')[1] || ''); fr.onerror = () => res(''); fr.readAsDataURL(bl); });
      audioTooLarge = false; tooLargeMsg = '';
      if (!b64) { audioB64 = ''; audioReady = false; $('speak-status').textContent = 'No audio was captured. Please record again.'; }
      else if (b64.length > 900000) {
        audioB64 = ''; audioReady = false; audioTooLarge = true;
        const kb = Math.round(b64.length * 3 / 4 / 1024);
        tooLargeMsg = 'This recording is ' + kb + ' KB (' + fmtMS(recSec) + ' long), over the 650 KB recording size limit. Tap Download local copy to keep it, or record a shorter take (~60–90 seconds).';
        $('speak-status').textContent = tooLargeMsg;
      }
      else if (!audioMime) { audioB64 = ''; audioReady = false; $('speak-status').textContent = 'This audio format is not supported for review. Download a copy, or use another browser.'; }
      else { audioB64 = b64; audioReady = true; $('speak-status').textContent = 'Recording ready. Listen back, tick the consent box, then Submit for review & marking.'; }
      syncSave();
      } catch (_) { audioB64 = ''; audioReady = false; $('speak-status').textContent = 'Could not prepare this take. Please record again.'; }
      finally { finalizing = false; $('rec-btn').disabled = false; syncSave(); }
    };
    // No timeslice: on iPadOS Safari mr.start(1000) can produce fragmented MP4 chunks. One final chunk is requested on stop().
    mr.onerror = () => { try { if (mr.state === 'recording') mr.stop(); } catch (_) {} };
    mr.start();
    // A new take replaces the previous one: the old audio must not stay savable while recording or if this take fails.
    audioB64 = ''; audioReady = false; audioTooLarge = false; tooLargeMsg = ''; syncSave();
    $('rec-btn').textContent = '\u25a0 Stop recording';
    recIv = setInterval(() => { recSec++; $('rec-out').textContent = 'Rec: ' + fmtMS(recSec) + ' / ' + fmtMS(limit); }, 1000);
    recTo = setTimeout(() => { if (mr && mr.state === 'recording') { finalizing = true; mr.stop(); } }, limit * 1000);
  } catch (_) { $('speak-status').textContent = 'Microphone permission was not granted or recording is unavailable in this browser.'; }
  finally { starting = false; }
});

$('save-btn').addEventListener('click', async () => {
  const st = $('speak-status');
  if (saving) return;
  if (starting || finalizing || (mr && mr.state === 'recording')) { st.textContent = 'Please stop the recording first, then listen back and tap Submit for review & marking.'; return; }
  const consentLabel = $('consent').closest('.consent');
  if (audioTooLarge) { st.textContent = tooLargeMsg; return; }
  if (!audioB64 || !audioReady) { st.textContent = 'Please record your answer first, then tick the consent box and tap Submit for review & marking.'; return; }
  if (!$('consent').checked) {
    st.textContent = 'Please tick the consent box (the box above this button) before saving.';
    consentLabel.classList.add('needs-tick');
    try { $('consent').focus({ preventScroll: true }); } catch (_) { $('consent').focus(); }
    consentLabel.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }
  consentLabel.classList.remove('needs-tick');
  if (PREVIEW) { st.textContent = 'Preview mode: nothing is saved. Sign in on pacetoielts.com to save recordings.'; return; }
  if (!currentUser || !customHome) { st.textContent = 'Please sign in with your Gmail to save your recording.'; return; }
  const user = currentUser, db = getFirestore(getApp()), now = Date.now();
  saving = true; $('save-btn').disabled = true; st.textContent = 'Submitting your recording for review\u2026';
  try {
    const partNo = { S1: 1, S2: 2, S3: 3 }[part] || 2;
    const base = user.uid + '_w' + weekNo(now) + '_speaking_p' + partNo;
    const takeIds = [base, base + '_1', base + '_2']; // 3 takes per part per week, matching live rules suffix (_[12])?
    const used = new Set(); let listed = false;
    try { const mine = await getDocs(query(collection(db, 'submissions'), where('uid', '==', user.uid))); mine.docs.forEach((d) => used.add(d.id)); listed = true; }
    catch (_) { try { for (const id of takeIds) { const s = await getDoc(doc(db, 'submissions', id)); if (s.exists()) used.add(id); } listed = true; } catch (_) {} }
    // Live rules accept only the weekly id {uid}_w{week}_speaking; the staged (per-part) rules also accept {uid}_w{week}_speaking_p1|p2|p3(_1|_2).
    // Try free per-part takes first, then fall back to the weekly id, so saving works whichever rules version is live.
    const weeklyId = user.uid + '_w' + weekNo(now) + '_speaking';
    const candidates = (listed ? takeIds.filter((id) => !used.has(id)) : [base]).concat(listed && used.has(weeklyId) ? [] : [weeklyId]);
    const targetId = candidates[0];
    if (!targetId) { st.textContent = 'No available review slot for Part ' + partNo + ' this week (next weekly slot opens ' + nextWeekDate(now) + '). Your recording is safe on this device: use Download local copy.'; return; }
    const sel = $('pulse-assignment');
    const chosen = !$('pulse-assignment-label').hidden && sel.value && sel.value.length <= 40 ? sel.value : '';
    const tk = (await user.getIdTokenResult()).claims;
    const textVal = $('notes').value.trim().slice(0, 4000);
    const p = curPrompt();
    const payload = {
      uid: user.uid, name: typeof tk.name === 'string' ? tk.name : '', assignmentId: chosen, kind: 'speaking', task: part,
      prompt: (p.part + ': ' + p.text).slice(0, 2000), text: textVal, words: (textVal.match(/\S+/g) || []).length,
      timeSec: Math.min(36000, Math.max(1, recSec)), audio: audioB64, audioMime, link: '', createdAt: serverTimestamp()
    };
    let savedId = '';
    let lastErr = null;
    for (const cid of candidates) {
      try { await setDoc(doc(db, 'submissions', cid), payload); savedId = cid; break; }
      catch (e) { lastErr = e; if (!(e && e.code === 'permission-denied')) throw e; }
    }
    if (!savedId) throw lastErr || Object.assign(new Error('refused'), { code: 'permission-denied' });
    st.textContent = 'Submitted for review and marking (Part ' + partNo + (takeIds.includes(savedId) ? ', take ' + (takeIds.indexOf(savedId) + 1) + ' of 3 this week' : '') + '). Feedback is returned within 72 hours.';
    audioReady = false; audioB64 = ''; $('consent').checked = false;
  } catch (e) {
    const code = e && e.code ? ' [' + e.code + ']' : '';
    st.textContent = ((e && e.code === 'permission-denied') ? 'Your recording could not be submitted. Your tutor may need to enable an available review slot. Download a copy before leaving this page and contact your tutor.' : 'Could not save right now. Please check your connection and try again.') + code;
  } finally { saving = false; $('save-btn').disabled = false; syncSave(); }
});
syncPromptUi();

// ---------------- Session tracking (device type + time on page) ----------------
function deviceType() {
  const ua = navigator.userAgent || '';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/iPhone|iPod/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return 'Android';
  return 'Desktop';
}
function startSessionTracking(user) {
  // Writes users/{uid}/pulseSessions. Current live rules do not allow this path, so writes fail silently and never disturb the session.
  // TODO: needs a rules change (owner create/update own session doc, tutor read) before data is stored.
  try {
    const db = getFirestore(getApp());
    const started = Date.now();
    let ref = null, activeMs = 0, lastTick = Date.now(), visible = document.visibilityState !== 'hidden';
    const accrue = () => { const n = Date.now(); if (visible) activeMs += n - lastTick; lastTick = n; };
    addDoc(collection(db, 'users', user.uid, 'pulseSessions'), { deviceType: deviceType(), startedAt: serverTimestamp(), lastActiveAt: serverTimestamp(), durationSeconds: 0, page: 'pulse.html' })
      .then((r) => { ref = r; }).catch(() => { ref = null; });
    const push = () => { accrue(); if (ref) updateDoc(ref, { lastActiveAt: serverTimestamp(), durationSeconds: Math.round(activeMs / 1000) }).catch(() => {}); };
    setInterval(push, 30000);
    document.addEventListener('visibilitychange', () => { accrue(); visible = document.visibilityState !== 'hidden'; lastTick = Date.now(); push(); });
    window.addEventListener('pagehide', push);
    } catch (_) {}
}

// ---------------- Boot ----------------
async function boot() {
  if (PREVIEW) { showApp(true); renderProgress(PREVIEW_DATA); return; }
  let tries = 0;
  while (!getApps().length && tries++ < 50) await new Promise((r) => setTimeout(r, 100));
  if (!getApps().length) { gate('<h2>Sign in to continue</h2><p>Sign in with your Gmail to open your personal IELTS Pulse.</p>'); return; }
  onAuthStateChanged(getAuth(getApp()), async (user) => {
    currentUser = user; customHome = false;
    if (!user) { $('pulse-app').hidden = true; gate('<h2>Welcome</h2><p>Sign in with your Gmail to open your personal IELTS Pulse.</p><button class="btn gold gbtn" data-login>Continue with Google</button>'); return; }
    gate('<p>Opening your personal IELTS Pulse&hellip;</p>');
    let plan = null;
    try { const s = await getDoc(doc(getFirestore(getApp()), 'users', user.uid, 'plan', 'tutor')); plan = s.exists() ? s.data() : null; } catch (_) { plan = null; }
    if (!plan || plan.customHome !== true) {
      $('pulse-app').hidden = true;
      gate('<h2>This personal page is not enabled for your account</h2><p>You can continue from your student journey.</p><p><a class="btn gold" href="journey.html?view=dashboard">Go to My Journey</a></p>');
      return;
    }
    customHome = true;
    showApp(false);
    startSessionTracking(user);
    try { renderProgress(await loadOwnData(user)); } catch (_) { renderProgress({ tutorPlan: plan, attempts: [], scores: {}, submissions: [], feedback: [], assignments: [] }); }
  });
}
boot();
