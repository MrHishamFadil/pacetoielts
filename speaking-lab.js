// Pace to IELTS — Inline Speaking Lab Recorder (Spark-plan / SAR 0 compatible, 72-hour lab feedback)
import { getApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, setDoc, getDocs, collection, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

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
    mk('p', 'kicker', 'SPEAKING LAB · 72-HOUR TUTOR ANALYSIS'),
    mk('h2', null, 'Read, Record & Submit to the Speaking Lab'),
    mk('p', null, 'Choose an IELTS prompt below, use the optional 1-minute prep timer, and record up to 2 minutes right in your browser. Unlimited local recording and playback is always open; signed-in students can submit one recording per week for full lab analysis returned within 72 hours.')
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

  const promptBox = mk('div', 'card');
  promptBox.style.background = 'rgba(0,0,0,0.03)';
  const promptText = mk('p', 'prompt', PROMPTS[0].text);
  promptBox.append(promptText);
  sel.onchange = () => { promptText.textContent = PROMPTS[Number(sel.value)].text; };

  const timerBar = mk('div');
  timerBar.style.display = 'flex';
  timerBar.style.flexWrap = 'wrap';
  timerBar.style.gap = '8px';
  timerBar.style.alignItems = 'center';
  timerBar.style.margin = '10px 0';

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

  const notes = mk('textarea');
  notes.rows = 3;
  notes.maxLength = 4000;
  notes.placeholder = 'Optional self-notes or key vocabulary you used...';
  notes.style.width = '100%';

  const consentWrap = mk('label', 'speaking-consent');
  consentWrap.style.display = 'flex';
  consentWrap.style.gap = '8px';
  consentWrap.style.alignItems = 'flex-start';
  consentWrap.style.margin = '10px 0';
  consentWrap.style.fontSize = '0.92rem';
  const consentBox = mk('input');
  consentBox.type = 'checkbox';
  consentBox.id = 'speaking-lab-consent';
  consentBox.style.marginTop = '3px';
  consentWrap.append(consentBox, mk('span', null, 'I consent to Mr Hisham reviewing my audio recording for IELTS feedback; recordings can be removed anytime via Privacy or Admin'));
  const retentionNote = mk('p', 'disclaimer', 'Privacy: your recording is stored only so Mr Hisham can analyse it and return feedback. It is kept no longer than needed for that feedback, and you can ask for it to be deleted at any time via the Privacy page or by asking Mr Hisham (Admin). Local practice recordings never leave your device unless you submit them.');
  const feedbackTarget = mk('p', 'disclaimer speaking-feedback-target');
  feedbackTarget.id = 'speaking-feedback-target';
  feedbackTarget.hidden = true;

  const submitBtn = mk('button', 'btn gold', 'Submit to Speaking Lab (72h feedback)');
  submitBtn.id = 'speaking-lab-submit';
  submitBtn.disabled = true;
  let audioReady = false;
  const syncSubmit = () => { submitBtn.disabled = !(audioReady && consentBox.checked); };
  consentBox.onchange = () => {
    syncSubmit();
    if (audioReady && !consentBox.checked) statusMsg.textContent = 'Tick the consent box above to enable submission to the Speaking Lab.';
  };
  const fmtTarget = ms => new Date(ms).toLocaleString('en-GB', { timeZone: 'Asia/Riyadh', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' (Riyadh time)';
  const statusMsg = mk('p', 'disclaimer', 'Record your response above to listen back or submit for lab analysis.');

  let mr = null, chunks = [], recIv = null, recTo = null, audioB64 = '', audioMime = '', recSec = 0, blobUrl = '';

  recBtn.onclick = async () => {
    if (mr && mr.state === 'recording') { mr.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const types = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];
      const ty = types.find(x => window.MediaRecorder && MediaRecorder.isTypeSupported(x)) || '';
      mr = new MediaRecorder(stream, { mimeType: ty, audioBitsPerSecond: 24000 });
      chunks = [];
      recSec = 0;
      recOut.textContent = 'Rec: 0:00 / 2:00';
      mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = async () => {
        clearInterval(recIv); clearTimeout(recTo);
        stream.getTracks().forEach(t => t.stop());
        recBtn.textContent = '● Record again';
        const bl = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        blobUrl = URL.createObjectURL(bl);
        player.src = blobUrl;
        audioMime = (mr.mimeType || 'audio/webm').split(';')[0];
        const ext = audioMime === 'audio/ogg' ? 'ogg' : audioMime === 'audio/mp4' ? 'm4a' : 'webm';
        dlLink.href = blobUrl;
        dlLink.download = 'speaking-lab-practice.' + ext;
        dlLink.hidden = false;
        const b64 = await new Promise(resolve => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result || '').split(',')[1] || '');
          fr.readAsDataURL(bl);
        });
        if (b64.length > 900000) {
          audioB64 = '';
          audioReady = false;
          syncSubmit();
          statusMsg.textContent = 'Recording exceeded the 2-minute lab upload limit. You can still play/download it locally or record a slightly shorter take.';
        } else {
          audioB64 = b64;
          audioReady = true;
          syncSubmit();
          statusMsg.textContent = 'Recording ready (' + Math.round(b64.length / 1365) + ' KB). Listen back, re-record, or submit for 72-hour lab feedback.';
        }
      };
      mr.start();
      recBtn.textContent = '■ Stop recording';
      recIv = setInterval(() => {
        recSec++;
        recOut.textContent = 'Rec: ' + Math.floor(recSec / 60) + ':' + String(recSec % 60).padStart(2, '0') + ' / 2:00';
      }, 1000);
      recTo = setTimeout(() => { if (mr && mr.state === 'recording') mr.stop(); }, 120000);
    } catch (_) {
      statusMsg.textContent = 'Microphone permission was not granted or is unavailable on this browser. You can still practise aloud or use My Homework.';
    }
  };

  submitBtn.onclick = async () => {
    if (!audioB64) { statusMsg.textContent = 'Please record your answer first.'; return; }
    if (!consentBox.checked) { statusMsg.textContent = 'Please tick the consent box before submitting your recording.'; syncSubmit(); return; }
    if (!getApps().length) { statusMsg.textContent = 'Please sign in with Google at the top of the page to submit to the Speaking Lab.'; return; }
    const auth = getAuth(getApp());
    const user = auth.currentUser;
    if (!user) { statusMsg.textContent = 'Please sign in with Google to submit your recording to Mr Hisham’s Speaking Lab.'; return; }
    const db = getFirestore(getApp());
    const now = Date.now();
    submitBtn.disabled = true;
    statusMsg.textContent = 'Uploading to Mr Hisham’s Speaking Lab…';
    try {
      const existing = await getDocs(query(collection(db, 'submissions'), where('uid', '==', user.uid)));
      const used = existing.docs.some(d => {
        const s = d.data() || {};
        const ms = s.createdAt && typeof s.createdAt.toMillis === 'function' ? s.createdAt.toMillis() : 0;
        return s.kind === 'speaking' && weekNo(ms) === weekNo(now);
      });
      if (used) {
        statusMsg.textContent = 'You already submitted this week’s Speaking Lab recording. Your next lab submission opens on ' + nextWeekDate(now) + ' — unlimited local recording and playback remain open below!';
        return;
      }
      const p = PROMPTS[Number(sel.value)] || PROMPTS[0];
      const tk = (await user.getIdTokenResult()).claims;
      const textVal = notes.value.trim().slice(0, 4000);
      const words = (textVal.match(/\S+/g) || []).length;
      await setDoc(doc(db, 'submissions', subId(user.uid, now)), {
        uid: user.uid,
        name: tk.name || user.displayName || '',
        assignmentId: '',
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
      });
      const targetMs = Date.now() + 72 * 3600 * 1000;
      statusMsg.textContent = 'Submitted to Mr Hisham’s Speaking Lab — feedback returned within 72 hours. You can keep recording locally for extra fluency practice.';
      feedbackTarget.textContent = '72-hour feedback target: by ' + fmtTarget(targetMs) + '.';
      feedbackTarget.hidden = false;
      audioReady = false;
      consentBox.checked = false;
    } catch (e) {
      syncSubmit();
      statusMsg.textContent = (e && e.code === 'permission-denied')
        ? 'Your weekly Speaking Lab slot is already used (next slot opens ' + nextWeekDate(now) + '). Unlimited local practice and playback stay open!'
        : 'Could not submit right now. Please check your connection and try again.';
    }
  };

  ctrlBar.append(recBtn, dlLink, submitBtn);
  sec.append(selLabel, promptBox, timerBar, ctrlBar, player, notes, consentWrap, retentionNote, statusMsg, feedbackTarget);
  host.prepend(sec);
}

function tryMount() {
  if (document.querySelector('main .wrap.content')) {
    buildSpeakingLab();
    return true;
  }
  return false;
}

if (!tryMount()) {
  const obs = new MutationObserver(() => { if (tryMount()) obs.disconnect(); });
  obs.observe(document.documentElement, { childList: true, subtree: true });
}
window.addEventListener('iyp-auth', () => { setTimeout(tryMount, 300); });
if (getApps().length) {
  onAuthStateChanged(getAuth(getApp()), () => { setTimeout(tryMount, 300); });
}
