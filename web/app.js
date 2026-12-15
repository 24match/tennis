/* ============================================================
   网球课记 · The Grass Court Notebook
   纯数据库版：所有课程 / 订场 / 动作记录均通过 Go API 读写 PostgreSQL，
   浏览器不保存任何业务数据（localStorage 仅保存一个 API 地址）。
   ============================================================ */

const LEVELS = [
  {v:1, label:'初识'}, {v:2, label:'分解'}, {v:3, label:'连贯'},
  {v:4, label:'对抗'}, {v:5, label:'实战'},
];
const COURT_TYPES = [
  {id:'outdoor', label:'室外场', icon:'☀', color:'#2e7a4f'},
  {id:'indoor',  label:'室内场', icon:'⌂', color:'#4a2b4f'},
  {id:'machine', label:'发球机场', icon:'◉', color:'#b18b3f'},
  {id:'other',   label:'其他场地', icon:'◇', color:'#8a8b76'},
];
const SURFACES = ['草地','硬地','红土','室内地毯','塑胶','未知'];
const LESSON_KINDS = ['私教课','团课','体验课','自主练习','发球机练习','对打练习','比赛'];
const BOOKING_STATUS = [
  {id:'done', label:'已完成'}, {id:'booked', label:'已预约'}, {id:'cancelled', label:'已取消'},
];
const VIEWS = ['overview','lessons','skills','courts','rackets','hours','data'];

/* ---------------- State ---------------- */
// 页面由 Go 服务同源提供时直接走相对路径；双击本地 HTML 时回落到本机服务。
// 数据库连接串只在后端 .env 中配置，页面不提供、也不保存任何连接设置。
const API_BASE = location.protocol === 'file:' ? 'http://localhost:8080/api' : '/api';
let state = {version:1, demo:false, me:null, families:[], summary:null, hours:null, skills:[], lessons:[], bookings:[], rackets:[], coachHours:[]};
let filters = {lesson:'', skill:'', court:'', courtType:'all', racket:''};
let online = false, lastError = '', dbInfo = '', countsText = '', appVersion = '';
let submitting = false;
// 登录态与可见范围：familyView 为空表示「全部家庭」（仅超级管理员可选）
let me = null, families = [], summary = null, familyView = '';

/* ---------------- Utils ---------------- */
const $  = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const uid = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const todayStr = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-'); };
const weekdays = ['周日','周一','周二','周三','周四','周五','周六'];
function dateParts(ds){
  const d = new Date((ds || todayStr()) + 'T00:00:00');
  const pad = n => String(n).padStart(2,'0');
  if (isNaN(d)) return {md:'--.--', yyyy:'----', wd:''};
  return {md:pad(d.getMonth()+1)+'.'+pad(d.getDate()), yyyy:String(d.getFullYear()), wd:weekdays[d.getDay()]};
}
const fmtDate = ds => (ds || '').replace(/-/g,'.');
const money = n => '¥' + (Number(n) || 0).toLocaleString('zh-CN', {minimumFractionDigits:0, maximumFractionDigits:2});
const fmtHours = n => (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('zh-CN', {maximumFractionDigits:1});
// 剩余学时按「每堂课平均时长」折算成还能上几节课
function lessonsLeft(acc){
  if (!acc) return 0;
  const avg = acc.lessonCount > 0 ? (acc.usedHours * 60 / acc.lessonCount) : 0; // 平均时长（分钟）
  if (!avg) return 0;
  return Math.floor(acc.remainingHours * 60 / avg);
}
const levelLabel = v => (LEVELS.find(l => l.v === Number(v)) || {label:'未开始'}).label;
const typeOf = id => COURT_TYPES.find(t => t.id === id) || COURT_TYPES[3];
const statusLabel = id => (BOOKING_STATUS.find(s => s.id === id) || BOOKING_STATUS[0]).label;

function toast(msg){
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2800);
}
function pips(level, gold=false){
  let h = '<span class="level-pips">';
  for (let i=1; i<=5; i++) h += `<i class="pip${i <= Number(level) ? ' on' : ''}${gold && i === 5 && i <= Number(level) ? ' gold' : ''}"></i>`;
  return h + '</span>';
}
function levelOptions(sel){
  return LEVELS.map(l => `<option value="${l.v}" ${Number(sel) === l.v ? 'selected' : ''}>${l.label}</option>`).join('');
}

/* ---------------- Demo records (written to the database on demand) ---------------- */
function buildDemo(){
  const sid = n => (state.skills.find(s => s.name === n) || {}).id || '';
  const L = (id, date, time, kind, coach, duration, cost, bookingId, mood, notes, nextFocus, rows) => ({
    id, date, time, kind, coach, duration, cost, bookingId, mood, notes, nextFocus, countHours:true,
    skills: rows.map(r => ({skillId:sid(r[0]), name:r[0], level:r[1], note:r[2] || ''})),
    createdAt:date + 'T' + time + ':00',
  });
  const B = (id, date, name, type, surface, city, address, mapUrl, timeSlot, duration, cost, status, partners, notes) => ({
    id, date, name, type, surface, city, address, mapUrl, timeSlot, duration, cost, status, partners, notes,
    createdAt:date + 'T10:00:00',
  });
  const R = (id, buyDate, brand, model, cost, shop, strings, notes) => ({
    id, buyDate, brand, model, cost, shop, strings, notes, createdAt:buyDate + 'T10:00:00',
  });
  return {
    version:1, demo:false, skills:state.skills,
    bookings:[
      B('bk-demo-1','2026-11-02','星河湾网球公园 · 3 号场','outdoor','硬地','珠海','香洲区情侣北路 88 号','','19:00–20:00',60,80,'done','','夜场灯光不错，风偏大'),
      B('bk-demo-2','2026-11-08','恒力发球机训练室','machine','硬地','珠海','香洲区人民西路 12 号 2F','','10:00–11:00',60,60,'done','','发球机 6 号位，速度调到中档练正手'),
      B('bk-demo-3','2026-11-14','市体育中心室内馆 · B 场','indoor','室内地毯','珠海','香洲区红山路 32 号','','15:00–16:30',90,160,'booked','小林','约了对拉，重点练反手'),
    ],
    lessons:[
      L('ls-demo-1','2026-11-02','19:00','私教课','王教练',60,300,'bk-demo-1',3,'第一节课，先从握拍和准备姿势开始。教练说我的拍面控制还不稳。',
        '把握拍固定住，多练无球挥拍。',[
        ['握拍与准备',2,'握拍和准备姿势都过了一遍'],['正手',1,'只做了分解动作']]),
      L('ls-demo-2','2026-11-08','10:00','发球机练习','自主',60,0,'bk-demo-2',4,'发球机连续喂球，正手能连上 8~10 拍了，但一加力就飞。',
        '控制挥拍速度，先稳再快。',[
        ['正手',3,'转体带动更顺了'],['步伐与移动',2,'分腿垫步时机还是偏晚']]),
      L('ls-demo-3','2026-11-14','15:00','私教课','王教练',90,450,'bk-demo-3',4,'加入反手和发球。正手斜线已经能稳定打 10 拍，反手还容易抡胳膊。',
        '反手用身体转，抛球练直上直下。',[
        ['正手',4,'多拍相持能用上了'],['反手',2,'左手别松'],['发球',1,'抛球高度不稳']]),
    ],
    rackets:[
      R('rk-demo-1','2026-09-18','Yonex','VCORE 100','1580','京东自营','原装线','第一支进阶拍，手感偏硬'),
      R('rk-demo-2','2026-10-05','Wilson','Blade 98','1980','线下球拍店','穿 58 磅','备用拍，还没上手'),
    ],
  };
}

/* ---------------- API layer ---------------- */
function apiURL(path){ return API_BASE + path; }

async function apiFetch(path, opts){
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(apiURL(path), Object.assign({
      headers:{'Content-Type':'application/json'},
      credentials:'include',
      signal:ctrl.signal,
      cache:'no-store',
    }, opts || {}));
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !path.startsWith('/auth/')){
      showAuth(false);
      throw new Error('登录已失效，请重新登录');
    }
    if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
    return data;
  } catch(err){
    if (err.name === 'AbortError') throw new Error('请求超时，请确认后端正在运行');
    throw err;
  } finally { clearTimeout(timer); }
}

function statePath(){
  return '/state' + (familyView ? '?family=' + encodeURIComponent(familyView) : '');
}

async function testConnection(quiet){
  try {
    const h = await apiFetch('/health');
    online = true; lastError = '';
    dbInfo = h.database || 'PostgreSQL';
    appVersion = h.app_version || '';
    countsText = h.counts ? `课程 ${h.counts.lessons} · 订场 ${h.counts.bookings} · 动作 ${h.counts.skills}` : '';
    renderConnection();
    if (!quiet) toast('已连上 PostgreSQL');
    return true;
  } catch(err){
    online = false; lastError = err.message;
    renderConnection();
    if (!quiet) toast('连接失败：' + err.message);
    return false;
  }
}

async function refresh(quiet){
  try {
    const d = await apiFetch(statePath());
    state = normalize(d);
    me = state.me || me;
    families = state.families || [];
    summary = state.summary || null;
    online = true; lastError = '';
    applyRoleVisibility();
    renderAll();
    return true;
  } catch(err){
    online = false; lastError = err.message;
    renderAll();
    if (!quiet) toast('读取数据库失败：' + err.message);
    return false;
  }
}

async function commit(task, okMsg){
  try {
    await task();
    await refresh(true);
    if (okMsg) toast(okMsg);
    return true;
  } catch(err){
    lastError = err.message; online = false;
    renderConnection();
    toast('操作失败：' + err.message);
    return false;
  }
}

function writeRecord(resource, rec, id){
  return apiFetch(id ? `/${resource}/${encodeURIComponent(id)}` : `/${resource}`, {
    method:id ? 'PUT' : 'POST', body:JSON.stringify(rec),
  });
}
function deleteRecord(resource, id){
  return apiFetch(`/${resource}/${encodeURIComponent(id)}`, {method:'DELETE'});
}
function replaceState(next){
  return apiFetch('/state', {method:'PUT', body:JSON.stringify(next)});
}
function normalize(d){
  const s = {
    version:1, demo:false,
    me:d.me || null,
    families:Array.isArray(d.families) ? d.families : [],
    summary:d.summary || null,
    hours:d.hours || null,
    skills:Array.isArray(d.skills) ? d.skills : [],
    lessons:Array.isArray(d.lessons) ? d.lessons : [],
    bookings:Array.isArray(d.bookings) ? d.bookings : [],
    rackets:Array.isArray(d.rackets) ? d.rackets : [],
    coachHours:Array.isArray(d.coachHours) ? d.coachHours : [],
  };
  s.lessons.forEach(l => {
    if (!Array.isArray(l.skills)) l.skills = [];
    if (l.countHours === undefined) l.countHours = true; // 老备份默认计入学时
  });
  return s;
}

/* ---------------- 登录 / 身份 / 可见范围 ---------------- */
function showAuth(needSetup){
  const screen = $('#authScreen');
  if (!screen) return;
  screen.hidden = false;
  $('#authTitle').textContent = needSetup ? '创建超级管理员' : '登录';
  $('#authDesc').textContent = needSetup
    ? '超级管理员是平台账号，不属于任何家庭，可以查看所有家庭的数据。'
    : '记录属于你自己，也属于你的家庭。';
  $('#authSubmit').textContent = needSetup ? '创建并进入' : '登录';
  $('#displayField').classList.toggle('hidden', !needSetup);
  $('#authHint').textContent = needSetup
    ? '建好后可在「数据与连接」里新建家庭、添加家庭成员。'
    : '忘记密码请联系超级管理员重置。';
  $('#authError').hidden = true;
  screen.dataset.mode = needSetup ? 'setup' : 'login';
  const u = screen.querySelector('[name="username"]');
  if (u) setTimeout(() => u.focus(), 60);
}

function hideAuth(){ const s = $('#authScreen'); if (s) s.hidden = true; }

function authError(msg){
  const el = $('#authError');
  el.textContent = msg;
  el.hidden = false;
}

async function submitAuth(e){
  e.preventDefault();
  const mode = $('#authScreen').dataset.mode || 'login';
  const f = e.target;
  const payload = {
    username:(f.username.value || '').trim(),
    password:f.password.value || '',
    displayName:(f.displayName?.value || '').trim(),
  };
  $('#authSubmit').disabled = true;
  try {
    const r = await apiFetch(mode === 'setup' ? '/auth/setup' : '/auth/login', {
      method:'POST', body:JSON.stringify(payload),
    });
    me = r.me; familyView = '';
    hideAuth();
    f.reset();
    applyRoleVisibility();
    await refresh(true);
    await testConnection(true);
    toast(mode === 'setup' ? '初始化完成，开始记录吧' : '欢迎回来');
  } catch(err){
    authError(err.message);
  } finally {
    $('#authSubmit').disabled = false;
  }
}

async function doLogout(){
  try { await apiFetch('/auth/logout', {method:'POST'}); } catch(e){}
  me = null; families = []; summary = null; familyView = '';
  state = {version:1, demo:false, me:null, families:[], summary:null, hours:null, skills:[], lessons:[], bookings:[], rackets:[], coachHours:[]};
  applyRoleVisibility();
  renderAll();
  showAuth(false);
}

async function switchFamily(v){
  familyView = v || '';
  await refresh(true);
  toast(familyView ? ('已切换到 ' + (families.find(f => f.id === familyView)?.name || '所选家庭')) : '显示全部家庭');
}

function renderNavUser(){
  const box = $('#navUser');
  if (!box) return;
  if (!me){ box.innerHTML = ''; return; }
  const isSuper = me.role === 'super';
  const roleText = isSuper ? '超级管理员' : '家庭成员';
  const sel = isSuper ? `<select class="family-select" id="familySelect">
      <option value="" ${familyView === '' ? 'selected' : ''}>全部家庭</option>
      ${families.map(f => `<option value="${esc(f.id)}" ${familyView === f.id ? 'selected' : ''}>${esc(f.name)}${f.members ? '（' + f.members + '人）' : ''}</option>`).join('')}
    </select>` : '';
  box.innerHTML = `${sel}
    <span class="user-chip" title="${esc(me.username)}">
      <b>${esc(me.displayName || me.username)}</b>
      <span class="user-role ${isSuper ? 'super' : ''}">${roleText}</span>
      ${isSuper ? '' : `<span class="user-family">${esc(me.familyName || '')}</span>`}
    </span>
    ${isSuper ? '' : `<button class="btn tiny ghost-btn" data-act="change-password">改密码</button>`}
    <button class="btn tiny ghost-btn" data-act="logout">退出</button>`;
}

// 只有超级管理员能看到「数据与连接」：入口按钮与整块视图一起隐藏。
function isSuper(){ return !!(me && me.role === 'super'); }
function applyRoleVisibility(){
  const superOn = isSuper();
  $$('[data-super-only]').forEach(el => { el.hidden = !superOn; });
  if (!superOn){
    const cur = (location.hash || '').slice(1);
    if (cur === 'data' || !me) {
      const activeTab = $('.tab.active');
      if (!activeTab || activeTab.dataset.view === 'data') showView('overview');
      else showView(activeTab.dataset.view);
    }
  }
}


function sortedLessons(){ return [...state.lessons].sort((a,b) => (b.date + (b.time||'')).localeCompare(a.date + (a.time||''))); }
function sortedBookings(){ return [...state.bookings].sort((a,b) => (b.date + (b.timeSlot||'')).localeCompare(a.date + (a.timeSlot||''))); }
function totalMinutes(){ return state.lessons.reduce((s,l) => s + num(l.duration), 0); }
/* ---------------- 花费统计 ----------------
   金额一律以「分」为单位做整数累加，避免 0.1+0.2 这类浮点误差
   （曾出现 229.2300000000002 这种显示）。 */
const toCents = n => Math.round((Number(n) || 0) * 100);
const fromCents = c => c / 100;
const sumCost = list => fromCents(list.reduce((s, x) => s + toCents(x), 0));
function bookingCost(){ return sumCost(state.bookings.filter(b => b.status !== 'cancelled').map(b => b.cost)); }
function lessonCost(){ return sumCost(state.lessons.map(l => l.cost)); }
function racketCost(){ return sumCost(state.rackets.map(r => r.cost)); }
function totalSpend(){ return fromCents(toCents(bookingCost()) + toCents(lessonCost()) + toCents(racketCost())); }
function skillProgress(id){
  const hist = [];
  const mine = state.skills.find(k => k.id === id);
  [...state.lessons].sort((a,b) => (a.date + (a.time||'')).localeCompare(b.date + (b.time||'')))
    .forEach(l => (l.skills || []).forEach(s => {
      if (s.skillId === id || (!s.skillId && mine && s.name === mine.name)) hist.push({date:l.date, level:num(s.level)});
    }));
  return {history:hist, max:hist.length ? Math.max(...hist.map(h => h.level)) : 0,
    latest:hist.length ? hist[hist.length-1].level : 0, count:hist.length};
}
function lessonTitle(l){
  const parts = [];
  if (l.kind) parts.push(l.kind);
  if (l.coach) parts.push(l.coach);
  return parts.length ? parts.join(' · ') : '训练记录';
}
function sparkline(hist){
  if (!hist.length) return '';
  const pts = hist.map((h,i) => {
    const x = hist.length === 1 ? 39 : 3 + i * (72 / (hist.length - 1));
    const y = 20 - (h.level / 5) * 16;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const last = hist[hist.length-1];
  const lx = hist.length === 1 ? 39 : 75, ly = 20 - (last.level/5)*16;
  return `<svg class="spark" viewBox="0 0 78 22" preserveAspectRatio="none" aria-hidden="true">
    <line x1="0" y1="20" x2="78" y2="20" stroke="#e0d8c1" stroke-width="1"/>
    ${hist.length > 1 ? `<polyline points="${pts}" fill="none" stroke="#1f6b43" stroke-width="1.6" stroke-linejoin="round"/>` : ''}
    <circle cx="${lx}" cy="${ly.toFixed(1)}" r="2.4" fill="#b18b3f"/>
  </svg>`;
}
function barItem(label, value, max, gold, display){
  const pct = max > 0 ? Math.max(2, Math.round(value / max * 100)) : 0;
  // 计数类显示整数；金额等小数最多两位，避免长浮点把数值列撑破
  const shown = display != null
    ? display
    : (Number.isInteger(value) ? value : Number(value).toLocaleString('zh-CN', {maximumFractionDigits:2}));
  return `<div class="bar-item"><span class="lbl" title="${esc(label)}">${esc(label)}</span>
    <span class="bar-track"><i class="${gold ? 'gold' : ''}" style="width:${pct}%"></i></span>
    <span class="num">${shown}</span></div>`;
}
function emptyBox(title, desc, btn){
  return `<div class="empty">
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.4">
      <circle cx="32" cy="32" r="21"/><path d="M17 18c9 7 9 21 0 28M47 18c-9 7-9 21 0 28" stroke-linecap="round"/>
    </svg><h4>${esc(title)}</h4><p>${esc(desc)}</p>${btn || ''}</div>`;
}

/* ---------------- Render: header, connection, overview ---------------- */
function renderHeader(){
  const hours = (totalMinutes()/60).toFixed(1);
  const practiced = state.skills.filter(s => skillProgress(s.id).count > 0).length;
  $('#heroStats').innerHTML = [
    [state.lessons.length, 'LESSONS'], [hours, 'HOURS'], [practiced, 'GROUPS'], [state.bookings.length, 'COURTS'],
  ].map(([v,l]) => `<div class="hero-stat"><b>${v}</b><span>${l}</span></div>`).join('');
}

function renderConnection(){
  const badge = $('#modeBadge');
  if (badge){
    badge.className = 'badge' + (online ? '' : ' err');
    badge.textContent = online ? '已连接 · PostgreSQL' : '未连接';
  }
  $('#footerStatus').textContent = online ? '所有记录实时读写 PostgreSQL' : '未连接数据库 · 请启动 Go 服务';
  const ver = $('#footerVersion');
  if (ver) ver.textContent = appVersion ? '· ' + appVersion : '';
  const banner = $('#connBanner');
  if (banner){
    banner.classList.toggle('hidden', online);
    $('#connBannerText').textContent = online ? '' :
      (lastError ? '连接数据库失败：' + lastError + '。请在项目目录执行 go run . 启动后端。' : '正在连接数据库…');
  }
  const box = $('#connectionBox');
  if (box){
    box.className = 'connection-box ' + (online ? 'ok' : 'err');
    box.innerHTML = online
      ? `<b>连接正常</b> · ${esc(dbInfo || 'PostgreSQL')}<br>${esc(countsText)}<br>课程、订场与动作全部直接读写数据库，浏览器不留副本。`
      : `<b>连接失败</b> · ${esc(lastError || '尚未连接')}<br>请在项目目录执行 <code>go run .</code> 启动后端；数据库连接已在后端配置好，页面无需设置。`;
  }
}

// scopePanelHTML 展示「家庭合计」：普通成员看不到别人的明细，只看得到合计数字。
function scopePanelHTML(){
  if (!summary || !me) return '';
  const t = summary.familyTotals || {};
  const mine = summary.mine || {};
  const isSuper = me.role === 'super';
  const label = summary.scopeLabel || summary.familyName || '';
  const members = summary.members ? ` · ${summary.members} 人` : '';
  const subtitle = isSuper
    ? `统计范围：${esc(label)}${members}`
    : `统计范围：${esc(me.familyName || '我的家庭')} 全部成员${members}`;
  const mineLine = isSuper
    ? `我本人录入：${num(mine.lessons)} 堂课 · ${num(mine.bookings)} 次订场 · ${num(mine.rackets)} 支球拍 · ${money(mine.spend)}`
    : `其中我的记录：${num(mine.lessons)} 堂课 · ${num(mine.bookings)} 次订场 · ${num(mine.rackets)} 支球拍 · ${money(mine.spend)}`;
  return `<div class="panel scope-panel">
    <div class="panel-head"><h3>家庭合计</h3><span class="badge ghost">${esc(label)}</span></div>
    <div class="scope-grid">
      <div><b>${num(t.lessons)}</b><span>课程</span></div>
      <div><b>${num(t.bookings)}</b><span>订场</span></div>
      <div><b>${num(t.rackets)}</b><span>球拍</span></div>
      <div class="wide"><b>${money(t.spend)}</b><span>家庭总花费</span></div>
    </div>
    <p class="hint" style="margin:10px 0 0">${subtitle}<br>${mineLine}</p>
  </div>`;
}

function renderOverview(){
  const practiced = state.skills.filter(s => skillProgress(s.id).count > 0).length;
  const mastered = state.skills.filter(s => skillProgress(s.id).max >= 4).length;
  const cost = bookingCost();
  const stats = [
    ['累计课程', state.lessons.length, '堂课', '练习时长 ' + (totalMinutes()/60).toFixed(1) + ' 小时'],
    ['累计花费', money(totalSpend()), '', '订场 ' + money(bookingCost()) + ' · 课程 ' + money(lessonCost()) + ' · 球拍 ' + money(racketCost())],
    ['订场次数', state.bookings.length, '次', '场地花费 ' + money(cost)],
    ['球拍装备', state.rackets.length, '支', '装备投入 ' + money(racketCost())],
  ];
  let h = `<div class="stat-grid">${stats.map(s => `<div class="stat-card">
      <div class="cap">${s[0]}</div><div class="val">${s[1]}<small>${s[2]}</small></div><div class="sub">${s[3]}</div>
    </div>`).join('')}</div>`;

  h += scopePanelHTML();

  if (!state.lessons.length && !state.bookings.length && !state.rackets.length){
    h += emptyBox(online ? '数据库里还没有记录' : '等待数据库连接',
      online ? '从第一堂课、第一次订场或第一支球拍开始，把这一季的网球都留在 PostgreSQL 里。' : '连上后端后，这里会显示你的课程、订场与球拍。',
      online ? `<button class="btn primary" data-act="new-lesson">＋ 记一堂课</button>` : '');
    $('#overviewBody').innerHTML = h;
    return;
  }
  const recent = sortedLessons().slice(0,5).map(l => `<div class="tl-item">
      <span class="tl-date">${fmtDate(l.date).slice(5)}</span>
      <span class="tl-text"><b>${esc(lessonTitle(l))}</b>
        <small>${(l.skills||[]).map(s => esc(s.name) + ' ' + levelLabel(s.level)).join(' ／ ') || '未记录动作'}</small></span>
    </div>`).join('') || '<p class="hint">还没有课程记录。</p>';
  const groupBars = state.skills.map(s => {
    const p = skillProgress(s.id);
    return barItem(s.name, p.max, 5, p.max >= 4);
  }).join('') || '<p class="hint">还没有技术大类，可在「技术大类进度」页添加。</p>';
  const topSkills = state.skills.map(s => ({s, p:skillProgress(s.id)})).filter(x => x.p.count > 0)
    .sort((a,b) => b.p.max - a.p.max || b.p.count - a.p.count).slice(0,6)
    .map(x => barItem(x.s.name + ' · ' + levelLabel(x.p.max), x.p.max, 5, x.p.max === 5)).join('')
    || '<p class="hint">课程里还没有记录动作掌握度。</p>';
  const typeCounts = COURT_TYPES.map(t => ({t, n:state.bookings.filter(b => b.type === t.id).length}));
  const typeMax = Math.max(1, ...typeCounts.map(x => x.n));
  const typeBars = typeCounts.map(x => barItem(x.t.label, x.n, typeMax, x.t.id === 'machine')).join('');
  const expenseMax = Math.max(bookingCost(), lessonCost(), racketCost(), 1);
  const expenseBars = [
    barItem('订场', bookingCost(), expenseMax, false, money(bookingCost())),
    barItem('私教 / 课程', lessonCost(), expenseMax, true, money(lessonCost())),
    barItem('球拍装备', racketCost(), expenseMax, false, money(racketCost())),
  ].join('');
  h += `<div class="two-col" style="margin-bottom:18px">
    <div class="panel"><div class="panel-head"><h3>最近的课</h3><span class="badge ghost">LATEST 5</span></div><div class="timeline">${recent}</div></div>
    <div class="panel"><div class="panel-head"><h3>技术大类掌握度</h3><span class="badge ghost">${state.skills.length} 类</span></div><div class="bar-list">${groupBars}</div></div>
  </div>
  <div class="two-col">
    <div class="panel"><div class="panel-head"><h3>进度领先的大类</h3></div><div class="bar-list">${topSkills}</div></div>
    <div class="panel"><div class="panel-head"><h3>场地类型</h3><span class="badge ghost">${state.bookings.length} 次</span></div>
      <div class="bar-list">${typeBars}</div><div class="divider"></div>
      <p class="hint" style="margin:0">订场花费 <b style="color:var(--grass-deep)">${money(bookingCost())}</b>，其中发球机场 ${state.bookings.filter(b => b.type === 'machine').length} 次。</p>
    </div>
  </div>
  <div class="panel" style="margin-top:18px">
    <div class="panel-head"><h3>花费构成</h3><span class="badge ghost">累计 ${money(totalSpend())}</span></div>
    <div class="bar-list">${expenseBars}</div>
    <div class="divider"></div>
    <p class="hint" style="margin:0">订场 <b style="color:var(--grass-deep)">${money(bookingCost())}</b>（${state.bookings.length} 次）· 私教 / 课程 <b style="color:var(--grass-deep)">${money(lessonCost())}</b>（${state.lessons.length} 堂）· 球拍装备 <b style="color:var(--grass-deep)">${money(racketCost())}</b>（${state.rackets.length} 支）。</p>
  </div>`;
  $('#overviewBody').innerHTML = h;
}

/* ---------------- Render: lessons ---------------- */
function renderLessons(){
  const q = filters.lesson.trim().toLowerCase();
  const list = sortedLessons().filter(l => {
    if (!q) return true;
    return [l.date, l.kind, l.coach, l.notes, l.nextFocus, ...(l.skills||[]).map(s => s.name + ' ' + s.note)]
      .join(' ').toLowerCase().includes(q);
  });
  $('#lessonCount').textContent = `共 ${list.length} / ${state.lessons.length} 堂`;
  if (!list.length){
    $('#lessonList').innerHTML = emptyBox(q ? '没有匹配的课程' : '还没有课程记录',
      q ? '换个关键词试试。' : '记下第一堂课：练了什么动作、练到哪一步、下次要改什么。',
      q ? '' : `<button class="btn primary" data-act="new-lesson">＋ 记一堂课</button>`);
    return;
  }
  $('#lessonList').innerHTML = list.map(l => {
    const d = dateParts(l.date);
    const bk = state.bookings.find(b => b.id === l.bookingId);
    const chips = (l.skills||[]).map(s => `<span class="chip"><b>${esc(s.name)}</b>${pips(s.level, true)}<span class="lv">${levelLabel(s.level)}</span></span>`).join('');
    let note = '';
    if (l.notes) note += `<div class="lesson-note">${esc(l.notes)}</div>`;
    if (l.nextFocus) note += `<div class="lesson-note" style="border-top:0;padding-top:2px"><strong>下次重点：</strong>${esc(l.nextFocus)}</div>`;
    return `<article class="lesson-card">
      <div class="date-block"><span class="md">${d.md}</span><span class="ym">${d.yyyy}</span><span class="wd">${d.wd} ${esc(l.time||'')}</span></div>
      <div class="lesson-body">
        <div class="lesson-top">
          <div style="min-width:0">
            <div class="lesson-no">LESSON No. ${String(state.lessons.length - state.lessons.indexOf(l)).padStart(3,'0')}</div>
            <div class="lesson-title">${esc(lessonTitle(l))}</div>
            <div class="lesson-meta">
              <span>${num(l.duration)} 分钟</span>
              ${num(l.cost) ? `<span class="lesson-fee">${money(l.cost)}</span>` : ''}
              ${bk ? `<span>${esc(bk.name)} · ${esc(typeOf(bk.type).label)}</span>` : ''}
              <span class="mood">状态 ${Array.from({length:5},(_,i)=>`<i class="${i < num(l.mood) ? 'on' : ''}"></i>`).join('')}</span>
            </div>
          </div>
          <div class="card-actions">
            <button class="icon-btn" title="编辑" data-act="edit-lesson" data-id="${l.id}">✎</button>
            <button class="icon-btn del" title="删除" data-act="del-lesson" data-id="${l.id}">×</button>
          </div>
        </div>
        ${chips ? `<div class="skill-chips">${chips}</div>` : ''}
        ${note}
      </div>
    </article>`;
  }).join('');
}

/* ---------------- Render: skills ---------------- */
function renderSkills(){
  const q = filters.skill.trim().toLowerCase();
  const groups = {};
  state.skills.forEach(s => { (groups[s.category] ||= []).push(s); });
  let shown = 0, html = '';
  Object.keys(groups).forEach(cat => {
    const items = groups[cat].filter(s => !q || s.name.toLowerCase().includes(q) || (s.note || '').toLowerCase().includes(q));
    if (!items.length) return;
    shown += items.length;
    html += `<div class="skill-group"><div class="group-head"><h3>${esc(cat)}</h3><span class="rule"></span><span class="cnt">${items.length} 项</span></div>
      <div class="skill-grid">${items.map(s => {
        const p = skillProgress(s.id);
        const idle = p.count === 0;
        return `<div class="skill-card${idle ? ' idle' : ''}">
          <div class="skill-top">
            <div><div class="skill-name">${esc(s.name)}</div>
              <div class="skill-sub">${idle ? '尚未在课程中记录' : `记录 ${p.count} 次 · 最近 ${levelLabel(p.latest)}`}</div></div>
            <div class="card-actions">
              <button class="icon-btn" title="编辑" data-act="edit-skill" data-id="${s.id}">✎</button>
              <button class="icon-btn del" title="删除" data-act="del-skill" data-id="${s.id}">×</button>
            </div>
          </div>
          <div class="progress-row"><span class="progress-track">${Array.from({length:5},(_,i)=>`<i class="${i < p.max ? 'on' : ''}"></i>`).join('')}</span>
            <span class="progress-label">${p.max ? p.max + ' · ' + levelLabel(p.max) : '未开始'}</span></div>
          <div class="skill-foot">${sparkline(p.history)}<span class="skill-empty">目标 ${num(s.target) || 5} · ${levelLabel(s.target || 5)}</span></div>
          ${s.note ? `<div class="skill-note">${esc(s.note)}</div>` : ''}
        </div>`;
      }).join('')}</div></div>`;
  });
  $('#skillCount').textContent = `共 ${shown} / ${state.skills.length} 项`;
  $('#skillGroups').innerHTML = html || emptyBox(q ? '没有匹配的大类' : '技术大类库是空的',
    q ? '换个关键词试试。' : '添加一个你想练的大类，之后在课程里给它打分。',
    q ? '' : `<button class="btn primary" data-act="new-skill">＋ 添加大类</button>`);
}

/* ---------------- Render: courts ---------------- */
function renderCourtFilter(){
  const counts = {all:state.bookings.length};
  COURT_TYPES.forEach(t => counts[t.id] = state.bookings.filter(b => b.type === t.id).length);
  const opts = [{id:'all', label:'全部'}, ...COURT_TYPES.map(t => ({id:t.id, label:t.label}))];
  $('#courtFilter').innerHTML = opts.map(o =>
    `<button data-act="filter-court" data-type="${o.id}" class="${filters.courtType === o.id ? 'active' : ''}">${o.label} ${counts[o.id]}</button>`).join('');
}
function renderCourts(){
  renderCourtFilter();
  const costs = COURT_TYPES.map(t => ({
    t, n:state.bookings.filter(b => b.type === t.id).length,
    spend:sumCost(state.bookings.filter(b => b.type === t.id && b.status !== 'cancelled').map(b => b.cost)),
  }));
  $('#courtStats').innerHTML = `<div class="court-summary">${costs.map(c => `<div class="court-type-stat">
      <span class="type-icon" style="color:${c.t.color}">${c.t.icon}</span>
      <span><b>${c.n}</b><span>${c.t.label} · ${money(c.spend)}</span></span></div>`).join('')}</div>`;
  const q = filters.court.trim().toLowerCase();
  const list = sortedBookings().filter(b =>
    (filters.courtType === 'all' || b.type === filters.courtType) &&
    (!q || [b.name, b.city, b.address, b.partners, b.notes, b.surface].join(' ').toLowerCase().includes(q)));
  $('#courtCount').textContent = `共 ${list.length} / ${state.bookings.length} 次`;
  if (!list.length){
    $('#courtList').innerHTML = emptyBox(q || filters.courtType !== 'all' ? '没有匹配的订场' : '还没有订场记录',
      '把订过的场地记下来：室内、室外还是发球机，地址与定位链接也一起留着。',
      `<button class="btn primary" data-act="new-booking">＋ 记一次订场</button>`);
    return;
  }
  $('#courtList').innerHTML = list.map(b => {
    const t = typeOf(b.type);
    const addr = [b.city, b.address].filter(Boolean).join(' · ');
    const linked = state.lessons.filter(l => l.bookingId === b.id).length;
    return `<article class="court-card" style="--type-color:${t.color}">
      <div>
        <div class="court-title">${esc(b.name)}
          <span class="type-tag" style="color:${t.color}">${t.icon} ${t.label}</span>
          <span class="status-tag">${statusLabel(b.status)}</span></div>
        <div class="court-meta">
          <span>${fmtDate(b.date)}</span>
          ${b.timeSlot ? `<span>${esc(b.timeSlot)}</span>` : ''}
          <span>${num(b.duration)} 分钟</span>
          ${b.surface ? `<span>${esc(b.surface)}</span>` : ''}
          ${linked ? `<span>关联 ${linked} 堂课</span>` : ''}
          ${b.partners ? `<span>同行：${esc(b.partners)}</span>` : ''}
        </div>
        ${addr ? `<div class="court-addr"><span class="pin">⌖</span>${esc(addr)}
          ${b.mapUrl ? `<a class="map-link" href="${esc(b.mapUrl)}" target="_blank" rel="noopener noreferrer">打开定位 ↗</a>` : ''}</div>` : ''}
        ${!addr && b.mapUrl ? `<div class="court-addr"><span class="pin">⌖</span><a class="map-link" href="${esc(b.mapUrl)}" target="_blank" rel="noopener noreferrer">打开球场定位 ↗</a></div>` : ''}
        ${b.notes ? `<div class="court-notes">${esc(b.notes)}</div>` : ''}
      </div>
      <div class="court-side">
        <div class="court-cost">${money(b.cost)}</div>
        <div class="card-actions">
          <button class="icon-btn" title="编辑" data-act="edit-booking" data-id="${b.id}">✎</button>
          <button class="icon-btn del" title="删除" data-act="del-booking" data-id="${b.id}">×</button>
        </div>
      </div>
    </article>`;
  }).join('');
}

/* ---------------- Render: rackets & expenses ---------------- */
function renderRackets(){
  const total = racketCost();
  $('#expenseSummary').innerHTML = `<div class="court-summary">
    <div class="court-type-stat"><span class="type-icon" style="color:#2e7a4f">⌁</span>
      <span><b>${money(bookingCost())}</b><span>订场花费 · ${state.bookings.length} 次</span></span></div>
    <div class="court-type-stat"><span class="type-icon" style="color:#4a2b4f">✎</span>
      <span><b>${money(lessonCost())}</b><span>课程花费 · ${state.lessons.length} 堂</span></span></div>
    <div class="court-type-stat"><span class="type-icon" style="color:#b18b3f">◎</span>
      <span><b>${money(total)}</b><span>球拍投入 · ${state.rackets.length} 支</span></span></div>
    <div class="court-type-stat" style="border-color:var(--gold);background:#fbf7e9"><span class="type-icon" style="color:var(--gold)">∑</span>
      <span><b style="color:var(--gold)">${money(totalSpend())}</b><span>累计总花费</span></span></div>
  </div>`;

  const q = filters.racket.trim().toLowerCase();
  const list = [...state.rackets].sort((a,b) => (b.buyDate||'').localeCompare(a.buyDate||''))
    .filter(r => !q || [r.brand, r.model, r.shop, r.notes, r.strings].join(' ').toLowerCase().includes(q));
  $('#racketCount').textContent = `共 ${list.length} / ${state.rackets.length} 支`;
  if (!list.length){
    $('#racketList').innerHTML = emptyBox(q ? '没有匹配的球拍' : '还没有球拍记录',
      q ? '换个关键词试试。' : '记下买过的球拍、价格与渠道，花费会自动计入总统计。',
      q ? '' : `<button class="btn primary" data-act="new-racket">＋ 记一支球拍</button>`);
    return;
  }
  $('#racketList').innerHTML = list.map(r => `<article class="court-card" style="--type-color:#b18b3f">
    <div>
      <div class="court-title">${esc([r.brand, r.model].filter(Boolean).join(' ') || '未命名球拍')}</div>
      <div class="court-meta">
        <span>购入 ${fmtDate(r.buyDate)}</span>
        ${r.shop ? `<span>渠道：${esc(r.shop)}</span>` : ''}
        ${r.strings ? `<span>线：${esc(r.strings)}</span>` : ''}
      </div>
      ${r.notes ? `<div class="court-notes">${esc(r.notes)}</div>` : ''}
    </div>
    <div class="court-side">
      <div class="court-cost">${money(r.cost)}</div>
      <div class="card-actions">
        <button class="icon-btn" title="编辑" data-act="edit-racket" data-id="${r.id}">✎</button>
        <button class="icon-btn del" title="删除" data-act="del-racket" data-id="${r.id}">×</button>
      </div>
    </div>
  </article>`).join('');
}

/* ---------------- Render: class hours (per coach) ---------------- */
function hoursCardHTML(acc, mine){
  if (!acc) return '';
  const total = num(acc.totalHours), used = num(acc.usedHours), left = num(acc.remainingHours);
  const pct = total > 0 ? Math.min(100, Math.round(used / total * 100)) : 0;
  const over = used > total;
  const leftCls = over ? 'over' : (left <= 2 ? 'low' : 'ok');
  const leftLabel = over ? '已超出' : '还能上';
  const leftVal = over ? fmtHours(used - total) + ' 小时' : fmtHours(left) + ' 小时';
  const est = !over && lessonsLeft(acc) ? `按每堂 ${fmtHours(used/acc.lessonCount)} 小时估算，约还能上 ${lessonsLeft(acc)} 节课` : '';
  const who = mine ? '' : `<span class="hours-owner">${esc(acc.displayName || '家庭成员')}</span>`;
  return `<div class="hours-card${mine ? ' mine' : ''}">
    <div class="hours-top">
      <div>
        <div class="hours-name">🏸 ${esc(acc.coach || '未命名教练')}${who}${mine ? ' <span class="hours-self">我的</span>' : ''}</div>
        <div class="hours-sub">${acc.lessonCount ? `已上 ${acc.lessonCount} 堂课 · 累计消耗 ${fmtHours(used)} 小时` : '还没有计入学时的课程'}${acc.note ? ' · ' + esc(acc.note) : ''}</div>
      </div>
      <div class="hours-remain ${leftCls}">
        <span>${leftLabel}</span><b>${leftVal}</b>
      </div>
    </div>
    <div class="hours-track"><i style="width:${pct}%"></i></div>
    <div class="hours-figures">
      <span>购买总学时 <b>${fmtHours(total)} h</b></span>
      <span>已消耗 <b>${fmtHours(used)} h</b></span>
      <span>剩余 <b>${fmtHours(left)} h</b></span>
    </div>
    ${est ? `<p class="hours-est">${est}</p>` : ''}
    <div class="card-actions hours-edit">
      <button class="btn tiny" data-act="edit-hours" data-id="${esc(acc.id)}">编辑</button>
      <button class="btn tiny danger" data-act="del-hours" data-id="${esc(acc.id)}">删除</button>
    </div>
  </div>`;
}
function renderHours(){
  const box = $('#hoursBody');
  if (!box) return;
  const h = state.hours || {};
  const mine = Array.isArray(h.mine) ? h.mine : [];
  const isSuperUser = isSuper();
  let html = '';
  if (mine.length){
    html += `<div class="hours-family-head"><h3>我的教练学时</h3><span class="badge ghost">${mine.length} 个教练</span></div>`;
    html += mine.map(a => hoursCardHTML(a, true)).join('');
  } else {
    html += emptyBox('还没有教练学时账户', '点右上角「添加教练学时」，按教练建立账户并填写购买的总学时。',
      `<button class="btn primary" data-act="edit-hours" data-id="">＋ 添加教练学时</button>`);
  }
  // 超管可查看/代管当前范围内其他成员的账户
  if (isSuperUser){
    const others = (h.family || []).filter(a => a.userId !== me.id);
    if (others.length){
      html += `<div class="hours-family-head"><h3>家庭成员学时</h3><span class="badge ghost">${others.length} 个账户</span></div>`;
      html += others.map(a => hoursCardHTML(a, false)).join('');
    }
  }
  html += `<p class="hint" style="margin:16px 0 0">一个教练一个学时账户，按该教练名下的课程时长自动扣减；体验课始终不扣，自主练习等可在记课时取消「计入学时」勾选。修改总学时会立即重算剩余。</p>`;
  box.innerHTML = html;
}

/* ---------------- Render: data ---------------- */
function renderData(){
  if (!isSuper()) return;   // 普通成员没有这个页面
  $('#dataStats').innerHTML = [
    ['课程', state.lessons.length], ['订场', state.bookings.length],
    ['球拍', state.rackets.length], ['大类', state.skills.length],
  ].map(([k,v]) => `<div class="mini-stat"><b>${v}</b><span>${k}</span></div>`).join('');
  renderAdminPanel();
}

// 家庭与成员：超级管理员不属于任何家庭，这里是他的管理台
function renderAdminPanel(){
  const box = $('#adminPanel');
  if (!box) return;
  if (!isSuper()){ box.innerHTML = ''; return; }
  box.innerHTML = `<div class="panel">
    <div class="panel-head"><h3>家庭与成员</h3><button class="btn tiny" data-act="new-family">＋ 新建家庭</button></div>
    <div class="family-list">
      ${families.length ? families.map(f => `<div class="family-row">
        <div class="family-main">
          <b>${esc(f.name)}</b>
          <span class="family-meta">${f.members || 0} 位成员</span>
        </div>
        <div class="family-ops">
          <button class="btn tiny" data-act="new-member" data-family="${esc(f.id)}">＋ 添加成员</button>
          <button class="btn tiny" data-act="view-members" data-family="${esc(f.id)}" data-name="${esc(f.name)}">查看成员</button>
          <button class="btn tiny danger" data-act="del-family" data-id="${esc(f.id)}" data-name="${esc(f.name)}">删除</button>
        </div>
      </div>`).join('') : '<p class="hint" style="margin:0">还没有家庭，先新建一个家庭，再往里添加成员。</p>'}
    </div>
    <p class="hint" style="margin:10px 0 12px">超级管理员不属于任何家庭，默认看到全部家庭的明细；在上方下拉里选中某个家庭可以只看那一家。普通成员登录后只能看到自己的记录与所在家庭的合计花费。</p>
    <div class="btn-row">
      <button class="btn tiny" data-act="change-password">修改我的密码</button>
    </div>
  </div>`;
}

function openPasswordForm(){
  const body = `<div class="form-grid">
      ${fInput('当前密码','oldPassword','',{type:'password',required:true})}
      ${fInput('新密码','newPassword','',{type:'password',required:true,placeholder:'至少 6 位'})}
    </div>
    <p class="hint">改完密码后，其他设备上的登录会失效，当前页面不受影响。</p>`;
  openModal('修改密码','CHANGE PASSWORD', body,
    `<button type="button" class="btn" data-act="close-modal">取消</button><button type="submit" class="btn primary">保存</button>`);
  $('#activeForm').dataset.kind = 'password';
}

function openFamilyForm(){
  const body = `<div class="form-grid">
      ${fInput('家庭名称','name','',{required:true,placeholder:'如：李家 / 王家'})}
    </div>
    <p class="hint">家庭是最高一层：一个家庭下可以有多个成员，家庭合计会统计全家花费。</p>`;
  openModal('新建家庭','NEW FAMILY', body,
    `<button type="button" class="btn" data-act="close-modal">取消</button><button type="submit" class="btn primary">创建家庭</button>`);
  $('#activeForm').dataset.kind = 'family';
}

function openMemberForm(familyId){
  const opts = families.map(f => ({v:f.id, t:f.name}));
  const body = `<div class="form-grid">
      ${fSelect('所属家庭','familyId', familyId || (families[0] && families[0].id) || '', opts)}
      ${fInput('用户名','username','',{required:true,placeholder:'登录用，字母或数字'})}
      ${fInput('显示名称','displayName','',{placeholder:'如：小明'})}
      ${fInput('初始密码','password','',{type:'password',required:true,placeholder:'至少 6 位'})}
    </div>
    <p class="hint">成员登录后只能看到自己的记录；家庭合计仍会把该成员的消费算进去。</p>`;
  openModal('添加家庭成员','NEW MEMBER', body,
    `<button type="button" class="btn" data-act="close-modal">取消</button><button type="submit" class="btn primary">创建账号</button>`);
  $('#activeForm').dataset.kind = 'member';
}

async function viewMembers(familyId, familyName){
  try {
    const list = await apiFetch('/users?familyId=' + encodeURIComponent(familyId));
    const rows = list.length
      ? list.map(u => `<div class="member-row">
          <span><b>${esc(u.displayName || u.username)}</b> <code>${esc(u.username)}</code></span>
          <span class="member-role">${u.role === 'super' ? '超级管理员' : '成员'}</span>
        </div>`).join('')
      : '<p class="hint" style="margin:0">这个家庭还没有成员。</p>';
    const body = `<div class="member-list">${rows}</div>
      <p class="hint">成员账号由超级管理员创建，密码需要线下告知本人。</p>`;
    openModal(`${familyName} · 成员`,'MEMBERS', body,
      `<button type="button" class="btn" data-act="close-modal">关闭</button>`);
  } catch(err){
    toast('读取成员失败：' + err.message);
  }
}
function renderAll(){
  renderNavUser(); renderHeader(); renderConnection(); renderOverview();
  renderLessons(); renderSkills(); renderCourts(); renderRackets(); renderHours(); renderData();
}
function showView(v){
  if (!VIEWS.includes(v)) v = 'overview';
  // 「数据与连接」是超管专属，普通成员即便手动改 hash 也不会进入
  if (v === 'data' && !isSuper()) v = 'overview';
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === v));
  $$('.view').forEach(x => x.classList.toggle('hidden', x.id !== 'view-' + v));
  try { if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v); } catch(e){}
  if (v === 'data') testConnection(true);
  window.scrollTo({top:0, behavior:'smooth'});
}

/* ---------------- Modal ---------------- */
function openModal(title, eyebrow, body, foot){
  $('#modalBox').innerHTML = `<div class="modal-head"><div><p class="eyebrow dark">${esc(eyebrow)}</p><h3>${esc(title)}</h3></div>
      <button class="close-x" data-act="close-modal" aria-label="关闭">×</button></div>
    <form id="activeForm"><div class="modal-body">${body}</div>
      <div class="modal-foot">${foot || '<button type="button" class="btn" data-act="close-modal">取消</button><button type="submit" class="btn primary">保存</button>'}</div>
    </form>`;
  $('#modalRoot').classList.remove('hidden');
  document.body.classList.add('modal-open');
}
function closeModal(){
  $('#modalRoot').classList.add('hidden');
  document.body.classList.remove('modal-open');
  $('#modalBox').innerHTML = '';
}
function fInput(label, name, value, opts={}){
  const {type='text', placeholder='', required=false, full=false, step, min} = opts;
  return `<div class="f${full ? ' full' : ''}"><label>${esc(label)}${required ? ' <span class="req">*</span>' : ''}</label>
    <input class="input" type="${type}" name="${name}" value="${esc(value ?? '')}" placeholder="${esc(placeholder)}"
      ${required ? 'required' : ''} ${step ? `step="${step}"` : ''} ${min !== undefined ? `min="${min}"` : ''}></div>`;
}
function fSelect(label, name, value, options, opts={}){
  return `<div class="f${opts.full ? ' full' : ''}"><label>${esc(label)}</label><select class="input" name="${name}">
    ${options.map(o => { const v = typeof o === 'string' ? o : o.v, t = typeof o === 'string' ? o : o.t;
      return `<option value="${esc(v)}" ${String(value) === String(v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}
  </select></div>`;
}
function fArea(label, name, value, placeholder, full=true){
  return `<div class="f${full ? ' full' : ''}"><label>${esc(label)}</label>
    <textarea class="input" name="${name}" placeholder="${esc(placeholder || '')}">${esc(value ?? '')}</textarea></div>`;
}
function skillRowHTML(row){
  const opts = state.skills.map(s => `<option value="${s.id}" ${row && row.skillId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  return `<div class="skill-row" data-row>
    <select class="input" name="skill_id[]">${opts}</select>
    <select class="input" name="skill_level[]">${levelOptions(row ? row.level : 2)}</select>
    <input class="input" name="skill_note[]" placeholder="这个大类的心得" value="${esc(row ? row.note : '')}">
    <button type="button" class="row-del" data-act="del-skill-row" title="移除">×</button>
  </div>`;
}

/* ---------------- Forms ---------------- */
function splitSlot(s){
  const m = String(s || '').match(/(\d{1,2}:\d{2})\s*[-–—~至]\s*(\d{1,2}:\d{2})/);
  const pad = v => v.length === 4 ? '0' + v : v;
  return m ? [pad(m[1]), pad(m[2])] : ['', ''];
}
function recentVenues(){
  const seen = new Set(), out = [];
  [...state.bookings].sort((a,b) => (b.date||'').localeCompare(a.date||'')).forEach(b => {
    const n = (b.name || '').trim();
    if (n && !seen.has(n)) { seen.add(n); out.push({name:n, date:b.date}); }
  });
  return out;
}
function openLessonForm(id){
  const l = id ? state.lessons.find(x => x.id === id) : null;
  const l2 = l || {date:todayStr(), time:'', kind:'私教课', coach:'', duration:60, cost:0, bookingId:'', mood:3, notes:'', nextFocus:'', skills:[], countHours:true};
  const countHours = l2.countHours !== false; // 老记录默认计入学时
  const bookingOpts = [{v:'', t:'不关联订场'}, ...sortedBookings().map(b => ({v:b.id, t:`${fmtDate(b.date)} · ${b.name}`}))];
  const body = `<div class="form-grid">
      ${fInput('上课日期','date',l2.date,{type:'date',required:true})}
      ${fInput('开始时间','time',l2.time,{type:'time'})}
      ${fSelect('课程类型','kind',l2.kind,LESSON_KINDS)}
      ${fInput('教练 / 同伴','coach',l2.coach,{placeholder:'如：王教练'})}
      ${fInput('时长（分钟）','duration',l2.duration,{type:'number',min:0})}
      ${fInput('课程费用（元）','cost',l2.cost,{type:'number',min:0,step:'0.01',placeholder:'私教课费用，自练填 0'})}
      ${fSelect('关联订场','bookingId',l2.bookingId,bookingOpts)}
      <div class="f full"><label>学时扣减</label>
        <label class="check-line"><input type="checkbox" name="countHours" id="countHoursBox" ${countHours && l2.kind !== '体验课' ? 'checked' : ''}>
          <span>计入报班学时（按本课时长扣减对应教练的学时；体验课与自主练习不扣）</span></label></div>
    </div>
    <div class="form-section"><span>本次练习的技术大类与掌握度</span>
      <button type="button" class="btn tiny" data-act="add-skill-row">＋ 添加大类</button></div>
    <div id="skillRows">${(l2.skills||[]).map(skillRowHTML).join('')}</div>
    <p class="hint">掌握度：初识 → 分解 → 连贯 → 对抗 → 实战。同一个大类可在不同课程里反复打分，进度取历史最高。</p>
    <div class="form-section"><span>课堂小结</span></div>
    <div class="form-grid">
      <div class="f full"><label>今天的整体状态</label>
        <div class="mood-picker">${Array.from({length:5},(_,i)=>`<button type="button" data-act="mood" data-v="${i+1}" class="${i < num(l2.mood) ? 'on' : ''}">${i+1}</button>`).join('')}
          <span id="moodText">${num(l2.mood)} / 5</span></div>
        <input type="hidden" name="mood" id="moodInput" value="${num(l2.mood)}"></div>
      ${fArea('课堂笔记','notes',l2.notes,'今天练了什么、哪里卡住了、教练提了什么要点…')}
      ${fArea('下次重点','nextFocus',l2.nextFocus,'下堂课最想解决的一件事')}
    </div>`;
  openModal(l ? '编辑课程记录' : '记一堂课', l ? 'EDIT LESSON' : 'NEW LESSON', body,
    `<button type="button" class="btn" data-act="close-modal">取消</button><button type="submit" class="btn primary">${l ? '保存修改' : '记下这堂课'}</button>`);
  $('#activeForm').dataset.kind = 'lesson';
  $('#activeForm').dataset.id = id || '';
  // 编辑体验课时初始化勾选框为禁用未选
  if (l2.kind === '体验课'){
    const cb = $('#countHoursBox');
    if (cb){ cb.checked = false; cb.disabled = true; cb.closest('.check-line').style.opacity = '.55'; }
  }
  if (!(l2.skills||[]).length) addSkillRow();
}
function addSkillRow(){
  const box = $('#skillRows');
  if (!box) return;
  box.insertAdjacentHTML('beforeend', skillRowHTML(null));
}
function openBookingForm(id){
  const b = id ? state.bookings.find(x => x.id === id) : null;
  const b2 = b || {date:todayStr(), name:'', type:'outdoor', surface:'硬地', city:'', address:'', mapUrl:'', timeSlot:'', duration:60, cost:0, status:'done', partners:'', notes:''};
  const radios = COURT_TYPES.map(t => `<label class="radio-card ${b2.type === t.id ? 'checked' : ''}">
      <input type="radio" name="type" value="${t.id}" ${b2.type === t.id ? 'checked' : ''}>
      <span class="ic">${t.icon}</span>${t.label}</label>`).join('');
  const [slotStart, slotEnd] = splitSlot(b2.timeSlot);
  const venues = recentVenues();
  const venueField = `<div class="combo">
      <input class="input" name="name" value="${esc(b2.name)}" placeholder="如：体育中心 3 号场" required autocomplete="off">
      <button type="button" class="combo-btn" data-act="venue-toggle" title="从历史场地中选择">▾</button>
      <div class="combo-list hidden" id="venueCombo">
        ${venues.length ? venues.map(v => `<button type="button" class="combo-item" data-act="venue-pick" data-name="${esc(v.name)}">
            <span class="combo-name">${esc(v.name)}</span><span class="combo-date">${fmtDate(v.date)}</span></button>`).join('')
          : '<div class="combo-empty">还没有历史场地，直接输入即可</div>'}
      </div>
    </div>`;
  const body = `<div class="form-grid">
      ${fInput('打球日期','date',b2.date,{type:'date',required:true})}
      <div class="f"><label>场地名称 <span class="req">*</span></label>${venueField}</div>
    </div>
    <div class="form-section"><span>场地分类</span></div>
    <div class="radio-cards" id="typeCards">${radios}</div>
    <div class="form-grid" style="margin-top:14px">
      ${fSelect('场地材质','surface',b2.surface,SURFACES)}
      ${fSelect('状态','status',b2.status,BOOKING_STATUS.map(s => ({v:s.id,t:s.label})))}
      ${fInput('城市 / 区域','city',b2.city,{placeholder:'如：珠海 · 香洲'})}
      ${fInput('详细地址','address',b2.address,{placeholder:'街道、门牌、场馆楼层'})}
      ${fInput('球场定位链接','mapUrl',b2.mapUrl,{full:true,placeholder:'粘贴地图分享链接，例如 https://…'})}
      <p class="hint" style="grid-column:1/-1;margin:-6px 0 0">定位链接可粘贴你在地图 App 里复制的分享地址，列表里点「打开定位 ↗」即可跳转。</p>
      <div class="f"><label>时段</label>
        <div class="time-range">
          <input class="input" type="time" name="timeStart" value="${slotStart}" step="300">
          <span class="time-sep">–</span>
          <input class="input" type="time" name="timeEnd" value="${slotEnd}" step="300">
        </div>
      </div>
      ${fInput('时长（分钟）','duration',b2.duration,{type:'number',min:0})}
      ${fInput('费用（元）','cost',b2.cost,{type:'number',min:0,step:'0.01'})}
      ${fInput('同行 / 约球对象','partners',b2.partners,{placeholder:'选填'})}
      ${fArea('备注','notes',b2.notes,'灯光、风向、场地状况、订场渠道…')}
    </div>`;
  openModal(b ? '编辑订场记录' : '记一次订场', b ? 'EDIT BOOKING' : 'NEW BOOKING', body,
    `<button type="button" class="btn" data-act="close-modal">取消</button><button type="submit" class="btn primary">${b ? '保存修改' : '记下这次订场'}</button>`);
  $('#activeForm').dataset.kind = 'booking';
  $('#activeForm').dataset.id = id || '';
}
function openSkillForm(id){
  const s = id ? state.skills.find(x => x.id === id) : null;
  const s2 = s || {name:'', category:'', target:5, note:''};
  const cats = [...new Set(state.skills.map(x => x.category))];
  const body = `<div class="form-grid">
      ${fInput('大类名称','name',s2.name,{required:true,placeholder:'如：正手 / 发球 / 步伐与移动'})}
      ${fSelect('目标掌握度','target',s2.target,LEVELS.map(l => ({v:l.v,t:l.label})))}
      <input type="hidden" name="category" value="${esc(s2.category || '技术大类')}">
      ${fArea('要点 / 备注','note',s2.note,'这个大类下重点练什么、教练强调的要点…')}
    </div>
    <p class="hint">课程里只选大类，具体技术点可以写在大类备注或课堂笔记里。已记录的大类名称以快照保存，改名不会丢历史。</p>`;
  openModal(s ? '编辑技术大类' : '添加技术大类', s ? 'EDIT GROUP' : 'NEW GROUP', body,
    `<button type="button" class="btn" data-act="close-modal">取消</button><button type="submit" class="btn primary">${s ? '保存修改' : '添加动作'}</button>`);
  $('#activeForm').dataset.kind = 'skill';
  $('#activeForm').dataset.id = id || '';
  if (cats.length){
    const dl = document.createElement('datalist'); dl.id = 'catList';
    dl.innerHTML = cats.map(c => `<option value="${esc(c)}"></option>`).join('');
    $('#modalBox').appendChild(dl);
    $('#activeForm [name="category"]').setAttribute('list','catList');
  }
}

function openRacketForm(id){
  const r = id ? state.rackets.find(x => x.id === id) : null;
  const r2 = r || {buyDate:todayStr(), brand:'', model:'', cost:0, shop:'', strings:'', notes:''};
  const body = `<div class="form-grid">
      ${fInput('购买日期','buyDate',r2.buyDate,{type:'date',required:true})}
      ${fInput('价格（元）','cost',r2.cost,{type:'number',min:0,step:'0.01',required:true})}
      ${fInput('品牌','brand',r2.brand,{placeholder:'如：Yonex / Wilson / Head'})}
      ${fInput('型号','model',r2.model,{placeholder:'如：VCORE 100'})}
      ${fInput('购买渠道','shop',r2.shop,{placeholder:'如：京东自营 / 线下球拍店'})}
      ${fInput('穿线 / 磅数','strings',r2.strings,{placeholder:'如：58 磅'})}
      ${fArea('备注','notes',r2.notes,'手感、适配打法、使用感受…')}
    </div>
    <p class="hint">价格会累加到总览与各页的「累计总花费」中。</p>`;
  openModal(r ? '编辑球拍记录' : '记一支球拍', r ? 'EDIT RACKET' : 'NEW RACKET', body,
    `<button type="button" class="btn" data-act="close-modal">取消</button><button type="submit" class="btn primary">${r ? '保存修改' : '记下这支球拍'}</button>`);
  $('#activeForm').dataset.kind = 'racket';
  $('#activeForm').dataset.id = id || '';
}

function knownCoaches(){
  const set = new Set();
  state.lessons.forEach(l => { const c = (l.coach || '').trim(); if (c && c !== '自主') set.add(c); });
  state.hours && (state.hours.family || []).forEach(a => { if (a.coach) set.add(a.coach); });
  return [...set];
}
function openHoursForm(id){
  const h = state.hours || {};
  const all = (h.family || []).concat(h.mine || []);
  let acc = id ? all.find(a => a.id === id) : null;
  // 超管从「家庭成员学时」进入编辑时，id 属于别人；普通成员编辑的一定是自己的
  acc = acc || {};
  const coachOpts = knownCoaches();
  const coachField = coachOpts.length
    ? `<div class="combo"><input class="input" name="coach" value="${esc(acc.coach || '')}" placeholder="如：王教练" required autocomplete="off" list="coachList">
        <datalist id="coachList">${coachOpts.map(c => `<option value="${esc(c)}"></option>`).join('')}</datalist></div>`
    : fInput('教练','coach',acc.coach,{required:true,placeholder:'如：王教练'});
  const body = `<div class="form-grid">
      <div class="f"><label>教练 <span class="req">*</span></label>${coachField}</div>
      ${fInput('购买总学时（小时）','totalHours', acc.totalHours != null ? acc.totalHours : 0,
        {type:'number',min:0,step:'0.5',required:true,placeholder:'如：20 表示买了 20 小时'})}
      ${fArea('备注','note',acc.note,'如：2026 春季 20 节课包、有效期等')}
    </div>
    <p class="hint">一个教练对应一个学时账户。记课时按该教练名下的课程时长自动扣减；体验课始终不扣。当前已消耗 <b>${fmtHours(acc.usedHours)}</b> 小时，剩余 <b>${fmtHours(acc.remainingHours)}</b> 小时。</p>`;
  openModal(id ? '编辑教练学时' : '添加教练学时', 'CLASS HOURS', body,
    `<button type="button" class="btn" data-act="close-modal">取消</button><button type="submit" class="btn primary">保存</button>`);
  $('#activeForm').dataset.kind = 'hours';
  $('#activeForm').dataset.id = id || '';
  $('#activeForm').dataset.userId = acc.userId || '';
}

/* ---------------- Form submit -> API ---------------- */
async function handleSubmit(e){
  const form = e.target;
  if (form.id !== 'activeForm' || submitting) return;
  e.preventDefault();
  const fd = new FormData(form);
  const g = k => String(fd.get(k) ?? '').trim();
  const kind = form.dataset.kind, id = form.dataset.id;
  let rec, resource, okMsg;

  // 家庭 / 成员账号 / 密码 / 学时不走记录接口，直接调管理接口
  if (kind === 'family' || kind === 'member' || kind === 'password' || kind === 'hours'){
    submitting = true;
    try {
      if (kind === 'hours'){
        await apiFetch('/hours', {method:'POST', body:JSON.stringify({
          id:form.dataset.id || '', userId:form.dataset.userId || '',
          coach:g('coach'), totalHours:num(g('totalHours')), note:g('note'),
        })});
        await refresh(true);
        closeModal();
        toast('教练学时已保存');
      } else if (kind === 'family'){
        await apiFetch('/families', {method:'POST', body:JSON.stringify({name:g('name')})});
        await refresh(true);
        closeModal();
        toast('家庭已创建');
      } else if (kind === 'member'){
        await apiFetch('/users', {method:'POST', body:JSON.stringify({
          familyId:g('familyId'), username:g('username'),
          displayName:g('displayName'), password:g('password'),
        })});
        await refresh(true);
        closeModal();
        toast('成员账号已创建');
      } else {
        await apiFetch('/auth/password', {method:'POST', body:JSON.stringify({
          oldPassword:g('oldPassword'), newPassword:g('newPassword'),
        })});
        closeModal();
        toast('密码已更新');
      }
    } catch(err){
      toast('操作失败：' + err.message);
    } finally { submitting = false; }
    return;
  }

  if (kind === 'lesson'){
    const rows = $$('#skillRows [data-row]').map(r => {
      const sel = r.querySelector('[name="skill_id[]"]');
      const sk = state.skills.find(s => s.id === sel.value);
      return {skillId:sel.value, name:sk ? sk.name : '', level:num(r.querySelector('[name="skill_level[]"]').value), note:r.querySelector('[name="skill_note[]"]').value.trim()};
    }).filter(r => r.name);
    rec = {id:id || uid(), date:g('date'), time:g('time'), kind:g('kind'), coach:g('coach'),
      duration:num(g('duration')), cost:num(g('cost')), bookingId:g('bookingId'), mood:num(g('mood')) || 3,
      notes:g('notes'), nextFocus:g('nextFocus'), skills:rows,
      countHours:!!form.querySelector('[name="countHours"]').checked, createdAt:new Date().toISOString()};
    resource = 'lessons'; okMsg = id ? '课程记录已更新' : '这堂课已写入数据库';
  } else if (kind === 'booking'){
    const tsA = g('timeStart'), tsB = g('timeEnd');
    rec = {id:id || uid(), date:g('date'), name:g('name'), type:g('type') || 'other', surface:g('surface'),
      city:g('city'), address:g('address'), mapUrl:g('mapUrl'),
      timeSlot: tsA && tsB ? `${tsA}-${tsB}` : (tsA || tsB || ''),
      duration:num(g('duration')), cost:num(g('cost')), status:g('status') || 'done',
      partners:g('partners'), notes:g('notes'), createdAt:new Date().toISOString()};
    if (!rec.name){ toast('请填写场地名称'); return; }
    resource = 'bookings'; okMsg = id ? '订场记录已更新' : '订场已写入数据库';
  } else if (kind === 'racket'){
    rec = {id:id || uid(), buyDate:g('buyDate'), brand:g('brand'), model:g('model'),
      cost:num(g('cost')), shop:g('shop'), strings:g('strings'), notes:g('notes'),
      createdAt:new Date().toISOString()};
    resource = 'rackets'; okMsg = id ? '球拍记录已更新' : '球拍已写入数据库';
  } else {
    rec = {id:id || uid(), name:g('name'), category:g('category') || '自定义动作', target:num(g('target')) || 5, note:g('note'), order:state.skills.length};
    if (!rec.name){ toast('请填写动作名称'); return; }
    resource = 'skills'; okMsg = id ? '动作已更新' : '动作已添加';
  }

  submitting = true;
  const ok = await commit(() => writeRecord(resource, rec, id), okMsg);
  submitting = false;
  if (ok) closeModal();
}

/* ---------------- Backup (file only, never browser storage) ---------------- */
function exportJSON(){
  const blob = new Blob([JSON.stringify(state, null, 2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = '网球课记-备份-' + todayStr() + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('已导出数据库内容');
}
async function importJSON(file){
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const d = JSON.parse(reader.result);
      if (!d || !Array.isArray(d.lessons) || !Array.isArray(d.bookings) || !Array.isArray(d.skills)) throw new Error('文件格式不正确');
      if (!confirm('导入会用文件内容覆盖数据库中的全部记录，确定继续吗？')) return;
      await commit(() => replaceState(normalize(d)), '导入成功，已写入数据库');
    } catch(err){ toast('导入失败：' + err.message); }
  };
  reader.readAsText(file);
}

/* ---------------- Events ---------------- */
document.addEventListener('click', async e => {
  if (!e.target.closest('.combo')) { const l = $('#venueCombo'); if (l) l.classList.add('hidden'); }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  switch(act){
    case 'tab': showView(el.dataset.view); break;
    case 'new-lesson': openLessonForm(); break;
    case 'edit-lesson': openLessonForm(id); break;
    case 'new-booking': openBookingForm(); break;
    case 'edit-booking': openBookingForm(id); break;
    case 'venue-toggle': {
      const l = $('#venueCombo');
      if (l) l.classList.toggle('hidden');
      break;
    }
    case 'venue-pick': {
      const inp = $('#activeForm [name="name"]');
      if (inp){ inp.value = el.dataset.name || ''; inp.focus(); }
      const l = $('#venueCombo');
      if (l) l.classList.add('hidden');
      break;
    }
    case 'new-skill': openSkillForm(); break;
    case 'edit-skill': openSkillForm(id); break;
    case 'new-racket': openRacketForm(); break;
    case 'edit-racket': openRacketForm(id); break;
    case 'edit-hours': openHoursForm(el.dataset.id || ''); break;
    case 'del-hours':
      if (confirm('确定删除这个教练的学时账户吗？已上的课程记录不受影响。'))
        await commit(() => apiFetch('/hours?id=' + encodeURIComponent(id), {method:'DELETE'}), '学时账户已删除');
      break;
    case 'close-modal': closeModal(); break;
    case 'add-skill-row': addSkillRow(); break;
    case 'del-skill-row': el.closest('[data-row]').remove(); break;
    case 'mood': {
      const v = Number(el.dataset.v);
      $$('.mood-picker button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) <= v));
      $('#moodInput').value = v; $('#moodText').textContent = v + ' / 5';
      break;
    }
    case 'del-lesson':
      if (confirm('确定从数据库删除这堂课程记录吗？')) await commit(() => deleteRecord('lessons', id), '已从数据库删除');
      break;
    case 'del-booking':
      if (confirm('确定从数据库删除这条订场记录吗？关联课程会保留。')) await commit(() => deleteRecord('bookings', id), '已从数据库删除');
      break;
    case 'del-skill':
      if (confirm('确定从动作库删除吗？已记录的课程明细会保留名称快照。')) await commit(() => deleteRecord('skills', id), '已从数据库删除');
      break;
    case 'logout':
      await doLogout();
      break;
    case 'new-family': openFamilyForm(); break;
    case 'change-password': openPasswordForm(); break;
    case 'new-member': openMemberForm(el.dataset.family); break;
    case 'view-members': await viewMembers(el.dataset.family, el.dataset.name); break;
    case 'del-family': {
      const nm = el.dataset.name || '该家庭';
      if (!confirm(`删除「${nm}」会同时删除它的成员和全部记录，且不可恢复。确定继续吗？`)) break;
      await commit(() => apiFetch('/families?id=' + encodeURIComponent(el.dataset.id), {method:'DELETE'}), '家庭已删除');
      break;
    }
    case 'del-racket':
      if (confirm('确定从数据库删除这支球拍的记录吗？')) await commit(() => deleteRecord('rackets', id), '已从数据库删除');
      break;
    case 'filter-court': filters.courtType = el.dataset.type; renderCourts(); break;
    case 'retry-conn': await testConnection(true); await refresh(true); break;
    case 'export': exportJSON(); break;
    case 'import': $('#importFile').click(); break;
    case 'load-demo':
      if (confirm('载入演示数据会覆盖数据库中的课程与订场记录，确定继续吗？'))
        await commit(() => replaceState(buildDemo()), '演示数据已写入数据库');
      break;
    case 'clear-all':
      if (confirm('将清空数据库中的全部课程与订场记录（动作库保留），且不可恢复。确定继续吗？')){
        if (!confirm('再确认一次：建议先导出备份。真的要清空吗？')) return;
        await commit(() => replaceState({version:1, demo:false, skills:state.skills, lessons:[], bookings:[], rackets:[]}), '数据库记录已清空');
      }
      break;
  }
});

document.addEventListener('submit', handleSubmit);
document.addEventListener('input', e => {
  if (e.target.id === 'lessonSearch'){ filters.lesson = e.target.value; renderLessons(); }
  if (e.target.id === 'skillSearch'){ filters.skill = e.target.value; renderSkills(); }
  if (e.target.id === 'courtSearch'){ filters.court = e.target.value; renderCourts(); }
  if (e.target.id === 'racketSearch'){ filters.racket = e.target.value; renderRackets(); }
});
document.addEventListener('change', e => {
  if (e.target.name === 'kind' && e.target.closest('#activeForm')){
    const box = $('#countHoursBox');
    if (box){
      const isTrial = e.target.value === '体验课';
      if (isTrial) box.checked = false;      // 体验课强制不计学时
      box.disabled = isTrial;
      box.closest('.check-line').style.opacity = isTrial ? '.55' : '1';
    }
  }
  if (e.target.name === 'type' && e.target.closest('#typeCards'))
    $$('#typeCards .radio-card').forEach(c => c.classList.toggle('checked', c.querySelector('input').checked));
  if (e.target.name === 'timeStart' || e.target.name === 'timeEnd'){
    const s = $('#activeForm [name="timeStart"]');
    const t = $('#activeForm [name="timeEnd"]');
    const d = $('#activeForm [name="duration"]');
    if (s && t && d && s.value && t.value){
      const toMin = v => { const p = v.split(':'); return Number(p[0]) * 60 + Number(p[1]); };
      const diff = toMin(t.value) - toMin(s.value);
      if (diff > 0) d.value = diff;
    }
  }
  if (e.target.id === 'importFile' && e.target.files[0]){
    importJSON(e.target.files[0]); e.target.value = '';
  }
});
$('#modalRoot').addEventListener('click', e => { if (e.target.id === 'modalRoot') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

// 登录表单 / 家庭切换
$('#authForm').addEventListener('submit', submitAuth);
document.addEventListener('change', e => {
  if (e.target.id === 'familySelect') { switchFamily(e.target.value); }
});

/* ---------------- Boot ---------------- */
(async function init(){
  renderAll();
  let status = { needSetup:true, authed:false, me:null };
  try {
    status = await apiFetch('/auth/status');
  } catch(err){
    lastError = err.message; online = false;
    renderConnection();
    toast('无法连接后端：' + err.message);
    showAuth(false);
    return;
  }
  if (status.needSetup){ showAuth(true); return; }
  if (!status.authed){ showAuth(false); return; }
  me = status.me;
  hideAuth();
  applyRoleVisibility();
  await testConnection(true);
  await refresh(true);
  if (location.hash && VIEWS.includes(location.hash.slice(1))) showView(location.hash.slice(1));
  const openParam = new URLSearchParams(location.search).get('open');
  if (openParam === 'lesson') openLessonForm();
  else if (openParam === 'booking') openBookingForm();
  else if (openParam === 'skill') openSkillForm();
  else if (openParam === 'racket') openRacketForm();
})();
