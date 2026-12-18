(function () {
  'use strict';
  const engine = ManagelyStudy;
  const TODAY=5, LEARN=6, TEST=7, SPRINT=8;
  const SPRINT_SECONDS=240;
  let state;
  let session=null;
  let lastAction=Date.now(), lastTick=Date.now(), lastSaved=Date.now();
  let pointer=null;
  try {
    const saved=localStorage.getItem(engine.KEY);
    state=saved?engine.clean(JSON.parse(saved)):engine.empty();
  } catch {
    state=engine.empty();
    notice('Не удалось прочитать локальный прогресс. Для восстановления можно загрузить резервную копию.');
  }
  engine.visit(state);
  applyTheme();
  save();

  function notice(message) {
    const line=el('storageNotice');
    line.textContent=message;
    line.hidden=!message;
  }
  function save() {
    try {
      localStorage.setItem(engine.KEY,JSON.stringify(state));
      lastSaved=Date.now();
      return true;
    } catch {
      notice('Браузер не смог сохранить прогресс. Скачай резервную копию на экране «Прогресс».');
      return false;
    }
  }
  function data() {return engine.subject(state,activeSubject);}
  function applyTheme() {
    document.documentElement.dataset.theme=state.theme;
    const toggle=el('themeToggle');
    toggle.textContent=state.theme==='dark'?'Светлая тема':'Тёмная тема';
    toggle.setAttribute('aria-pressed',String(state.theme==='dark'));
  }
  el('themeToggle').onclick=()=>{
    state.theme=state.theme==='dark'?'light':'dark';
    applyTheme();save();
  };

  function focusQuestion() {
    const heading=el('studyHeading');
    if(heading){
      heading.focus({preventScroll:true});
      const box=heading.getBoundingClientRect();
      if(box.top<0||box.bottom>innerHeight)heading.scrollIntoView({block:'start'});
    }
  }
  function position(n,view) {
    data().cursor={n,view,resume:true};
    save();
  }
  function stopResume() {
    if(data().cursor)data().cursor.resume=false;
    save();
  }
  function importLegacyManagement() {
    if(activeSubject!=='management'||Object.keys(data().items).length||studied.size||marked.size)return;
    try {
      if(localStorage.getItem('mg_management_done')!==null&&localStorage.getItem('mg_management_done')!=='[]')return;
      if(localStorage.getItem('mg_management_react_migrated'))return;
      const previous=JSON.parse(localStorage.getItem('v5:management')??'{}');
      for(const ticket of rows){
        const record=previous['mg-'+ticket.n];
        if(typeof record?.ok!=='boolean')continue;
        if(record.ok)studied.add(ticket.n);
        else marked.add(ticket.n);
      }
      if(studied.size||marked.size){saveProgress('done');saveProgress('study');}
      localStorage.setItem('mg_management_react_migrated','1');
    }catch{}
  }
  function onSubject(restore) {
    state.activeSubject=activeSubject;
    importLegacyManagement();
    for(const n of studied)if(byNumber.has(n))engine.seed(data(),n,true);
    for(const n of marked)if(byNumber.has(n))engine.seed(data(),n,false);
    save();
    const cursor=data().cursor;
    if(restore&&cursor?.resume&&byNumber.has(cursor.n)){
      if(cursor.view==='catalog'){jump(cursor.n);return;}
      startLearning(rows,cursor.n);return;
    }
    mode(TODAY);
  }
  function displayReady() {
    if(!activeSubject||!rows.length)return;
    const now=Date.now();
    const weighted=moduleStats().reduce((sum,module)=>{
      const tickets=rows.filter(t=>moduleByTicket.get(t.n)===module.id);
      const points=tickets.reduce((value,t)=>value+engine.confidence(data().items[t.n],now),0);
      return sum+module.weight*points/tickets.length;
    },0);
    const count=rows.filter(t=>studied.has(t.n)).length;
    const ready=weighted>=1?100:Math.min(99,Math.round(100*weighted));
    el('done').value=ready;
    el('score').textContent='Готовность к семинару '+ready+'% · Изучено '+count+' из '+rows.length;
  }
  function statusChip(ticket) {
    const status=engine.status(data().items[ticket.n]);
    return '<span class="study-status" data-status="'+status.key+'">'+status.text+'</span>';
  }
  function button(label,command,{primary=false,disabled=false}={}) {
    return '<button type="button" class="'+(primary?'study-primary':'')+'" data-study="'+command+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
  }
  function questionBody(ticket) {
    return '<h2 id="studyHeading" tabindex="-1">'+esc(ticket.title)+'</h2>'
      +(ticket.prompt&&ticket.prompt!==ticket.title?'<p>'+esc(ticket.prompt)+'</p>':'')+taskImage(ticket);
  }
  function taskLink(ticket) {
    return '<li><button type="button" data-study="open" data-n="'+ticket.n+'">№ '+ticket.n+' · '+esc(ticket.title)+'</button></li>';
  }
  function duration(seconds) {
    return seconds>=60?Math.floor(seconds/60)+' мин '+String(seconds%60).padStart(2,'0')+' сек':seconds+' сек';
  }
  function goalMarkup() {
    return '<section class="study-goal"><div><b>Цель на день · 5 минут</b><span id="studyGoalText"></span></div>'
      +'<progress id="studyGoalMeter" max="'+engine.GOAL+'" value="0" aria-label="Ежедневная цель подготовки"></progress></section>';
  }
  function refreshGoal() {
    const text=el('studyGoalText');
    if(!text)return;
    const {today}=engine.history(state);
    text.textContent=today.seconds>=engine.GOAL?'✓ Выполнено':duration(today.seconds)+' из 5 минут';
    el('studyGoalMeter').value=today.seconds;
  }
  function overview() {
    const {points,streak}=engine.history(state);
    const max=Math.max(engine.GOAL,...points.map(point=>point.seconds));
    const graph=points.map(point=>{
      const date=point.day.slice(5).split('-').reverse().join('.');
      const label=date+' · '+duration(point.seconds)+' · ответов '+point.answers;
      return '<li aria-label="'+label+'" title="'+label+'"><div class="history-track" aria-hidden="true"><span style="height:'
        +Math.round(100*point.seconds/max)+'%"></span></div><b>'+date+'</b><small>'+Math.floor(point.seconds/60)+' мин</small></li>';
    });
    return '<section class="study-activity"><h3>Активность за 7 дней</h3><p>Серия дней с выполненной целью · '+streak+'</p>'
      +'<ul class="activity-chart">'+graph.join('')+'</ul></section>';
  }
  function renderToday() {
    session=null;
    const plan=engine.plan(data(),rows);
    const minutes=Math.ceil(plan.seconds/60);
    const nowDue=plan.review.length+plan.unseen.length;
    const cursor=data().cursor;
    const resume=cursor&&byNumber.has(cursor.n)?button('Продолжить с № '+cursor.n,'resume'):'';
    const away=state.awayDays>=2?'<aside class="study-return">Дней без визита · '+state.awayDays+'. В очереди на повтор · '+plan.totalDue+'.</aside>':'';
    const block=(name,tickets,empty)=>'<section><h3>'+name+'</h3>'+(tickets.length?'<ol class="study-plan-list">'+tickets.map(taskLink).join('')+'</ol>':'<p>'+empty+'</p>')+'</section>';
    o.innerHTML='<article class="study-screen"><h2>Учу сегодня</h2>'+away+'<div class="study-metrics">'
      +'<div><small>Сегодня повторить</small><strong>'+plan.review.length+'</strong></div><div><small>Новых</small><strong>'+plan.unseen.length
      +'</strong></div><div><small>Примерное время</small><strong>'+minutes+' мин</strong></div></div>'
      +(plan.totalDue>plan.review.length?'<p>Всего ждут повтора '+plan.totalDue+' вопросов. После текущей подборки откроется следующая.</p>':'')
      +(nowDue?button('Начать подборку','daily',{primary:true}):'<p>На сейчас всё пройдено. Можно закрепить любой вопрос вручную.</p>')
      +resume+button('Случайный вопрос','random')+goalMarkup()
      +'<div class="study-plan">'+block('Повторить',plan.review,'Запланированных повторов пока нет.')+block('Выучить',plan.unseen,'Новых вопросов в подборке нет.')+'</div>'
      +overview()+backupMarkup()+'</article>';
    refreshGoal();
  }
  function startLearning(tickets=rows,n=null) {
    const index=n===null?0:tickets.findIndex(ticket=>ticket.n===n);
    if(!tickets.length)return mode(TODAY);
    session={kind:'learn',tickets,index:Math.max(0,index),revealed:false,rated:false};
    renderSession();
  }
  function startSprint() {
    const plan=engine.plan(data(),rows,Date.now(),5,5);
    const priority=[...plan.review,...plan.unseen].slice(0,5);
    const used=new Set(priority.map(t=>t.n));
    const tickets=[...priority,...shuffle(rows.filter(t=>!used.has(t.n))).slice(0,5-priority.length)];
    session={kind:'sprint',tickets,index:0,revealed:false,rated:false,expires:Date.now()+SPRINT_SECONDS*1000,results:[]};
    renderSession();
  }
  function testSettings() {
    session=null;
    const count=rows.filter(ticketQuiz).length;
    if(!count){o.innerHTML='<article><h2>Тест</h2><p>Для этого предмета пока нет вопросов с готовыми вариантами ответа.</p></article>';return;}
    const quantities=[10,15,20].filter(n=>n<=count);
    if(!quantities.length)quantities.push(count);
    o.innerHTML='<article class="study-screen"><h2>Тест</h2><p>Случайная подборка без подсказок. Разбор появится после последнего ответа.</p>'
      +'<label>Вопросов <select id="testLength">'+quantities.map(n=>'<option>'+n+'</option>').join('')+'</select></label>'
      +button('Начать тест','test-start',{primary:true})+'</article>';
  }
  function startTest() {
    const size=Number(el('testLength').value);
    const tickets=shuffle(rows.filter(ticketQuiz)).slice(0,size);
    session={kind:'test',tickets,index:0,results:[]};
    renderSession();
  }
  function renderTestQuestion(ticket,s) {
    const quiz=ticketQuiz(ticket);
    const options=shuffle(quiz.options.map((_,i)=>i));
    return '<h2 id="studyHeading" tabindex="-1">'+esc(quiz.question)+'</h2>'
      +(ticket.e?'<p>'+esc(ticket.e)+'</p>':'')+taskImage(ticket)
      +(ticket.type==='graph_analysis'?graphFigure(ticket.graph):'')
      +'<div class="test-options">'+options.map(i=>'<button type="button" data-study="test-answer" data-option="'+i+'">'+esc(quiz.options[i])+'</button>').join('')+'</div>';
  }
  function renderRecall(ticket,s) {
    const written=ticket.d||ticket.answer||'';
    const answer=s.revealed?'<section class="study-answer"><h3>Ответ</h3><p>'+esc(written)+'</p>'
      +(ticket.simple?'<details><summary>Объясни проще</summary><p>'+esc(ticket.simple)+'</p></details>':'')
      +(ticket.c?'<details><summary>Пример</summary><p>'+esc(ticket.c)+'</p></details>':'')+'</section>':'';
    const hint=s.revealed||!ticket.hint?'':'<details class="task-hint"><summary>Подсказка</summary><p>'+esc(ticket.hint)+'</p></details>';
    const controls=s.revealed?'<div class="study-ratings">'+button('Не знал','rate-no',{disabled:s.rated})+button('Знал','rate-yes',{primary:true,disabled:s.rated})+'</div>'
      +(!s.rated?'<small>На телефоне можно смахнуть влево («Не знал») или вправо («Знал»).</small>':'<p role="status">'+esc(s.feedback)+'</p>')
      :button('Показать ответ','reveal',{primary:true});
    const nav=s.kind==='learn'?'<div class="study-navigation">'+button('← Назад','back',{disabled:s.index===0})
      +button(s.index+1>=s.tickets.length?'Готово':'Вперёд →','next')+'</div>':'';
    return '<div class="study-recall" id="studyRecall">'+questionBody(ticket)+hint+answer+controls+nav+'</div>';
  }
  function renderSession(moveFocus = true) {
    const s=session;
    if(!s)return;
    const ticket=s.tickets[s.index];
    if(!ticket||s.kind==='sprint'&&Date.now()>=s.expires){finish();return;}
    if(s.kind==='learn')position(ticket.n,'learn');
    o.innerHTML='<article class="study-screen"><div class="study-session-top"><small>'+({learn:'Учить',test:'Тест',sprint:'Спринт'}[s.kind])+' · '+(s.index+1)+' из '+s.tickets.length+'</small>'
      +(s.kind==='sprint'?'<b id="sprintClock" role="timer" aria-label="Оставшееся время"></b>':'')+'</div>'
      +'<progress max="'+s.tickets.length+'" value="'+s.index+'" aria-label="Прогресс подборки"></progress>'
      +(s.kind==='test'?renderTestQuestion(ticket,s):renderRecall(ticket,s))+'</article>';
    updateClock();
    if(moveFocus)focusQuestion();
  }
  function finish() {
    const s=session;
    if(!s)return;
    session=null;
    if(s.kind==='learn'){
      stopResume();
      o.innerHTML='<article class="study-screen"><h2 id="studyHeading" tabindex="-1">Подборка завершена</h2><p>Оценённые ответы уже учтены в расписании повторений.</p>'+button('К плану на сегодня','today',{primary:true})+'</article>';
      focusQuestion();return;
    }
    const successes=s.results.filter(result=>result.ok).length;
    const wrong=s.results.filter(result=>!result.ok);
    const mistakes=wrong.map(({ticket,chosen})=>{
      const quiz=ticketQuiz(ticket);
      const detail=s.kind==='test'&&quiz?'<p>Твой ответ · '+esc(quiz.options[chosen])+'</p><p>Правильный ответ · '+esc(quiz.options[quiz.correct])+'</p><p>'+esc(quiz.explanation)+'</p>'
        :'<p>'+esc(ticket.simple||ticket.d||ticket.answer)+'</p>';
      return '<li>'+taskLink(ticket).replace(/^<li>|<\/li>$/g,'')+detail+'</li>';
    });
    const unanswered=s.tickets.length-s.results.length;
    o.innerHTML='<article class="study-screen"><h2 id="studyHeading" tabindex="-1">'+(s.kind==='test'?'Результат теста':'Результат спринта')+'</h2>'
      +'<p><b>'+successes+' из '+s.tickets.length+'</b> '+(s.kind==='test'?'верно':'вспомнил')+'</p>'
      +(unanswered?'<p>Без ответа · '+unanswered+'</p>':'')
      +(mistakes.length?'<h3>Что повторить</h3><ol class="study-plan-list">'+mistakes.join('')+'</ol>':'')
      +button('К плану на сегодня','today',{primary:true})+'</article>';
    focusQuestion();
  }
  function applyRating(ticket,knew) {
    const item=engine.record(data(),ticket.n,knew);
    if(knew){studied.add(ticket.n);marked.delete(ticket.n);}
    else marked.add(ticket.n);
    saveProgress('done');saveProgress('study');save();stats();
    return item;
  }
  function rate(knew) {
    const s=session;
    if(!s||s.kind==='test'||!s.revealed||s.rated)return;
    if(s.kind==='sprint'&&Date.now()>=s.expires){finish();return;}
    const ticket=s.tickets[s.index];
    const record=applyRating(ticket,knew);
    if(s.kind==='sprint'){
      s.results.push({ticket,ok:knew});move(1);return;
    }
    const days=Math.round((record.due-record.last)/engine.DAY);
    const plural=new Intl.PluralRules('ru').select(days);
    const dayWord={one:'день',few:'дня',many:'дней',other:'дня'}[plural];
    s.rated=true;
    s.feedback=knew?'Следующий повтор через '+days+' '+dayWord+'.':'Следующий повтор через 10 минут.';
    move(1);
    if(session)noticeBrief(s.feedback);
  }
  function noticeBrief(message) {
    const heading=el('studyHeading');
    if(heading)heading.insertAdjacentHTML('beforebegin','<p class="study-message" role="status">'+esc(message)+'</p>');
  }
  function move(delta) {
    if(!session)return;
    session.index=Math.max(0,session.index+delta);
    session.revealed=false;session.rated=false;renderSession();
  }
  function choose(option) {
    if(session?.kind!=='test')return;
    const ticket=session.tickets[session.index];
    if(!ticket)return;
    const quiz=ticketQuiz(ticket);
    if(!Number.isInteger(option)||option<0||option>=quiz.options.length)return;
    const ok=option===quiz.correct;
    applyRating(ticket,ok);
    session.results.push({ticket,ok,chosen:option});
    move(1);
  }
  function updateClock() {
    if(session?.kind!=='sprint')return;
    const seconds=Math.max(0,Math.ceil((session.expires-Date.now())/1000));
    if(!seconds){finish();return;}
    const clock=el('sprintClock');
    if(clock)clock.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  }
  function backupMarkup() {
    return '<details class="study-backup"><summary>Резервная копия</summary>'
      +'<p>Прогресс хранится на этом устройстве. Перед очисткой данных сайта или сменой браузера скачай JSON. Браузер может удалить данные без возможности предупредить заранее.</p>'
      +button('Скачать прогресс','export')+button('Загрузить JSON','import')
      +'<input type="file" id="studyImport" accept=".json,application/json" hidden></details>';
  }
  function exportFile() {
    const legacy={};
    for(const id of Object.keys(SUBJECT_REGISTRY)){
      for(const kind of ['done','study']){
        let values=[];
        try{
          const key='mg_'+id+'_'+kind;
          const legacyKey=SUBJECT_REGISTRY[id].legacyProgress?.[kind];
          values=JSON.parse(localStorage.getItem(key)??(legacyKey?localStorage.getItem(legacyKey):null)??'[]');
        }catch{}
        legacy['mg_'+id+'_'+kind]=Array.isArray(values)?values.filter(n=>Number.isSafeInteger(n)&&n>0):[];
      }
    }
    const file=new Blob([JSON.stringify({format:'managely-progress',version:1,state,legacy},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(file),link=document.createElement('a');
    link.href=url;link.download='managely-progress-'+new Date().toISOString().slice(0,10)+'.json';
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  async function importFile(file) {
    if(!file)return;
    const previous={};
    try {
      if(file.size>5*1024*1024)throw Error('Файл слишком большой.');
      const backup=JSON.parse(await file.text());
      if(backup?.format!=='managely-progress'||backup.version!==1||!backup.legacy||typeof backup.legacy!=='object'||Array.isArray(backup.legacy))throw Error('Нужен JSON, экспортированный из Managely.');
      const replacement=engine.clean(backup.state);
      const changes={};
      for(const id of Object.keys(SUBJECT_REGISTRY)){
        for(const kind of ['done','study']){
          const key='mg_'+id+'_'+kind,values=backup.legacy[key]??[];
          if(!Array.isArray(values)||values.length>3000||values.some(n=>!Number.isSafeInteger(n)||n<1||n>1000000))throw Error('Повреждены отметки вопросов.');
          changes[key]=JSON.stringify(values);
        }
      }
      if(!confirm('Заменить текущий прогресс и настройки данными из этого файла?'))return;
      engine.visit(replacement);
      changes[engine.KEY]=JSON.stringify(replacement);
      for(const key of Object.keys(changes))previous[key]=localStorage.getItem(key);
      try{for(const [key,value] of Object.entries(changes))localStorage.setItem(key,value);}
      catch(error){
        for(const [key,value] of Object.entries(previous)){
          try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}catch{}
        }
        throw Error('Браузер не смог записать резервную копию.');
      }
      state=replacement;applyTheme();
      await loadSubject(Object.hasOwn(SUBJECT_REGISTRY,state.activeSubject)?state.activeSubject:activeSubject,false);
      notice('Прогресс восстановлен.');
    }catch(error){notice(error instanceof SyntaxError?'Этот файл не удалось прочитать как JSON.':error.message);}
  }
  function progressExtras() {
    o.querySelector('article').insertAdjacentHTML('beforeend',goalMarkup()+overview()+backupMarkup());
    refreshGoal();
  }
  function showMode(m) {
    session=null;
    if(m===TODAY){stopResume();renderToday();}
    if(m===LEARN){
      const tickets=selectedModule?rows.filter(t=>moduleByTicket.get(t.n)===selectedModule):rows;
      startLearning(tickets,data().cursor?.n??null);
    }
    if(m===TEST)testSettings();
    if(m===SPRINT){
      o.innerHTML='<article class="study-screen"><h2>Спринт</h2><p>До 5 вопросов за 4 минуты. Сначала будут вопросы, которые пора повторить.</p>'+button('Начать спринт','sprint-start',{primary:true})+'</article>';
    }
  }
  function clearSubject() {
    const subject=data();
    subject.items={};subject.days={};subject.cursor=null;
    save();
  }
  function selectedStart() {
    return Object.hasOwn(SUBJECT_REGISTRY,state.activeSubject)?state.activeSubject:Object.keys(SUBJECT_REGISTRY)[0];
  }
  function activity() {lastAction=Date.now();}
  for(const name of ['pointerdown','keydown','touchstart','input'])document.addEventListener(name,activity,{capture:true,passive:true});
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){lastTick=Date.now();updateClock();}
    else if(activeSubject)save();
  });
  setInterval(()=>{
    const now=Date.now();
    const seconds=Math.floor((now-lastTick)/1000);
    lastTick=now-(now-lastTick)%1000;
    if(activeSubject&&!document.hidden&&now-lastAction<60000&&seconds>0&&seconds<5){
      const reading=[LEARN,TEST,SPRINT,0,1,2,3].includes(modeIndex)&&Boolean(o.querySelector('.study-recall,.test-options,#t1[open],details[id^=t][open],article h2'));
      if(reading&&(![TEST,SPRINT].includes(modeIndex)||session)){
        engine.addSeconds(data(),seconds,now);
        if(now-lastSaved>=5000)save();
      }
    }
    refreshGoal();updateClock();
  },1000);
  window.addEventListener('pagehide',()=>{if(activeSubject)save();});

  o.addEventListener('toggle',event=>{
    if(modeIndex!==0||!activeSubject||!event.target.open||!event.target.matches('details[id^=t]'))return;
    const n=Number(event.target.id.slice(1));
    if(byNumber.has(n))position(n,'catalog');
  },true);
  o.addEventListener('click',event=>{
    const action=event.target.closest('button[data-study]');
    if(!action||!activeSubject)return;
    switch(action.dataset.study){
      case 'today':mode(TODAY);break;
      case 'daily':{
        const plan=engine.plan(data(),rows);
        setActiveMode(LEARN);startLearning([...plan.review,...plan.unseen]);break;
      }
      case 'open':jump(Number(action.dataset.n));break;
      case 'random':setActiveMode(LEARN);startLearning(rows,rows[Math.floor(Math.random()*rows.length)].n);break;
      case 'resume':{
        const c=data().cursor;
        if(!c||!byNumber.has(c.n))break;
        if(c.view==='catalog')jump(c.n);
        else{setActiveMode(LEARN);startLearning(rows,c.n);}
        break;
      }
      case 'reveal':if(session){session.revealed=true;renderSession(false);o.querySelector('[data-study=rate-no]')?.focus({preventScroll:true});}break;
      case 'rate-no':rate(false);break;
      case 'rate-yes':rate(true);break;
      case 'back':move(-1);break;
      case 'next':move(1);break;
      case 'test-start':startTest();break;
      case 'test-answer':choose(Number(action.dataset.option));break;
      case 'sprint-start':startSprint();break;
      case 'export':exportFile();break;
      case 'import':el('studyImport').click();break;
    }
  });
  o.addEventListener('change',event=>{
    if(event.target.id==='studyImport')importFile(event.target.files[0]);
  });
  o.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='touch'||!session?.revealed||event.target.closest('button,a,summary,input,textarea')||!event.target.closest('#studyRecall'))return;
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  o.addEventListener('pointercancel',()=>{pointer=null;});
  o.addEventListener('pointerup',event=>{
    if(pointer?.id!==event.pointerId)return;
    const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
    pointer=null;
    if(Math.abs(dx)>=65&&Math.abs(dx)>Math.abs(dy)*1.5)rate(dx>0);
  });
  globalThis.studyUI={onSubject,selectedStart,displayReady,showMode,statusChip,progressExtras,clearSubject,
    markLegacy(n,known){
      const subject=data();
      if(known)engine.seed(subject,n,true);
      else if(subject.items[n]?.attempts===0&&!marked.has(n))delete subject.items[n];
      save();
    },
    markForReview(n){
      const subject=data(),now=Date.now();
      engine.seed(subject,n,false,now);
      subject.items[n].due=Math.max(subject.items[n].last,Math.min(subject.items[n].due,now));
      save();
    }};
})();
