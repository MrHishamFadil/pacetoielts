// Tutor dashboard. Access is enforced by Firestore rules (2 tutor emails, verified). Everything is rendered as plain text.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, collectionGroup, getDocs, getDoc, doc, setDoc, addDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
const ADMINS=['hisham.abdelfadil2@gmail.com','hisham.abdelfadil@gmail.com'];
const SEP='\u241F';const $=id=>document.getElementById(id);
const mk=(t,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=String(x);if(c)e.className=c;return e;};
const btn=(x,fn,c)=>{const b=mk('button',x,c);b.addEventListener('click',fn);return b;};
const fmt=d=>d?d.toLocaleString('en-GB',{timeZone:'Asia/Riyadh',dateStyle:'medium',timeStyle:'short'}):'';
const day=d=>d.toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'});
const TAGS=()=>window.IYP_TAGS||{};const LESSON=t=>(window.IYP_LESSON||(()=>'lessons.html'))(t);
const CRIT={writing:['Task achievement / response','Coherence and cohesion','Lexical resource','Grammatical range and accuracy'],speaking:['Fluency and coherence','Lexical resource','Grammatical range and accuracy','Pronunciation']};
const PAGES=['','reading.html','listening.html','writing.html','writing-task1-overview.html','writing-task1-data.html','writing-task1-process.html','writing-task2-structure.html','speaking.html','vocabulary.html','lessons.html','mocks.html','diagnostic.html','l-sections-1-2.html','l-sections-3-4.html','l-predicting.html','l-keywords.html','l-specific-info.html','l-distractors.html','l-spelling-numbers.html','l-completion.html','l-mcq-matching.html','l-attitude.html','r-cohesion.html','r-guessing-context.html','listening-note-completion.html','listening-multiple-choice.html','listening-matching.html','listening-map-labelling.html','listening-sentence-completion.html','listening-distractors.html','listening-full-part.html','listening-test-1.html','listening-test-2.html','listening-test-3.html','listening-test-4.html','reading-tfng.html','reading-headings.html','reading-matching-info.html','reading-completion.html','reading-multiple-choice.html','reading-short-answer.html','reading-full-passage-1.html','reading-test-1.html','reading-test-2.html','reading-test-3.html','reading-test-4.html','reading-test-5.html','plan-5-6.html','plan-6-65.html','plan-65-7.html','plan-7-plus.html'];
let accessEpoch=0;let db,D={users:{},att:[],mis:[],members:{},classes:{},asg:[],subs:[],fb:{},plans:{}},sel=null,psel=null,showArchived=false;
function csvDl(rows,name){const q=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  const b=new Blob(['\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();}
function streak(uid){const days=new Set([...D.att.filter(a=>a.uid===uid).map(a=>day(a.date)),...D.subs.filter(s=>s.uid===uid).map(s=>day(s.createdAt))]);let n=0;const d=new Date();
  if(!days.has(day(d)))d.setDate(d.getDate()-1);while(days.has(day(d))){n++;d.setDate(d.getDate()-1);}return n;}
function stats(uid){const at=D.att.filter(a=>a.uid===uid);const A=window.IYP_ANALYSE?window.IYP_ANALYSE(at):{sec:{},micro:{},weak:[],task:{}};
  const pc=k=>A.sec[k]?Math.round(100*A.sec[k][0]/A.sec[k][1])+'%':'\u2013';const u=D.users[uid]||{};const last=[u.lastSeen,...at.map(a=>a.date)].filter(Boolean).sort((x,y)=>y-x)[0];
  return {at,A,reading:pc('Reading'),listening:pc('Listening'),avg:at.length?Math.round(at.reduce((s,a)=>s+a.pct,0)/at.length):'',last,streak:streak(uid)};}
const tabs=['Students','Tracker','Plans','Classes','Assignments','Marking','Report','Controls'];
function nav(){const n=$('tabs');n.replaceChildren();tabs.forEach(t=>n.append(btn(t,()=>show(t),'tab')));}
function show(t){document.querySelectorAll('#tabs .tab').forEach(b=>b.classList.toggle('gold',b.textContent===t));const v=$('view');v.replaceChildren();({Students,Tracker,Plans,Classes,Assignments,Marking,Report,Controls})[t](v);}
async function colRefs(...path){try{return(await getDocs(collection(db,...path))).docs.map(d=>d.ref);}catch(e){return[];}}
async function flushRefs(refs){const seen=new Set();const uniq=refs.filter(r=>{const k=r.path||String(r);if(seen.has(k))return false;seen.add(k);return true;});for(let i=0;i<uniq.length;i+=400){const b=writeBatch(db);uniq.slice(i,i+400).forEach(r=>b.delete(r));await b.commit();}}
function isListedTutor(email){return ADMINS.includes(String(email||'').trim().toLowerCase());}
async function wipeStudent(uid,mode){
  const u=D.users[uid]||{};
  const refs=[...await colRefs('users',uid,'attempts'),...await colRefs('users',uid,'scores'),...await colRefs('users',uid,'mistakes'),...await colRefs('users',uid,'usageDaily'),...await colRefs('users',uid,'usagePreference')];
  const subs=(await getDocs(collection(db,'submissions'))).docs.filter(d=>d.data().uid===uid);
  subs.forEach(d=>refs.push(d.ref));
  const subIds=new Set(subs.map(d=>d.id));
  (await getDocs(collection(db,'feedback'))).docs.forEach(d=>{if(subIds.has(d.id)||d.data().uid===uid)refs.push(d.ref);});
  if(mode==='delete'){
    refs.push(...await colRefs('users',uid,'plan'));
    (await getDocs(collection(db,'assignments'))).docs.forEach(d=>{const x=d.data();if(!(x.classId||'')&&(((x.studentUid||'')===uid)||(u.email&&(x.studentEmail||'')===String(u.email).toLowerCase())))refs.push(d.ref);});
    try{const m=await getDoc(doc(db,'members',uid));if(m.exists())refs.push(m.ref);}catch(e){}
    refs.push(doc(db,'users',uid));
  }
  await flushRefs(refs);
}
function askWipe(v,uid,mode){
  const u=D.users[uid]||{};const email=String(u.email||'');const name=u.displayName||email||uid;
  if(mode==='delete'&&isListedTutor(email)){const c=mk('div',null,'card');c.append(mk('h3','Tutor account'),mk('p','Accounts on the tutor email list cannot be deleted from the website.'),btn('Back',()=>show('Students')));v.replaceChildren(c);return;}
  const box=mk('div',null,'card');
  box.append(mk('h3',mode==='delete'?'Delete student':'Clear results'));
  box.append(mk('p',mode==='delete'
    ?`This permanently removes ${name}'s profile from the website, together with their attempts, scores, mistake log, submissions, marks, time records, class membership and assignments that were set only for them. Class-wide assignments are kept.`
    :`This permanently removes ${name}'s attempts, scores, mistake log, writing and speaking submissions (and any marks on them), and any time records. Their account, class membership and assignments stay.`));
  if(mode==='delete')box.append(mk('p','The Firebase Auth login itself cannot be removed from the website (that needs Cloud Functions). After you delete their profile they would have to sign in again to re-register and appear on this list. To delete the Auth login, open the Firebase console, go to Authentication, then Users, find this email, and delete it.','disclaimer'));
  box.append(mk('p','Type their email to confirm: '+email));
  const inp=mk('input',null,'ans-in');inp.type='email';inp.autocomplete='off';inp.maxLength=254;inp.setAttribute('aria-label','Type the student email to confirm');
  const msg=mk('p');
  const go=btn(mode==='delete'?'Delete student':'Clear results',async()=>{
    if(inp.value.trim().toLowerCase()!==email.toLowerCase()){msg.textContent='Type their email to confirm.';return;}
    if(mode==='delete'&&isListedTutor(email)){msg.textContent='Tutor accounts cannot be deleted.';return;}
    go.disabled=true;
    try{await wipeStudent(uid,mode);await load(accessEpoch);}catch(e){go.disabled=false;msg.textContent='Could not finish. Some records may already have been removed. Try again, or check the Firebase console.';}}
  ,mode==='delete'?'':'gold');
  box.append(inp,go,btn('Cancel',()=>show('Students')),msg);v.replaceChildren(box);
}
async function setArchived(uid,on){
  const u=D.users[uid]||{};
  if(on&&isListedTutor(u.email))throw new Error('tutor');
  await updateDoc(doc(db,'users',uid),on?{archived:true,archivedAt:serverTimestamp()}:{archived:false});
}
function askArchive(v,uid,on){
  const u=D.users[uid]||{};const email=String(u.email||'');const name=u.displayName||email||uid;
  if(on&&isListedTutor(email)){const c=mk('div',null,'card');c.append(mk('h3','Tutor account'),mk('p','Accounts on the tutor email list cannot be archived.'),btn('Back',()=>show('Students')));v.replaceChildren(c);return;}
  const box=mk('div',null,'card');
  box.append(mk('h3',on?'Archive student':'Restore student'));
  box.append(mk('p',on
    ?`Hide ${name} from the Students list, the Tracker and the assign lists? Their results and assignments are kept, and you can restore them later.`
    :`Show ${name} in the Students list, the Tracker and the assign lists again?`));
  const msg=mk('p');
  const go=btn(on?'Archive':'Restore',async()=>{
    if(on&&isListedTutor(email)){msg.textContent='Tutor accounts cannot be archived.';return;}
    go.disabled=true;
    try{await setArchived(uid,on);await load(accessEpoch);}catch(e){go.disabled=false;msg.textContent='Could not update this student. Try again.';}}
  ,'gold');
  box.append(go,btn('Cancel',()=>show('Students')),msg);v.replaceChildren(box);
}
function Students(v){const cf=mk('select');cf.append(new Option('All classes',''));Object.entries(D.classes).forEach(([id,c])=>cf.append(new Option(c.name,id)));
  const tb=mk('tbody');const ac=mk('input');ac.type='checkbox';ac.checked=showArchived;ac.setAttribute('aria-label','Show archived');
  const al=mk('label');al.append(ac,' Show archived');
  const visible=()=>Object.keys(D.users).filter(uid=>(!cf.value||(D.members[uid]||{}).classId===cf.value)&&(ac.checked||!D.users[uid].archived));
  const draw=()=>{showArchived=ac.checked;tb.replaceChildren();visible().map(uid=>[uid,stats(uid)]).sort((x,y)=>(y[1].last||0)-(x[1].last||0)).forEach(([uid,s])=>{const u=D.users[uid];
    const r=mk('tr');const nm=mk('td');nm.append(btn(u.displayName||'(no name)',()=>{sel=uid;show('Report');},'linkbtn'));
    if(u.archived)nm.append(mk('span',' (archived)','disclaimer'));
    const act=mk('td');
    if(u.archived)act.append(btn('Restore',()=>askArchive(v,uid,false)));
    else if(isListedTutor(u.email))act.append(mk('span','Tutor account — cannot archive','disclaimer'));
    else act.append(btn('Archive',()=>askArchive(v,uid,true)));
    act.append(btn('Clear results',()=>askWipe(v,uid,'clear')));
    if(isListedTutor(u.email))act.append(mk('span','Tutor account — cannot delete','disclaimer'));
    else act.append(btn('Delete student',()=>askWipe(v,uid,'delete')));
    r.append(nm,mk('td',u.email),mk('td',(D.classes[(D.members[uid]||{}).classId]||{}).name||'\u2013'),mk('td',s.reading),mk('td',s.listening),mk('td',s.A.weak.map(w=>`${w[0]} ${w[1]}%`).join(', ')||'\u2013'),mk('td',fmt(s.last)),mk('td',s.streak?s.streak+' d':'0'),mk('td',s.at.length),act);tb.append(r);});};
  cf.onchange=draw;ac.onchange=draw;const t=mk('table');const h=mk('tr');['Name','Email','Class','Reading','Listening','Top weaknesses','Last active','Streak','Tests','Actions'].forEach(x=>h.append(mk('th',x)));t.append(h,tb);
  const nArch=Object.values(D.users).filter(u=>u.archived).length;const nShow=Object.keys(D.users).length-nArch;
  const w=mk('div',null,'tablewrap');w.append(t);v.append(mk('p',`${nShow} students${nArch?` \u00b7 ${nArch} archived`:''} \u00b7 ${D.att.length} tests \u00b7 ${D.subs.length} submissions`),mk('p','Archive hides a student from this list, the Tracker and the assign lists, but keeps all their data. Restore brings them back. Clear results removes a student\u2019s practice data but keeps their account. Delete student removes their profile and data from the website. Tutor accounts cannot be archived or deleted here. The Firebase Auth login itself cannot be removed from the website (that needs Cloud Functions); after a profile is deleted they would have to sign in again to re-register. To delete an Auth login, open the Firebase console, go to Authentication, then Users.','disclaimer'),cf,al,w,btn('Export all results (CSV)',exportAll));draw();}

function exportAll(){const rows=[['name','email','class','section','score','max','pct','time_sec','date_riyadh','question','tag','given','correct','result']];
  D.att.forEach(a=>{const u=D.users[a.uid]||{};const g=(a.given||'').split(SEP),k=(a.correct||'').split(SEP),tg=(a.tags||'').split(',');[...(a.results||'')].forEach((r,i)=>rows.push([u.displayName,u.email,(D.classes[(D.members[a.uid]||{}).classId]||{}).name,a.section,a.score,a.max,a.pct,a.timeSec,fmt(a.date),i+1,tg[i]||'',g[i],k[i],r==='1'?'correct':'wrong']));});
  csvDl(rows,'pacetoielts-all-results.csv');}
function Classes(v){const f=mk('div','card');const nm=mk('input',null,'ans-in');nm.placeholder='Class name, e.g. Jeddah Saturday group';nm.maxLength=80;const m=mk('p');
  f.append(mk('h3','Create a class'),nm,btn('Create',async()=>{const name=nm.value.trim();if(!name){m.textContent='Enter a name.';return;}const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';const r=crypto.getRandomValues(new Uint8Array(6));const code=[...r].map(x=>A[x%A.length]).join('');
    try{const ref=doc(collection(db,'classes'));await setDoc(ref,{name,code,createdAt:serverTimestamp()});await setDoc(doc(db,'joinCodes',code),{classId:ref.id});D.classes[ref.id]={name,code};show('Classes');}catch(e){m.textContent='Could not create the class.';}},'gold'),m);v.append(f);
  Object.entries(D.classes).forEach(([id,c])=>{const k=mk('div',null,'card');const n=Object.values(D.members).filter(x=>x.classId===id).length;k.append(mk('h3',c.name),mk('p',id==='all'?`Everyone joins automatically (no code) \u00b7 ${n} students`:`Join code: ${c.code} \u00b7 ${n} students`),mk('p','Students open My homework and enter this code once.','disclaimer'));v.append(k);});}
function Assignments(v){const f=mk('div','card');f.append(mk('h3','New assignment'));const g=mk('div',null,'formgrid');
  const title=mk('input',null,'ans-in');title.placeholder='Title';title.maxLength=120;const kind=mk('select');['lesson','mock','writing','speaking'].forEach(k=>kind.append(new Option(k,k)));
  const lk=mk('select');PAGES.forEach(p=>lk.append(new Option(p||'(no page link)',p)));const task=mk('select');['','W1','W2','S1','S2','S3'].forEach(k=>task.append(new Option(k||'(task type)',k)));
  const pr=mk('textarea');pr.rows=3;pr.maxLength=2000;pr.placeholder='Instructions or the task question (original wording)';
  const to=mk('select');Object.entries(D.classes).forEach(([id,c])=>to.append(new Option('Class: '+c.name,'c:'+id)));Object.entries(D.users).filter(([,u])=>!u.archived).forEach(([id,u])=>to.append(new Option('Student: '+(u.displayName||u.email),'s:'+id)));
  const em=mk('input',null,'ans-in');em.type='email';em.maxLength=254;em.placeholder='student@example.com (overrides Assign to)';em.autocomplete='off';
  const due=mk('input');due.type='datetime-local';const m=mk('p');
  [['Title',title],['Type',kind],['Page',lk],['Task',task],['Assign to',to],['Or student email',em],['Due',due]].forEach(([l,e])=>{const L=mk('label',l);L.append(e);g.append(L);});f.append(g,pr);
  f.append(btn('Assign',async()=>{const ev=em.value.trim().toLowerCase();if(ev&&(ev.length>254||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ev))){m.textContent='Enter a valid student email.';return;}
    if(!title.value.trim()||(!to.value&&!ev)||!due.value){m.textContent='Title, who and due date are required.';return;}
    if(ev&&Object.values(D.users).some(u=>u.archived&&String(u.email||'').toLowerCase()===ev)){m.textContent='That student is archived. Restore them first.';return;}
    const hit=ev?Object.keys(D.users).find(u=>!D.users[u].archived&&String(D.users[u].email||'').toLowerCase()===ev):null;
    let [t,id]=[to.value[0],to.value.slice(2)];if(ev){t=hit?'s':'e';id=hit||ev;}const k=kind.value;const tk=(k==='writing'&&!/^W/.test(task.value))?'W2':(k==='speaking'&&!/^S/.test(task.value))?'S2':(k==='writing'||k==='speaking')?task.value:'';
    const data={title:title.value.trim(),kind:k,link:lk.value,prompt:pr.value,task:tk,classId:t==='c'?id:'',studentUid:t==='s'?id:'',...(t==='e'?{studentEmail:id}:{}),due:Timestamp.fromDate(new Date(due.value+':00+03:00')),createdAt:serverTimestamp()};
    try{const r=await addDoc(collection(db,'assignments'),data);D.asg.push({id:r.id,...data,due:data.due.toDate()});show('Assignments');if(window.PTI_NOTIFY){const rc=t==='e'?[{email:id,displayName:''}]:t==='s'?[D.users[id]||{}]:Object.keys(D.members).filter(u=>D.members[u].classId===id).map(u=>D.users[u]||{});window.PTI_NOTIFY(rc,{...data,due:data.due.toDate()}).then(x=>{const n=mk('p',x.skipped?'Assigned. Email not set up yet, so no email was sent.':`Assigned. Emails sent: ${x.sent}${x.failed?`, failed: ${x.failed}`:''}.`,'disclaimer');document.getElementById('view').prepend(n);setTimeout(()=>n.remove(),8000);});}}catch(e){m.textContent='Could not save the assignment.';}},'gold'),m);v.append(f);
  const t=mk('table');const h=mk('tr');['Title','Type','To','Due','Submitted','Marked',''].forEach(x=>h.append(mk('th',x)));t.append(h);
  D.asg.slice().sort((x,y)=>y.due-x.due).forEach(a=>{const s=D.subs.filter(x=>x.assignmentId===a.id);const r=mk('tr');const d=mk('td');d.append(btn('Delete',async()=>{if(!confirm('Delete this assignment?'))return;await deleteDoc(doc(db,'assignments',a.id));D.asg=D.asg.filter(x=>x!==a);show('Assignments');}));
    r.append(mk('td',a.title),mk('td',a.kind),mk('td',a.classId?(D.classes[a.classId]||{}).name:a.studentUid?(D.users[a.studentUid]||{}).displayName:(a.studentEmail||'')),mk('td',fmt(a.due)),mk('td',s.length),mk('td',s.filter(x=>D.fb[x.id]).length),d);t.append(r);});
  const w=mk('div',null,'tablewrap');w.append(t);v.append(w);}
function Marking(v){const only=mk('select');only.append(new Option('Unmarked first','u'),new Option('All','a'));const list=mk('div');
  const draw=()=>{list.replaceChildren();D.subs.slice().sort((x,y)=>(!!D.fb[x.id]-!!D.fb[y.id])||(y.createdAt-x.createdAt)).filter(s=>only.value==='a'||!D.fb[s.id]).forEach(s=>list.append(card(s)));if(!list.children.length)list.append(mk('p','Nothing to mark.'));};
  only.onchange=draw;v.append(only,list);draw();}
function card(s){const c=mk('div',null,'card');const u=D.users[s.uid]||{};c.append(mk('h3',`${u.displayName||s.name} \u00b7 ${s.task} \u00b7 ${fmt(s.createdAt)}`),mk('p',`${s.words} words \u00b7 ${Math.floor(s.timeSec/60)} min${D.fb[s.id]?' \u00b7 marked':''}`));
  if(s.prompt)c.append(mk('p',s.prompt,'prompt'));let txt=null;if(s.text){txt=mk('div',s.text,'subtext');c.append(txt);}
  if(s.audio){try{
    if(typeof s.audio!=='string'||s.audio.length>900000||!['audio/webm','audio/ogg','audio/mp4'].includes(s.audioMime)||s.audio.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(s.audio))throw new Error('invalid audio');
    const b=Uint8Array.from(atob(s.audio),ch=>ch.charCodeAt(0));if(!b.length)throw new Error('empty audio');
    const a=mk('audio');a.controls=true;const url=URL.createObjectURL(new Blob([b],{type:s.audioMime}));a.src=url;
    a.addEventListener('error',()=>{URL.revokeObjectURL(url);a.replaceWith(mk('p','Recording unavailable. You can still mark the submission.'));},{once:true});
    const ext=s.audioMime==='audio/ogg'?'ogg':s.audioMime==='audio/mp4'?'m4a':'webm';
    const dl=mk('a','Download audio for lab','btn');dl.href=url;dl.download='speaking-'+(u.displayName||s.name||'student').replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'-'+(s.task||'S2')+'-'+day(s.createdAt)+'.'+ext;dl.style.marginLeft='8px';
    const aw=mk('div');aw.style.display='flex';aw.style.flexWrap='wrap';aw.style.alignItems='center';aw.style.gap='8px';aw.append(a,dl);c.append(aw);
    c.append(mk('p','Analyzed in our lab — feedback returned within 72 hours.','disclaimer'));
  }catch(e){c.append(mk('p','Recording unavailable. You can still mark the submission.'));}}
  if(s.kind==='speaking'&&!D.fb[s.id]&&s.createdAt instanceof Date&&s.createdAt.getTime()>0){
    const due=new Date(s.createdAt.getTime()+72*3600*1000);const over=Date.now()>due.getTime();
    const sla=mk('p',`72-hour feedback deadline: ${fmt(due)} (Riyadh)${over?' — OVERDUE':''}`,'disclaimer speaking-sla');
    sla.style.fontWeight='700';if(over)sla.style.color='#b00020';c.append(sla);}
  if(s.link){const a=mk('a','Open recording link');a.href=s.link;a.rel='noopener noreferrer';a.target='_blank';c.append(a);}
  const F=D.fb[s.id]||{};if(s.kind==='speaking')c.append(mk('p','Speaking criteria (equal weighting): Fluency and coherence · Lexical resource · Grammatical range and accuracy · Pronunciation. The overall band is the average of the four, rounded to the nearest 0.5, and is a tutor estimate (not an official IELTS result).','disclaimer speaking-rubric-note'));const g=mk('div',null,'formgrid');const bands=[];CRIT[s.kind].forEach((n,i)=>{const sl=mk('select');for(let b=9;b>=0;b-=0.5)sl.append(new Option(b,b));sl.value=F['c'+(i+1)]??6;const L=mk('label',n);L.append(sl);g.append(L);bands.push(sl);});
  const ov=mk('select');for(let b=9;b>=0;b-=0.5)ov.append(new Option(b,b));const calc=()=>{ov.value=Math.round(bands.reduce((a,b)=>a+ +b.value,0)/4*2)/2;};bands.forEach(b=>b.onchange=calc);if(F.overall!=null)ov.value=F.overall;else calc();
  const L=mk('label',s.kind==='speaking'?'Overall band — Tutor estimate (not an official IELTS result)':'Overall band');L.append(ov);g.append(L);const cm=mk('textarea');cm.rows=4;cm.maxLength=6000;cm.value=F.comments||'';cm.placeholder='One comment per line. Select text above and press Quote to add an inline comment.';
  const q=btn('Quote selection',()=>{const t=String(getSelection()).trim().slice(0,200);if(t)cm.value+=(cm.value?'\n':'')+`\u201c${t}\u201d \u2192 `;cm.focus();});
  const pref=s.kind==='writing'?(s.task==='W1'?'W1-':'W2-'):'S-';const lb=mk('div',null,'labels');Object.keys(TAGS()).filter(t=>t.startsWith(pref)).forEach(t=>{const l=mk('label');const cb=mk('input');cb.type='checkbox';cb.value=t;cb.checked=(F.labels||[]).includes(t);l.append(cb,` ${t} ${TAGS()[t]}`);lb.append(l);});
  const nl=mk('select');PAGES.forEach(p=>nl.append(new Option(p||'(no lesson)',p)));nl.value=F.nextLesson||(s.kind==='writing'?'writing.html':'speaking.html');const m=mk('p');
  c.append(g,q,cm,mk('p','Feedback labels'),lb,mk('p','Recommended next lesson'),nl,btn('Save marks',async()=>{const labels=[...lb.querySelectorAll('input:checked')].map(x=>x.value).slice(0,12);
    const data={uid:s.uid,c1:+bands[0].value,c2:+bands[1].value,c3:+bands[2].value,c4:+bands[3].value,overall:+ov.value,comments:cm.value.slice(0,6000),labels,nextLesson:nl.value,markedAt:serverTimestamp()};
    try{await setDoc(doc(db,'feedback',s.id),data);D.fb[s.id]={...data,markedAt:new Date()};m.textContent='Saved. The student can see it now.';}catch(e){m.textContent='Could not save.';}},'gold'),m);return c;}
function Report(v){const s=mk('select');s.append(new Option('Choose a student',''));Object.entries(D.users).filter(([,u])=>!u.archived).forEach(([id,u])=>s.append(new Option(u.displayName||u.email,id)));if(sel&&(!D.users[sel]||D.users[sel].archived))sel='';s.value=sel||'';s.onchange=()=>{sel=s.value;show('Report');};
  v.append(s);if(!sel)return;const u=D.users[sel]||{},st=stats(sel);const r=mk('div',null,'report');
  r.append(mk('h2',`Progress report: ${u.displayName||''}`),mk('p',`${u.email||''} \u00b7 ${(D.classes[(D.members[sel]||{}).classId]||{}).name||'No class'} \u00b7 generated ${fmt(new Date())} (Riyadh)`),
    mk('p',`Reading ${st.reading} \u00b7 Listening ${st.listening} \u00b7 ${st.at.length} tests \u00b7 streak ${st.streak} days \u00b7 last active ${fmt(st.last)}`));
  const w=mk('div',null,'card');w.append(mk('h3','Top weaknesses and next steps'));const ol=mk('ol');st.A.weak.forEach(([t,p])=>ol.append(mk('li',`${t} ${TAGS()[t]||''}: ${p}% \u2192 ${LESSON(t)}`)));if(!st.A.weak.length)ol.append(mk('li','Not enough data yet.'));w.append(ol);r.append(w);
  const ms=mk('table');const h=mk('tr');['Micro-skill','Correct','%'].forEach(x=>h.append(mk('th',x)));ms.append(h);Object.entries(st.A.micro).sort().forEach(([k,x])=>{const tr=mk('tr');tr.append(mk('td',`${k} ${TAGS()[k]||''}`),mk('td',`${x[0]}/${x[1]}`),mk('td',Math.round(100*x[0]/x[1])+'%'));ms.append(tr);});r.append(mk('h3','Micro-skills'),ms);
  r.append(mk('h3','Tests'));st.at.slice().sort((a,b)=>b.date-a.date).forEach(a=>{const d=mk('details');d.append(mk('summary',`${fmt(a.date)} \u00b7 ${a.section} \u00b7 ${a.score}/${a.max} (${a.pct}%) \u00b7 ${Math.floor(a.timeSec/60)}m ${a.timeSec%60}s`));
    const t=mk('table');const g=(a.given||'').split(SEP),k=(a.correct||'').split(SEP),tg=(a.tags||'').split(',');[...(a.results||'')].forEach((x,i)=>{const tr=mk('tr');tr.append(mk('td',i+1),mk('td',tg[i]||''),mk('td',g[i]||''),mk('td',k[i]||''),mk('td',x==='1'?'\u2713':'\u2717'));t.append(tr);});d.append(t);r.append(d);});
  r.append(mk('h3','Writing and speaking'));D.subs.filter(x=>x.uid===sel).forEach(x=>{const f=D.fb[x.id];r.append(mk('p',`${fmt(x.createdAt)} \u00b7 ${x.task} \u00b7 ${x.words} words \u00b7 ${f?'band '+f.overall+' ('+[f.c1,f.c2,f.c3,f.c4].join(' / ')+')':'not marked'}`));});
  const mis=D.mis.filter(x=>x.uid===sel);r.append(mk('p',`Mistake log: ${mis.length} entries`));
  v.append(btn('Print / Save as PDF',()=>{document.querySelectorAll('.report details').forEach(d=>d.open=true);print();},'gold'),' ',btn('Export CSV',()=>{const rows=[['date_riyadh','section','question','tag','given','correct','result']];st.at.forEach(a=>{const g=(a.given||'').split(SEP),k=(a.correct||'').split(SEP),tg=(a.tags||'').split(',');[...(a.results||'')].forEach((x,i)=>rows.push([fmt(a.date),a.section,i+1,tg[i]||'',g[i],k[i],x==='1'?'correct':'wrong']));});csvDl(rows,`report-${(u.displayName||'student').replace(/\W+/g,'-')}.csv`);}),r);}
// Tracker tab (read-only): weekly assignments, skills and question types over time, recurring mistakes. Data comes from load(); nothing is written.
let tsel=null;
function tbl(head,rows){const t=mk('table');const h=mk('tr');head.forEach(x=>h.append(mk('th',x)));t.append(h);rows.forEach(r=>{const tr=mk('tr');r.forEach(x=>tr.append(x instanceof Node?(()=>{const td=mk('td');td.append(x);return td;})():mk('td',x??'\u2013')));t.append(tr);});t.querySelectorAll('td,th').forEach(c=>{c.style.overflowWrap='normal';c.style.minWidth='4.5em';});const box=mk('div');box.style.overflowX='auto';box.append(t);return box;}
const pctTxt=x=>x==null?'\u2013':x+'%';const dShort=d=>d?d.toLocaleDateString('en-GB',{timeZone:'Asia/Riyadh',weekday:'short',day:'numeric',month:'short'}):'\u2013';
const wkTxt=w=>w?'Week of '+new Date(w+'T12:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'}):'No due date';
const trTxt=t=>t.delta==null?t.label:`${t.label} (${t.delta>0?'+':''}${t.delta} pts)`;
function bar(p){const o=mk('span');o.style.display='inline-block';o.style.width='120px';o.style.height='10px';o.style.border='1px solid currentColor';o.style.borderRadius='6px';o.style.verticalAlign='middle';o.style.marginRight='6px';
  const i=mk('span');i.style.display='block';i.style.height='100%';i.style.width=(p||0)+'%';i.style.background='currentColor';i.style.borderRadius='6px';o.append(i);const w=mk('span');w.append(o,`${p}%`);return w;}
function Tracker(v){const T=window.PTI_TRACK;if(!T){v.append(mk('p','Tracker could not load. Refresh the page.'));return;}
  const list=T.students({users:D.users,att:D.att,asg:D.asg,members:D.members,admins:ADMINS});
  const s=mk('select');list.forEach(x=>s.append(new Option(`${x.name}${x.email?' ('+x.email+')':''}`,x.uid)));if(!list.length){v.append(mk('p','No students yet.'));return;}
  if(!tsel){try{tsel=localStorage.getItem('pti-tracker-student');}catch(e){}}if(!tsel||!list.some(x=>x.uid===tsel))tsel=list[0].uid;s.value=tsel;s.onchange=()=>{tsel=s.value;try{localStorage.setItem('pti-tracker-student',tsel);}catch(e){}show('Tracker');};
  const u=D.users[tsel]||{};const R=T.analyse({uid:tsel,user:u,member:D.members[tsel],att:D.att,mis:D.mis,asg:D.asg,subs:D.subs,now:new Date()});const t=R.totals;
  v.append(mk('label','Student '),s,mk('p',`${t.attempts} checked exercises \u00b7 ${t.correct}/${t.answered} questions correct (${pctTxt(t.pct)}) \u00b7 last practice ${t.last?fmt(t.last):'never'} \u00b7 assignments ${t.done}/${t.assignments} done, ${t.overdue} overdue \u00b7 times in Riyadh time`));
  const a=mk('div',null,'card');a.append(mk('h3','Weekly assignments'));
  if(!R.weeks.length)a.append(mk('p','No assignments for this student yet. Create one in the Assignments tab.'));
  R.weeks.forEach(w=>{a.append(mk('h4',`${wkTxt(w.week)}: ${w.done}/${w.items.length} done${w.overdue?`, ${w.overdue} overdue`:''}`),tbl(['Assignment','Due','Status','Progress','Scores'],w.items.map(x=>[`${x.title} \u00b7 ${x.link||x.kind}`,dShort(x.due),x.status+(x.completedLate?' (late)':''),x.kind==='writing'||x.kind==='speaking'?(x.submitted?'submitted':'not submitted'):x.total?`${Math.min(x.done,x.total)}/${x.total} parts`:`${x.done} part(s)`,x.scores||'\u2013'])));});v.append(a);
  const k=mk('div',null,'card');k.append(mk('h3','Skills over time'));
  if(!R.skills.length)k.append(mk('p','No checked answers yet.'));
  else{k.append(tbl(['Skill','Questions','Overall','First attempt','Latest attempt','Trend'],R.skills.map(x=>[x.skill,x.answered,bar(x.pct),`${pctTxt(x.first.pct)} \u00b7 ${dShort(x.first.date)}`,`${pctTxt(x.latest.pct)} \u00b7 ${dShort(x.latest.date)}`,trTxt(x.trend)])));
    R.skills.forEach(x=>{k.append(mk('h4',`${x.skill} by week`),tbl(['Week','Questions','Correct'],x.weekly.map(w=>[wkTxt(w.week),w.n,bar(w.pct)])));});}
  v.append(k);
  const q=mk('div',null,'card');q.append(mk('h3','Question types (weakest first)'));
  q.append(R.tags.length?tbl(['Type','Skill','Correct','First','Latest','Trend'],R.tags.map(x=>[`${x.tag} ${TAGS()[x.tag]||''}`.trim(),x.skill,`${x.correct}/${x.answered} (${pctTxt(x.pct)})`,pctTxt(x.first.pct),pctTxt(x.latest.pct),trTxt(x.trend)])):mk('p','No tagged questions yet.'));v.append(q);
  const f=mk('div',null,'card');f.append(mk('h3','Exercises: first vs latest attempt'));
  f.append(R.sections.length?tbl(['Exercise','Attempts','First','Latest','Best'],R.sections.map(x=>[x.section,x.attempts,`${x.first.score}/${x.first.max} \u00b7 ${dShort(x.first.date)}`,`${x.latest.score}/${x.latest.max} \u00b7 ${dShort(x.latest.date)}`,x.best+'%'])):mk('p','No attempts yet.'));v.append(f);
  const m=mk('div',null,'card');m.append(mk('h3','Recurring mistakes'));
  m.append(mk('p',R.topWrong.length?'Most wrong answers by type: '+R.topWrong.map(x=>`${x.tag} (${x.wrong})`).join(', '):'No wrong answers recorded yet.'));
  m.append(R.recurring.length?tbl(['Question','Type','Times wrong','Student wrote','Answer','Now'],R.recurring.slice(0,20).map(x=>[`${x.section} Q${x.q}`,x.tag,x.count,x.given.join(' / ')||'(blank)',x.correct.split(/:\s/)[0],x.nowCorrect?'fixed':'still wrong'])):mk('p','No question has been missed twice yet.'));
  m.append(mk('p',`Mistake log entries: ${t.logged}`,'disclaimer'));v.append(m);}
async function load(epoch){db=getFirestore(getApp());const ts=x=>x&&x.toDate?x.toDate():null;
  const [us,at,mi,me,cl,as,su,fb]=await Promise.all([getDocs(collection(db,'users')),getDocs(collectionGroup(db,'attempts')),getDocs(collectionGroup(db,'mistakes')),getDocs(collection(db,'members')),getDocs(collection(db,'classes')),getDocs(collection(db,'assignments')),getDocs(collection(db,'submissions')),getDocs(collection(db,'feedback'))]);
  if(epoch!==accessEpoch)return;D={users:{},att:[],mis:[],members:{},classes:{},asg:[],subs:[],fb:{},plans:{}};
  us.forEach(d=>{const x=d.data();D.users[d.id]={displayName:x.displayName,email:x.email,lastSeen:ts(x.lastSeen),archived:!!x.archived,archivedAt:ts(x.archivedAt)};});
  at.forEach(d=>{const x=d.data();D.att.push({...x,date:ts(x.date)||new Date(0)});});mi.forEach(d=>D.mis.push({...d.data(),uid:d.ref.parent.parent.id}));
  me.forEach(d=>D.members[d.id]=d.data());D.classes.all={name:'All students',code:''};cl.forEach(d=>{if(d.id!=='all')D.classes[d.id]=d.data();});as.forEach(d=>D.asg.push({id:d.id,...d.data(),due:ts(d.data().due)}));
  su.forEach(d=>D.subs.push({id:d.id,...d.data(),createdAt:ts(d.data().createdAt)||new Date(0)}));fb.forEach(d=>D.fb[d.id]=d.data());
  $('adm').replaceChildren();nav();show('Students');}
onAuthStateChanged(getAuth(getApp()),u=>{const epoch=++accessEpoch;
  if(!u||!u.emailVerified||!ADMINS.includes(u.email)){$('adm').replaceChildren(mk('p','Sign in with an authorised tutor account to open the dashboard.'));$('tabs').replaceChildren();$('view').replaceChildren();return;}
  load(epoch).catch(()=>{if(epoch!==accessEpoch)return;$('adm').replaceChildren(mk('p','Access denied or failed to load.'));});});

// Controls tab (additive). Writes need the proposed rules for settings/site; class actions use existing isAdmin() rules.
const SECTIONS=[['reading','Reading'],['listening','Listening'],['writing','Writing'],['speaking','Speaking'],['vocabulary','Vocabulary'],['lessons','Lessons'],['band-scores','Band scores'],['study-plan','Study plan'],['mocks','Mocks'],['diagnostic','Diagnostic'],['faq','FAQ'],['tips','Tips']];
const newCode=()=>{const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return [...crypto.getRandomValues(new Uint8Array(6))].map(x=>A[x%A.length]).join('');};
async function Controls(v){
  const s=mk('div',null,'card');s.append(mk('h3','Show or hide site sections'),mk('p','Ticked = visible to students. Saved to settings/site.','disclaimer'));const m1=mk('p');
  let hidden=[];try{const d=await getDoc(doc(db,'settings','site'));if(d.exists())hidden=d.data().hidden||[];}catch(e){m1.textContent='Could not read settings (rule not deployed yet?).';}
  const box=mk('div',null,'labels');SECTIONS.forEach(([id,l])=>{const L=mk('label');const c=mk('input');c.type='checkbox';c.value=id;c.checked=!hidden.includes(id);L.append(c,' '+l);box.append(L);});
  s.append(box,btn('Save visibility',async()=>{const h=[...box.querySelectorAll('input')].filter(c=>!c.checked).map(c=>c.value);try{await setDoc(doc(db,'settings','site'),{hidden:h,updatedAt:serverTimestamp()});m1.textContent='Saved.';}catch(e){m1.textContent='Could not save (needs the settings/site rule).';}},'gold'),m1);v.append(s);
  Object.entries(D.classes).filter(([id])=>id!=='all').forEach(([id,c])=>{const k=mk('div',null,'card');const m=mk('p');
    k.append(mk('h3',c.name),mk('p',`Join code: ${c.code}`),btn('Reset join code',async()=>{if(!confirm('Make a new join code? The old code stops working; current members stay.'))return;const code=newCode();
      try{await setDoc(doc(db,'classes',id),{name:c.name,code,createdAt:c.createdAt||serverTimestamp()});await setDoc(doc(db,'joinCodes',code),{classId:id});if(c.code)await deleteDoc(doc(db,'joinCodes',c.code)).catch(()=>{});c.code=code;show('Controls');}catch(e){m.textContent='Could not reset the code.';}}));
    const ul=mk('ul');Object.entries(D.members).filter(([,x])=>x.classId===id).forEach(([uid])=>{const u=D.users[uid]||{};const li=mk('li',(u.displayName||u.email||uid)+' ');
      li.append(btn('Remove from class',async()=>{if(!confirm(`Remove ${u.displayName||'this student'} from ${c.name}? They go back to All students next time they sign in.`))return;try{await deleteDoc(doc(db,'members',uid));delete D.members[uid];show('Controls');}catch(e){m.textContent='Could not remove.';}}));ul.append(li);});
    if(!ul.children.length)ul.append(mk('li','No students in this class.'));k.append(mk('h4','Students'),ul,m);v.append(k);});}

async function Plans(v){
  if(!D._plansLoaded){v.append(mk('p','Loading tutor plans…'));try{const pl=await getDocs(collectionGroup(db,'plan'));pl.forEach(d=>{if(d.id==='tutor'&&d.ref&&d.ref.parent&&d.ref.parent.parent){D.plans[d.ref.parent.parent.id]=d.data();}});D._plansLoaded=true;}catch(e){}v.replaceChildren();}
  const uids=Object.keys(D.users).filter(uid=>!D.users[uid].archived&&!ADMINS.includes((D.users[uid].email||'').toLowerCase()));
  const withPlan=uids.filter(uid=>D.plans[uid]);
  const ordered=[...withPlan,...uids.filter(uid=>!D.plans[uid])];
  if(!ordered.length){v.append(mk('p','No students yet.'));return;}
  if(!psel||!ordered.includes(psel))psel=ordered[0];
  const s=mk('select');ordered.forEach(uid=>{const u=D.users[uid]||{};s.append(new Option((u.displayName||u.email||uid)+(D.plans[uid]?' ★ Tutor Plan':''),uid));});
  s.value=psel;s.onchange=()=>{psel=s.value;show('Plans');};
  v.append(mk('label','Student '),s);
  const plan=D.plans[psel];
  const u=D.users[psel]||{};
  if(!plan||!Array.isArray(plan.weeks)){
    const c=mk('div',null,'card');c.append(mk('h3',(u.displayName||u.email||psel)+' — No custom tutor plan yet'),mk('p','Seed a plan at users/{uid}/plan/tutor to display a structured multi-week timeline here.'));v.append(c);return;
  }
  const att=D.att.filter(a=>a.uid===psel);
  const doneSet=new Set(att.map(a=>String(a.section||'').toLowerCase()));
  const isDone=t=>{const k=String(t.sectionKey||'').toLowerCase();return k&&(doneSet.has(k)||doneSet.has(k.replace(/_drill\d+$/,'')));};
  const allTasks=plan.weeks.flatMap(w=>w.tasks||[]);
  const doneCount=allTasks.filter(isDone).length;
  const pct=allTasks.length?Math.round(100*doneCount/allTasks.length):0;
  const head=mk('div',null,'card');
  head.append(mk('h3',plan.title||'Tutor Study Plan'),mk('p',(u.displayName||'')+' ('+(u.email||'')+') · '+(plan.startDate||'')+' → '+(plan.endDate||'')+' ('+(plan.totalWeeks||plan.weeks.length)+' weeks)'));
  if(plan.targetGoal)head.append(mk('p','Target: '+plan.targetGoal));
  if(plan.baselineSummary)head.append(mk('p','Baseline: '+plan.baselineSummary,'disclaimer'));
  const pr=mk('p','Live completion: ');pr.append(bar(pct),' ('+doneCount+'/'+allTasks.length+' heavy tasks)');head.append(pr);
  if(att.length){
    const latest=att.slice().sort((a,b)=>b.date-a.date).slice(0,5);
    head.append(mk('h4','Latest recorded scores'),tbl(['Section','Score','Percent','Date'],latest.map(a=>[a.section,a.score+'/'+a.max,a.pct+'%',fmt(a.date)])));
  }
  v.append(head);
  if(Array.isArray(plan.projectionCurve)&&plan.projectionCurve.length){
    const pc=mk('div',null,'card');pc.append(mk('h3','Projected Band Progression'),
      tbl(['Milestone','Overall','Reading','Listening','Writing','Speaking'],plan.projectionCurve.map(p=>[p.label||('Week '+p.week),p.overall,p.reading,p.listening,p.writing,p.speaking])));
    pc.append(mk('p','Estimate only: this projected band path is an illustrative study-pace estimate. It assumes steady weekly completion of the planned tasks and tutor-marked feedback. It is not an official IELTS score and does not guarantee a result.','disclaimer pp-projection-disclaimer'));
    v.append(pc);
  }
  const tl=mk('div',null,'card');tl.append(mk('h3',plan.weeks.length+'-Week Heavy-Workload Timeline'));
  plan.weeks.forEach(w=>{
    const wTasks=w.tasks||[];const wDone=wTasks.filter(isDone).length;
    tl.append(mk('h4','Week '+w.week+' ('+(w.dateRange||'')+') — '+(w.phase||'')+' · '+wDone+'/'+wTasks.length+' done · Target Band '+(w.projectedBand?w.projectedBand.overall:'–')));
    if(w.focus)tl.append(mk('p',w.focus,'disclaimer'));
    tl.append(tbl(['Task','Skill','Est.','Status','Page'],wTasks.map(t=>[t.title,t.skill,(t.estMinutes||40)+'m',isDone(t)?'Done':'Pending',t.link])));
  });
  v.append(tl);
}
