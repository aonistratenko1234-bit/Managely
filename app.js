const el=id=>document.getElementById(id);
const SUBJECT_REGISTRY=JSON.parse(el('subject-registry').textContent);
const o=document.querySelector('main');
let rows=[],byNumber=new Map(),activeSubject=null,loading=0;
let studied=new Set(),marked=new Set(),promptEvent,list=[],pos=0,bad=[],correct,last=0;
const progressKey=kind=>'mg_'+activeSubject+'_'+kind;
const esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
function saveProgress(kind){
 if(!activeSubject)return;
 try{localStorage.setItem(progressKey(kind),JSON.stringify([...(kind==='done'?studied:marked)]))}catch{}
}
function loadProgress(){
 function read(kind){
  try{
   const key=progressKey(kind),legacy=SUBJECT_REGISTRY[activeSubject].legacyProgress?.[kind],current=localStorage.getItem(key);
   const values=JSON.parse(current??(legacy?localStorage.getItem(legacy):null)??'[]');
   if(!Array.isArray(values))return new Set();
   const set=new Set(values.map(Number).filter(n=>Number.isSafeInteger(n)&&n>0));
   if(current===null&&legacy)localStorage.setItem(key,JSON.stringify([...set]));
   return set;
  }catch{return new Set()}
 }
 studied=read('done');marked=read('study');
}
let modules=[],selectedModule='',moduleByTicket=new Map(),modeIndex=0;
function makeModules(data){
 const items=data.modules??data.sections.filter(section=>section.id!=='all').map(section=>({
  ...section,icon:'◈',weight:data.tickets.filter(t=>inRange(t,section)).length/data.totalTickets
 }));
 const weight=items.reduce((sum,m)=>sum+m.weight,0);
 if(!items.length||new Set(items.map(m=>m.id)).size!==items.length||items.some(m=>!m.id||!m.name||!(m.weight>0)||!Number.isFinite(m.weight))||Math.abs(weight-1)>1e-8)throw Error('Вес модулей');
 for(const ticket of data.tickets){
  const matches=items.filter(m=>ticket.module?m.id===ticket.module&&inRange(ticket,m):inRange(ticket,m));
  if(matches.length!==1)throw Error('Модуль билета');
 }
 if(items.some(m=>!data.tickets.some(t=>t.module?t.module===m.id:inRange(t,m))))throw Error('Пустой модуль');
 return items;
}
function inRange(ticket,module){return ticket.n>=module.range?.[0]&&ticket.n<=module.range?.[1]}
function moduleStats(){
 return modules.map(m=>{
  const tickets=rows.filter(t=>moduleByTicket.get(t.n)===m.id);
  const done=tickets.filter(t=>studied.has(t.n)).length,total=tickets.length;
  const fraction=done/total;
  const percent=done===total?100:Math.min(99,Math.round(fraction*100));
  return {...m,done,total,fraction,percent,color:percent===100?'#2980b9':percent<=30?'#e74c3c':percent<=70?'#f39c12':'#27ae60'};
 });
}
function moduleCard(id,name,icon,progress){
 const active=selectedModule===id;
 const button=document.createElement('button');
 button.type='button';button.className='module-card';button.dataset.module=id;button.setAttribute('aria-pressed',String(active));
 const bar=progress?'<div class="module-meter"><span style="width:'+progress.percent+'%;background:'+progress.color+'"></span></div><small>'+progress.percent+'%'+(progress.percent===100?' ✓':'')+'</small>':'';
 button.innerHTML='<span>'+esc(icon)+' '+esc(name)+'</span>'+bar;
 button.onclick=()=>{selectedModule=id;renderModules();mode([0,2,3].includes(modeIndex)?modeIndex:0);};
 return button;
}
function renderModules(){
 const rail=el('moduleRail'),oldOffset=rail.scrollLeft;
 const focus=rail.contains(document.activeElement)?document.activeElement.dataset.module:null;
 rail.replaceChildren(moduleCard('','Все билеты','▦'),...moduleStats().map(m=>moduleCard(m.id,m.name,m.icon,m)));
 rail.scrollLeft=oldOffset;
 if(focus!==null)Array.from(rail.children).find(button=>button.dataset.module===focus)?.focus({preventScroll:true});
}
function stats(){
 studyUI.displayReady();
 renderModules();
}
function renderProgress(){
 const all=moduleStats(),palette=['#59172c','#2980b9','#27ae60','#c47a19','#895289','#287c83'];
 let offset=0;
 const slices=all.flatMap((m,i)=>{
  const end=i===all.length-1?100:offset+m.weight*100,part=offset+(end-offset)*m.fraction;
  const fill=[palette[i%palette.length]+' '+offset+'% '+part+'%','#e6dbd8 '+part+'% '+end+'%'];
  offset=end;return fill;
 });
 const priority=all.slice().sort((a,b)=>b.weight*(1-b.fraction)-a.weight*(1-a.fraction)).find(m=>m.fraction<1);
 o.innerHTML='<article><h2>Прогресс</h2><p>Готовность к сессии учитывает вес модуля, успешные повторы и просрочку. Диаграмма показывает, сколько билетов отмечено изученными.</p><div class="progress-layout"><div class="module-chart" role="img" aria-label="Освоенная доля каждого модуля с учётом веса" style="background:conic-gradient('+slices.join(',')+')"></div><ul class="module-legend">'
  +all.map((m,i)=>'<li><span class="legend-dot" style="background:'+palette[i%palette.length]+'"></span><b>'+esc(m.name)+'</b> · '+m.done+'/'+m.total+' · '+m.percent+'% · вес '+Math.round(m.weight*100)+'%</li>').join('')
  +'</ul></div><p>'+(priority?'Начните с модуля «'+esc(priority.name)+'». Его вес в тренажёре — '+Math.round(priority.weight*100)+'%.':'Все модули пройдены.')+'</p><button id="resetProgress" type="button">Сбросить прогресс</button></article>';
 el('resetProgress').onclick=()=>{
  if(!confirm('Сбросить изученные билеты и отметки на повтор для предмета «'+SUBJECT_REGISTRY[activeSubject].name+'»?'))return;
  studied.clear();marked.clear();studyUI.clearSubject();saveProgress('done');saveProgress('study');stats();renderProgress();
 };
 studyUI.progressExtras();
}
function study(n,on){
 if(on)studied.add(n);else studied.delete(n);
 saveProgress('done');studyUI.markLegacy(n,on);stats();
 const badge=el('badge'+n);
 if(badge)badge.textContent=on?'✓ ':'';
 const status=el('status'+n);
 if(status)status.innerHTML=studyUI.statusChip(byNumber.get(n));
}
function mark(n,on){
 if(on){marked.add(n);studyUI.markForReview(n);}
 else marked.delete(n);
 saveProgress('study');
}
function renderSubjectSelector(){
 const group=el('subjects');
 group.replaceChildren(...Object.values(SUBJECT_REGISTRY).map(subject=>{
  const button=document.createElement('button');
  button.textContent=subject.shortName;
  button.setAttribute('aria-pressed',String(subject.id===activeSubject));
  button.onclick=()=>loadSubject(subject.id);
  return button;
 }));
}
function validateSubject(data,id){
 if(data.id!==id||!Array.isArray(data.tickets)||!data.tickets.length||data.totalTickets!==data.tickets.length||(!data.modules&&!Array.isArray(data.sections)))throw Error('Формат предмета');
 const fields='t d e q y z title a b c u v w s link'.split(' ');
 const numbers=new Set(data.tickets.map(ticket=>ticket.n));
 const valid=ticket=>Number.isSafeInteger(ticket.n)&&ticket.n>0&&(
  ticket.type ? typeof ticket.title==='string'&&typeof ticket.prompt==='string'&&typeof ticket.answer==='string'&&Object.hasOwn(data.taskTypes??{},ticket.type)
  : fields.every(k=>typeof ticket[k]==='string')
 );
 if(numbers.size!==data.tickets.length||!data.tickets.every(valid))throw Error('Формат билетов');
 return data;
}
async function loadSubject(id,restore=false){
 if(!Object.hasOwn(SUBJECT_REGISTRY,id))return;
 const request=++loading,subject=SUBJECT_REGISTRY[id];
 el('moduleRail').replaceChildren();
 el('modes').querySelectorAll('button').forEach(button=>button.disabled=true);
 o.setAttribute('aria-busy','true');o.innerHTML='<article>Загружаем билеты…</article>';
 try{
  const response=await fetch(subject.dataFile);
  if(!response.ok)throw Error('HTTP '+response.status);
  const data=validateSubject(await response.json(),id);
  if(request!==loading)return;
  modules=makeModules(data);selectedModule='';
  rows=data.tickets.slice().sort((a,b)=>a.n-b.n);
  byNumber=new Map(rows.map(ticket=>[ticket.n,ticket]));
  moduleByTicket=new Map(rows.map(t=>[t.n,t.module??modules.find(m=>inRange(t,m)).id]));
  activeSubject=id;last=0;
  document.querySelectorAll('footer details[id]').forEach(panel=>panel.hidden=panel.id!==subject.resourcePanel);
  document.title='Managely · '+subject.shortName+' • '+rows.length+' билетов';
  document.querySelector('meta[name=theme-color]').content=subject.themeColor;
  el('subjectTitle').textContent='MANAGELY · '+subject.name.toUpperCase();
  el('ticketCount').textContent=rows.length+' билетов · '+(rows.reduce((sum,ticket)=>sum+followUps(ticket).length,0))+' уточняющих вопросов · '+rows.length+' задач';
  el('done').max=100;
  el('done').setAttribute('aria-label','Готовность к сессии');
  loadProgress();renderSubjectSelector();
  el('modes').querySelectorAll('button').forEach(button=>button.disabled=false);
  studyUI.onSubject(restore);stats();
 }catch{
  if(request!==loading)return;
  o.innerHTML='<article role="alert">Не удалось загрузить билеты. Проверь подключение или доступность файла предмета.<br><button>Повторить загрузку</button></article>';
  o.querySelector('button').onclick=()=>loadSubject(id);
 }finally{if(request===loading)o.setAttribute('aria-busy','false')}
}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e});
el('install').onclick=async()=>{if(promptEvent){let ev=promptEvent;promptEvent=null;await ev.prompt()}else el('guide').hidden=!el('guide').hidden};
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)el('install').hidden=true;
el('share').onclick=async()=>{let url=location.origin+location.pathname;try{if(navigator.share)return await navigator.share({title:document.title,url});await navigator.clipboard.writeText(url);el('share').textContent='Ссылка скопирована'}catch(e){if(e.name!=='AbortError')window.prompt('Ссылка на тренажёр',url)}};
(async()=>{
 try{
  await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
  await Promise.race([navigator.serviceWorker.ready,new Promise((_,fail)=>setTimeout(fail,18000))]);
  const files=['./','./index.html','./modules.css','./study.css','./intro.css','./study-state.js','./study-ui.js',...Object.values(SUBJECT_REGISTRY).map(s=>s.dataFile)];
  if(!(await Promise.all(files.map(file=>caches.match(new URL(file,location.href))))).every(Boolean))throw Error();
  el('ready').textContent='✓ Доступно без интернета';
 }catch{el('ready').textContent='Офлайн-доступ не подтверждён'}
})();
function shuffle(a){for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function responsePlan(ticket){
 const plan=ticket.responsePlan;
 return plan?.length?'<aside class="response-plan"><b>Что раскрыть в ответе</b><ol>'+plan.map(step=>'<li>'+esc(step)+'</li>').join('')+'</ol></aside>':'';
}
function followUps(ticket){
 if(Array.isArray(ticket.followUps))return ticket.followUps;
 return [ticket.u,ticket.v,ticket.w].filter(Boolean).map(text=>{
  const split=text.indexOf('?')+1;
  return {question:text.slice(0,split),answer:text.slice(split).trim()};
 });
}
function card(r){if(r.responsePlan?.length)return structuredCard(r);
let {n,t,d,e,q,y,z,title,a,b,c,u,v,w,s,link}=r;
 const next=rows[rows.indexOf(r)+1]?.n;
 [t,d,e,q,y,z,title,a,b,c,u,v,w,s]=[t,d,e,q,y,z,title,a,b,c,u,v,w,s].map(esc);
return '<label><input type=checkbox '+(studied.has(n)?'checked':'')+' data-change="study:'+n+'"> Тема изучена</label><label><input type=checkbox '+(marked.has(n)?'checked':'')+' data-change="mark:'+n+'"> На повтор</label><details class=talk><summary>Как ответить преподавателю</summary><p>'+s+'</p></details><h3>Определение и суть</h3><p>'+d+'</p><p>'+a+'</p><h3>Как это работает</h3><p>'+b+'</p><aside><b>Разбор примера</b><p>'+c+'</p></aside><h3>Что могут уточнить</h3>'+[u,v,w].map(x=>'<details><summary>'+x.slice(0,x.indexOf('?')+1)+'</summary><p>'+x.slice(x.indexOf('?')+1)+'</p></details>').join('')+'<h3>Проверь себя</h3>'+e+'<details><summary>'+q+'</summary>'+y+'</details><b>Связанные темы</b><br>'+link.split(',').map(Number).filter(i=>byNumber.has(i)).map(i=>'<button data-action="jump:'+i+'">'+i+' · '+esc(byNumber.get(i).t)+'</button>').join('')+'<p><button data-action="jump:'+n+'">К началу темы ↑</button>'+(next!==undefined?'<button data-action="jump:'+next+'">Следующая →</button>':'')+'</p>'}
function structuredCard(ticket){
 const {n,link}=ticket,next=rows[rows.indexOf(ticket)+1]?.n;
 const related=link.split(',').map(Number).filter(i=>byNumber.has(i));
 return '<label><input type="checkbox" '+(studied.has(n)?'checked':'')+' data-change="study:'+n+'"> Тема изучена</label>'
  +'<label><input type="checkbox" '+(marked.has(n)?'checked':'')+' data-change="mark:'+n+'"> На повтор</label>'
  +responsePlan(ticket)+'<details class="talk"><summary>Опорный ответ</summary><p>'+esc(ticket.s)+'</p></details>'
  +'<h3>Пример для объяснения</h3><p>'+esc(ticket.e)+'</p>'
  +'<h3>Что могут уточнить</h3>'+followUps(ticket).map(item=>'<details><summary>'+esc(item.question)+'</summary><p>'+esc(item.answer)+'</p></details>').join('')
  +'<h3>Проверь себя</h3><details><summary>'+esc(ticket.q)+'</summary><p>'+esc(ticket.y)+'</p></details>'
  +(related.length?'<b>Связанные темы</b><br>'+related.map(i=>'<button data-action="jump:'+i+'">'+i+' · '+esc(byNumber.get(i).t)+'</button>').join(''):'')
  +(next?'<p><button data-action="jump:'+next+'">Следующая →</button></p>':'');
}
const field=(label,kind='text')=>'<label>'+esc(label)+(kind==='textarea'?'<textarea required rows="2"></textarea>':'<input required type="'+kind+'" '+(kind==='number'?'step="any" inputmode="decimal"':'')+'>')+'</label>';
const solution=text=>'<details class="talk"><summary>Опорный ответ</summary><p>'+esc(text)+'</p></details>';
function sourceLink(source){
 if(!source)return '';
 const name=esc(source.title)+' · '+esc(source.section);
 return /^https:\/\/lms\.ranepa\.ru\//.test(source.url)?'<p><a href="'+esc(source.url)+'" target="_blank" rel="noopener noreferrer">'+name+'</a></p>':'<p>'+name+'</p>';
}
function activity(body,label='Проверить'){
 return '<form class="activity">'+body+'<button type="submit">'+esc(label)+'</button><output aria-live="polite"></output></form>';
}
function numericFields(steps){
 return steps.map((step,i)=>'<div class="numeric-step">'+field((i+1)+'. '+step.prompt,'number')
  +'<button type="button" class="check-step" data-step="'+i+'">Проверить шаг '+(i+1)+'</button><output aria-live="polite"></output></div>').join('');
}
function choiceFields(quiz){
 return '<fieldset><legend>'+esc(quiz.question)+'</legend>'+quiz.options.map((option,i)=>
  '<label><input required name="option" type="radio" value="'+i+'"> '+esc(option)+'</label>').join('')+'</fieldset>';
}
function matchingFields(pairs){
 const options=shuffle(pairs.map((_,i)=>i));
 return pairs.map(([label])=>'<label>'+esc(label)+'<select required><option value="">Выбери вариант</option>'+options.map(i=>'<option value="'+i+'">'+esc(pairs[i][1])+'</option>').join('')+'</select></label>').join('');
}
function timingFields(events){
 const order=shuffle(events.map((_,i)=>i));
 const options=order.map(i=>'<option value="'+i+'">'+esc(events[i].event)+'</option>').join('');
 return events.map((_,i)=>'<label>Позиция '+(i+1)+'<select required><option value="">Выбери событие</option>'+options+'</select></label>').join('');
}
function comparisonTable(ticket){
 return '<table class="comparison"><thead><tr><th>Критерий</th><th>'+esc(ticket.school_a)+'</th><th>'+esc(ticket.school_b)+'</th></tr></thead><tbody>'
  +ticket.comparison.map(row=>'<tr><th scope="row">'+esc(row.criterion)+'</th><td>'+esc(row.a)+'</td><td>'+esc(row.b)+'</td></tr>').join('')+'</tbody></table><p>'+esc(ticket.conclusion)+'</p>';
}
function graphFigure(graph){
 const points=graph.series.flatMap(s=>s.points);
 const bounds=axis=>{const values=points.map(point=>point[axis]);const lo=Math.min(0,...values),hi=Math.max(0,...values);return [lo,hi===lo?lo+1:hi];};
 const [minX,maxX]=bounds(0),[minY,maxY]=bounds(1);
 const x=v=>35+(v-minX)*300/(maxX-minX),y=v=>190-(v-minY)*164/(maxY-minY);
 const colors=['#59172c','#236f8e','#956019'];
 const ticks=(lo,hi)=>[...new Set([lo,0,(lo+hi)/2,hi])].sort((a,b)=>a-b);
 const fmt=v=>String(Number(v.toFixed(2)));
 const svg='<svg class="study-graph" viewBox="0 0 370 220" role="img" aria-label="'+esc(graph.description)+'">'
  +'<path d="M35 '+y(0)+'H335 M'+x(0)+' 26V190" stroke="#51454e" fill="none"/>'
  +ticks(minX,maxX).map(v=>'<text x="'+x(v)+'" y="207" text-anchor="middle">'+fmt(v)+'</text>').join('')
  +ticks(minY,maxY).map(v=>'<text x="27" y="'+(y(v)+4)+'" text-anchor="end">'+fmt(v)+'</text>').join('')
  +'<text x="347" y="'+(y(0)+4)+'">'+esc(graph.x)+'</text><text x="'+x(0)+'" y="15">'+esc(graph.y)+'</text>'
  +graph.series.map((s,i)=>'<polyline points="'+s.points.map(([a,b])=>x(a)+','+y(b)).join(' ')+'" fill="none" stroke="'+colors[i%colors.length]+'" stroke-width="2.5"/>').join('')+'</svg>';
 return '<figure class="graph-figure">'+svg+'<figcaption>'+esc(graph.description)+' · '+graph.series.map((s,i)=>'<span style="color:'+colors[i%colors.length]+'">'+esc(s.name)+'</span>').join(' · ')+'</figcaption></figure>';
}
function formulaBox(ticket){
 return ticket.formula?'<aside><b>'+esc(ticket.formula)+'</b><ul>'+(ticket.conditions??[]).map(line=>'<li>'+esc(line)+'</li>').join('')+'</ul></aside>':'';
}
const argumentFields=[['thesis','Тезис'],['argument','Аргумент'],['counterargument','Контраргумент'],['synthesis','Вывод с учётом возражения']];
function taskImage(ticket){
 const asset=ticket.image;
 if(!asset||!/^\.\/assets\/math\/[a-z0-9-]+\.png$/.test(asset.src))return '';
 const src=esc(asset.src);
 return '<figure class="task-image"><a href="'+src+'" target="_blank" rel="noopener" aria-label="Открыть условие крупным планом">'
  +'<img loading="lazy" decoding="async" src="'+src+'" alt="'+esc(asset.alt)+'"></a>'
  +'<figcaption>'+(asset.kind==='source'?'Фрагмент исходного PDF':'Формула задания')+' · нажми, чтобы увеличить</figcaption></figure>';
}
function ticketHint(ticket){
 return ticket.hint?'<details class="task-hint"><summary>Подсказка</summary><p>'+esc(ticket.hint)+'</p></details>':'';
}
function renderTicket(ticket){
 if(!ticket.type)return card(ticket);
 const {n}=ticket;
 let body='';
 switch(ticket.type){
 case 'definition': body=(ticket.example?'<p>'+esc(ticket.example)+'</p>':'')+solution(ticket.answer); break;
 case 'oral_exam': body=solution(ticket.answer); break;
 case 'timeline': body=activity(timingFields(ticket.events)); break;
 case 'concept_map':
 case 'glossary_match': body=activity(matchingFields(ticket.pairs)); break;
 case 'compare_schools': body=activity(ticket.comparison.map(row=>field(row.criterion+' · '+ticket.school_a,'textarea')+field(row.criterion+' · '+ticket.school_b,'textarea')).join(''),'Сверить таблицу');break;
 case 'argumentation': body=activity(argumentFields.map(([,label])=>field(label,'textarea')).join(''),'Сверить аргументацию');break;
 case 'formula_proof': body=activity(ticket.proofSteps.map(step=>field(step.prompt,'textarea')).join(''),'Сверить доказательство');break;
 case 'calculation':
 case 'formula_application':
 case 'elasticity_case':
 case 'step_by_step': body=formulaBox(ticket)+activity(numericFields(ticket.steps));break;
 case 'parameterized': {
  const parameter=ticket.variant;
  if(!parameter||!Array.isArray(parameter.values)||!parameter.values.length||!parameter.values.every(Number.isFinite))return '<p>Некорректные данные задания.</p>';
  const value=parameter.values[Math.floor(Math.random()*parameter.values.length)];
  body='<p>'+esc(parameter.template.replaceAll('{'+parameter.parameter+'}',value))+'</p>'+activity('<input type="hidden" name="parameter" value="'+esc(value)+'">'+field(parameter.resultLabel,'number'))+'<button type="button" class="new-variant">Другой вариант</button>';
  break;
 }
 case 'graph_plot': body=activity(numericFields(ticket.steps));break;
 case 'graph_analysis': body=graphFigure(ticket.graph)+activity(choiceFields(ticket.quiz));break;
 case 'quiz_binary':
 case 'normative_check': body=activity(choiceFields(ticket.quiz));break;
 case 'case_analysis': body=activity(choiceFields({question:'Какое действие выбрать?',options:ticket.options})+field('Обоснуй решение и укажи раздел методички','textarea'),'Сверить решение');break;
 case 'competency_check': body=activity(ticket.items.map(line=>'<label><input type="checkbox"> '+esc(line)+'</label>').join(''),'Подвести итог');break;
 default: return '<p>Этот тип задания пока не поддерживается.</p>';
 }
 const follow=followUps(ticket).map(item=>'<details><summary>'+esc(item.question)+'</summary><p>'+esc(item.answer)+'</p></details>').join('');
 return '<div class="typed-ticket" data-ticket="'+n+'"><label><input type="checkbox" '+(studied.has(n)?'checked':'')+' data-change="study:'+n+'"> Тема изучена</label>'
  +'<label><input type="checkbox" '+(marked.has(n)?'checked':'')+' data-change="mark:'+n+'"> На повтор</label><p>'+esc(ticket.prompt)+'</p>'
  +taskImage(ticket)+responsePlan(ticket)+ticketHint(ticket)+body+sourceLink(ticket.source)+follow+'</div>';
}
const closeEnough=(actual,expected)=>Number.isFinite(actual)&&Math.abs(actual-expected)<=1e-8*Math.max(1,Math.abs(expected));
function feedback(form){
 const ticket=byNumber.get(Number(form.closest('[data-ticket]').dataset.ticket));
 const output=form.querySelector(':scope > output');
 const numeric=()=>Array.from(form.querySelectorAll('input[type=number]'),input=>input.valueAsNumber);
 const selections=()=>Array.from(form.querySelectorAll('select'),select=>Number(select.value));
 const selected=()=>Number(new FormData(form).get('option'));
 const list=parts=>'<ol>'+parts.map(text=>'<li>'+esc(text)+'</li>').join('')+'</ol>';
 let result='',ok=null;
 switch(ticket.type){
 case 'timeline':{
  const chosen=selections();
  ok=ticket.correct_order.every((id,i)=>chosen[i]===id);
  result=list(ticket.correct_order.map(i=>ticket.events[i].event))+'<p>'+esc(ticket.explanation)+'</p>';
  break;
 }
 case 'concept_map':
 case 'glossary_match':{
  const chosen=selections();
  ok=chosen.every((id,i)=>id===i);
  result=list(ticket.pairs.map(([a,b])=>a+' — '+b));
  break;
 }
 case 'compare_schools': result='<p>Сравни свои формулировки с образцом по каждому критерию.</p>'+comparisonTable(ticket);break;
 case 'argumentation': result='<p>Проверь, поддерживает ли аргумент тезис и отвечает ли вывод на возражение.</p>'+list(argumentFields.map(([key,label])=>label+' — '+ticket[key]));break;
 case 'formula_proof': result='<p>Сверь ход доказательства. Эквивалентные формулировки допустимы.</p>'+list(ticket.proofSteps.map(s=>s.sample));break;
 case 'calculation':
 case 'formula_application':
 case 'elasticity_case':
 case 'step_by_step':
 case 'graph_plot':{
  const entered=numeric(),checks=ticket.steps.map((step,i)=>closeEnough(entered[i],step.expected));
  ok=checks.every(Boolean);
  result=list(ticket.steps.map((s,i)=>(checks[i]?'✓':'×')+' '+s.prompt+' '+s.expected+(s.unit?' '+s.unit:'')+' · '+s.explanation));
  if(ticket.type==='graph_plot')result+=graphFigure(ticket.graph);
  break;
 }
 case 'parameterized': {
  const v=ticket.variant,value=Number(new FormData(form).get('parameter')),expected=v.slope*value+v.intercept;
  ok=closeEnough(numeric()[0],expected);
  result='<p>'+esc(v.resultLabel)+' = '+esc(expected)+'. '+esc(v.explanation)+'</p>';break;
 }
 case 'case_analysis': ok=selected()===ticket.correct;result='<p>Образец обоснования · '+esc(ticket.answer)+'</p>';break;
 case 'graph_analysis':
 case 'quiz_binary':
 case 'normative_check': ok=selected()===ticket.quiz.correct;result='<p>'+esc(ticket.quiz.explanation)+'</p>';break;
 case 'competency_check': result='<p>Подтверждено '+form.querySelectorAll('input:checked').length+' из '+ticket.items.length+' навыков.</p>';break;
 }
 if(ok===false)mark(ticket.n,true);
 const status=ok===null?'Самопроверка':ok?'Верно':'Есть ошибки · билет добавлен на повтор';
 output.innerHTML='<b>'+status+'</b>'+result+'<p>'+esc(ticket.answer)+'</p>';
}
o.addEventListener('submit',event=>{
 if(!event.target.matches('.activity'))return;
 event.preventDefault();feedback(event.target);
});
o.addEventListener('click',event=>{
 const button=event.target;
 if(button.matches('.check-step')){
  const row=button.closest('.numeric-step'),input=row.querySelector('input');
  if(!input.reportValidity())return;
  const ticket=byNumber.get(Number(row.closest('[data-ticket]').dataset.ticket));
  const step=ticket.steps[Number(button.dataset.step)];
  const ok=closeEnough(input.valueAsNumber,step.expected);
  if(!ok)mark(ticket.n,true);
  row.querySelector('output').textContent=(ok?'Верно. ':'Проверь вычисление. Ожидается '+step.expected+'. ')+step.explanation;
  return;
 }
 if(!button.matches('.new-variant'))return;
 const view=event.target.closest('[data-ticket]');
 view.outerHTML=renderTicket(byNumber.get(Number(view.dataset.ticket)));
});
function jump(n){selectedModule='';renderModules();mode(0);let item=document.getElementById('t'+n);if(item){item.open=true;item.scrollIntoView()}}
function setActiveMode(m){
 modeIndex=m;
 document.body.dataset.studyMode=String(m);
 el('modes').querySelectorAll('button').forEach(button=>{
  const active=Number(button.dataset.mode)===(m===1||m===2||m===3?0:m);
  button.classList.toggle('on',active);
  button.setAttribute('aria-pressed',String(active));
 });
 el('moduleRail').hidden=![0,2,3].includes(m);
}
function mode(m){
 setActiveMode(m);
 studyUI.showMode(m);
 if(m>=5)return;
 if(m===4){renderProgress();return}
 list=rows.filter(r=>!selectedModule||moduleByTicket.get(r.n)===selectedModule);
 if(m===0||m===3){
  if(m===3){
   list=list.filter(r=>marked.has(r.n));
   if(!list.length){o.innerHTML='<article>В этом модуле пока нет билетов на повтор.</article>';return}
  }
  o.innerHTML='<input aria-label="Поиск" placeholder="Номер или текст вопроса" data-input="filter"><div class="catalog-actions"><button type="button" data-study="random">Случайный вопрос</button><button data-action="mode:2">Устный билет</button><button data-action="mode:3">На повтор</button></div>'+(m===3?'<button data-action="start-list">Квиз по отмеченным</button>':'')+'<section></section>';
  filter('');return;
 }
 if(m===1){start(list);return}
 const ticket=shuffle(list.filter(r=>r.n!==last))[0]||list[0];last=ticket.n;
 const items=followUps(ticket),item=items[Math.floor(Math.random()*items.length)];
 const prompt=ticket.type?'<p>'+esc(ticket.prompt)+'</p>'+taskImage(ticket):'';
 o.innerHTML='<article><small>БИЛЕТ '+ticket.n+'</small><h2>'+esc(ticket.title)+'</h2>'+prompt
  +(responsePlan(ticket)||(ticket.type?'Сформулируй ход решения и объясни свой вывод.':'Дай определение, объясни механизм и приведи собственный пример.'))
  +(item?'<aside>'+esc(item.question)+'</aside>':'')+'<details><summary>Сверить с разбором</summary>'+renderTicket(ticket)
  +'</details><button data-action="mode:2">Другой билет →</button></article>';
}
function filter(s){s=s.trim().toLowerCase().replaceAll('ё','е');o.querySelector('section').innerHTML=list.filter(r=>/^\d+$/.test(s)?r.n===Number(s):[r.title,r.t,r.prompt].filter(Boolean).join(' ').toLowerCase().replaceAll('ё','е').includes(s)).map(r=>'<details id=t'+r.n+'><summary><span id=badge'+r.n+'>'+(studied.has(r.n)?'✓ ':'')+'</span>'+r.n+'. ' +esc(r.title)+' <span id="status'+r.n+'">'+studyUI.statusChip(r)+'</span></summary>'+renderTicket(r)+'</details>').join('')||'Совпадений нет'}
function ticketQuiz(ticket){
 if(ticket.quiz)return ticket.quiz;
 if(ticket.type==='case_analysis')return {question:ticket.prompt,options:ticket.options,correct:ticket.correct,explanation:ticket.answer};
 if(ticket.q&&ticket.y&&ticket.z)return {question:ticket.q,options:[ticket.y,ticket.z],correct:0,explanation:ticket.d};
 return null;
}
function start(tickets){list=shuffle(tickets.filter(ticketQuiz));pos=0;bad=[];ask()}
function ask(){
 if(!list.length){o.innerHTML='<article>В этой подборке нет коротких квизов. Открой задания в конспекте, чтобы решить их в полном формате.</article>';return}
 if(pos===list.length){
  o.innerHTML='<article><h2>Верно '+(pos-bad.length)+' из '+pos+'</h2>'+(bad.length?'<button data-action="start-bad">Повторить ошибки</button>':'<p>Все ответы верны.</p>')+'</article>';return;
 }
 const r=list[pos],quiz=ticketQuiz(r),order=shuffle(quiz.options.map((_,i)=>i));
 correct=order.indexOf(quiz.correct);
 o.innerHTML='<article><small>ВОПРОС '+(pos+1)+' / '+list.length+'</small><progress max="'+list.length+'" value="'+pos+'"></progress>'
  +(r.e?'<p>'+esc(r.e)+'</p>':'')+taskImage(r)+(r.type==='graph_analysis'?graphFigure(r.graph):'')
  +'<h3>'+esc(quiz.question)+'</h3>'+order.map((id,i)=>'<button class="option" data-action="checkAnswer:'+i+'">'+esc(quiz.options[id])+'</button>').join('')+'<section></section></article>';
}
function checkAnswer(i){
 const r=list[pos++],ok=i===correct;
 if(!ok){bad.push(r);mark(r.n,true)}
 o.querySelectorAll('button.option').forEach((button,j)=>{button.disabled=true;button.style.background=j===correct?'#d6f1dc':'#f8e3df'});
 o.querySelector('section').innerHTML='<b>'+(ok?'Верно':'Ошибка. Тема добавлена на повтор')+' · '+r.n+'. '+esc(r.t)+'</b><p>'+esc(ticketQuiz(r).explanation)
  +'</p><details><summary>Подробный разбор</summary>'+renderTicket(r)+'</details><button class="on" data-action="ask">Дальше →</button>';
}

document.addEventListener('click',event=>{
 const button=event.target.closest('button[data-action]');
 if(!button)return;
 const [action,arg]=button.dataset.action.split(':');
 const n=Number(arg);
 if(action==='mode'&&Number.isInteger(n))mode(n);
 else if(action==='jump'&&Number.isSafeInteger(n))jump(n);
 else if(action==='checkAnswer'&&Number.isSafeInteger(n))checkAnswer(n);
 else if(action==='ask')ask();
 else if(action==='start-bad')start(bad);
 else if(action==='start-list')start(list);
});
document.addEventListener('change',event=>{
 const input=event.target;
 if(!input.matches('input[data-change]'))return;
 const [action,id]=input.dataset.change.split(':');
 const n=Number(id);
 if(!Number.isSafeInteger(n)||!byNumber.has(n))return;
 if(action==='study')study(n,input.checked);
 if(action==='mark')mark(n,input.checked);
});
document.addEventListener('input',event=>{
 if(event.target.matches('input[data-input="filter"]'))filter(event.target.value);
});
