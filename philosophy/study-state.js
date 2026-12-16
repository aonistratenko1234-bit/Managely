(function (global) {
  'use strict';
  const KEY = 'mg_study_plan_v1';
  const DAY = 86400000;
  const GOAL = 300;
  const intervals = [0, 1, 3, 7, 14, 30, 60];
  const empty = () => ({theme: 'light', activeSubject: '', subjects: {}, lastVisit: 0, awayDays: 0});
  const emptySubject = () => ({items: {}, days: {}, cursor: null});
  const idOK = id => typeof id === 'string' && /^[a-z][a-z0-9_]{0,40}$/.test(id) && !['constructor','prototype'].includes(id);
  const numberOK = n => Number.isSafeInteger(n) && n > 0 && n <= 1000000;
  const timestampOK = n => Number.isSafeInteger(n) && n >= 0 && n < 8640000000000000;
  const object = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
  const dayKey = (date = new Date()) => [String(date.getFullYear()).padStart(4,'0'),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  function daysAgo(offset, now = Date.now()) {
    const date = new Date(now);
    date.setDate(date.getDate() - offset);
    return dayKey(date);
  }
  function calendarDays(from, to) {
    const asDay = n => Date.parse(dayKey(new Date(n)) + 'T00:00:00Z');
    return Math.max(0, Math.round((asDay(to) - asDay(from)) / DAY));
  }
  function subject(state,id) {
    if (!idOK(id)) throw Error('Некорректный предмет');
    if (!Object.hasOwn(state.subjects,id)) state.subjects[id] = emptySubject();
    return state.subjects[id];
  }
  function clean(raw) {
    if (!object(raw) || !object(raw.subjects) || Object.keys(raw.subjects).length > 40) throw Error('Некорректные данные прогресса');
    const result = empty();
    result.theme = raw.theme === 'dark' ? 'dark' : 'light';
    result.lastVisit = timestampOK(raw.lastVisit) ? raw.lastVisit : 0;
    result.awayDays = Number.isSafeInteger(raw.awayDays) && raw.awayDays >= 0 ? raw.awayDays : 0;
    result.activeSubject = idOK(raw.activeSubject) ? raw.activeSubject : '';
    for (const [id, input] of Object.entries(raw.subjects)) {
      if (!idOK(id) || !object(input) || !object(input.items) || !object(input.days) ||
          Object.keys(input.items).length > 3000 || Object.keys(input.days).length > 5000) throw Error('Некорректная запись предмета');
      const output = subject(result,id);
      for (const [n, r] of Object.entries(input.items)) {
        if (!/^[1-9]\d*$/.test(n) || !numberOK(Number(n)) || !object(r) || !Number.isInteger(r.level) || r.level < 0 ||
            r.level >= intervals.length || !timestampOK(r.last) || !timestampOK(r.due) || !timestampOK(r.attempts) || !timestampOK(r.misses) ||
            r.due < r.last || r.misses > r.attempts) throw Error('Некорректная запись билета');
        output.items[n] = {level:r.level,last:r.last,due:r.due,attempts:r.attempts,misses:r.misses};
      }
      for (const [day, value] of Object.entries(input.days)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !object(value) || !Number.isInteger(value.seconds) ||
            value.seconds < 0 || value.seconds > 86400 || !timestampOK(value.answers)) throw Error('Некорректная история занятий');
        output.days[day] = {seconds:value.seconds,answers:value.answers};
      }
      const c = input.cursor;
      if (c !== null && c !== undefined) {
        if (!object(c) || !numberOK(c.n) || !['learn','catalog'].includes(c.view)) throw Error('Некорректная позиция');
        output.cursor = {n:c.n,view:c.view,resume:c.resume === true};
      }
    }
    return result;
  }
  function visit(state, now = Date.now()) {
    if (!state.lastVisit || dayKey(new Date(state.lastVisit)) !== dayKey(new Date(now))) {
      state.awayDays = state.lastVisit ? calendarDays(state.lastVisit,now) : 0;
    }
    state.lastVisit = now;
  }
  function record(data,n,knew,now = Date.now()) {
    const prior = data.items[n];
    const level = knew ? Math.min((prior?.level ?? 0)+1,intervals.length-1) : 0;
    const duration = knew ? intervals[level]*DAY : 10*60000;
    const entry = {level,last:now,due:now+duration,attempts:(prior?.attempts??0)+1,misses:(prior?.misses??0)+(knew?0:1)};
    data.items[n] = entry;
    entryForDay(data,now).answers++;
    return entry;
  }
  function seed(data,n,known,now = Date.now()) {
    if (Object.hasOwn(data.items,n)) return;
    data.items[n] = {level:known?1:0,last:now,due:now,attempts:0,misses:0};
  }
  function entryForDay(data,now) {return data.days[dayKey(new Date(now))] ??= {seconds:0,answers:0};}
  function addSeconds(data,seconds,now = Date.now()) {
    const entry = entryForDay(data,now);
    entry.seconds = Math.min(86400,entry.seconds+seconds);
  }
  function plan(data,tickets,now = Date.now(),reviewLimit=8,newLimit=3) {
    const due = tickets.filter(t=>data.items[t.n]?.due<=now).sort((a,b)=>data.items[a.n].due-data.items[b.n].due);
    const fresh = tickets.filter(t=>!Object.hasOwn(data.items,t.n));
    const review = due.slice(0,reviewLimit),unseen=fresh.slice(0,newLimit);
    return {review,unseen,totalDue:due.length,totalNew:fresh.length,seconds:review.length*60+unseen.length*120};
  }
  function confidence(entry,now = Date.now()) {
    if (!entry || entry.level===0) return 0;
    const interval = Math.max(DAY,entry.due-entry.last);
    const overdue = Math.max(0,now-entry.due);
    const base = [0,.28,.52,.73,.88,.96,1][entry.level];
    return base * Math.pow(.7,overdue/interval);
  }
  function status(entry,now = Date.now()) {
    if (!entry) return {key:'new',text:'Не изучен'};
    if (entry.level===0 || entry.level===1 && entry.due>now) return {key:'learning',text:'Изучаю'};
    if (entry.due<=now || entry.level<4) return {key:'review',text:'Повторяю'};
    return {key:'mastered',text:'Выучен'};
  }
  function history(state,now=Date.now(),length=7) {
    const totals = {};
    for (const {days} of Object.values(state.subjects)) {
      for (const [day, entry] of Object.entries(days)) {
        const agg = totals[day] ??= {seconds:0,answers:0};
        agg.seconds+=entry.seconds;agg.answers+=entry.answers;
      }
    }
    const goalDone=day=>(totals[day]?.seconds??0)>=GOAL;
    let streak=0,offset=goalDone(daysAgo(0,now))?0:1;
    while (goalDone(daysAgo(offset++,now))) streak++;
    return {today:totals[daysAgo(0,now)]??{seconds:0,answers:0},streak,
      points:Array.from({length},(_,i)=>{const day=daysAgo(length-1-i,now);return {day,...(totals[day]??{seconds:0,answers:0})};})};
  }
  global.ManagelyStudy = {KEY,DAY,GOAL,empty,clean,subject,visit,record,seed,addSeconds,plan,confidence,status,history};
})(globalThis);
