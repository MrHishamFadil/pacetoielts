// Quizzes with per-question feedback, micro-skill tags, mistake log, results dashboard, quick-nav.
// All learner data is rendered with textContent (never innerHTML).
(function(){
const TAGS={'L-PRED':'Predicting the answer type','L-KEY':'Hearing key words and paraphrase','L-DETAIL':'Catching specific detail','L-DIST':'Avoiding distractors','L-OPIN':'Recognising opinion and attitude','L-SPELL':'Spelling and numbers','R-PREV':'Previewing a text','R-PRED':'Predicting content','R-SKIM':'Skimming for gist','R-SCAN':'Scanning for detail','R-INT':'Inference','R-PARA':'Recognising paraphrase','R-COH':'Following cohesion','R-OPIN':'Writer\u2019s views and claims','W1-OV':'Overview','W1-FEAT':'Selecting key features','W1-COMP':'Comparisons','W1-TREND':'Trend language','W1-PREC':'Data precision','W1-PASS':'Passive and process language','W2-QAN':'Question analysis','W2-POS':'Clear position','W2-IDEA':'Idea development','W2-COH':'Coherence and cohesion','W2-LR':'Lexical resource','W2-GRA':'Grammatical range and accuracy','S-FLU':'Fluency','S-COH':'Coherence','S-LR':'Lexical resource','S-GRA':'Grammatical range and accuracy','S-PRON':'Pronunciation','S-EXT':'Extending answers','S-P3DISC':'Part 3 discussion','V-MEAN':'Vocabulary: meaning','V-USE':'Vocabulary: use'};
window.IYP_TAGS=TAGS;
// Each micro-skill points to the existing page whose drills practise that question type.
const LESSON={'L-PRED':'l-predicting.html','L-KEY':'l-keywords.html','L-DETAIL':'l-specific-info.html','L-DIST':'l-distractors.html','L-OPIN':'l-attitude.html','L-SPELL':'l-spelling-numbers.html','R-COH':'r-cohesion.html','R-INT':'reading-multiple-choice.html','R-PARA':'reading-tfng.html','R-OPIN':'reading-tfng.html','R-SKIM':'reading-headings.html','R-SCAN':'reading-short-answer.html','R-PREV':'lessons.html','R-PRED':'lessons.html','W1-OV':'writing-task1-overview.html','W1-FEAT':'writing-task1-overview.html','W1-COMP':'writing-task1-data.html','W1-TREND':'writing-task1-data.html','W1-PREC':'writing-task1-data.html','W1-PASS':'writing-task1-process.html','W2-QAN':'writing-task2-structure.html','W2-POS':'writing-task2-structure.html','W2-IDEA':'writing-task2-structure.html','V-MEAN':'vocabulary.html','V-USE':'vocabulary.html'};
const lessonFor=t=>LESSON[t]||(t[0]==='W'?'writing.html':t[0]==='S'?'speaking.html':'lessons.html');
// Pages without a #drill section (lessons.html, writing.html, speaking.html, vocabulary.html) get the page itself.
const drillFor=t=>{const l=lessonFor(t);return /^(lessons|writing|speaking|vocabulary)\.html$/.test(l)?l:l+'#drill';};
window.IYP_DRILL=drillFor;
window.IYP_LESSON=lessonFor;
const FORM={'R-SKIM':'Choose the heading number (i, ii, iii\u2026) that sums up the whole paragraph, not one detail.','R-PARA':'Write TRUE, FALSE or NOT GIVEN exactly. NOT GIVEN means the text says nothing either way.','R-SCAN':'Copy words from the text, within the word limit, spelled exactly as written.','R-INT':'Write one letter only. The answer must be supported by the text, not by general knowledge.','R-COH':'The missing word must fit the grammar of the summary and agree with any reference word.','R-OPIN':'Write YES, NO or NOT GIVEN for the writer\u2019s views.','L-SPELL':'Write numbers as digits; spelling and plural endings must be exact.','L-DIST':'Write one letter only, the option the speakers finally agree on.','L-DETAIL':'Keep within the word limit and match the grammar around the gap.','L-KEY':'Write the words you hear, in the form the gap needs.','L-OPIN':'Choose the option that matches the speaker\u2019s feeling, not just their words.','L-PRED':'Check the gap needs the part of speech you wrote.'};
const STOP=new Set('the a an of to in on and or is are was were be been for with that this which what who by as at from it its their his her than more most some any each other into about should must can could will would does did do has have had not no only all both your you write words answer questions choose letter paragraph text complete'.split(' '));
const norm=s=>s.toLowerCase().replace(/&[a-z]+;/g,'').replace(/[.'"’()]/g,'').replace(/\s+/g,' ').trim();
function keys(a){const k=a.split(/:\s/)[0];const out=[];k.split(/\s*\/\s*/).forEach(o=>{out.push(norm(o));out.push(norm(o.replace(/\(.*?\)/g,'')));});return out.filter(Boolean);}
const NUMW={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50};
// Time answers keep an explicit time of day; ordinary words keep their boundaries.
function timeValue(x){let s=String(x).toLowerCase().replace(/[()’']/g,'').replace(/\s+/g,' ').trim(),mer=null;
  const m=s.match(/\s*(a\.?\s*m\.?|p\.?\s*m\.?|in the morning|in the afternoon|in the evening|at night)$/);
  if(m){mer=/^a\.?\s*m|morning/.test(m[1])?'am':'pm';s=s.slice(0,m.index).trim();}
  if(s==='noon')return {h:12,min:0,mer:'pm'};
  if(s==='midnight')return {h:12,min:0,mer:'am'};
  const w=t=>t in NUMW?NUMW[t]:(/^\d+$/.test(t)?+t:null);let h,min=0,n;
  if(n=s.match(/^(half past|quarter past|quarter to) (\w+)$/)){h=w(n[2]);if(h==null||h<1||h>12)return null;min=n[1]==='half past'?30:n[1]==='quarter past'?15:45;if(n[1]==='quarter to')h=(h+10)%12+1;}
  else if(n=s.match(/^(\w+) ?o ?clock$/)){h=w(n[1]);}
  else if(n=s.match(/^(\d{1,2})(?:\s*[:.]\s*(\d{2}))?$/)){h=+n[1];min=+(n[2]||0);}
  else if(n=s.match(/^(\w+) (fifteen|thirty|forty[- ]?five)$/)){h=w(n[1]);min=n[2]==='fifteen'?15:n[2]==='thirty'?30:45;}
  else return null;
  if(h==null||h<0||h>23||min>59||(mer&&(h<1||h>12)))return null;
  return {h,min,mer};}
function sameTime(a,b){if(a.min!==b.min)return false;
  const hours=t=>t.mer?(t.h%12+(t.mer==='pm'?12:0)):t.h;
  if((a.mer&&b.mer)||a.h>12||b.h>12||a.h===0||b.h===0)return hours(a)===hours(b);
  return a.h===b.h;}
function canon(x){let s=norm(String(x));if(s in NUMW)return String(NUMW[s]);
  const m=s.match(/^(twenty|thirty|forty|fifty)[- ]?(one|two|three|four|five|six|seven|eight|nine)$/);
  return m?String(NUMW[m[1]]+NUMW[m[2]]):s;}
const TYPES=[['number','numbers','price','amount','cost','figure','money','sum','digit','digits','numeral','quantity'],['plural noun','plural nouns','plural','noun','nouns','plural noun form'],['noun','nouns','singular noun','plural noun','thing','object'],['adjective','adj','adjectives','describing word'],['verb','verbs','action'],['adverb','adverbs'],['date','day','dates'],['time','times','hour','clock time'],['name','names','proper noun','person'],['place','location','places']];
function typeOk(v,k){const t=k.map(x=>x.toLowerCase().trim());return TYPES.some(g=>t.some(x=>x===g[0])&&g.includes(v.toLowerCase().trim()));}
window.IYP_MATCH=function(given,answer){const v=norm(given);if(!v)return false;const k=keys(answer);if(typeOk(v,k))return true;
  const gt=timeValue(given);
  return answer.split(/:\s/)[0].split('/').some(o=>{
    const at=timeValue(o);if(gt&&at)return sameTime(gt,at);
    // Do not erase a time-of-day qualifier through the optional-word fallback.
    return [o,o.replace(/\(.*?\)/g,'')].some(r=>{const x=norm(r);return x===v||(x.length>2&&v.replace(/^the /,'')===x.replace(/^the /,''))||canon(r)===canon(given);});});};
function lev(a,b){const m=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let p=m[0];m[0]=i;for(let j=1;j<=b.length;j++){const t=m[j];m[j]=Math.min(m[j]+1,m[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t;}}return m[b.length];}
function tagFor(q,li,ans,i){
  if(q.dataset.tags){const t=q.dataset.tags.split(',');return t[i%t.length];}
  let h=li.closest('ol');while(h&&!/^H[23]$/.test(h.tagName))h=h.previousElementSibling;const ht=h?h.textContent.toLowerCase():'';
  if(location.pathname.includes('listening')){const a=ans.split(/:\s/)[0].trim();return /\d/.test(a)?'L-SPELL':/^[A-H]$/.test(a)?'L-DIST':'L-DETAIL';}
  if(ht.includes('heading'))return 'R-SKIM';if(ht.includes('true'))return 'R-PARA';if(ht.includes('yes'))return 'R-OPIN';if(ht.includes('multiple'))return 'R-INT';if(ht.includes('summary'))return 'R-COH';return 'R-SCAN';}
// Whole-word search in normalised text; numbers also match their spelled-out form.
const NUMR=Object.fromEntries(Object.entries(NUMW).map(([k,v])=>[String(v),k]));
function inText(text,word){const w=norm(String(word||''));if(!w)return false;const t=' '+norm(text).replace(/[^a-z0-9£$%:/ -]/g,' ')+' ';
  const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const forms=[w];if(NUMR[w])forms.push(NUMR[w]);if(w in NUMW)forms.push(String(NUMW[w]));
  return forms.some(f=>new RegExp('[^a-z0-9]'+esc(f)+'[^a-z0-9]').test(t));}
function cause(given,correct,tag,transcript){
  const g=norm(given),c=norm(correct.split(/:\s/)[0].split('/')[0]);if(!g)return '';
  if(g.replace(/s$/,'')===c.replace(/s$/,''))return 'plural';
  // A wrong figure that the speaker actually says is a distractor, not a misheard number.
  if(transcript&&inText(transcript,given)&&!inText(c,given))return 'distractor';
  if(/\d/.test(c)&&/\d/.test(g))return 'number';
  if(lev(g,c)<=2)return 'spelling';
  if(tag==='L-OPIN')return 'attitude';
  if(transcript&&transcript.includes(g))return 'distractor';
  if(tag.startsWith('L-'))return 'paraphrase';return 'word-form';}
const CAUSE={distractor:'You wrote something that was mentioned but then rejected or changed (a distractor).',spelling:'Very close: a spelling slip costs the mark.',plural:'Check singular/plural: the -s ending matters.',number:'Number confusion: check teen/ty stress and the final figure the speaker confirmed.',attitude:'The speaker\u2019s attitude differs from the literal words.',paraphrase:'The audio used different words with the same meaning; listen for meaning, not matching words.','word-form':'Check the word form and the word limit.'};
function mk(t,c,x){const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=String(x);return e;}
function link(href,text){const a=mk('a',null,text);a.href=href;return a;}
// ---- Item review: correct answer, evidence, why the chosen answer fails, skill, one lesson link.
const ROMAN=['i','ii','iii','iv','v','vi','vii','viii','ix','x','xi','xii'];
function sentences(text){return String(text).replace(/\s+/g,' ').split(/(?<=[.!?])\s+|(?=\b[A-Z][A-Z]+:\s)/).map(x=>x.trim()).filter(x=>x.length>3);}
// Evidence comes only from the item's own passage or transcript; never from the questions.
function sourceOf(q){const tr=q.querySelector('.transcript')||[...q.querySelectorAll('details:not(.answers)')][0];
  if(tr){const parts=[...tr.children].filter(c=>c.tagName!=='SUMMARY').map(c=>c.textContent);const sm=tr.querySelector('summary');
    return {kind:'transcript',text:parts.length?parts.join(' '):tr.textContent.replace(sm?sm.textContent:'','')};}
  const ps=[...q.querySelectorAll('p')].filter(p=>!p.closest('ol,details,.toolbar,.qfb')&&p.textContent.length>=100);
  return {kind:'passage',text:ps.map(p=>p.textContent).join(' ')};}
const cwords=t=>[...new Set((norm(String(t||'')).match(/[a-z][a-z-]{3,}/g)||[]).filter(w=>!STOP.has(w)))];
// Among sentences that contain the phrase, prefer the one sharing most words with the question.
function findSentence(text,phrases,qtext){const ss=sentences(text).map(x=>[x,x.replace(/^[A-Z][A-Z]+:\s*/,'')]);const qw=cwords(qtext);
  const score=b=>{const n=norm(b);return qw.filter(w=>n.includes(w.replace(/s$/,''))).length;};
  for(const ph of phrases){if(!ph||(norm(ph).length<2&&!/\d/.test(ph)))continue;const hits=ss.filter(([,b])=>inText(b,ph));if(!hits.length)continue;
    hits.sort((a,b)=>score(b[1])-score(a[1]));const hit=hits[0][0];return hit.length>260?hit.slice(0,257)+'\u2026':hit;}
  return '';}
// For option letters: the sentence sharing most content words with the option text (at least 2 and 60%).
function closestSentence(text,opt){const ow=cwords(opt);if(ow.length<2)return '';let best='',bs=0;
  sentences(text).forEach(x=>{const n=norm(x);const k=ow.filter(w=>n.includes(w.replace(/(es|s)$/,''))).length;if(k>bs){bs=k;best=x;}});
  return bs>=2&&bs/ow.length>=0.6?(best.length>260?best.slice(0,257)+'\u2026':best):'';}
function optionsFor(li){const out={};const lt=li.textContent;
  for(const m of lt.matchAll(/(?:^|\s)([A-H])[.)]\s+(.+?)(?=\s+[A-H][.)]\s|$)/g))out[m[1]]=m[2].trim();
  if(Object.keys(out).length)return out;
  let e=li.closest('ol');e=e&&e.previousElementSibling;
  for(let k=0;e&&k<4;k++,e=e.previousElementSibling){if(e.tagName==='H3')break;if(e.tagName!=='P')continue;
    e.innerHTML.split(/<br\s*\/?>/i).map(x=>x.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').trim()).forEach(line=>{const m=line.match(/^([A-H]|[ivx]{1,4})[.)]?\s+(.{2,})$/);if(m)out[m[1]]=m[2];});
    if(Object.keys(out).length)break;}
  return out;}
function qtype(li){let h=li.closest('ol');while(h&&h.tagName!=='H3')h=h.previousElementSibling;return h?h.textContent.replace(/^Questions?\s*[\d\u2013\u2014-]+\s*:?\s*/i,'').trim():'';}
function wordLimit(li){let e=li.closest('ol');for(let k=0;e&&k<4;k++){e=e.previousElementSibling;if(!e)break;const m=e.textContent.match(/NO MORE THAN (ONE|TWO|THREE) WORDS?|ONE WORD ONLY/i);if(m)return /ONE WORD ONLY/i.test(m[0])?1:{ONE:1,TWO:2,THREE:3}[m[1].toUpperCase()];if(e.tagName==='H3')break;}return 0;}
const TFN={TRUE:'agrees with',FALSE:'contradicts',YES:'agrees with',NO:'contradicts'};
function tfReason(given,correct){const g=given.trim().toUpperCase().replace(/\s+/g,' '),c=correct.toUpperCase();const who=/YES|NO(?! GIVEN)/.test(c+g)?'the writer\u2019s view':'the passage';
  if(!/^(TRUE|FALSE|YES|NO|NOT GIVEN)$/.test(g))return `Write ${/YES|NO(?! GIVEN)/.test(c)?'YES, NO':'TRUE, FALSE'} or NOT GIVEN exactly; \u201c${given}\u201d is not one of the options.`;
  if(c==='NOT GIVEN')return `${g} would mean ${who} ${TFN[g]} the statement. The passage does not say this either way, so choosing ${g} adds information that is not in the text.`;
  if(g==='NOT GIVEN')return `NOT GIVEN is only for points the passage does not cover. Here ${who} does deal with the point and ${TFN[c]} the statement, so the answer is ${c}.`;
  return `${g} would mean ${who} ${TFN[g]} the statement, but it actually ${TFN[c]} it.`;}
function explain(q,li,ansText,given,tag,cz,src){
  const key=ansText.split(/:\s/)[0].trim(),authored=ansText.includes(': ')?ansText.split(/:\s/).slice(1).join(': ').trim():'';
  src=src||sourceOf(q);const where=src.kind==='transcript'?'transcript':'passage';const opts=optionsFor(li);const g=String(given).trim();
  const isLetter=/^[A-H]$/.test(key),isRoman=ROMAN.includes(key.toLowerCase()),isTF=/^(TRUE|FALSE|NOT GIVEN|YES|NO)$/i.test(key);
  let why=authored,evidence='',auto=false;
  if(!why){const ph=isLetter||isRoman?[opts[key]||opts[key.toLowerCase()]]:key.split(/\s*\/\s*/).flatMap(o=>[o,o.replace(/\(.*?\)/g,'').trim()]);
    if(!isTF){const tv=timeValue(key.split('/')[0].replace(/[()]/g,''));if(tv&&NUMR[String(tv.h%12||12)]){const hw=NUMR[String(tv.h%12||12)],mw={0:[hw+' oclock',hw+' o’clock'],15:[hw+' fifteen','quarter past '+hw],30:[hw+' thirty','half past '+hw],45:[hw+' forty-five']}[tv.min]||[];ph.push(...mw);}
    evidence=findSentence(src.text,ph,li.textContent)||(isLetter||isRoman?'':'');if(!evidence&&isLetter&&ph[0])evidence=closestSentence(src.text,ph[0]);auto=!!evidence;}}
  let fail='';const gk=g.toUpperCase();
  if(isTF)fail=tfReason(g,key.toUpperCase());
  else if(isLetter||isRoman){const o=opts[g]||opts[g.toLowerCase()]||opts[gk];const label=isRoman?g.toLowerCase():gk;
    if(o){const s=/^[A-Z][a-z]+$/.test(o)?'':(findSentence(src.text,[o],li.textContent)||closestSentence(src.text,o));fail=`You chose ${label} (\u201c${o}\u201d). `+(s?`It is linked to this part of the ${where}: \u201c${s}\u201d, but that is not what this question asks.`:`That option does not match what the ${where} says for this question.`);}
    else fail=`\u201c${g}\u201d is not one of the options. Write ${isRoman?'the heading number (i, ii, iii\u2026)':'one letter only'}.`;}
  else{const lim=wordLimit(li),n=g.split(/\s+/).filter(Boolean).length;
    if(lim&&n>lim)fail=`Your answer has ${n} words; the limit is ${lim}, so it cannot score even if the words are right.`;
    else if(cz==='spelling')fail=`\u201c${g}\u201d is very close to \u201c${key.split('/')[0].trim()}\u201d, but a misspelt answer scores zero.`;
    else if(cz==='plural')fail=`The singular/plural ending is different from the answer; the -s must match the ${where}.`;
    else{const s=findSentence(src.text,[g],li.textContent);
      if(s&&s===evidence)fail=`\u201c${g}\u201d is in the same sentence as the answer (\u201c${s}\u201d), but it is a different detail. The answer for this question is \u201c${key.split('/')[0].replace(/\(.*?\)/g,'').trim()}\u201d.`;
      else if(s)fail=`\u201c${g}\u201d does appear in the ${where}: \u201c${s}\u201d, but it belongs to a different detail, so it does not answer this question.`;
      else if(cz==='number')fail=`The figure \u201c${g}\u201d is not the one given for this question; check the final figure the speaker confirms.`;
      else fail=`\u201c${g}\u201d is not in the ${where} in this form`+(evidence||why?'; compare it with the evidence above.':'.');}}
  const ty=qtype(li);return {key,why,evidence,auto,fail,type:/^questions?$/i.test(ty)?'':ty,tag,lesson:lessonFor(tag),covered:!!(why||evidence)};}
// Answer form for completion items: use the word limit stated in that item's own instructions
// (for example "ONE WORD AND/OR A NUMBER"), instead of the skill-tag text, which can say "Write one letter only".
function wordLimitText(li){
  const LIMIT=/(NO MORE THAN (?:ONE|TWO|THREE) WORDS?(?: AND\/OR A NUMBER)?(?: FROM THE PASSAGE)?|ONE WORD ONLY(?: FROM THE PASSAGE)?|(?:ONE|TWO|THREE) WORDS? AND\/OR A NUMBER)/i;
  const LETTER=/(correct letter|choose the correct|one letter)/i;
  const ol=li.closest('ol');if(!ol)return '';
  const q=li.closest('.quiz')||document.body;
  const num=+(ol.getAttribute('start')||1)+[...ol.children].indexOf(li);
  let e=ol;
  for(let k=0;k<8&&e;k++){
    let s=e.previousElementSibling;const ps=[];while(s){ps.push(s);s=s.previousElementSibling;}
    for(const p of ps){
      if(p.matches('details.transcript,.transcript')||p.querySelector('details.transcript,.transcript'))continue;
      const pc=p.cloneNode(true);pc.querySelectorAll('.qfb,.fb,.toolbar').forEach(x=>x.remove());
      const t=pc.textContent.replace(/\s+/g,' ').trim();
      const parts=[...t.matchAll(/Questions?\s*(\d+)\s*[\u2013\u2014-]\s*(\d+)\s*:/gi)];
      let seg=null;
      if(parts.length>1){for(let i=0;i<parts.length;i++){const a=+parts[i][1],b=+parts[i][2];if(num>=a&&num<=b){seg=t.slice(parts[i].index,i+1<parts.length?parts[i+1].index:t.length);break;}}
        if(seg===null)continue;}
      else seg=t;
      const ml=seg.search(LIMIT),mc=seg.search(LETTER);
      if(ml<0&&mc<0)continue;
      if(mc>=0&&(ml<0||mc<ml))return '';
      return seg.match(LIMIT)[1].toUpperCase().replace(/\s+/g,' ');
    }
    if(e===q)break;e=e.parentElement;}
  return '';}
function answerForm(li,ansText,tag){
  const base=FORM[tag]||'';
  if(!/listening|pt-l1-t1|(^|\/)l-distractors\.html$/.test(location.pathname))return base;
  // pt-l1-t1: only its Listening sections; its Reading completion feedback keeps the existing text.
  if(/pt-l1-t1/.test(location.pathname)){const sq=li.closest('.quiz');if(!sq||!/^listening/.test(sq.id||''))return base;}
  const key=ansText.split(/:\s/)[0].trim();
  if(/^[A-H]$/.test(key)||/^(TRUE|FALSE|NOT GIVEN|YES|NO)\b/i.test(key))return base;
  if(/(^|\s)A[.)]\s/.test(li.textContent)&&/(^|\s)B[.)]\s/.test(li.textContent))return base;
  const wl=wordLimitText(li);if(wl)return wl;
  // l-distractors lesson: its two gap-fill items have no stated word limit, so use a neutral gap-fill line instead of the L-DIST letter text.
  if(/(^|\/)l-distractors\.html$/.test(location.pathname)&&/^Write one letter only/.test(base)&&li.querySelector('input')&&/_{2,}/.test(li.textContent))return 'Write the word or number you hear, spelled correctly.';
  return base;}
window.IYP_EXPLAIN=explain;window.IYP_TEXT={inText,sentences,sourceOf,findSentence};
function feedback(q,li,ansText,given,tag,cz,src){
  const x=explain(q,li,ansText,given,tag,cz,src);const box=mk('div','qfb');box.setAttribute('role','note');
  const rows=[['Correct answer',x.key]];
  if(x.why)rows.push(['Why this is the answer',x.why]);
  else if(x.evidence)rows.push([src&&src.kind==='transcript'||/transcript/i.test(sourceOf(q).kind)?'Where you hear it':'Where it is in the passage','\u201c'+x.evidence+'\u201d']);
  else rows.push(['Why this is the answer','No worked explanation for this item yet. Open the '+(sourceOf(q).kind==='transcript'?'transcript':'passage')+' and find the words that match the question.']);
  if(x.fail)rows.push(['Why your answer does not fit',x.fail]);
  rows.push(['Skill',`${tag} \u00b7 ${TAGS[tag]||''}${x.type?' ('+x.type+')':''}`]);
  const af=answerForm(li,ansText,tag);if(af)rows.push(['Answer form',af]);
  if(cz&&tag.startsWith('L-')&&cz!=='spelling'&&cz!=='plural'&&cz!=='distractor')rows.push(['Likely cause',CAUSE[cz]]);
  rows.forEach(([k,v])=>{const p=mk('p');p.append(mk('strong',null,k+': '),v);box.append(p);});
  const p=mk('p');p.append(mk('strong',null,'Next: '),link(lessonFor(tag),'Review '+(TAGS[tag]||'this skill').toLowerCase()+' \u2192'));box.append(p);li.append(box);}
// Correct answers on a re-check, or "Mark reviewed", mark matching logged mistakes as reviewed. The account copy is an
// optional reviewedAt added once to the student's own mistake (rules allow nothing else); this device's copy is the fallback.
// The original mistake, attempt history and scores are never changed.
const RK='pti_reviewed';const FB='https://www.gstatic.com/firebasejs/10.12.2/';
async function writeReviewed(ids){if(window.IYP_REVIEWMIS)return window.IYP_REVIEWMIS(ids);
  const [a,au,f]=await Promise.all([import(FB+'firebase-app.js'),import(FB+'firebase-auth.js'),import(FB+'firebase-firestore.js')]);
  const app=a.getApp(),u=au.getAuth(app).currentUser;if(!u)return;const db=f.getFirestore(app);
  await Promise.all(ids.map(id=>f.updateDoc(f.doc(db,'users',u.uid,'mistakes',id),{reviewedAt:f.serverTimestamp()}).catch(()=>{})));}
async function cloudReview(list){try{const ids=list.filter(x=>x&&x.id&&!x.reviewedAt).map(x=>x.id);if(ids.length)await writeReviewed(ids);}catch(e){}}
function revDate(x){const r=x&&x.reviewedAt;return r?(typeof r.toDate==='function'?r.toDate():r instanceof Date?r:null):null;}
function reviewed(){try{return JSON.parse(localStorage.getItem(RK)||'{}')||{};}catch(e){return {};}}
function markReviewed(k){try{const r=reviewed();r[k]=new Date().toISOString();localStorage.setItem(RK,JSON.stringify(r));}catch(e){}}
window.IYP_REVIEWED=reviewed;
window.IYP_INIT=function(){
document.querySelectorAll('.quiz').forEach(q=>{
  const qs=[...q.querySelectorAll('ol')].filter(o=>!o.closest('details')).flatMap(o=>[...o.children]);
  const as=[...q.querySelectorAll('details.answers li')];
  if(!qs.length||qs.length!==as.length) return;
  const qtext=qs.map(li=>li.textContent);const tags=qs.map((li,i)=>tagFor(q,li,as[i].textContent,i));
  const tr=(q.querySelector('.transcript')||q.querySelector('details:not(.answers)')||{textContent:''}).textContent.toLowerCase();const src=sourceOf(q);
  qs.forEach((li,i)=>{const inp=mk('input','ans-in');inp.placeholder='Your answer';inp.setAttribute('aria-label','Answer '+(i+1));inp.dataset.k=JSON.stringify(keys(as[i].textContent));inp.dataset.i=i;li.append(inp);li.append(mk('span','fb'));});
  const bar=mk('div','toolbar');const mins=+q.dataset.min||20;
  const chk=mk('button','gold chk','Check answers'),sc=mk('span','score',`Score: \u2013/${qs.length}`),tmb=mk('button','tm',`Start ${mins}:00 timer`),tm=mk('span','timer'),rs=mk('button','rs','Reset');
  bar.append(chk,sc,tmb,tm,rs);if(q.dataset.shuffle!==undefined){const sh=mk('button','rs','Shuffle and try again');bar.append(sh);sh.onclick=()=>{rs.onclick();const ord=qs.map((_,k)=>k).sort(()=>Math.random()-.5);const qp=qs[0].parentNode,ap=as[0].parentNode;ord.forEach(k=>{qp.append(qs[k]);ap.append(as[k]);});};}q.insertBefore(bar,q.children[1]);
  let t0=Date.now(),iv=null;const sid=location.pathname.split('/').pop().replace('.html','')+'_'+q.id;
  chk.onclick=()=>{let n=0;const given=[],right=[],okKeys=[];q.querySelectorAll('.qfb').forEach(x=>x.remove());
    const ins=[...q.querySelectorAll('.ans-in')];if(!ins.some(x=>x.value.trim())){sc.textContent='Type at least one answer first.';return;}
    ins.forEach((inp,_k)=>{const i=+inp.dataset.i;if(!inp.value.trim()){inp.className='ans-in';inp.nextSibling.className='fb';inp.nextSibling.textContent='';given[i]='';right[i]='0';return;}const ok=window.IYP_MATCH(inp.value,as[i].textContent);
      inp.classList.toggle('ok',ok);inp.classList.toggle('bad',!ok);const fb=inp.nextSibling;fb.className='fb '+(ok?'ok':'bad');fb.textContent=ok?'\u2713 Correct':'\u2717 Answer: '+as[i].textContent.split(/:\s/)[0];
      if(ok){n++;markReviewed(sid+'#'+(i+1));okKeys.push(sid+'#'+(i+1));}else{const cz=cause(inp.value,as[i].textContent,tags[i],tr);feedback(q,qs[i],as[i].textContent,inp.value,tags[i],cz,src);
        window.IYP_MISTAKE&&window.IYP_MISTAKE({section:sid,q:i+1,tag:tags[i],cause:tags[i].startsWith('L-')?cz:'',given:inp.value.slice(0,80),correct:as[i].textContent.split(/:\s/)[0].slice(0,120)}).catch(()=>{});}
      given[i]=inp.value.slice(0,80);right[i]=ok?'1':'0';});
    sc.textContent=`Score: ${n}/${qs.length}`;
    if(okKeys.length&&window.IYP_LOADMIS)window.IYP_LOADMIS().then(m=>cloudReview((m||[]).filter(x=>okKeys.includes(x.section+'#'+x.q)))).catch(()=>{});
    window.IYP_SAVE&&window.IYP_SAVE(sid,n,qs.length,q.querySelector('h2').textContent).catch(()=>{});
    window.IYP_ATTEMPT&&window.IYP_ATTEMPT({section:sid,score:n,max:qs.length,timeSec:Math.round((Date.now()-t0)/1000),given,correct:as.map(a=>a.textContent.split(/:\s/)[0].trim().slice(0,80)),results:right.join(''),tags:tags.join(',')}).catch(()=>{});
    if(iv){clearInterval(iv);iv=null;}};
  tmb.onclick=()=>{if(iv)clearInterval(iv);let s=mins*60;const t=()=>{tm.textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');if(s--<=0){clearInterval(iv);iv=null;tm.textContent="Time's up";}};t();iv=setInterval(t,1000);};
  rs.onclick=()=>{t0=Date.now();q.querySelectorAll('.qfb').forEach(x=>x.remove());q.querySelectorAll('.ans-in').forEach(i=>{i.value='';i.className='ans-in';i.nextSibling.textContent='';});sc.textContent=`Score: \u2013/${qs.length}`;if(iv)clearInterval(iv);iv=null;tm.textContent='';};
});
speedCtl();quicknav();dash();results();mistakes();if(location.hash){const t=document.getElementById(location.hash.slice(1));if(t)t.scrollIntoView();}};
function speedCtl(){const K='pti_speed';let r=1;try{const saved=Number(localStorage.getItem(K));if(saved===1||saved===0.85)r=saved;}catch(e){}
  document.querySelectorAll('main audio').forEach(au=>{if(/speaking-model/.test(au.getAttribute('src')||'')||au.dataset.spd)return;au.dataset.spd=1;
    au.preservesPitch=true;au.mozPreservesPitch=true;au.webkitPreservesPitch=true;
    const box=mk('div','speed');box.setAttribute('role','group');box.setAttribute('aria-label','Playback speed');box.append(mk('span','speed-l','Speed:'));
    const set=v=>{r=v;try{localStorage.setItem(K,String(v));}catch(e){}document.querySelectorAll('main audio[data-spd]').forEach(x=>{x.defaultPlaybackRate=v;x.playbackRate=v;});
      document.querySelectorAll('.speed button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.v===v)));};
    [1,0.85].forEach(v=>{const b=mk('button','speed-b',v===1?'1.0x':'0.85x');b.type='button';b.dataset.v=v;b.onclick=()=>set(v);box.append(b);});
    au.after(box);au.addEventListener('play',()=>{au.playbackRate=r;});});
  set0();function set0(){document.querySelectorAll('main audio[data-spd]').forEach(x=>{x.defaultPlaybackRate=r;x.playbackRate=r;});document.querySelectorAll('.speed button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.v===r)));}}
function quicknav(){const main=document.querySelector('main');const hs=[...main.querySelectorAll('section.quiz[id], h2[id]')];if(hs.length<3||main.querySelector('.qnav'))return;
  const n=mk('nav','qnav');n.setAttribute('aria-label','On this page');hs.forEach(h=>{const t=h.tagName==='H2'?h.textContent:(h.querySelector('h2')||h).textContent;n.append(link('#'+h.id,t.slice(0,40)));});
  const c=main.querySelector('.content');if(c)c.prepend(n);}
// ---- Journey: one "Do this next" step, first-attempt vs repeat results, mistake log by skill.
const TITLES={"l-attitude":"Attitude and opinion","l-completion":"Form, table and map completion","l-distractors":"Distractors","l-keywords":"Keywords and paraphrase","l-mcq-matching":"Multiple choice and matching","l-predicting":"Predicting answers","l-sections-1-2":"Listening Sections 1\u20132","l-sections-3-4":"Listening Sections 3\u20134","l-specific-info":"Specific information","l-spelling-numbers":"Spelling and numbers","listening-distractors":"Distractors and exact answers","listening-full-part":"Full Listening part","listening-map-labelling":"Map and plan labelling","listening-matching":"Listening matching","listening-multiple-choice":"Listening multiple choice","listening-note-completion":"Note completion","listening-sentence-completion":"Listening sentence completion","listening-test-1":"Full Listening test 1","listening-test-2":"Full Listening test 2","listening-test-3":"Full Listening test 3","r-cohesion":"Reading: cohesion","r-guessing-context":"Reading: meaning from context","reading-completion":"Sentence and summary completion","reading-full-passage-1":"Full passage: Science by the crowd","reading-headings":"Matching headings","reading-matching-info":"Matching information","reading-multiple-choice":"Reading multiple choice","reading-short-answer":"Short answers and flow charts","reading-test-1":"Full Reading test 1","reading-test-2":"Full Reading test 2","reading-test-3":"Full Reading test 3","reading-tfng":"True / False / Not Given","writing-task1-data":"Task 1: Describing data","writing-task1-overview":"Task 1: Overviews","writing-task1-process":"Task 1: Processes and maps","writing-task2-structure":"Task 2: Essay structure"};
function placeOf(sec){let m=String(sec).match(/^reading_passage(\d)$/);if(m)return {href:'reading.html#passage'+m[1],label:'Reading passage '+m[1]};
  m=String(sec).match(/^listening_section(\d)$/);if(m)return {href:'listening.html#section'+m[1],label:'Listening section '+m[1]};
  m=String(sec).match(/^([a-z0-9-]+)_drill(\d)$/);if(m)return {href:m[1]+'.html#drill'+m[2],label:(TITLES[m[1]]||m[1].replace(/-/g,' '))+(/test-\d|full/.test(m[1])?'':' \u00b7 drill '+m[2])};
  return {href:'mocks.html',label:String(sec)};}
window.IYP_PLACE=placeOf;
const tsOf=d=>d&&d.toDate?d.toDate().getTime():(d instanceof Date?d.getTime():(d?new Date(d).getTime():0));
// Earliest attempt per section = questions seen for the first time; later attempts repeat the same questions.
function splitAttempts(atts){const by={};[...atts].sort((a,b)=>tsOf(a.date)-tsOf(b.date)).forEach(a=>{(by[a.section]=by[a.section]||[]).push(a);});
  const first=[],repeat=[];Object.values(by).forEach(l=>{first.push(l[0]);repeat.push(...l.slice(1));});return {first,repeat};}
function skillStats(atts){const m={};atts.forEach(a=>{const tg=String(a.tags||'').split(',');[...String(a.results||'')].forEach((r,i)=>{const t=tg[i];if(!t||!TAGS[t])return;(m[t]=m[t]||[0,0]);m[t][0]+=r==='1'?1:0;m[t][1]++;});});return m;}
const FULLTESTS=['reading-test-1','reading-test-2','reading-test-3','listening-test-1','listening-test-2','listening-test-3'];
const MIN_ITEMS=3,STRONG=80;
window.IYP_NEXT=function(atts){atts=(atts||[]).filter(a=>a&&a.section);const done=new Set(atts.map(a=>a.section));
  if(!atts.length)return {state:'empty',title:'Take the diagnostic',reason:'You have no practice results yet. The diagnostic takes about 30 minutes (Reading passage 1 and Listening section 1) and shows which skills to start with.',href:'diagnostic.html',label:'Start the diagnostic'};
  const r=done.has('reading_passage1'),l=done.has('listening_section1');
  if(r!==l){const p=placeOf(r?'listening_section1':'reading_passage1');return {state:'incomplete',title:'Finish the diagnostic: '+p.label,reason:'You have done one half of the diagnostic. The other half lets you compare Reading and Listening skills.',href:p.href,label:'Open '+p.label};}
  const {first}=splitAttempts(atts);const st=skillStats(first);
  const c=Object.entries(st).filter(([,v])=>v[1]>=MIN_ITEMS).map(([t,v])=>({t,c:v[0],n:v[1],pct:Math.round(100*v[0]/v[1])})).sort((a,b)=>a.pct-b.pct||b.n-a.n||Object.keys(TAGS).indexOf(a.t)-Object.keys(TAGS).indexOf(b.t));
  if(!c.length)return {state:'incomplete',title:'Do one more practice section',reason:`No skill has ${MIN_ITEMS} or more first-attempt answers yet, so there is not enough to compare skills.`,href:r?'listening.html':'reading.html',label:r?'Open Listening practice':'Open Reading practice'};
  const top=c[0],tied=c.slice(1).filter(x=>x.pct===top.pct);
  if(top.pct>=STRONG){const nt=FULLTESTS.find(t=>!done.has(t+'_drill1'));
    if(nt)return {state:'strong',title:'Try '+TITLES[nt],reason:`Every skill with enough answers is at ${STRONG}% or more on first attempts. A full test you have not taken checks this on new questions.`,href:nt+'.html',label:'Open '+TITLES[nt]};
    return {state:'strong',title:'Review your mistake log',reason:'You have taken every full test and your first-attempt skills are all at '+STRONG+'% or more. Go back over the items you got wrong.',href:'mistakes.html',label:'Open my mistakes'};}
  const why=`${TAGS[top.t]} is your lowest skill on first attempts: ${top.c}/${top.n} correct (${top.pct}%).`+(tied.length?` It is tied with ${tied.map(x=>TAGS[x.t]).join(', ')}; this one was chosen because it has more answers (or comes first in the skill list).`:'');
  if(lessonFor(top.t)==='lessons.html')return {state:'unavailable',tag:top.t,title:'Review the question-type lessons',reason:why+' There is no dedicated drill page for this skill yet, so start with the general lessons.',href:'lessons.html',label:'Open the lessons'};
  return {state:'skill',tag:top.t,title:'Practise '+TAGS[top.t].toLowerCase(),reason:why,href:drillFor(top.t),label:'Open the drill'};};
function nextCard(atts){const n=window.IYP_NEXT(atts);const c=mk('section','card next-step');c.setAttribute('aria-labelledby','next-h');
  const h=mk('h2',null,'Do this next: '+n.title);h.id='next-h';const a=link(n.href,n.label+' \u2192');a.className='btn gold';
  const d=mk('details');d.append(mk('summary',null,'How this is chosen'));const ol=mk('ol');
  ['No results yet: take the diagnostic.','Only half of the diagnostic done: finish it.',`Otherwise, use first attempts only and pick the skill with the lowest % correct (at least ${MIN_ITEMS} answers). Ties go to the skill with more answers.`,`If every skill is at ${STRONG}% or more: a full test you have not taken.`,'A fixed rule, not a prediction of your IELTS band.'].forEach(t=>ol.append(mk('li',null,t)));d.append(ol);
  c.append(h,mk('p',null,n.reason),a,d);return c;}
function splitCard(atts){const {first,repeat}=splitAttempts(atts);const sum=l=>l.reduce((x,a)=>[x[0]+(+a.score||0),x[1]+(+a.max||0)],[0,0]);
  const f=sum(first),r=sum(repeat);const pc=x=>x[1]?Math.round(100*x[0]/x[1])+'%':'\u2013';const c=mk('div','card split');c.append(mk('h3',null,'New questions and repeats'));
  const t=mk('table');const h=mk('tr');['Type','Correct','%','Tries'].forEach(x=>h.append(mk('th',null,x)));t.append(h);
  [['First attempts (new questions)',f,first.length],['Repeat attempts (seen before)',r,repeat.length]].forEach(([k,v,n])=>{const tr=mk('tr');tr.append(mk('td',null,k),mk('td',null,v[1]?`${v[0]}/${v[1]}`:'\u2013'),mk('td',null,pc(v)),mk('td',null,n));t.append(tr);});
  const w=mk('div','tablewrap');w.append(t);c.append(w,mk('p','disclaimer',repeat.length?'Repeat scores show how well you reviewed questions you have already seen. First attempts are the better guide to progress on new questions.':'No repeat attempts yet. Every result so far is on new questions.'));return c;}
async function loadAtt(){try{return window.IYP_LOADATT?await window.IYP_LOADATT():[];}catch(e){return [];}}
function bar(pc){const d=mk('div','progress'),i=mk('i');i.style.width=pc+'%';d.append(i);return d;}
async function dash(){const el=document.getElementById('dash');if(!el||!window.IYP_LOADP)return;
  let p={};try{p=await window.IYP_LOADP();}catch(e){}const at=await loadAtt();
  const u=window.IYP_USER;el.replaceChildren();
  const w=mk('p',null,'Welcome back, ');w.append(mk('strong',null,(u&&u.name)||'learner'));w.append('. Your progress is saved to your account and follows you across devices.');
  const ids=Object.keys(p);
  if(!ids.length&&!at.length){el.append(w,nextCard(at));return;}
  let a=0,b=0;const g=mk('div','grid g2');
  ids.forEach(id=>{const r=p[id];a+=r.score;b+=r.total;const pc=Math.round(100*r.score/r.total);const c=mk('div','card');c.append(mk('h3',null,r.title),mk('p',null,`Latest practice result: ${r.score}/${r.total} (${pc}%) \u00b7 ${r.date?new Date(r.date).toLocaleDateString('en-GB'):''}`),bar(pc));g.append(c);});
  const o=mk('div','card');o.append(mk('h3',null,'Overall'),mk('p',null,ids.length?`${a}/${b} correct across ${ids.length} sections (latest result in each)`:'No saved section scores yet.'));if(b)o.append(bar(Math.round(100*a/b)));o.append(link('mocks.html#results','See micro-skills and weaknesses \u2192'));
  el.append(nextCard(at),w,o);if(at.length)el.append(splitCard(at));el.append(g,mk('p','disclaimer','Practice results are not IELTS band scores.'));}
// Shared analytics: used by results dashboard and the tutor dashboard.
window.IYP_ANALYSE=function(atts){const sec={},task={},micro={};
  atts.forEach(a=>{const skill=a.section.startsWith('listening')||a.section.startsWith('l-')?'Listening':'Reading';(sec[skill]=sec[skill]||[0,0]);sec[skill][0]+=a.score;sec[skill][1]+=a.max;
    const tg=(a.tags||'').split(',');[...(a.results||'')].forEach((r,i)=>{const t=tg[i];if(!t)return;(micro[t]=micro[t]||[0,0]);micro[t][0]+=r==='1'?1:0;micro[t][1]++;
      const ty=t.startsWith('L-')?'Listening: '+(TAGS[t]||t):'Reading: '+(TAGS[t]||t);(task[ty]=task[ty]||[0,0]);task[ty][0]+=r==='1'?1:0;task[ty][1]++;});});
  const weak=Object.entries(micro).filter(([,v])=>v[1]>=2).map(([k,v])=>[k,Math.round(100*v[0]/v[1])]).sort((x,y)=>x[1]-y[1]).slice(0,3);
  return {sec,task,micro,weak};};
function table(rows){const t=mk('table');const h=mk('tr');['Area','Correct','%'].forEach(x=>h.append(mk('th',null,x)));t.append(h);
  Object.entries(rows).forEach(([k,v])=>{const r=mk('tr');r.append(mk('td',null,k),mk('td',null,`${v[0]}/${v[1]}`),mk('td',null,Math.round(100*v[0]/v[1])+'%'));t.append(r);});return t;}
async function results(){const el=document.getElementById('results');if(!el||!window.IYP_LOADATT)return;const at=await loadAtt();
  el.replaceChildren(nextCard(at));if(!at.length)return;
  const {first}=splitAttempts(at);const st=skillStats(first);
  const weak=Object.entries(st).filter(([,v])=>v[1]>=2).map(([k,v])=>[k,Math.round(100*v[0]/v[1])]).filter(x=>x[1]<STRONG).sort((x,y)=>x[1]-y[1]).slice(0,3);
  const A=window.IYP_ANALYSE(at);const w=mk('div','card');w.append(mk('h3',null,'Your weakest skills (first attempts)'));const ol=mk('ol');
  weak.forEach(([t,p])=>{const li=mk('li',null,`${t} \u00b7 ${TAGS[t]} (${p}%) `);li.append(link(lessonFor(t),'Lesson'),' \u00b7 ',link(drillFor(t),'Drill'));ol.append(li);});
  if(!weak.length)ol.append(mk('li',null,`No skill is below ${STRONG}% on first attempts with enough answers yet.`));w.append(ol);
  const s=mk('div','card');s.append(mk('h3',null,'By section (all attempts)'),table(A.sec));const tk=mk('div','card');tk.append(mk('h3',null,'By task type and micro-skill (all attempts)'),table(A.task));
  el.append(splitCard(at),w,mk('div','grid g2'));el.lastChild.append(s,tk);el.append(mk('p','disclaimer','Practice results, not IELTS band scores.'));}
async function mistakes(){const el=document.getElementById('mistakes');if(!el||!window.IYP_LOADMIS)return;let m=[];try{m=await window.IYP_LOADMIS();}catch(e){}
  el.replaceChildren();if(!m.length){el.append(mk('p',null,'No mistakes logged yet. They appear here when you check answers.'));return;}
  const rv=reviewed();const isRev=x=>{const c=revDate(x);if(c)return c;const r=rv[x.section+'#'+x.q];return r&&(!x.date||new Date(r)>=x.date)?new Date(r):null;};
  const groups={};m.forEach(x=>{(groups[x.tag]=groups[x.tag]||[]).push(x);});
  const order=Object.keys(groups).sort((a,b)=>groups[b].filter(x=>!isRev(x)).length-groups[a].filter(x=>!isRev(x)).length||a.localeCompare(b));
  const bar=mk('div','toolbar mfilter');const lab=mk('label',null,'Show skill: ');const sel=mk('select');sel.id='mfilter';lab.htmlFor='mfilter';
  sel.append(new Option('All skills ('+m.length+')',''));order.forEach(t=>sel.append(new Option(`${t} \u00b7 ${TAGS[t]||t} (${groups[t].length})`,t)));
  const hide=mk('label',null,' ');const cb=mk('input');cb.type='checkbox';cb.id='mhide';hide.prepend(cb);hide.append('Hide reviewed');bar.append(lab,sel,hide);
  const note=mk('p','disclaimer','Retry opens the same practice set. A correct answer there, or Mark reviewed, marks the item as reviewed on all your devices (or on this device if it cannot be saved). Your original mistake and score stay in your history.');
  el.append(bar,note);const secs=[];
  order.forEach(t=>{const sec=mk('section','card mgroup');sec.dataset.tag=t;const open=groups[t].filter(x=>!isRev(x)).length;
    const h=mk('h3',null,`${TAGS[t]||t} (${t}) \u00b7 ${open} to review of ${groups[t].length}`);const lk=mk('p');lk.append(link(drillFor(t),'Practise this skill \u2192'));sec.append(h,lk);
    const tb=mk('table');const hr=mk('tr');['Date','Where','Q','You wrote','Answer','Cause','Status',''].forEach(x=>hr.append(mk('th',null,x)));tb.append(hr);
    groups[t].forEach(x=>{const r=mk('tr');const pl=placeOf(x.section);const st=isRev(x);if(st)r.className='rev';
      const wtd=mk('td');wtd.append(link(pl.href,pl.label));
      const act=mk('td');const rt=link(pl.href,'Retry');rt.className='mbtn';rt.setAttribute('aria-label',`Retry ${pl.label}, question ${x.q}`);act.append(rt);
      if(!st){const mb=mk('button','mbtn','Mark reviewed');mb.type='button';mb.onclick=async()=>{mb.disabled=true;markReviewed(x.section+'#'+x.q);await cloudReview([x]);mistakes();};act.append(' ',mb);}
      const del=mk('button','mbtn subtle','Remove');del.type='button';del.onclick=async()=>{if(!confirm('Remove this entry from your mistake log? Your attempt history and scores are not changed.'))return;try{await window.IYP_DELMIS(x.id);r.remove();}catch(e){}};act.append(' ',del);
      r.append(mk('td',null,x.date?x.date.toLocaleDateString('en-GB'):''),wtd,mk('td',null,x.q),mk('td',null,x.given||'(blank)'),mk('td',null,x.correct),mk('td',null,x.cause||'\u2013'),mk('td',null,st?'Reviewed '+st.toLocaleDateString('en-GB'):'To review'),act);tb.append(r);});
    const heads=[...hr.children].map(x=>x.textContent);tb.querySelectorAll('tr').forEach(r=>[...r.children].forEach((c,i)=>{if(c.tagName==='TD'&&heads[i])c.dataset.l=heads[i];}));
    const wr=mk('div','tablewrap');wr.append(tb);sec.append(wr);el.append(sec);secs.push(sec);});
  const apply=()=>{secs.forEach(s=>{s.hidden=!!sel.value&&s.dataset.tag!==sel.value;s.querySelectorAll('tr.rev').forEach(r=>r.hidden=cb.checked);});};sel.onchange=apply;cb.onchange=apply;}
})();
// Fix stale links/text inside public Firestore content (faq/tips/band-scores) without touching auth.
document.addEventListener('iyp-content',function(){
  document.querySelectorAll('main a[href="/free-practice/"]').forEach(function(a){a.setAttribute('href','index.html#practice');});
  document.querySelectorAll('main p').forEach(function(p){var t=p.firstChild;if(t&&t.nodeType===3&&t.textContent.indexOf('No. Everything is free without an account.')===0){t.textContent='Practice is free, but most pages ask you to sign in so your progress is saved. Click ';}});
});
// Practice tests: stand-alone countdown timers for papers, Writing tasks and Speaking parts (.ptimer[data-min]).
document.addEventListener('iyp-content',function(){
  document.querySelectorAll('main .ptimer[data-min]').forEach(function(p){if(p.dataset.ready)return;p.dataset.ready=1;
    var m=+p.dataset.min||1,lab=p.dataset.label||'',b=document.createElement('button'),o=document.createElement('span'),iv=null;
    b.type='button';b.className='tm';b.textContent='Start '+m+':00 timer'+(lab?' ('+lab+')':'');o.className='timer';o.setAttribute('aria-live','polite');
    b.onclick=function(){if(iv)clearInterval(iv);var s=m*60;var t=function(){o.textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');if(s--<=0){clearInterval(iv);iv=null;o.textContent="Time's up";}};t();iv=setInterval(t,1000);};
    p.append(b,' ',o);});
});
