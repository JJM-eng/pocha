// 공용 랭킹 + 기록 봉인 — <script src="../rank.js" data-game="hop" data-ver="1" data-keys="saveKey1,saveKey2" data-unit="점"></script>
// 게임: Rank.submit(score, { label, dur, macro })  /  Rank.open()
(function(){
  var API = 'https://pocha-pns.gkdlmin56.workers.dev';
  var me = document.currentScript, D = (me && me.dataset) || {};
  var G = D.game || 'g', VER = +D.ver || 1, UNIT = D.unit || '점';
  var KEYS = (D.keys || '').split(',').map(function(s){ return s.trim(); }).filter(Boolean);
  var ls = window.localStorage, rawSet = Storage.prototype.setItem, rawGet = Storage.prototype.getItem, rawDel = Storage.prototype.removeItem;
  function get(k){ try { return rawGet.call(ls, k); } catch (e) { return null; } }
  function set(k, v){ try { rawSet.call(ls, k, v); } catch (e) {} }
  // ---------- id / name ----------
  var uid = get('rk:uid:' + G);
  if (!uid){ var a = new Uint8Array(10); crypto.getRandomValues(a); uid = G + '_' + Array.from(a, function(b){ return ('0' + b.toString(16)).slice(-2); }).join(''); set('rk:uid:' + G, uid); }
  var name = get('rk:name:' + G) || '';
  // ---------- seal: saves changed outside the game are noticed (silently) ----------
  function h(str){ var h1 = 0xdeadbeef ^ 77, h2 = 0x41c6ce57 ^ 77; str = 'pk' + G + '|' + str; for (var i = 0, ch; i < str.length; i++){ ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36); }
  var sealK = 'rk:seal:' + G, seal = {}; try { seal = JSON.parse(get(sealK) || '{}'); } catch (e) {}
  var tf = 0;
  KEYS.forEach(function(k){ var v = get(k); if (v == null) return; if (seal[k] && seal[k] !== h(v)) tf = 1; seal[k] = h(v); });
  set(sealK, JSON.stringify(seal));
  if (KEYS.length){
    Storage.prototype.setItem = function(k, v){ rawSet.call(this, k, v); if (this === ls && KEYS.indexOf(k) >= 0){ seal[k] = h(String(v)); rawSet.call(ls, sealK, JSON.stringify(seal)); } };
    Storage.prototype.removeItem = function(k){ rawDel.call(this, k); if (this === ls && KEYS.indexOf(k) >= 0){ delete seal[k]; rawSet.call(ls, sealK, JSON.stringify(seal)); } };
  }
  // ---------- signing ----------
  var KP = ['14986c906d38c375', '10001eb69474df6d'];
  function sk(){ return KP[1].split('').reverse().join('') + KP[0].split('').reverse().join('') + G; }
  async function hm(msg){ var enc = new TextEncoder(); var k = await crypto.subtle.importKey('raw', enc.encode(sk()), { name:'HMAC', hash:'SHA-256' }, false, ['sign']);
    var s = new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg))); return Array.from(s, function(b){ return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function weekId(t){ var d = new Date(t + 9 * 3600e3), day = (d.getUTCDay() + 6) % 7; return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)).toISOString().slice(0, 10); }
  // ---------- submit ----------
  var sentK = 'rk:sent:' + G, pending = null, busy = false, fails = 0;
  function sent(){ try { var o = JSON.parse(get(sentK) || '{}'); return o.w === weekId(Date.now()) ? o : { w: weekId(Date.now()), s: -1 }; } catch (e) { return { w: weekId(Date.now()), s: -1 }; } }
  async function flush(){
    if (busy || !pending) return; busy = true; var p = pending; pending = null;
    try {
      var ts = Date.now(), d = Math.round(p.dur || 0), s = p.score;
      var body = { g:G, u:uid, n:name, s:s, l:p.label || '', v:VER, d:d, tf:tf, m:p.macro ? 1 : 0, ts:ts };
      body.sig = await hm(G + '|' + uid + '|' + s + '|' + VER + '|' + d + '|' + (tf ? 1 : 0) + '|' + ts);
      var r = await fetch(API + '/rank/submit', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body), keepalive:true });
      var j = await r.json();
      if (j.ok && !j.slow){ var o = sent(); if (s > o.s){ o.s = s; set(sentK, JSON.stringify(o)); } }
      else if (j.slow && !pending) pending = p;
      if (j.old) RankUI.oldNote = true;
      fails = 0;
    } catch (e) { if (!pending) pending = p; fails++; }
    busy = false; if (pending) setTimeout(flush, Math.min(120000, 2000 * Math.pow(2, fails)));
  }
  function submit(score, opt){
    score = Math.floor(Number(score) || 0); if (score <= 0) return; opt = opt || {};
    if (score <= sent().s && !opt.macro) return;                 // only new weekly bests go to the server
    if (pending && pending.score >= score && !opt.macro) return;
    pending = { score:score, label:opt.label, dur:opt.dur, macro:opt.macro }; flush();
  }
  // ---------- UI ----------
  var RankUI = { oldNote:false };
  var css = '#rkO{position:fixed;inset:0;z-index:99999;background:rgba(5,8,20,.72);display:flex;align-items:center;justify-content:center;font-family:inherit;-webkit-tap-highlight-color:transparent}'
    + '#rkP{width:min(92vw,400px);max-height:84vh;display:flex;flex-direction:column;background:linear-gradient(#1e2a4a,#141c33);border:2px solid #ffd447;border-radius:18px;color:#fff;box-shadow:0 10px 40px rgba(0,0,0,.5);overflow:hidden}'
    + '#rkP h3{margin:0;padding:14px 16px 8px;font-size:20px;text-align:center;color:#ffd447}'
    + '#rkT{display:flex;gap:6px;padding:0 12px 8px}#rkT button{flex:1;padding:8px;border:0;border-radius:10px;background:#2a375e;color:#b9c2ff;font-weight:800;font-family:inherit;font-size:14px}#rkT button.on{background:#ffd447;color:#2a1a00}'
    + '#rkL{flex:1;overflow:auto;padding:0 10px}.rkR{display:flex;align-items:center;gap:8px;padding:8px 6px;border-bottom:1px solid rgba(255,255,255,.07);font-size:14px}.rkR b{width:30px;text-align:center;font-size:15px}.rkR span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rkR i{font-style:normal;color:#ffd447;font-weight:800}.rkR.me{background:rgba(255,212,71,.14);border-radius:8px}'
    + '#rkM{padding:10px 14px;background:#0e1428;font-size:13px;display:flex;gap:8px;align-items:center}#rkM span{flex:1}#rkM button,#rkX{border:0;border-radius:9px;padding:7px 10px;font-weight:800;font-family:inherit}#rkM button{background:#3b6cff;color:#fff}'
    + '#rkX{margin:8px 12px 12px;background:#2a375e;color:#fff;font-size:15px}#rkN{font-size:11px;color:#8b93b8;padding:0 14px 4px;text-align:center;line-height:1.4}';
  function el(t, a, h){ var e = document.createElement(t); if (a) for (var k in a) e.setAttribute(k, a[k]); if (h != null) e.innerHTML = h; return e; }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
  function fmt(x, l){ return l ? esc(l) : Math.floor(x).toLocaleString() + UNIT; }
  var tab = 'w';
  async function load(){
    var L = document.getElementById('rkL'), M = document.getElementById('rkM'); if (!L) return;
    L.innerHTML = '<div style="text-align:center;padding:30px;color:#8b93b8">불러오는 중…</div>';
    try {
      var j = await (await fetch(API + '/rank/top?g=' + G + '&b=' + tab + '&u=' + encodeURIComponent(uid), { cache:'no-store' })).json();
      if (!j.ok) throw 0;
      L.innerHTML = j.top.length ? '' : '<div style="text-align:center;padding:30px;color:#8b93b8">아직 기록이 없어요.<br>첫 번째 주인공이 되어 보세요!</div>';
      j.top.forEach(function(x){ var md = x.r === 1 ? '🥇' : x.r === 2 ? '🥈' : x.r === 3 ? '🥉' : x.r; L.appendChild(el('div', { class:'rkR' + (x.me ? ' me' : '') }, '<b>' + md + '</b><span>' + esc(x.n) + '</span><i>' + fmt(x.s, x.l) + '</i>')); });
      var m = j.me;
      if (m && m.n && !name){ name = m.n; set('rk:name:' + G, name); }
      M.querySelector('span').innerHTML = m && m.r ? '내 순위 <b style="color:#ffd447">' + m.r + '위</b> · ' + fmt(m.s, m.l) : (RankUI.oldNote ? '최신 버전으로 업데이트하면 랭킹에 올라가요' : '아직 ' + (tab === 'w' ? '이번 주 ' : '') + '기록이 없어요');
    } catch (e) { L.innerHTML = '<div style="text-align:center;padding:30px;color:#ff9b9b">랭킹을 불러오지 못했어요.<br>인터넷 연결을 확인해 주세요.</div>'; }
  }
  async function rename(){
    var n = prompt('랭킹에 표시할 닉네임 (2~10자)', name || ''); if (n == null) return;
    try { var j = await (await fetch(API + '/rank/name', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ g:G, u:uid, n:n }) })).json();
      if (j.ok){ name = j.n; set('rk:name:' + G, name); load(); } else alert('사용할 수 없는 닉네임이에요 (2~10자, 한글·영문·숫자)'); }
    catch (e) { name = String(n).slice(0, 10); set('rk:name:' + G, name); }
  }
  function open(){
    if (document.getElementById('rkO')) return;
    if (!document.getElementById('rkS')){ var st = el('style', { id:'rkS' }); st.textContent = css; document.head.appendChild(st); }
    var o = el('div', { id:'rkO' }, '<div id="rkP"><h3>🏆 랭킹</h3><div id="rkT"><button data-b="w">이번 주</button><button data-b="a">전체</button></div><div id="rkL"></div>'
      + '<div id="rkM"><span></span><button id="rkNm">닉네임</button></div><div id="rkN">주간 랭킹은 매주 월요일 0시에 새로 시작해요.<br>변조 앱·매크로 등 부정 플레이는 랭킹에서 제외돼요.<br>잘못 제외됐다면 설정의 문의 메일로 알려주세요.</div><button id="rkX">닫기</button></div>');
    o.addEventListener('click', function(e){ e.stopPropagation(); if (e.target === o) close(); });
    ['touchstart', 'pointerdown', 'mousedown', 'keydown'].forEach(function(ev){ o.addEventListener(ev, function(e){ e.stopPropagation(); }); });
    document.body.appendChild(o);
    o.querySelectorAll('#rkT button').forEach(function(b){ b.classList.toggle('on', b.dataset.b === tab); b.onclick = function(){ tab = b.dataset.b; o.querySelectorAll('#rkT button').forEach(function(x){ x.classList.toggle('on', x === b); }); load(); }; });
    document.getElementById('rkNm').onclick = rename; document.getElementById('rkX').onclick = close;
    load();
  }
  function close(){ var o = document.getElementById('rkO'); if (o) o.remove(); }
  window.addEventListener('online', flush);
  window.Rank = { submit:submit, open:open, close:close, uid:uid };
})();
