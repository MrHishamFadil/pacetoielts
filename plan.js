// Pace Paths step 1: save/read the student's own plan at users/{uid}/plan/current.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, getDocs, collection, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
const app=getApp(), auth=getAuth(app), db=getFirestore(app);
export const PATHS={p6:{name:'Pace 6',band:'6'},p7:{name:'Pace 7',band:'7'},p7plus:{name:'Pace 7+',band:'7.5+'}};
export const PACES={light:'Light (3 h/week)',standard:'Standard (5 h/week)',intensive:'Intensive (8+ h/week)'};
// Course length in weeks (teaching estimate from the plan): Light = longest, Intensive = shortest.
const WEEKS={p6:{light:16,standard:12,intensive:8},p7:{light:20,standard:14,intensive:10},p7plus:{light:16,standard:12,intensive:8}};
const $=id=>document.getElementById(id);
// Time check (guidance only). Study time is saved with the plan as optional weeklyMinutes (daily x 6 study days),
// with this device's copy (pti_daily_min) kept as a fallback for older plans or if the account save is refused.
export const HOURS={light:3,standard:5,intensive:8};
export const PRIORITY=[['Take the diagnostic (about 30 minutes)','diagnostic.html'],['Spelling and numbers in Listening','l-spelling-numbers.html'],['True / False / Not Given','reading-tfng.html'],['Matching headings','reading-headings.html'],['Writing Task 2 structure','writing-task2-structure.html'],['One full Reading test','reading-test-1.html']];
export function fitNote(path,pace,mins,examDate,now){
  const need=HOURS[pace],weeks=WEEKS[path][pace];if(!mins)return null;
  const have=Math.round(mins*6/60*10)/10;const out={have,need,weeks,fits:have>=need,lines:[],priority:false};
  if(have>=need){out.lines.push(`About ${have} h a week fits the ${need} h a week this pace assumes (${weeks} weeks).`);}
  else{const longer=Math.ceil(weeks*need/Math.max(have,0.5));
    out.priority=true;out.lines.push(`About ${have} h a week is less than the ${need} h a week this pace assumes, so the full plan will not fit at this pace.`,
      `Trade-off: keep the full plan and it would take roughly ${longer} weeks instead of ${weeks}, or do the smaller priority list below and leave the rest for later. You can choose either, or any other pace.`);}
  if(examDate&&/^\d{4}-\d{2}-\d{2}$/.test(examDate)){const left=Math.ceil((new Date(examDate+'T00:00:00')-now)/(7*DAY));
    if(left<=0)out.lines.push('That exam date has passed.');
    else{const need2=Math.ceil(weeks*need/Math.max(have,0.5));out.lines.push(`${left} weeks until your test date. At your study time the full plan needs about ${Math.max(need2,weeks)} weeks.`);if(left<Math.max(need2,weeks))out.priority=true;}}
  return out;}
function renderFit(){const box=$('fit'),d=$('daily');if(!box||!d)return;const mins=+d.value||0;
  try{localStorage.setItem('pti_daily_min',String(d.value||''));}catch(e){}
  const n=fitNote($('pace')?document.querySelector('[data-path].on')?document.querySelector('[data-path].on').dataset.path:'p6':'p6',$('pace').value,mins,$('nobook')&&$('nobook').checked?'':$('exam').value,Date.now());
  box.replaceChildren();if(!n){box.hidden=true;return;}box.hidden=false;
  const h=document.createElement('strong');h.textContent='Time check (guidance, not a prediction of any band)';box.append(h);
  n.lines.forEach(l=>{const p=document.createElement('p');p.textContent=l;box.append(p);});
  if(n.priority){const p=document.createElement('p');p.textContent='Smaller priority list for limited time:';const ol=document.createElement('ol');
    PRIORITY.forEach(([t,hr])=>{const li=document.createElement('li'),a=document.createElement('a');a.href=hr;a.textContent=t;li.append(a);ol.append(li);});box.append(p,ol);}
  const o=document.createElement('p');o.textContent='This is only guidance. You can still pick any path and pace below.';box.append(o);}

const planRef=u=>doc(db,'users',u.uid,'plan','current');
const DAY=864e5;
const DAILY_OPTS=[20,30,45,60,90,120];
// weeklyMinutes (stored) -> nearest daily option (form); 0/missing -> null.
export function dailyFromWeekly(w){if(typeof w!=='number'||!(w>0))return null;const d=w/6;return DAILY_OPTS.reduce((b,x)=>Math.abs(x-d)<Math.abs(b-d)?x:b,DAILY_OPTS[0]);}
// Plan document: legacy fields always; weeklyMinutes only when study time is set; notBooked always.
export function planDoc(path,pace,examDate,daily,notBooked,ts){const d={path,pace,examDate,startedAt:ts};const m=Math.trunc(+daily||0);
  if(m>0)d.weeklyMinutes=Math.min(3000,m*6);d.notBooked=!!notBooked;return d;}
function fmt(d){return d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'});}
async function suggest(u){ // rough suggestion from diagnostic sections (reading_passage1 / listening_section1)
  try{const s=await getDocs(collection(db,'users',u.uid,'scores'));let sc=0,t=0;
    s.forEach(d=>{if(d.id==='reading_passage1'||d.id==='listening_section1'){sc+=d.data().score;t+=d.data().total;}});
    if(!t)return null;const p=sc/t;return {pct:Math.round(p*100),path:p<0.55?'p6':p<0.75?'p7':'p7plus'};}catch(e){return null;}
}
async function choosePage(u){
  const form=$('form'),diag=$('diag');
  if(!u){form.hidden=true;$('login').hidden=false;diag.textContent='Sign in to choose and save your plan.';return;}
  $('login').hidden=true;form.hidden=false;
  const pace=$('pace'),exam=$('exam');
  const upd=()=>document.querySelectorAll('[data-path]').forEach(c=>{c.querySelector('.wk').textContent=WEEKS[c.dataset.path][pace.value]+' weeks at this pace';});
  const daily=$('daily'),nb=$('nobook');try{daily.value=localStorage.getItem('pti_daily_min')||'';}catch(e){}
  const fitUpd=()=>{if(nb.checked){exam.value='';}exam.disabled=nb.checked;renderFit();};
  pace.onchange=()=>{upd();renderFit();};daily.onchange=renderFit;nb.onchange=fitUpd;exam.onchange=renderFit;
  const [cur,sg]=await Promise.all([getDoc(planRef(u)).catch(()=>null),suggest(u)]);
  if(cur&&cur.exists()){const p=cur.data();pace.value=p.pace;exam.value=p.examDate||'';nb.checked=typeof p.notBooked==='boolean'?p.notBooked:!p.examDate;exam.disabled=nb.checked;
    const dm=dailyFromWeekly(p.weeklyMinutes);if(dm)daily.value=String(dm);}
  document.querySelectorAll('[data-path]').forEach(c=>c.addEventListener('click',()=>{document.querySelectorAll('[data-path]').forEach(x=>x.classList.remove('on'));c.classList.add('on');renderFit();}));
  upd();renderFit();
  if(sg){diag.textContent=`Your diagnostic (Reading + Listening): ${sg.pct}% correct. We suggest ${PATHS[sg.path].name}.`;
    const c=document.querySelector(`[data-path="${sg.path}"]`);c.classList.add('on');c.querySelector('.tag').textContent+=' ★ Suggested';}
  else{diag.textContent='No diagnostic result yet. You can take the diagnostic first, or pick a path now.';const a=document.createElement('a');a.href='diagnostic.html';a.textContent=' Take the diagnostic';diag.append(a);}
  document.querySelectorAll('[data-path] button').forEach(b=>b.onclick=async()=>{
    const path=b.closest('[data-path]').dataset.path, ed=exam.value;
    if(ed&&!/^\d{4}-\d{2}-\d{2}$/.test(ed)){$('msg').textContent='Please enter a valid exam date.';return;}
    b.disabled=true;$('msg').textContent='Saving…';
    try{try{await setDoc(planRef(u),planDoc(path,pace.value,ed,daily.value,nb.checked,serverTimestamp()));}
      catch(e1){await setDoc(planRef(u),{path,pace:pace.value,examDate:ed,startedAt:serverTimestamp()});} // older rules: save without the optional fields; study time stays on this device
      location.href='my-plan.html';}
    catch(e){b.disabled=false;$('msg').textContent='Could not save. Please try again.';}
  });
}
async function myPage(u){
  const out=$('out');if(!u)return;
  const s=await getDoc(planRef(u)).catch(()=>null);
  out.replaceChildren();const h=document.createElement('h1'),p=document.createElement('p'),a=document.createElement('a');
  a.className='btn';a.href='choose-plan.html';
  if(!s||!s.exists()){h.textContent='My Plan';p.textContent='You have not chosen a plan yet.';a.textContent='Choose your Pace';out.append(h,p,a);return;}
  const d=s.data(),total=WEEKS[d.path][d.pace],start=d.startedAt?d.startedAt.toDate():new Date();
  const elapsed=Math.max(0,Math.floor((Date.now()-start)/(7*DAY))),week=Math.min(total,elapsed+1),pct=Math.min(100,Math.round(100*elapsed/total));
  h.textContent=`My Plan: ${PATHS[d.path].name} · ${PACES[d.pace]}`;
  let line=`Target band ${PATHS[d.path].band} · Week ${week} of ${total} · Started ${fmt(start)}`;
  if(d.examDate){const ex=new Date(d.examDate+'T00:00:00'),wl=Math.ceil((ex-Date.now())/(7*DAY));
    line+=` · Exam ${fmt(ex)} (${wl>0?wl+' weeks left':'exam date passed'})`;
    if(wl>0&&wl<total-week+1)line+=' · ⚠ fewer weeks left than the plan needs; consider a faster pace';}
  p.textContent=line;
  const c=document.createElement('div');c.className='c';const b=document.createElement('b');b.textContent=`Course progress (by time) ${pct}%`;
  const bar=document.createElement('div');bar.className='bar';const i=document.createElement('i');i.style.width=pct+'%';bar.append(i);c.append(b,bar);
  a.textContent='Change my plan';const sp=document.createElement('p');sp.append(a);
  out.append(h,p,c,sp);
}
const isChoose=!!$('form');
onAuthStateChanged(auth,u=>{(isChoose?choosePage:myPage)(u).catch(()=>{});});
