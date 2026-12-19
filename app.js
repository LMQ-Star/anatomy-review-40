(function(){
'use strict';
const D = window.__DATA__;
if(!D){ document.getElementById('main').innerHTML = '<div class="card"><h2>数据没有加载</h2><p class="muted">请确认 data.js 与 index.html 在同一目录。</p></div>'; return; }
const ITEMS = D.items, NOTES = D.notes, MOCK = D.mock, META = D.meta;
const BY_ID = new Map(ITEMS.map(x => [x.id, x]));
const TYPES = { single:'单项选择', multi:'多项选择', judge:'判断', fill:'填空', term:'名词解释', short:'简答' };
const TYPE_LIST = ['single','multi','judge','fill','term','short'];
const TYPE_DESC = {
  single:'4～5 个选项，选完立刻看答案',
  multi:'选全才对，少选也算错',
  judge:'对/错，快速过概念',
  fill:'原资料考点，改为填空自测',
  term:'先回忆，再看参考答案',
  short:'大题模板，先背要点',
  mix:'6 种题型随机穿插，查出真实漏洞'
};
const TYPE_ICON = { single:'◉', multi:'☑', judge:'⚖', fill:'▭', term:'❖', short:'✎', mix:'✦' };
const CHAPTERS = ['运动系统','内脏学','脉管系统','感觉器','神经系统'];
const ORIGINS = ['资料原题','资料改写','拓展','自动拓展·资料','自动拓展·教材原文'];
const ORIGIN_LABEL = {'拓展':'人工拓展','自动拓展·资料':'自动拓展（资料）','自动拓展·教材原文':'自动拓展（教材原文）'};
function originLabel(o){ return ORIGIN_LABEL[o] || o || '资料原题'; }
function originClass(o){ return o==='资料原题' ? 'good' : (String(o||'').startsWith('自动拓展') ? 'warn' : 'soft'); }
const STORE_KEY = 'anatomy_review_v1';
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const main = $('#main');
const tabbar = $('#tabbar');

function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
// 教材名词词典：只用资料和教材要点里已有的名解
const GLOSSARY = new Map();
ITEMS.filter(x=>x.type==='term').forEach(x=>{
  const k=(x.stem||'').trim(); if(!k) return;
  const prev=GLOSSARY.get(k);
  if(!prev || (x.ans||'').length > (prev.ans||'').length){
    GLOSSARY.set(k,{ans:x.ans||'',source:x.source||'',chapter:x.chapter||''});
  }
});
const TERM_KEYS=[...GLOSSARY.keys()].sort((a,b)=>b.length-a.length);
const escRe=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const TERM_RE=TERM_KEYS.length ? new RegExp('('+TERM_KEYS.map(escRe).join('|')+')','g') : null;
const NUM_RE=/\d+(?:\.\d+)?\s*(?:cm|mm|ml|kg|%|°|℃|个|对|块|条|支|层|周|岁|天|小时|分钟|胸椎|腰椎|颈椎|骶椎|肋|节|级|期)?/g;
const CN_NUM_RE=/(?:[一二三四五六七八九十两]+(?:个|条|处|对|块|支|层|周|次)|第[一二三四五六七八九十]+)/g;
const KEY_RE=/(?:最窄|最宽|最大|最小|最长|最短|最高|最低|最厚|最薄|最灵活|最薄弱|起搏点|好发部位|重要标志|标志|生命中枢|关键)/g;
const NEG_RE=/(?:不属于|不包括|不正确|错误的是|错误|例外|除外)/g;
function highlightPlain(raw){
  let h=esc(raw);
  h=h.replace(NUM_RE, m=>'<span class="hl-num">'+m+'</span>');
  h=h.replace(CN_NUM_RE, m=>'<span class="hl-num">'+m+'</span>');
  h=h.replace(KEY_RE, m=>'<span class="hl-key">'+m+'</span>');
  h=h.replace(NEG_RE, m=>'<span class="hl-neg">'+m+'</span>');
  return h;
}
function annotate(raw){
  const text=String(raw==null?'':raw);
  if(!TERM_RE || !TERM_KEYS.length) return highlightPlain(text);
  let out='', last=0, m; TERM_RE.lastIndex=0;
  while((m=TERM_RE.exec(text))){
    if(m.index>last) out+=highlightPlain(text.slice(last,m.index));
    const term=m[1];
    out+='<span class="term-link" data-term="'+esc(term)+'" role="button" tabindex="0">'+esc(term)+'</span>';
    last=m.index+term.length;
  }
  if(last<text.length) out+=highlightPlain(text.slice(last));
  return out;
}
function keyTermOf(item){
  if(item._keyTerm && GLOSSARY.has(item._keyTerm)) return item._keyTerm;
  const primary=[item.stem, ...(item.options||[])].join(' ');
  const secondary=[item.ans||'', item.explain||''].join(' ');
  let found='';
  for(const t of TERM_KEYS){
    if(primary.includes(t)){ found=t; break; }
  }
  if(!found){
    for(const t of TERM_KEYS){
      if(secondary.includes(t)){ found=t; break; }
    }
  }
  if(!found){
    if(GLOSSARY.has(item.chapter)) found=item.chapter;
    else if(GLOSSARY.has('人体解剖学')) found='人体解剖学';
    else found='运动系统';
  }
  item._keyTerm=found;
  return found;
}
function legendHtml(){
  return '<div class="legend"><span class="lg"><span class="term-demo">重点名词</span> 点按看解释</span><span class="lg"><span class="hl-num">15cm</span> 数字/距离</span><span class="lg"><span class="hl-key">最窄</span> 高频结论</span><span class="lg"><span class="hl-neg">不属于</span> 易错/否定</span><span class="lg"><s>错误选项</s> 删除线</span></div>';
}
function showTerm(term){
  const sheet=document.getElementById('termSheet'); if(!sheet) return;
  const g=GLOSSARY.get(term);
  document.getElementById('termSheetTitle').textContent=term;
  document.getElementById('termSheetBody').textContent=g?g.ans:'资料和教材要点里暂时没有这个词的单独名解。';
  document.getElementById('termSheetSrc').textContent=g?('来源：'+(g.source||'资料名解')+(g.chapter?' · '+g.chapter:'')):'';
  sheet.hidden=false; document.body.classList.add('sheet-open');
}
function closeTerm(){
  const sheet=document.getElementById('termSheet'); if(sheet){sheet.hidden=true; document.body.classList.remove('sheet-open');}
}
// 点击名词（捕获阶段，避免点到选项按钮）
document.addEventListener('click', e=>{
  const link=e.target && e.target.closest ? e.target.closest('.term-link') : null;
  if(link){ e.preventDefault(); e.stopPropagation(); showTerm(link.dataset.term); return; }
  if(e.target && (e.target.id==='termSheetClose' || e.target.id==='termSheet')){ closeTerm(); }
}, true);
document.addEventListener('keydown', e=>{
  if(e.key!=='Enter' && e.key!==' ') return;
  const link=e.target && e.target.closest ? e.target.closest('.term-link') : null;
  if(link){ e.preventDefault(); e.stopPropagation(); showTerm(link.dataset.term); }
});
function shuffle(a){ a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
function todayKey(d=new Date()){
  const p=n=>String(n).padStart(2,'0');
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());
}
function dateFromKey(k){ const [y,m,d]=k.split('-').map(Number); return new Date(y,m-1,d); }
function fmtDuration(sec){
  sec = Math.max(0, Math.floor(sec||0));
  if(sec < 60) return sec + ' 秒';
  const m = Math.floor(sec/60);
  if(m < 60) return m + ' 分钟';
  return Math.floor(m/60) + ' 小时 ' + (m%60) + ' 分钟';
}
function shortDuration(sec){
  sec = Math.max(0, Math.floor(sec||0));
  if(sec < 60) return '0分';
  if(sec < 3600) return Math.floor(sec/60) + '分';
  return (sec/3600).toFixed(1) + '时';
}
function fmtClock(sec){
  sec = Math.max(0, Math.floor(sec||0));
  const h=Math.floor(sec/3600), m=Math.floor((sec%3600)/60), s=sec%60;
  const p=n=>String(n).padStart(2,'0');
  return h ? h+':'+p(m)+':'+p(s) : p(m)+':'+p(s);
}
function pct(x){ return x==null ? '—' : Math.round(x*100) + '%'; }
function typeName(t){ return TYPES[t] || (t==='mix' ? '混合' : '模拟考'); }

function defaultState(){
  return {
    v:1, examDate:(META.examDate||'2026-12-23'), theme:'auto', shuffle:true,
    usage:{ totalSec:0, byDay:{} },
    attempts:[], wrong:{}, mastered:0,
    current:null, lastResult:null, lastMock:null, mockHistory:[],
    plan:{ round:1, seen:{}, done:false },
    knowledge:{ selected:{}, mastered:{}, custom:[], skipped:false },
    pomodoro:{ running:false, phase:'focus', remaining:25*60, focusMin:25, breakMin:5, endsAt:0, completed:0, totalFocusSec:0 },
    createdAt:Date.now()
  };
}
function loadState(){
  try{
    const raw = localStorage.getItem(STORE_KEY);
    if(!raw) return defaultState();
    const s = JSON.parse(raw);
    const d = defaultState();
    const out = Object.assign(d, s||{});
    out.usage = Object.assign(d.usage, out.usage||{});
    out.usage.byDay = out.usage.byDay || {};
    out.pomodoro = Object.assign(d.pomodoro, out.pomodoro||{});
    out.wrong = out.wrong || {};
    out.attempts = Array.isArray(out.attempts) ? out.attempts : [];
    out.mockHistory = Array.isArray(out.mockHistory) ? out.mockHistory : [];
    out.plan = Object.assign({ round:1, seen:{}, done:false }, out.plan||{});
    out.plan.seen = out.plan.seen || {};
    out.knowledge = Object.assign({ selected:{}, mastered:{}, custom:[], skipped:false }, out.knowledge||{});
    out.knowledge.selected = out.knowledge.selected || {};
    out.knowledge.mastered = out.knowledge.mastered || {};
    out.knowledge.custom = Array.isArray(out.knowledge.custom) ? out.knowledge.custom : [];
    if(!out.examDate) out.examDate = (META.examDate||'2026-12-23');
    return out;
  }catch(e){ return defaultState(); }
}
let state = loadState();
let session = state.current || null;
if(session && (!Array.isArray(session.queue) || !session.queue.length)) session = null;
if(session){ session.qStart = Date.now(); session.multiSel = session.multiSel || []; session.answers = session.answers || {}; session.reveal = session.reveal || {}; session.fillDraft = session.fillDraft || {}; }
let menuSel = { type:'single', chapter:'全部', count:20, origin:'全部' };
let notesSel = { sub:'book', chapter:'全部' };
let view = { name:'home' };
let textbookRun = null;
let textbookOpen = null;
let usageTimer = 0;
let saveCounter = 0;
let lastInteraction = Date.now();

function persist(){
  try{
    state.current = session || null;
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  }catch(e){ /* 隐私模式或空间不足时仍可在本次会话使用 */ }
}
function markInteraction(){ lastInteraction = Date.now(); }
['pointerdown','keydown','scroll','touchstart'].forEach(ev => document.addEventListener(ev, markInteraction, {passive:true}));
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'hidden') persist(); });
window.addEventListener('pagehide', persist);

// 主题
function applyTheme(){
  const t = state.theme || 'auto';
  const dark = t === 'dark' || (t === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
applyTheme();
let storageAsked=false;
function requestPersistent(){ if(storageAsked) return; storageAsked=true; try{ if(navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(()=>{}); }catch(e){} }
document.addEventListener('pointerdown', requestPersistent, {once:true});
if(window.matchMedia){ try{ window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', ()=>{ if((state.theme||'auto')==='auto') applyTheme(); }); }catch(e){} }

// 番茄钟
let audioCtx = null;
function unlockAudio(){
  try{
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return;
    if(!audioCtx) audioCtx = new AC();
    if(audioCtx.state === 'suspended') audioCtx.resume();
  }catch(e){}
}
function beep(){
  try{
    if(!audioCtx) return;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type='sine'; o.frequency.value=880;
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.12, audioCtx.currentTime+0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime+0.5);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime+0.55);
  }catch(e){}
}
function pomoRemaining(){
  const p = state.pomodoro;
  if(!p) return 0;
  if(p.running) return Math.max(0, Math.ceil((p.endsAt - Date.now())/1000));
  return Math.max(0, p.remaining || 0);
}
function pomoTick(){
  const p = state.pomodoro;
  if(!p || !p.running) return;
  const left = Math.max(0, Math.ceil((p.endsAt - Date.now())/1000));
  if(left > 0){ p.remaining = left; return; }
  if(p.phase === 'focus'){
    p.completed = (p.completed||0) + 1;
    p.totalFocusSec = (p.totalFocusSec||0) + (p.focusMin||25)*60;
    p.phase = 'break';
    p.remaining = (p.breakMin||5)*60;
    p.endsAt = Date.now() + p.remaining*1000;
    toast('专注完成，休息 ' + (p.breakMin||5) + ' 分钟');
    beep();
  } else {
    p.phase = 'focus';
    p.remaining = (p.focusMin||25)*60;
    p.running = false;
    p.endsAt = 0;
    toast('休息结束，开始下一轮');
    beep();
  }
  persist();
}
function startPomo(){
  const p = state.pomodoro;
  if(p.running) return;
  unlockAudio();
  if(!p.remaining || p.remaining <= 0) p.remaining = (p.phase==='break' ? (p.breakMin||5) : (p.focusMin||25))*60;
  p.running = true;
  p.endsAt = Date.now() + p.remaining*1000;
  persist(); updateLive();
}
function pausePomo(){
  const p = state.pomodoro;
  if(!p.running) return;
  p.remaining = Math.max(0, Math.ceil((p.endsAt - Date.now())/1000));
  p.running = false; p.endsAt = 0;
  persist(); updateLive();
}
function resetPomo(){
  const p = state.pomodoro;
  p.running = false; p.endsAt = 0; p.phase = 'focus';
  p.remaining = (p.focusMin||25)*60;
  persist(); updateLive();
}

// 教材基础过关：把 12 节教材要点拆成 109 个知识点
function bookChapter(title){
  if(String(title||'').startsWith('绪论')) return '绪论';
  for(const ch of CHAPTERS) if(String(title||'').startsWith(ch)) return ch;
  return '综合';
}
const BOOK_SECTIONS = NOTES.filter(n=>String(n.source).includes('教材补充')).map((n,si)=>{
  const lines=String(n.body||'').split(/\n+/).map(x=>x.trim()).filter(Boolean);
  let plain=''; const points=[];
  lines.forEach(line=>{
    if(line.startsWith('一句话：')){ plain=line.replace(/^一句话：/,''); return; }
    if(!line.startsWith('•')) return;
    const body=line.replace(/^•\s*/,'');
    const title=body.split('：')[0].slice(0,28) || body.slice(0,28);
    const id='kp-'+si+'-'+points.length;
    points.push({id, title, body, chapter:bookChapter(n.title), sectionTitle:n.title, sectionId:'sec-'+si});
  });
  return {id:'sec-'+si, title:n.title, chapter:bookChapter(n.title), plain, points};
});
const BOOK_POINTS = BOOK_SECTIONS.flatMap(s=>s.points);
const BOOK_POINT_BY_ID = new Map(BOOK_POINTS.map(p=>[p.id,p]));
function customPoints(){ return (state.knowledge && state.knowledge.custom) || []; }
function allKnowledgePoints(){ return BOOK_POINTS.concat(customPoints()); }
function knowledgePointById(id){ return BOOK_POINT_BY_ID.get(id) || customPoints().find(p=>p.id===id); }
function selectedKnowledge(){ const sel=(state.knowledge && state.knowledge.selected) || {}; return allKnowledgePoints().filter(p=>sel[p.id]); }
function knowledgeCounts(){
  const sel=selectedKnowledge(), mastered=(state.knowledge && state.knowledge.mastered) || {};
  return {selected:sel.length, total:allKnowledgePoints().length, mastered:sel.filter(p=>mastered[p.id]).length};
}
function textbookDone(){
  const sel=selectedKnowledge(), mastered=(state.knowledge && state.knowledge.mastered) || {};
  return sel.length>0 && sel.every(p=>mastered[p.id]);
}
function textbookComplete(){ return !!(state.knowledge && (state.knowledge.skipped || textbookDone())); }

// 使用时间：前台且 5 分钟内有操作才计时
setInterval(()=>{
  pomoTick();
  if(document.visibilityState === 'visible' && (Date.now() - lastInteraction < 15*60*1000 || (state.pomodoro && state.pomodoro.running))){
    state.usage.totalSec = (state.usage.totalSec||0) + 1;
    const k = todayKey();
    state.usage.byDay[k] = (state.usage.byDay[k]||0) + 1;
    saveCounter++;
    if(saveCounter % 10 === 0) persist();
  }
  updateLive();
}, 1000);

function updateLive(){
  const homeUsed = document.querySelector('#home-used');
  if(homeUsed) homeUsed.textContent = shortDuration(state.usage.totalSec);
  const homeToday = document.querySelector('#home-today');
  if(homeToday) homeToday.textContent = shortDuration(state.usage.byDay[todayKey()]||0);
  const statsUsed = document.querySelector('#stats-used');
  if(statsUsed) statsUsed.textContent = fmtDuration(state.usage.totalSec);
  const statsToday = document.querySelector('#stats-today');
  if(statsToday) statsToday.textContent = fmtDuration(state.usage.byDay[todayKey()]||0);
  const timer = document.querySelector('#quiz-timer');
  if(timer && session) timer.textContent = fmtClock((Date.now()-session.start)/1000);
  const p = state.pomodoro || {};
  const focusTimer = document.querySelector('#focus-timer');
  if(focusTimer) focusTimer.textContent = fmtClock(pomoRemaining());
  const focusPhase = document.querySelector('#focus-phase');
  if(focusPhase) focusPhase.textContent = p.phase === 'break' ? '休息' : '专注';
  const focusSub = document.querySelector('#focus-sub');
  if(focusSub) focusSub.textContent = '专注 ' + (p.focusMin||25) + ' 分钟 · 休息 ' + (p.breakMin||5) + ' 分钟' + (p.completed ? ' · 已完成 ' + p.completed + ' 个番茄' : '');
  const pomoToggle = document.querySelector('#pomoToggle');
  if(pomoToggle) pomoToggle.textContent = p.running ? '暂停' : (p.phase === 'break' ? '开始休息' : '开始专注');
  const pomoQuick = document.querySelector('#pomoQuickSub');
  if(pomoQuick) pomoQuick.textContent = p.running ? ((p.phase==='break'?'休息中 ':'专注中 ') + fmtClock(pomoRemaining())) : ((p.focusMin||25) + ' 分钟专注 + ' + (p.breakMin||5) + ' 分钟休息');
}

function toast(msg){
  const el = $('#toast'); if(!el) return;
  el.textContent = msg; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(()=>el.classList.remove('show'), 1900);
}
function copyText(text){
  const done = ()=>toast('已复制');
  if(navigator.clipboard && window.isSecureContext){
    navigator.clipboard.writeText(text).then(done).catch(()=>fallbackCopy(text));
  } else fallbackCopy(text);
}
function shareSite(){
  const url = location.href;
  if(navigator.share){ navigator.share({title:'人体解剖学 · 稳过 40', text:'南华大学大一药学系人体解剖学复习工具', url:url}).catch(()=>{}); }
  else copyText(url);
}
function shareText(text, title){
  if(navigator.share){
    navigator.share({title:title||'人体解剖学复习总结', text:text}).catch(()=>{});
  } else copyText(text);
}
function fallbackCopy(text){
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
  document.body.appendChild(ta); ta.focus(); ta.select();
  try{ document.execCommand('copy'); toast('已复制'); }catch(e){ toast('复制失败，请长按文本手动复制'); }
  document.body.removeChild(ta);
}

// 三轮资料原题计划
function planActive(){ return !!(state.plan && !state.plan.done); }
function sourceOriginalCount(){ return ITEMS.filter(x=>x.origin==='资料原题').length; }
function planSeenCount(){ const p=state.plan&&state.plan.seen||{}; return ITEMS.filter(x=>x.origin==='资料原题' && p[x.id]).length; }
function pickBalanced(pool, limit){
  const byType={}; TYPE_LIST.forEach(t=>byType[t]=shuffle(pool.filter(x=>x.type===t)));
  const out=[]; let guard=0;
  while(out.length<limit && guard<200){
    let added=false;
    for(const t of TYPE_LIST){
      if(out.length>=limit) break;
      if(byType[t]&&byType[t].length){ out.push(byType[t].shift()); added=true; }
    }
    if(!added) break; guard++;
  }
  return out;
}
function markPlanSeen(item){
  const p=state.plan; if(!p || p.done || item.origin!=='资料原题') return;
  p.seen = p.seen || {};
  if(p.seen[item.id]) return;
  p.seen[item.id]=true;
  const total=sourceOriginalCount();
  const seen=planSeenCount();
  if(seen>=total){
    if(p.round>=3){
      p.round=3; p.done=true; p.seen={}; persist();
      toast('三轮资料原题已完成！现在可以做资料改写、人工拓展和自动拓展了');
    }else{
      const finished=p.round; p.round=finished+1; p.seen={}; persist();
      toast('第 '+finished+' 轮完成，进入第 '+p.round+' 轮（仍只做资料原题）');
    }
  }else persist();
}
function startPlanRound(){
  if(!planActive()){ toast('三轮计划已完成'); return; }
  if(session){
    if(session.plan){ view={name:'quiz'}; render(); return; }
    if(!confirm('还有未完成的练习，重新开始三轮计划会放弃它，确定继续吗？')) return;
  }
  const src=ITEMS.filter(x=>x.origin==='资料原题');
  const seen=state.plan.seen||{};
  const rem=src.filter(x=>!seen[x.id]);
  if(!rem.length){ toast('本轮已经全部复习完'); return; }
  const picked=pickBalanced(rem,20);
  startSession({type:'mix', chapter:'全部', ids:picked.map(x=>x.id), mode:'practice', origin:'资料原题', plan:true});
}

// 统计
function computeStats(){
  const attempts = state.attempts || [];
  const total = attempts.length;
  const correct = attempts.reduce((n,a)=>n + (a.c ? 1 : 0), 0);
  const accuracy = total ? correct/total : null;
  const error = total ? 1-accuracy : null;
  const byType = {}, byChapter = {}, byOrigin = {};
  attempts.forEach(a=>{
    const it = BY_ID.get(a.q);
    const og = (it && it.origin) || '资料原题';
    const ov = byOrigin[og] || (byOrigin[og]={n:0,c:0});
    ov.n++; if(a.c) ov.c++;
    const t = byType[a.ty] || (byType[a.ty]={n:0,c:0});
    t.n++; if(a.c) t.c++;
    const ch = byChapter[a.ch] || (byChapter[a.ch]={n:0,c:0});
    ch.n++; if(a.c) ch.c++;
  });
  const days = [];
  for(let i=6;i>=0;i--){ const d=new Date(); d.setDate(d.getDate()-i); const k=todayKey(d); days.push({k, sec:state.usage.byDay[k]||0, d}); }
  const today = todayKey();
  const todayAttempts = attempts.filter(a=>todayKey(new Date(a.t))===today).length;
  const unique = new Set(attempts.map(a=>a.q)).size;
  const wrongCount = Object.keys(state.wrong||{}).length;
  let streak = 0;
  const d0 = new Date();
  for(let i=0;i<400;i++){
    const d = new Date(d0); d.setDate(d0.getDate()-i);
    const k = todayKey(d);
    if((state.usage.byDay[k]||0) > 0 || attempts.some(a=>todayKey(new Date(a.t))===k)) streak++;
    else if(i===0) continue;
    else break;
  }
  const chapters = CHAPTERS.map(ch => {
    const v = byChapter[ch] || {n:0,c:0};
    return {ch, n:v.n, c:v.c, acc: v.n ? v.c/v.n : null};
  }).filter(x=>x.n>0).sort((a,b)=>(a.acc==null?9:a.acc)-(b.acc==null?9:b.acc));
  const types = TYPE_LIST.map(ty => {
    const v = byType[ty] || {n:0,c:0};
    return {ty, n:v.n, c:v.c, acc: v.n ? v.c/v.n : null};
  }).filter(x=>x.n>0).sort((a,b)=>(a.acc==null?9:a.acc)-(b.acc==null?9:b.acc));
  const lastMock = state.mockHistory && state.mockHistory.length ? state.mockHistory[state.mockHistory.length-1] : null;
  return { total, correct, accuracy, error, byType, byChapter, byOrigin, days, todayAttempts, unique, wrongCount, streak, chapters, types, lastMock,
    totalTime: state.usage.totalSec||0, todayTime: state.usage.byDay[today]||0 };
}
function buildSummary(){
  const s = computeStats();
  if(!s.total) return '还没有学习记录。先做一组单选或判断，系统会在这里自动总结你的正确率、薄弱章节和下一步建议。';
  const lines = [];
  lines.push('已刷 ' + s.total + ' 题，正确率 ' + pct(s.accuracy) + '，错误率 ' + pct(s.error) + '；累计学习 ' + fmtDuration(s.totalTime) + '。');
  if(s.chapters.length){
    const weak = s.chapters[0];
    lines.push('目前正确率最低的是【' + weak.ch + '】（' + pct(weak.acc) + '，' + weak.n + ' 题），建议优先补。');
    if(s.chapters.length>1){ const w2=s.chapters[1]; lines.push('其次可以看【' + w2.ch + '】（' + pct(w2.acc) + '）。'); }
  }
  if(s.wrongCount) lines.push('错题本还有 ' + s.wrongCount + ' 题，先重做错题；做对后会自动移出。');
  else lines.push('错题本目前是空的，保持住；下次可以试一套模拟考。');
  if(s.types.length){
    const weakT = s.types[0];
    if(weakT.acc !== null && weakT.acc < 0.7) lines.push('题型上【' + typeName(weakT.ty) + '】相对薄弱（' + pct(weakT.acc) + '），可以专项练 10 题。');
  }
  if(s.lastMock && s.lastMock.total != null) lines.push('最近一次模拟考：' + s.lastMock.total + '/100（目标 40）。');
  lines.push('建议路线：错题重练 10 题 → 混合 20 题 → 考前把名词解释和简答过一遍。');
  return lines.join('\n');
}

// 导航
function renderTabbar(active){
  const tabs = [
    ['home','🏠','首页'],['practice','✎','刷题'],['notes','▤','速记'],['stats','◔','统计'],['me','☰','我的']
  ];
  tabbar.innerHTML = tabs.map(([k,ic,label])=>'<button class="tab '+(active===k?'active':'')+'" data-tab="'+k+'"><span class="tab-ico">'+ic+'</span><span>'+label+'</span></button>').join('');
}
tabbar.addEventListener('click', (e)=>{
  const b = e.target.closest('button[data-tab]'); if(!b) return;
  view = {name:b.dataset.tab};
  render();
});

function render(){
  if(view.name === 'quiz'){
    document.body.classList.add('in-quiz');
    renderQuiz();
    return;
  }
  document.body.classList.remove('in-quiz');
  if(view.name === 'home'){ renderTabbar('home'); renderHome(); }
  else if(view.name === 'focus'){ renderTabbar(''); renderFocus(); }
  else if(view.name === 'practice'){ renderTabbar('practice'); renderPracticeMenu(); }
  else if(view.name === 'notes'){ renderTabbar('notes'); renderNotes(); }
  else if(view.name === 'textbook'){ renderTabbar('notes'); renderTextbook(); }
  else if(view.name === 'stats'){ renderTabbar('stats'); renderStats(); }
  else if(view.name === 'me'){ renderTabbar('me'); renderMe(); }
  else if(view.name === 'wrong'){ renderTabbar('home'); renderWrong(); }
  else if(view.name === 'result'){ renderTabbar('practice'); renderResult(); }
  else if(view.name === 'mock-result'){ renderTabbar(''); renderMockResult(); }
  else { view={name:'home'}; renderTabbar('home'); renderHome(); }
  window.scrollTo(0,0);
}

// 首页
function renderHome(){
  const s = computeStats();
  const exam = state.examDate ? daysToExam() : '';
  let curBtn = '开始刷题';
  if(session){
    curBtn = session.mode === 'mock' ? '继续模拟考' : '继续上次：' + typeName(session.type) + ' · 第 ' + (session.idx+1) + '/' + session.queue.length + ' 题';
  }
  const summary = buildSummary();
  const planOn = planActive();
  const planTotal = sourceOriginalCount(), planSeen = planSeenCount();
  const kc = knowledgeCounts(), tbDone = textbookComplete();
  const stepLine = '<div class="small muted" style="margin-top:8px">学习路径：三轮资料原题 → 教材基础过关 → 扩展题库 → 模拟考</div>';
  const planCard = planOn ? `<section class="card" style="border-color:var(--accent)">
    <div class="section-head"><h2>第 1 步：三轮资料原题</h2><span class="pill">第 ${state.plan.round}/3 轮</span></div>
    <p class="small muted" style="margin-top:8px">前三轮只复习资料原题，每轮 ${planTotal} 道；完成本轮后自动进入下一轮。</p>
    <div class="bar-row" style="margin-top:10px"><span class="name">本轮进度</span><div class="bar-track"><i style="width:${Math.min(100,planSeen/planTotal*100)}%"></i></div><span class="val">${planSeen}/${planTotal}</span></div>
    <div class="btn-row" style="margin-top:12px"><button class="btn primary" id="planStart">继续第 ${state.plan.round} 轮</button><button class="btn ghost small" id="planSkip">跳过计划</button></div>
    ${stepLine}
  </section>` : (!tbDone ? `<section class="card" style="border-color:var(--accent)">
    <div class="section-head"><h2>第 2 步：教材基础过关</h2><span class="pill">先选学过的</span></div>
    <p class="small muted" style="margin-top:8px">三轮资料原题已完成。教材是挑着上的：先勾选你学过/老师讲过的知识点，再一条一条过关。</p>
    <div class="bar-row" style="margin-top:10px"><span class="name">已掌握</span><div class="bar-track"><i style="width:${kc.selected?Math.min(100,kc.mastered/kc.selected*100):0}%"></i></div><span class="val">${kc.mastered}/${kc.selected}</span></div>
    <p class="small muted" style="margin-top:6px">共 ${BOOK_POINTS.length} 个教材知识点；已选 ${kc.selected} 个。没选的不会要求你过关。</p>
    <div class="btn-row" style="margin-top:12px"><button class="btn primary" id="textbookGo">进入教材过关</button><button class="btn ghost small" id="textbookSkip">跳过教材</button></div>
    ${stepLine}
  </section>` : `<section class="card" style="border-color:var(--good)">
    <div class="section-head"><h2>学习路径已完成 🎉</h2><span class="pill good">下一步：扩展题库 + 模拟考</span></div>
    <p class="small muted" style="margin-top:6px">三轮资料原题 ✓ → 教材基础过关 ✓ → 现在可以刷资料改写、人工拓展、自动拓展（资料/教材原文），再做模拟考。</p>
    <button class="btn primary block" id="planDoneGo" style="margin-top:10px">去刷题</button>
  </section>`);
  main.innerHTML = `
  <div class="page">
    <section class="hero">
      <div class="hero-top">
        <span class="pill">目标 40 / 100</span>
        <span class="pill soft">${exam ? esc(exam) : '设置考试日期'}</span>
      </div>
      <h1>人体解剖学<br><span>稳过 40</span></h1>
      <p class="hero-sub">南华大学 · 大一药学系 · 5 份资料为主，教材第 5 版为辅</p>
      <div class="hero-metrics">
        <div class="hero-metric"><b>${s.total}</b><span>已答题</span></div>
        <div class="hero-metric"><b>${pct(s.accuracy)}</b><span>正确率</span></div>
        <div class="hero-metric"><b id="home-used">${shortDuration(s.totalTime)}</b><span>学习时长</span></div>
        <div class="hero-metric"><b>${s.wrongCount}</b><span>错题本</span></div>
      </div>
      <button class="btn light block" id="heroAction">${esc(curBtn)}</button>
    </section>

    ${planCard}

    <section class="card flat">
      <div class="section-head"><h2>今天</h2><span class="link" id="goStats">看统计 →</span></div>
      <div class="today-row" style="margin-top:10px">
        <span class="pill soft">今日学习 <b id="home-today">${shortDuration(s.todayTime)}</b></span>
        <span class="pill soft">今日答题 ${s.todayAttempts} 题</span>
        <span class="pill soft">连续 ${s.streak} 天</span>
      </div>
    </section>

    <section class="card flat">
      <div class="section-head"><h2>今日目标</h2><span class="small muted">20 题 · 20 分钟</span></div>
      <div class="bar-row" style="margin-top:11px"><span class="name">题目 ${s.todayAttempts}/20</span><div class="bar-track"><i style="width:${Math.min(100,s.todayAttempts/20*100)}%"></i></div><span class="val">${s.todayAttempts>=20?'完成':'继续'}</span></div>
      <div class="bar-row"><span class="name">时长 ${shortDuration(s.todayTime)}/20分</span><div class="bar-track"><i style="width:${Math.min(100,(s.todayTime/60)/20*100)}%"></i></div><span class="val">${s.todayTime>=1200?'完成':'继续'}</span></div>
    </section>

    <div class="quick-grid">
      <button class="quick" id="qMix"><span class="q-ico">✦</span><span><b>${planOn ? '第 '+state.plan.round+' 轮资料原题' : '混合复习'}</b><small>${planOn ? '三轮计划：只做资料原题' : '6 种题型随机穿插'}</small></span></button>
      <button class="quick" id="qMock"><span class="q-ico">◎</span><span><b>模拟考 100 分</b><small>40 分及格，按真实卷面</small></span></button>
      <button class="quick" id="qWrong"><span class="q-ico">✕</span><span><b>错题重练</b><small>${s.wrongCount ? s.wrongCount + ' 题待订正' : '暂时没有错题'}</small></span></button>
      <button class="quick" id="qPomo"><span class="q-ico">◷</span><span><b>番茄钟</b><small id="pomoQuickSub">${(state.pomodoro&&state.pomodoro.focusMin)||25} 分钟专注 + ${(state.pomodoro&&state.pomodoro.breakMin)||5} 分钟休息</small></span></button>
      <button class="quick" id="qSmart"><span class="q-ico">◈</span><span><b>智能组卷</b><small>错题和薄弱章节优先</small></span></button>
      <button class="quick" id="qNotes"><span class="q-ico">▤</span><span><b>考前速记</b><small>教材要点 + 重点总结</small></span></button>
    </div>

    <section class="card">
      <div class="section-head"><h2>学情总结</h2><span class="link" id="goStats2">详细统计 →</span></div>
      <p style="margin-top:10px;white-space:pre-line;font-size:14px">${esc(summary)}</p>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:10px">
        <span class="small muted">已覆盖 ${s.unique} / ${ITEMS.length} 个考点</span>
        <button class="btn small ghost" id="copySummary">复制总结</button>
      </div>
    </section>

    <section class="card flat">
      <div class="section-head"><h2>按题型复习</h2><span class="link" id="goPractice">全部 →</span></div>
      <div class="type-grid" style="margin-top:10px">
        ${TYPE_LIST.map(t=>'<button class="type-card" data-home-type="'+t+'" style="min-height:66px"><span class="t-ico">'+TYPE_ICON[t]+'</span><b>'+TYPES[t]+'</b><small>'+ITEMS.filter(x=>x.type===t).length+' 题</small></button>').join('')}
      </div>
    </section>
    <div class="small muted" style="text-align:center;padding:0 10px 8px">数据只保存在这台设备的浏览器里；可在“我的”里备份和恢复。</div>
  </div>`;
  const heroAction = $('#heroAction');
  heroAction.addEventListener('click', ()=>{
    if(session){ view={name:'quiz'}; markInteraction(); render(); }
    else { view={name:'practice'}; render(); }
  });
  const examPill = $('.hero-top .pill.soft');
  if(examPill && !state.examDate) examPill.addEventListener('click', ()=>{ view={name:'me'}; render(); });
  $('#qMix').addEventListener('click', ()=>{ if(planActive()) startPlanRound(); else startRandom(20); });
  $('#qPomo').addEventListener('click', ()=>{ view={name:'focus'}; render(); });
  $('#qSmart').addEventListener('click', ()=>startSmart(20));
  $('#qMock').addEventListener('click', ()=>startMock());
  $('#qWrong').addEventListener('click', ()=>{ view={name:'wrong'}; render(); });
  const ps=$('#planStart'); if(ps) ps.addEventListener('click', ()=>startPlanRound());
  const pk=$('#planSkip'); if(pk) pk.addEventListener('click', ()=>{ if(confirm('跳过三轮计划会解锁全部题库，确定吗？')){ state.plan.done=true; state.plan.seen={}; persist(); render(); toast('已跳过三轮计划'); } });
  const pg=$('#planDoneGo'); if(pg) pg.addEventListener('click', ()=>{ view={name:'practice'}; render(); });
  const tg=$('#textbookGo'); if(tg) tg.addEventListener('click', ()=>{ view={name:'textbook'}; render(); });
  const ts=$('#textbookSkip'); if(ts) ts.addEventListener('click', ()=>{ if(confirm('跳过教材基础过关后，直接去刷扩展题，确定吗？')){ state.knowledge.skipped=true; persist(); render(); toast('已跳过教材阶段'); } });
  $('#qNotes').addEventListener('click', ()=>{ view={name:'notes'}; render(); });
  $('#goStats').addEventListener('click', ()=>{ view={name:'stats'}; render(); });
  $('#goStats2').addEventListener('click', ()=>{ view={name:'stats'}; render(); });
  $('#goPractice').addEventListener('click', ()=>{ view={name:'practice'}; render(); });
  $('#copySummary').addEventListener('click', ()=>copyText(summary));
  $$('[data-home-type]').forEach(b=>b.addEventListener('click', ()=>{ menuSel={type:b.dataset.homeType, chapter:'全部', count:20}; view={name:'practice'}; render(); }));
}
function daysToExam(){
  const target = new Date(state.examDate + 'T00:00:00');
  const now = new Date(); now.setHours(0,0,0,0);
  const diff = Math.round((target - now) / 86400000);
  if(diff > 1) return '距考试 ' + diff + ' 天';
  if(diff === 1) return '明天考试';
  if(diff === 0) return '今天考试';
  return '考试日期已过';
}

// 番茄钟页面
function renderFocus(){
  const p = state.pomodoro;
  main.innerHTML = `
  <div class="page">
    <div class="quiz-top"><button class="back" id="focusBack">‹</button><div class="meta"><b>番茄钟</b><span>专注与休息交替，别硬撑</span></div><span class="pill">${p.completed||0} 个完成</span></div>
    <div class="focus-card">
      <div class="focus-kicker">FOCUS</div>
      <div class="focus-phase" id="focus-phase">${p.phase==='break'?'休息':'专注'}</div>
      <div class="focus-time" id="focus-timer">${fmtClock(pomoRemaining())}</div>
      <div class="focus-sub" id="focus-sub">专注 ${p.focusMin||25} 分钟 · 休息 ${p.breakMin||5} 分钟${p.completed?' · 已完成 '+p.completed+' 个番茄':''}</div>
      <div class="focus-presets">
        ${[15,25,45].map(m=>`<button class="chip ${p.focusMin===m?'active':''}" data-focus-min="${m}">${m} 分钟</button>`).join('')}
      </div>
      <div class="btn-row" style="margin-top:16px">
        <button class="btn primary" id="pomoToggle">${p.running?'暂停':(p.phase==='break'?'开始休息':'开始专注')}</button>
        <button class="btn" id="pomoReset">重置</button>
      </div>
    </div>
    <section class="card">
      <b>怎么用</b>
      <p class="small muted" style="margin-top:6px;line-height:1.7">• 点“开始专注”，计时会在后台继续；到点提醒休息。<br>• 专注结束后自动进入 5 分钟休息；休息结束后回到专注状态。<br>• 做错的题、薄弱章节交给“智能组卷”，比盲目刷更省时间。<br>• 建议：1 个番茄做 1 组混合 20 题，然后休息 5 分钟。</p>
    </section>
    <div class="btn-row"><button class="btn" id="focusGoPractice">去刷题</button><button class="btn teal" id="focusMix">开始混合 20 题</button></div>
    <button class="btn ghost block" id="focusHome">回首页</button>
  </div>`;
  $('#focusBack').addEventListener('click', ()=>{ view={name:'home'}; render(); });
  $('#focusHome').addEventListener('click', ()=>{ view={name:'home'}; render(); });
  $('#focusGoPractice').addEventListener('click', ()=>{ view={name:'practice'}; render(); });
  $('#focusMix').addEventListener('click', ()=>{ if(planActive()) startPlanRound(); else startRandom(20); });
  $('#pomoToggle').addEventListener('click', ()=>{ const q=state.pomodoro; if(q.running) pausePomo(); else startPomo(); });
  $('#pomoReset').addEventListener('click', ()=>{ if(confirm('重置本轮番茄钟？已完成次数会保留。')) resetPomo(); });
  $$('[data-focus-min]').forEach(b=>b.addEventListener('click', ()=>{
    const q=state.pomodoro;
    if(q.running){ toast('先暂停再改时长'); return; }
    q.focusMin = Number(b.dataset.focusMin);
    q.phase = 'focus'; q.remaining = q.focusMin*60; q.running = false; q.endsAt = 0;
    persist(); renderFocus();
  }));
}

// 刷题菜单
function renderPracticeMenu(){
  const planOn = planActive();
  const of = x => planOn ? x.origin==='资料原题' : (menuSel.origin==='全部' || x.origin===menuSel.origin);
  const inChapter = ITEMS.filter(x=>(menuSel.chapter==='全部'||x.chapter===menuSel.chapter) && of(x));
  const types = TYPE_LIST.map(t=>{
    const count = inChapter.filter(x=>x.type===t).length;
    return `<button class="type-card ${menuSel.type===t?'active':''}" data-type="${t}"><span class="t-count">${count} 题</span><span class="t-ico">${TYPE_ICON[t]}</span><b>${TYPES[t]}</b><small>${TYPE_DESC[t]}</small></button>`;
  }).join('');
  const mixCount = inChapter.length;
  const mixCard = `<button class="type-card wide ${menuSel.type==='mix'?'active':''}" data-type="mix"><span class="t-count">${mixCount} 题</span><span class="t-ico">${TYPE_ICON.mix}</span><b>混合复习</b><small>${TYPE_DESC.mix}</small></button>`;
  const chapterCount = menuSel.type==='mix' ? inChapter.length : inChapter.filter(x=>x.type===menuSel.type).length;
  const limitLabel = menuSel.count==='all' ? '全部' : menuSel.count;
  const avail = Math.min(chapterCount, menuSel.count==='all' ? chapterCount : menuSel.count);
  main.innerHTML = `
  <div class="page">
    <h2 style="font-size:24px;letter-spacing:-.3px">刷题</h2>
    <p class="muted small">先选题型，再选章节。做错的题会自动进错题本，做对后自动移出。</p>
    ${legendHtml()}
    <div class="type-grid">${mixCard}${types}</div>
    ${planOn?'<div class="card flat small" style="border-color:var(--accent)">三轮计划进行中：当前只显示资料原题；完成三轮后解锁其他来源。<button class="btn small ghost" id="planSkip2" style="margin-left:6px">跳过计划</button></div>':''}
    <div>
      <div class="section-head"><h2>章节</h2><span class="small muted">${chapterCount} 题可选</span></div>
      <div class="chips" style="margin-top:9px">
        ${['全部',...CHAPTERS].map(c=>`<button class="chip ${menuSel.chapter===c?'active':''}" data-chapter="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>
    </div>
    <div>
      <div class="section-head"><h2>来源</h2><span class="small muted">资料题 / 改写 / 拓展</span></div>
      <div class="chips" style="margin-top:9px">
        ${(planOn?['资料原题']:['全部',...ORIGINS]).map(o=>`<button class="chip ${(planOn?o==='资料原题':menuSel.origin===o)?'active':''}" data-origin="${esc(o)}">${esc(originLabel(o))}</button>`).join('')}
      </div>
    </div>
    <div class="card start-card">
      <div class="start-line"><span>本轮题数</span><div class="seg" style="width:170px">
        ${[10,20,'all'].map(n=>`<button class="${menuSel.count===n?'active':''}" data-count="${n}">${n==='all'?'全部':n}</button>`).join('')}
      </div></div>
      <div class="start-line"><span>出题顺序</span><label style="display:flex;align-items:center;gap:8px;color:var(--text)"><input type="checkbox" id="shuffleToggle" class="switch" ${state.shuffle?'checked':''}><span class="small muted">随机</span></label></div>
      <div class="start-line"><span>当前选择</span><b>${typeName(menuSel.type)} · ${esc(menuSel.chapter)} · ${esc(planOn?'资料原题':originLabel(menuSel.origin))} · ${avail} 题</b></div>
      <button class="btn primary block" id="startPractice">开始练习</button>
      <button class="btn block" id="mixedStart">混合 20 题（选择/判断/填空等）</button>
      <button class="btn block" id="smartStart">智能组卷 20 题（错题和薄弱点优先）</button>
      <div class="small muted">判断/填空/名解/简答会以“自测卡”出现，点击后显示参考答案，由你自评对错。</div>
      <div class="small muted">自动拓展题由程序从资料原文挖空/判断生成，适合加量巩固；考前建议先刷“资料原题、资料改写、人工拓展”。</div>
    </div>
  </div>`;
  $$('[data-type]').forEach(b=>b.addEventListener('click', ()=>{ menuSel.type=b.dataset.type; renderPracticeMenu(); }));
  $$('[data-chapter]').forEach(b=>b.addEventListener('click', ()=>{ menuSel.chapter=b.dataset.chapter; renderPracticeMenu(); }));
  $$('[data-origin]').forEach(b=>b.addEventListener('click', ()=>{ menuSel.origin=b.dataset.origin; renderPracticeMenu(); }));
  const ps2=$('#planSkip2'); if(ps2) ps2.addEventListener('click', ()=>{ if(confirm('跳过三轮计划会解锁全部题库，确定吗？')){ state.plan.done=true; state.plan.seen={}; persist(); renderPracticeMenu(); toast('已跳过三轮计划'); } });
  $$('[data-count]').forEach(b=>b.addEventListener('click', ()=>{ menuSel.count = b.dataset.count==='all' ? 'all' : Number(b.dataset.count); renderPracticeMenu(); }));
  const st=$('#shuffleToggle'); if(st) st.addEventListener('change', ()=>{ state.shuffle=st.checked; persist(); });
  $('#startPractice').addEventListener('click', ()=>startPractice());
  $('#mixedStart').addEventListener('click', ()=>startRandom(20, menuSel.origin));
  $('#smartStart').addEventListener('click', ()=>startSmart(20));
}
function startPractice(){
  const type = menuSel.type;
  const chapter = menuSel.chapter;
  const limit = menuSel.count;
  if(session && !confirm('还有未完成的练习，重新开始会放弃它，确定继续吗？')) return;
  startSession({type, chapter, limit, mode:'practice', origin:menuSel.origin});
}
function startRandom(n=20, origin='全部'){
  if(planActive()) origin='资料原题';
  if(session && !confirm('还有未完成的练习，重新开始会放弃它，确定继续吗？')) return;
  const pool = ITEMS.filter(x=>origin==='全部'||x.origin===origin);
  const byType = {};
  TYPE_LIST.forEach(t=>{ byType[t] = state.shuffle ? shuffle(pool.filter(x=>x.type===t)) : pool.filter(x=>x.type===t).sort((a,b)=>a.order-b.order); });
  const ids=[]; let guard=0;
  while(ids.length<n && guard<200){
    let added=false;
    for(const t of TYPE_LIST){
      if(ids.length>=n) break;
      if(byType[t] && byType[t].length){ ids.push(byType[t].shift().id); added=true; }
    }
    if(!added) break;
    guard++;
  }
  startSession({type:'mix', chapter:'全部', ids, mode:'practice', origin});
}
function startSmart(n=20){
  if(session && !confirm('还有未完成的练习，重新开始会放弃它，确定继续吗？')) return;
  const s = computeStats();
  const attempted = new Set((state.attempts||[]).map(a=>a.q));
  const wrongSet = new Set(Object.keys(state.wrong||{}));
  const weak = new Set(s.chapters.filter(x=>x.acc!==null && x.n>=2 && x.acc<0.75).map(x=>x.ch));
  const flow = planActive() ? ITEMS.filter(x=>x.origin==='资料原题') : ITEMS.filter(x=>!String(x.origin||'').startsWith('自动拓展'));
  const pool = (flow.length ? flow : ITEMS).slice(); const picked=[];
  while(picked.length<n && pool.length){
    let total=0; const weights = pool.map(x=>{
      let w=1;
      if(wrongSet.has(x.id)) w+=6;
      if(weak.has(x.chapter)) w+=3;
      if(!attempted.has(x.id)) w+=2;
      total+=w; return w;
    });
    let r=Math.random()*total, idx=0;
    for(; idx<pool.length; idx++){ r-=weights[idx]; if(r<=0) break; }
    if(idx>=pool.length) idx=pool.length-1;
    picked.push(pool[idx]); pool.splice(idx,1);
  }
  startSession({type:'mix', chapter:'全部', ids:picked.map(x=>x.id), mode:'practice'});
}
function startWrong(){
  const ids = Object.keys(state.wrong||{}).filter(id=>BY_ID.has(id) && (!planActive() || (BY_ID.get(id)||{}).origin==='资料原题'));
  if(!ids.length){ toast('错题本是空的'); return; }
  if(session && !confirm('还有未完成的练习，重新开始会放弃它，确定继续吗？')) return;
  startSession({type:'mix', chapter:'全部', ids: ids.slice(0,50), mode:'practice'});
}
function startSession(opts){
  let {type='single', chapter='全部', limit=20, ids=null, mode='practice', origin='全部', plan=false} = opts;
  let list;
  if(planActive()){
    origin='资料原题';
    if(ids) ids=ids.filter(id=>{ const it=BY_ID.get(id); return it && it.origin==='资料原题'; });
  }
  if(ids){ list = ids.map(id=>BY_ID.get(id)).filter(Boolean); }
  else {
    list = ITEMS.filter(x => (type==='mix' || x.type===type) && (chapter==='全部' || x.chapter===chapter) && (origin==='全部' || x.origin===origin));
  }
  if(!list.length){ toast('没有符合条件的题目'); return; }
  list = list.slice().sort((a,b)=>a.order-b.order);
  if(mode !== 'mock' && state.shuffle && type !== 'mock') list = shuffle(list);
  if(mode !== 'mock' && limit && limit !== 'all' && list.length > limit) list = list.slice(0, limit);
  const q = list.map(x=>x.id);
  session = { mode, type, chapter, origin, plan:!!plan, queue:q, idx:0, answers:{}, multiSel:[], reveal:{}, fillDraft:{}, start:Date.now(), qStart:Date.now(), mock: mode==='mock' };
  state.current = session; persist();
  view = {name:'quiz'};
  markInteraction();
  render();
}
function startMock(){
  if(session && !confirm('还有未完成的练习，开始模拟考会放弃它，确定继续吗？')) return;
  const ids = [];
  MOCK.sections.forEach(sec=>sec.items.forEach(id=>ids.push(id)));
  session = { mode:'mock', type:'mock', chapter:'全部', queue:ids, idx:0, answers:{}, multiSel:[], reveal:{}, fillDraft:{}, start:Date.now(), qStart:Date.now(), mock:true };
  state.current = session; persist();
  view = {name:'quiz'}; render();
}

// 答题
function currentItem(){ return session ? BY_ID.get(session.queue[session.idx]) : null; }
function optionText(item, key){
  if(item.type==='judge') return key;
  if(item.type==='multi' || item.type==='single'){
    const i = key.charCodeAt(0) - 65;
    return key + '. ' + (item.options[i] || '');
  }
  return key;
}
function correctText(item){
  if(item.type==='multi') return String(item.ans).split('').map(k=>optionText(item,k)).join('；');
  if(item.type==='judge') return item.ans;
  if(item.type==='single') return optionText(item, item.ans);
  return item.ans;
}
function userText(item, value){
  if(item.type==='multi') return (value||[]).map(k=>optionText(item,k)).join('；');
  if(item.type==='judge') return value || '未作答';
  if(item.type==='single') return value ? optionText(item,value) : '未作答';
  return value || '';
}
function recordAttempt(item, correct, ms, extra){
  const a = state.attempts || (state.attempts=[]);
  a.push({ q:item.id, c:correct?1:0, t:Date.now(), ms:Math.max(0,Math.round(ms||0)), ty:item.type, ch:item.chapter, m: extra && extra.mock ? 1 : 0 });
  if(a.length > 6000) state.attempts = a.slice(-6000);
  if(!correct){
    const w = state.wrong[item.id] || {n:0,t:0};
    w.n++; w.t = Date.now(); state.wrong[item.id] = w;
  } else if(state.wrong[item.id]){
    delete state.wrong[item.id]; state.mastered = (state.mastered||0)+1;
  }
  if(planActive()) markPlanSeen(item);
  persist();
}
function mockSectionOf(id){
  for(const sec of MOCK.sections) if(sec.items.includes(id)) return sec;
  return null;
}
function bookExtendHtml(item){
  const books = NOTES.filter(n=>String(n.source).includes('教材补充'));
  if(!books.length) return '';
  const clean = s => String(s||'').replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g,'');
  const q = clean((item.stem||'') + ' ' + ((item.options||[]).join(' ')) + ' ' + (item.ans||''));
  let best=null, bestScore=-1;
  for(const n of books){
    let sc = 0;
    if(n.chapter===item.chapter) sc += 10;
    const t = clean((n.title||'') + (n.body||''));
    for(let i=0;i<q.length-1;i++){ if(t.includes(q.slice(i,i+2))) sc++; }
    if(sc>bestScore){ bestScore=sc; best=n; }
  }
  if(!best) return '';
  return '<details class="fold" style="margin-top:10px"><summary>📘 教材拓展（第5版）</summary><div class="fold-body"><b>'+esc(best.title)+'</b><br>'+annotate(best.body)+'</div></details>';
}

function renderQuiz(){
  if(!session){ view={name:'home'}; render(); return; }
  if(session.idx >= session.queue.length){ if(session.mode==='mock') submitMock(); else finishSession(); return; }
  const item = currentItem();
  if(!item){ session=null; state.current=null; view={name:'home'}; render(); return; }
  const isMock = session.mode==='mock';
  const ans = session.answers[item.id];
  const done = !!(ans && ans.done);
  const revealed = !!session.reveal[item.id];
  const sec = isMock ? mockSectionOf(item.id) : null;
  const multiSel = session.multiSel || [];
  let body = '';
  if(item.type==='single' || item.type==='judge'){
    let selected = ans && ans.value ? ans.value : null;
    body += '<div class="options">';
    item.options.forEach((opt, idx)=>{
      const key = item.type==='judge' ? (idx===0?'对':'错') : 'ABCDE'[idx];
      let cls = 'option';
      if(isMock){ if(selected===key) cls += ' selected'; }
      else if(done){ if(key===item.ans) cls += ' correct'; else if(key===selected) cls += ' wrong'; }
      body += '<button class="'+cls+(done&&!isMock?' locked':'')+'" data-key="'+esc(key)+'"><span class="k">'+(item.type==='judge'?esc(key):esc(key))+'</span><span class="txt">'+annotate(opt)+'</span></button>';
    });
    body += '</div>';
  } else if(item.type==='multi'){
    let selected = isMock ? multiSel : (done ? (ans.value||[]) : multiSel);
    body += '<div class="options">';
    item.options.forEach((opt, idx)=>{
      const key = 'ABCDE'[idx];
      let cls = 'option';
      if(selected.includes(key)) cls += ' selected';
      if(!isMock && done){ if(String(item.ans).includes(key)) cls += ' correct'; else if(selected.includes(key)) cls += ' wrong'; }
      body += '<button class="'+cls+(done&&!isMock?' locked':'')+'" data-key="'+key+'"><span class="k">'+key+'</span><span class="txt">'+annotate(opt)+'</span></button>';
    });
    body += '</div>';
    if(!isMock && !done) body += '<div class="quiz-actions"><button class="btn primary" id="submitMulti">确认答案</button></div>';
  } else {
    // flashcard
    body += '<div class="flash-area">';
    if(isMock){
      body += '<div class="q-hint">主观题：请在纸上作答（或口头回答），交卷后对照参考答案自评。</div>';
    } else if(!revealed){
      if(item.type==='fill') body += '<input class="flash-input" id="flash-input" placeholder="输入你的答案（可选）" autocomplete="off">';
      else body += '<div class="q-hint">先在心里回忆，再点“显示参考答案”。</div>';
      body += '<div class="quiz-actions"><button class="btn primary" id="revealFlash">显示参考答案</button></div>';
    } else if(!done){
      body += '<div class="answer-box"><div class="ab-label">参考答案</div>'+annotate(item.ans)+'</div>';
      if(item.explain) body += '<div class="fb-explain"><b>解析</b><br>'+annotate(item.explain)+'</div>';
      if(item.type==='fill' && session.fillDraft[item.id]) body += '<div class="q-hint">你写的是：'+esc(session.fillDraft[item.id])+'</div>';
      body += '<div class="self-row"><button class="btn" id="selfBad">没记住</button><button class="btn teal" id="selfGood">记住了</button></div>';
    } else {
      body += '<div class="answer-box"><div class="ab-label">参考答案</div>'+annotate(item.ans)+'</div>';
      if(item.explain) body += '<div class="fb-explain"><b>解析</b><br>'+annotate(item.explain)+'</div>';
      body += '<div class="feedback '+(ans.correct?'good':'bad')+'"><div class="fb-title">'+(ans.correct?'记住了':'再看看')+'</div><div class="fb-line">已记入学习统计。</div></div>';
    }
    body += '</div>';
  }
  let feedback = '';
  if(!isMock && done && (item.type==='single'||item.type==='judge'||item.type==='multi')){
    feedback = '<div class="feedback '+(ans.correct?'good':'bad')+'"><div class="fb-title">'+(ans.correct?'答对了':'答错了')+'</div>'+
      '<div class="fb-line">正确答案：'+annotate(correctText(item))+'</div>'+
      '<div class="fb-line">你的答案：'+annotate(userText(item, ans.value))+'</div>'+
      (item.explain ? '<div class="fb-explain"><b>解析</b><br>'+annotate(item.explain)+'</div>' : '')+
      '</div>';
  }
  const ext = (!isMock && (done || revealed)) ? bookExtendHtml(item) : '';
  const canNext = isMock ? true : done;
  const nextLabel = session.idx + 1 >= session.queue.length ? (isMock ? '交卷' : '查看结果') : '下一题';
  const progress = Math.round((session.idx) / session.queue.length * 100);
  const title = isMock ? '人体解剖学期末模拟题第一套' : (typeName(session.type) + (session.chapter!=='全部' ? ' · ' + session.chapter : ''));
  const meta = isMock ? ('第 ' + (session.idx+1) + '/' + session.queue.length + ' 题 · ' + (sec ? sec.name : '')) : ('第 ' + (session.idx+1) + '/' + session.queue.length + ' 题');
  main.innerHTML = `
  <div class="quiz-wrap">
    <div class="quiz-top">
      <button class="back" id="quizBack" aria-label="返回">‹</button>
      <div class="meta"><b>${esc(title)}</b><span>${esc(meta)}</span></div>
      <span class="timer" id="quiz-timer">00:00</span>
    </div>
    <div class="quiz-progress"><i style="width:${progress}%"></i></div>
    <div class="q-card">
      <div class="q-meta">
        <span class="pill soft">${TYPE_ICON[item.type]||''} ${TYPES[item.type]||'题目'}</span>
        <span class="pill soft">${esc(item.chapter)}</span>
        <span class="pill ${originClass(item.origin)}">${esc(originLabel(item.origin))}</span>
        ${item.mock && !isMock ? '<span class="pill warn">模拟题</span>' : ''}
        <span class="qm">${isMock ? '' : esc(item.source)}</span>
      </div>
      <div class="q-stem ${item.type==='term'||item.type==='short'?'flash':''}">${annotate(item.stem)}</div>
      <div class="q-key">本题关键词：<span class="term-link" data-term="${esc(keyTermOf(item))}" role="button" tabindex="0">${esc(keyTermOf(item))}</span></div>
      ${body}
      ${feedback}
      ${ext}
    </div>
    <div class="quiz-actions">
      ${canNext ? '<button class="btn primary" id="nextQ">'+nextLabel+'</button>' : '<button class="btn primary" id="nextQ" disabled>作答后继续</button>'}
    </div>
    ${isMock ? '<div class="quiz-actions"><button class="btn ghost small" id="mockSubmit">提前交卷</button></div>' : ''}
    <div class="quiz-foot"><span>来源：${esc(item.source)}</span><span>${isMock ? '未交卷前不显示答案' : '答错自动进错题本'}</span></div>
  </div>`;
  // bind
  $('#quizBack').addEventListener('click', ()=>{ persist(); view={name:'home'}; render(); });
  $$('.option').forEach(b=>b.addEventListener('click', ()=>onOption(item, b.dataset.key, isMock, done)));
  const sub = $('#submitMulti'); if(sub) sub.addEventListener('click', ()=>onSubmitMulti(item));
  const rev = $('#revealFlash'); if(rev) rev.addEventListener('click', ()=>{
    const inp = $('#flash-input'); if(inp) session.fillDraft[item.id] = inp.value.trim();
    session.reveal[item.id] = true; persist(); rerenderQuizKeepScroll();
  });
  const good = $('#selfGood'), bad = $('#selfBad');
  if(good) good.addEventListener('click', ()=>{ answerFlash(item, true); });
  if(bad) bad.addEventListener('click', ()=>{ answerFlash(item, false); });
  const nxt = $('#nextQ'); if(nxt) nxt.addEventListener('click', ()=>{ if(nxt.disabled) return; nextQuestion(); });
  const subMock = $('#mockSubmit'); if(subMock) subMock.addEventListener('click', ()=>{ if(confirm('确定提前交卷吗？未作答的客观题按错题计。')) submitMock(); });
}
function rerenderQuizKeepScroll(){
  const y = window.scrollY;
  renderQuiz();
  window.scrollTo(0, y);
}
function onOption(item, key, isMock, done){
  if(item.type==='multi'){
    if(!isMock && done) return;
    const arr = session.multiSel || (session.multiSel=[]);
    const i = arr.indexOf(key);
    if(i>=0) arr.splice(i,1); else arr.push(key);
    persist();
    // update classes without rerender
    $$('.option').forEach(b=>{ if(b.dataset.key===key) b.classList.toggle('selected'); });
    return;
  }
  if(!isMock && done) return;
  if(isMock){
    session.answers[item.id] = {value:key, done:true};
    persist();
    $$('.option').forEach(b=>b.classList.toggle('selected', b.dataset.key===key));
    return;
  }
  const thisItem = BY_ID.get(item.id);
  const correct = key === thisItem.ans;
  session.answers[item.id] = {value:key, done:true, correct};
  recordAttempt(thisItem, correct, Date.now()-session.qStart);
  rerenderQuizKeepScroll();
}
function onSubmitMulti(item){
  const value = (session.multiSel||[]).slice().sort();
  if(!value.length){ toast('至少选一个选项'); return; }
  const correct = value.join('') === item.ans;
  session.answers[item.id] = {value, done:true, correct};
  recordAttempt(item, correct, Date.now()-session.qStart);
  rerenderQuizKeepScroll();
}
function answerFlash(item, correct){
  if(session.answers[item.id] && session.answers[item.id].done) return;
  session.answers[item.id] = {done:true, correct};
  recordAttempt(item, correct, Date.now()-session.qStart);
  rerenderQuizKeepScroll();
}
function nextQuestion(){
  if(!session) return;
  const item = currentItem(); if(!item) return;
  if(session.mode==='practice'){
    const a = session.answers[item.id];
    if(!a || !a.done) return;
  } else {
    if(item.type==='multi') session.answers[item.id] = {value:(session.multiSel||[]).slice().sort(), done:true};
    else if(item.type==='single' || item.type==='judge'){ if(!session.answers[item.id]) session.answers[item.id] = {value:null, done:true}; }
    else session.answers[item.id] = {value:null, done:true, subjective:true};
  }
  session.idx++;
  session.multiSel = [];
  session.qStart = Date.now();
  persist();
  if(session.idx >= session.queue.length){
    if(session.mode === 'mock') submitMock();
    else finishSession();
  } else {
    markInteraction();
    window.scrollTo(0,0);
    renderQuiz();
  }
}
function finishSession(){
  if(!session) return;
  const queue = session.queue, answers = session.answers;
  let total=0, correct=0; const wrongIds=[];
  queue.forEach(id=>{
    const a = answers[id];
    if(a && a.done){
      total++;
      if(a.correct) correct++;
      else wrongIds.push(id);
    }
  });
  state.lastResult = {
    type: session.type, chapter: session.chapter, origin: session.origin, queue, answers, correct, total, wrongIds,
    duration: (Date.now()-session.start)/1000, date: Date.now(), mode: session.mode
  };
  session = null; state.current = null;
  persist(); view={name:'result'}; render();
}

// 结果页
function renderResult(){
  const res = state.lastResult;
  if(!res){ view={name:'home'}; render(); return; }
  const acc = res.total ? res.correct/res.total : null;
  const wrongItems = res.wrongIds.map(id=>BY_ID.get(id)).filter(Boolean);
  main.innerHTML = `
  <div class="page">
    <div class="result-hero">
      <div class="big">${pct(acc)}</div>
      <p>本轮正确率 · ${res.total} 题</p>
      <div class="result-grid">
        <div class="result-cell"><b>${res.correct}</b><span>答对</span></div>
        <div class="result-cell"><b>${res.total-res.correct}</b><span>答错</span></div>
        <div class="result-cell"><b>${Math.floor(res.duration/60)}′${Math.floor(res.duration%60)}″</b><span>用时</span></div>
      </div>
    </div>
    ${wrongItems.length ? `<section class="card"><h3 style="font-size:16px">本轮错题 · ${wrongItems.length}</h3><div class="wrong-list" style="margin-top:10px">${wrongItems.map(item=>`<div class="wrong-item"><div class="wi-stem">${annotate(item.stem)}</div><div class="wi-ans">正确答案：${annotate(correctText(item))}</div>${item.explain?`<div class="wi-why">${annotate(item.explain)}</div>`:''}</div>`).join('')}</div></section>` : '<section class="card" style="text-align:center"><h3 style="font-size:16px">这组全对 🎉</h3><p class="small muted" style="margin-top:4px">换个题型或章节继续巩固。</p></section>'}
    <div class="btn-row">
      ${wrongItems.length ? '<button class="btn primary" id="retryWrong">重练错题</button>' : ''}
      <button class="btn" id="again">再来一组</button>
    </div>
    <button class="btn ghost block" id="toHome">回首页</button>
  </div>`;
  if($('#retryWrong')) $('#retryWrong').addEventListener('click', ()=>{
    startSession({type:'mix', chapter:'全部', ids: wrongItems.map(x=>x.id), mode:'practice'});
  });
  $('#again').addEventListener('click', ()=>{
    if(res.type==='mix') startRandom(20, res.origin||'全部');
    else startSession({type:res.type, chapter:res.chapter, limit:menuSel.count, mode:'practice', origin:res.origin||'全部'});
  });
  $('#toHome').addEventListener('click', ()=>{ view={name:'home'}; render(); });
}

// 模拟考提交与自评
function submitMock(){
  if(!session || session.mode!=='mock') return;
  const answers = session.answers || {};
  let objective = 0, maxObjective = 0, objectiveTotal = 0, objectiveCorrect = 0;
  const wrongObjective = [];
  MOCK.sections.forEach(sec=>{
    if(sec.type==='fill' || sec.type==='term' || sec.type==='short') return;
    sec.items.forEach(id=>{
      const item = BY_ID.get(id); if(!item) return;
      maxObjective += sec.scoreEach || 0; objectiveTotal++;
      const a = answers[id] || {};
      let correct = false;
      if(item.type==='multi'){
        const v = (a.value||[]).slice().sort().join('');
        correct = v === item.ans;
      } else {
        correct = a.value === item.ans;
      }
      if(correct){ objective += sec.scoreEach || 0; objectiveCorrect++; }
      else wrongObjective.push(id);
      recordAttempt(item, correct, 0, {mock:true});
    });
  });
  state.lastMock = {
    ts: Date.now(), queue: session.queue.slice(), answers: JSON.parse(JSON.stringify(answers)),
    objective, maxObjective, objectiveTotal, objectiveCorrect, wrongObjective,
    duration: (Date.now()-session.start)/1000,
    self: { fill:0, terms:0, shorts:0 }, total:null, pass:null, historyId:null
  };
  session = null; state.current = null;
  persist(); view={name:'mock-result'}; render();
}
function renderMockResult(){
  const lm = state.lastMock;
  if(!lm){ view={name:'home'}; render(); return; }
  const total = lm.total;
  const pass = lm.pass;
  const objPass = lm.objective >= 40;
  const need = Math.max(0, 40 - lm.objective);
  const wrongItems = (lm.wrongObjective||[]).map(id=>BY_ID.get(id)).filter(Boolean);
  const subj = MOCK.sections.filter(s=>['fill','term','short'].includes(s.type));
  const refs = subj.map(sec=>{
    const rows = sec.items.map(id=>{
      const it = BY_ID.get(id);
      if(!it) return '';
      return '<div class="wrong-item"><div class="wi-stem">'+annotate(it.stem)+'</div><div class="wi-ans">'+annotate(it.ans)+'</div></div>';
    }).join('');
    return '<details class="fold" style="margin-top:9px"><summary>'+esc(sec.name)+' 参考答案（'+esc(sec.scoreMax+' 分')+'）</summary><div class="fold-body">'+rows+'</div></details>';
  }).join('');
  main.innerHTML = `
  <div class="page">
    <div class="result-hero">
      <div class="big">${total==null ? lm.objective+'<small>/'+lm.maxObjective+'</small>' : total+'<small>/100</small>'}</div>
      <p>${total==null ? '客观题得分，主观题自评后看总分' : (pass ? '已达到 40 分目标' : '还差 '+(40-total)+' 分达到目标')}</p>
      <div class="result-grid">
        <div class="result-cell"><b>${lm.objective}</b><span>客观题</span></div>
        <div class="result-cell"><b>${lm.objectiveTotal-lm.objectiveCorrect}</b><span>客观错题</span></div>
        <div class="result-cell"><b>${Math.floor(lm.duration/60)}′${Math.floor(lm.duration%60)}″</b><span>用时</span></div>
      </div>
    </div>
    ${need>0 && total==null ? `<div class="card" style="border-color:var(--warn);background:var(--warn-soft)"><b style="color:var(--warn)">客观题还差 ${need} 分到 40 分</b><p class="small" style="margin-top:4px">把下面的主观题参考答案对照着自评，看看能补多少分。</p></div>` : (objPass && total==null ? `<div class="card" style="border-color:var(--good);background:var(--good-soft)"><b style="color:var(--good)">就算主观题 0 分，也已经到 40 分了 🎉</b><p class="small" style="margin-top:4px">模拟题只用于练习，真实考试别轻敌；继续巩固错题。</p></div>` : '')}
    ${total==null ? `<section class="card"><h3 style="font-size:16px">主观题自评</h3><p class="small muted" style="margin-top:5px">填空 10 分、名词解释 10 分、问答 20 分。对照下面参考答案，估一个分。</p>
      <div class="row"><span class="row-t">填空题</span><input type="number" id="selfFill" min="0" max="10" step="0.5" value="${lm.self&&lm.self.fill!=null?lm.self.fill:0}" style="width:90px;border:1px solid var(--line);background:var(--card2);border-radius:10px;padding:8px;text-align:center"> <span class="small muted">/ 10</span></div>
      <div class="row"><span class="row-t">名词解释</span><input type="number" id="selfTerms" min="0" max="10" step="0.5" value="${lm.self&&lm.self.terms!=null?lm.self.terms:0}" style="width:90px;border:1px solid var(--line);background:var(--card2);border-radius:10px;padding:8px;text-align:center"> <span class="small muted">/ 10</span></div>
      <div class="row"><span class="row-t">问答题</span><input type="number" id="selfShorts" min="0" max="20" step="1" value="${lm.self&&lm.self.shorts!=null?lm.self.shorts:0}" style="width:90px;border:1px solid var(--line);background:var(--card2);border-radius:10px;padding:8px;text-align:center"> <span class="small muted">/ 20</span></div>
      <button class="btn primary block" id="calcTotal" style="margin-top:12px">计算总分</button>
    </section>` : `<section class="card" style="text-align:center"><div style="font-size:15px;font-weight:700">客观 ${lm.objective} + 主观自评 ${lm.self.fill+lm.self.terms+lm.self.shorts} = <span style="color:${pass?'var(--good)':'var(--bad)'}">${total} / 100</span></div><div class="btn-row" style="margin-top:12px"><button class="btn primary" id="retakeMock">再考一次</button></div></section>`}
    <section class="card">
      <h3 style="font-size:16px">主观题参考答案</h3>
      <p class="small muted" style="margin-top:4px">对照要点给自己估分，不要只数“写没写”。</p>
      ${refs}
    </section>
    ${wrongItems.length ? `<section class="card"><h3 style="font-size:16px">客观题错题 · ${wrongItems.length}</h3><div class="wrong-list" style="margin-top:10px">${wrongItems.map(item=>`<div class="wrong-item"><div class="wi-stem">${annotate(item.stem)}</div><div class="wi-ans">正确答案：${annotate(correctText(item))}</div>${item.explain?`<div class="wi-why">${annotate(item.explain)}</div>`:''}</div>`).join('')}</div></section>` : '<section class="card" style="text-align:center"><h3 style="font-size:16px">客观题全对 🎉</h3><p class="small muted">这一步很稳。</p></section>'}
    <button class="btn ghost block" id="mockHome">回首页</button>
  </div>`;
  const calc = $('#calcTotal');
  if(calc) calc.addEventListener('click', ()=>{
    const f = Math.max(0, Math.min(10, Number($('#selfFill').value)||0));
    const t = Math.max(0, Math.min(10, Number($('#selfTerms').value)||0));
    const s = Math.max(0, Math.min(20, Number($('#selfShorts').value)||0));
    const sum = lm.objective + f + t + s;
    lm.self = {fill:f, terms:t, shorts:s}; lm.total = sum; lm.pass = sum >= 40;
    if(lm.historyId){
      const h = state.mockHistory.find(x=>x.id===lm.historyId);
      if(h){ h.objective=lm.objective; h.self=lm.self; h.total=sum; h.pass=lm.pass; }
    } else {
      lm.historyId = 'mock-' + Date.now();
      state.mockHistory.push({ id:lm.historyId, ts:lm.ts, objective:lm.objective, self:lm.self, total:sum, pass:lm.pass, duration:lm.duration });
      if(state.mockHistory.length>20) state.mockHistory = state.mockHistory.slice(-20);
    }
    persist(); renderMockResult(); window.scrollTo(0,0);
  });
  if($('#retakeMock')) $('#retakeMock').addEventListener('click', ()=>startMock());
  $('#mockHome').addEventListener('click', ()=>{ view={name:'home'}; render(); });
}

// 错题本
function renderWrong(){
  const ids = Object.keys(state.wrong||{}).filter(id=>BY_ID.has(id)).sort((a,b)=>(state.wrong[b].t||0)-(state.wrong[a].t||0));
  main.innerHTML = `
  <div class="page">
    <div class="quiz-top"><button class="back" id="pageBack">‹</button><div class="meta"><b>错题本</b><span>${ids.length} 题待订正</span></div></div>
    ${ids.length ? `<div class="btn-row"><button class="btn primary" id="retryAll">重练全部错题</button><button class="btn danger" id="clearWrong">清空</button></div>` : ''}
    ${ids.length ? `<div class="wrong-list">${ids.map(id=>{ const it=BY_ID.get(id); return `<div class="wrong-item"><div class="q-meta" style="margin-bottom:5px"><span class="pill soft">${TYPES[it.type]||''}</span><span class="pill soft">${esc(it.chapter)}</span><span class="pill ${originClass(it.origin)}">${esc(originLabel(it.origin))}</span></div><div class="wi-stem">${annotate(it.stem)}</div><div class="wi-ans">正确答案：${annotate(correctText(it))}</div>${it.explain?`<div class="wi-why">${annotate(it.explain)}</div>`:''}</div>`; }).join('')}</div>` : '<div class="card" style="text-align:center"><h3>错题本是空的</h3><p class="small muted" style="margin-top:5px">做错的题会自动出现在这里；重做正确后自动移出。</p></div>'}
  </div>`;
  $('#pageBack').addEventListener('click', ()=>{ view={name:'home'}; render(); });
  if($('#retryAll')) $('#retryAll').addEventListener('click', ()=>startWrong());
  if($('#clearWrong')) $('#clearWrong').addEventListener('click', ()=>{ if(confirm('确定清空错题本吗？')){ state.wrong={}; persist(); renderWrong(); toast('已清空'); } });
}

// 教材基础过关页面
function captureTextbookOpen(){
  const o={};
  $$('#main details[data-sec]').forEach(d=>{ if(d.open) o[d.dataset.sec]=true; });
  textbookOpen=o;
}
function startTextbookRun(){
  const sel=selectedKnowledge(), mastered=state.knowledge.mastered||{};
  const todo=sel.filter(p=>!mastered[p.id]);
  if(!sel.length){ toast('先勾选你学过的知识点'); return; }
  if(!todo.length){ toast('已选知识点都掌握了'); return; }
  textbookRun={ids:todo.map(p=>p.id), idx:0};
  renderTextbook();
}
function advanceTextbook(mark){
  if(!textbookRun) return;
  const id=textbookRun.ids[textbookRun.idx];
  if(mark){ state.knowledge.mastered[id]=true; }
  textbookRun.idx++;
  while(textbookRun.idx<textbookRun.ids.length && state.knowledge.mastered[textbookRun.ids[textbookRun.idx]]) textbookRun.idx++;
  persist();
  if(textbookRun.idx>=textbookRun.ids.length){
    const done=textbookDone();
    textbookRun=null;
    toast(done?'已选知识点全部掌握！':'本轮看完，没掌握的可以再来一轮');
    renderTabbar('notes'); renderTextbook();
  }else{
    renderTabbar('notes'); renderTextbook();
  }
}
function renderTextbook(){
  renderTabbar('notes');
  if(textbookRun){
    const p=knowledgePointById(textbookRun.ids[textbookRun.idx]);
    if(!p){ textbookRun=null; renderTextbook(); return; }
    const kc=knowledgeCounts();
    main.innerHTML=`<div class="page">
      <div class="quiz-top"><button class="back" id="tbExit">‹</button><div class="meta"><b>教材基础过关</b><span>第 ${textbookRun.idx+1}/${textbookRun.ids.length} 条 · ${esc(p.sectionTitle)}</span></div><span class="pill">已掌握 ${kc.mastered}/${kc.selected}</span></div>
      <div class="q-card">
        <div class="q-meta"><span class="pill soft">${esc(p.sectionTitle)}</span><span class="pill">${esc(p.chapter)}</span>${state.knowledge.mastered[p.id]?'<span class="pill good">已掌握</span>':''}</div>
        <div class="q-stem" style="font-size:17px;line-height:1.68">${annotate(p.body)}</div>
        <p class="small muted" style="margin-top:10px">看得懂就点“已掌握，下一条”，它会从还需要过关的列表里移出；没看懂就点“还要再看”。</p>
      </div>
      <div class="quiz-actions"><button class="btn" id="tbAgain">还要再看</button><button class="btn primary" id="tbMaster">已掌握，下一条</button></div>
      <div class="small muted" style="text-align:center">来源：${esc(p.source||'教材要点')}</div>
    </div>`;
    $('#tbExit').addEventListener('click', ()=>{ textbookRun=null; renderTextbook(); });
    $('#tbAgain').addEventListener('click', ()=>advanceTextbook(false));
    $('#tbMaster').addEventListener('click', ()=>advanceTextbook(true));
    return;
  }
  const kc=knowledgeCounts();
  const sel=state.knowledge.selected||{}, mastered=state.knowledge.mastered||{};
  const openSet=textbookOpen;
  const sections=BOOK_SECTIONS.map((sec,si)=>{
    const selN=sec.points.filter(p=>sel[p.id]).length;
    const open = openSet ? !!openSet[sec.id] : (selN>0 || si===0);
    const points=sec.points.map(p=>`<label class="kp-row"><input type="checkbox" data-kp="${p.id}" ${sel[p.id]?'checked':''}><span class="kp-text">${annotate(p.body)}${mastered[p.id]?' <span class="pill good">已掌握</span>':''}</span></label>`).join('');
    return `<details class="fold" data-sec="${sec.id}" ${open?'open':''}><summary>${esc(sec.title)} <span class="small muted">已选 ${selN}/${sec.points.length}</span></summary><div class="fold-body"><div class="small muted">${esc(sec.plain||'')}</div><div class="btn-row" style="margin:8px 0"><button class="btn small" data-sec-all="${sec.id}">全选本节</button><button class="btn small" data-sec-none="${sec.id}">取消本节</button></div><div class="kp-list">${points}</div></div></details>`;
  }).join('');
  const custom=customPoints();
  const customHtml=custom.length?custom.map(p=>`<div class="kp-row"><label style="display:flex;gap:8px;align-items:flex-start;flex:1"><input type="checkbox" data-kp="${p.id}" ${sel[p.id]?'checked':''}><span class="kp-text">${annotate(p.body)}${mastered[p.id]?' <span class="pill good">已掌握</span>':''}</span></label><button class="btn small ghost" data-del-kp="${p.id}">删除</button></div>`).join(''):'<p class="small muted">还没有自定义知识点。</p>';
  main.innerHTML=`<div class="page">
    <div class="quiz-top"><button class="back" id="tbBack">‹</button><div class="meta"><b>教材基础过关</b><span>先勾选学过的内容</span></div><span class="pill">${kc.mastered}/${kc.selected} 已掌握</span></div>
    ${planActive()?'<div class="card flat small" style="border-color:var(--warn);background:var(--warn-soft)">建议先完成三轮资料原题，再来做教材过关；现在也可以先勾选学过的内容。</div>':''}
    <section class="card">
      <h3 style="font-size:17px">只勾选你学过/老师讲过的</h3>
      <p class="small muted" style="margin-top:5px">教材是挑着上的：没学过的可以取消，学过的再勾上。共 ${BOOK_POINTS.length} 个教材知识点，已选 ${kc.selected} 个。</p>
      <div class="bar-row" style="margin-top:10px"><span class="name">已掌握</span><div class="bar-track"><i style="width:${kc.selected?Math.min(100,kc.mastered/kc.selected*100):0}%"></i></div><span class="val">${kc.mastered}/${kc.selected}</span></div>
      <div class="btn-row" style="margin-top:12px"><button class="btn primary" id="tbStart" ${kc.selected?'':'disabled'}>开始过关</button><button class="btn" id="tbAll">全选</button><button class="btn" id="tbNone">全不选</button></div>
    </section>
    <div class="section-head"><h2>教材章节（12 节）</h2><span class="small muted">点章节展开/收起</span></div>
    ${sections}
    <section class="card">
      <h3 style="font-size:16px">我的自定义知识点</h3>
      <p class="small muted" style="margin-top:4px">老师补的、资料里没有的，可以自己加；不想要可以取消勾选或删除。</p>
      ${customHtml}
      <input class="flash-input" id="kpCustomTitle" placeholder="标题（可选）" style="margin-top:10px">
      <textarea class="flash-input" id="kpCustomBody" placeholder="知识点内容（只用教材/老师讲过的知识）" style="margin-top:8px;min-height:86px"></textarea>
      <button class="btn small primary" id="kpCustomAdd" style="margin-top:8px">添加知识点</button>
    </section>
    <button class="btn ghost block" id="tbHome">回首页</button>
  </div>`;
  $('#tbBack').addEventListener('click', ()=>{ view={name:'home'}; render(); });
  $('#tbHome').addEventListener('click', ()=>{ view={name:'home'}; render(); });
  const st=$('#tbStart'); if(st) st.addEventListener('click', startTextbookRun);
  const all=$('#tbAll'), none=$('#tbNone');
  if(all) all.addEventListener('click', ()=>{ state.knowledge.selected={}; allKnowledgePoints().forEach(p=>state.knowledge.selected[p.id]=true); persist(); captureTextbookOpen(); renderTextbook(); });
  if(none) none.addEventListener('click', ()=>{ state.knowledge.selected={}; persist(); captureTextbookOpen(); renderTextbook(); });
  $$('[data-kp]').forEach(cb=>cb.addEventListener('change', ()=>{ const id=cb.dataset.kp; if(cb.checked) state.knowledge.selected[id]=true; else delete state.knowledge.selected[id]; persist(); captureTextbookOpen(); renderTextbook(); }));
  $$('[data-sec-all]').forEach(b=>b.addEventListener('click', ()=>{ const sec=BOOK_SECTIONS.find(s=>s.id===b.dataset.secAll); if(sec) sec.points.forEach(p=>state.knowledge.selected[p.id]=true); persist(); captureTextbookOpen(); renderTextbook(); }));
  $$('[data-sec-none]').forEach(b=>b.addEventListener('click', ()=>{ const sec=BOOK_SECTIONS.find(s=>s.id===b.dataset.secNone); if(sec) sec.points.forEach(p=>delete state.knowledge.selected[p.id]); persist(); captureTextbookOpen(); renderTextbook(); }));
  $$('[data-del-kp]').forEach(b=>b.addEventListener('click', ()=>{ const id=b.dataset.delKp; state.knowledge.custom=(state.knowledge.custom||[]).filter(p=>p.id!==id); delete state.knowledge.selected[id]; delete state.knowledge.mastered[id]; persist(); captureTextbookOpen(); renderTextbook(); }));
  const add=$('#kpCustomAdd'); if(add) add.addEventListener('click', ()=>{ const body=$('#kpCustomBody').value.trim(); if(!body){ toast('先写知识点内容'); return; } const id='custom-'+Date.now(); state.knowledge.custom.push({id, title:($('#kpCustomTitle').value.trim()||body.slice(0,24)), body, chapter:'自定义', sectionTitle:'我的自定义', source:'自定义（她补充）'}); state.knowledge.selected[id]=true; persist(); captureTextbookOpen(); renderTextbook(); toast('已添加知识点'); });
}

// 速记
function renderNotes(){
  const sub = notesSel.sub;
  const subBtns = [['book','教材要点'],['notes','重点速记'],['terms','名解'],['shorts','简答']];
  let content = '';
  if(sub==='book'){
    const arr = NOTES.filter(n=>String(n.source).includes('教材补充'));
    content = '<button class="btn primary block" id="goTextbook" style="margin-top:6px">进入教材过关：只选学过的知识点 →</button><p class="small muted" style="margin-top:8px">依据《人体解剖学》第5版（顾晓松、吕广明主编，科学出版社）常用知识点整理，不是教材原文；以你的复习资料为主，这里作为查漏补缺。</p>' + arr.map((n,i)=>`<details class="note-card" ${i===0?'open':''}><summary>${esc(n.title)}</summary><div class="note-body">${annotate(n.body)}</div><div class="note-src">${esc(n.source)}</div></details>`).join('');
  } else {
    let arr;
    if(sub==='notes') arr = NOTES.filter(n=>!String(n.source).includes('教材补充'));
    else if(sub==='terms') arr = ITEMS.filter(x=>x.type==='term');
    else arr = ITEMS.filter(x=>x.type==='short');
    if(notesSel.chapter !== '全部') arr = arr.filter(x=>(x.chapter||'综合')===notesSel.chapter);
    const chips = '<div class="chips" style="margin-top:8px">'+['全部',...CHAPTERS].map(c=>`<button class="chip ${notesSel.chapter===c?'active':''}" data-nchapter="${esc(c)}">${esc(c)}</button>`).join('')+'</div>';
    if(sub==='notes'){
      content = chips + '<p class="small muted" style="margin-top:6px">共 '+arr.length+' 条。点标题展开。</p>' + arr.map((n,i)=>{
        let label = n.title;
        if(String(n.title).startsWith('正常总结') || String(n.title).startsWith('复习材料填空')) label = String(n.body).slice(0,30) + (String(n.body).length>30?'……':'');
        return `<details class="note-card"><summary>${esc(label)}</summary><div class="note-body">${annotate(n.body)}</div><div class="note-src">${esc(n.source)}${n.chapter?' · '+esc(n.chapter):''}</div></details>`;
      }).join('');
    } else if(sub==='terms'){
      content = chips + '<p class="small muted" style="margin-top:6px">共 '+arr.length+' 个名词解释；在刷题里选“名词解释”可自测并计入统计。</p>' + arr.map(x=>`<details class="note-card"><summary>${esc(x.stem)}</summary><div class="note-body">${annotate(x.ans)}</div><div class="note-src">${esc(x.source)}</div></details>`).join('');
    } else {
      content = chips + '<p class="small muted" style="margin-top:6px">共 '+arr.length+' 道简答；在刷题里选“简答”可自测并计入统计。</p>' + arr.map(x=>`<details class="note-card"><summary>${esc(x.stem)}</summary><div class="note-body">${annotate(x.ans)}</div><div class="note-src">${esc(x.source)}</div></details>`).join('');
    }
  }
  main.innerHTML = `
  <div class="page">
    <h2 style="font-size:24px;letter-spacing:-.3px">速记</h2>
    <div class="subtabs">${subBtns.map(([k,l])=>`<button class="${sub===k?'active':''}" data-sub="${k}">${l}</button>`).join('')}</div>
    ${legendHtml()}
    ${content}
    <div style="height:8px"></div>
  </div>`;
  const gt=$('#goTextbook'); if(gt) gt.addEventListener('click', ()=>{ view={name:'textbook'}; render(); });
  $$('[data-sub]').forEach(b=>b.addEventListener('click', ()=>{ notesSel.sub=b.dataset.sub; notesSel.chapter='全部'; renderNotes(); window.scrollTo(0,0); }));
  $$('[data-nchapter]').forEach(b=>b.addEventListener('click', ()=>{ notesSel.chapter=b.dataset.nchapter; renderNotes(); }));
}

// 统计
function renderStats(){
  const s = computeStats();
  const summary = buildSummary();
  const maxDay = Math.max(60, ...s.days.map(d=>d.sec));
  const dayLabels = ['日','一','二','三','四','五','六'];
  const dayHtml = s.days.map((d,i)=>{
    const p = Math.max(0, Math.min(100, d.sec / maxDay * 100));
    const minute = Math.round(d.sec/60);
    const label = i===6 ? '今天' : '周' + dayLabels[d.d.getDay()];
    return `<div class="day"><div class="dbar-wrap"><div class="dbar" style="height:${p}%"></div></div><div class="dnum">${minute||''}</div><div class="dlabel">${label}</div></div>`;
  }).join('');
  const chapterRows = CHAPTERS.map(ch=>{
    const v = s.byChapter[ch] || {n:0,c:0};
    const acc = v.n ? v.c/v.n : null;
    return `<div class="bar-row"><span class="name">${esc(ch)}</span><div class="bar-track"><i style="width:${acc==null?0:acc*100}%"></i></div><span class="val">${v.n?pct(acc)+' · '+v.n+'题':'—'}</span></div>`;
  }).join('');
  const typeRows = TYPE_LIST.map(ty=>{
    const v = s.byType[ty] || {n:0,c:0};
    const acc = v.n ? v.c/v.n : null;
    return `<div class="bar-row"><span class="name">${TYPES[ty]}</span><div class="track-wrap"><div class="bar-track"><i style="width:${acc==null?0:acc*100}%"></i></div></div><span class="val">${v.n?pct(acc)+' · '+v.n+'题':'—'}</span></div>`;
  }).join('');
  const mocks = (state.mockHistory||[]).slice(-3).reverse();
  main.innerHTML = `
  <div class="page">
    <h2 style="font-size:24px;letter-spacing:-.3px">统计</h2>
    <div class="stat-grid">
      <div class="stat-card"><div class="label">总答题</div><div class="value">${s.total}</div><div class="note">覆盖 ${s.unique} / ${ITEMS.length} 个考点</div></div>
      <div class="stat-card"><div class="label">正确率</div><div class="value">${pct(s.accuracy)}</div><div class="note">对 ${s.correct} 题 · 含自测自评</div></div>
      <div class="stat-card"><div class="label">错误率</div><div class="value">${pct(s.error)}</div><div class="note">错题本 ${s.wrongCount} 题</div></div>
      <div class="stat-card"><div class="label">累计学习</div><div class="value" id="stats-used" style="font-size:21px">${esc(fmtDuration(s.totalTime))}</div><div class="note">今日 <span id="stats-today">${esc(fmtDuration(s.todayTime))}</span> · 番茄 ${state.pomodoro.completed||0} 次</div></div>
    </div>
    <div class="stat-grid">
      <div class="stat-card"><div class="label">今日答题</div><div class="value">${s.todayAttempts}</div><div class="note">今天</div></div>
      <div class="stat-card"><div class="label">连续学习</div><div class="value">${s.streak}<small> 天</small></div><div class="note">保持节奏</div></div>
      <div class="stat-card"><div class="label">已掌握错题</div><div class="value">${state.mastered||0}</div><div class="note">重做正确后移出</div></div>
      <div class="stat-card"><div class="label">最近模拟考</div><div class="value">${s.lastMock ? (s.lastMock.total!=null ? s.lastMock.total : s.lastMock.objective) : '—'}${s.lastMock ? '<small>/'+(s.lastMock.total!=null?'100':'60')+'</small>' : ''}</div><div class="note">${s.lastMock ? (s.lastMock.total!=null ? (s.lastMock.pass?'已达到 40 分':'未到 40 分') : '客观题分，主观未自评') : '尚无完整模拟'}</div></div>
    </div>
    <section class="card"><h3 style="font-size:16px">近 7 天学习时长</h3><div class="day-chart">${dayHtml}</div><p class="small muted" style="margin-top:6px">单位：分钟；数据只统计本机浏览器内的学习时间。</p></section>
    <section class="card"><h3 style="font-size:16px">章节正确率</h3><div class="bars">${chapterRows}</div></section>
    <section class="card"><h3 style="font-size:16px">题型正确率</h3><div class="bars">${typeRows}</div></section>
    <section class="card"><h3 style="font-size:16px">题目来源正确率</h3><div class="bars">${ORIGINS.map(o=>{ const v=s.byOrigin[o]||{n:0,c:0}; const acc=v.n?v.c/v.n:null; return `<div class="bar-row"><span class="name">${esc(originLabel(o))}</span><div class="bar-track"><i style="width:${acc==null?0:acc*100}%"></i></div><span class="val">${v.n?pct(acc)+' · '+v.n+'题':'—'}</span></div>`; }).join('')}</div><p class="small muted" style="margin-top:8px">资料原题/改写来自你提供的南华课程资料；人工拓展是按同难度仿写；自动拓展是程序从资料/教材原文生成的变式，答案均据原文。考前优先做前三类。</p></section>
    <section class="card"><div class="section-head"><h2>学情总结</h2><span style="display:flex;gap:6px"><button class="btn small ghost" id="statShare">分享</button><button class="btn small ghost" id="statCopy">复制</button></span></div><p style="margin-top:10px;white-space:pre-line;font-size:14px">${esc(summary)}</p></section>
    ${mocks.length ? `<section class="card"><h3 style="font-size:16px">最近模拟考</h3><div class="bars">${mocks.map(m=>`<div class="bar-row"><span class="name">${new Date(m.ts).toLocaleDateString('zh-CN')}</span><div class="bar-track"><i style="width:${Math.min(100,m.total||0)}%"></i></div><span class="val">${m.total==null?'未自评':m.total+'/100'}</span></div>`).join('')}</div></section>` : ''}
    <div style="height:8px"></div>
  </div>`;
  $('#statCopy').addEventListener('click', ()=>copyText(summary));
  const ss=$('#statShare'); if(ss) ss.addEventListener('click', ()=>shareText(summary,'人体解剖学复习总结'));
}

// 我的
function renderMe(){
  main.innerHTML = `
  <div class="page">
    <h2 style="font-size:24px;letter-spacing:-.3px">我的</h2>
    <section class="card">
      <div class="row"><div><div class="row-t">考试日期</div><div class="row-s">默认 12 月 23 日，可按实际考试修改</div></div><input type="date" id="examDate" value="${esc(state.examDate||'')}"></div>
      <div class="row"><div><div class="row-t">外观</div><div class="row-s">跟随系统 / 浅色 / 深色</div></div><select id="themeSel"><option value="auto" ${state.theme==='auto'?'selected':''}>跟随系统</option><option value="light" ${state.theme==='light'?'selected':''}>浅色</option><option value="dark" ${state.theme==='dark'?'selected':''}>深色</option></select></div>
      <div class="row"><div><div class="row-t">随机顺序</div><div class="row-s">关闭后按题号顺序出题</div></div><input type="checkbox" id="shuffleMe" class="switch" ${state.shuffle?'checked':''}></div>
    </section>
    <section class="card">
      <h3 style="font-size:16px">数据与备份</h3>
      <p class="small muted" style="margin-top:4px">每次答题、切换题目会自动保存在这台设备的浏览器里，不上传。换设备或清理浏览器前先导出备份。</p>
      <div class="btn-row" style="margin-top:10px"><button class="btn primary" id="saveNow">立即保存</button><button class="btn" id="exportData">导出备份</button><label class="btn file-btn">导入备份<input type="file" id="importData" accept=".json,application/json"></label></div>
      <div class="btn-row" style="margin-top:10px"><button class="btn" id="copyUsage">复制使用时长</button><button class="btn" id="clearCurrent" ${session?'':'disabled'}>放弃当前练习</button></div>
      <button class="btn danger block" id="resetAll" style="margin-top:10px">清空全部记录</button>
    </section>
    <section class="card">
      <h3 style="font-size:16px">使用说明</h3>
      <p class="small muted" style="margin-top:6px;line-height:1.7">• 选择题点选项立刻判分；多选题选完点“确认答案”。<br>• 判断、填空、名解、简答按自测卡处理，点“显示参考答案”后自评；系统会记录你的自评正确率和时间。<br>• 做错的题自动进错题本，重做正确后自动移出。<br>• 模拟考按 100 分制，客观题自动判分（60 分），主观题对照参考答案自评（40 分）；40 分及格。<br>• 想当 App 用：iPhone Safari 打开后点“分享 → 添加到主屏幕”。</p>
      <div class="btn-row" style="margin-top:10px"><button class="btn primary" id="shareSite">分享给朋友</button><button class="btn" id="copySite">复制链接</button></div>
    </section>
    <section class="card">
      <h3 style="font-size:16px">资料与范围</h3>
      <p class="small muted" style="margin-top:6px;line-height:1.7">题库核心来自你提供的 5 份南华课程资料：正常人体解剖学期考重点总结、系解应试快餐、人体解剖学题库、复习材料(2)、期末模拟习题1；共 441 道资料原题/改写。人工拓展与自动拓展都基于这些资料和《人体解剖学》第5版（顾晓松、吕广明主编，科学出版社）生成，属于复习提纲而非教材原文。没有收录或传播整本教材/整本题库的版权内容。</p>
      <p class="small muted" style="margin-top:6px">题目来源标注：资料原题 ${ITEMS.filter(x=>x.origin==='资料原题').length} 道、资料改写 ${ITEMS.filter(x=>x.origin==='资料改写').length} 道、人工拓展 ${ITEMS.filter(x=>x.origin==='拓展').length} 道、自动拓展（资料） ${ITEMS.filter(x=>x.origin==='自动拓展·资料').length} 道、自动拓展（教材原文） ${ITEMS.filter(x=>x.origin==='自动拓展·教材原文').length} 道。自动拓展题由程序按资料/教材原文生成，均附解析，但不是南华真题。</p>
      <p class="small muted" style="margin-top:6px">关于南华大学近 10 年人体解剖学真题：目前没有检索到可公开核验的可靠来源，因此没有把任何题目标注成“南华真题”。如果你有本校真题，发给我即可继续补充。</p>
      <p class="small muted" style="margin-top:6px">版本 ${esc(META.version)} · 目标 40/100 · 内容仅供复习参考。 <a href="https://github.com/LMQ-Star/anatomy-review-40" target="_blank" rel="noopener" style="color:var(--accent)">GitHub 仓库</a></p>
    </section>
    <div style="height:8px"></div>
  </div>`;
  $('#examDate').addEventListener('change', (e)=>{ state.examDate=e.target.value; persist(); toast(state.examDate?'考试日期已保存':'已清除考试日期'); });
  $('#themeSel').addEventListener('change', (e)=>{ state.theme=e.target.value; applyTheme(); persist(); });
  $('#shuffleMe').addEventListener('change', (e)=>{ state.shuffle=e.target.checked; persist(); });
  const sn=$('#saveNow'); if(sn) sn.addEventListener('click', ()=>{ persist(); toast('已保存到本机'); });
  $('#exportData').addEventListener('click', ()=>{
    const blob = new Blob([JSON.stringify(state,null,2)], {type:'application/json'});
    const a = document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='解剖复习备份-'+todayKey()+'.json';
    document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('已导出备份');
  });
  $('#importData').addEventListener('change', (e)=>{
    const f = e.target.files && e.target.files[0]; if(!f) return;
    f.text().then(txt=>{
      try{
        const obj = JSON.parse(txt);
        if(!obj || !Array.isArray(obj.attempts)) throw new Error('bad');
        if(!confirm('导入会覆盖当前记录，确定吗？')) return;
        state = Object.assign(defaultState(), obj);
        state.usage = Object.assign(defaultState().usage, state.usage||{});
        state.usage.byDay = state.usage.byDay || {};
        state.wrong = state.wrong || {};
        state.mockHistory = Array.isArray(state.mockHistory)?state.mockHistory:[];
        session = state.current || null;
        if(session){ session.qStart=Date.now(); session.multiSel = session.multiSel||[]; session.answers=session.answers||{}; session.reveal=session.reveal||{}; session.fillDraft=session.fillDraft||{}; }
        persist(); applyTheme(); view={name:'home'}; render(); toast('已导入');
      }catch(err){ toast('文件格式不对'); }
    }).catch(()=>toast('读取失败'));
  });
  const shareSiteBtn=$('#shareSite'); if(shareSiteBtn) shareSiteBtn.addEventListener('click', ()=>shareSite());
  const copySiteBtn=$('#copySite'); if(copySiteBtn) copySiteBtn.addEventListener('click', ()=>copyText(location.href));
  $('#copyUsage').addEventListener('click', ()=>copyText('累计学习 '+fmtDuration(state.usage.totalSec)+'，今日 '+fmtDuration(state.usage.byDay[todayKey()]||0)+'，共答题 '+state.attempts.length+' 题，错题本 '+Object.keys(state.wrong).length+' 题。'));
  const cc=$('#clearCurrent'); if(cc) cc.addEventListener('click', ()=>{ if(confirm('确定放弃当前未完成的练习吗？')){ session=null; state.current=null; persist(); renderMe(); toast('已放弃'); } });
  $('#resetAll').addEventListener('click', ()=>{
    if(!confirm('确定清空全部学习记录、错题本和设置吗？此操作不可恢复。')) return;
    state = defaultState(); session=null; try{ localStorage.removeItem(STORE_KEY); }catch(e){}
    applyTheme(); view={name:'home'}; render(); toast('已清空');
  });
}

// 初始化
if(session && state.current){ state.current = session; }
render();
// 注册 service worker（部署到 https 时可用离线缓存）
if('serviceWorker' in navigator && /^https?:/.test(location.protocol)){
  window.addEventListener('load', ()=>{ navigator.serviceWorker.register('sw.js').catch(()=>{}); });
}
})();
