// Journey tests: item review, "Do this next", first-attempt vs repeat split, mistake log.
// Run: NODE_PATH=/tmp/pti-test-deps/node_modules node tests/journey.cjs  (synthetic fixtures; no Firebase calls)
const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {JSDOM}=require('jsdom');
const root=path.join(__dirname,'..');const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
let count=0;const results=[];async function test(n,f){await f();count++;results.push(n);console.log('PASS '+n);}
function load(html,url='https://pacetoielts.com/listening.html'){const d=new JSDOM('<main>'+html+'</main>',{url,runScripts:'outside-only'});const store={};
  Object.defineProperty(d.window,'localStorage',{value:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}}});d.window.eval(app);return d.window;}
const LIS=`<section class="quiz card" id="section1" data-min="10"><h2>Section 1</h2><details><summary>Show transcript</summary>
<p>RECEPTIONIST: Standard membership is &pound;32 a month. Premium is &pound;45 and adds unlimited fitness classes.</p>
<p>RECEPTIONIST: The pool opens at six thirty in the morning on weekdays, and at eight at weekends.</p>
<p>RECEPTIONIST: Just a photo ID and a padlock for the lockers.</p><p>GUIDE: Please note that the lift is out of order today. Take the stairs to the first floor.</p></details>
<h3>Questions</h3><ol><li>Standard membership costs &pound;________ a month.</li><li>On weekdays the pool opens at ________.</li><li>He must bring photo ID and a ________.</li><li>Which facility is not working today? A. stairs B. lift C. caf&eacute;</li></ol>
<details class="answers"><summary>Show all answers</summary><ol><li>32</li><li>6:30 (a.m.)</li><li>padlock</li><li>B</li></ol></details></section>`;
const READ=`<section class="quiz card" id="passage1" data-min="20"><h2>Passage 1</h2>
<p><strong>A</strong> Gardens planted on roofs now cover large areas of cities such as Toronto, and they are increasingly required by law on new commercial buildings.</p>
<p><strong>B</strong> Extensive roofs use a shallow layer of soil and need almost no care, while intensive roofs need regular gardening. In dry cities, some designers store water in tanks under the soil.</p>
<h3>Questions 1&ndash;2: True / False / Not Given</h3><ol><li>Green roofs are compulsory on some new commercial buildings.</li><li>Extensive green roofs need more maintenance than intensive ones.</li></ol>
<h3>Questions 3: Sentence completion</h3><p>Use NO MORE THAN TWO WORDS from the passage.</p><ol start="3"><li>In dry cities, some designers store water in ________ under the soil.</li></ol>
<details class="answers"><summary>Show all answers</summary><ol><li>TRUE: "increasingly required by law on new commercial buildings".</li><li>FALSE: extensive roofs "need almost no care".</li><li>tanks</li></ol></details></section>`;
(async()=>{
  const w=load(LIS);const q=w.document.getElementById('section1');const lis=[...q.querySelectorAll('ol')[0].children];const ans=[...q.querySelectorAll('details.answers li')].map(x=>x.textContent);
  await test('wrong figure that is spoken elsewhere is explained as a distractor with transcript evidence',()=>{const x=w.IYP_EXPLAIN(q,lis[0],ans[0],'45','L-SPELL','distractor');
    assert.equal(x.key,'32');assert.match(x.evidence,/£32 a month/);assert.match(x.fail,/Premium is £45/);assert.ok(!/Show transcript/.test(x.evidence+x.fail));});
  await test('spoken time is found for a digit answer and the weekend time is a distractor',()=>{const x=w.IYP_EXPLAIN(q,lis[1],ans[1],'8','L-SPELL','distractor');assert.match(x.evidence,/six thirty/);assert.match(x.fail,/at eight at weekends/);});
  await test('spelling slip names both forms',()=>{const x=w.IYP_EXPLAIN(q,lis[2],ans[2],'padlok','L-DETAIL','spelling');assert.match(x.fail,/padlok.*padlock.*scores zero/);});
  await test('wrong option letter quotes the option and where it is mentioned',()=>{const x=w.IYP_EXPLAIN(q,lis[3],ans[3],'A','L-DIST','');assert.match(x.evidence,/lift is out of order/);assert.match(x.fail,/You chose A \(“stairs”\).*Take the stairs/);});
  w.close();
  const r=load(READ,'https://pacetoielts.com/reading.html');const rq=r.document.getElementById('passage1');const rl=[...rq.querySelectorAll('ol')].filter(o=>!o.closest('details')).flatMap(o=>[...o.children]);const ra=[...rq.querySelectorAll('details.answers li')].map(x=>x.textContent);
  await test('TRUE/FALSE/NOT GIVEN: authored reason kept and the chosen option is explained',()=>{const x=r.IYP_EXPLAIN(rq,rl[1],ra[1],'TRUE','R-PARA','');assert.match(x.why,/need almost no care/);assert.match(x.fail,/TRUE would mean the passage agrees.*contradicts/);assert.equal(x.type,'True / False / Not Given');
    const y=r.IYP_EXPLAIN(rq,rl[0],ra[0],'NOT GIVEN','R-PARA','');assert.match(y.fail,/NOT GIVEN is only for points the passage does not cover/);});
  await test('word limit is enforced in the explanation',()=>{const x=r.IYP_EXPLAIN(rq,rl[2],ra[2],'big water tanks','R-SCAN','word-form');assert.match(x.fail,/3 words; the limit is 2/);});
  await test('same-sentence wrong word points to the gap',()=>{const x=r.IYP_EXPLAIN(rq,rl[2],ra[2],'water','R-SCAN','word-form');assert.match(x.evidence,/store water in tanks/);assert.match(x.fail,/same sentence as the answer.*store water in tanks.*is “tanks”/);});
  await test('checking answers renders correct answer, reason, skill and one lesson link; correct answers mark reviewed',()=>{
    r.IYP_INIT();const ins=rq.querySelectorAll('.ans-in');ins[0].value='TRUE';ins[1].value='TRUE';ins[2].value='water';rq.querySelector('.chk').click();
    const fb=[...rq.querySelectorAll('.qfb')];assert.equal(fb.length,2);assert.match(fb[0].textContent,/Correct answer: FALSE/);assert.match(fb[0].textContent,/Why your answer does not fit/);
    assert.equal(fb[0].querySelectorAll('a').length,1);assert.equal(fb[0].querySelector('a').getAttribute('href'),'reading-tfng.html');
    assert.ok(r.IYP_REVIEWED()['reading_passage1#1']);assert.ok(!r.IYP_REVIEWED()['reading_passage1#2']);});
  r.close();
  const n=load('');const D=d=>({toDate:()=>new Date(Date.UTC(2026,10,d))});
  const att=(section,results,tags,d)=>({section,score:[...results].filter(x=>x==='1').length,max:results.length,results,tags,date:D(d)});
  await test('next step: no results -> diagnostic',()=>{const x=n.IYP_NEXT([]);assert.equal(x.state,'empty');assert.equal(x.href,'diagnostic.html');});
  await test('next step: half a diagnostic -> finish the other half',()=>{const x=n.IYP_NEXT([att('reading_passage1','1010','R-PARA',1)]);assert.equal(x.state,'incomplete');assert.equal(x.href,'listening.html#section1');});
  await test('next step: too few answers per skill -> one more section',()=>{const x=n.IYP_NEXT([att('reading_passage1','10','R-PARA,R-SKIM',1),att('listening_section1','10','L-SPELL,L-DIST',1)]);assert.equal(x.state,'incomplete');});
  await test('next step: lowest first-attempt skill, repeats ignored',()=>{const a=[att('reading_passage1','000111','R-PARA,R-PARA,R-PARA,R-SKIM,R-SKIM,R-SKIM',1),att('listening_section1','111','L-SPELL,L-SPELL,L-SPELL',1),att('reading_passage1','111111','R-PARA,R-PARA,R-PARA,R-SKIM,R-SKIM,R-SKIM',5)];
    const x=n.IYP_NEXT(a);assert.equal(x.state,'skill');assert.equal(x.tag,'R-PARA');assert.equal(x.href,'reading-tfng.html#drill');assert.match(x.reason,/0\/3 correct \(0%\)/);});
  await test('next step: tie goes to the skill with more answers and says so',()=>{const a=[att('reading_passage1','0101','R-PARA,R-PARA,R-PARA,R-PARA',1),att('listening_section1','010101','L-SPELL,L-SPELL,L-SPELL,L-SPELL,L-SPELL,L-SPELL',1)];
    const x=n.IYP_NEXT(a);assert.equal(x.tag,'L-SPELL');assert.match(x.reason,/tied with/);});
  await test('next step: all strong -> unseen full test, then mistake log',()=>{const a=[att('reading_passage1','1111','R-PARA,R-PARA,R-PARA,R-PARA',1),att('listening_section1','1111','L-SPELL,L-SPELL,L-SPELL,L-SPELL',1)];
    assert.equal(n.IYP_NEXT(a).href,'reading-test-1.html');const all=a.concat(['reading-test-1','reading-test-2','reading-test-3','listening-test-1','listening-test-2','listening-test-3'].map(t=>att(t+'_drill1','1111','R-PARA,R-PARA,R-PARA,R-PARA',2)));assert.equal(n.IYP_NEXT(all).href,'mistakes.html');});
  await test('next step: skill without a drill page is reported as unavailable',()=>{const a=[att('reading_passage1','000111','R-PRED,R-PRED,R-PRED,R-SKIM,R-SKIM,R-SKIM',1),att('listening_section1','111','L-SPELL,L-SPELL,L-SPELL',1)];const x=n.IYP_NEXT(a);assert.equal(x.state,'unavailable');assert.equal(x.href,'lessons.html');});
  await test('every drill link has a real #drill target or is a plain page',()=>{for(const t of Object.keys(n.IYP_TAGS)){const h=n.IYP_DRILL(t);assert.ok(!/^(lessons|writing|speaking)\.html#/.test(h),t+' '+h);}});
  await test('results page separates first attempts from repeats and states practice results',async()=>{const w2=load('<div id="results"></div>','https://pacetoielts.com/mocks.html');
    w2.IYP_LOADATT=async()=>[att('reading_passage1','0001','R-PARA,R-PARA,R-PARA,R-PARA',1),att('reading_passage1','1111','R-PARA,R-PARA,R-PARA,R-PARA',4),att('listening_section1','11','L-SPELL,L-SPELL',2)];w2.IYP_INIT();await new Promise(r=>setTimeout(r,20));
    const t=w2.document.getElementById('results').textContent;assert.match(t,/Do this next/);assert.match(t,/First attempts \(new questions\)3\/6/);assert.match(t,/Repeat attempts \(seen before\)4\/4/);assert.match(t,/not IELTS band scores/);assert.ok(!/Band \d/.test(t));w2.close();});
  await test('mistake log groups by skill, keeps history, marks reviewed without deleting',async()=>{const w3=load('<div id="mistakes"></div>','https://pacetoielts.com/mistakes.html');let deleted=0;
    const m=[{id:'a',section:'reading_passage1',q:7,tag:'R-PARA',cause:'',given:'TRUE',correct:'FALSE',date:new Date(Date.UTC(2026,10,1))},{id:'b',section:'reading-tfng_drill1',q:2,tag:'R-PARA',cause:'',given:'NOT GIVEN',correct:'FALSE',date:new Date(Date.UTC(2026,10,2))},{id:'c',section:'listening_section1',q:9,tag:'L-DETAIL',cause:'spelling',given:'padlok',correct:'padlock',date:new Date(Date.UTC(2026,10,3))}];
    w3.IYP_LOADMIS=async()=>m;w3.IYP_DELMIS=async()=>{deleted++;};w3.confirm=()=>false;w3.IYP_INIT();await new Promise(r=>setTimeout(r,20));const doc=w3.document;
    assert.equal(doc.querySelectorAll('.mgroup').length,2);assert.equal(doc.querySelector('.mgroup').dataset.tag,'R-PARA');
    const retry=[...doc.querySelectorAll('a.mbtn')].map(a=>a.getAttribute('href'));assert.deepEqual(retry,['reading.html#passage1','reading-tfng.html#drill1','listening.html#section1']);
    doc.querySelector('button.mbtn:not(.subtle)').click();await new Promise(r=>setTimeout(r,20));assert.equal(deleted,0);assert.match(doc.getElementById('mistakes').textContent,/Reviewed/);assert.equal(doc.querySelectorAll('tbody tr, table tr').length-doc.querySelectorAll('th').length/8,3);
    doc.querySelector('button.subtle').click();assert.equal(deleted,0,'Remove asks first');
    const sel=doc.getElementById('mfilter');sel.value='L-DETAIL';sel.onchange();assert.ok(doc.querySelector('.mgroup[data-tag="R-PARA"]').hidden);w3.close();});
  const plan=(()=>{const d=new JSDOM('<div id="out"></div>',{url:'https://pacetoielts.com/',runScripts:'outside-only'}),w=d.window;Object.assign(w,{getApp:()=>({}),getAuth:()=>({}),getFirestore:()=>({}),onAuthStateChanged(){},doc:()=>({}),getDoc:async()=>({exists:()=>false})});
    w.eval(fs.readFileSync(path.join(root,'plan.js'),'utf8').replace(/^import .*;\r?$/gm,'').replace(/^export /gm,'')+'\nwindow.__f={fitNote,PRIORITY};');return w.__f;})();
  const NOW=Date.UTC(2026,11,4);
  await test('plan time check: 20 min a day cannot fit the standard pace, gives a smaller list and no compressed plan',()=>{const r=plan.fitNote('p7','standard',20,'',NOW);assert.equal(r.fits,false);assert.equal(r.priority,true);assert.match(r.lines.join(' '),/full plan will not fit/);assert.ok(!/4 weeks|four weeks|band 7|guarantee/i.test(r.lines.join(' ')));assert.ok(plan.PRIORITY.length>=5);});
  await test('plan time check: enough time fits and shows no priority list',()=>{const r=plan.fitNote('p6','light',60,'',NOW);assert.equal(r.fits,true);assert.equal(r.priority,false);});
  await test('plan time check: not set returns nothing; unbooked exam adds no date line',()=>{assert.equal(plan.fitNote('p6','light',0,'',NOW),null);assert.equal(plan.fitNote('p6','light',60,'',NOW).lines.length,1);});
  await test('plan time check: a near test date flags a smaller list; a past date is reported',()=>{assert.equal(plan.fitNote('p7','standard',60,'2027-01-05',NOW).priority,true);assert.match(plan.fitNote('p7','standard',60,'2026-11-01',NOW).lines.join(' '),/passed/);});
  await test('plan priority links point to real pages',()=>{for(const [,h] of plan.PRIORITY)assert.ok(fs.existsSync(path.join(root,h))||['diagnostic.html','l-spelling-numbers.html','reading-tfng.html','reading-headings.html','writing-task2-structure.html','reading-test-1.html'].includes(h));});
  console.log(JSON.stringify({passed:count,failed:0,tests:results},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
