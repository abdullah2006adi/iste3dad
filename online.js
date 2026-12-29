/* منصة استعداد: قسم «أونلاين» — اللوبي، والتحديات، والمحادثة الصوتية، وإعدادات المعلم.
   · البيانات في القاعدة الفورية (Realtime Database) تحت online/ — لا تمسّ قاعدة المنصة (Firestore) ولا الدرجات
   · اللعبة صفحة مستقلة داخل إطار، تتبادل مع هذه الصفحة الرسائل فقط (postMessage) ولا تعرف حساب الطالب
   · مواقع السيارات والصوت: مباشرة بين الأجهزة (WebRTC) فقط، ولا تمر بالقاعدة أبداً (القاعدة تُحاسب على ما ينزل منها). شبكة تمنع الاتصال المباشر = لا تدخل اللعبة
   بنية online/:  cfg/{معلم} الإعدادات · dir/{معلم} شعبه · open/{شعبة}/{solo|teams|vs|all} رقم اللعبة المفتوحة · pub/{لعبة} المتاحة للحسابات الخاصة
                  rooms/{لعبة}/ meta tids players seats picks st talk sig
                  on/{لاعب} رقم لعبته: لعدّ اللاعبين الآن في المنصة كلها · lim/max الحد الأعلى لهم (يغيّره المدير)
                  log/{يوم}/{لعبة}/ g بيانات اللعبة · tids معلموها · s/{دخول} من دخل ومتى وخرج ونتيجته · pg فترات اللعب الفعلي — و loga: إجابات كل دخول (تُحمَّل عند طلبها) · logt/{معلم}/{يوم}/{لعبة} فهرس المعلم
                  st/z: الجولة والأسئلة العشرة ومناطقها والنتائج (نتائج الأونلاين وحدها، لا تدخل درجات المنصة) */
const ON = {
  URL:'https://iste3dad-default-rtdb.europe-west1.firebasedatabase.app',
  GAME:'https://abdullah2006adi.github.io/tafheet/', MAP:'mmxtkpf1mvzb5',
  MIN:6, MAX:30, LEN:10 * 60000, LOW:20000, BREAK:10000, NQ:10, VSMIN:5, VSMAX:15, ALLMAX:10, CAP:100, BLOCK:45000, HOLD:30 * 60000,
  db:null, subs:[], v:'home', cfg:{}, dir:null, open:{}, live:{}, room:null, tv:'games', sel:new Set(), selOn:false, fc:null, sort:'pts', pts:null
};
const ON_KINDS = {solo:'فردي', teams:'فريقان', vs:'تحدي الصفوف (صفان)', all:'تحدي الصفوف (شامل)'};
const ON_SLOTS = ['solo', 'teams', 'vs', 'all'];
/* قسم «تحدي الصفوف» فيه وضعان: «صفان» (vs: صف ضد صف) و«شامل» (all: كل شعب الصف الدراسي في المدرسة في لعبة واحدة، ولكل شعبة نقاطها، والفوز للأكثر نقاطاً).
   خيار المعلم «تحدي الصفوف» (vs) يحكم الوضعين معاً */
const onPerm = t => (t === 'all' ? 'vs' : t);
/* الفرق: في «شامل» كل شعبة فريق، معرّفه حرف بترتيب أسماء الشعب (a, b, c…)، والشعبة الواحدة فريق واحد ولو سجّلها معلمان.
   لكل فريق لون ثابت بترتيبه، وهو نفسه في اللعبة (TEAM_RGB في مصدر اللعبة): الأول أزرق والثاني أحمر كما في «فريقان» و«صفان» */
const ON_COLS = ['37,99,235', '220,38,38', '217,119,6', '147,51,234', '8,145,178', '219,39,119', '146,64,14', '71,85,105', '101,163,13', '202,138,4', '13,148,136', '79,70,229'];
const onTmId = i => (i < 26 ? String.fromCharCode(97 + i) : 'z' + i);
const onTmI = tm => { const t = String(tm || 'a'); return t.length > 1 ? +t.slice(1) || 0 : Math.max(0, t.charCodeAt(0) - 97); };
const onCol = tm => ON_COLS[onTmI(tm) % ON_COLS.length];
const ON_OPTS = [['on', '🎮', 'وضع أونلاين'], ['solo', '👤', 'فردي'], ['teams', '👥', 'فريقان'], ['vs', '⚔️', 'تحدي الصفوف'], ['mic', '🎙️', 'المايك']];
const onKey = (tid, cls) => tid + '|' + String(cls).replace(/[.#$\[\]\/]/g, '-');
const onSchool = s => String(s || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();

/* ---------- الاتصال بالقاعدة الفورية ---------- */
async function onDb() {
  if (ON.db) return ON.db;
  if (!ON.dbp) ON.dbp = (DEMO ? onDemoDb() : onRealDb()).then(d => ON.db = d, e => { ON.dbp = null; throw e; });
  return ON.dbp;
}
async function onRealDb() {
  const B = 'https://www.gstatic.com/firebasejs/10.12.2/', A = await import(B + 'firebase-app.js'), D = await import(B + 'firebase-database.js');
  return onDbWrap(D, D.getDatabase(A.getApp(), ON.URL));
}
function onDbWrap(D, db) {
  const r = p => D.ref(db, 'online/' + p); let off = 0;
  D.onValue(D.ref(db, '.info/serverTimeOffset'), s => { off = s.val() || 0; });
  return {
    now:() => Date.now() + off, stamp:D.serverTimestamp(),
    get:async p => (await D.get(r(p))).val(), set:(p, v) => D.set(r(p), v), del:p => D.remove(r(p)),
    on:(p, cb) => D.onValue(r(p), s => cb(s.val()), e => { console.warn('online', p, e); cb(null); }),
    /* تغيير ذرّي: fn تُعيد القيمة الجديدة، أو undefined للإلغاء. قد تُستدعى أولاً بقيمة null قبل وصول القيمة الحقيقية، فلا تُلغِ عند null ما تريد حذفه */
    tx:async (p, fn) => { const x = await D.runTransaction(r(p), fn, {applyLocally:false}); return {ok:x.committed, val:x.snapshot.val()}; },
    disc:p => { const d = D.onDisconnect(r(p)); d.remove(); return () => d.cancel(); },
    /* حال الاتصال بالقاعدة (البند 44) · ping هل يردّ الخادم الآن؟ · kick يترك الاتصال القديم ويفتح جديداً */
    conn:cb => D.onValue(D.ref(db, '.info/connected'), s => cb(!!s.val())),
    ping:ms => Promise.race([D.get(r('lim/max')).then(() => true, () => false), new Promise(ok => setTimeout(() => ok(false), ms))]), kick:() => { D.goOffline(db); D.goOnline(db); },
    discAt:p => { const d = D.onDisconnect(r(p)); d.set(D.serverTimestamp()).catch(() => {}); return () => d.cancel(); }
  };
}
/* التجربة (?demo=1): نوافذ هذا الجهاز تلعب معاً */
async function onDemoDb() {
  const K = 'iste3dad-demo-rt', ch = new BroadcastChannel(K), L = new Set(), parts = p => p.split('/');
  const read = () => LS.get(K, {}), at = (t, p) => parts(p).reduce((o, k) => (o == null ? null : o[k] ?? null), t);
  const put = (t, p, v) => { const P = parts(p), st = [t]; let o = t; for (const k of P.slice(0, -1)) { o = o[k] = (o[k] && typeof o[k] === 'object') ? o[k] : {}; st.push(o); }
    if (v == null) { delete o[P[P.length - 1]]; for (let i = st.length - 1; i > 0; i--) if (!Object.keys(st[i]).length) delete st[i - 1][P[i - 1]]; } else o[P[P.length - 1]] = v; };
  const fire = () => { const t = read(); L.forEach(x => { const v = at(t, x.p), j = JSON.stringify(v); if (j !== x.j) { x.j = j; x.cb(v); } }); };
  const lock = f => navigator.locks.request(K, f), say = () => { ch.postMessage(1); setTimeout(fire, 0); };
  ch.onmessage = fire; const D = new Set();
  const DA = new Set(); addEventListener('pagehide', () => { const t = read(); D.forEach(p => put(t, p, null)); DA.forEach(p => put(t, p, Date.now())); LS.set(K, t); ch.postMessage(1); });
  const set = (p, v) => lock(() => { const t = read(); put(t, p, v == null ? null : JSON.parse(JSON.stringify(v))); LS.set(K, t); }).then(say);
  return {now:() => Date.now(), get stamp() { return Date.now(); }, get:async p => at(read(), p), set, del:p => set(p, null),
    on:(p, cb) => { const x = {p, cb, j:undefined}; L.add(x); setTimeout(() => { if (L.has(x) && x.j === undefined) { const v = at(read(), p); x.j = JSON.stringify(v); cb(v); } }, 0); return () => L.delete(x); },
    tx:(p, fn) => lock(() => { const t = read(), n = fn(at(t, p)); if (n === undefined) return {ok:false, val:at(t, p)}; put(t, p, n); LS.set(K, t); return {ok:true, val:n}; }).then(x => { say(); return x; }),
    disc:p => { D.add(p); return () => D.delete(p); }, discAt:p => { DA.add(p); return () => DA.delete(p); }, conn:cb => { setTimeout(() => cb(true), 0); return () => {}; }};
}
const onSub = (p, cb) => { const off = ON.db.on(p, cb); ON.subs.push(off); return off; };
function onUnsub() { ON.subs.forEach(f => f()); ON.subs = []; ON.live = {}; ON.open = {}; }

/* ---------- الصلاحيات (الأساس: كل شيء مفتوح) ---------- */
const onAllow = (cfg, uid, k) => { const g = (cfg && cfg.g) || {}, s = (uid && cfg && cfg.st && cfg.st[uid]) || {}; return g.on !== false && s.on !== false && g[k] !== false && s[k] !== false; };
const onPv = () => ME.role === 'student' && !ME.cuid;   /* حساب خاص: يلعب بلا مايك ولا استماع */
const onMay = k => k === 'mic' && onPv() ? false : ME.role !== 'student' || !ME.cuid || onAllow(ON.cfg[ME.teacherId], ME.cuid, k);
const onIsT = () => ME.role !== 'student';
const onMyTid = () => (onIsT() ? TD.view : ME.teacherId);
const onName = () => { const n = onIsT() ? 'أ. ' + String((TD.vt && TD.vt.name) || ME.name || '').replace(/^أ\.\s*/, '') : (ME.cname || ME.name || ''); return n.trim().split(/\s+/).slice(0, onIsT() ? 4 : 3).join(' '); };

/* ---------- الألعاب ---------- */
const onPl = r => Object.entries((r && r.players) || {}).map(([u, p]) => Object.assign({u}, p)).filter(p => p && p.n);
const onCars = r => onPl(r).filter(p => !p.w);
/* المعلم الذي يشاهد بلا لعب: اسمه ظاهر للجميع (أما انتقاله بين سيارات الطلاب فلا يُرسَل لأحد) */
const onEyes = r => { const L = onPl(r).filter(p => p.w); return L.length ? `<div class="ogt">${L.map(p => `<span class="ogp t">👁 ${esc(p.n)} (يشاهد)</span>`).join('')}</div>` : ''; };
const onSide = (r, s) => onCars(r).filter(p => p.tm === s);
/* الفرق المعروضة: في «شامل» الشعب التي فيها لاعبون الآن، وفي غيره الفريقان */
const onTms = r => (r.meta.type === 'all' ? Object.keys(r.meta.names || {}).filter(s => onSide(r, s).length).sort((x, y) => onTmI(x) - onTmI(y)) : ['a', 'b']);
/* شريحة اسم اللاعب بلون فريقه، وسطر الفريق باسمه وعدده */
const onChip = (r, p, say) => { const c = !!p.tm && r.meta.type === 'all'; return `<span class="ogp${p.tm ? (c ? ' tc' : ' ' + p.tm) : ''}${p.t ? ' t' : ''}${say ? ' say' : ''}"${c ? ` style="--tc:${onCol(p.tm)}"` : ''}>${say ? '🎙️ ' : ''}${esc(p.n)}</span>`; };
const onTeamRow = (r, s, chips) => { const c = r.meta.type === 'all'; return `<div class="ogt ${c ? 'tc' : s}"${c ? ` style="--tc:${onCol(s)}"` : ''}><b>${esc(onTeamName(r, s))} (${onSide(r, s).length})</b>${chips}</div>`; };
async function onRead(rid) { const R = {id:rid}, P = ['meta', 'players', 'st']; (await Promise.all(P.map(k => ON.db.get(`rooms/${rid}/${k}`)))).forEach((v, i) => R[P[i]] = v); return R; }
/* حيّة: فيها أحد، أو فتحها المعلم وينتظر، أو فُتحت الآن */
const onAlive = R => !!(R && R.meta && (onPl(R).length || ON.db.now() < (R.meta.hold || 0) || ON.db.now() - (R.meta.at || 0) < 20000));
async function onDrop(rid, meta) {
  meta = meta || await ON.db.get(`rooms/${rid}/meta`);
  if (meta) for (const k of meta.k || []) await ON.db.tx(`open/${k}/${meta.type}`, v => (v == null || v === rid ? null : undefined)).catch(() => {});
  await ON.db.del('pub/' + rid).catch(() => {}); await ON.db.del('rooms/' + rid).catch(() => {});
}
/* فتح لعبة: مؤشّر الشعبة يُحجز ذرّياً، فلا تُفتح لعبتان من نوع واحد. إن وُجدت لعبة قائمة أُعيد رقمها.
   اللعبة تُكتب أولاً ثم تُحجز مؤشرات شعبها واحداً واحداً (وهي في «شامل» كثيرة): فمن وجد مؤشراً محجوزاً وجد لعبته قائمة، ولا يحسبها منتهية فيأخذ مكانها.
   ومن سُبق إلى مؤشر تراجع عمّا حجز ومحا لعبته ودخل لعبة من سبقه */
async function onCreate(type, keys, meta, hold) {
  const rid = uidGen(), taken = [], tids = {}, day = onDay(ON.db.now()); keys.forEach(k => { tids[k.split('|')[0]] = true; });
  const undo = async () => { for (const t of taken) await ON.db.tx(`open/${t}/${type}`, v => (v == null || v === rid ? null : undefined)); await ON.db.del('rooms/' + rid).catch(() => {}); };
  await ON.db.set('rooms/' + rid, {meta:Object.assign({day, type, k:keys, by:ME.uid, byN:onName(), at:ON.db.now(), hold:hold ? ON.db.now() + ON.HOLD : 0}, meta), tids:keys.length ? tids : {none:true}});
  for (const k of keys) {
    const cur = await ON.db.get(`open/${k}/${type}`);
    if (cur) { const R = await onRead(cur); if (onAlive(R)) { await undo(); return {rid:cur, old:true, R}; } await onDrop(cur, R.meta); }
    const x = await ON.db.tx(`open/${k}/${type}`, v => (v == null || v === cur ? rid : undefined));
    if (!x.ok) { await undo(); return {rid:x.val, old:true, R:await onRead(x.val)}; }
    taken.push(k);
  }
  await onLogGame(rid, day, type, tids, meta).catch(e => { console.warn('log', e); });
  if (meta.priv) await ON.db.set('pub/' + rid, {g:meta.gender || '', at:ON.db.now(), n:meta.label || ''});
  return {rid};
}
/* هل يكفي العدد للّعب؟ */
function onNeed(R) {
  const t = R.meta.type, n = onCars(R).length, a = onSide(R, 'a').length, b = onSide(R, 'b').length, play = !!(R.st && R.st.play);
  if (t === 'vs') {
    if (play) return {ok:n >= ON.MIN && a > 0 && b > 0, txt:'نقص عدد اللاعبين'};
    const w = [['a', a], ['b', b]].filter(x => x[1] < ON.VSMIN).map(x => `${ON.VSMIN - x[1]} من ${R.meta.names[x[0]]}`);
    return {ok:!w.length, txt:'بانتظار ' + w.join(' و')};
  }
  /* شامل: ستة لاعبين من شعبتين على الأقل */
  if (t === 'all') {
    const s = onTms(R).length, w = ON.MIN - n; if (play) return {ok:n >= ON.MIN && s > 1, txt:'نقص عدد اللاعبين'};
    return {ok:w <= 0 && s > 1, txt:'بانتظار ' + (w > 0 ? (w === 1 ? 'لاعب واحد' : w === 2 ? 'لاعبَين' : w + ' لاعبين') + (s > 1 ? '' : ' من شعبتين على الأقل') : 'لاعب من شعبة أخرى')};
  }
  if (t === 'teams' && !play && n >= ON.MIN && Math.min(a, b) < 3) return {ok:false, txt:'يُوازَن الفريقان…'};
  return {ok:n >= ON.MIN, txt:'بانتظار ' + (ON.MIN - n === 1 ? 'لاعب واحد' : ON.MIN - n === 2 ? 'لاعبَين' : (ON.MIN - n) + ' لاعبين')};
}
const onTeamName = (R, s) => (R.meta.type === 'vs' || R.meta.type === 'all' ? (R.meta.names || {})[s] || '' : s === 'a' ? 'الفريق الأزرق' : 'الفريق الأحمر');

/* ---------- السجل: ما يُكتب أثناء اللعب للإحصائيات ---------- */
const onDay = t => new Date(t).toLocaleDateString('en-CA', {timeZone:'Asia/Qatar'}).replace(/-/g, '');
async function onLogGame(rid, day, type, tids, meta) {
  const T = Object.keys(tids), D = T.length ? await ON.db.get('dir/' + T[0]) || {} : {}, g = {type, at:ON.db.now(), by:ME.uid, byN:onName(), sch:D.school || '', cls:meta.names ? Object.values(meta.names) : meta.cls ? [meta.cls] : [], grade:meta.grade || ''};
  if (type === 'all') g.tn = meta.names;   /* شامل: معرّف الفريق ← اسم شعبته، لتُجمع نقاط كل شعبة في السجل */
  if (onIsT()) g.byT = 1; if (meta.priv && !T.length) g.pv = 1; if (meta.ls && meta.ls.length) g.ls = meta.ls;
  await ON.db.set(`log/${day}/${rid}`, {g, tids:T.length ? tids : {none:true}}); for (const t of T) await ON.db.set(`logt/${t}/${day}/${rid}`, type);
}
async function onLogIn(X) {
  if (!X.meta.day) return; X.sid = uidGen(); const p = `log/${X.meta.day}/${X.id}/s/${X.sid}`, tid = onIsT() ? TD.view : ME.cuid ? ME.teacherId : '', D = tid ? await ON.db.get('dir/' + tid).catch(() => null) || {} : {};
  const r = {u:ME.cuid || ME.uid, by:ME.uid, n:String(onIsT() ? onName() : (ME.cname || ME.name || '')).trim().slice(0, 70), cls:ME.cuid ? ME.cls || '' : '', sch:D.school || (onIsT() ? (TD.vt || {}).school : (ME.acct || {}).school) || '', tid, in:ON.db.now()};
  if (X.me.tm) r.tm = X.me.tm; if (onIsT()) r.t = 1; if (X.listen) r.w0 = 1; if (onPv()) r.pv = 1;
  await ON.db.set(p, r); X.lg = p; X.lgD = ON.db.discAt(p + '/out'); if (ON.room !== X) { X.lgD(); await ON.db.set(p + '/out', ON.db.now()); }
}

/* ---------- من يدخل: شبكة تسمح بالاتصال المباشر، وعدد اللاعبين في المنصة كلها دون الحد ---------- */
const ON_ICE = {iceServers:[{urls:['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302']}]};
const ON_NETMSG = 'شبكتك لا تسمح باللعب الجماعي. اتصل بشبكة البيت (الواي فاي)، وأوقف برنامج تغيير الموقع (VPN) إن كان يعمل، ثم حاول مرة أخرى.';
/* فحص الشبكة: يسأل خادمين خارجيين «ما عنواني؟». لا جواب = الشبكة تمنع الاتصال المباشر؛ وعنوانان مختلفان من المنفذ نفسه = شبكة تغيّر المنفذ لكل جهة فلا يصل إليها الزملاء */
const ON_NBMSG = '📡 شبكتك تمنع الاتصال المباشر، فستلعب عبر الخادم الوسيط';
function onNetProbe() {
  return new Promise(ok => {
    if (!window.RTCPeerConnection) return ok({bad:'none'}); let pc, t; const F = {}; let v6 = false;
    const end = () => { clearTimeout(t); try { pc.close(); } catch (e) {} const L = Object.values(F), multi = L.length && L.every(s => s.size > 1); ok({bad:!L.length && !v6 ? 'blocked' : multi && !v6 ? 'sym' : ''}); };
    try {
      pc = new RTCPeerConnection(ON_ICE); pc.createDataChannel('t'); t = setTimeout(end, 6000);
      pc.onicecandidate = e => { const c = e.candidate; if (!c || !c.candidate) { if (!c) end(); return; } const P = c.candidate.split(' '), typ = P[P.indexOf('typ') + 1], ip = P[4]; if (typ !== 'srflx') return; if (ip.includes(':')) { v6 = true; return; } (F[P[0]] = F[P[0]] || new Set()).add(ip + ':' + P[5]); };
      pc.createOffer().then(o => pc.setLocalDescription(o)).catch(() => ok({bad:''}));
    } catch (e) { ok({bad:'none'}); }
  });
}
const onSay = (t, m) => openModal(`<h3 style="margin-top:0">${t}</h3><p>${m}</p><div class="row"><button class="btn alt" onclick="closeModal()">حسناً</button></div>`);
/* نتيجة الفحص تُحفظ خمس دقائق. من تمنع شبكته الاتصال المباشر (ON.nb) يدخل عبر الخادم الوسيط إن كان يعمل ووصل إليه من شبكته، ويُتأكد من ذلك في كل دخول */
async function onGate() {
  const old = ON.netAt && Date.now() - ON.netAt < 5 * 60000; let bad = old && ON.nb ? 'nb' : '';
  if (!old) { toast('⏳ جارٍ فحص شبكتك…', 6000); bad = (await (ON.probe || (DEMO ? async () => ({bad:''}) : onNetProbe))()).bad; }
  if (bad) { console.warn('net', bad); if (!(await onRlUp())) { ON.netAt = 0; onSay('📡 لا تستطيع اللعب من هذه الشبكة', ON_NETMSG); return false; } if (!old) toast(ON_NBMSG, 5000); }
  if (!old) { ON.netAt = Date.now(); ON.nb = !!bad; }
  await onDb(); if (onIsT()) return true;   /* المعلم يدخل دائماً ليتابع طلابه */
  const [O, m] = await Promise.all([ON.db.get('on'), ON.db.get('lim/max')]); O && delete O[ME.uid];
  if (Object.keys(O || {}).length >= (+m > 0 ? +m : ON.CAP)) { onSay('🕐 الأونلاين مكتمل الآن', 'بلغ عدد اللاعبين في المنصة حدّه الأعلى. حاول مرة أخرى بعد قليل.'); return false; }
  return true;
}

/* ---------- إطار اللعبة يبقى جاهزاً بين لعبة وأخرى ----------
   اللعبة تُحمَّل في الإطار عند أول دخول، ولا تُفرَّغ عند الخروج من اللعبة: تُبلَّغ {k:'park'} فتقف ساكنة صامتة، ومعها كل ما جُهّز فيها (السيارة والخريطة)،
   والدخول التالي يرسل لها {k:'init'} من جديد فتبدأ فوراً بلا تحميل ولا تجهيز. تُفرَّغ من الذاكرة بعد خمس دقائق من مغادرة صفحة الأونلاين (ON.KEEP)،
   والخروج من الحساب مثلها: خمس دقائق أيضاً (قد يخرج الطالب بالخطأ ثم يعود). وتُفرَّغ فوراً إذا أبلغت وهي واقفة أن الجهاز سحب ذاكرة رسمها
   ({k:'lost'}) ليأخذ الدخول التالي لعبة سليمة.
   نسخة قديمة من اللعبة لا تعرف الوقوف (لا تقول park في رسالة جاهزيتها): تُفرَّغ عند الخروج كما كان.
   ON.fr: live اللعبة في الإطار · ready أبلغت أنها جاهزة للرسائل · park تعرف الوقوف · out متى غادر صاحبها صفحة الأونلاين · iv المراقب */
ON.fr = {live:false, ready:false, park:false, out:0, iv:null}; ON.KEEP = 5 * 60000;
const onInside = () => { const s = curScreen(), t = $('#tv-online'); return !!ON.room || ON.joining || s === 'scrOnline' || s === 'scrOGame' || (s === 'scrTeacher' && !!t && !t.hidden); };
function onFrOpen() {   /* يعيد true إن كانت اللعبة في الإطار وجاهزة للرسائل */
  const F = ON.fr; F.out = 0; if (F.live) return F.ready;
  F.live = true; F.ready = false; $('#ogFrame').src = (DEMO && window.ONLINE_GAME) || ON.GAME;
  if (!F.iv) F.iv = setInterval(() => {
    if (!F.live) { clearInterval(F.iv); F.iv = null; return; }
    if (onInside()) { F.out = 0; return; }
    if (!F.out) F.out = Date.now(); else if (Date.now() - F.out >= ON.KEEP) onFrFree();
  }, Math.min(5000, Math.max(250, ON.KEEP / 4)));
  return false;
}
function onFrPark() { const F = ON.fr, f = $('#ogFrame'); if (!F.live) return; if (F.ready && !F.park) return onFrFree(); if (F.ready && f && f.contentWindow) f.contentWindow.postMessage({k:'park'}, '*'); }
function onFrFree() { const F = ON.fr; if (!F.live) return; F.live = F.ready = F.park = false; F.out = 0; clearInterval(F.iv); F.iv = null; $('#ogFrame').src = 'about:blank'; }
function onFrInit(X, kept) {
  X.ready = true; X.ack = false; const N = onNeed(X);
  onFrame({k:'init', uid:ME.uid, name:X.me.n, slot:Math.max(0, X.seat), team:X.me.tm, watch:X.listen, map:ON.MAP, mic:onMay('mic'), go:!!(X.st && X.st.play), txt:N.txt, cap:3}); X.tw = undefined;   /* cap: 2 هذه الصفحة ترسل التقرير المختصر لمن تسمّيه اللعبة وتحجبه عمّن تسمّيه (انظر «رسائل اللعبة») · 3 وتُخفي شريطها فوق اللعبة أثناء اللعب إن كان للعبة قائمتها، وتأخذ منها «اللاعبون» و«الخروج» */
  onTaken(X); onTick(X); onQuiz(X); if (X.listen) onWho(X);
  /* لعبة باقية من قبل ولم تُجب (أغلقها الجهاز وهي واقفة): تُحمَّل من جديد */
  if (kept) setTimeout(() => { if (ON.room === X && !X.ack && ON.fr.live) { X.ready = false; onFrFree(); onFrOpen(); } }, ON.ACK || 4000);
}

/* ---------- الدخول إلى لعبة ---------- */
/* ملء الشاشة في اللعبة: الجوال يُخفي شريط المتصفح ما دام الطالب في اللعبة. والآيفون لا يسمح بذلك إلا لمن فتح المنصة من أيقونةٍ أضيفت من عنوانها الجديد، فتظهر له الطريقة */
function onFull(on) {
  const d = document, el = d.documentElement, cur = d.fullscreenElement || d.webkitFullscreenElement;
  if (!matchMedia('(hover:none) and (pointer:coarse)').matches) return;
  try {
    if (on && !cur) { const f = el.requestFullscreen || el.webkitRequestFullscreen; if (f) Promise.resolve(f.call(el, {navigationUI:'hide'})).catch(() => {}); }
    else if (!on && cur) Promise.resolve((d.exitFullscreen || d.webkitExitFullscreen).call(d)).catch(() => {});
  } catch (e) {}
  const old = $('#onFsTip'); if (old) old.remove(); if (!on || !/iPhone|iPod/.test(navigator.userAgent)) return;
  const bar = () => innerWidth > innerHeight ? Math.min(screen.width, screen.height) - innerHeight : Math.max(screen.width, screen.height) - innerHeight;
  if (bar() < 24) return;   // لا شريط فوقها: هي بملء الشاشة أصلاً
  try { if (sessionStorage.getItem('onFsTip')) return; sessionStorage.setItem('onFsTip', '1'); } catch (e) {}
  const t = d.createElement('div'); t.id = 'onFsTip';
  t.innerHTML = `<b>لتظهر اللعبة بملء الشاشة</b><ol><li>احذف أيقونة المنصة القديمة من شاشة جوالك.</li><li>افتح متصفح سفاري، واكتب في الأعلى: <bdi>iste3dad.com</bdi></li><li>اضغط زر المشاركة (مربّع يخرج منه سهم إلى الأعلى).</li><li>اختر «إضافة إلى الشاشة الرئيسية»، ثم «إضافة».</li><li>افتح المنصة من الأيقونة الجديدة.</li></ol><button type="button">حسنًا</button>`;
  t.querySelector('button').onclick = () => t.remove(); d.body.appendChild(t);
}
async function onJoin(rid, listen) {
  onFull(true);
  if (ON.room || ON.joining) return; ON.joining = true;
  try {
    if (!(await onGate())) return; const R = await onRead(rid);
    if (!onAlive(R)) { toast('انتهت هذه اللعبة'); return onRender(); }
    const m = R.meta; if (!onMay(onPerm(m.type))) return toast('عطّل معلمك هذا النوع لك');
    let tm = '', sq = '';   /* sq: مكانه المحجوز في شعبته («شامل») */
    if (!listen && m.type === 'vs') { const i = m.k.findIndex(k => (onIsT() ? k.startsWith(TD.view + '|') : k === onKey(ME.teacherId, ME.cls)));
      if (i < 0 && !onIsT()) return toast('هذا التحدي بين صفين آخرين');
      tm = onIsT() && m.k.every(k => k.startsWith(TD.view + '|')) ? (onSide(R, 'a').length <= onSide(R, 'b').length ? 'a' : 'b') : i ? 'b' : 'a'; }
    /* الفريقان: إلى الأقل عدداً، فإن تساويا فإلى الأقل نقاطاً */
    if (!listen && m.type === 'teams') { const a = onSide(R, 'a').length, b = onSide(R, 'b').length, s = {a:0, b:0}; Object.values((R.st && R.st.z && R.st.z.sc) || {}).forEach(v => { if (v.tm) s[v.tm] += onPts(v); }); tm = a !== b ? (a < b ? 'a' : 'b') : (+s.a || 0) <= (+s.b || 0) ? 'a' : 'b'; }
    /* شامل: الطالب في فريق شعبته (والمعلم في أقل شعبه لاعبين). ومكانه في شعبته يُحجز ذرّياً قبل مقعده، فلا يزيد لاعبو الشعبة على 10 */
    if (!listen && m.type === 'all') {
      const T = m.t || [], mine = [...new Set((m.k || []).map((k, i) => ((onIsT() ? k.startsWith(TD.view + '|') : k === onKey(ME.teacherId, ME.cls)) ? T[i] : '')).filter(Boolean))].sort((x, y) => onSide(R, x).length - onSide(R, y).length);
      if (!mine.length) return toast('هذا التحدي لشعب أخرى');
      for (const t of mine) { for (let i = 0; i < ON.ALLMAX && !sq; i++) if ((await ON.db.tx(`rooms/${rid}/seats/q${t}_${i}`, v => (v == null ? ME.uid : undefined))).ok) sq = `q${t}_${i}`; if (sq) { tm = t; break; } }
      if (!sq) return toast(`اكتمل عدد شعبتك: ${ON.ALLMAX} طلاب. ادخل حين يخرج أحدهم`, 5000);
    }
    /* المقعد: يُحجز ذرّياً، فلا يزيد العدد على 30 (أو 15 لكل صف في «صفان») */
    let seat = -1;
    if (!listen) { const [from, to] = m.type === 'vs' ? (tm === 'a' ? [0, ON.VSMAX] : [ON.VSMAX, 2 * ON.VSMAX]) : [0, ON.MAX];
      for (let i = from; i < to && seat < 0; i++) if ((await ON.db.tx(`rooms/${rid}/seats/s${i}`, v => (v == null ? ME.uid : undefined))).ok) seat = i;
      if (seat < 0) { if (sq) await ON.db.del(`rooms/${rid}/seats/${sq}`).catch(() => {}); return toast(m.type === 'vs' ? 'اكتمل عدد صفك: 15 طالباً' : 'اكتمل العدد: 30 لاعباً. ادخل حين يخرج أحدهم'); } }
    const me = {n:onName(), cls:ME.cls || '', cu:ME.cuid || '', tm, at:ON.db.now()}; if (listen) me.w = 1; if (onIsT()) me.t = 1; if (onPv()) me.pv = 1; if (ON.nb) me.nb = 1;   /* nb: شبكته تمنع الاتصال المباشر، فبينه وبين كل زميل الخادم الوسيط */
    const X = ON.room = {id:rid, meta:m, me, seat, sq, players:{}, st:R.st, picks:{}, talk:{}, off:[], disc:[], mesh:{}, look:null, pick:'', ready:false, listen:!!listen};
    X.disc.push(ON.db.disc(`rooms/${rid}/players/${ME.uid}`)); X.disc.push(ON.db.disc('on/' + ME.uid)); ON.db.set('on/' + ME.uid, rid).catch(e => console.warn('on', e)); if (seat >= 0) X.disc.push(ON.db.disc(`rooms/${rid}/seats/s${seat}`)); if (sq) X.disc.push(ON.db.disc(`rooms/${rid}/seats/${sq}`));
    await ON.db.set(`rooms/${rid}/players/${ME.uid}`, me);
    onLogIn(X).catch(e => console.warn('log', e)); onRoomOpen(X);
  } catch (e) { console.error(e); toast('تعذّر الدخول: ' + errMsg(e)); } finally { ON.joining = false; if (!ON.room) onFull(false); }
}
function onRoomOpen(X) {
  const p = 'rooms/' + X.id + '/', L = (q, cb) => X.off.push(ON.db.on(p + q, v => { if (ON.room === X) cb(v); }));
  showScreen('scrOGame');
  const had = onFrOpen();   /* اللعبة باقية في الإطار من لعبة سابقة: لا تحميل، وتُبلَّغ باللعبة الجديدة في آخر هذه الدالة */
  let seen = false;
  X.rl = {ws:null, on:false, i:-1, I:new Map(), U:[], T:new Map(), G:new Map(), S:new Map(), A:new Map(), V:new Set(), R:[], n:0, next:0, rx:0}; X.off.push(ON.db.on('relay', v => { if (ON.room !== X) return; X.rc = v; onRlay(X); }));
  L('meta', v => { if (v) seen = true; else if (seen) onLeave(true, 'أُلغيت اللعبة'); });
  L('players', v => { X.players = v || {}; const mine = X.players[ME.uid]; if (mine) { X.in = true; if (mine.tm !== X.me.tm) { X.me.tm = mine.tm; onFrame({k:'team', team:mine.tm}); } }
    /* سجلي حُذف وأنا في لعبتي: انقطع اتصالي فنُفّذ ما سُجّل للانقطاع (الآن أو متأخراً بعد عودتي) — أرجع إلى مكاني بدل الخروج (البند 44) */
    else if (X.in) { const now = Date.now(); X.rj = (X.rj || []).filter(t => now - t < 60000); if (X.rj.length >= 8) return onLeave(true, 'خرجتَ من اللعبة'); X.rj.push(now); X.gone = true; onHold(X); }
    for (const u in X.players) if (!X.rl.S.has(u)) X.rl.S.set(u, Date.now()); for (const u of X.rl.S.keys()) if (!X.players[u]) X.rl.S.delete(u);
    onBalance(X); onTick(X); onRlay(X); onMesh(X); if (X.listen) onWho(X); });
  X.conn = true; if (ON.db.conn) X.off.push(ON.db.conn(up => { if (ON.room !== X || up === X.conn) return; X.conn = up; if (up) { X.onAt = Date.now(); onBack(X); } else { X.offAt = Date.now(); onFrame({k:'net', on:false}); } }));
  L('st', v => { X.st = v; onTick(X); onQuiz(X); });
  onQs(X.meta.ls).then(q => { X.qs = q; onQuiz(X); }).catch(e => console.warn('qs', e)); X.qi = setInterval(() => { if (ON.room === X) { onQuiz(X); onRlay(X); onCheck(X); if (X.low) onTick(X); } else clearInterval(X.qi); }, 700);
  L('picks', v => { X.picks = v || {}; onTaken(X); });
  L('talk', v => onTalk(X, v || {}));
  L('sig/' + ME.uid, v => onSig(X, v || {}));
  if (ME.role === 'student' && ME.cuid) X.off.push(ON.db.on('cfg/' + ME.teacherId, v => { if (ON.room !== X) return; ON.cfg[ME.teacherId] = v; if (!onMay(onPerm(X.meta.type))) return onLeave(false, 'أوقف معلمك اللعب لك'); onFrame({k:'perm', mic:onMay('mic')}); if (!onMay('mic')) onMicOff(X); }));
  if (had) onFrInit(X, true); else onTick(X);
}
const onParse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
const onFrame = d => { const f = $('#ogFrame'); if (ON.room && ON.room.ready && f.contentWindow) f.contentWindow.postMessage(d, '*'); };
/* في اللوبي: إن اختل التوازن بخروج أحد أو بدخولٍ متزامن، ينتقل آخر من دخل الفريق الأكثر */
function onBalance(X) {
  if (X.meta.type !== 'teams' || X.listen || (X.st && X.st.play)) return;
  const mine = onSide(X, X.me.tm), o = X.me.tm === 'a' ? 'b' : 'a';
  if (mine.length - onSide(X, o).length < 2) return;
  const last = mine.sort((x, y) => y.at - x.at || (x.u < y.u ? 1 : -1))[0];
  if (last && last.u === ME.uid) ON.db.set(`rooms/${X.id}/players/${ME.uid}`, Object.assign({}, X.me, {tm:o}));
}
function onTick(X) {
  if (!X.players[ME.uid]) return;
  const N = onNeed(X), play = !!(X.st && X.st.play);
  /* نقص العدد عن الحد أثناء اللعب: قد يكون انقطاعاً قصيراً عند أحدهم، فتُنتظر عودته عشرين ثانية قبل أن تتوقف الجولة عند الجميع (البند 44) */
  if (play && !N.ok) { const now = Date.now(); if (!X.low) X.low = now; if (now - X.low < ON.LOW) { onFrame({k:'go', on:true, txt:''}); return onBar(X, N, true); } } else X.low = 0;
  if (!X.listen && N.ok !== play) ON.db.tx(`rooms/${X.id}/st`, v => (!!(v && v.play) === N.ok ? undefined : Object.assign({}, v || {}, {play:N.ok, at:ON.db.now(), rd:((v && v.rd) || 0) + (N.ok ? 1 : 0)}))).then(r => { if (r.ok && r.val && X.meta.day) return ON.db.set(`log/${X.meta.day}/${X.id}/pg/r${r.val.rd}/${N.ok ? 'a' : 'b'}`, ON.db.now()); }).catch(e => console.warn('st', e));
  onFrame({k:'go', on:play, txt:N.txt}); onBar(X, N, play);
}
function onBar(X, N, play) {
  const m = X.meta, T = m.type !== 'solo', say = new Set(Object.values(X.talk || {}).filter(v => v && ON.db.now() - v.at < 11500).map(v => v.u)), chip = p => onChip(X, p, say.has(p.u));
  const list = T ? onTms(X).map(s => onTeamRow(X, s, onSide(X, s).map(chip).join(''))).join('') : `<div class="ogt">${onCars(X).map(chip).join('')}</div>`;
  $('#ogTitle').textContent = m.type === 'vs' ? `⚔️ ${m.names.a} × ${m.names.b}` : m.type === 'all' ? '🏆 تحدٍّ شامل' : '🎮 ' + ON_KINDS[m.type];
  $('#ogCount').textContent = `${onCars(X).length} / ${ON.MAX}`; $('#ogState').textContent = play ? '🟢 اللعبة جارية' : '⏳ ' + N.txt; $('#ogState').className = play ? 'go' : '';
  $('#ogList').innerHTML = onEyes(X) + list;
  $('#scrOGame').classList.toggle('playing', (play || X.listen) && !X.show); $('#scrOGame').classList.toggle('gmenu', !!ON.fr.menu && !X.listen);
  { const tw = !X.listen && onPl(X).some(p => p.w); if (X.tw !== tw) { X.tw = tw; onFrame({k:'eye', on:tw}); } }   /* «المعلم يشاهد» كان في الشريط: اللعبة تعرضه حين يُخفى */ $('#ogMore').textContent = !X.show ? '👥 اللاعبون' + (!X.listen && onPl(X).some(p => p.w) ? ' · 👁 المعلم يشاهد' : '') : '▲ إخفاء'; $('#ogMore').hidden = !play && !X.listen;
}
const onWho = X => onFrame({k:'who', list:onCars(X).filter(p => p.u !== ME.uid).map(p => ({u:p.u, n:p.n, t:p.tm}))});
function onMore() { if (ON.room) { ON.room.show = !ON.room.show; onTick(ON.room); } }
async function onLeave(quiet, msg) {
  onFull(false); if (ON.wkq && ON.wkq.q > 0) onWkPut();
  const X = ON.room; if (!X) return; ON.room = null; X.off.forEach(f => f()); onMicOff(X); clearInterval(X.iv); clearInterval(X.qi);
  Object.values(X.mesh).forEach(c => { try { c.pc.close(); } catch (e) {} if (c.au) c.au.remove(); }); onRlEnd(X);
  onFrPark(); if (msg) toast(msg, 4000);
  onIsT() ? showScreen('scrTeacher') : ON.back === 'scrHome' || ON.back === 'scrPriv' || !ON.back ? showScreen('scrOnline') : showScreen(ON.back);
  try {
    if (X.lg) { X.lgD(); ON.db.set(X.lg + '/out', ON.db.now()).catch(e => console.warn('log', e)); }
    const p = `rooms/${X.id}/`, del = q => ON.db.del(q).catch(() => {});   /* ما لم يعد له (حذفه الخادم عند انقطاعه مثلاً) ترفض القاعدة حذفه: لا يوقف ذلك بقية الخروج */
    if (X.pick) await del(p + 'picks/' + X.pick); if (X.seat >= 0) await del(p + 'seats/s' + X.seat); if (X.sq) await del(p + 'seats/' + X.sq);
    await del('on/' + ME.uid); await del(p + 'players/' + ME.uid); X.disc.forEach(f => f && f());
    /* خرج الجميع: تنتهي اللعبة */
    const R = await onRead(X.id); if (R.meta && !onPl(R).length && !X.listen) await onDrop(X.id, R.meta);
  } catch (e) { console.warn(e); }
  if (!quiet || curScreen() === 'scrOnline') onRender();
}

/* ---------- رسائل اللعبة ---------- */
addEventListener('message', async e => {
  const X = ON.room, f = $('#ogFrame'), d = e.data || {}; if (!f || e.source !== f.contentWindow) return;
  /* اللعبة جاهزة للرسائل: إن كان صاحبها في لعبة أُبلغت بها، وإن كان قد خرج قبل اكتمال تحميلها وقفت تنتظر التالية */
  if (d.k === 'ready') { if (!ON.fr.live) return; ON.fr.ready = true; ON.fr.park = !!d.park; ON.fr.menu = !!d.menu;   /* menu: للعبة زر قائمة فيه «اللاعبون» و«الخروج»، فلا حاجة إلى شريطنا فوقها أثناء اللعب */ if (X) { onMicOff(X); onFrInit(X); } else onFrPark(); return; }   /* لعبة فُتحت من جديد وسط اللعبة تبدأ ومايكها مغلق */
  if (d.k === 'lost') { if (!X) onFrFree(); return; }
  if (d.k === 'err' || d.k === 'tel') { onRep(d, f); return; }   /* سجل أخطاء اللعبة وقياس جهازها (البندان 20 و23): لا يحتاجان لعبة مفتوحة */
  if (!X) return; X.ack = true;
  if (d.k === 'zones') { X.zones = d.list || []; X.spots = d.spots || []; onQuiz(X); }
  else if (d.k === 'ans') onAns(X, d).catch(er => console.warn('ans', er));
  else if (d.k === 'gold') X.gz = d.i;   /* أوسط مكان بين السيارات الآن، للسؤال الذهبي (رقمه في قائمة المناطق) */
  else if (d.k === 'pc') onPiece(X, d).catch(er => console.warn('pc', er));
  else if (d.k === 'mic') { if (d.on) onMicOn(X, d.scope); else onMicOff(X); }
  else if (d.k === 'menu') { if (d.a === 'players') onMore(); else if (d.a === 'exit') onLeave(); }   /* من قائمة اللعبة */
  else if (d.k === 'me' && d.m) {
    if (d.m.pick) onPick(X, d.m);
    /* تخفيف الرسائل: مع التقرير الكامل m قد تعطي اللعبة تقريراً مختصراً b (35 بايتاً بدل نحو 200) وقائمتين: bin من يأخذ المختصر بدل الكامل،
       وhold من لا يُرسل إليه شيء هذه المرة (زميل بعيد يكفيه تقرير كامل في الثانية). الباقون يأخذون الكامل كما كان. وvp موضع نظر المعلم المشاهد يُرسل كالتقرير */
    if (d.m.s || d.m.vp) { const P = onPl(X).filter(p => p.u !== ME.uid), to = [], ok = [], bin = d.b && d.bin && d.bin.length ? new Set(d.bin) : null, hold = d.hold && d.hold.length ? new Set(d.hold) : null; let j = null; const mb = [0, 0], mj = [0, 0];
      for (const p of P) { if (hold && hold.has(p.u)) continue; if (onVia(X, p.u)) { onBit(bin && bin.has(p.u) ? mb : mj, X.rl.I.get(p.u)); continue; } const c = X.mesh[p.u]; if (onOpen(c)) { ok.push(p.u); try { if (bin && bin.has(p.u)) c.dc.send(d.b); else c.dc.send(j || (j = JSON.stringify(d.m))); } catch (er) {} } else to.push(p.u); }
      if (mb[0] || mb[1]) onRlSend(X, 1, mb, new Uint8Array(d.b)); if (mj[0] || mj[1]) onRlSend(X, 2, mj, new TextEncoder().encode(j || (j = JSON.stringify(d.m))));   /* الخادم الوسيط (البند 42) */
      /* زميل لم نتصل به: يوصله زميل ثالث متصل بنا نحن الاثنين. من اعتذر (nofw) نجرّب غيره. والمختصر يُمرَّر نصاً (b64) */
      if (to.length && ok.length && to.length <= ok.length && (X.fn = (X.fn || 0) + 1) % 2) for (const u of to) { const no = (X.nofw = X.nofw || {})[u] || {}, h = ok.find(k => !(no[k] > Date.now())); if (h) try { X.mesh[h].dc.send(JSON.stringify({fw:u, m:bin && bin.has(u) ? {u:ME.uid, b64:btoa(String.fromCharCode(...new Uint8Array(d.b)))} : d.m})); } catch (er) {} } }
  }
});
/* ---------- سجل أخطاء اللعبة وقياس الأجهزة (البندان 20 و23) ----------
   اللعبة في إطارها تبلّغ المنصة بالخطأ (k:'err') وبقياس جهازها (k:'tel')، والمنصة تكتبهما في القاعدة بلا اسم ولا معرّف طالب:
   err/<النسخة>/<بصمة الخطأ>/<معرّف الجهاز> = {m الرسالة, s مكانها, d نوع الجهاز, c حال اللعبة, at}: الخطأ نفسه يُكتب مرة واحدة من كل جهاز (القواعد ترفض الثانية).
   tel/<النسخة>/<معرّف الجهاز> = {d نوع الجهاز, ld زمن التحميل بالثواني, fps السلاسة, lo أضعف اللحظات, q الجودة, c, at}: مرة واحدة من كل جهاز مع كل نسخة.
   معرّف الجهاز رقم عشوائي تحفظه اللعبة في جهازها. يقرؤهما المدير وحده (تبويب «أخطاء اللعبة والقياس» في صفحة الأونلاين). وتردّ المنصة على اللعبة بأنه كُتب (repok) فلا تعيده */
const onKeyS = (v, n) => String(v == null ? '' : v).replace(/[^0-9A-Za-z_-]/g, '').slice(0, n), onStr = (v, n) => String(v == null ? '' : v).replace(/\s*[\r\n]+\s*/g, ' | ').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
const onHash = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0; return h.toString(36); };
async function onRep(d, f) {
  try {
    if (!ME || !ME.uid) return; const db = await onDb(), v = onKeyS(d.v, 12), dev = onKeyS(d.dev, 20); if (!v || !dev) return;
    let p, o;
    if (d.k === 'err') { const m = onStr(d.m, 380); if (!m) return; p = `err/${v}/${onKeyS(d.h, 16) || onHash(m)}/${dev}`; o = {m, d:onStr(d.d, 280) || '?', at:db.stamp}; const st = onStr(d.s, 880), c = onStr(d.c, 180); if (st) o.s = st; if (c) o.c = c; }
    else { p = `tel/${v}/${dev}`; o = {d:onStr(d.d, 280) || '?', at:db.stamp}; for (const k of ['ld', 'fps', 'lo']) if (d[k] != null && isFinite(+d[k]) && +d[k] >= 0) o[k] = Math.min(100000, Math.round(+d[k] * 10) / 10); const q = onStr(d.q, 60), c = onStr(d.c, 180); if (q) o.q = q; if (c) o.c = c; }
    let done = true; try { await db.set(p, o); } catch (e) { done = /permission/i.test(String((e && (e.code || e.message)) || e)); }   /* مرفوض لأنه مكتوب من قبل: كأنه كُتب */
    if (done && f && f.contentWindow) f.contentWindow.postMessage({k:'repok', t:d.k, h:d.h || ''}, '*');
  } catch (e) { console.warn('rep', e); }
}
/* حجز السيارة ولونها ذرّياً: لا يتشابه اثنان ولو اختارا في اللحظة نفسها */
async function onPick(X, m) {
  const k = m.c + '_' + (m.col | 0); if (k === X.pick) return; X.want = k; const p = `rooms/${X.id}/picks/`;
  const r = await ON.db.tx(p + k, v => (v == null || v === ME.uid ? ME.uid : undefined)); if (ON.room !== X) return;
  if (X.want !== k) { if (r.ok) ON.db.del(p + k); return; }
  if (!r.ok) return onTaken(X);
  const old = X.pick; X.pick = k; X.disc.push(ON.db.disc(p + k)); if (old) ON.db.del(p + old);
}
function onTaken(X) { onFrame({k:'taken', list:Object.entries(X.picks).filter(([, u]) => u !== ME.uid).map(([k, u]) => { const i = k.lastIndexOf('_'); return {u, c:k.slice(0, i), col:+k.slice(i + 1)}; })}); }

/* ---------- الأسئلة المشتركة: عشرة معاً، كلٌّ في منطقته، والقائمة واحدة للجميع في st/z ----------
   k رقم القائمة · rd رقم بدء اللعب · r الجولة · at بدؤها · q الأسئلة {q, o:[[الخيار, x, y, z]…], a الصحيح, t نوع المنطقة, c موضعها, d من أجابه, x الخيارات التي أُسقطت} · sc النتائج */
const onShuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
async function onQs(ids) {
  const L = await Promise.all((ids || []).map(id => API.get('banks', id).catch(e => { console.warn('bank', id, e); return null; }))), out = [];
  L.forEach(b => ((b && b.questions) || []).forEach(q => { const o = (q.opts || []).map(x => String(x == null ? '' : x).trim()); if (q.q && o.filter(Boolean).length === o.length && o.length > 1 && o.length < 5 && q.a >= 0 && q.a < o.length) out.push({q:String(q.q).trim(), o, a:+q.a}); }));
  return out;
}
/* المناطق: موزّعة بالتساوي على الخريطة ومنوّعة، وفيها منحدر قفز، ولا تتكرر مناطق القائمة السابقة ما أمكن */
function onZones(Z, n, prev) {
  const used = new Set((prev || []).map(q => q.c.join())), fresh = Z.filter(z => !used.has(z.c.join())), P = onShuf(fresh.length >= n * 2 ? fresh : Z), out = [], cnt = {}, d = (a, b) => Math.hypot(a.c[0] - b.c[0], (a.c[1] - b.c[1]) * 2, a.c[2] - b.c[2]);
  const R = onShuf(Z.filter(z => z.t === 'ramp'))[0]; if (R && n > 3) { out.push(R); cnt.ramp = 1; }
  while (out.length < n && P.length) { let bi = -1, bs = -1; P.forEach((z, i) => { if (out.includes(z) || (z.t === 'ramp' && cnt.ramp)) return; const s = (out.length ? Math.min(...out.map(o => d(o, z))) : 1) / (1 + .45 * (cnt[z.t] || 0)); if (s > bs) { bs = s; bi = i; } }); if (bi < 0) break; const z = P.splice(bi, 1)[0]; out.push(z); cnt[z.t] = (cnt[z.t] || 0) + 1; }
  return out;
}
function onList(X, prev, p, gold) {
  const n = gold ? 1 : Math.min(ON.NQ, X.qs.length, X.zones.length), L = [];
  /* السؤال الذهبي (البند 40): سؤال واحد، في المكان الذي اقترحته اللعبة (أوسط ما يكون بين السيارات)، وإلا في مكان غير أماكن القائمة السابقة. لا يكون فوق منحدر قفز */
  let Z; if (gold) { const g = X.zones[X.gz], fit = z => z && z.t !== 'ramp' && !z.air; Z = [fit(g) ? g : onZones(X.zones.filter(fit), 1, prev)[0]]; if (!Z[0]) return L; } else Z = onZones(X.zones, n, prev);
  /* ترتيب الأسئلة واحد في اللعبة كلها (من رقمها)، فإذا انتهت أُعيدت من أولها */
  if (!X.ord) { let h = 7; for (const c of X.id) h = (h * 31 + c.charCodeAt(0)) >>> 0; X.ord = X.qs.map((q, i) => [Math.imul(h ^ (i + 1) * 2654435761, 1597334677) >>> 0, i]).sort((a, b) => a[0] - b[0]).map(v => v[1]); }
  for (let i = 0; i < n; i++) { const q = X.qs[X.ord[(p + i) % X.ord.length]], or = onShuf(q.o.map((_, k) => k)), z = Z[i], B = onShuf(z.b); L.push(Object.assign({q:q.q, a:or.indexOf(q.a), t:z.t, c:z.c, o:or.map((k, j) => [q.o[k], ...B[j]])}, gold ? {gold:1} : {})); }
  return L;
}
function onQuiz(X) {
  const st = X.st || {}, z = st.z, now = ON.db.now();
  if (X.ready && st.play) { const j = JSON.stringify(z || null); if (j !== X.zj) { X.zj = j; onFrame({k:'quiz', z:z || null, now}); } const pj = JSON.stringify(st.pc || null); if (pj !== X.pj) { X.pj = pj; onFrame({k:'pieces', pc:st.pc || null}); } } else X.zj = X.pj = undefined;
  onPieces(X, st, now);
  if (X.listen || !st.play || !X.zones || !X.zones.length || !X.qs || !X.qs.length || X.zb) return;
  const fresh = !z || z.rd !== st.rd, over = !fresh && now >= z.at + z.len + ON.BREAK, all = !fresh && !over && now < z.at + z.len && z.q.every(q => q.d);
  if (!fresh && !over && !all) { X.due = 0; return; }
  /* يكتبها أسبقهم مقعداً، والباقون احتياط بعده */
  if (!X.due) X.due = now; const me = onCars(X).sort((a, b) => a.at - b.at || (a.u < b.u ? -1 : 1)).findIndex(p => p.u === ME.uid); if (now - X.due < (all ? 1500 : 0) + Math.min(12, Math.max(0, me)) * 250) return;
  /* بعد كل قائمة أُجيبت كلها: السؤال الذهبي، سؤال واحد للجميع؛ وبعده القائمة التالية */
  X.zb = true; const key = z ? z.k : '', p = z && !fresh ? z.p : 0, T = X.meta.type !== 'solo'; let q = all && !z.g ? onList(X, z.q, p, true) : [], gold = q.length > 0; if (!gold) q = onList(X, z && z.q, p);
  const n = {k:uidGen(), rd:st.rd, r:fresh ? 1 : over ? z.r + 1 : z.r, at:all ? z.at : now, len:ON.LEN, p:p + q.length, q, sc:null, team:T, names:X.meta.type === 'all' ? X.meta.names : {a:onTeamName(X, 'a'), b:onTeamName(X, 'b')}}; if (gold) n.g = 1;
  ON.db.tx(`rooms/${X.id}/st/z`, v => { if ((v ? v.k : '') !== key && v != null) return undefined; const w = Object.assign({}, n); w.sc = all && v ? v.sc || null : null; if (over && v && v.sc) w.last = v.sc; return w; }).catch(e => console.warn('quiz', e)).then(() => { X.zb = false; X.due = 0; });
}
/* أسقط اللاعب لوحة: الأسبق وحده تُحسب له، ثم يُحدّث نتيجته */
async function onAns(X, d) {
  if (!(await onSteady(X))) return;
  const z = X.st && X.st.z, q = z && z.k === d.key && z.q[d.i]; if (!q || X.listen || ON.db.now() >= z.at + z.len) return;
  const p = `rooms/${X.id}/st/z/`, ok = d.o === q.a, w = {u:ME.uid, n:X.me.n, tm:X.me.tm || ''};
  const r = await ON.db.tx(p + (ok ? `q/${d.i}/d` : `q/${d.i}/x/o${d.o}`), v => (v == null ? w : undefined)); if (!r.ok) return;
  if (X.lg) { const k = ok ? 'c' : 'w'; X[k + 'n'] = (X[k + 'n'] || 0) + 1; ON.db.set(X.lg + '/' + k, X[k + 'n']).catch(() => {}); ON.db.set(`loga/${X.meta.day}/${X.id}/${X.sid}/${uidGen()}`, {q:q.q, o:q.o[d.o][0], r:q.o[q.a][0], k:ok ? 1 : 0, at:ON.db.now()}).catch(e => console.warn('loga', e)); }
  let gain = 0; const r2 = await ON.db.tx(p + 'sc/' + ME.uid, v => { const n = onScore(v, X, ok ? (q.gold ? ON_PT.gold : ON_PT.ok) : -1); gain = n.p - onPts(v); return n; }); if (r2.ok) onLogPts(X, gain);
}
/* النقاط (البند 40): الإجابة الصحيحة 10، وكل خامس إجابة صحيحة متتالية 50 إضافية ثم يبدأ العد من جديد (الخاطئة تصفّره)، والسؤال الذهبي 50.
   اللعبة تعدّ بالطريقة نفسها في اللعب الفردي (PT في 07-boards.js): من غيّر واحدة غيّر الأخرى.
   نتيجة اللاعب: c الصحيحة · w الخاطئة · s الصحيحة المتتالية · p النقاط. g ما تجلبه إجابة صحيحة (سالب: إجابة خاطئة، صفر: لا إجابة)، وadd نقاط قطعة مبعثرة */
const ON_PT = {ok:10, gold:50, run:5, more:50};
const onPts = v => (v ? (v.p != null ? +v.p || 0 : (v.c || 0) * ON_PT.ok) : 0);   /* نقاط نتيجة: المكتوبة، ولمن كتبتها صفحة أقدم (بلا نقاط) كل إجابة صحيحة بعشر */
/* سجل المعلم يحفظ مع عدد الصحيحة والخاطئة نقاط الطالب في جلسته كلها (p: تُجمع عبر الجولات)، فنتيجة اللعبة فيه بالنقاط التي رآها الطلاب */
function onLogPts(X, gain) { if (!(gain > 0)) return; onWkAdd(gain); if (!X.lg) return; X.pn = (X.pn || 0) + gain; ON.db.set(X.lg + '/p', X.pn).catch(() => {}); }
function onScore(v, X, g, add) {
  const o = v || {}; let c = o.c || 0, w = o.w || 0, s = o.s || 0, p = onPts(v) + (add || 0);
  if (g > 0) { c++; p += g; if (++s >= ON_PT.run) { s = 0; p += ON_PT.more; } } else if (g < 0) { w++; s = 0; }
  return {n:X.me.n, tm:X.me.tm || '', c, w, s, p};
}
/* ---------- لاعب الأسبوع (من قرار البند 40) ----------
   نقاط الطالب في ألعاب الأونلاين كلها تُجمع له عند شعبته أسبوعاً بأسبوع (من الأحد إلى السبت بتوقيت قطر):
   wk/<مفتاح الشعبة>/<تاريخ أحد الأسبوع>/<معرّف دخوله> = {n اسمه, u معرّفه في صفه, p نقاطه, t وقت آخر زيادة}. يكتب كل طالب خانته هو فقط (قواعد القاعدة)،
   وزياداته تُجمع ثلاث ثوانٍ ثم تُكتب مرة واحدة. في صفحة الأونلاين: «لاعب الأسبوع الماضي» صاحب أكثر نقاطه، و«متصدر هذا الأسبوع» حتى الآن. عند التعادل يتقدم من بلغ نقاطه أولاً */
const onWeek = (t, back) => { const d = new Date(t + 3 * 3600000); d.setUTCDate(d.getUTCDate() - d.getUTCDay() - 7 * (back || 0)); return d.toISOString().slice(0, 10).replace(/-/g, ''); };
function onWkAdd(gain) { if (!ON.db || !ME || ME.role !== 'student' || !ME.cuid || !(gain > 0)) return; const W = ON.wkq || (ON.wkq = {q:0, t:0}); W.q += gain; if (!W.t) W.t = setTimeout(onWkPut, 3000); }
async function onWkPut() {
  const W = ON.wkq; if (!W) return; clearTimeout(W.t); W.t = 0; const q = W.q; if (!(q > 0) || !ON.db || !ME || !ME.cuid) return; W.q = 0;
  const n = String(ME.cname || ME.name || '').trim().slice(0, 70);
  try { const r = await ON.db.tx(`wk/${onKey(ME.teacherId, ME.cls)}/${onWeek(ON.db.now())}/${ME.uid}`, v => ({n, u:ME.cuid, p:Math.min(9999999, ((v && +v.p) || 0) + q), t:ON.db.now()})); if (!r.ok) throw new Error('wk'); }
  catch (e) { W.q += q; if (!W.t) W.t = setTimeout(onWkPut, 20000); }   /* لم تُكتب (انقطاع مثلاً): تبقى في الانتظار وتُعاد المحاولة */
}
addEventListener('pagehide', () => { if (ON.wkq && ON.wkq.q > 0) onWkPut(); });
/* صاحب أكثر النقاط في أسبوع: خانات الطالب الواحد (إن دخل بحسابين) تُجمع بمعرّفه في صفه */
const onWkTop = W => { const M = {}; for (const id in W || {}) { const v = W[id]; if (!v || !(+v.p > 0)) continue; const m = M[v.u || id] || (M[v.u || id] = {n:'', p:0, t:0}); m.p += +v.p; m.t = Math.max(m.t, +v.t || 0); if (v.n) m.n = String(v.n); } return Object.values(M).sort((a, b) => b.p - a.p || a.t - b.t)[0] || null; };
/* ما مسحه المعلم من نقاط الأسبوع لا يُحذف من القاعدة، بل يُطرح مما يُعرض: cfg/<المعلم>/wz/<مفتاح الشعبة> = {t وقت آخر تصفير كامل، w:{أسبوع:{خانة: نقاط ممسوحة}}} */
const onWkNet = (W, z) => { if (!W || !z) return W; const R = {}; for (const id in W) R[id] = W[id] && z[id] ? Object.assign({}, W[id], {p:(+W[id].p || 0) - z[id]}) : W[id]; return R; };
const onWkPts = p => (p >= 1000 ? p.toLocaleString('en-US') + ' نقطة' : onNum(p, 'نقطة واحدة', 'نقطتان', 'نقاط', 'نقطة'));
const onWkBox = () => { const W = ON.wk || {}, cf = ON.cfg[ME.teacherId]; if (cf === undefined) return ''; const z = (((cf || {}).wz || {})[onKey(ME.teacherId, ME.cls)] || {}).w || {}, a = onWkTop(onWkNet(W.last, z[W.kl])), b = onWkTop(onWkNet(W.now, z[W.kn])), c = (ic, t, x, g) => `<span class="onwk-c${g ? ' g' : ''}">${ic} ${t}: <b>${esc(x.n)}</b> <i>${onWkPts(x.p)}</i></span>`; return a || b ? `<div class="onwk">${a ? c('🏆', 'لاعب الأسبوع الماضي', a, 1) : ''}${b ? c('⭐', 'متصدر هذا الأسبوع', b) : ''}</div>` : ''; };
/* ---------- القطع المبعثرة (البند 40): خمس قطع في الخريطة كلها، على كل قطعة رقمها من 1 إلى 10 وهو نقاطها، ومن سبق إليها أخذها وحده. إذا أُخذت كلها ظهرت خمس جديدة.
   في st/pc: k رقم المجموعة · L القطع [[النقاط, x, y, z]…] · t من أخذ كل قطعة {p0:{u,n}…}. الأماكن من اللعبة (spots مع المناطق): أماكن تصل إليها السيارة ---------- */
const ON_PCW = [25, 19, 14.4, 11, 8.33, 6.27, 4.71, 3.54, 2.66, 2];   /* كم مرة يأتي كل رقم: الواحد نحو مرة في كل أربع، والخمسة مرة في كل اثنتي عشرة، والعشرة مرة في كل خمسين (القائمة نفسها في اللعبة: PCW في 25c-pieces.js) */
function onPieces(X, st, now) {
  if (X.listen || !st.play || !X.spots || X.spots.length < 5 || X.pb) return; const pc = st.pc, n = pc && pc.L ? pc.L.length : 0;
  if (n && Object.keys(pc.t || {}).length < n) { X.pdue = 0; return; }
  /* يكتبها أسبقهم مقعداً، والباقون احتياط بعده (كقائمة الأسئلة) */
  if (!X.pdue) X.pdue = now; const me = onCars(X).sort((a, b) => a.at - b.at || (a.u < b.u ? -1 : 1)).findIndex(p => p.u === ME.uid); if (now - X.pdue < (n ? 1200 : 0) + Math.min(12, Math.max(0, me)) * 250) return;
  /* متباعدة ما أمكن، وليست عند لوحات سؤال قائم */
  X.pb = true; const key = pc ? pc.k : '', busy = ((st.z && st.z.q) || []).filter(q => !q.d).map(q => q.c), S = onShuf(X.spots), L = [], d = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  for (const gap of [150, 90, 40, 0]) { for (const s of S) { if (L.length >= 5) break; if (L.includes(s) || busy.some(c => d(c, s) < 60) || L.some(q => d(q, s) < gap)) continue; L.push(s); } if (L.length >= 5) break; }
  const val = () => { let r = Math.random() * 96.91; for (let i = 0; i < 10; i++) { r -= ON_PCW[i]; if (r < 0) return i + 1; } return 1; };
  if (!L.length) { X.pb = false; return; }
  ON.db.tx(`rooms/${X.id}/st/pc`, v => ((v ? v.k : '') !== key && v != null ? undefined : {k:uidGen(), L:L.map(s => [val(), s[0], s[1], s[2]])})).catch(e => console.warn('pieces', e)).then(() => { X.pb = false; X.pdue = 0; });
}
/* بلغ اللاعب قطعة: الأسبق وحده تُحسب له، ونقاطها تُضاف إلى نقاطه في الجولة الجارية */
async function onPiece(X, d) {
  if (!(await onSteady(X))) return;
  const st = X.st || {}, pc = st.pc, z = st.z, it = pc && pc.k === d.key && pc.L && pc.L[d.i]; if (!it || X.listen || !z || ON.db.now() >= z.at + z.len) return;
  const r = await ON.db.tx(`rooms/${X.id}/st/pc/t/p${d.i | 0}`, v => (v == null ? {u:ME.uid, n:X.me.n} : undefined)); if (!r.ok) return;
  const r2 = await ON.db.tx(`rooms/${X.id}/st/z/sc/${ME.uid}`, v => onScore(v, X, 0, +it[0] || 0)); if (r2.ok) onLogPts(X, +it[0] || 0);
}
/* دروس اللعبة: كل ما أظهره المعلم للشعبة؛ وفي تحدي الصفوف المشترك بين الشعبتين. لا يُحسب إلا درس فيه أسئلة */
async function onLs(P) {
  if (!CAT.length) await loadCatalog(); let L = null;
  for (const [tid, cls] of P) { const s = await (ME.capi || API).get('tshow', tid).catch(() => null) || {}, A = Object.keys(s.lessons || {}).filter(id => (s.lessons[id] || []).includes(cls)); L = L ? L.filter(id => A.includes(id)) : A; }
  return (L || []).filter(id => ((CAT.find(l => l.id === id) || {}).bankCount || 0) > 0);
}
const onNoQ = vs => toast(vs ? 'لا توجد دروس مشتركة فيها أسئلة بين الصفين الآن' : 'لا توجد دروس ظاهرة فيها أسئلة لهذه الشعبة. أظهر درساً أولاً', 5000);

/* ---------- الصوت: المايك العام يوقف الجميع، ومايك الفريق يوقف فريقه ---------- */
async function onMicOn(X, scope) {
  const ch = scope === 'team' && X.me.tm ? X.me.tm : 'all'; if (!onMay('mic')) return onFrame({k:'micno'});
  const free = v => !v || v.u === ME.uid || ON.db.now() - v.at > 11500;
  const T = X.listen && onIsT();
  if (!T && ch !== 'all' && !free(X.talk.all)) return onFrame({k:'micno'});
  const r = await ON.db.tx(`rooms/${X.id}/talk/${ch}`, v => (T || free(v) ? Object.assign({u:ME.uid, at:ON.db.now()}, T ? {f:1, n:X.me.n} : {}) : undefined));
  if (!r.ok || ON.room !== X) return onFrame({k:'micno'});
  if (T) { clearInterval(X.iv); X.iv = setInterval(() => { if (ON.room === X && X.mic === ch) ON.db.set(`rooms/${X.id}/talk/${ch}`, {u:ME.uid, at:ON.db.now(), f:1, n:X.me.n}); }, 5000); }
  X.mic = ch; X.micD = ON.db.disc(`rooms/${X.id}/talk/${ch}`);
  try { const s = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true, autoGainControl:true}}); if (X.mic !== ch || ON.room !== X) return s.getTracks().forEach(t => t.stop()); X.stream = s; onSend(X); }
  catch (e) { console.warn(e); toast('لم يُسمح بالمايك. اسمح به من إعدادات المتصفح ثم حاول مرة أخرى', 5000); onFrame({k:'micno'}); onMicOff(X); }
}
/* إلى من يذهب صوتي: زملاء الفريق (والمعلم دائماً)، أو الجميع */
function onSend(X) {
  const tr = X.stream && X.stream.getAudioTracks()[0], to = p => !!(tr && p && !p.pv && (X.mic === 'all' || p.t || p.tm === X.mic)), m = [0, 0];
  for (const u in X.mesh) { const c = X.mesh[u]; const t = to(X.players[u]) && !onVia(X, u) ? tr : null; if (c.snd && c.tk !== t) { c.tk = t; c.snd.replaceTrack(t).catch(() => { c.tk = undefined; }); } }
  if (tr && X.rl.on) for (const [u, i] of X.rl.I) if (to(X.players[u]) && onVia(X, u)) onBit(m, i); X.vm = m; m[0] || m[1] ? onVoxOn(X) : onVoxOff(X);   /* البند 42 */
}
function onMicOff(X) {
  const ch = X.mic; if (!ch) return; X.mic = ''; clearInterval(X.iv); if (X.stream) { X.stream.getTracks().forEach(t => t.stop()); X.stream = null; } onSend(X); if (X.micD) X.micD();
  ON.db.tx(`rooms/${X.id}/talk/${ch}`, v => (!v || v.u === ME.uid ? null : undefined)).catch(() => {});
}
function onTalk(X, t) {
  for (const ch of new Set(['all', 'a', 'b', ...Object.keys(X.talk || {}), ...Object.keys(t)])) { const o = X.talk[ch], n = t[ch], say = (v, on) => { if (v.u !== ME.uid) onFrame({k:'peer', m:{u:v.u, mic:ch === 'all' ? 'all' : 'team', tm:ch === 'all' ? '' : ch, on, at:v.at, f:v.f || 0, n:v.n || (X.players[v.u] || {}).n || ''}}); };
    if (o && (!n || n.u !== o.u)) say(o, 0); if (n && (!o || n.u !== o.u || n.at !== o.at) && ON.db.now() - n.at < 11500) say(n, 1); }
  X.talk = t; onTick(X);
}

/* ---------- الاتصال المباشر بين الأجهزة ---------- */
const onOpen = c => !!(c && c.dc && c.dc.readyState === 'open');
/* مراقبة الاتصال: من لم تنفتح بيني وبينه قناة في 12 ثانية يصير ما بيننا عبر الخادم الوسيط إن كان يعمل (X.rl.V، وهو يصل إلى الحكم نفسه عنده)، وإلا أوصل بيننا زميل ثالث.
   ومن لم تنفتح له قناة مع أحد قط، وهم اثنان فأكثر، فشبكته هي المانعة ولو لم يكشفها الفحص الأول: يُكتب ذلك في سجله (nb) فلا ينتظر الداخلون بعده.
   ومن لا يصل إلى أكثر من نصف زملائه بعد 45 ثانية (لا مباشرةً ولا عبر الخادم) يخرج برسالة */
function onCheck(X) {
  if (!X.in) return; const now = Date.now(), P = onPl(X).filter(p => p.u !== ME.uid), V = X.rl.V, ok = onRlOk(X); let good = 0, slow = 0, bad = 0; X.lost = X.lost || {};
  for (const u of [...Object.keys(X.lost), ...V]) if (!P.some(p => p.u === u)) { delete X.lost[u]; V.delete(u); }
  if (document.hidden || !navigator.onLine || X.conn === false || now - (X.onAt || 0) < 30000) { X.lost = {}; return; }   /* غائب عن الشاشة أو منقطع أو عائد للتوّ من انقطاع: القنوات تُبنى من جديد، فلا حكم الآن */
  for (const p of P) { const o = onOpen(X.mesh[p.u]); if (o) { X.dir = true; V.delete(p.u); } if (o || onVia(X, p.u)) { delete X.lost[p.u]; good++; continue; }
    const t = now - (X.lost[p.u] = X.lost[p.u] || now); if (t >= RL.SLOW) { slow++; if (ok) V.add(p.u); } if (t >= ON.BLOCK) bad++; }
  if (ok && !X.dir && !X.me.nb && slow > good && slow + good >= 2) { X.me.nb = 1; ON.nb = true; ON.netAt = now; X.lost = {}; toast(ON_NBMSG, 5000); ON.db.set(`rooms/${X.id}/players/${ME.uid}`, X.me).catch(() => {}); return; }
  if (bad > good && bad + good >= 2) { ON.netAt = 0; onLeave(true); onSay('📡 تعذّر الاتصال بزملائك', ON_NETMSG); }
}
/* ---------- انقطاع الشبكة ونوم الجهاز (البند 44) ----------
   حين ينقطع اتصال اللاعب ينفّذ الخادم ما سُجّل للانقطاع: يحذف سجله ومقعده (فيراه زملاؤه خرج). كان اللاعب عند عودة اتصاله يُخرَج من لعبته. الآن يرجع وحده:
   onHold يثبّت وجوده (يسجّل ما يُحذف عند الانقطاع من جديد، ويحجز مقعده القديم إن بقي خالياً وإلا أول خالٍ، ويكتب سجله، ويصل سجل لعبه بما قبله)، وقنواته
   الميتة تُبنى من جديد (onRecall). نقاطه محفوظة في حال الجولة، ومكان سيارته في لعبته التي لم تُغلق. ويُبلَّغ اللاعب في لعبته بالانقطاع والعودة (k:'net').
   ونوم الجهاز انقطاع كذلك: عند فتحه يعود الاتصال فيجري هذا كله. إن امتلأت اللعبة أو انتهت في غيابه خرج برسالة */
const onLive = c => !!(c && onOpen(c) && c.pc.connectionState === 'connected'), onFresh = c => !!c && Date.now() - c.t0 < 6000;   /* قناة تعمل · اتصال بدأ للتوّ (يُترك ليكتمل) */
async function onHold(X) {
  if (ON.room !== X) return; if (X.holding) { X.again = true; return; } X.holding = true;   /* طلبٌ ثانٍ والأول جارٍ: يُعاد بعده */
  try {
    const p = `rooms/${X.id}/`, own = async q => (await ON.db.get(p + q)) === ME.uid || (await ON.db.tx(p + q, v => (v == null ? ME.uid : undefined))).ok || (await ON.db.get(p + q)) === ME.uid, claim = k => own('seats/' + k);   /* لي، أو خالٍ فأحجزه */
    if (!(await ON.db.get(p + 'meta'))) { if (ON.room === X) onLeave(true, 'انتهت اللعبة في غيابك'); return; }
    if (X.sq && !(await claim(X.sq))) { const t = X.me.tm; X.sq = ''; for (let i = 0; i < ON.ALLMAX && !X.sq; i++) if (await claim(`q${t}_${i}`)) X.sq = `q${t}_${i}`; if (!X.sq) { if (ON.room === X) onLeave(true, 'انقطع اتصالك، واكتمل عدد شعبتك في غيابك'); return; } }
    if (X.seat >= 0 && !(await claim('s' + X.seat))) { const [from, to] = X.meta.type === 'vs' ? (X.me.tm === 'a' ? [0, ON.VSMAX] : [ON.VSMAX, 2 * ON.VSMAX]) : [0, ON.MAX]; X.seat = -1; for (let i = from; i < to && X.seat < 0; i++) if (await claim('s' + i)) X.seat = i;
      if (X.seat < 0) { if (X.sq) ON.db.del(p + 'seats/' + X.sq).catch(() => {}); if (ON.room === X) onLeave(true, 'انقطع اتصالك، وامتلأت اللعبة في غيابك'); return; } }
    if (ON.room !== X) return;
    X.disc = [ON.db.disc(p + 'players/' + ME.uid), ON.db.disc('on/' + ME.uid)]; if (X.seat >= 0) X.disc.push(ON.db.disc(p + 'seats/s' + X.seat)); if (X.sq) X.disc.push(ON.db.disc(p + 'seats/' + X.sq));
    if (X.pick) { if (await own('picks/' + X.pick)) X.disc.push(ON.db.disc(p + 'picks/' + X.pick)); else X.pick = ''; }   /* سيارته ولونها: يُحجزان له من جديد إن لم يأخذهما غيره في غيابه */
    ON.db.set('on/' + ME.uid, X.id).catch(() => {}); await ON.db.set(p + 'players/' + ME.uid, X.me);
    if (ON.room !== X || !(await ON.db.get(p + 'meta'))) {   /* خرج، أو حُذفت اللعبة، والسجل يُكتب: لا يبقى له أثر */
      for (const q of ['players/' + ME.uid, X.seat >= 0 && 'seats/s' + X.seat, X.sq && 'seats/' + X.sq, X.pick && 'picks/' + X.pick]) if (q) ON.db.del(p + q).catch(() => {});
      X.disc.forEach(f => f && f()); if (!ON.room) ON.db.del('on/' + ME.uid).catch(() => {}); if (ON.room === X) onLeave(true, 'انتهت اللعبة في غيابك'); return; }
    if (X.lg) { ON.db.del(X.lg + '/out').catch(() => {}); X.lgD = ON.db.discAt(X.lg + '/out'); }   /* سجل لعبه يتصل بما قبله: دخول واحد لا دخولان */
    if (X.gone) { X.gone = false; for (const u in X.mesh) { const c = X.mesh[u]; try { c.pc.close(); } catch (e) {} if (c.au) c.au.remove(); delete X.mesh[u]; } onMesh(X); }   /* زملائي أغلقوا قنواتهم معي حين رأوني خرجت: تُبنى كلها من جديد */
  } catch (e) { console.warn('hold', e); } finally { X.holding = false; if (X.again) { X.again = false; if (ON.room === X) onHold(X); } }
}
/* كتابة الإجابات والقطع ترفضها القاعدة ممن ليس له سجل في اللعبة: من أجاب وهو منقطع تنتظر إجابته حتى يرجع سجله (دقيقتين على الأكثر)، ثم تُحسب إن لم يسبقه غيره */
const onSteady = async X => { for (let i = 0; i < 480 && ON.room === X && (X.conn === false || X.holding); i++) await new Promise(ok => setTimeout(ok, 250)); return ON.room === X && X.conn !== false; };
/* فُتح الجهاز بعد نوم أو عادت شبكته: قد يكون الاتصال القديم ميتاً ولم يُكتشف بعد (قد تمضي على اكتشافه دقيقة)، فيُسأل الخادم: إن لم يردّ في خمس ثوانٍ فُتح اتصال جديد
   فجرى ما في onBack، وإن ردّ أُصلحت القنوات المباشرة وحدها */
async function onWake() { const X = ON.room; if (!X || X.waking || !ON.db.ping) return; X.waking = true; X.onAt = Date.now(); try { if (await ON.db.ping(5000)) { await new Promise(ok => setTimeout(ok, 1500)); if (ON.room === X && X.conn && !X.holding) onRecall(X); } else if (ON.room === X && X.conn) ON.db.kick(); } catch (e) { console.warn('wake', e); } finally { X.waking = false; } }
document.addEventListener('visibilitychange', () => { if (document.hidden) { ON.hidAt = Date.now(); return; } if (ON.room && ON.room.rl) ON.room.rl.rx = Date.now(); if (ON.hidAt && Date.now() - ON.hidAt > 8000) onWake(); });
addEventListener('online', () => setTimeout(onWake, 1500));
/* عاد الاتصال بالقاعدة: يثبَّت الوجود، وتُبنى القنوات التي ماتت في الانقطاع فوراً بدل انتظار مهلها (يتصل الأصغر معرّفاً، والآخر يطلب منه أن يتصل) */
async function onBack(X) {
  onFrame({k:'net', on:true}); X.lost = {}; X.rl.n = X.rl.next = 0; await onHold(X); if (ON.room !== X) return;
  setTimeout(() => { if (ON.room === X && X.conn) onRecall(X); }, 2500);
}
function onRecall(X) {
  for (const p of onPl(X)) { const u = p.u, c = X.mesh[u]; if (u === ME.uid || onLive(c) || onFresh(c) || !onNeedPc(X, u)) continue;
    if (ME.uid < u) onCall(X, u, 0); else ON.db.set(`rooms/${X.id}/sig/${u}/${ME.uid}`, {t:'r', id:uidGen()}).catch(() => {}); }
}
/* ---------- الخادم الوسيط (البند 42) ----------
   حتى 15 في اللعبة: كل لاعب متصل بكل لاعب مباشرةً كما كان. ومن 16 يصير ذلك ثقيلاً على الجوال (29 اتصالاً، ومع كل واحد قناة صوت)، فتنتقل اللعبة وحدها إلى خادم
   وسيط في Cloudflare (مصدره relay/ في مستودع اللعبة): اتصال واحد لكل جهاز، يرسل إليه تقرير سيارته مرة فيوزعه على من يحتاجه، ومثله الصوت.
   عنوانه في القاعدة: relay = {url, on, min} ويكتبه المدير (تبويب «تخصيص خيارات الأونلاين»). بلا عنوان أو وهو موقوف: كل شيء كما كان.
   ومن تمنع شبكته الاتصال المباشر (nb في سجله، كشبكة المدرسة) يلعب عبره في أي لعبة: يدخله الجميع، ولا يمرّ به إلا ما بينه وبينهم، والباقون مباشرون فيما بينهم.
   ومثله اثنان لم تنفتح بينهما قناة في 12 ثانية (V، من onCheck): يدخلانه هما وحدهما.
   القرار لكل اثنين وحدهما: إن لزمهما (onCross) وكانا كلاهما على الخادم فعبره (onVia)، وإلا فقناة مباشرة بينهما (onNeedPc). فمن انقطع عن الخادم وحده عاد مباشراً وحده، وإن تعطّل
   الخادم أو انتهى رصيده اليومي عاد الجميع مباشرين. ولا تُغلق القنوات المباشرة إلا بعد ثبات الخادم، ولا يُترك الخادم إلا بعد أن تُفتح.
   st/rl في حال اللعبة: دخلت اللعبة الخادم، فمن جاء بعد أن نقص العدد قليلاً دخله مع الباقين (تعود مباشرةً حين يصيرون 12). */
const RL = {MIN:16, BACK:4, GRACE:2500, KEEP:8000, TRY:[300, 1000, 2000, 4000, 8000], REST:5 * 60000, DEAD:12000, PING:5000, SLOW:12000};
const onCross = (X, u) => X.rl.big || !!X.me.nb || !!(X.players[u] || {}).nb || X.rl.V.has(u), onVia = (X, u) => X.rl.on && X.rl.I.has(u) && onCross(X, u), onBit = (m, i) => { if (i < 32) m[0] = (m[0] | (1 << i)) >>> 0; else m[1] = (m[1] | (1 << (i - 32))) >>> 0; };
const onRlOk = X => !!(X.rc && X.rc.on === true && X.rc.url) && Date.now() >= (ON.rlNo || 0);
function onBig(X) { const n = onPl(X).length, m = (X.rc && +X.rc.min) || RL.MIN; return n >= m || (!!(X.st && X.st.rl) && n > m - RL.BACK); }
const onRlWant = X => onRlOk(X) && (X.rl.big || !!X.me.nb || X.rl.V.size > 0 || onPl(X).some(p => p.nb));
/* هل تلزم قناة مباشرة معه؟ في اللعبة الصغيرة دائماً. وفي الكبيرة: فقط إن لم يجمعنا الخادم، بعد مهلة قصيرة (قد يكون أحدنا داخلاً إليه الآن أو عائداً) */
function onNeedPc(X, u) { const r = X.rl; if (!window.RTCPeerConnection) return false; if (!onRlWant(X) || !onCross(X, u)) return true; if (onVia(X, u)) return false; return Date.now() - Math.max(r.w0 || 0, r.G.get(u) || 0, r.S.get(u) || 0) > RL.GRACE; }
function onRlay(X) {
  if (ON.room !== X) return; const r = X.rl, now = Date.now(); r.big = onBig(X); const want = onRlWant(X);
  if (want) { if (!r.w0) r.w0 = now; r.bye = 0; if (!r.ws && now >= r.next && X.conn !== false && navigator.onLine) onRlOpen(X); }
  else { r.w0 = 0;
    if (r.ws) { if (!r.bye) r.bye = now; if (!r.on || now - r.bye > RL.DEAD || onPl(X).every(p => p.u === ME.uid || onOpen(X.mesh[p.u]))) onRlEnd(X); }   /* عودة إلى المباشر: تُفتح القنوات والخادم ما زال يوصل، ثم يُترك */
  }
  if (X.in && X.rc && X.st && X.st.rl && !r.big) ON.db.tx(`rooms/${X.id}/st/rl`, v => (v ? null : undefined)).catch(() => {});
  onMesh(X);   /* من تلزمه الآن قناة مباشرة تُفتح */
  /* والاتصال يبدؤه الأصغر معرّفاً: إن لم يتصل بي (يظنني ما زلت على الخادم مثلاً) طلبتُه منه */
  for (const p of onPl(X)) { const u = p.u; if (u >= ME.uid || X.mesh[u] || !X.in || X.conn === false || !onNeedPc(X, u) || now - Math.max(r.G.get(u) || 0, r.S.get(u) || 0, r.A.get(u) || 0) < RL.GRACE + 3500) continue; r.A.set(u, now); ON.db.set(`rooms/${X.id}/sig/${u}/${ME.uid}`, {t:'r', id:uidGen()}).catch(() => {}); }
  if (!r.on) return;
  if (X.in && r.big && X.st && !X.st.rl) ON.db.tx(`rooms/${X.id}/st/rl`, v => (v ? undefined : 1)).catch(() => {});
  if (now - r.t1 > 20000) r.n = 0;   /* ثبت: المحاولات تُعدّ من جديد */
  if (r.pt ? now - r.pt > 7000 : now - (r.pl || 0) > RL.PING) { if (r.pt) return onRlLost(X, 1); r.pt = r.pl = now; r.pp = performance.now(); try { r.ws.send('?'); } catch (e) {} onRlSend(X, 9, [0xFFFFFFFF, 0xFFFFFFFF], new Uint8Array(1)); }
  if (r.I.size > 1 && now - r.rx > RL.DEAD && !document.hidden) return onRlLost(X, 2);   /* متصل، ولا يصل من زملائي شيء (كل جهاز يرسل علامة كل خمس ثوانٍ): الخادم لا يوصل */
  if (!r.bye) for (const u in X.mesh) if (onVia(X, u) && now - (r.T.get(u) || now) > RL.KEEP) { const c = X.mesh[u]; delete X.mesh[u]; try { c.pc.close(); } catch (e) {} if (c.au) c.au.remove(); }
}
async function onRlOpen(X) {
  const r = X.rl, id = r.id = uidGen(); r.next = Date.now() + 15000; let t = '', ws = null;
  try { t = API && API.token ? await API.token() : 'x.' + btoa(JSON.stringify({sub:ME.uid})).replace(/=+$/, '') + '.x'; if (ON.room !== X || r.id !== id || r.ws) return;
    ws = new WebSocket(String(X.rc.url).trim().replace(/^http/, 'ws').replace(/\/+$/, '') + '/r/' + X.id, ['tf1', t]); } catch (e) { console.warn('relay', e); if (ON.room === X && r.id === id) onRlLost(X, 0); return; }
  r.ws = ws; ws.binaryType = 'arraybuffer'; const T = setTimeout(() => { if (r.ws === ws && !r.on) onRlLost(X, 0); }, 7000);
  ws.onclose = e => { clearTimeout(T); if (r.ws === ws) onRlLost(X, e.code); }; ws.onerror = () => {};
  ws.onmessage = e => { if (ON.room !== X || r.ws !== ws) return; const now = Date.now();
    if (typeof e.data === 'string') {
      if (e.data === '!') { r.pt = 0; r.R.push(performance.now() - r.pp); if (r.R.length > 40) r.R.shift(); return; }
      const m = onParse(e.data); if (!m) return;
      if (m.k === 'hi') { clearTimeout(T); r.on = true; r.i = m.i; r.t1 = r.rx = now; r.pt = r.pl = 0; r.I = new Map(); r.U = []; r.T = new Map(); for (const [i, u] of m.L) { r.U[i] = u; if (u !== ME.uid) { r.I.set(u, i); r.T.set(u, now); } } }
      else if (m.k === 'in') { r.U[m.i] = m.u; r.I.set(m.u, m.i); r.T.set(m.u, now); r.G.delete(m.u); }
      else if (m.k === 'out') { if (r.U[m.i] === m.u) delete r.U[m.i]; if (r.I.get(m.u) === m.i) { r.I.delete(m.u); r.T.delete(m.u); r.G.set(m.u, now); } }
      if (X.mic) onSend(X); return; }
    r.rx = now; const h = new Uint8Array(e.data, 0, 2), u = r.U[h[1]]; if (!u || !X.players[u] || h[0] === 9) return; const b = e.data.slice(2);
    if (h[0] === 1) onFrame({k:'peer', u, b}); else if (h[0] === 2) { const m = onParse(new TextDecoder().decode(b)); if (m && m.u === u) onFrame({k:'peer', m}); } else if (h[0] === 3) onVox(X, u, b); };
}
/* الخط بطيء والرسائل متراكمة: التقرير القديم لا قيمة له، فيُترك (إلا الصوت) */
function onRlSend(X, k, m, b) { const r = X.rl; if (!r.on || r.ws.readyState !== 1 || r.ws.bufferedAmount > (k === 3 ? 60000 : 900)) return; const o = new Uint8Array(9 + b.length), d = new DataView(o.buffer); o[0] = k; d.setUint32(1, m[0], true); d.setUint32(5, m[1], true); o.set(b, 9); try { r.ws.send(o); r.tx = (r.tx || 0) + 1; } catch (e) {} }
function onRlDrop(X) { const r = X.rl, ws = r.ws, now = Date.now(); r.ws = null; r.on = false; r.id = ''; r.pt = 0; if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch (e) {} } for (const u of r.I.keys()) r.G.set(u, now); r.I = new Map(); r.U = []; r.T = new Map(); }
/* انقطع الخادم: يُعاد الاتصال به خمس مرات في ربع دقيقة (والقنوات المباشرة تُفتح في أثناء ذلك)، فإن لم يرجع تُرك خمس دقائق */
function onRlLost(X, code) {
  const r = X.rl, now = Date.now(); onRlDrop(X); if (code === 4001) { r.next = now + 60000; }   /* دخل الحساب نفسه من نافذة أخرى */
  else if (X.conn === false || !navigator.onLine) r.next = now + 1500; else { r.n++; if (r.n > RL.TRY.length || code === 2) { ON.rlNo = now + RL.REST; r.n = 0; } r.next = now + RL.TRY[Math.max(0, Math.min(r.n, RL.TRY.length) - 1)]; }
  if (X.mic) onSend(X); console.warn('relay lost', code, r.n);
}
const onRlMid = R => { const a = R.slice().sort((x, y) => x - y); return a.length ? Math.round(a[Math.floor(a.length / 2)]) : 0; };
function onRlEnd(X) { const r = X.rl; if (X.lg && r.R.length) ON.db.set(X.lg + '/rt', onRlMid(r.R)).catch(() => {}); onVoxOff(X); onRlDrop(X); if (X.mic && ON.room === X) onSend(X); }

/* الصوت عبر الخادم: مايك المتكلم يُقطَّع أعشار ثانية، 16 ألف عينة في الثانية بأربع بتّات للعينة (IMA ADPCM: 8 كيلوبايت في الثانية)، فيعمل في كل المتصفحات */
const ON_AS = [7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767], ON_AI = [-1, -1, -1, -1, 2, 4, 6, 8];
function onAdStep(q, c) { const s = ON_AS[q.i]; let d = s >> 3; if (c & 4) d += s; if (c & 2) d += s >> 1; if (c & 1) d += s >> 2; q.p = Math.max(-32768, Math.min(32767, q.p + (c & 8 ? -d : d))); q.i = Math.max(0, Math.min(88, q.i + ON_AI[c & 7])); return q.p; }
function onAdEnc(q, a) { const o = new Uint8Array(4 + (a.length >> 1)); new DataView(o.buffer).setInt16(0, q.p, true); o[2] = q.i; for (let k = 0; k < a.length; k++) { const s = ON_AS[q.i]; let d = a[k] - q.p, c = 0; if (d < 0) { c = 8; d = -d; } if (d >= s) { c |= 4; d -= s; } if (d >= s >> 1) { c |= 2; d -= s >> 1; } if (d >= s >> 2) c |= 1; onAdStep(q, c); o[4 + (k >> 1)] |= k & 1 ? c << 4 : c; } return o; }
function onAdDec(b) { const u = new Uint8Array(b), q = {p:new DataView(b).getInt16(0, true), i:Math.min(88, u[2])}, o = new Float32Array((u.length - 4) * 2); for (let k = 0; k < o.length; k++) o[k] = onAdStep(q, k & 1 ? u[4 + (k >> 1)] >> 4 : u[4 + (k >> 1)] & 15) / 32768; return o; }
function onAC() { const C = ON.ac || (ON.ac = new (window.AudioContext || window.webkitAudioContext)()); if (C.state !== 'running') C.resume().catch(() => {}); return C; }
/* مخرج الصوت: في الآيفون والآيباد من عنصر صوت، فلا يسكته زر الصامت (كالقنوات المباشرة) */
function onVoxOut(C) { if (ON.vo) return ON.vo; if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1)) { const D = C.createMediaStreamDestination(), a = ON.voa = document.createElement('audio'); a.autoplay = true; a.playsInline = true; a.srcObject = D.stream; document.body.appendChild(a); a.play().catch(() => {}); return ON.vo = D; } return ON.vo = C.destination; }
function onVoxOn(X) {
  if (X.vox || !X.stream) return; const C = onAC(), V = X.vox = {src:C.createMediaStreamSource(X.stream), k:C.createScriptProcessor(2048, 1, 1), z:C.createGain(), q:{p:0, i:0}, b:new Int16Array(1600), n:0, s:0, c:0, h:0}, step = C.sampleRate / 16000; V.z.gain.value = 0;
  V.k.onaudioprocess = e => { if (X.vox !== V) return; const a = e.inputBuffer.getChannelData(0); for (let j = 0; j < a.length; j++) { V.s += a[j]; V.c++; if (++V.h < step) continue; V.h -= step; V.b[V.n++] = Math.max(-32768, Math.min(32767, Math.round(V.s / V.c * 32767))); V.s = V.c = 0; if (V.n === 1600) { V.n = 0; onRlSend(X, 3, X.vm, onAdEnc(V.q, V.b)); } } };
  V.src.connect(V.k); V.k.connect(V.z); V.z.connect(C.destination);
}
function onVoxOff(X) { const V = X.vox; if (!V) return; X.vox = null; V.k.onaudioprocess = null; for (const n of [V.src, V.k, V.z]) try { n.disconnect(); } catch (e) {} }
function onVox(X, u, b) {
  if (onPv() || b.byteLength < 8 || !Object.values(X.talk || {}).some(t => t && t.u === u)) return;   /* لا يُسمع إلا من معه المايك الآن */
  const C = onAC(), a = onAdDec(b), f = C.createBuffer(1, a.length, 16000), V = (X.vi = X.vi || {})[u] || (X.vi[u] = {t:0, n:0}), now = C.currentTime; if (V.t < now + .02) V.t = now + .18; else if (V.t > now + .9) return;   /* مهلة تمتص تفاوت الوصول؛ وما تراكم يُسقط ليلحق */
  f.getChannelData(0).set(a); const s = C.createBufferSource(); s.buffer = f; s.connect(onVoxOut(C)); s.start(V.t); V.t += f.duration; V.n++;
}
function onMesh(X) {
  const P = onPl(X).filter(p => p.u !== ME.uid), has = new Set(P.map(p => p.u));
  for (const u in X.mesh) if (!has.has(u)) { const c = X.mesh[u]; try { c.pc.close(); } catch (e) {} if (c.au) c.au.remove(); delete X.mesh[u]; }
  for (const u of X.had || []) if (!has.has(u)) onFrame({k:'peer', m:{u, gone:1}}); X.had = has;   /* من خرج تختفي سيارته، ولو لم تكن بيننا قناة مباشرة */
  for (const p of P) if (!X.mesh[p.u] && ME.uid < p.u && onNeedPc(X, p.u)) onCall(X, p.u, 0);
  if (X.mic) onSend(X);
}
function onPc(X, u, id) {
  const pc = new RTCPeerConnection(ON_ICE), old = X.mesh[u], c = X.mesh[u] = {pc, id, n:(old && old.n) || 0, t0:Date.now()}; if (old) { try { old.pc.close(); } catch (e) {} if (old.au) old.au.remove(); }
  if (!onPv()) pc.ontrack = e => { const a = c.au || (c.au = document.createElement('audio')); a.autoplay = true; a.playsInline = true; a.srcObject = e.streams[0] || new MediaStream([e.track]); document.body.appendChild(a); a.play().catch(() => {}); };
  c.wire = dc => { c.dc = dc; dc.binaryType = 'arraybuffer'; dc.onmessage = ev => { if (ON.room !== X) return;
    if (typeof ev.data !== 'string') { if (ev.data instanceof ArrayBuffer) onFrame({k:'peer', u, b:ev.data}); return; }   /* تقرير مختصر: من القناة إلى اللعبة كما هو، وصاحبه صاحب القناة */
    const m = onParse(ev.data); if (!m) return;
    if (m.fw) { const t = X.mesh[m.fw]; try { if (onOpen(t)) t.dc.send(JSON.stringify(m.m)); else dc.send(JSON.stringify({nofw:m.fw})); } catch (e) {} return; }
    if (m.nofw) { X.nofw = X.nofw || {}; (X.nofw[m.nofw] = X.nofw[m.nofw] || {})[u] = Date.now() + 10000; return; }
    onFrame({k:'peer', m}); }; };
  pc.onconnectionstatechange = () => { if (ON.room !== X || X.mesh[u] !== c) return; if (pc.connectionState === 'connected') c.n = 0;   /* نجح: المحاولات الثلاث لكل انقطاع، لا للّعبة كلها (البند 44) */
    else if (pc.connectionState === 'failed' && ME.uid < u && c.n < 3 && onNeedPc(X, u)) onCall(X, u, c.n + 1); };
  return c;
}
const onGather = pc => new Promise(ok => { if (pc.iceGatheringState === 'complete') return ok(); const t = setTimeout(ok, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
async function onCall(X, u, n) {
  const c = onPc(X, u, uidGen()); c.n = n;
  try {
    c.snd = c.pc.addTransceiver('audio', {direction:'sendrecv'}).sender; c.wire(c.pc.createDataChannel('car', {ordered:false, maxRetransmits:0}));
    await c.pc.setLocalDescription(await c.pc.createOffer()); await onGather(c.pc); if (ON.room !== X || X.mesh[u] !== c) return;
    await ON.db.set(`rooms/${X.id}/sig/${u}/${ME.uid}`, {t:'o', id:c.id, s:c.pc.localDescription.sdp});
    setTimeout(() => { if (ON.room === X && X.mesh[u] === c && c.pc.connectionState !== 'connected' && c.n < 3 && onNeedPc(X, u)) onCall(X, u, c.n + 1); }, 20000);
  } catch (e) { console.warn('call', e); }
}
async function onSig(X, S) {
  for (const u in S) { const m = S[u]; if (!m || (X.sg = X.sg || {})[u] === m.id + m.t) continue; X.sg[u] = m.id + m.t; ON.db.del(`rooms/${X.id}/sig/${ME.uid}/${u}`).catch(() => {});
    try {
      if (m.t === 'r') { const r = X.rl; if (r.I.has(u)) { r.I.delete(u); r.T.delete(u); if (X.mic) onSend(X); } if (ME.uid < u && !onLive(X.mesh[u]) && !onFresh(X.mesh[u])) onCall(X, u, 0); continue; }   /* الزميل عاد من انقطاع ويطلب أن نتصل به من جديد */
      if (m.t === 'o') { const c = onPc(X, u, m.id); c.pc.ondatachannel = e => c.wire(e.channel); await c.pc.setRemoteDescription({type:'offer', sdp:m.s}); const t = c.pc.getTransceivers()[0]; if (t) { t.direction = 'sendrecv'; c.snd = t.sender; }
        await c.pc.setLocalDescription(await c.pc.createAnswer()); await onGather(c.pc); if (ON.room !== X || X.mesh[u] !== c) continue; await ON.db.set(`rooms/${X.id}/sig/${u}/${ME.uid}`, {t:'a', id:m.id, s:c.pc.localDescription.sdp}); if (X.mic) onSend(X); }
      else { const c = X.mesh[u]; if (c && c.id === m.id) { await c.pc.setRemoteDescription({type:'answer', sdp:m.s}); if (X.mic) onSend(X); } }
    } catch (e) { console.warn('sig', e); } }
}

/* ================= صفحات الطالب ================= */
/* متابعة لعبة مفتوحة: عددها وأسماء من فيها */
function onWatch(k, slot, cb) { onSub(`open/${k}/${slot}`, rid => { const id = k + '/' + slot; ON.open[id] = rid; if (rid) onWatchRoom(rid, cb); cb(); }); }
function onWatchRoom(rid, cb) { if (ON.live[rid]) return; const R = ON.live[rid] = {id:rid}; for (const p of ['meta', 'players', 'st/play', 'st/z/at']) onSub(`rooms/${rid}/${p}`, v => { if (p === 'st/play') R.st = {play:v}; else if (p === 'st/z/at') R.zat = +v || 0; else R[p] = v; cb(); }); }
const onGet = (k, slot) => { const R = ON.live[ON.open[k + '/' + slot]]; return onAlive(R) ? R : null; };
async function openOnline(v) {
  ON.back = curScreen(); if (ON.back === 'scrOnline') ON.back = ON.back0; ON.back0 = ON.back; ON.v = v || 'home'; showScreen('scrOnline'); $('#onBody')._h = null; $('#onBody').innerHTML = '<p>⏳ جارٍ التحميل…</p>';   /* _h: ما رُسم آخر مرة. بلا تفريغه كانت الصفحة إذا فُتحت ثانيةً ولم يتغير شيء تبقى على «جارٍ التحميل» */
  try { await onDb(); } catch (e) { console.error(e); $('#onBody').innerHTML = '<div class="card">تعذّر الاتصال. تأكّد من الإنترنت ثم حاول مرة أخرى.</div>'; return; }
  onUnsub(); const R = () => { if (curScreen() === 'scrOnline') onRender(); };
  if (ON.priv = !ME.cuid) { onSub('pub', v => { ON.pub = v || {}; for (const r in ON.pub) onWatchRoom(r, R); R(); }); }
  else { const k = onKey(ME.teacherId, ME.cls); onSub('cfg/' + ME.teacherId, v => { ON.cfg[ME.teacherId] = v; R(); }); for (const s of ON_SLOTS) onWatch(k, s, R);
    ON.wk = {kn:onWeek(ON.db.now()), kl:onWeek(ON.db.now(), 1)}; onSub(`wk/${k}/${ON.wk.kn}`, v => { ON.wk.now = v; R(); }); onSub(`wk/${k}/${ON.wk.kl}`, v => { ON.wk.last = v; R(); }); }
  clearInterval(ON.iv); ON.iv = setInterval(() => { if (curScreen() === 'scrOnline') R(); else clearInterval(ON.iv); }, 5000);
  clearInterval(ON.iv1); ON.iv1 = setInterval(() => { if (curScreen() === 'scrOnline') onOpenTick(); else clearInterval(ON.iv1); }, 1000);
}
/* ---------- الألعاب المفتوحة الآن (قرار «الألعاب المفتوحة في المنصة») ----------
   لعبة شعبة الطالب المفتوحة في كل نوع سمح به معلمه (فردي، فريقان، صفان، شامل): تُعرض تحت زرَّي القسمين بنوعها وحالتها (جارية وكم بقي من جولتها، أو كم ينقصها
   لتبدأ) وعدد لاعبيها وبعض أسمائهم وزر «انضم». وعددها في شريط «أونلاين» بالصفحة الرئيسية (onHome). لا يظهر شيء إن لم توجد لعبة. */
const onOpenL = () => { if (ON.priv || !ME.cuid || !onMay('on')) return []; const k = onKey(ME.teacherId, ME.cls); return ON_SLOTS.filter(s => onMay(onPerm(s))).map(s => onGet(k, s)).filter(Boolean); };
const onOpenN = n => (n === 1 ? 'لعبة مفتوحة الآن' : n === 2 ? 'لعبتان مفتوحتان الآن' : n + ' ألعاب مفتوحة الآن');
const onMs = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const onNames = (L, max) => { const N = L.slice(0, max).map(p => esc(p.n)), r = L.length - N.length; return N.join('، ') + (r > 0 ? '، و' + (r === 1 ? 'آخر' : r === 2 ? 'آخران' : r + (r < 11 ? ' آخرين' : ' آخراً')) : ''); };
function onOpenCard(R) {
  const t = R.meta.type, C = onCars(R), n = C.length, play = !!(R.st && R.st.play), N = onNeed(R), full = n >= ON.MAX, k = onKey(ME.teacherId, ME.cls);
  const head = t === 'vs' ? `⚔️ ${esc(R.meta.names.a)} ضد ${esc(R.meta.names.b)}` : t === 'all' ? '🏆 شامل' : t === 'teams' ? '👥 فريقان' : '👤 فردي';
  /* ما ينقصها لتبدأ، بلفظ من ينتظر: «بانتظار لاعبَين» ← «ينتظرون لاعبَين لتبدأ» */
  const wait = /^بانتظار /.test(N.txt) ? 'ينتظرون ' + N.txt.replace(/^بانتظار /, '') + ' لتبدأ' : N.txt;
  let who, part;
  if (t === 'vs') { const i = R.meta.k.indexOf(k), s = i ? 'b' : 'a', mine = onSide(R, s); who = `<b>${onSide(R, 'a').length} ضد ${onSide(R, 'b').length}</b>` + (mine.length ? ' · من صفك: ' + onNames(mine, 3) : ''); part = Math.min(1, (Math.min(ON.VSMIN, onSide(R, 'a').length) + Math.min(ON.VSMIN, onSide(R, 'b').length)) / (2 * ON.VSMIN)); }
  else { who = `<b>${n} من ${play ? ON.MAX : ON.MIN}</b>` + (n ? ' · ' + onNames(C, 4) : ''); part = Math.min(1, n / ON.MIN); }
  return `<div class="card onop"><div class="onop-h">${head}</div>
    <div class="onop-s ${play ? 'go' : 'wait'}">${play ? '🟢 الجولة جارية' + (R.zat ? ` · بقي <b class="onleft" data-zat="${R.zat}"></b>` : '') : '⏳ ' + esc(wait)}</div>
    <div class="onop-b ${play ? 'go' : 'wait'}"><i ${play && R.zat ? `data-zat="${R.zat}"` : `style="width:${Math.round((play ? 1 : part) * 100)}%"`}></i></div>
    <div class="onop-w">${who}</div>
    ${full ? '<button class="btn big alt" disabled>🔒 اكتمل العدد</button>' : `<button class="btn big alt" onclick="onJoin(${A(R.id)})">انضم</button>`}</div>`;
}
const onOpenBox = () => { const L = onOpenL(); return L.length ? `<h3 class="onop-t"><i></i>ألعاب مفتوحة الآن (${L.length})</h3><div class="onops">${L.map(onOpenCard).join('')}</div>` : ''; };
/* الوقت الباقي من الجولة يُكتب كل ثانية في مكانه (لا تُعاد كتابة الصفحة: فلا يضيع ضغط زر «انضم») */
function onOpenTick() {
  if (!ON.db) return; const now = ON.db.now();
  for (const e of document.querySelectorAll('#onBody [data-zat]')) { const left = +e.dataset.zat + ON.LEN - now; if (e.tagName === 'I') e.style.width = Math.round(Math.max(0, Math.min(1, 1 - left / ON.LEN)) * 100) + '%'; else e.textContent = left > 0 ? onMs(left) : '0:00'; }
}
function onGo(v) { ON.v = v; onRender(); if (v === 'pick') onPickList(); }
function onlineBack() { if (ON.v === 'solo' || ON.v === 'teams') return onGo('cls'); if (ON.v === 'pick') return onGo('vs'); if (ON.v === 'vs' || ON.v === 'all') return onGo('vsh'); if (ON.v !== 'home') return onGo('home'); onUnsub(); ME.cuid ? openHome() : openPrivate(); }
const onTile = (ic, t, d, fn, off) => `<button class="ontile" ${off ? 'disabled' : ''} onclick="${fn}"><span>${ic}</span><b>${t}</b><small>${off || d}</small></button>`;
function onCard(R, btn) {
  const n = onCars(R).length, full = n >= ON.MAX, T = R.meta.type !== 'solo', nm = L => L.map(p => onChip(R, p)).join('');
  return `<div class="card oncard"><div class="row" style="justify-content:space-between"><b>${R.meta.type === 'vs' ? `⚔️ ${esc(R.meta.names.a)} × ${esc(R.meta.names.b)}` : R.meta.type === 'all' ? '🏆 تحدٍّ شامل · شعب ' + esc(gradeName(R.meta.grade || '')) : '🎮 لعبة مفتوحة' + (R.meta.label && !ME.cuid ? ' · ' + esc(R.meta.label) : '')}</b><span class="chip ${R.st && R.st.play ? 'done' : 'wip'}">${R.st && R.st.play ? '🟢 جارية' : '⏳ ' + onNeed(R).txt}</span></div>
    <div class="oncnt">${n}<small> / ${ON.MAX}</small></div>${T ? onTms(R).map(s => onTeamRow(R, s, nm(onSide(R, s)))).join('') : `<div class="ogt">${nm(onCars(R))}</div>`}${onEyes(R)}
    ${full ? '<p class="note">🔒 اكتمل العدد. تستطيع الدخول حين يخرج أحد اللاعبين.</p>' : `<button class="btn big alt" onclick="onJoin(${A(R.id)})">${btn || '🚀 انضم للعبة'}</button>`}</div>`;
}
function onRender() {
  const B = $('#onBody'); if (!B || curScreen() !== 'scrOnline') return onIsT() ? onTRender() : undefined;
  const v = ON.v; let h = '', t = '🎮 أونلاين';
  if (ON.priv) {
    const g = onPrivG(), L = Object.keys(ON.pub || {}).map(r => ON.live[r]).filter(R => onAlive(R) && (ON.pub[R.id] || {}).g === g).sort((a, b) => onCars(b).length - onCars(a).length), free = L.filter(R => onCars(R).length < ON.MAX);
    h = (L.length ? '<h3>الألعاب المفتوحة الآن</h3>' + L.map(R => onCard(R)).join('') : '<div class="card">لا توجد لعبة مفتوحة الآن. كن أول من يبدأ 🚀</div>') + (free.length ? '' : `<button class="btn big alt" onclick="onNew('solo')">➕ بدء لعبة جديدة</button>`);
  } else {
    const k = onKey(ME.teacherId, ME.cls), off = x => (onMay(x) ? '' : '🔒 أوقفه معلمك'), vsT = R => '🔥 مباراة جارية: ' + esc(R.meta.names.a) + ' × ' + esc(R.meta.names.b);
    if (!onMay('on')) h = '<div class="card">🔒 أوقف معلمك وضع «أونلاين» الآن.</div>';
    else if (v === 'home') { const vs = onGet(k, 'vs'), al = onGet(k, 'all'); h = `<div class="ontiles">${onTile('🏫', 'تحدي الصف', 'أنت وزملاؤك في ' + esc(ME.cls), "onGo('cls')", !onMay('solo') && !onMay('teams') ? off('solo') : '')}${onTile('⚔️', 'تحدي الصفوف', vs ? vsT(vs) : al ? '🏆 تحدٍّ شامل مفتوح: ' + onNum(onCars(al).length, 'لاعب واحد', 'لاعبان', 'لاعبين', 'لاعباً') : 'صفّك ضد الصفوف الأخرى', "onGo('vsh')", off('vs'))}</div>` + onWkBox() + onOpenBox(); }
    else if (v === 'cls') { t = '🏫 تحدي الصف'; const c = s => { const R = onGet(k, s); return R ? `🟢 لعبة مفتوحة: ${onCars(R).length} لاعب` : ''; }; h = `<div class="ontiles">${onTile('👤', 'فردي', c('solo') || 'كل طالب لنفسه', "onGo('solo')", off('solo'))}${onTile('👥', 'فريقان', c('teams') || 'يوزَّع اللاعبون آلياً', "onGo('teams')", off('teams'))}</div>`; }
    else if (v === 'solo' || v === 'teams') { t = (v === 'solo' ? '👤 ' : '👥 ') + ON_KINDS[v]; const R = onGet(k, v);
      h = !onMay(v) ? '<div class="card">🔒 أوقف معلمك هذا النوع.</div>' : R ? onCard(R) : `<div class="card oncard"><p>لا توجد لعبة مفتوحة. تبدأ اللعبة حين يجتمع ${ON.MIN} لاعبين${v === 'teams' ? ' (3 على 3)' : ''}.</p>${v === 'solo' ? '<label class="onck"><input type="checkbox" id="onPriv" checked> السماح لطلاب الحسابات الخاصة بالمشاركة</label>' : ''}<button class="btn big alt" onclick="onNew('${v}')">➕ لعبة جديدة</button></div>`; }
    /* تحدي الصفوف: «صفان» (صف ضد صف) و«شامل» (كل شعب الصف الدراسي) */
    else if (v === 'vsh') { t = '⚔️ تحدي الصفوف'; const vs = onGet(k, 'vs'), al = onGet(k, 'all');
      h = !onMay('vs') ? '<div class="card">🔒 أوقف معلمك هذا النوع.</div>' : `<div class="ontiles">${onTile('⚔️', 'صفان', vs ? vsT(vs) : 'صفّك ضد صف واحد تختاره', "onGo('vs')")}${onTile('🏆', 'شامل', al ? '🟢 تحدٍّ مفتوح: ' + onNum(onCars(al).length, 'لاعب واحد', 'لاعبان', 'لاعبين', 'لاعباً') : 'كل شعب صفّك الدراسي معاً', "onGo('all')")}</div>`; }
    else if (v === 'all') { t = '🏆 شامل'; const R = onGet(k, 'all');
      if (!onMay('vs')) h = '<div class="card">🔒 أوقف معلمك هذا النوع.</div>';
      else if (R) { const s = (R.meta.t || [])[(R.meta.k || []).indexOf(k)]; h = onCard(R, '🏆 انضم للتحدي') + (s && onSide(R, s).length >= ON.ALLMAX ? `<p class="note">اكتمل عدد شعبتك (${ON.ALLMAX}).</p>` : ''); }
      else h = `<div class="card oncard"><p>تحدٍّ واحد يدخله طلاب كل شعب صفّك الدراسي في مدرستك. لكل شعبة نقاطها، والفوز للشعبة الأكثر نقاطاً.</p><p>تبدأ اللعبة حين يجتمع ${ON.MIN} لاعبين من شعبتين على الأقل، ويلعب من كل شعبة ${ON.ALLMAX} طلاب على الأكثر.</p><button class="btn big alt" onclick="onAllNew()">🏆 فتح تحدٍّ شامل</button></div>`; }
    else { t = '⚔️ صفان'; const R = onGet(k, 'vs');
      if (!onMay('vs')) h = '<div class="card">🔒 أوقف معلمك هذا النوع.</div>';
      else if (R) { const i = R.meta.k.indexOf(k), s = i ? 'b' : 'a'; h = onCard(R, i && !onSide(R, 'b').length ? '🔥 قبول التحدي' : '⚔️ انضم للمباراة') + (onSide(R, s).length >= ON.VSMAX ? '<p class="note">اكتمل عدد صفك (15).</p>' : ''); }
      else if (v === 'pick') h = '<h3>تتحدى من؟</h3><div id="onPick"><p>⏳…</p></div>';
      else h = `<div class="card oncard"><p>يلعب من كل صف 5 طلاب على الأقل، و15 على الأكثر.</p><button class="btn big alt" onclick="onGo('pick')">⚔️ تتحدى من؟</button></div>`; }
  }
  $('#onTitle').textContent = t; const ck = $('#onPriv') && !$('#onPriv').checked, pick = v === 'pick' && $('#onPick') && $('#onPick').innerHTML; if (pick && h.includes('id="onPick"')) return;
  if (B._h !== h || v === 'pick') { B._h = h; B.innerHTML = h; } if (ck && $('#onPriv')) $('#onPriv').checked = false;
  onOpenTick();
}
/* الحساب الخاص يختار دروس لعبته بنفسه */
async function onPickLs() {
  try { if (!CAT.length) await loadCatalog(); } catch (e) { return toast('تعذّر تحميل الدروس'); }
  const gs = [...new Set(CAT.filter(l => l.bankCount > 0).map(l => l.grade))]; if (!gs.length) return toast('لا توجد دروس فيها أسئلة الآن');
  ON.lg = gs.includes(ON.lg) ? ON.lg : gs.includes(ME.grade) ? ME.grade : gs[0]; ON.ls = ON.ls || new Set(); openModal('<div id="onLsB"></div>'); onPickLsDraw(gs);
}
function onPickLsDraw(gs) {
  const B = $('#onLsB'); if (!B) return; ON.lgs = gs = gs || ON.lgs; const L = CAT.filter(l => l.bankCount > 0 && l.grade === ON.lg).sort(byLessonOrder), n = ON.ls.size, all = L.every(l => ON.ls.has(l.id));
  B.innerHTML = `<h3 style="margin-top:0">📚 اختر دروس اللعبة</h3><p>تُؤخذ الأسئلة من الدروس التي تحددها.</p>${gs.length > 1 ? `<div class="gchips">${gs.map(g => `<button class="gchip${g === ON.lg ? ' on' : ''}" onclick="ON.lg=${A(g)};onPickLsDraw()">${esc(gradeName(g))}</button>`).join('')}</div>` : ''}
    <button class="btn sm ghost" onclick="onPickLsAll()">${all ? 'إلغاء تحديد الكل' : 'تحديد الكل'}</button><div class="onls">${L.map(l => `<label class="onck"><input type="checkbox" ${ON.ls.has(l.id) ? 'checked' : ''} onchange="onPickLsT(${A(l.id)})"> <span>${esc(l.icon || '📘')} ${esc(l.title)}</span></label>`).join('')}</div>
    <div class="row"><button class="btn alt" ${n ? '' : 'disabled'} onclick="onPickLsGo()">🚀 ابدأ اللعبة${n ? ` (${n === 1 ? 'درس واحد' : n === 2 ? 'درسان' : n + (n < 11 ? ' دروس' : ' درساً')})` : ''}</button><button class="btn ghost" onclick="closeModal()">إلغاء</button></div>`;
}
function onPickLsT(id) { ON.ls.has(id) ? ON.ls.delete(id) : ON.ls.add(id); const t = $('#onLsB .onls').scrollTop; onPickLsDraw(); $('#onLsB .onls').scrollTop = t; }
function onPickLsAll() { const L = CAT.filter(l => l.bankCount > 0 && l.grade === ON.lg); if (L.every(l => ON.ls.has(l.id))) L.forEach(l => ON.ls.delete(l.id)); else L.forEach(l => ON.ls.add(l.id)); onPickLsDraw(); }
function onPickLsGo() { const ls = [...ON.ls]; closeModal(); onNew('solo', ls); }
async function onNew(type, ls) {
  if (ON.busy) return; ON.busy = true;
  try {
    if (!(await onGate())) return;
    const g = ((ME.acct || {}).sex || '') === 'أنثى' ? 'بنات' : 'بنين';
    let x; if (!ME.cuid) { if (!ls || !ls.length) { ON.busy = false; return onPickLs(); } x = await onCreate('solo', [], {priv:true, gender:g, label:'حسابات خاصة', grade:ME.grade || '', ls}); }
    else { ls = await onLs([[ME.teacherId, ME.cls]]); if (!ls.length) return toast('لا توجد دروس فيها أسئلة أظهرها معلمك الآن', 5000); const D = await ON.db.get('dir/' + ME.teacherId) || {}, pr = type === 'solo' && !!($('#onPriv') && $('#onPriv').checked); x = await onCreate(type, [onKey(ME.teacherId, ME.cls)], {priv:pr, gender:D.gender || '', label:(D.school ? D.school + ' · ' : '') + ME.cls, grade:gradeOf(ME.cls), cls:ME.cls, ls}); }
    await onJoin(x.rid);
  } catch (e) { console.error(e); toast('تعذّر فتح اللعبة: ' + errMsg(e)); } finally { ON.busy = false; }
}
/* الشعب الأخرى من الصف الدراسي نفسه في المدرسة نفسها؛ والمتبارية تظهر مدموجة */
async function onRivals() {
  const D = await ON.db.get('dir') || {}, C = await ON.db.get('cfg') || {}, O = await ON.db.get('open') || {}, my = D[ME.teacherId] || {}, L = [], M = {};
  for (const tid in D) { const d = D[tid]; if (tid !== ME.teacherId && (!my.school || onSchool(d.school) !== onSchool(my.school) || d.gender !== my.gender)) continue;
    for (const c of Object.values(d.cls || {})) { if (gradeOf(c) !== gradeOf(ME.cls) || (tid === ME.teacherId && c === ME.cls)) continue; const k = onKey(tid, c), rid = (O[k] || {}).vs;
      if (rid) { const R = M[rid] || await onRead(rid); if (onAlive(R)) { M[rid] = R; continue; } }
      if (onAllow(C[tid], '', 'vs')) L.push({k, c}); } }
  return {L:L.sort((a, b) => a.c.localeCompare(b.c, 'ar', {numeric:true})), M:Object.values(M)};
}
async function onPickList() {
  try { const {L, M} = await onRivals(), B = $('#onPick'); if (!B) return;
    B.innerHTML = `<div class="ontiles">${L.map(x => `<button class="ontile sm" onclick="onChallenge(${A(x.k)},${A(x.c)})"><span>🏫</span><b>${esc(x.c)}</b><small>تحدَّهم</small></button>`).join('')}${M.map(R => `<div class="ontile sm busy"><span>⚔️</span><b>${esc(R.meta.names.a)} × ${esc(R.meta.names.b)}</b><small>مباراة حالية جارية</small></div>`).join('')}</div>` + (L.length + M.length ? '' : '<div class="card">لا توجد شعب أخرى من صفّك الدراسي في مدرستك الآن.</div>');
  } catch (e) { console.error(e); const B = $('#onPick'); if (B) B.innerHTML = '<p>تعذّر التحميل.</p>'; }
}
async function onChallenge(k, c) {
  if (ON.busy) return; ON.busy = true;
  try { if (!(await onGate())) return; const ls = await onLs([[ME.teacherId, ME.cls], [k.split('|')[0], c]]); if (!ls.length) return onNoQ(true); const x = await onCreate('vs', [onKey(ME.teacherId, ME.cls), k], {names:{a:ME.cls, b:c}, grade:gradeOf(ME.cls), ls});
    if (x.old && !(x.R.meta.k || []).includes(onKey(ME.teacherId, ME.cls))) { toast('دخل ' + c + ' في مباراة أخرى قبلك'); return onPickList(); }
    ON.v = 'vs'; await onJoin(x.rid);
  } catch (e) { console.error(e); toast('تعذّر: ' + errMsg(e)); } finally { ON.busy = false; }
}
/* ---- شامل ---- */
/* مجموعة الشعب: شعب الصف الدراسي نفسه في المدرسة نفسها، عند معلم الطالب وعند غيره (كما في «تتحدى من؟»). الشعبة الواحدة فريق واحد ولو سجّلها معلمان.
   L شعبها [{tid, c اسمها, k مؤشرها, tm فريقها}] مرتبة بالمؤشر (ليحجزها كل من يفتح بالترتيب نفسه) · names {فريق: اسم الشعبة} */
async function onGroup(tid, cls) {
  const D = await ON.db.get('dir') || {}, my = D[tid] || {}, g = gradeOf(cls), M = new Map([[onKey(tid, cls), {tid, c:cls}]]);
  for (const t in D) { const d = D[t] || {}; if (t !== tid && (!my.school || onSchool(d.school) !== onSchool(my.school) || d.gender !== my.gender)) continue;
    for (const c of Object.values(d.cls || {})) if (gradeOf(c) === g && !M.has(onKey(t, c))) M.set(onKey(t, c), {tid:t, c}); }
  const nm = c => String(c).replace(/\s+/g, ''), L = [...M.entries()].map(([k, x]) => Object.assign({k}, x)).sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0));
  const N = [...new Set(L.map(x => nm(x.c)))].sort((a, b) => a.localeCompare(b, 'ar', {numeric:true})), names = {};
  L.forEach(x => { x.tm = onTmId(N.indexOf(nm(x.c))); if (!names[x.tm]) names[x.tm] = x.c; });
  return {L, names, grade:g, school:my.school || ''};
}
/* دروس «شامل»: المشتركة بين شعب المجموعة مما أظهره معلموها وفيه أسئلة. والشعبة التي لم يُظهَر لها درس فيه أسئلة لا تُحسب */
async function onLsAll(L) {
  if (!CAT.length) await loadCatalog(); const S = {}, has = id => ((CAT.find(l => l.id === id) || {}).bankCount || 0) > 0; let out = null;
  for (const t of new Set(L.map(x => x.tid))) S[t] = (await (ME.capi || API).get('tshow', t).catch(() => null) || {}).lessons || {};
  for (const x of L) { const a = Object.keys(S[x.tid]).filter(id => (S[x.tid][id] || []).includes(x.c) && has(id)); if (a.length) out = out ? out.filter(id => a.includes(id)) : a; }
  return out || [];
}
async function onAllNew() {
  if (ON.busy) return; ON.busy = true;
  try { if (!(await onGate())) return; toast('⏳ جارٍ فتح التحدي…', 4000); const G = await onGroup(ME.teacherId, ME.cls);
    if (Object.keys(G.names).length < 2) return toast('لا توجد شعب أخرى من صفّك الدراسي في مدرستك الآن', 5000);
    const ls = await onLsAll(G.L); if (!ls.length) return toast('لا توجد دروس مشتركة فيها أسئلة بين شعب صفّك الدراسي الآن', 5000);
    const x = await onCreate('all', G.L.map(v => v.k), {names:G.names, t:G.L.map(v => v.tm), grade:G.grade, sch:G.school, ls});
    ON.v = 'all'; await onJoin(x.rid);
  } catch (e) { console.error(e); toast('تعذّر فتح التحدي: ' + errMsg(e)); } finally { ON.busy = false; }
}
/* الصفحة الرئيسية للطالب: زر «أونلاين»، و«الصف … يتحداك!!!»، ولافتة التحدي الشامل المفتوح لشعب صفّه الدراسي */
async function onHome() {
  const B = $('#onHome'); if (!B) return; B.innerHTML = ''; try { await onDb(); } catch (e) { return; }
  (ON.hs || []).forEach(f => f()); ON.hs = []; ON.ph = null; let cfg; const W = {solo:{R:null, rs:[]}, teams:{R:null, rs:[]}, vs:{R:null, rs:[]}, all:{R:null, rs:[]}};
  const draw = () => {
    if (!onAllow(cfg, ME.cuid, 'on')) { B.innerHTML = ''; return; } ON.cfg[ME.teacherId] = cfg;
    const k = onKey(ME.teacherId, ME.cls), may = onAllow(cfg, ME.cuid, 'vs'), vs = may && onAlive(W.vs.R) ? W.vs.R : null, al = may && onAlive(W.all.R) ? W.all.R : null, hit = vs && vs.meta.k.indexOf(k) === 1;
    /* عدد الألعاب المفتوحة التي يستطيع دخولها الآن (في كل نوع سمح به معلمه) */
    const nOpen = ON_SLOTS.filter(s => onAllow(cfg, ME.cuid, onPerm(s)) && onAlive(W[s].R)).length;
    B.innerHTML = (vs ? `<button class="onhit${hit ? '' : ' own'}" onclick="onHitGo(${A(vs.id)})"><span class="z">⚔️</span><b>${hit ? `الصف ${esc(vs.meta.names.a)} يتحداك!!!` : `مباراة صفّك مع ${esc(vs.meta.names.b)} جارية!`}</b><span class="g">${hit && !onSide(vs, 'b').length ? '🔥 اقبل التحدي' : '⚔️ ادخل المباراة'}</span></button>` : '') +
      (al ? `<button class="onhit all" onclick="onHitGo(${A(al.id)},'all')"><span class="z">🏆</span><b>تحدٍّ شامل بين شعب ${esc(gradeName(al.meta.grade || gradeOf(ME.cls)))} ${al.st && al.st.play ? 'جارٍ الآن' : 'مفتوح الآن'}!</b><span class="g">🏆 ادخل التحدي</span></button>` : '') +
      `<button class="onbtn" onclick="openOnline()"><span>🎮</span><b>أونلاين</b>${nOpen ? `<i class="onpill">${onOpenN(nOpen)}</i>` : ''}<small>تسابق مع زملائك بالسيارات في أسئلة دروسك</small></button>`;
  };
  ON.hs.push(ON.db.on('cfg/' + ME.teacherId, v => { cfg = v; draw(); }));
  for (const s of ON_SLOTS) ON.hs.push(ON.db.on(`open/${onKey(ME.teacherId, ME.cls)}/${s}`, rid => { const w = W[s]; w.rs.forEach(f => f()); w.rs = []; w.R = rid ? {id:rid} : null; draw(); if (rid) { const X = w.R; for (const p of ['meta', 'players', 'st/play']) { const f = ON.db.on(`rooms/${rid}/${p}`, v => { if (p === 'st/play') X.st = {play:v}; else X[p] = v; draw(); }); w.rs.push(f); ON.hs.push(f); } } }));
}
async function onHitGo(rid, v) { await openOnline(v || 'vs'); onJoin(rid); }
/* الحساب الخاص: الشريط نفسه، ومعه عدد الألعاب المفتوحة التي يستطيع دخولها (ألعاب جنسه وفيها مكان). يُستدعى مع كل رسم للصفحة، والمتابعة تبدأ مرة واحدة مع كل دخول للحساب */
const onPrivG = () => (((ME.acct || {}).sex || '') === 'أنثى' ? 'بنات' : 'بنين');
async function onPrivHome() {
  const draw = n => { const B = $('#onPriv0'); if (B) B.innerHTML = ME.cuid ? '' : `<button class="onbtn" onclick="openOnline()"><span>🎮</span><b>أونلاين</b>${n ? `<i class="onpill">${onOpenN(n)}</i>` : ''}<small>العب بالسيارات مع طلاب آخرين</small></button>`; };
  if (ME.cuid) { ON.ph = null; return draw(0); } if (ON.ph && ON.ph.me === ME) return draw(ON.ph.n);
  const H = ON.ph = {me:ME, n:0, pub:{}, W:{}}; draw(0); try { await onDb(); } catch (e) { if (ON.ph === H) ON.ph = null; return; } if (ON.ph !== H || ME !== H.me) return;
  (ON.hs || []).forEach(f => f()); ON.hs = [() => { for (const r in H.W) H.W[r].f.forEach(f => f()); H.W = {}; }];
  const count = () => { if (ON.ph !== H || ME !== H.me || ME.cuid) return; const n = Object.keys(H.W).filter(r => H.pub[r].g === onPrivG() && onAlive(H.W[r]) && onCars(H.W[r]).length < ON.MAX).length; if (n !== H.n) draw(H.n = n); };
  ON.hs.push(ON.db.on('pub', v => { H.pub = v || {};
    for (const r in H.W) if (!H.pub[r]) { H.W[r].f.forEach(f => f()); delete H.W[r]; }
    for (const r in H.pub) if (!H.W[r]) { const X = H.W[r] = {id:r, f:[]}; for (const p of ['meta', 'players']) X.f.push(ON.db.on(`rooms/${r}/${p}`, w => { X[p] = w; count(); })); } count(); }));
}

/* ================= صفحة المعلم ================= */
async function onTeacher() {
  const B = $('#onT'); B.innerHTML = '<p>⏳ جارٍ التحميل…</p>';
  try { await onDb(); } catch (e) { console.error(e); B.innerHTML = '<p>تعذّر الاتصال.</p>'; return; }
  onUnsub(); ON.sel.clear(); ON.lgB = ''; ON.LG = null; if (ON.ptsT !== TD.view) { ON.pts = null; ON.ptsT = TD.view; } const R = () => { if (!$('#tv-online').hidden) onTRender(); };
  onSub('cfg/' + TD.view, v => { ON.cfg[TD.view] = v; R(); }); for (const c of myClasses()) for (const s of ON_SLOTS) onWatch(onKey(TD.view, c), s, R);
  if (isAdmin()) { onSub('on', v => { ON.now = Object.keys(v || {}).length; R(); }); onSub('lim/max', v => { ON.lim = +v > 0 ? +v : ON.CAP; R(); }); onSub('relay', v => { ON.rcfg = v || {}; R(); }); }
  onTRender(true);
}
/* دليل الشعب: ليعرف الطلاب شعب مدرستهم في «تتحدى من؟» */
async function onDirSync() {
  try { if (TD.view !== ME.uid && !isAdmin()) return; await onDb(); const t = (isAdmin() && TD.view === ME.uid ? ME.tdoc : TD.vt) || {}, cls = {}; myClasses().forEach((c, i) => { cls['c' + i] = c; });
    const n = {school:t.school || '', gender:t.gender || '', cls}, o = await ON.db.get('dir/' + TD.view); if (JSON.stringify([o && o.school, o && o.gender, Object.values((o && o.cls) || {})]) !== JSON.stringify([n.school, n.gender, Object.values(cls)])) await ON.db.set('dir/' + TD.view, n);
  } catch (e) { console.warn('dir', e); }
}
function onTRender(force) {
  const B = $('#onT'); if (!B) return; if (!force && (ON.tv === 'log' || ON.tv === 'stat' || ON.tv === 'err')) return; if (!force && B.contains(document.activeElement) && /SELECT|INPUT/.test(document.activeElement.tagName)) return;
  const tab = (k, t) => `<button class="${ON.tv === k ? 'on' : ''}" onclick="ON.tv='${k}';onTRender(true)">${t}</button>`;
  B.innerHTML = `<div class="subtabs">${tab('games', '🎮 الألعاب')}${tab('log', '📋 سجل اللعب')}${tab('cfg', '⚙️ تخصيص خيارات الأونلاين')}${isAdmin() ? tab('stat', '📊 إحصائيات أونلاين') + tab('err', '🛠️ أخطاء اللعبة والقياس') : ''}</div>` + (ON.tv === 'games' ? onTGames() : ON.tv === 'cfg' ? onTCfg() : ON.tv === 'err' ? (isAdmin() ? onErrView() : '') : onLogView());
  if (ON.tv === 'cfg' && ON.tc === 'st' && !ON.pts) { ON.pts = {}; computeRows([]).then(L => { L.forEach(r => { ON.pts[r.uid] = r.total; }); onTRender(true); }).catch(e => console.error(e)); }
}
function onTGames() {
  const C = myClasses(), opt = C.map(c => `<option>${esc(c)}</option>`).join(''), seen = new Set(), L = [];
  for (const c of C) for (const s of ON_SLOTS) { const R = onGet(onKey(TD.view, c), s); if (R && !seen.has(R.id)) { seen.add(R.id); L.push([c, R]); } }
  return `<h3>الألعاب المفتوحة الآن</h3>` + (L.length ? L.map(([c, R]) => { const T = R.meta.type !== 'solo'; return `<div class="card oncard"><div class="row" style="justify-content:space-between"><b>${R.meta.type === 'vs' ? '⚔️ ' + esc(R.meta.names.a) + ' × ' + esc(R.meta.names.b) : R.meta.type === 'all' ? '🏆 تحدٍّ شامل · شعب ' + esc(gradeName(R.meta.grade || '')) + ` · ${onCars(R).length} / ${ON.MAX}` : esc(c) + ' · ' + ON_KINDS[R.meta.type]}</b><span class="chip ${R.st && R.st.play ? 'done' : 'wip'}">${R.st && R.st.play ? '🟢 جارية' : '⏳ ' + onNeed(R).txt}</span></div>
      ${T ? onTms(R).map(s => onTeamRow(R, s, onSide(R, s).map(p => (R.meta.type === 'all' ? onChip(R, p) : `<span class="ogp ${s}">${esc(p.n)}</span>`)).join(''))).join('') : `<div class="ogt"><b>${onCars(R).length} / ${ON.MAX}</b>${onCars(R).map(p => `<span class="ogp">${esc(p.n)}</span>`).join('')}</div>`}${onEyes(R)}
      <div class="row" style="margin-top:8px"><button class="btn alt" onclick="onJoin(${A(R.id)})">🚗 شارك في اللعبة</button><button class="btn ghost" onclick="onJoin(${A(R.id)},true)">👁 شاهد واستمع</button><button class="btn red" onclick="onCancel(${A(R.id)},this)">✕ إلغاء اللعبة</button></div></div>`; }).join('') : '<p>لا توجد لعبة مفتوحة في شعبك.</p>') +
    `<div class="card"><h3 style="margin-top:0">➕ فتح لعبة جديدة</h3><div class="row"><select id="otCls" style="width:auto">${opt}</select><button class="btn" onclick="onTNew('solo')">👤 فردي</button><button class="btn" onclick="onTNew('teams')">👥 فريقان</button></div><label class="onck"><input type="checkbox" id="otPriv" ${ON.otP === false ? '' : 'checked'} onchange="ON.otP=this.checked"> السماح لطلاب الحسابات الخاصة بالمشاركة (للفردي فقط)</label></div>
    <div class="card"><h3 style="margin-top:0">⚔️ إنشاء تحدٍّ بين صفين</h3>${C.length < 2 ? '<p>تحتاج شعبتين على الأقل.</p>' : `<div class="row"><select id="otA" style="width:auto">${opt}</select><b>ضد</b><select id="otB" style="width:auto">${C.map((c, i) => `<option ${i === 1 ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><button class="btn alt" onclick="onTVs()">⚔️ إنشاء تحدي</button></div>`}</div>`;
}
async function onTNew(type) {
  const c = $('#otCls').value, t = TD.vt || {}; if (!c) return;
  try { const ls = await onLs([[TD.view, c]]); if (!ls.length) return onNoQ(); const x = await onCreate(type, [onKey(TD.view, c)], {ls, priv:type === 'solo' && $('#otPriv').checked, gender:t.gender || '', label:(t.school ? t.school + ' · ' : '') + c, grade:gradeOf(c), cls:c}, true); toast(x.old ? 'توجد لعبة مفتوحة من هذا النوع في ' + c : 'فُتحت اللعبة لطلاب ' + c + ' ✓'); } catch (e) { console.error(e); toast('تعذّر: ' + errMsg(e)); }
}
async function onTVs() {
  const a = $('#otA').value, b = $('#otB').value; if (a === b) return toast('اختر صفين مختلفين');
  try { const ls = await onLs([[TD.view, a], [TD.view, b]]); if (!ls.length) return onNoQ(true); const x = await onCreate('vs', [onKey(TD.view, a), onKey(TD.view, b)], {ls, names:{a, b}, grade:gradeOf(a)}, true); toast(x.old ? 'أحد الصفين في مباراة جارية' : `بدأ التحدي: ${a} × ${b} ✓`); } catch (e) { console.error(e); toast('تعذّر: ' + errMsg(e)); }
}
async function onCancel(rid, b) { if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'اضغط مرة أخرى للتأكيد'; return; } await onDrop(rid); toast('أُلغيت اللعبة'); }
/* ---- الإعدادات ---- */
const onCfg = () => ON.cfg[TD.view] || {};
const onSw = (on, dis, fn, ic, t) => `<button class="onsw${on ? ' on' : ''}" ${dis ? 'disabled' : ''} onclick="${fn}" title="${t}">${ic}<span>${t}</span></button>`;
function onTCfg() {
  const g = onCfg().g || {}, st = onCfg().st || {}, sub = (k, t) => `<button class="gchip${(ON.tc || 'all') === k ? ' on' : ''}" onclick="ON.tc='${k}';onTRender(true)">${t}</button>`;
  let h = `<div class="gchips">${sub('all', '🏫 جميع شعبي')}${sub('st', '👥 تخصيصات الطلاب')}</div>`;
  if (ON.tc !== 'st') return h + `<div class="card"><p style="margin-top:0">الأخضر يعمل، والرمادي متوقف. يسري على جميع شعبك فوراً، حتى أثناء اللعب.</p><div class="onsws big">${ON_OPTS.map(([k, ic, t]) => onSw(g[k] !== false && g.on !== false, k !== 'on' && g.on === false, `onSetG('${k}')`, ic, t)).join('')}</div></div>` + (isAdmin() ? `<div class="card"><h3 style="margin-top:0">🌐 الحد الأعلى للاعبين في المنصة كلها</h3><p>يلعب الآن: <b>${ON.now || 0}</b> من <b>${ON.lim || ON.CAP}</b>. من يأتي بعد الحد تظهر له رسالة ليحاول لاحقاً. هذا الخيار يظهر لك وحدك.</p><div class="row"><input id="onLim" type="number" min="6" max="2000" value="${ON.lim || ON.CAP}" style="width:110px"><button class="btn sm" onclick="onSetLim()">حفظ</button></div></div>` + onRlCard() : '');
  const C = myClasses(); if (!ON.fc) ON.fc = new Set(C.slice(0, 1));
  const L = TD.students.filter(s => !s.archived && !s.moved && !s.removed && s.active !== false && ON.fc.has(s.cls)), P = ON.pts || {}; ON.list = L;
  L.sort((a, b) => (ON.sort === 'pts' ? (P[b.uid] || 0) - (P[a.uid] || 0) : 0) || (a.name || '').localeCompare(b.name || '', 'ar'));
  const sel = L.filter(s => ON.sel.has(s.uid));
  h += `<div class="gchips">${C.map(c => `<button class="gchip${ON.fc.has(c) ? ' on' : ''}" onclick="onFc(${A(c)})">${esc(c)}</button>`).join('')}</div>
    <div class="row" style="margin:8px 0"><label class="row" style="gap:4px">↕ الترتيب: <select style="width:auto" onchange="ON.sort=this.value;this.blur();onTRender(true)"><option value="pts" ${ON.sort === 'pts' ? 'selected' : ''}>حسب مجموع النقاط</option><option value="az" ${ON.sort === 'az' ? 'selected' : ''}>حسب الحروف الأبجدية</option></select></label>
      <button class="btn sm ${ON.selOn ? '' : 'ghost'}" onclick="ON.selOn=!ON.selOn;ON.sel.clear();onTRender(true)">☑️ تحديد</button>${ON.selOn ? `<button class="btn sm ghost" onclick="onSelAll()">${sel.length === L.length && L.length ? 'إلغاء تحديد الكل' : 'تحديد الكل'}</button><b>${sel.length} محدَّد</b>` : ''}</div>`;
  if (ON.selOn && sel.length) h += `<div class="card onbulk"><b>طبّق على ${sel.length}:</b>${ON_OPTS.map(([k, ic, t]) => `<span class="onb2"><span>${ic} ${t}</span><button class="btn sm" onclick="onBulk('${k}',true)">تفعيل</button><button class="btn sm red" onclick="onBulk('${k}',false)">تعطيل</button></span>`).join('')}</div>`;
  if (g.on === false) h += '<p class="note">وضع «أونلاين» معطّل لجميع شعبك، فلا يعمل عند أي طالب حتى تفعّله من «جميع شعبي».</p>';
  return h + (L.length ? `<div class="tbl-scroll"><table class="onst"><tr>${ON.selOn ? '<th></th>' : ''}<th>#</th><th>الطالب</th><th>الشعبة</th><th>النقاط</th><th>الخيارات</th></tr>${L.map((s, i) => { const o = st[s.uid] || {}; return `<tr>${ON.selOn ? `<td><input type="checkbox" ${ON.sel.has(s.uid) ? 'checked' : ''} onchange="onPickSt(${A(s.uid)})"></td>` : ''}<td>${i + 1}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.cls)}</td><td>${P[s.uid] || 0}</td><td><div class="onsws">${ON_OPTS.map(([k, ic, t]) => onSw(o[k] !== false && o.on !== false, k !== 'on' && o.on === false, `onSetS(${A(s.uid)},'${k}')`, ic, t)).join('')}</div></td></tr>`; }).join('')}</table></div>` : '<p>اختر شعبة أو أكثر.</p>');
}
/* تعطيل «وضع أونلاين» يغلق بقية الخيارات معه، وتفعيله يعيدها مفتوحة. لا يُحفظ إلا المعطَّل */
function onFlip(o, k, v) { o = Object.assign({}, o); if (k === 'on') { if (v) return null; return {on:false, solo:false, teams:false, vs:false, mic:false}; } if (v) delete o[k]; else o[k] = false; return Object.keys(o).length ? o : null; }
async function onSave(p, v) { try { await ON.db.set(`cfg/${TD.view}/${p}`, v); } catch (e) { console.error(e); toast('تعذّر الحفظ: ' + errMsg(e)); } }
async function onSetLim() { const v = Math.round(+$('#onLim').value); if (!(v >= 6 && v <= 2000)) return toast('اكتب رقماً من 6 إلى 2000'); document.activeElement.blur(); try { await ON.db.set('lim/max', v); toast('حُفظ الحد: ' + v + ' ✓'); } catch (e) { console.error(e); toast('تعذّر الحفظ: ' + errMsg(e)); } }
/* المدير: الخادم الوسيط (البند 42): عنوانه، وتشغيله وإيقافه، وفحص تأخيره من هذا الجهاز */
function onRlCard() {
  const c = ON.rcfg || {}, m = +c.min || RL.MIN;
  return `<div class="card"><h3 style="margin-top:0">🛰️ الخادم الوسيط للألعاب الكبيرة (من ${m} لاعباً)</h3><p>${!c.url ? 'لم يُركَّب بعد، فكل الألعاب باتصال مباشر بين الأجهزة.' : c.on === true ? '🟢 يعمل: اللعبة التي يبلغ لاعبوها ' + m + ' تنتقل إليه وحدها، وتعود إلى الاتصال المباشر وحدها إن تعطّل أو انتهى رصيده اليومي. ومن تمنع شبكته الاتصال المباشر (كشبكة المدرسة) يلعب عبره في أي لعبة.' : '⚪ موقوف: كل الألعاب باتصال مباشر بين الأجهزة.'} هذا الخيار يظهر لك وحدك.</p>
    <div class="row"><input id="onRlU" type="text" inputmode="url" dir="ltr" placeholder="https://tafheet-relay.….workers.dev" value="${esc(c.url || '')}" style="flex:1;min-width:220px"><button class="btn sm" onclick="onSetRl()">حفظ وتشغيل</button>${c.url ? `<button class="btn sm" onclick="onRlFlip()">${c.on === true ? '⏸ إيقاف' : '▶ تشغيل'}</button><button class="btn sm" onclick="onRlTest()">📏 فحص التأخير</button>` : ''}</div><p class="note" id="onRlM" ${ON.rlMsg ? '' : 'hidden'}>${esc(ON.rlMsg || '')}</p></div>`;
}
async function onSetRl() {
  const u = String($('#onRlU').value || '').trim().replace(/\/+$/, ''); if (u && !(/^https:\/\/[\w-]+(\.[\w-]+)+(:\d+)?$/.test(u) || (DEMO && /^http:\/\/127\.0\.0\.1:\d+$/.test(u)))) return toast('العنوان يبدأ بـ https:// وينتهي بـ workers.dev', 5000);
  document.activeElement.blur(); try { await ON.db.set('relay', u ? {url:u, on:true, min:+(ON.rcfg || {}).min || RL.MIN} : null); toast(u ? 'حُفظ العنوان، والخادم الوسيط يعمل ✓' : 'حُذف العنوان'); if (u) onRlTest(); } catch (e) { console.error(e); toast('تعذّر الحفظ: ' + errMsg(e)); }
}
async function onRlFlip() { const c = ON.rcfg || {}; try { await ON.db.set('relay/on', c.on !== true); } catch (e) { console.error(e); toast('تعذّر الحفظ: ' + errMsg(e)); } }
/* اتصال قصير بالخادم: يعود به إذا رحّب، وإلا فخطأ (refused رفض · time لم يردّ) */
async function onRlSock(url, ms) {
  const t = API && API.token ? await API.token() : 'x.' + btoa(JSON.stringify({sub:ME.uid})).replace(/=+$/, '') + '.x', ws = new WebSocket(String(url).trim().replace(/^http/, 'ws').replace(/\/+$/, '') + '/r/test-' + uidGen(), ['tf1', t]);
  try { await new Promise((ok, no) => { ws.onmessage = ok; ws.onclose = ws.onerror = () => no(new Error('refused')); setTimeout(() => no(new Error('time')), ms); }); } catch (e) { try { ws.close(); } catch (x) {} throw e; } return ws;
}
/* أيستطيع هذا الجهاز اللعب عبره من شبكته الآن؟ */
const onRlUp = async () => { const c = await Promise.race([onDb().then(d => d.get('relay')), new Promise(ok => setTimeout(ok, 8000))]).catch(() => null); if (!(c && c.on === true && c.url)) return false; toast('⏳ جارٍ الاتصال بالخادم الوسيط…', 2500); return onRlReach(c.url); };
const onRlReach = async url => { try { const ws = await onRlSock(url, 6000); ws.onclose = null; ws.close(); return true; } catch (e) { console.warn('relay reach', e); return false; } };
const onRlSay = t => { ON.rlMsg = t; const e = $('#onRlM'); if (e) { e.hidden = !t; e.textContent = t; } };
/* فحص: يردّ الخادم؟ يقبل رمز الدخول؟ وكم يستغرق الذهاب والعودة (اثنا عشر قياساً، الأوسط والأسوأ) */
async function onRlTest() {
  const url = String((ON.rcfg || {}).url || '').replace(/\/+$/, ''); if (!url) return; onRlSay('⏳ جارٍ الفحص…');
  try { const r = await Promise.race([fetch(url + '/', {cache:'no-store'}), new Promise((ok, no) => setTimeout(() => no(new Error('time')), 8000))]); if (!(await r.text()).startsWith('tafheet-relay')) throw new Error('other'); }
  catch (e) { return onRlSay('🔴 الخادم لا يردّ على هذا العنوان. تأكد من العنوان، أو أعد المحاولة بعد دقيقة إن كنت ركّبته الآن.'); }
  let ws = null; const L = [];
  try {
    ws = await onRlSock(url, 9000);
    for (let i = 0; i < 12; i++) { const a = performance.now(); await new Promise((ok, no) => { ws.onmessage = e => { if (e.data === '!') ok(); }; ws.send('?'); setTimeout(() => no(new Error('time')), 5000); }); L.push(performance.now() - a); await new Promise(ok => setTimeout(ok, 120)); }
    onRlSay(`🟢 الخادم يعمل. التأخير ذهاباً وعودة من هذا الجهاز: ${onRlMid(L)} جزءاً من ألف من الثانية (الأوسط من ${L.length} قياساً، والأسوأ ${Math.round(Math.max(...L))}).`);
  } catch (e) { console.warn('relay test', e); onRlSay(String(e.message) === 'refused' ? '🔴 الخادم يردّ لكنه رفض الدخول (قد يكون رصيده اليومي انتهى). الألعاب تعمل باتصال مباشر.' : '🔴 الخادم لم يردّ في الوقت. الألعاب تعمل باتصال مباشر.'); }
  finally { try { ws && ws.close(); } catch (e) {} }
}
function onSetG(k) { const g = onCfg().g || {}; onSave('g', onFlip(g, k, g[k] === false)); }
function onSetS(u, k) { const o = (onCfg().st || {})[u] || {}; onSave('st/' + u, onFlip(o, k, o[k] === false)); }
async function onBulk(k, v) { const st = Object.assign({}, onCfg().st || {}); let skip = 0; for (const u of ON.sel) { const o = st[u] || {}; if (k !== 'on' && o.on === false) { skip++; continue; } const n = onFlip(o, k, v); if (n) st[u] = n; else delete st[u]; } await onSave('st', st); toast(skip ? `طُبّق، ما عدا ${skip} وضعُ الأونلاين معطّل عندهم` : 'طُبّق على المحدَّدين ✓'); }
function onFc(c) { ON.fc.has(c) ? ON.fc.delete(c) : ON.fc.add(c); ON.sel.clear(); onTRender(true); }
function onPickSt(u) { ON.sel.has(u) ? ON.sel.delete(u) : ON.sel.add(u); document.activeElement.blur(); onTRender(true); }
function onSelAll() { const L = ON.list || []; if (L.every(s => ON.sel.has(s.uid))) ON.sel.clear(); else L.forEach(s => ON.sel.add(s.uid)); onTRender(true); }

/* ================= سجل اللعب (للمعلم) وإحصائيات أونلاين (للمدير) ================= */
const ON_RNG = [['0', 'اليوم'], ['1', 'أمس'], ['7', 'آخر 7 أيام'], ['30', 'آخر 30 يوماً']];
const onNum = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n + ' ' + (n % 100 >= 3 && n % 100 <= 10 ? few : many));
const onDur = ms => { const m = Math.round(ms / 60000), h = Math.floor(m / 60), r = m % 60; if (ms <= 0) return '—'; if (m < 1) return 'أقل من دقيقة'; const M = onNum(r, 'دقيقة', 'دقيقتان', 'دقائق', 'دقيقة'); return h ? onNum(h, 'ساعة', 'ساعتان', 'ساعات', 'ساعة') + (r ? ' و' + M : '') : M; };
const onKind = g => ON_KINDS[g.type] + (g.pv ? ' (حسابات خاصة)' : '');
const onDays = r => { const n = +r, now = ON.db.now(), D = 86400000; return n === 0 ? [now] : n === 1 ? [now - D] : Array.from({length:n}, (_, i) => now - i * D); };
/* شامل: الشعب التي دخل منها لاعبون (لا كل شعب المجموعة) */
const onClsTxt = g => (g.type === 'vs' ? (g.cls || []).join(' × ') : g.type === 'all' ? [...new Set((g.PL || []).map(x => (g.tn || {})[x.tm]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar', {numeric:true})).join('، ') || 'شعب ' + gradeName(g.grade || '') : (g.cls || []).join('، '));
/* تحميل الفترة: المدير كل المنصة، والمعلم ألعاب شعبه وحدها. ثم تُحسب المدد: مدة اللعب = ما كان فيه والجولة جارية */
/* السجل سجلي: للمعلم في حسابه، وللمدير في شعبه هو. أما إذا فتح المدير حساب معلم آخر فيرى كل الألعاب، ومنها ما مسحه ذلك المعلم */
const onLogMine = () => !isAdmin() || TD.view === ME.uid;
async function onLogLoad() {
  const adm = ON.tv === 'stat', tid = TD.view, r = ON.rng || '0', id = [adm, tid, r].join(); ON.lgB = id; ON.LG = null; onTRender(true);
  try {
    const T = onDays(r), days = T.map(onDay), first = onDay(Math.min(...T) - 86400000), all = days.concat(first), G = [], on = await ON.db.get('on').catch(() => null) || {}, lg = adm || !onLogMine() ? null : await ON.db.get(`cfg/${tid}/lg`); ON.now = Object.keys(on).length;
    await Promise.all(all.map(async d => {
      if (adm) { const o = await ON.db.get('log/' + d) || {}; for (const k in o) G.push(Object.assign({id:k, day:d}, o[k])); }
      else { const ix = await ON.db.get(`logt/${tid}/${d}`) || {}; await Promise.all(Object.keys(ix).filter(k => !onLgHid(lg, k)).map(async k => { const o = await ON.db.get(`log/${d}/${k}`).catch(() => null); if (o && !onLgHid(lg, k, o.g && o.g.at)) G.push(Object.assign({id:k, day:d}, o)); })); }
    }));
    /* حدود الفترة بتوقيت قطر: لعبة عبرت منتصف الليل يُحسب لكل يوم نصيبه */
    const at0 = d => Date.parse(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T00:00:00+03:00`), A0 = at0(days.slice().sort()[0]), B0 = at0(days.slice().sort().pop()) + 86400000, now = ON.db.now(), clip = (a, b) => Math.max(0, Math.min(b, B0) - Math.max(a, A0));
    const L = [];
    for (const x of G) { if (!x.g) continue; const g = Object.assign({id:x.id, day:x.day}, x.g), S = Object.entries(x.s || {}).map(([sid, v]) => Object.assign({sid}, v)).filter(v => v.in);
      S.forEach(v => { v.live = !v.out && on[v.by] === x.id; v.end = v.out || (v.live ? now : v.in); }); g.end = S.length ? Math.max(...S.map(v => v.end)) : 0; g.live = S.some(v => v.live);
      const P = Object.values(x.pg || {}).filter(q => q && q.a).map(q => [q.a, Math.min(q.b || g.end, g.end)]).filter(q => q[1] > q[0]); g.play = P.reduce((t, q) => t + q[1] - q[0], 0); g.playC = P.reduce((t, q) => t + clip(q[0], q[1]), 0);
      S.forEach(v => { v.g = g; v.play = v.playC = 0; if (v.w0) { v.play = v.end - v.in; return; } for (const q of P) { const a = Math.max(q[0], v.in), b = Math.min(q[1], v.end); if (b > a) { v.play += b - a; v.playC += clip(a, b); } } });
      g.S = S.sort((a, b) => a.in - b.in); g.PL = S.filter(v => !v.w0); g.cnt = new Set(g.PL.map(v => v.u)).size;
      if (g.at >= A0 && g.at < B0 || S.some(v => v.end > A0 && v.in < B0)) L.push(g); }
    /* مدرسة ناقصة: من بيانات المعلم */
    if (adm) { const miss = [...new Set(L.flatMap(g => g.S.filter(v => !v.sch && v.tid).map(v => v.tid)))]; ON.schT = ON.schT || {}; await Promise.all(miss.map(async t => { if (ON.schT[t] === undefined) ON.schT[t] = ((await API.get('teachers', t).catch(() => null)) || {}).school || ''; })); L.forEach(g => { g.S.forEach(v => { if (!v.sch) v.sch = ON.schT[v.tid] || ''; }); }); }
    L.forEach(g => { if (!g.sch) g.sch = [...new Set(g.PL.map(v => v.sch).filter(Boolean))].join('، '); });
    if (ON.lgB !== id) return; ON.LG = {id, L:L.sort((a, b) => b.at - a.at), at:now};
  } catch (e) { console.error(e); if (ON.lgB === id) ON.LG = {id, L:[], err:errMsg(e)}; }
  onTRender(true);
}
function onLogView() {
  const adm = ON.tv === 'stat', r = ON.rng = ON.rng || '0', id = [adm, TD.view, r].join(), D = ON.LG && ON.LG.id === id ? ON.LG : null; if (!D && ON.lgB !== id) setTimeout(onLogLoad, 0);
  const chips = (L, cur, f) => `<div class="gchips">${L.map(([k, t]) => `<button class="gchip${k === cur ? ' on' : ''}" onclick="${f}('${k}')">${t}</button>`).join('')}</div>`;
  const top = chips(ON_RNG, r, 'onRng') + `<div class="row" style="margin:6px 0"><button class="btn sm ghost" onclick="onLogLoad()">🔄 تحديث</button>${adm ? '<button class="btn sm red" onclick="onAllClear()">🗑 حذف جميع بيانات الأونلاين</button>' : !onLogMine() ? '' : `<button class="btn sm red" onclick="onLogClear()">🗑 حذف السجل وتصفير الأرقام</button><button class="btn sm red" onclick="onWkClear()">🗑 تصفير نقاط لاعب الأسبوع</button>`}</div>`;
  if (!D) return top + '<p>⏳ جارٍ التحميل…</p>'; if (D.err) return top + `<p>تعذّر التحميل: ${esc(D.err)}</p>`;
  return top + (adm ? onStatView(D.L, chips) : onTLogView(D.L, chips));
}
function onRng(k) { ON.rng = k; ON.lgO = ''; onTRender(true); }
function onLs2(k) { ON.ls2 = k; ON.fs = ''; onTRender(true); }
const onRngTxt = () => (ON_RNG.find(x => x[0] === ON.rng) || ON_RNG[0])[1];
const onTbl = (H, R, n) => (R.length ? `<div class="tbl-scroll"><table class="onst"><tr><th>#</th>${H.map(h => `<th>${h}</th>`).join('')}</tr>${R.slice(0, n || 300).map((r, i) => `<tr><td>${i + 1}</td>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>${R.length > (n || 300) ? `<p class="note">يظهر أحدث ${n || 300} من ${R.length}. اختر فترة أقصر لترى الباقي.</p>` : ''}` : '<p>لا يوجد لعب مسجَّل في هذه الفترة.</p>');
const onEnd = (v, t) => (v.live ? '<span class="chip done">🟢 الآن</span>' : t ? fmtDate(t) : '—');
const onSchT = x => esc(x || 'غير محددة');
/* ---- المدير: أخطاء اللعبة وقياس الأجهزة (البندان 20 و23) — تُقرأ عند فتح التبويب وبزر «تحديث» ---- */
async function onErrLoad() { ON.ER = null; onTRender(true); try { const [e, t] = await Promise.all([ON.db.get('err'), ON.db.get('tel')]); ON.ER = {e:e || {}, t:t || {}}; } catch (x) { console.error(x); ON.ER = {fail:1}; } if (ON.tv === 'err') onTRender(true); }
const onMed = a => { a = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) / 2)] : null; };
function onErrView() {
  if (ON.ER === undefined) { ON.ER = null; setTimeout(onErrLoad, 0); } const D = ON.ER, top = '<div class="row" style="justify-content:space-between;align-items:center;margin:10px 0"><h3 style="margin:0">🛠️ أخطاء اللعبة وقياس الأجهزة</h3><button class="btn sm" onclick="onErrLoad()">🔄 تحديث</button></div>';
  if (!D) return top + '<p>⏳ جارٍ التحميل…</p>'; if (D.fail) return top + '<div class="card">تعذّرت القراءة. حاول مرة أخرى.</div>';
  const vs = [...new Set([...Object.keys(D.e), ...Object.keys(D.t)])].sort((a, b) => (+b || 0) - (+a || 0) || (a < b ? 1 : -1)), note = 'تُكتب هنا حين يلعب الطلاب من المنصة: كل خطأ مرة واحدة من كل جهاز، وقياس واحد من كل جهاز مع كل نسخة جديدة. لا أسماء ولا حسابات: نوع الجهاز فقط.';
  if (!vs.length) return top + `<div class="card">✅ لا أخطاء ولا قياسات حتى الآن.</div><p class="note">${note}</p>`;
  const v = vs.includes(ON.erV) ? ON.erV : vs[0], E = D.e[v] || {}, T = Object.values(D.t[v] || {}).filter(x => x && x.d), ltr = (t, sm) => `<span dir="ltr" style="display:inline-block;text-align:left;unicode-bidi:plaintext;${sm ? 'font-size:13px;color:var(--muted)' : ''}">${esc(t)}</span>`;
  const R = Object.values(E).map(H => { const L = Object.values(H || {}).filter(x => x && x.m), a = L[0] || {}; return {m:a.m || '', s:a.s || '', n:L.length, D:[...new Set(L.map(x => x.d))], C:[...new Set(L.map(x => x.c).filter(Boolean))], at:Math.max(0, ...L.map(x => +x.at || 0))}; }).filter(r => r.n).sort((a, b) => b.n - a.n || b.at - a.at);
  const fps = T.map(x => x.fps), box = (n, t) => `<div class="onbox"><b>${n}</b><small>${t}</small></div>`, num = (x, u) => (x == null ? '—' : x + (u || ''));
  let h = top + `<div class="subtabs">${vs.map(x => `<button class="${x === v ? 'on' : ''}" onclick="ON.erV='${esc(x)}';onTRender(true)">النسخة ${esc(x)}</button>`).join('')}</div>`;
  h += `<h3>الأخطاء في النسخة ${esc(v)}</h3>` + (R.length ? onTbl(['الخطأ', 'حال اللعبة عنده', 'عدد الأجهزة', 'الأجهزة', 'آخر مرة'], R.map(r => [ltr(r.m) + (r.s ? '<br>' + ltr(r.s, 1) : ''), esc(r.C.slice(0, 3).join(' ، ') || '—'), `<b>${r.n}</b>`, r.D.slice(0, 4).map(x => ltr(x, 1)).join('<br>') + (r.D.length > 4 ? `<br><small>و${r.D.length - 4} غيرها</small>` : ''), r.at ? fmtDate(r.at) : '—']), 200) : '<div class="card">✅ لا أخطاء في هذه النسخة.</div>');
  h += `<h3>قياس الأجهزة في النسخة ${esc(v)}</h3>` + (T.length ? `<div class="onboxes">${box(T.length, 'جهازاً أرسل قياسه')}${box(num(onMed(fps)), 'السلاسة الوسطى (لقطة في الثانية)')}${box(T.filter(x => x.fps != null && x.fps < 30).length, 'أجهزة دون 30 لقطة (ضعيفة)')}${box(num(onMed(T.map(x => x.ld)), ' ث'), 'زمن التحميل الأوسط')}</div><p class="note">السلاسة: عدد اللقطات التي ترسمها اللعبة في الثانية (60 ممتاز، ودون 30 متقطع). «أضعف اللحظات»: السلاسة في أبطأ جزء من عشرين من اللعب. الأضعف في أعلى الجدول.</p>`
    + onTbl(['نوع الجهاز', 'السلاسة', 'أضعف اللحظات', 'زمن التحميل', 'الجودة', 'حال اللعبة', 'الوقت'], T.sort((a, b) => (a.fps == null ? 1e9 : a.fps) - (b.fps == null ? 1e9 : b.fps)).map(x => [ltr(x.d, 1), `<b>${num(x.fps)}</b>`, num(x.lo), num(x.ld, ' ث'), esc(x.q || '—'), esc(x.c || '—'), x.at ? fmtDate(x.at) : '—']), 400) : '<div class="card">لم يرسل جهاز قياسه في هذه النسخة بعد.</div>');
  return h + `<p class="note">${note}</p>`;
}
/* ---- المدير ---- */
const onRowsP = S => onTbl(['الاسم', 'المدرسة', 'الشعبة', 'نوع اللعبة', 'دخل', 'خرج', 'مدة اللعب', '✅', '❌'], S.map(v => [`<b>${esc(v.n)}</b>${v.t ? ' <small>(معلم' + (v.w0 ? '، مشاهدة' : '') + ')</small>' : v.pv ? ' <small>(حساب خاص)</small>' : ''}`, onSchT(v.sch), esc(v.cls || '—'), esc(onKind(v.g)), fmtDate(v.in), onEnd(v, v.end), v.play ? onDur(v.play) : 'انتظار فقط', v.w0 ? '—' : v.c || 0, v.w0 ? '—' : v.w || 0]));
const onRowsG = L => onTbl(['النوع', 'المدرسة', 'الشعبة', 'فتحها', 'فُتحت', 'انتهت', 'مدة اللعب', 'عدد من دخل'], L.map(g => [`<b>${esc(onKind(g))}</b>`, onSchT(g.sch), esc(onClsTxt(g) || '—'), esc(g.byN || ''), fmtDate(g.at), g.S.length ? onEnd(g, g.end) : 'لم يدخلها أحد', g.play ? onDur(g.play) : g.S.length ? 'لم تبدأ' : '—', g.cnt]));
function onSchools(L) {
  const M = {}; for (const g of L) for (const v of g.PL) { const k = onSchool(v.sch) || '-', m = M[k] = M[k] || {k, n:v.sch || '', U:new Set(), G:new Map(), S:[], play:0, last:0}; m.U.add(v.u); m.G.set(g.id, g); m.S.push(v); m.play += v.play; m.last = Math.max(m.last, v.in); }
  return Object.values(M).sort((a, b) => b.U.size - a.U.size || b.play - a.play);
}
function onStatView(L, chips) {
  const S = L.flatMap(g => g.S).sort((a, b) => b.in - a.in), P = S.filter(v => !v.w0), M = onSchools(L), hp = P.reduce((t, v) => t + v.playC, 0), hg = L.reduce((t, g) => t + g.playC, 0), box = (n, t) => `<div class="onbox"><b>${n}</b><small>${t}</small></div>`, v = ON.ls2 || 'p';
  let h = `<div class="onboxes">${box(onDur(hg), 'مجموع مدد الألعاب · ' + onRngTxt())}${box(onDur(hp), 'مجموع لعب اللاعبين · ' + onRngTxt())}${box(new Set(P.map(x => x.u)).size, 'لاعباً دخلوا')}${box(L.length, 'لعبة فُتحت')}${box(M.length, 'مدرسة')}${box(ON.now || 0, 'يلعبون الآن')}</div><p class="note">مثال: لعبة مدتها ساعة وفيها 6 لاعبين تُحسب ساعة في مدد الألعاب، و6 ساعات في لعب اللاعبين. «مدة اللعب» لا تشمل الانتظار قبل اكتمال العدد.</p>` + chips([['p', '👤 من دخل'], ['g', '🎮 الألعاب'], ['s', '🏫 المدارس']], v, 'onLs2');
  if (v === 'p') return h + onRowsP(S); if (v === 'g') return h + onRowsG(L);
  if (ON.fs) { const m = M.find(x => x.k === ON.fs); if (m) return h + `<h3>🏫 ${onSchT(m.n)}</h3><button class="btn sm ghost" onclick="ON.fs='';onTRender(true)">↩ كل المدارس</button><h3>الألعاب</h3>${onRowsG([...m.G.values()].sort((a, b) => b.at - a.at))}<h3>من دخل</h3>${onRowsP(m.S.sort((a, b) => b.in - a.in))}`; }
  const kinds = m => { const c = {}; m.G.forEach(g => { c[g.type] = (c[g.type] || 0) + 1; }); return Object.entries(c).map(([k, n]) => `${ON_KINDS[k]}: ${n}`).join('، '); }, sum = (m, k) => m.S.reduce((t, x) => t + (x[k] || 0), 0);
  return h + onTbl(['المدرسة', 'عدد من دخل', 'الألعاب', 'أنواعها', 'مجموع لعب اللاعبين', 'آخر دخول', '✅', '❌', ''], M.map(m => [`<b>${onSchT(m.n)}</b>`, m.U.size, m.G.size, kinds(m), onDur(m.play), fmtDate(m.last), sum(m, 'c'), sum(m, 'w'), `<button class="btn sm" onclick="ON.fs=${A(m.k)};onTRender(true)">التفاصيل</button>`]));
}
/* ---- المعلم: حذف سجله وتصفير أرقامه ----
   ما حذفه المعلم من سجله يُكتب في خياراته: cfg/<المعلم>/lg = {t: كل ما فُتح حتى هذا الوقت محذوف، k: {لعبة كانت جارية حينها: تبقى}، x: {لعبة حُذفت وحدها: وقتها}}،
   فلا تظهر في سجله ولا تُحسب في أرقام طلابه عنده (كلها تُحسب من ألعاب السجل)، وتُطرح نقاطها من «لاعب الأسبوع» في حسابات طلابه (wz). ولا يُمسح شيء من القاعدة:
   يبقى كل شيء عند المدير، وفي سجل المعلم الآخر إن شارك طلابه في اللعبة. والحذف النهائي للمدير وحده (onAllClear). وكل ما هنا لا يمسّ درجات الدروس */
const onLgHid = (lg, id, at) => !!(lg && ((lg.x && lg.x[id]) || (lg.t && at && at <= lg.t && !(lg.k && lg.k[id]))));
async function onLogDel(G) {   /* G: ألعاب بعينها، أو null: السجل كله */
  const p = `cfg/${TD.view}/lg`, live = new Set(Object.values(await ON.db.get('on') || {})), now = ON.db.now(), old = await ON.db.get(p) || {}; let n = null, kept = false;
  if (!G) { n = {t:now, k:{}}; for (const id of live) n.k[id] = true; if (Object.keys(n.k).length > 200) n.k = {}; kept = ((ON.LG || {}).L || []).some(g => live.has(g.id)); }
  else { const x = {}; for (const k in old.x || {}) if (old.x[k] > now - 40 * 86400000) x[k] = old.x[k];   /* أطول فترة تُعرض 30 يوماً */
    for (const g of G) if (live.has(g.id)) kept = true; else x[g.id] = g.at || now; n = Object.assign({}, old, {x}); }
  await ON.db.set(p, n); await (G ? onWkCut(G.filter(g => !live.has(g.id))) : onWkZero(myClasses())); ON.lgO = ''; ON.lu = ''; toast('✅ حُذف' + (kept ? '، وبقيت اللعبة الجارية الآن: احذفها بعد انتهائها' : ''), kept ? 6000 : 0); onLogLoad();
}
/* تصفير نقاط الأسبوع (الحالي والماضي) لشعب كاملة: ما جُمع حتى الآن يصير ممسوحاً، وما يُكسب بعده يُعدّ من الصفر */
async function onWkZero(C) {
  const now = ON.db.now(), W = [onWeek(now), onWeek(now, 1)];
  await Promise.all(C.map(async c => { const k = onKey(TD.view, c), w = {}; for (const q of W) { const V = await ON.db.get(`wk/${k}/${q}`) || {}; for (const id in V) if (V[id] && +V[id].p > 0) (w[q] = w[q] || {})[id] = +V[id].p; } await ON.db.set(`cfg/${TD.view}/wz/${k}`, {t:now, w}); }));
}
/* حذف ألعاب بعينها: تُطرح نقاطها وحدها (إلا ما كُسب قبل آخر تصفير، فقد مُسح معه)، ولا يُطرح أكثر مما عند الطالب */
async function onWkCut(G) {
  const now = ON.db.now(), W = [onWeek(now), onWeek(now, 1)], Z = await ON.db.get(`cfg/${TD.view}/wz`) || {}, M = {};
  for (const g of G) for (const v of g.PL) { if (v.tid !== TD.view || v.t || v.pv || !v.cls || !(+v.p > 0)) continue; const k = onKey(TD.view, v.cls), q = onWeek(v.end); if (!W.includes(q) || v.in <= ((Z[k] || {}).t || 0)) continue; const m = M[k] = M[k] || {}; (m[q] = m[q] || {})[v.by] = (m[q][v.by] || 0) + +v.p; }
  await Promise.all(Object.keys(M).map(async k => { const o = Z[k] || {}, w = {}; for (const q of W) { const V = await ON.db.get(`wk/${k}/${q}`) || {}, b = Object.assign({}, (o.w || {})[q]), m = M[k][q] || {}; for (const id in m) b[id] = Math.min(+(V[id] || {}).p || 0, (b[id] || 0) + m[id]); for (const id in b) if (!b[id]) delete b[id]; w[q] = b; } await ON.db.set(`cfg/${TD.view}/wz/${k}`, {t:o.t || 0, w}); }));
}
const onGames = n => onNum(n, 'لعبة واحدة', 'لعبتان', 'ألعاب', 'لعبة');
async function onLogClear() {
  try {
    const id = [false, TD.view, ON.rng || '0'].join(), f = ON.lc || '', L = (ON.LG && ON.LG.id === id ? ON.LG.L : []).filter(g => !f || (g.type === 'all' ? g.PL.some(x => x.tid === TD.view && x.cls === f) : (g.cls || []).includes(f)));
    const k = await askDelete('حذف السجل وتصفير الأرقام', ['الألعاب وأوقاتها ونتائجها', 'أرقام الطلاب في السجل: الألعاب، ومدة اللعب، والإجابات الصحيحة والخاطئة', 'نقاط هذه الألعاب في «لاعب الأسبوع» عند طلابك', 'تُزال من حسابك وحسابات طلابك، ودرجات الدروس لا تتغيّر'], [
      ...(L.length ? [['p', `سجل ${onRngTxt()}${f ? ' · ' + esc(f) : ''}`, onGames(L.length) + ' فقط، ويبقى غيرها']] : []), ['all', 'السجل كله', 'كل الألعاب منذ البداية حتى الآن، لكل الشعب', 1]]);
    if (k) await onLogDel(k === 'all' ? null : L);
  } catch (e) { console.error(e); toast(errMsg(e)); }
}
async function onLogDel1(rid) {
  const g = ((ON.LG || {}).L || []).find(x => x.id === rid); if (!g) return;
  try { if (await askDelete('حذف لعبة من السجل', [onKind(g) + ' · ' + onClsTxt(g), fmtDate(g.at), 'دخلها: ' + g.cnt], [['y', 'حذف اللعبة', 'تُزال من حسابك وحسابات طلابك، وتنقص أرقامها من مجموع كل طالب دخلها', 1]])) await onLogDel([g]); } catch (e) { console.error(e); toast(errMsg(e)); }
}
/* نقاط لاعب الأسبوع: الحالي والماضي معاً */
async function onWkClear() {
  const C = myClasses(); if (!C.length) return toast('لا توجد شعب');
  try { const k = await askDelete('تصفير لاعب الأسبوع', ['متصدر هذا الأسبوع', 'لاعب الأسبوع الماضي', 'يبدأ العدّ من الصفر، ولا يتغيّر سجل اللعب'], [...C.map((c, i) => ['c' + i, esc(c), 'هذه الشعبة وحدها']), ...(C.length > 1 ? [['all', 'كل الشعب', 'كل شعبك معاً', 1]] : [])]); if (!k) return;
    await onWkZero(k === 'all' ? C : [C[+k.slice(1)]]); toast('✅ صُفّرت النقاط');
  } catch (e) { console.error(e); toast(errMsg(e)); }
}
/* ---- المدير وحده: حذف جميع بيانات الأونلاين نهائياً (قواعد القاعدة لا تسمح به لغيره) ----
   تُمسح log و loga و logt و wk، ومعها ما كتبه المعلمون عن مسحهم (lg و wz). تبقى خيارات المعلمين والشعب، والألعاب الجارية الآن */
function onAllClear() {
  if (!isAdmin()) return; const li = t => `<li>${t}</li>`;
  openModal(`<h3 style="margin-top:0;color:#dc2626">⚠️ تحذير: حذف جميع بيانات الأونلاين</h3>
    <p style="margin:6px 0"><b>سيُحذف نهائياً من المنصة كلها، عند كل المدارس والمعلمين والطلاب:</b></p>
    <ul style="margin:6px 0;padding-inline-start:22px;line-height:1.8">${li('كل الألعاب المسجَّلة وأوقاتها ونتائجها') + li('إجابات الطلاب في الألعاب') + li('إحصائيات أونلاين كلها') + li('سجل اللعب عند كل معلم') + li('نقاط «لاعب الأسبوع» لكل الشعب')}</ul>
    <p style="margin:6px 0">لا تتغيّر درجات الدروس، ولا الحسابات، ولا خيارات المعلمين.</p>
    <p style="margin:8px 0;padding:10px 12px;border-radius:12px;background:#dc2626;color:#fff;font-weight:700">لا يمكن التراجع عن هذا الحذف أبداً، ولا استرجاع ما حُذف.</p>
    <label class="onck"><input type="checkbox" id="onAllOk" onchange="$('#onAllGo').disabled=!this.checked"> فهمت التحذير، وأريد حذفها نهائياً</label>
    <button class="btn red" id="onAllGo" disabled style="display:block;width:100%;margin:10px 0 8px" onclick="onAllGo(this)">🗑 احذف جميع البيانات نهائياً</button><button class="btn ghost" style="width:100%" onclick="closeModal()">إلغاء</button>`);
}
async function onAllGo(b) {
  if (!isAdmin() || !$('#onAllOk') || !$('#onAllOk').checked) return; b.disabled = true; b.textContent = '⏳ جارٍ الحذف…';
  try {
    const db = ON.db, [on, L, C, D] = await Promise.all(['on', 'log', 'cfg', 'dir'].map(async p => await db.get(p) || {})), live = new Set(Object.values(on)), K = new Set(), all = f => Promise.all(f.map(p => db.del(p)));
    for (const t in D) for (const c of Object.values((D[t] || {}).cls || {})) K.add(onKey(t, c));
    for (const t in C) for (const k in (C[t] || {}).wz || {}) K.add(k);
    let keep = false; const A1 = [], A2 = [];
    for (const d in L) { const ids = Object.keys(L[d]), hot = ids.filter(id => live.has(id) && L[d][id].g); if (hot.length) keep = true;
      for (const id of ids) { const x = L[d][id]; for (const v of Object.values(x.s || {})) if (v && v.tid && v.cls) K.add(onKey(v.tid, v.cls)); if (hot.includes(id)) continue; A1.push(`loga/${d}/${id}`); for (const t in x.tids || {}) if (t !== 'none') A1.push(`logt/${t}/${d}/${id}`); A2.push(`log/${d}/${id}`); } }
    /* لا لعبة جارية: تُمسح الأقسام دفعة واحدة. وإلا فلعبةً لعبةً ما عداها. والفهرس الأول (log) آخراً: إن انقطع الحذف في وسطه أمكن إكماله بالضغط مرة أخرى */
    await all([...K].map(k => 'wk/' + k)); await all(Object.keys(C).flatMap(t => ['lg', 'wz'].filter(k => (C[t] || {})[k]).map(k => `cfg/${t}/${k}`)));
    if (keep) { await all(A1); await all(A2); } else { await all(['loga', 'logt']); await db.del('log'); }
    closeModal(); toast('✅ حُذفت جميع بيانات الأونلاين' + (keep ? '، وبقيت الألعاب الجارية الآن: احذفها بعد انتهائها' : ''), 6000); ON.fs = ''; onLogLoad();
  } catch (e) { console.error(e); toast('لم يكتمل الحذف: ' + errMsg(e) + ' — اضغط الزر مرة أخرى', 7000); b.disabled = false; b.textContent = '🗑 احذف جميع البيانات نهائياً'; }
}
/* ---- المعلم ---- */
const onAnsBtn = v => ((v.c || 0) + (v.w || 0) ? `<button class="btn sm" onclick="onAnsOpen(${A(v.g.day)},${A(v.g.id)},${A(v.sid)})">📝 الإجابات</button>` : '—');
function onTLogView(L, chips) {
  const v = ON.lv || 'g', C = [...new Set(L.flatMap(g => g.PL.filter(x => x.tid === TD.view).map(x => x.cls)))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ar', {numeric:true})), f = C.includes(ON.lc) ? ON.lc : '';
  const bar = chips([['g', '🎮 الألعاب'], ['s', '👥 الطلاب']], v, 'onLv') + (C.length > 1 ? `<div class="gchips"><button class="gchip${f ? '' : ' on'}" onclick="ON.lc='';onTRender(true)">كل الشعب</button>${C.map(c => `<button class="gchip${c === f ? ' on' : ''}" onclick="ON.lc=${A(c)};onTRender(true)">${esc(c)}</button>`).join('')}</div>` : '');
  /* «شامل» يظهر في سجل المعلم إذا دخله أحد من شعبه (مؤشره يُكتب لكل معلمي المجموعة عند فتحه) */
  if (v === 'g') { const G = L.filter(g => (g.type === 'all' ? g.PL.some(x => x.tid === TD.view && (!f || x.cls === f)) : !f || (g.cls || []).includes(f))); if (!G.length) return bar + '<p>لا توجد ألعاب مسجَّلة في هذه الفترة.</p>';
    return bar + G.slice(0, 60).map(g => { const op = ON.lgO === g.id, T = g.type !== 'solo', al = g.type === 'all', nm = al ? g.tn || {} : {a:g.type === 'vs' ? (g.cls || [])[0] : 'الأزرق', b:g.type === 'vs' ? (g.cls || [])[1] : 'الأحمر'}, hasP = g.PL.some(x => x.p != null), pv = x => (x.p != null ? +x.p || 0 : (x.c || 0) * (hasP ? ON_PT.ok : 1)), pts = t => g.PL.filter(x => x.tm === t).reduce((s, x) => s + pv(x), 0);   /* لعبة سُجّلت قبل النقاط (البند 40): نتيجتها عدد الإجابات الصحيحة كما كانت */
      const tms = al ? [...new Set(g.PL.map(x => x.tm).filter(Boolean))].sort((x, y) => pts(y) - pts(x) || onTmI(x) - onTmI(y)) : ['a', 'b'], win = al && !g.live && tms.length > 1 && pts(tms[0]) > pts(tms[1]) ? tms[0] : '';
      return `<div class="card oncard"><div class="row" style="justify-content:space-between"><b>${g.type === 'vs' ? '⚔️ ' : al ? '🏆 ' : '🎮 '}${esc(onKind(g))} · ${esc(onClsTxt(g))}</b>${g.live ? '<span class="chip done">🟢 جارية</span>' : !onLogMine() ? '' : `<button class="btn sm red" title="حذف هذه اللعبة من السجل" onclick="onLogDel1(${A(g.id)})">🗑 حذف</button>`}</div><p style="margin:4px 0">🕐 فُتحت: <b>${fmtDate(g.at)}</b> · فتحها: <b>${esc(g.byN || '')}</b> · المدة: <b>${g.play ? onDur(g.play) : 'لم تبدأ'}</b> · دخلها: <b>${g.cnt}</b>${T && g.cnt ? ' · ' + tms.map(t => `<span class="ogp ${al ? 'tc' : t}"${al ? ` style="--tc:${onCol(t)}"` : ''}>${t === win ? '🏆 ' : ''}${esc(nm[t] || '')}: ${pts(t)}</span>`).join(' ') : ''}</p>
        ${g.PL.length ? `<button class="btn sm ${op ? 'ghost' : ''}" onclick="ON.lgO=${op ? "''" : A(g.id)};onTRender(true)">${op ? '▲ إخفاء الطلاب' : '👥 الطلاب ونتائجهم'}</button>${op ? onTbl(['الاسم', 'الشعبة', ...(T && !al ? ['الفريق'] : []), 'دخل', 'خرج', 'مدة اللعب', ...(hasP ? ['النقاط'] : []), '✅', '❌', 'الإجابات'], g.PL.slice().sort((a, b) => pv(b) - pv(a) || (b.c || 0) - (a.c || 0)).map(x => [`<b>${esc(x.n)}</b>${x.t ? ' <small>(معلم)</small>' : x.pv ? ' <small>(حساب خاص)</small>' : ''}`, esc(x.cls || '—'), ...(T && !al ? [esc(nm[x.tm] || '—')] : []), fmtDate(x.in), onEnd(x, x.end), x.play ? onDur(x.play) : 'انتظار فقط', ...(hasP ? [`<b>${pv(x)}</b>`] : []), x.c || 0, x.w || 0, onAnsBtn(x)])) : ''}` : ''}</div>`; }).join('') + (G.length > 60 ? `<p class="note">تظهر أحدث 60 لعبة من ${G.length}. اختر فترة أقصر.</p>` : ''); }
  const M = {}; L.forEach(g => g.PL.forEach(x => { if (x.t || x.tid !== TD.view || (f && x.cls !== f)) return; const m = M[x.u] = M[x.u] || {u:x.u, n:x.n, cls:x.cls, S:[], G:new Set(), play:0, c:0, w:0, last:0}; m.S.push(x); m.G.add(g.id); m.play += x.play; m.c += x.c || 0; m.w += x.w || 0; m.last = Math.max(m.last, x.in); }));
  const R = Object.values(M).sort((a, b) => b.c - a.c || b.play - a.play), one = ON.lu && M[ON.lu];
  if (one) return bar + `<h3>${esc(one.n)} · ${esc(one.cls)}</h3><button class="btn sm ghost" onclick="ON.lu='';onTRender(true)">↩ كل الطلاب</button>` + onTbl(['نوع اللعبة', 'دخل', 'خرج', 'مدة اللعب', '✅', '❌', 'الإجابات'], one.S.sort((a, b) => b.in - a.in).map(x => [esc(onKind(x.g)), fmtDate(x.in), onEnd(x, x.end), x.play ? onDur(x.play) : 'انتظار فقط', x.c || 0, x.w || 0, onAnsBtn(x)]));
  return bar + onTbl(['الطالب', 'الشعبة', 'الألعاب', 'مجموع مدة اللعب', '✅', '❌', 'آخر دخول', ''], R.map(m => [`<b>${esc(m.n)}</b>`, esc(m.cls), m.G.size, onDur(m.play), m.c, m.w, fmtDate(m.last), `<button class="btn sm" onclick="ON.lu=${A(m.u)};onTRender(true)">التفاصيل</button>`]));
}
function onLv(k) { ON.lv = k; ON.lu = ''; ON.lgO = ''; onTRender(true); }
async function onAnsOpen(day, rid, sid) {
  const g = ((ON.LG || {}).L || []).find(x => x.id === rid), v = g && g.S.find(x => x.sid === sid); if (!v) return; openModal(`<h3 style="margin-top:0">📝 ${esc(v.n)}</h3><div id="onAns"><p>⏳ جارٍ التحميل…</p></div>`);
  try { const L = Object.values(await ON.db.get(`loga/${day}/${rid}/${sid}`) || {}).sort((a, b) => a.at - b.at), B = $('#onAns'); if (!B) return;
    B.innerHTML = `<p>${esc(onKind(g))} · ${fmtDate(v.in)} · صحيحة: <b>${L.filter(x => x.k).length}</b> · خاطئة: <b>${L.filter(x => !x.k).length}</b></p><div class="onls">` + L.map((x, i) => `<div class="onan ${x.k ? 'ok' : 'no'}"><b>${i + 1}. ${esc(x.q)}</b><span>${x.k ? '✅' : '❌'} ${esc(x.o)}</span>${x.k ? '' : `<small>الصحيح: ${esc(x.r)}</small>`}</div>`).join('') + '</div>';
  } catch (e) { console.error(e); const B = $('#onAns'); if (B) B.innerHTML = '<p>تعذّر التحميل.</p>'; }
}

/* ---------- حافظة ملفات لعبة التفحيط (منقولة كما هي من مستودع مصدر اللعبة: platform/gamestore.js) ---------- */
/* حافظة ملفات لعبة «تفحيط الأسئلة» في صفحة المنصة.
   اللعبة تعمل في إطار من موقع آخر، وما يحفظه الإطار في جهاز آيفون وآيباد يُمسح عند إغلاق المتصفح. فتحفظ المنصة للعبة ملفاتها (السيارات والأناشيد والصور
   والخريطة) في مخزنها هي، وتعيدها إليها عند الطلب. لا تقبل الطلبات إلا من موقع اللعبة نفسه، ولا تحفظ إلا تحت أسماء ملفات بسيطة.
   الرسائل: {k:'st', id, op} — hello: ما المحفوظ؟ · get: أعطني ملفاً · put: احفظ ملفاً · keep: امسح ما ليس في القائمة (إلا ملفات الخرائط) · del: امسح النسخ القديمة من ملف خريطة */
(function () {
  var ORIGINS = window.GAME_STORE_ORIGINS || ['https://abdullah2006adi.github.io'], CN = 'tafheet-parts', BASE = '/__tafheet/', cache = null, opening = null;
  function open() { return opening || (opening = window.caches ? caches.open(CN).then(function (c) { cache = c; }) : Promise.reject(new Error('no storage'))); }
  function nameOf(r) { return decodeURIComponent(r.url.slice(r.url.lastIndexOf('/') + 1)); }
  var OKNAME = /^[\w.-]{1,120}$/;
  window.addEventListener('message', function (e) {
    var d = e.data; if (!d || d.k !== 'st' || !e.source || ORIGINS.indexOf(e.origin) < 0) return;
    var re = function (o) { o.k = 'st'; o.id = d.id; try { e.source.postMessage(o, e.origin, o.buf ? [o.buf] : []); } catch (x) { } };
    if (d.op === 'hello') re({ wait: 1 });   // «موجودة، انتظري»: يصل فوراً، ثم الجواب بعد فتح المخزن
    open().then(function () {
      if (d.op === 'hello') return cache.keys().then(function (ks) { re({ ok: 1, have: ks.map(nameOf) }); });
      if (d.op === 'get') return OKNAME.test(d.f) ? cache.match(BASE + d.f).then(function (r) { return r ? r.arrayBuffer() : null; }).then(function (a) { re(a ? { buf: a } : { none: 1 }); }) : re({ none: 1 });
      if (d.op === 'put') return OKNAME.test(d.f) && d.buf instanceof ArrayBuffer ? cache.put(BASE + d.f, new Response(d.buf)).then(function () { re({ ok: 1 }); }) : re({ ok: 0 });
      if (d.op === 'keep') { var K = {}; (d.files || []).forEach(function (f) { K[f] = 1; }); return cache.keys().then(function (ks) { ks.forEach(function (r) { var f = nameOf(r); if (!K[f] && f.indexOf('x-') !== 0) cache.delete(r); }); re({ ok: 1 }); }); }
      if (d.op === 'del') { var pre = String(d.prefix || ''); if (pre.indexOf('x-') !== 0) return re({ ok: 0 }); return cache.keys().then(function (ks) { ks.forEach(function (r) { var f = nameOf(r); if (f.indexOf(pre) === 0 && f !== d.keep) cache.delete(r); }); re({ ok: 1 }); }); }
      re({ ok: 0 });
    }).catch(function () { re({ ok: 0 }); });
  });
})();
