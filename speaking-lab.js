// Pace to IELTS — Inline Speaking Lab Recorder (client-side size cap for Firestore document limits, 72-hour lab feedback)
import { getApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, getDocs, collection, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const PROMPTS = [
  { id: 'S2-LAW1', task: 'S2', part: 'Part 2 Cue Card (Law & Policy)', text: 'Describe a law or public regulation in your country that you believe has had a positive impact. You should say: what the law is, why it was introduced, how it affects daily life, and explain why you consider it effective.' },
  { id: 'S2-ACAD1', task: 'S2', part: 'Part 2 Cue Card (Academic Study)', text: 'Describe an academic subject or legal/policy topic you would like to research at postgraduate level. You should say: what the topic is, how you first became interested in it, what methods you would use to study it, and explain why it matters today.' },
  { id: 'S2-CITY1', task: 'S2', part: 'Part 2 Cue Card (Urban Life)', text: 'Describe a public space or city improvement that made a neighbourhood more liveable. You should say: where it is, what changed, how residents use it, and explain why urban design matters for wellbeing.' },
  { id: 'S1-WORK', task: 'S1', part: 'Part 1 (Work, Study & Goals)', text: '1. Are you currently working or studying? 2. What is the most intellectually demanding part of your field? 3. Why do you want to study or work internationally in the future?' },
  { id: 'S3-AI', task: 'S3', part: 'Part 3 (Algorithmic Evidence & Justice)', text: '1. Should courts rely on artificial intelligence tools when assessing risk or reviewing evidence? 2. How can legal systems balance commercial trade secrets with a defendant’s right to transparency? 3. Will automation replace or reshape legal professions over the next twenty years?' },
  { id: 'S3-ENV', task: 'S3', part: 'Part 3 (International Treaties & Environment)', text: '1. Why do some international environmental treaties succeed while others stall? 2. Should wealthier nations bear greater financial responsibility for climate adaptation? 3. How effective are public education campaigns compared with strict legislation?' }
];

const WEEK_MS = 6048e5, WEEK0 = 2484e5;
const weekNo = ms => Math.floor((ms - WEEK0) / WEEK_MS);
const subId = (uid, now) => uid + '_w' + weekNo(now) + '_speaking';
const normMime = m => { m = String(m || '').split(';')[0].trim().toLowerCase(); if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'audio/mp4'; if (m.includes('ogg') || m === 'audio/opus') return 'audio/ogg'; if (m.includes('webm')) return 'audio/webm'; return ''; };
const nextWeekDate = now => new Date(WEEK0 + (weekNo(now) + 1) * WEEK_MS).toLocaleDateString('en-GB', { timeZone: 'Asia/Riyadh', weekday: 'long', day: 'numeric', month: 'long' });

const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = String(x); return e; };

function buildSpeakingLab() {
  if (document.getElementById('speaking-lab')) return;
  const host = document.querySelector('main .wrap.content') || document.querySelector('main');
  if (!host) return;

  const sec = mk('section', 'card');
  sec.id = 'speaking-lab';
  sec.style.border = '2px solid var(--gold, #c99700)';
  sec.style.marginBottom = '20px';

  sec.append(
    mk('p', 'kicker', 'SPEAKING LAB · IELTS PARTS 1–3 · 72-HOUR TUTOR ANALYSIS'),
    mk('h2', null, 'Read, Record & Submit to the Speaking Lab'),
    mk('p', null, 'Full IELTS Speaking mock practice in five steps: prompt → record → listen back → submit → receive your feedback. Part 1 and Part 3: record up to 5 minutes. Part 2: use the 1-minute prep timer, then talk for up to 2 minutes. Always listen back before you submit. Signed-in students can submit recordings for lab analysis returned within 72 hours.')
  );

  const selLabel = mk('label', null, 'Select prompt: ');
  const sel = mk('select');
  sel.style.maxWidth = '100%';
  sel.style.marginBottom = '10px';
  PROMPTS.forEach((p, idx) => {
    const o = mk('option', null, p.part + ' — ' + p.id);
    o.value = String(idx);
    sel.append(o);
  });
  selLabel.append(sel);

  // Attach this recording to an assigned Speaking task so the assignment shows Submitted (not stuck at To do).
  const asgLabel = mk('label', null, 'Attach to assigned Speaking task: ');
  asgLabel.id = 'speaking-lab-assignment-label';
  const asgSel = mk('select');
  asgSel.id = 'speaking-lab-assignment';
  asgSel.style.maxWidth = '100%';
  asgSel.append(mk('option', null, 'No assignment (free practice)'));
  asgSel.options[0].value = '';
  asgLabel.append(asgSel);
  asgLabel.hidden = true;
  let speakingAssignments = []; // declared here: assigning to an undeclared name throws ReferenceError in an ES module
  window.PTI_LOAD_SPEAKING_ASSIGNMENTS = async function (user) {
    if (!user || !getApps().length) { asgLabel.hidden = true; return; }
    try {
      const db = getFirestore(getApp());
      const mem = await getDoc(doc(db, 'members', user.uid)).catch(() => null);
      const classId = mem && typeof mem.exists === 'function' && mem.exists() ? (mem.data().classId || '') : '';
      const qs = [
        getDocs(query(collection(db, 'assignments'), where('studentUid', '==', user.uid))).catch(() => ({ docs: [] })),
        getDocs(query(collection(db, 'assignments'), where('classId', '==', 'all'))).catch(() => ({ docs: [] }))
      ];
      if (classId && classId !== 'all') qs.push(getDocs(query(collection(db, 'assignments'), where('classId', '==', classId))).catch(() => ({ docs: [] })));
      const em = String(user.email || '').toLowerCase();
      if (em && user.emailVerified) qs.push(getDocs(query(collection(db, 'assignments'), where('studentEmail', '==', em))).catch(() => ({ docs: [] })));
      const snaps = await Promise.all(qs);
      const map = new Map();
      snaps.forEach(sn => (sn.docs || []).forEach(d => { const x = d.data() || {}; if (x.kind === 'speaking') map.set(d.id, { id: d.id, title: x.title || 'Speaking assignment', task: x.task || '' }); }));
      speakingAssignments = Array.from(map.values()).filter(a => a.id.length <= 40);
      while (asgSel.options.length > 1) asgSel.remove(1);
      speakingAssignments.forEach(a => { const o = mk('option', null, a.title); o.value = a.id; asgSel.append(o); });
      const wanted = new URLSearchParams(location.search).get('assignment');
      if (wanted && speakingAssignments.some(a => a.id === wanted)) asgSel.value = wanted;
      else if (speakingAssignments.length === 1) asgSel.value = speakingAssignments[0].id;
      asgLabel.hidden = speakingAssignments.length === 0;
    } catch (_) { asgLabel.hidden = true; }
  }

  const promptBox = mk('div', 'card');
  promptBox.style.background = 'rgba(0,0,0,0.03)';
  const promptText = mk('p', 'prompt', PROMPTS[0].text);
  promptBox.append(promptText);
  const syncPartUi = () => {
    promptText.textContent = PROMPTS[Number(sel.value)].text;
    if (!mr || mr.state !== 'recording') {
      recBtn.textContent = recLabel();
      recOut.textContent = 'Rec: 0:00 / ' + fmtMS(limitOf());
    }
    const isP2 = partOf() === 'S2';
    prepBtn.hidden = !isP2; prepOut.hidden = !isP2;
  };
  let selectedPromptIndex = sel.value;
  sel.onchange = () => { if (starting || finalizing || submitting || (mr && mr.state === 'recording')) { sel.value = selectedPromptIndex; return; } selectedPromptIndex = sel.value; audioReady = false; audioB64 = ''; audioTooLarge = false; statusMsg.textContent = 'Record a new answer for this prompt.'; syncSubmit(); syncPartUi(); };

  const timerBar = mk('div');
  timerBar.style.display = 'flex';
  timerBar.style.flexWrap = 'wrap';
  timerBar.style.gap = '8px';
  timerBar.style.alignItems = 'center';
  timerBar.style.margin = '10px 0';

  const PART_LIMITS = { S1: 300, S2: 120, S3: 300 };
  const partOf = () => (PROMPTS[Number(sel.value)] || PROMPTS[0]).task;
  const limitOf = () => PART_LIMITS[partOf()] || 120;
  const fmtMS = (sec) => Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  const recLabel = () => '● Record (max ' + Math.round(limitOf() / 60) + ' min)';
  const prepBtn = mk('button', 'btn', 'Start 1-min prep timer');
  const prepOut = mk('span', 'meta', 'Prep: 1:00');
  const recOut = mk('span', 'meta', 'Rec: 0:00 / 2:00');
  let prepIv = null;
  prepBtn.onclick = () => {
    if (prepIv) { clearInterval(prepIv); prepIv = null; prepBtn.textContent = 'Start 1-min prep timer'; return; }
    let left = 60;
    prepBtn.textContent = 'Stop prep timer';
    prepOut.textContent = 'Prep: 1:00';
    prepIv = setInterval(() => {
      left--;
      prepOut.textContent = 'Prep: 0:' + String(Math.max(0, left)).padStart(2, '0');
      if (left <= 0) { clearInterval(prepIv); prepIv = null; prepBtn.textContent = 'Start 1-min prep timer'; prepOut.textContent = 'Prep done — start speaking!'; }
    }, 1000);
  };
  timerBar.append(prepBtn, prepOut, recOut);

  const ctrlBar = mk('div');
  ctrlBar.style.display = 'flex';
  ctrlBar.style.flexWrap = 'wrap';
  ctrlBar.style.gap = '8px';
  ctrlBar.style.alignItems = 'center';
  ctrlBar.style.margin = '10px 0';

  const recBtn = mk('button', 'btn gold', '● Record (max 2 min)');
  const dlLink = mk('a', 'btn', 'Download local copy');
  dlLink.hidden = true;
  const player = mk('audio');
  player.controls = true;
  player.style.display = 'block';
  player.style.margin = '10px 0';
  player.style.maxWidth = '100%';
  player.setAttribute('aria-label', 'Listen back to your recording');
  const listenLabel = mk('p', 'meta', 'Step 3 · Listen back to your recording before you submit:');
  listenLabel.hidden = true;

  const notes = mk('textarea');
  notes.rows = 3;
  notes.maxLength = 4000;
  notes.placeholder = 'Optional self-notes or key vocabulary you used...';
  notes.style.width = '100%';

  const consentWrap = mk('label', 'speaking-consent');
  consentWrap.style.display = 'flex';
  consentWrap.style.gap = '12px';
  consentWrap.style.alignItems = 'center';
  consentWrap.style.minHeight = '48px';
  consentWrap.style.padding = '10px 12px';
  consentWrap.style.border = '1px solid #d8d3c8';
  consentWrap.style.borderRadius = '10px';
  consentWrap.style.background = '#fff';
  consentWrap.style.cursor = 'pointer';
  consentWrap.style.touchAction = 'manipulation';
  consentWrap.style.margin = '10px 0';
  consentWrap.style.fontSize = '0.92rem';
  const consentBox = mk('input');
  consentBox.type = 'checkbox';
  consentBox.id = 'speaking-lab-consent';
  consentBox.style.width = '24px';
  consentBox.style.height = '24px';
  consentBox.style.minWidth = '24px';
  consentBox.style.flexShrink = '0';
  consentBox.style.margin = '0';
  consentBox.style.accentColor = '#413b72';
  consentWrap.append(consentBox, mk('span', null, 'I agree that my tutor can listen to this recording and provide IELTS marking and feedback.'));
  const retentionNote = mk('p', 'disclaimer', 'Privacy: your recording is stored only so Mr Hisham can analyse it and return feedback. It is kept for tutor marking only. There is no automatic deletion schedule yet, so it stays until it is deleted; you can ask for it to be deleted at any time, including sooner, via the Privacy page contact or by asking your tutor. Local practice recordings never leave your device unless you submit them.');
  const feedbackTarget = mk('p', 'disclaimer speaking-feedback-target');
  feedbackTarget.id = 'speaking-feedback-target';
  feedbackTarget.hidden = true;

  const submitBtn = mk('button', 'btn gold', 'Submit for review & marking');
  submitBtn.type = 'button';
  submitBtn.id = 'speaking-lab-submit';
  // Submit stays clickable (a disabled button gives no feedback on iPad); the click handler explains what is missing.
  let audioReady = false, audioTooLarge = false, tooLargeMsg = '', submitting = false;
  const syncSubmit = () => {
    submitBtn.disabled = submitting;
    submitBtn.setAttribute('aria-disabled', (audioReady && consentBox.checked) ? 'false' : 'true');
    if (consentBox.checked) consentWrap.style.borderColor = '#d8d3c8';
  };
  const onConsent = () => {
    syncSubmit();
    if (audioReady && !consentBox.checked) statusMsg.textContent = 'Tick the consent box above to enable submission to the Speaking Lab.';
  };
  consentBox.onchange = onConsent;
  consentBox.oninput = onConsent;
  syncSubmit(); // set aria-disabled="true" from the start (no recording yet)
  const fmtTarget = ms => new Date(ms).toLocaleString('en-GB', { timeZone: 'Asia/Riyadh', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' (Riyadh time)';
  const statusMsg = mk('p', 'disclaimer', 'Record your response above, listen back, then submit for lab analysis.');

  let mr = null, chunks = [], recIv = null, recTo = null, audioB64 = '', audioMime = '', recSec = 0, blobUrl = '';
  syncPartUi();

  let starting = false, finalizing = false; // ignore double taps while the microphone permission prompt is open
  recBtn.onclick = async () => {
    if (mr && mr.state === 'recording') { finalizing = true; try { mr.stop(); } catch (_) { finalizing = false; } return; }
    if (starting || finalizing || submitting) return;
    starting = true;
    audioB64 = ''; audioReady = false; audioTooLarge = false; tooLargeMsg = ''; consentBox.checked = false; syncSubmit();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const types = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];
      const ty = types.find(x => window.MediaRecorder && MediaRecorder.isTypeSupported(x)) || '';
      const opts = { audioBitsPerSecond: 16000 };
      if (ty) opts.mimeType = ty;
      try { mr = new MediaRecorder(stream, opts); }
      catch (_) { try { mr = ty ? new MediaRecorder(stream, { mimeType: ty }) : new MediaRecorder(stream); } catch (_) { mr = new MediaRecorder(stream); } }
      chunks = [];
      recSec = 0;
      const limit = limitOf();
        recOut.textContent = 'Rec: 0:00 / ' + fmtMS(limit);
      mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = async () => {
        finalizing = true;
        recBtn.disabled = true;
        statusMsg.textContent = 'Preparing your recording…';
        try {
        clearInterval(recIv); clearTimeout(recTo);
        stream.getTracks().forEach(t => t.stop());
        recBtn.textContent = '● Record again (max ' + Math.round(limitOf() / 60) + ' min)';
        // Some Safari/iPadOS versions can deliver the final dataavailable just after the stop event: wait briefly for it.
        for (let i = 0; i < 10 && !chunks.some(c => c && c.size); i++) await new Promise(r => setTimeout(r, 50));
        const rawType = mr.mimeType || (chunks[0] && chunks[0].type) || ty || '';
        const bl = new Blob(chunks, { type: rawType || undefined });
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        blobUrl = URL.createObjectURL(bl);
        player.src = blobUrl;
        try { player.load(); } catch (_) {} // iPad Safari needs load() to pick up a new blob source
        audioMime = normMime(rawType);
        const ext = audioMime === 'audio/ogg' ? 'ogg' : audioMime === 'audio/mp4' ? 'm4a' : 'webm';
        dlLink.href = blobUrl;
        dlLink.download = 'speaking-lab-practice.' + ext;
        dlLink.hidden = false;
        const b64 = await new Promise(resolve => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result || '').split(',')[1] || '');
          fr.onerror = () => resolve('');
          fr.readAsDataURL(bl);
        });
        listenLabel.hidden = false;
        audioTooLarge = false; tooLargeMsg = '';
        if (!b64 || b64.length > 900000) {
          audioB64 = '';
          audioReady = false;
          syncSubmit();
          if (b64) {
            audioTooLarge = true;
            tooLargeMsg = 'This recording is ' + Math.round(b64.length * 3 / 4 / 1024) + ' KB (' + fmtMS(recSec) + ' long), over the 650 KB recording size limit. Tap Download local copy to keep it, or record a shorter take (~60–90 seconds).';
          }
          statusMsg.textContent = b64 ? tooLargeMsg : 'No audio was captured. Please record again.';
        } else if (!audioMime) {
          audioB64 = ''; audioReady = false;
          statusMsg.textContent = 'This audio format is not supported for review. Download a copy, or use another browser.';
          syncSubmit();
        } else {
          audioB64 = b64;
          audioReady = true;
          syncSubmit();
          statusMsg.textContent = 'Recording ready (' + Math.round(b64.length / 1365) + ' KB). Step 3: listen back below, then re-record or submit for 72-hour lab feedback.';
        }
        } catch (_) { audioB64 = ''; audioReady = false; statusMsg.textContent = 'Could not prepare this take. Please record again.'; }
        finally { finalizing = false; recBtn.disabled = false; syncSubmit(); }
      };
      mr.onerror = () => { try { if (mr.state === 'recording') mr.stop(); } catch (_) {} };
      mr.start();
      // A new take replaces the previous one: the old audio must not stay submittable while recording or if this take fails.
      audioB64 = ''; audioReady = false; audioTooLarge = false; tooLargeMsg = ''; syncSubmit();
      recBtn.textContent = '■ Stop recording';
      recIv = setInterval(() => {
        recSec++;
        recOut.textContent = 'Rec: ' + fmtMS(recSec) + ' / ' + fmtMS(limit);
      }, 1000);
      recTo = setTimeout(() => { if (mr && mr.state === 'recording') { finalizing = true; mr.stop(); } }, limit * 1000);
    } catch (_) {
      statusMsg.textContent = 'Microphone permission was not granted or is unavailable on this browser. You can still practise aloud or use My Homework.';
    } finally { starting = false; }
  };

  submitBtn.onclick = async () => {
    if (submitting) return;
    if (starting || finalizing || (mr && mr.state === 'recording')) { statusMsg.textContent = 'Please stop the recording first, then listen back and submit.'; return; }
    if (audioTooLarge) { statusMsg.textContent = tooLargeMsg; return; }
    if (!audioB64 || !audioReady) { statusMsg.textContent = 'Please record your answer first.'; return; }
    if (!consentBox.checked) {
      statusMsg.textContent = 'Please tick the consent box above before submitting your recording.';
      consentWrap.style.borderColor = '#b3261e';
      try { consentBox.focus({ preventScroll: true }); } catch (_) { consentBox.focus(); }
      syncSubmit(); return;
    }
    if (!getApps().length) { statusMsg.textContent = 'Please sign in with Google at the top of the page to submit to the Speaking Lab.'; return; }
    const auth = getAuth(getApp());
    const user = auth.currentUser;
    if (!user) { statusMsg.textContent = 'Please sign in with Google to submit your recording to Mr Hisham’s Speaking Lab.'; return; }
    const db = getFirestore(getApp());
    const now = Date.now();
    submitting = true;
    submitBtn.disabled = true;
    statusMsg.textContent = 'Submitting your recording for review…';
    try {
      // Per-part Speaking documents: {uid}_w{week}_speaking_p1|p2|p3, with a short session suffix for repeat
      // practices (takes _1, _2) of the same part in the same week. Requires the staged Firestore rules update (security-staged/).
      const partNo = ({ S1: 1, S2: 2, S3: 3 })[(PROMPTS[Number(sel.value)] || PROMPTS[0]).task] || 2;
      const partBase = subId(user.uid, now) + '_p' + partNo;
      // Up to 3 takes per part per week, matching the staged rule suffix (_[1-2])?: take 1 = base id, take 2 = base_1, take 3 = base_2.
      const takeIds = [partBase, partBase + '_1', partBase + '_2'];
      const used = new Set();
      let listed = false;
      try {
        const mine = await getDocs(query(collection(db, 'submissions'), where('uid', '==', user.uid)));
        mine.docs.forEach(d => used.add(d.id));
        listed = true;
      } catch (_) {
        // listing unavailable: probe each take id directly (own documents are readable)
        try {
          for (const id of takeIds) { const snap = await getDoc(doc(db, 'submissions', id)); if (snap.exists()) used.add(id); }
          listed = true;
        } catch (_) { listed = false; }
      }
      // Live rules accept only the weekly id {uid}_w{week}_speaking; staged rules also accept per-part ids.
      // Try free per-part takes first, then fall back to the weekly id, so submitting works whichever rules version is live.
      const weeklyId = subId(user.uid, now);
      const candidates = (listed ? takeIds.filter(id => !used.has(id)) : [partBase]).concat(listed && used.has(weeklyId) ? [] : [weeklyId]);
      const targetId = candidates[0];
      if (!targetId) {
        submitting = false;
        syncSubmit();
        statusMsg.textContent = 'No available review slot for Part ' + partNo + ' this week (next weekly slot opens ' + nextWeekDate(now) + '). Your recording is safe on this device: use Download local copy to keep this take or send it to Mr Hisham.';
        return;
      }
      const chosenAssignment = asgSel && !asgLabel.hidden ? String(asgSel.value || '') : '';
      const p = PROMPTS[Number(sel.value)] || PROMPTS[0];
      const tk = (await user.getIdTokenResult()).claims;
      const textVal = notes.value.trim().slice(0, 4000);
      const words = (textVal.match(/\S+/g) || []).length;
      const payload = {
        uid: user.uid,
        name: typeof tk.name === 'string' ? tk.name : '',
        assignmentId: chosenAssignment,
        kind: 'speaking',
        task: p.task,
        prompt: (p.part + ': ' + p.text).slice(0, 2000),
        text: textVal,
        words,
        timeSec: Math.min(36000, Math.max(1, recSec)),
        audio: audioB64,
        audioMime,
        link: '',
        createdAt: serverTimestamp()
      };
      let savedId = '';
      let lastErr = null;
      for (const cid of candidates) {
        try { await setDoc(doc(db, 'submissions', cid), payload); savedId = cid; break; }
        catch (e) { lastErr = e; if (!(e && e.code === 'permission-denied')) throw e; }
      }
      if (!savedId) throw lastErr || Object.assign(new Error('refused'), { code: 'permission-denied' });
      const targetMs = Date.now() + 72 * 3600 * 1000;
      const takeNo = takeIds.indexOf(savedId) + 1;
      statusMsg.textContent = 'Submitted for review and marking (Part ' + partNo + (takeNo ? ', take ' + takeNo + ' of 3 this week' : '') + ') — feedback returned within 72 hours. You can keep recording locally for extra fluency practice.';
      feedbackTarget.textContent = '72-hour feedback target: by ' + fmtTarget(targetMs) + '.';
      feedbackTarget.hidden = false;
      audioReady = false;
      audioB64 = '';
      consentBox.checked = false;
      submitting = false;
      syncSubmit();
    } catch (e) {
      submitting = false;
      syncSubmit(); // never leave Submit stuck disabled after a refused or failed submission
      const codeSuffix = (e && e.code ? ' [' + e.code + ']' : '');
      statusMsg.textContent = ((e && e.code === 'permission-denied')
        ? 'This Speaking submission could not be saved. This may happen if all 3 takes for this part are already used this week (next weekly slot opens ' + nextWeekDate(now) + '), or if per-part Speaking saving is not enabled on the site yet. Your recording is safe on this device: use Download local copy to keep this take or send it to Mr Hisham.'
        : 'Could not submit right now. Please check your connection and try again.') + codeSuffix;
    }
  };

  ctrlBar.append(recBtn, dlLink);
  sec.append(selLabel, asgLabel, promptBox, timerBar, ctrlBar, listenLabel, player, notes, consentWrap, submitBtn, retentionNote, statusMsg, feedbackTarget);
  host.prepend(sec);
}

function tryMount() {
  // auth.js replaces main.innerHTML asynchronously after Google sign-in.
  // Never mount into the sign-in placeholder: that DOM will be discarded.
  const main = document.querySelector('main');
  if (!main || main.hasAttribute('data-gated')) return false;
  if (!document.getElementById('speaking-lab')) {
    buildSpeakingLab();
    const user = getApps().length ? getAuth(getApp()).currentUser : null;
    if (user && window.PTI_LOAD_SPEAKING_ASSIGNMENTS) {
      window.PTI_LOAD_SPEAKING_ASSIGNMENTS(user);
    }
  }
  return !!document.getElementById('speaking-lab');
}

// Listen on document: auth.js emits these non-bubbling events there.
// Wait for the actual content-loaded event instead of guessing a network delay.
document.addEventListener('iyp-content', tryMount);
document.addEventListener('iyp-auth', tryMount);
if (!tryMount()) {
  const obs = new MutationObserver(() => { if (tryMount()) obs.disconnect(); });
  obs.observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['data-gated']
  });
}
if (getApps().length) {
  onAuthStateChanged(getAuth(getApp()), () => tryMount());
}
