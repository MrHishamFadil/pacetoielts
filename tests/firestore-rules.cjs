#!/usr/bin/env node
// Real Firestore Emulator rules tests for the STAGED rules (security-staged/firestore.rules.staged).
// Nothing here touches the live pacetoielts project: it talks only to a local emulator on 127.0.0.1.
// Dependencies (@firebase/rules-unit-testing) are resolved from PTI_EMU_MODULES or /workspace/pti-emu/node_modules (outside git).
'use strict';
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');

const ROOT = path.resolve(__dirname, '..');
const EMU_DIR = process.env.PTI_EMU_DIR || '/workspace/pti-emu';
const req = createRequire(path.join(EMU_DIR, 'package.json'));
const { initializeTestEnvironment, assertSucceeds, assertFails } = req('@firebase/rules-unit-testing');
const firebase = req('firebase/compat/app');
req('firebase/compat/firestore');
const SERVER_TS = firebase.firestore.FieldValue.serverTimestamp;

const HOST = '127.0.0.1';
const PORT = Number(process.env.PTI_EMU_PORT || 8189);
const STAGED = path.join(ROOT, 'security-staged', 'firestore.rules.staged');
const BACKUP = path.join(ROOT, 'security-staged', 'firestore.rules.backup-20261219');

const STUDENT = 'studentuid1';
const OTHER = 'otheruid2';
const NAME = 'Sample Learner';
const OTHER_NAME = 'Other Learner';
const ADMIN_EMAIL = 'hisham.abdelfadil@gmail.com'; // tutor account already listed in the rules' isAdmin()
const google = (email, name) => ({ email, email_verified: true, name, firebase: { sign_in_provider: 'google.com' } });

const week = (ms) => Math.floor((ms - 248400000) / 604800000);

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; console.log('[PASS] ' + name); }
  catch (e) { fail++; console.log('[FAIL] ' + name + ' — ' + (e && e.message ? e.message.split('\n')[0] : e)); }
}

function sub(uid, name, over) {
  return Object.assign({
    uid, name, assignmentId: '', kind: 'speaking', task: 'S2', prompt: 'Describe a law.', text: '', words: 0,
    timeSec: 60, audio: 'QUJDRA==', audioMime: 'audio/webm', link: '', createdAt: SERVER_TS()
  }, over || {});
}

(async () => {
  const stagedSrc = fs.readFileSync(STAGED, 'utf8');
  const backupSrc = fs.readFileSync(BACKUP, 'utf8');
  let env = await initializeTestEnvironment({
    projectId: 'demo-pacetoielts-rules',
    firestore: { host: HOST, port: PORT, rules: stagedSrc }
  });
  try {
    await env.clearFirestore(); // start from an empty emulator database so re-runs are repeatable
    const W = week(Date.now());
    const stu = env.authenticatedContext(STUDENT, google('student@example.invalid', NAME)).firestore();
    const oth = env.authenticatedContext(OTHER, google('other@example.invalid', OTHER_NAME)).firestore();
    const adm = env.authenticatedContext('tutoruid', google(ADMIN_EMAIL, 'Tutor')).firestore();
    const anon = env.unauthenticatedContext().firestore();
    const unverified = env.authenticatedContext('unverifieduid', { email: 'u@example.invalid', email_verified: false, name: NAME, firebase: { sign_in_provider: 'google.com' } }).firestore();
    const create = (db, id, data) => db.collection('submissions').doc(id).set(data);
    const base = STUDENT + '_w' + W + '_speaking';

    // ---- ALLOW ----
    await t('ALLOW legacy weekly speaking id uid_w{week}_speaking', () => assertSucceeds(create(stu, base, sub(STUDENT, NAME))));
    for (const s of ['_p1', '_p2', '_p3', '_p1_1', '_p1_2', '_p2_1', '_p2_2', '_p3_1', '_p3_2']) {
      await t('ALLOW per-part id ' + s, () => assertSucceeds(create(stu, base + s, sub(STUDENT, NAME, { assignmentId: 'asg-speaking-1' }))));
    }
    await t('ALLOW legacy weekly writing id uid_w{week}_writing', () => assertSucceeds(create(stu, STUDENT + '_w' + W + '_writing', sub(STUDENT, NAME, { kind: 'writing', task: 'W2', audio: '', audioMime: '', text: 'An essay.' }))));
    await t('ALLOW audio of exactly 900000 chars', () => assertSucceeds(create(oth, OTHER + '_w' + W + '_speaking_p1', sub(OTHER, OTHER_NAME, { audio: 'A'.repeat(900000) }))));

    // ---- DENY ----
    const denies = {
      '_p4 (part out of range)': base + '_p4',
      '_p0 (part out of range)': base + '_p0',
      '_p1_3 (4th take)': base + '_p1_3',
      '_p1_0 (take suffix 0)': base + '_p1_0',
      '_p1_abc (non-numeric suffix)': base + '_p1_abc',
      '_p1_1_1 (double suffix)': base + '_p1_1_1',
      '_p1_ (empty suffix)': base + '_p1_',
      '_p12 (two-digit part)': base + '_p12',
      'wrong week (next week)': STUDENT + '_w' + (W + 1) + '_speaking_p1',
      'wrong week (previous week)': STUDENT + '_w' + (W - 1) + '_speaking_p2',
      'no part marker: _p': base + '_p'
    };
    for (const [label, id] of Object.entries(denies)) {
      await t('DENY ' + label, () => assertFails(create(stu, id, sub(STUDENT, NAME))));
    }
    await t('DENY another user writing into this student\'s per-part id', () => assertFails(create(oth, base + '_p2_1', sub(OTHER, OTHER_NAME))));
    await t('DENY document whose uid field is another user', () => assertFails(create(stu, base + '_p3_1', sub(OTHER, NAME))));
    await t('DENY writing document with a part suffix (_p1)', () => assertFails(create(stu, base + '_p1', sub(STUDENT, NAME, { kind: 'writing', task: 'W2', audio: '', audioMime: '', text: 'Essay' }))));
    await t('DENY writing id with speaking-style suffix uid_w{week}_writing_p1', () => assertFails(create(stu, STUDENT + '_w' + W + '_writing_p1', sub(STUDENT, NAME, { kind: 'writing', task: 'W2', audio: '', audioMime: '', text: 'Essay' }))));
    await t('DENY oversize audio (900001 chars)', () => assertFails(create(oth, OTHER + '_w' + W + '_speaking_p2', sub(OTHER, OTHER_NAME, { audio: 'A'.repeat(900001) }))));
    await t('DENY extra field on a per-part document', () => assertFails(create(stu, base + '_p3', Object.assign(sub(STUDENT, NAME), { role: 'tutor' }))));
    await t('DENY name not matching the sign-in token', () => assertFails(create(stu, base + '_p3', sub(STUDENT, 'Someone Else'))));
    await t('DENY unauthenticated create', () => assertFails(create(anon, base + '_p3', sub(STUDENT, NAME))));
    await t('DENY unverified-email create', () => assertFails(create(unverified, 'unverifieduid_w' + W + '_speaking_p1', sub('unverifieduid', NAME))));
    await t('DENY re-creating (overwriting) an existing take', () => assertFails(create(stu, base + '_p1', sub(STUDENT, NAME, { text: 'overwrite attempt' }))));
    await t('DENY student update of own per-part document', () => assertFails(stu.collection('submissions').doc(base + '_p1').update({ text: 'changed' })));

    // ---- READ paths unchanged ----
    await t('READ owner can get own per-part document', () => assertSucceeds(stu.collection('submissions').doc(base + '_p1').get()));
    await t('READ owner can list own submissions', () => assertSucceeds(stu.collection('submissions').where('uid', '==', STUDENT).get()));
    await t('READ tutor can get a student per-part document', () => assertSucceeds(adm.collection('submissions').doc(base + '_p1').get()));
    await t('READ tutor can list all submissions', () => assertSucceeds(adm.collection('submissions').get()));
    await t('READ DENY other student gets this student\'s document', () => assertFails(oth.collection('submissions').doc(base + '_p1').get()));
    await t('READ DENY other student lists this student\'s submissions', () => assertFails(oth.collection('submissions').where('uid', '==', STUDENT).get()));
    await t('READ DENY student lists all submissions', () => assertFails(stu.collection('submissions').get()));
    await t('READ DENY unauthenticated get', () => assertFails(anon.collection('submissions').doc(base + '_p1').get()));

    // ---- DELETE paths unchanged ----
    await t('DELETE DENY student deletes own per-part document', () => assertFails(stu.collection('submissions').doc(base + '_p1').delete()));
    await t('DELETE DENY other student deletes it', () => assertFails(oth.collection('submissions').doc(base + '_p2').delete()));
    await t('DELETE tutor can delete a per-part document', () => assertSucceeds(adm.collection('submissions').doc(base + '_p3_2').delete()));

    // ---- Backup (current live-equivalent) rules: per-part ids refused, legacy weekly id accepted ----
    await env.cleanup();
    env = await initializeTestEnvironment({
      projectId: 'demo-pacetoielts-rules-backup',
      firestore: { host: HOST, port: PORT, rules: backupSrc }
    });
    await env.clearFirestore();
    const bstu = env.authenticatedContext(STUDENT, google('student@example.invalid', NAME)).firestore();
    await t('BACKUP rules DENY per-part id _p1 (why rules must deploy before per-part code)', () => assertFails(create(bstu, base + '_p1', sub(STUDENT, NAME))));
    await t('BACKUP rules ALLOW legacy weekly speaking id', () => assertSucceeds(create(bstu, base, sub(STUDENT, NAME))));
    await t('BACKUP rules ALLOW legacy weekly writing id', () => assertSucceeds(create(bstu, STUDENT + '_w' + W + '_writing', sub(STUDENT, NAME, { kind: 'writing', task: 'W2', audio: '', audioMime: '', text: 'An essay.' }))));
  } finally {
    await env.cleanup();
  }
  console.log('\nSUMMARY: ' + pass + '/' + (pass + fail) + ' Firestore emulator rules checks PASSED');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('Rules test run failed:', e); process.exit(2); });
