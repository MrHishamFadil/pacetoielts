// My homework: join a class, see assignments, submit writing/speaking, read tutor feedback. Plain-text rendering only.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, getDocs, collection, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
const mk=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=String(x);return e;};
const link=(h,t)=>{const a=mk('a',null,t);a.href=h;return a;};
const TASKS={W1:'Writing Task 1 (150+ words, 20 min)',W2:'Writing Task 2 (250+ words, 40 min)',S1:'Speaking Part 1',S2:'Speaking Part 2 (2 min talk)',S3:'Speaking Part 3'};
const CRIT={writing:['Task achievement / response','Coherence and cohesion','Lexical resource','Grammatical range and accuracy'],speaking:['Fluency and coherence','Lexical resource','Grammatical range and accuracy','Pronunciation']};
let db,auth,u,root;
// Tutor-feedback limit: one Writing and one Speaking submission per student per week.
// Week = Sunday 00:00 to Saturday 23:59, Asia/Riyadh (UTC+3, no daylight saving). WEEK0 = Sunday 4 Jan 1970 00:00 Riyadh.
const WEEK_MS=6048e5,WEEK0=2484e5;
const weekNo=ms=>Math.floor((ms-WEEK0)/WEEK_MS);
const subMs=s=>s.createdAt&&typeof s.createdAt.toMillis==='function'?s.createdAt.toMillis():s.createdAt instanceof Date?s.createdAt.getTime():Date.now();
const usedThisWeek=(S,kind,now)=>S.some(s=>s.kind===kind&&weekNo(subMs(s))===weekNo(now));
// Speaking Lab per-part documents ({uid}_w{week}_speaking_p1|p2|p3 with optional _1/_2 take suffix) never use the homework weekly id,
// so a Lab recording only counts against the assigned homework task it was attached to.
const isLabPart=s=>/_speaking_p[123](?:_[12])?$/.test(String(s.id||''));
const usedForAssignment=(S,a,now)=>a.kind==='speaking'?S.some(s=>s.kind==='speaking'&&weekNo(subMs(s))===weekNo(now)&&(!isLabPart(s)||s.assignmentId===a.id)):usedThisWeek(S,a.kind,now);
const nextWeekDate=now=>new Date(WEEK0+(weekNo(now)+1)*WEEK_MS).toLocaleDateString('en-GB',{timeZone:'Asia/Riyadh',weekday:'long',day:'numeric',month:'long'});
const limitMsg=(kind,now)=>`You've already sent one ${kind==='writing'?'Writing':'Speaking'} task for tutor feedback this week. You can send another from ${nextWeekDate(now)}.`;
const subId=(uid,kind,now)=>`${uid}_w${weekNo(now)}_${kind}`;
function limitNote(kind,now){const p=mk('p','hw-limit',limitMsg(kind,now));p.setAttribute('role','status');p.append(' ',link(kind==='writing'?'writing.html':'speaking.html',`Keep practising ${kind} \u2192`));return p;}
let S=[];
document.addEventListener('iyp-content',e=>{if(e.detail!=='homework')return;db=getFirestore(getApp());auth=getAuth(getApp());u=auth.currentUser;root=document.getElementById('hw');if(u&&root)load().catch(()=>{root.replaceChildren(mk('p',null,'Could not load homework. Please refresh.'));});});
async function load(){
  const mem=await getDoc(doc(db,'members',u.uid));const classId=mem.exists()?mem.data().classId:'';
  const qs=[getDocs(query(collection(db,'assignments'),where('studentUid','==',u.uid))),getDocs(query(collection(db,'assignments'),where('classId','==','all')))];if(classId&&classId!=='all')qs.push(getDocs(query(collection(db,'assignments'),where('classId','==',classId))));const em=String(u.email||'').toLowerCase();if(em&&u.emailVerified)qs.push(getDocs(query(collection(db,'assignments'),where('studentEmail','==',em))).catch(()=>({docs:[]})));
  const [subs,fbs,...as]=await Promise.all([getDocs(query(collection(db,'submissions'),where('uid','==',u.uid))),getDocs(query(collection(db,'feedback'),where('uid','==',u.uid))),...qs]);
  S=subs.docs.map(d=>({id:d.id,...d.data()}));const F=Object.fromEntries(fbs.docs.map(d=>[d.id,d.data()]));
  const A=[...new Map(as.flatMap(s=>s.docs.map(d=>[d.id,{id:d.id,...d.data()}]))).values()].sort((x,y)=>x.due.toMillis()-y.due.toMillis());
  root.replaceChildren();
  // class
  const cc=mk('details','card');let cname='All students';if(classId&&classId!=='all'){const c=await getDoc(doc(db,'classes',classId)).catch(()=>null);cname=c&&c.exists()?c.data().name:classId;}
  cc.append(mk('summary',null,`Class: ${cname} \u00b7 Have a code for another class?`));{const i=mk('input','ans-in');i.maxLength=6;i.placeholder='e.g. K7Q2MX';const b=mk('button','gold','Join');const m=mk('p');
    b.onclick=async()=>{const code=i.value.trim().toUpperCase();if(!/^[A-Z0-9]{6}$/.test(code)){m.textContent='Codes are 6 letters or numbers.';return;}
      try{const j=await getDoc(doc(db,'joinCodes',code));if(!j.exists())throw 0;await setDoc(doc(db,'members',u.uid),{classId:j.data().classId,code,joinedAt:serverTimestamp()});load();}catch(e){m.textContent='That code did not work. Check it with your tutor.';}};
    cc.append(mk('p',null,'Optional. Everyone is already in All students.'),i,b,m);}
  root.append(cc);
  // assignments
  root.append(mk('h2',null,'Homework'));if(!A.length)root.append(mk('p',null,'No homework yet.'));
  A.forEach(a=>{const sub=S.filter(s=>s.assignmentId===a.id).sort((x,y)=>y.createdAt-x.createdAt)[0];const st=sub?(F[sub.id]?'Marked':'Submitted'):'To do';
    const c=mk('div','card hw');const h=mk('h3',null,a.title);h.append(' ',mk('span','pill '+st.toLowerCase().replace(' ',''),st));c.append(h,mk('p',null,`Due ${a.due.toDate().toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})} \u00b7 ${a.kind}`));
    if(a.prompt)c.append(mk('p','prompt',a.prompt));if(a.link)c.append(link(a.link,'Open the '+a.kind+' \u2192'));
    if((a.kind==='writing'||a.kind==='speaking')&&!sub){if(usedForAssignment(S,a,Date.now()))c.append(limitNote(a.kind,Date.now()));else{const b=mk('button','gold','Start');b.onclick=()=>{if(usedForAssignment(S,a,Date.now())){b.replaceWith(limitNote(a.kind,Date.now()));return;}b.remove();form(c,a.kind,a.task||(a.kind==='writing'?'W2':'S2'),a.prompt,a.id,a);};c.append(mk('p'),b);}}
    if(sub&&F[sub.id])showFb(c,F[sub.id],sub.kind);root.append(c);});
  // free submission
  const fc=mk('div','card');fc.append(mk('h3',null,'Practise and submit for tutor feedback'));const sel=mk('select');Object.entries(TASKS).forEach(([k,v])=>{const o=mk('option',null,v);o.value=k;sel.append(o);});
  const pr=mk('textarea');pr.rows=2;pr.placeholder='Paste the task question here (optional)';pr.maxLength=2000;const go=mk('button','gold','Start');
  const lim=mk('div','hw-limit-box');const kindOf=()=>sel.value[0]==='W'?'writing':'speaking';const sync=()=>{const k=kindOf(),now=Date.now(),blocked=usedThisWeek(S,k,now);lim.replaceChildren(...(blocked?[limitNote(k,now)]:[]));go.disabled=blocked;go.hidden=blocked;pr.hidden=blocked;};sel.onchange=sync;
  go.onclick=()=>{sync();if(go.disabled)return;go.remove();lim.remove();sel.disabled=true;form(fc,kindOf(),sel.value,pr.value,'');};fc.append(sel,pr,lim,go);sync();root.append(fc);
  // past submissions
  const other=S.filter(s=>!s.assignmentId).sort((x,y)=>y.createdAt-x.createdAt);if(other.length){root.append(mk('h2',null,'My other submissions'));
    other.forEach(s=>{const c=mk('div','card');c.append(mk('h3',null,`${TASKS[s.task]} \u00b7 ${s.createdAt.toDate().toLocaleDateString('en-GB')}`),mk('span','pill '+(F[s.id]?'marked':'submitted'),F[s.id]?'Marked':'Submitted'));if(F[s.id])showFb(c,F[s.id],s.kind);root.append(c);});}
}
function showFb(c,f,kind){const b=mk('div','fbbox');b.append(mk('h4',null,`Tutor estimate: band ${f.overall} (not an official IELTS result)`));const t=mk('table');CRIT[kind].forEach((n,i)=>{const r=mk('tr');r.append(mk('td',null,n),mk('td',null,f['c'+(i+1)]));t.append(r);});b.append(t);
  if(f.comments){b.append(mk('h4',null,'Comments'));f.comments.split('\n').filter(Boolean).forEach(l=>b.append(mk('p','cmt',l)));}
  if(f.labels&&f.labels.length){const p=mk('p',null,'Focus on: ');p.append(f.labels.map(l=>`${l} (${(window.IYP_TAGS||{})[l]||''})`).join(', '));b.append(p);}
  if(f.nextLesson)b.append(link(f.nextLesson,'Recommended next lesson \u2192'));c.append(b);}
function form(c,kind,task,prompt,aid,asg){const blockedNow=now=>asg?usedForAssignment(S,asg,now):usedThisWeek(S,kind,now);const f=mk('div','subform');let t0=Date.now();const timer=mk('span','timer');const iv=setInterval(()=>{const s=Math.round((Date.now()-t0)/1000);timer.textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;},1000);
  f.append(mk('p',null,TASKS[task]),timer);const ta=mk('textarea');ta.rows=kind==='writing'?14:4;ta.maxLength=10000;ta.placeholder=kind==='writing'?'Type your answer here':'Optional notes or a transcript';
  const wc=mk('p','wc','0 words');ta.oninput=()=>{const n=(ta.value.trim().match(/\S+/g)||[]).length;wc.textContent=`${n} words`+(task==='W1'&&n<150?' (aim for 150+)':task==='W2'&&n<250?' (aim for 250+)':'');};f.append(ta,wc);
  let audio='',mime='';const msg=mk('p');
  const recMaxMs=task==='S2'?120000:300000,recMins=recMaxMs/60000;if(kind==='speaking'){const rec=mk('button',null,'\u25cf Record (max '+recMins+' min)'),pl=mk('audio');pl.controls=true;const lk=mk('input','ans-in');lk.placeholder='Or paste a https:// link to your recording';lk.maxLength=300;f.append(rec,pl,lk);f.dataset.link='';
    let mr,chunks=[],to;rec.onclick=async()=>{if(mr&&mr.state==='recording'){mr.stop();return;}
      try{const st=await navigator.mediaDevices.getUserMedia({audio:true});const types=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'];const ty=types.find(x=>window.MediaRecorder&&MediaRecorder.isTypeSupported(x))||'';
        mr=new MediaRecorder(st,{mimeType:ty,audioBitsPerSecond:16000});chunks=[];mr.ondataavailable=e=>chunks.push(e.data);
        mr.onstop=async()=>{clearTimeout(to);st.getTracks().forEach(t=>t.stop());rec.textContent='\u25cf Record again';const bl=new Blob(chunks,{type:mr.mimeType});pl.src=URL.createObjectURL(bl);
          mime=mr.mimeType.split(';')[0];const b64=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(String(fr.result).split(',')[1]);fr.readAsDataURL(bl);});
          if(b64.length>900000){audio='';msg.textContent='Recording too long to save. Please keep it under '+recMins+' minutes.';}else{audio=b64;msg.textContent='Recording ready ('+Math.round(b64.length/1365)+' KB).';}};
        mr.start();rec.textContent='\u25a0 Stop';to=setTimeout(()=>mr.state==='recording'&&mr.stop(),recMaxMs);}catch(e){msg.textContent='Microphone not available. You can paste a link or type notes instead.';}};
    f.linkInput=lk;}
  const sb=mk('button','gold','Submit');sb.onclick=async()=>{const words=(ta.value.trim().match(/\S+/g)||[]).length;const lnk=f.linkInput?f.linkInput.value.trim():'';
    if(lnk&&!/^https:\/\/[^ <>"]+$/.test(lnk)){msg.textContent='Links must start with https://';return;}
    if(!ta.value.trim()&&!audio&&!lnk){msg.textContent='Nothing to submit yet.';return;}
    const now=Date.now();if(blockedNow(now)){msg.replaceChildren(limitNote(kind,now));return;}
    sb.disabled=true;try{const tk=(await u.getIdTokenResult()).claims;await setDoc(doc(db,'submissions',subId(u.uid,kind,now)),{uid:u.uid,name:tk.name||'',assignmentId:aid,kind,task,prompt:String(prompt||'').slice(0,2000),text:ta.value.slice(0,10000),words,timeSec:Math.min(36000,Math.round((Date.now()-t0)/1000)),audio,audioMime:audio?mime:'',link:lnk,createdAt:serverTimestamp()});
      clearInterval(iv);msg.textContent='Submitted. Tutor feedback is returned within 72 hours.';setTimeout(load,800);}catch(e){sb.disabled=false;msg.textContent=e&&e.code==='permission-denied'?`Could not submit. If you've already sent a ${kind==='writing'?'Writing':'Speaking'} task this week, you can send another from ${nextWeekDate(now)}. Otherwise check your device's date and time, then try again.`:'Could not submit. Please try again.';}};
  f.append(sb,msg);c.append(f);}
