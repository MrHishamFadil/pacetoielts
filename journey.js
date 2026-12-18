(() => {
'use strict';
const $ = id => document.getElementById(id);
const screen = $('screen'), home = screen.innerHTML;
const skills = ['Listening','Reading','Writing','Speaking'];
const challenges = ['I miss details when people speak.','I get stuck between two answers.','I struggle to organise ideas.','I run out of things to say.'];
const icons = [
 '<path d="M8 34v-4a24 24 0 0 1 48 0v4"/><rect x="4" y="30" width="13" height="24" rx="5" fill="#51438c"/><rect x="47" y="30" width="13" height="24" rx="5" fill="#51438c"/>',
 '<path fill="white" d="M3 10l29 8 29-8v39l-29 8-29-8zM32 18v39M10 23l14 4m-14 6 14 4m16-10 14-4m-14 14 14-4"/>',
 '<path fill="white" d="M5 59l4-16L48 4l12 12-39 39zM9 43l12 12M40 12l12 12"/>',
 '<rect x="4" y="8" width="56" height="39" rx="14" fill="#51438c"/><path fill="#51438c" d="M19 46v10l13-10"/><path stroke="white" stroke-width="6" d="M19 28h.1M32 28h.1M45 28h.1"/>'
];
const icon = i => '<svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="#51438c" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">'+icons[i]+'</svg>';
const heading = (label,title,body) => '<small>0'+step+' &nbsp; / &nbsp; '+label+'</small><h1 tabindex="-1">'+title+'</h1><p>'+body+'</p>';
const button = (label,act='next') => '<button class="primary" data-act="'+act+'">'+label+'</button>';
const cards = (arr,fn,layout='grid') => '<div class="'+layout+'">'+arr.map(fn).join('')+'</div>';
const questions = [
 {tip:'Listen for corrections.',why:'Speakers sometimes change their minds. Wait for the last confirmed detail.',sample:'“I wanted the red one, but I bought the blue one.”',lesson:'The speaker bought blue. The first colour was only a preference.',source:'“Let’s meet at six. Actually, my class finishes at six. Can we make it half past six instead? Yes, that works.”',ask:'What time did they agree to meet?',choices:['6:00','6:30','7:00'],right:1,hints:['Six is when class ends. Look for the new time.','','Half past means 30 minutes after the hour.'],proof:'“Half past six” means 6:30. “Yes, that works” confirms the change.',next:'Listen for changes of place',href:'listening-distractors.html'},
 {tip:'Find the proof.',why:'True means the text agrees. False means it contradicts the statement. Choose Not Given if you can’t tell.',sample:'“The café opens at nine on weekdays.”',lesson:'Does it open at nine on Sundays? Not Given. The text says nothing about Sunday.',source:'From Monday to Friday, the library closes at 8 pm. On Saturdays, it closes at 5 pm.',ask:'The library closes at 8 pm on Saturdays.',choices:['True','False','Not Given'],right:1,hints:['8 pm applies to weekdays. Which closing time does the passage give for Saturday?','','Look at the second sentence. It gives a specific closing time.'],proof:'The library closes at 5 pm on Saturday, which contradicts the statement.',next:'Compare two dates',href:'reading-tfng.html'},
 {tip:'Support your point.',why:'In a Task 2 essay, connect your opinion to a specific reason or example.',sample:'“Parks help people stay active.”',lesson:'“For example, a free running track gives neighbours a place to exercise.” This shows how the idea works.',source:'Public transport can reduce congestion.',ask:'Which sentence best explains why?',choices:['One bus can carry dozens of people who might otherwise drive separately.','Many cities have buses.','Transport is important.'],right:0,hints:['','This states a fact. How would there be fewer cars?','Look for a direct connection to traffic.'],proof:'The bus example explains how the number of cars can fall.',next:'Build a full paragraph',href:'writing-task2-structure.html'},
 {tip:'Extend your answer.',why:'Give a direct answer, then add a relevant reason or a personal example. Say it aloud.',sample:'“Do you like cooking?”',lesson:'“Yes. I often cook with my brother because it gives us time to talk.”',source:'Where do you prefer to study, and why?',ask:'Which response gives both a place and a reason?',choices:['Usually in the library.','I study every day.','At home, because my room is quiet.'],right:2,hints:['You have the place. What makes it a good place?','How often is different from where and why.',''],proof:'“At home” answers where. “Because my room is quiet” explains why. Try your own answer aloud.',next:'Practise a personal response',href:'speaking.html'}
];
let step=0, academic=true, skill=1, errors=0, solved=false;
function render(){
 if(window.speechSynthesis) window.speechSynthesis.cancel();
 const q=questions[skill],type=academic?'IELTS Academic':'IELTS General Training';
 let html='';
 if(step===0) html=home;
 if(step===1) html=heading('Get oriented','What is IELTS?','The International English Language Testing System assesses how you use English across four skills.')+
 cards(['Follow a conversation','Find evidence in a text','Organise your ideas','Explain your viewpoint'],(a,i)=>'<div class="card c'+i+'">'+icon(i)+'<b>'+skills[i]+'</b>'+a+'</div>')+button('Find my test');
 if(step===2) html=heading('Choose a test','Why take IELTS?','Check which test your university, employer or visa authority accepts before booking.')+
 cards(['I want to study at university or apply for professional registration.','I need English for work, training below degree level or certain migration routes.'],(t,i)=>'<button class="card c'+(1-i)+'" data-act="type" data-n="'+i+'"><b>IELTS '+(i?'General Training':'Academic')+'</b>'+t+'</button>','grid types');
 if(step===3) html=heading(type,'What will I do?','Listening and Speaking are the same in both tests. Reading and Writing differ.')+
 cards(['Follow recordings · About 30 min',academic?'Read three passages · 60 min':'Read everyday, workplace and general texts · 60 min',academic?'Describe a visual and write an essay · 60 min':'Write a letter and an essay · 60 min','Talk with an examiner · 11–14 min'],(t,i)=>'<div class="card">'+icon(i)+'<div><b>'+skills[i]+'</b>'+t+'</div></div>','stack')+button('Choose a starting skill');
 if(step===4) html=heading('Make a plan','What feels hardest?','Choose one challenge. We’ll try a short exercise and show you how to improve.')+
 cards(challenges,(t,i)=>'<button class="card c'+i+'" data-act="skill" data-n="'+i+'">'+icon(i)+'<span><b>'+skills[i]+' →</b>'+t+'</span></button>','stack');
 if(step===5) html=heading(skills[skill]+' coach',q.tip,q.why)+'<div class="card c'+skill+'"><small>Worked example</small><b>'+q.sample+'</b>'+q.lesson+'</div>'+button('Start my first test')+'<p class="note">One practice question · No timer · No band estimate</p>';
 if(step===6){
  errors=0; solved=false;
  let source='<div class="card c'+skill+'"><small>'+['Conversation','Passage','Main idea','Speaking prompt'][skill]+'</small><b>'+q.source+'</b></div>';
  if(skill===0) source='<button class="primary" data-act="play">Play sample voice</button><p id="audioState" role="status"></p><details><summary>Read transcript</summary>'+source+'</details>';
  html=heading(type+' · '+skills[skill],['Catch the change','True, False or Not Given?','Choose the supporting detail','Choose a complete answer'][skill],skill===1?q.why:'A short skill check. Choose one answer for feedback.')+source+'<h2>'+q.ask+'</h2>'+
  cards(q.choices,(a,i)=>'<button data-act="answer" aria-pressed="false" data-n="'+i+'">'+a+'</button>','answers')+'<div id="response" role="status" class="feedback"></div><div id="forward"></div>';
 }
 if(step===7){
  const url=academic?q.href:'https://ielts.org/take-a-test/preparation-resources/sample-test-questions/general-training-test';
  html=heading('My journey',errors?'You used the feedback.':'You got it first time!',errors?'Try the same skill with new material before moving on.':'Now try the skill again without a hint.')+
   '<div class="card c1"><small>My '+skills[skill]+' plan</small><b>✓ '+q.tip+'</b><p>2. '+q.next+'</p>3. Try three questions without hints.</div>'+
   '<div class="feedback c0"><b>Full journey · Premium preview</b>All four skills, saved mistakes and weekly reviews. Coming soon.</div>'+
   '<a class="primary" href="'+url+'">'+(academic?'Continue practice':'Official practice ↗')+'</a><p class="note">'+(academic?'The next lesson requires Google sign-in.':'Continue with official General Training materials.')+'</p>'+button('Try another skill','again');
 }
 $('controls').hidden=!step;
 document.querySelector('progress').value=step||1;
 screen.innerHTML=html;
 const title=screen.querySelector('h1');
 title.tabIndex=-1;title.focus({preventScroll:true});window.scrollTo(0,0);
}
function answer(b,n){
 if(solved)return;
 const q=questions[skill],ok=n===q.right,box=$('response');
 for(const other of b.parentElement.children)other.setAttribute('aria-pressed',String(other===b));
 box.className='feedback '+(ok?'c3':'c2');
 if(!ok){errors++;box.textContent='Try again. '+q.hints[n];return;}
 solved=true;b.parentElement.classList.add('done');
 for(const other of b.parentElement.children)other.setAttribute('aria-disabled','true');
 box.innerHTML='<b>Correct!</b>'+q.proof;
 $('forward').innerHTML=button('See my next step');
}
function play(){
 const msg=$('audioState'),fail=()=>{msg.textContent='Audio unavailable. Open the transcript below.';};
 if(!window.speechSynthesis)return fail();
 window.speechSynthesis.cancel();
 const voice=new SpeechSynthesisUtterance(questions[0].source);
 voice.lang='en-GB';voice.rate=.9;voice.onerror=fail;
 voice.onstart=()=>{msg.textContent='Playing the sample…';};
 voice.onend=()=>{msg.textContent='Play again if you need to.';};
 window.speechSynthesis.speak(voice);
}
screen.addEventListener('click',event=>{
 const b=event.target.closest('button[data-act]');if(!b)return;
 const n=Number(b.dataset.n);
 switch(b.dataset.act){
 case 'play':return play();
 case 'answer':return answer(b,n);
 case 'start':step=1;break;
 case 'type':academic=n===0;step=3;break;
 case 'skill':skill=n;step=5;break;
 case 'again':step=4;break;
 case 'next':step++;break;
 default:return;
 }
 render();
});
$('back').onclick=()=>{step=Math.max(0,step-1);render();};
$('reset').onclick=()=>{step=0;render();};
})();
