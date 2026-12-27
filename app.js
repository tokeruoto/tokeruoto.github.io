/* 画面の操作と、全体の進行 (描く → 触れて溶かす → 楽譜 → 演奏 → この瞬間の曲) */
{
const MO = window.MO, $ = i => document.getElementById(i), cv = $('c'), cx = cv.getContext('2d'), body = document.body;
const COLORS = [['黒', '#17161a'], ['赤', '#e2341d'], ['橙', '#f08a1c'], ['黄', '#f2c200'], ['緑', '#1f9d5f'], ['青', '#1f6fd0'], ['桃', '#ec5a96']];
const SIZES = [['細い', 5], ['中くらい', 11], ['太い', 24]], ART = 1.5;            // 絵は楽譜の単位の1.5倍の細かさで持つ
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const st = { spot: .5, base: { sample: 0 }, strokes: [], color: 1, size: 1, erase: false, set: 'orchestra', backing: true, speed: 100, thick: 50, length: 60 };
const sheetOf = (w = 1, h = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let L, staff, art = sheetOf(), ac = art.getContext('2d', { willReadFrequently: true }), dim = sheetOf(), dc = dim.getContext('2d'), was = sheetOf(), wc = was.getContext('2d'), ink = sheetOf(), ic = ink.getContext('2d');   // art=いま紙にある絵、dim=夜に光る音符、was=重ねる前からあった音符の夜の姿、ink=見せているページの音符
let K = 1, mode = 'edit', photo = null, clip = null, dirty = true, t0 = 0, player = null, meltFx = null, G = null, plates = [];                  // clip=選んだ動画、plates=ページごとの金属の板
/* 楽譜のページの並び。1ページ = { layers:重ねた層, X:全部の層の音符と曲調, groups:棒でつながるまとまり, paint:元の絵を描く, frame:写真があるか, tone:背景の色, ink:音符を描いた紙, stale:描き直しが要るか }
   1つの層 = { X:その絵から取り出した音符, groups, paint, frame:写真の範囲, tone, face:小さな見本, run:どの絵を溶かしたものか } */
let pages = [], pg = 0, X = null, groups = [], landed = new Set(), growing = [], pops = [], left = 0;   // X と groups は、見せているページのもの
/* 溶かした絵の並び。1つ = { src:元の絵, set:音色, had:溶かす前のページ数, page:溶かし始めたページ }。動画は、1つで何ページにもまたがる */
let runs = [], chosen = null, sel = 0; const DEEP = 5, MOST = 8, TONES = Object.keys(MO.sets);   // chosen=音色を選ぶ相手、sel=そのページで何番目の層か、DEEP=1ページに重ねられる枚数、MOST=ページの数
let fake = null; const now = () => fake ?? performance.now() / 1000;   // fake は試験のときだけ使う

/* ---- 紙の大きさ ---- */
function paper() {
  const r = $('stage').getBoundingClientRect(); L = MO.layout(r.width / r.height); staff = new MO.Staff(L); fit(); redrawArt();
}
function fit() {
  const r = $('stage').getBoundingClientRect(), s = Math.min(r.width / L.W, r.height / L.H), d = Math.min(2, devicePixelRatio || 1);
  const w = Math.round(L.W * s * d), h = Math.round(L.H * s * d); cv.style.width = L.W * s + 'px'; cv.style.height = L.H * s + 'px'; if (cv.width !== w || cv.height !== h) { cv.width = dim.width = w; cv.height = dim.height = h; flip = null; } K = cv.width / L.W; inkAll();
}

/* 見せているページの音符を描き直す。ほかのページは、見せるときに描き直す。厚みのつまみで鳴らなくなった音符は薄くする */
function inkAll() { for (const p of pages) p.stale = true; if (pages[pg]) inkPage(pages[pg]); dirty = true; }
function inkPage(p) {
  const front = p === pages[pg]; p.ink.width = cv.width; p.ink.height = cv.height; ic = p.ink.getContext('2d'); if (mode === 'melt') for (const c of [dim, was]) { const on = c === dim || p.layers.length > 1; c.width = on ? cv.width : 1; c.height = on ? cv.height : 1; }
  sel = pickOf(p); for (const n of front ? landed : p.X.notes) commit(n); for (const g of p.groups) if (g.done || !front) bind(g); p.stale = false; ic = ink.getContext('2d'); sel = pickOf(pages[pg]);
}
/* 音符の濃さ。鳴らない音符は薄く。重ねた楽譜の小さな見本に触れたときは、しばらくその絵の音符だけを濃く見せる (focus) */
let focus = 0; function flash() { if (pages[pg].layers.length < 2 || (player && player.on)) return; clearTimeout(focus); focus = setTimeout(plain, 3000); inkAll(); }
function plain() { if (!focus) return; clearTimeout(focus); focus = 0; inkAll(); }
const faint = n => mode === 'melt' ? 1 : !MO.heard(n, st.thick / 100) ? .2 : !focus || n.of === sel ? 1 : .3, pickOf = p => { const j = p.layers.findIndex(l => l.run === chosen); return j < 0 ? p.layers.length - 1 : j; };
const nightOf = n => n.of < pages[pg].layers.length - 1 ? wc : dc;   // 夜の音符を描く紙。前からあった音符は、溶ける絵の下に敷く
function commit(n) {                                       // 音符の玉を紙に定着させる
  const a = faint(n), k = 1 + .16 * Math.max(0, st.thick / 50 - 1); ic.setTransform(K, 0, 0, K, 0, 0); MO.tail(ic, n, L, 1, a < 1 && MO.rgb(n.color, a * .8)); MO.head(ic, n, k, a < 1 && MO.rgb(n.color, a));
  if (mode !== 'melt' || calm.matches) return; const c = nightOf(n), r = 19 * n.z; c.setTransform(K, 0, 0, K, 0, 0); c.globalCompositeOperation = 'lighter'; c.globalAlpha = .42; c.drawImage(MO.orb(n.glow), n.x - r, n.y - r, r * 2, r * 2); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; MO.tail(c, n, L, 1, MO.rgb(n.glow, .9)); MO.head(c, n, 1, MO.rgb(n.glow));
}
function bind(g) { ic.setTransform(K, 0, 0, K, 0, 0); MO.stems(ic, g, L, 1, false, Math.max(...g.notes.map(faint))); if (mode === 'melt') { const c = nightOf(g.notes[0]); c.setTransform(K, 0, 0, K, 0, 0); MO.stems(c, g, L, 1, true); } }   // 棒と横棒

/* ---- 絵 (写真や見本の上に、描いた線を重ねる) ---- */
function placeBase(w, h, spot = .5) {                      // 紙いっぱいに。ただし切り落としすぎない。spot=余った所のどこに寄せるか (0で上や左、1で下や右)
  const aw = L.W - 74, ah = L.H - 52, c = Math.min(aw / w, ah / h), v = Math.max(aw / w, ah / h), s = Math.min(v, c * 1.35), bw = w * s, bh = h * s;
  return { x: 58 + (aw - bw) * (bw < aw ? spot : .5), y: 44 + (ah - bh) * (bh < ah ? spot : .5), w: bw, h: bh, cx: 58, cy: 44, cw: aw, ch: ah };
}
const spotOf = () => pages.length ? [.5, 1, 0][pages[pg].layers.length % 3] : .5;   // 重ねる写真は、まん中・下・上と場所をずらして、元の絵も音域も重なりすぎないようにする
/* 紙の上の絵を描き直す。動画は毎コマじかに描くので、ここでは上に描いた線だけ */
function redrawArt(draw = c => paint(c, source())) { art.width = Math.round(L.W * ART); art.height = Math.round(L.H * ART); ac.setTransform(ART, 0, 0, ART, 0, 0); const box = draw(ac); $('undo').disabled = !st.strokes.length; dirty = true; return box; }
const source = () => ({ photo, base: st.base, strokes: st.strokes, spot: st.spot });
/* つないで1曲にする写真の並び。2枚以上のときだけ使う。1枚 = { 絵のもと, 上に描いた線, face:小さな見本 }。leafAt=いま紙に乗せている番号 */
let album = [], leafAt = 0; const tuck = () => { if (album.length) album[leafAt] = { ...album[leafAt], ...source() }; };
/* 絵を描く。ac は、楽譜の単位で描けるようにしたキャンバス。over=線を別の紙に描いてから重ねる (消しゴムで動画の絵が消えないように)。写真のときは、その四角い範囲を返す */
function paint(ac, { photo, base, strokes, over, spot }) {
  let box = null;
  if (photo) {
    const b = placeBase(photo.width, photo.height, spot); ac.save(); ac.beginPath(); ac.rect(b.cx, b.cy, b.cw, b.ch); ac.clip(); ac.drawImage(photo, b.x, b.y, b.w, b.h); ac.restore();
    const x = Math.max(b.x, b.cx), y = Math.max(b.y, b.cy); box = { x, y, w: Math.min(b.x + b.w, b.cx + b.cw) - x, h: Math.min(b.y + b.h, b.cy + b.ch) - y };
  } else if (base && 'sample' in base) {
    const s = MO.samples[base.sample], k = Math.min((L.W - 80) / s.w, (L.H - 60) / s.h); ac.save(); ac.translate(58 + (L.W - 74 - s.w * k) / 2, 46 + (L.H - 60 - s.h * k) / 2); ac.scale(k, k); ac.beginPath(); ac.rect(-1, -1, s.w + 2, s.h + 2); ac.clip(); s.draw(ac); ac.restore();
  }
  if (over && strokes.length) { const t = sheetOf(ac.canvas.width, ac.canvas.height), c = t.getContext('2d'); c.setTransform(ac.getTransform()); for (const s of strokes) stroke(s, c); ac.save(); ac.setTransform(1, 0, 0, 1, 0, 0); ac.drawImage(t, 0, 0); ac.restore(); } else for (const s of strokes) stroke(s, ac); return box;
}
function stroke(s, c = ac) {
  const p = s.p; c.save(); c.globalCompositeOperation = s.e ? 'destination-out' : 'source-over'; c.strokeStyle = c.fillStyle = s.c; c.lineWidth = s.w; c.lineCap = c.lineJoin = 'round';
  // 点は「紙の幅・高さに対する割合」で持つので、画面の向きが変わっても残る
  const q = i => [p[i][0] * L.W, p[i][1] * L.H]; c.beginPath();
  if (p.length < 2) { const [x, y] = q(0); c.arc(x, y, s.w / 2, 0, 7); c.fill(); }
  else { c.moveTo(...q(0)); for (let i = 1; i < p.length - 1; i++) { const [a, b] = q(i), [e, d] = q(i + 1); c.quadraticCurveTo(a, b, (a + e) / 2, (b + d) / 2); } c.lineTo(...q(p.length - 1)); c.stroke(); }
  c.restore();
}
let glow = [255, 170, 140], night = '#0b0b10';
const ok = (l, c, h) => { const a = c * Math.cos(h), b = c * Math.sin(h), x = (l + .3963 * a + .2158 * b) ** 3, y = (l - .1056 * a - .0639 * b) ** 3, z = (l - .0895 * a - 1.2915 * b) ** 3; return [4.0767 * x - 3.3077 * y + .231 * z, -1.2685 * x + 2.6098 * y - .3413 * z, -.0042 * x - .7034 * y + 1.7076 * z].map(v => { v = Math.min(1, Math.max(0, v)); return Math.round(255 * (v <= .0031 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055)); }); };
/* 絵の色から、背景・光・夜の色を決める */
function toneOf(pic) {
  const s = 24, t = sheetOf(s, s), c = t.getContext('2d', { willReadFrequently: true }); c.drawImage(pic, 0, 0, s, s); const d = c.getImageData(0, 0, s, s).data; let a = 0, b = 0, w = 0;
  for (let i = 0; i < d.length; i += 4) {
    const f = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, r = f(d[i]), g = f(d[i + 1]), u = f(d[i + 2]), al = d[i + 3] / 255;
    const l = Math.cbrt(.4122 * r + .5363 * g + .0883 * u), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * u), n = Math.cbrt(.0883 * r + .2817 * g + .63 * u);
    const A = 1.978 * l - 2.4286 * m + .4506 * n, B = .026 * l + .7828 * m - .8087 * n, C = Math.hypot(A, B) * al; a += A * C; b += B * C; w += C;
  }
  if (w < 1e-4) return { h: 32, k: .12, glow: [205, 205, 210], night: MO.rgb(ok(.14, .008, 4.6)) };
  const C = Math.min(1, Math.hypot(a, b) / w * 14), H = Math.atan2(b, a); return { h: +((H * 180 / Math.PI + 360) % 360).toFixed(1), k: +C.toFixed(2), glow: ok(.82, C * .13, H), night: MO.rgb(ok(.14, .008 + C * .02, H)) };
}
function dye(o) { ({ glow, night } = o); const s = body.parentNode.style; s.setProperty('--h', o.h); s.setProperty('--k', o.k); return o; }   // 画面を染める
const tint = () => dye(pages.length && !hasInk() ? pages[pg].tone : toneOf(clip && clip.width ? clip.grab(clip.view, 60) : art));
/* 重ねた絵を1枚にまとめて描く。写真どうしは、自分の端に近い所ほど薄くして混ぜ、二重写しのように継ぎ目なく溶け合わせる。手描きの絵は、その上に乗せる */
const blend = layers => c => {
  const q = 8, w = Math.ceil(L.W / q), h = Math.ceil(L.H / q), veil = sheetOf(w, h), v = veil.getContext('2d'), I = v.createImageData(w, h), sum = new Float32Array(w * h), t = sheetOf(), x = t.getContext('2d');
  const ramp = (p, a, s) => { const u = MO.clamp(Math.min(p - a, a + s - p) / (s * .4), .004, 1); return u * u * (3 - 2 * u); }, lay = op => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = op; c.drawImage(t, 0, 0); c.restore(); };
  for (const l of [...layers].sort((a, b) => !a.frame - !b.frame)) {
    t.width = c.canvas.width; t.height = c.canvas.height; x.setTransform(c.getTransform()); l.paint(x); const f = l.frame; if (!f) { lay('source-over'); continue; }
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { const a = ramp((i + .5) * q, f.x, f.w) * ramp((j + .5) * q, f.y, f.h); I.data[k * 4 + 3] = 255 * a / (sum[k] += a); }
    lay('destination-over'); v.putImageData(I, 0, 0); x.beginPath(); x.rect(f.x, f.y, f.w, f.h); x.clip(); x.globalCompositeOperation = 'destination-in'; x.imageSmoothingQuality = 'high'; x.drawImage(veil, 0, 0, w * q, h * q); lay('source-over');
  }
  t.width = 1;
};
/* 絵の小さな見本。写真はまん中を、手描きの絵は音符が出てきた範囲を切り取る */
function faceOf(f, notes) {
  if (!f) { const a = notes.map(n => n.x), b = notes.map(n => n.y), x = Math.min(...a), y = Math.min(...b); f = { x, y, w: Math.max(...a) - x, h: Math.max(...b) - y, all: 1 }; }
  const c = sheetOf(72, 72), x = c.getContext('2d'), s = f.all ? Math.min(Math.max(f.w, f.h) + 36, L.W, L.H) : Math.min(f.w, f.h), left = MO.clamp(f.x + (f.w - s) / 2, 0, L.W - s), top = MO.clamp(f.y + (f.h - s) / 2, 0, L.H - s);
  x.fillStyle = '#fff'; x.fillRect(0, 0, 72, 72); x.imageSmoothingQuality = 'high'; x.drawImage(art, left * ART, top * ART, s * ART, s * ART, 0, 0, 72, 72); return c;
}

/* ---- 音 ---- */
function sound() {
  if (!player) {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }   // iPhoneのマナーモードでも鳴らす
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    player = new MO.Player(new C(), (navigator.hardwareConcurrency || 4) >= 6 ? 128 : 88); player.set = st.set; player.backing = st.backing; player.rate = st.speed / 100; player.thick = st.thick / 100; player.prepare();
    player.ctx.onstatechange = () => { if (player.ctx.state !== 'running') mode === 'live' ? finish(false) : player.on && stop(); };   // 電話やアラームで音が止められたとき
  }
  if (player.ctx.state !== 'running') player.ctx.resume().catch(() => { });
  return player;
}

/* ---- 進行 ---- */
function go(m) { const from = mode; mode = m; if (m !== 'score') plain(); body.dataset.mode = m; body.dataset.over = pages.length && (m === 'edit' || m === 'aim') ? 1 : ''; dirty = true; $('melt').textContent = m === 'aim' ? 'おまかせで溶かす' : '溶かす'; $('order').hidden = $('spans').hidden = true; strip(); if (clip) m === 'edit' ? clip.play() : clip.view.pause(); if (m === 'melt') learn(1); if (m === 'live') learn(3); teach(m !== 'score' || from !== 'melt'); }
let placed = -9, doneAt = -9, plan = null;                 // plan=これから溶かす絵の並び。「溶かす」を押したときに決まる
/* 案内の文字。狭い画面では、文の切れ目で折り返す */
let tipT, hint = '', told = false; function tip(s, ms) { clearTimeout(tipT); told = !!(s && ms); s ||= hint; $('tip').replaceChildren(...(s.match(/[^。、]+[。、]?/g) || []).map(w => Object.assign(document.createElement('span'), { textContent: w }))); $('tip').classList.toggle('on', !!s); if (ms) tipT = setTimeout(() => { told = false; hint ? tip(hint) : $('tip').classList.remove('on'); }, ms); }

/* 絵から音符を取り出す。計算は別の作業役に任せ、画面は止めない */
function cut(draw, opt) {
  const k = .5, big = sheetOf(Math.round(L.W * ART), Math.round(L.H * ART)), b = big.getContext('2d'); b.setTransform(ART, 0, 0, ART, 0, 0); const f = draw(b), t = sheetOf(Math.round(L.W * k), Math.round(L.H * k)), c = t.getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high'; c.drawImage(big, 0, 0, t.width, t.height); big.width = 0;
  return MO.extractLater(c.getImageData(0, 0, t.width, t.height), L, { frame: f && { x: f.x * k, y: f.y * k, w: f.w * k, h: f.h * k }, ...opt }).then(X => { X.L = L; for (const n of X.notes) n.glow = MO.lumi(n.color); return X; });
}
/* 溶かす絵を並べ、読み取りを始める。動画は場面ごとに1枚で、2枚目からは1枚目の調と速さに合わせる。
   楽譜に重ねるときは、いまのページから順に、まだ重ねられるページに乗せ (on=相手のページ)、相手の和音に合わせる。場面のほうが多ければ、相手のページを写した新しいページを足す (more) */
function scout() {
  tuck(); const strokes = [...st.strokes], had = pages.length, free = [...pages.keys()].filter(i => pages[i].layers.length < DEEP), room = free.length, first = free.indexOf(pg);
  const list = (clip ? clip.scenes.slice(0, room + MOST - had).map(s => ({ photo: s.img, strokes, over: true, spot: st.spot })) : album.length ? album.slice(0, room + MOST - had).map(s => ({ ...s, strokes: [...s.strokes] })) : [{ ...source(), strokes }]).map((src, j) => ({ paint: c => paint(c, src), on: free[(j < room ? first + j : j) % room], more: j >= room }));
  if (had) for (const f of list) { const Y = pages[f.on].X; f.job = cut(f.paint, { mood: Y.mood, maxNotes: MO.clamp(4500 - Y.notes.length, 300, 1500) }); }
  else { list[0].job = cut(list[0].paint); for (const f of list.slice(1)) f.job = list[0].job.then(A => cut(f.paint, { like: A.mood })); } return plan = { list, next: null, skip: false };
}
const loudest = X => X.notes.reduce((a, n) => n.vel > a.vel ? n : a);
/* 溶かす。at=触れた所 */
async function melt(at) {
  if (mode === 'edit') { if (album.length) turnTo(0); scout(); go('aim'); } const run = plan; if (mode !== 'aim' || !run || run.busy) return;
  try { await meltAll(run, at); } catch (e) { console.error(e); if (plan !== run) return; if (runs.includes(run)) edit(); else { plan = null; go('edit'); redrawArt(); } tip('うまく溶かせませんでした。もう一度お試しください', 3400); }
}
/* 絵が何枚もあるときは、1枚ずつ溶かしてページにしていく */
async function meltAll(run, at) {
  run.busy = true; sound(); const had = pages.length; let n = 0;
  for (const f of run.list) {
    const N = await f.job; if (plan !== run) return; if (!N.notes.length) continue;
    if (!n) { tip(''); forget(); runs.push(Object.assign(run, { src: { ...source(), clip, album }, had, page: had ? pg : 0, set: had ? again || spareTone() : st.set })); again = null; chosen = run; if (player) player.prepare(run.set); }
    begin(run, f, N, at, n++, f.more ? pages.length : f.on); if (!run.skip) await new Promise(r => run.next = r); if (plan !== run) return; run.next = null; settleAll();
  }
  plan = run.list = null; if (!n) { go('edit'); redrawArt(); return empty(); }
  if (run.skip) { pages[run.page].stale = true; open(run.page); tip(''); } dawn(now()); if (n > 1 && !run.skip) { const end = pg; setTimeout(() => { if (mode === 'score' && pg === end && !player?.on) open(run.page, true); }, calm.matches ? 900 : DAWN * 1000 + 700); }
}
/* 重ねる絵の音色。まだ使っていないものから選ぶ。again=はがした絵を溶かし直すときの、前の音色 */
let again = null; function spareTone() { const used = runs.map(r => r.set); return TONES.find(k => !used.includes(k)) || TONES[(TONES.indexOf(used[used.length - 1]) + 1) % TONES.length]; }
/* 層をまとめて、1ページの楽譜にする */
function join(p) {
  const a = p.layers, notes = a.flatMap(l => l.X.notes); a.forEach((l, j) => { for (const n of l.X.notes) n.of = j; }); if (a.length > 1) notes.sort((m, n) => m.step - n.step || n.y - m.y); notes.forEach((n, i) => n.id = i);
  return Object.assign(p, { X: { ...a[0].X, notes }, groups: a.flatMap(l => l.groups), paint: a.length > 1 ? blend(a) : a[0].paint, frame: a.some(l => l.frame), tone: a[a.length - 1].tone, lines: null, art: null, stale: true });
}
const copy = l => { const notes = l.X.notes.map(n => ({ ...n })); return { ...l, X: { ...l.X, notes }, groups: MO.engrave(notes, L) }; };   // 同じ絵を別のページにも置くための写し
/* 1枚を紙に置いて、溶かし始める。nth=何枚目か (0から)、i=何ページ目に置くか */
function begin(run, f, N, at, nth, i) {
  const p = player, skip = run.skip, ink0 = nth && !skip ? turnFrom(1) : null, frame = redrawArt(f.paint), layer = { X: N, groups: MO.engrave(N.notes, L), paint: f.paint, frame, tone: toneOf(art), face: faceOf(frame, N.notes), run }; for (const n of N.notes) n.set = run.set;
  const page = pages[i] ||= { layers: run.had ? pages[f.on].layers.filter(l => l.run !== run).map(copy) : [], ink: sheetOf() }; for (const l of page.layers) for (const g of l.groups) g.done = 1; page.layers.push(layer); join(page); pg = i;
  ({ X, groups, ink } = page); landed = new Set(X.notes); for (const n of N.notes) landed.delete(n); left = N.notes.length; growing = []; pops = []; rings = []; hops = []; go('melt'); if (skip) return;
  dye(page.tone); if (nth || !at) at = loudest(N); inkPage(page); info();
  gpu(); meltFx.start({ art, X: N, L, touch: { x: at.x, y: at.y }, quick: calm.matches, photo: !!frame, brisk: nth > 0 }); if (p && !nth) p.drip(X.mood); lastTone = 0; t0 = now(); if (ink0) { flip = ink0; flip.t = t0; t0 += FLIP + .12; }
}
/* 溶けきったとき。とばしたときは、残りの音符もまとめて紙に着かせる */
function settleAll() { if (!left && !growing.length && !pops.length) return; for (const n of X.notes) landed.add(n); for (const g of groups) g.done = 1; left = 0; growing = []; pops = []; rings = []; inkPage(pages[pg]); }

/* ---- ページ ---- */
let flip = null; const FLIP = .42, gone = sheetOf(), ease = u => u * u * (3 - 2 * u);
/* いまの画面を写し取って、めくる動きの用意をする。dir=1で次へ */
function turnFrom(dir) { if (calm.matches) return null; gone.width = cv.width; gone.height = cv.height; gone.getContext('2d').drawImage(cv, 0, 0); return { dir, t: now() }; }
/* i ページ目を表に出す */
function open(i, slide) {
  const p = pages[i]; if (!p) return; if (slide && i !== pg) flip = turnFrom(i > pg ? 1 : -1); pg = i; ({ X, groups, ink } = p); ic = ink.getContext('2d'); sel = pickOf(p); landed = new Set(X.notes); for (const g of groups) g.done = 1; left = 0; growing = []; pops = []; rings = []; hops = [];
  if (p.stale) inkPage(p); dye(p.tone); info(); dirty = true;
}
/* ‹ › で前後のページへ。演奏中なら、演奏もそこへ移る */
function leaf(d) { const n = pages.length; if (n < 2 || (mode !== 'score' && mode !== 'done')) return; const i = (pg + d + n) % n; if (mode === 'score' && player && player.on) { player.seek(i); lastStep = -1; held = true; } open(i, true); }
function info() { body.dataset.many = (mode === 'melt' ? plan && plan.list.length > 1 : pages.length > 1) ? 1 : ''; $('where').textContent = `${pg + 1}/${pages.length}`; if (mode !== 'live' && mode !== 'done') $('info').textContent = pages.length > 1 ? '' : `${pages[pg].layers.length < 4 ? `音符 ${X.notes.length}個・` : ''}最大${MO.layers(X, st.thick / 100)}音`; if (mode === 'score') faces(); }

/* ---- 重ねた層 ---- */
/* 重ねた絵の小さな見本を並べる。触れるとその絵の音符が際立ち、音色のボタンがその絵のものになる */
function faces() {
  const a = pages[pg].layers, box = $('layers'); body.dataset.deep = a.length > 1 ? 1 : ''; pick($('sets'), TONES.indexOf(a[sel].run.set)); if (box.children.length !== a.length || a.some((l, j) => box.children[j].firstChild !== l.face)) box.replaceChildren(...a.map((l, j) => { const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `${j + 1}枚目の絵`); b.append(l.face); b.onclick = () => { chosen = l.run; sel = j; flash(); faces(); hum(); }; return b; })); pick(box, sel);
}
/* それぞれの絵に選ばれている音色を、音符に行き渡らせる */
const dress = () => { for (const q of pages) for (const l of q.layers) for (const n of l.X.notes) n.set = l.run.set; };
/* 音色を変える。重ねた楽譜では、選んでいる絵だけ */
function tone(k) {
  const p = sound(), run = pages[pg] ? pages[pg].layers[sel].run : null; pick($('sets'), TONES.indexOf(k)); if (!run) return; run.set = k; if (run === runs[0]) st.set = k;
  const use = () => { if (run.set !== k) return; dress(); if (p) p.set = st.set; if (mode === 'score') flash(); hum(); }; p ? gather(p, [k]).then(use) : use();
}
/* 音色の楽器がそろうのを待つ。長くかかるときは進み具合を見せる。most 秒たっても届かない楽器は、計算の音で代わりをする */
const bands = () => own ? own.sets : [...new Set([st.set, ...runs.map(r => r.set)])]; let asked = null;
async function gather(p, sets, most) {
  const mine = asked = {}, t = now(); let said = false;
  for (const k of sets) await p.prepare(k, u => { if (asked === mine && now() - t > .4) { said = true; tip(`${MO.sets[k].name}の楽器を準備しています ${Math.round(u * 100)}%`); } }, most);
  if (said && asked === mine) tip('');
}
/* 選んでいる絵の旋律を、ひとふし鳴らす */
function hum() {
  const p = player, q = pages[pg]; if (!p || p.on || mode !== 'score') return; const a = X.notes.filter(n => n.of === sel && n.lead), s = Math.max(1, a.length / 7);
  for (let i = 0; i < 7 && i * s < a.length; i++) { const n = a[i * s | 0]; p.note({ ...n, dur: 3, u: n.x / L.W }, p.ctx.currentTime + .03 + i * .1, .16, 2, 1); setTimeout(() => { if (mode === 'score' && pages[pg] === q) hit(n, now()); }, i * 100); }
}
const face = s => { photo = s.photo; st.base = s.base; st.strokes = s.strokes; st.spot = s.spot ?? spotOf(); }, lay = s => { clip = s.clip; face(s); album = s.album || []; leafAt = 0; sure = -9; strip(); };   // 絵を紙に乗せる。しまってあった絵は、元の場所に戻す
/* 重ねる。いまの楽譜を下に敷いて、その上に新しい絵を用意する */
function stack() {
  if (mode !== 'score' || full()) return;
  stop(); flip = again = null; pops = []; lay({ photo: null, clip: null, base: null, strokes: [] }); placed = -9; go('edit'); redrawArt(); tint(); tip('この楽譜の上に、絵や写真を重ねられます', 3200);
}
function full() { const v = pages[pg].layers.length >= DEEP; if (v) tip(`重ねられるのは、1ページに${DEEP}枚までです`, 2800); return v; }
/* 重ねるのをやめて、楽譜に戻る */
function unstack() { plan = coming = null; if (clip) clip.close(); lay(runs[runs.length - 1].src); go('score'); dye(pages[pg].tone); info(); dirty = true; tip(''); }
/* 下の楽譜を消して、いま乗せている絵だけにする。取り消せないので、2回押してもらう */
let sure = -9; function wipe() {
  const gap = now() - sure; if (gap < .4) return; if (gap > 4) { sure = now(); return tip('もう一度押すと、下の楽譜を消します', 3600); }   // 続けて2回触れてしまっただけのときは、消さない
  sure = -9; if (again) { st.set = again; if (player) player.set = again; } leaveAim(); forget(); for (const r of runs) if (r.src.clip && r.src.clip !== clip) r.src.clip.close(); bare(); go('edit'); reshape(); redrawArt(); tint(); tip('');
}
function bare() { runs = []; pages = []; pg = 0; chosen = again = X = null; groups = []; landed = new Set(); body.dataset.many = body.dataset.deep = ''; }   // 楽譜のない状態にする
let lastTone = 0;
function land(n) {
  const t = now(); landed.add(n); left--; pops.push({ n, t, land: 1 }); staff.pluck(n.x, n.y, 1.5 + n.vel * 2.2, t, n.glow); const g = n.group; g.left = (g.left ?? g.notes.length) - 1; if (!g.left) { g.t = t; growing.push(g); }
  if (player && player.ctx.state === 'running' && t - lastTone > .062 && !calm.matches) { lastTone = t; player.note({ ...n, dur: 2, u: n.x / L.W }, player.ctx.currentTime + .01, .16, 1, .34); }   // 着地の小さな音
}
let rings = []; function splat(x, y, c, r) { const t = now(); staff.pluck(x, y, .5 + r * .5, t, c); rings.push({ x, y, t, c, r }); }   // 音符にならないしずくが落ちたとき
/* 溶けきった合図：光が左から右へ横切り、夜が明けて、音符が順に跳ねる */
const DAWN = 1.3; let hops = []; const beam = u => -90 + (L.W + 180) * u / DAWN;
function dawn(t) {
  doneAt = t; go('score'); const deep = pages[pg].layers.length > 1; if (deep || st.thick !== 50) inkAll(); info(); { const all = pages; setTimeout(() => warm(all), 2600); } setTimeout(() => { if (mode === 'score' && !(player && player.on)) if (STEPS[lesson]) teach(); else tip(deep ? '小さな絵に触れて、音色を分けられます' : '再生するか、音符をなぞってください', 2800); }, calm.matches ? 0 : DAWN * 1000); if (calm.matches) return;
  const a = [...X.notes].sort((p, q) => q.vel - p.vel).slice(0, 200).sort((p, q) => p.x - q.x); hops = a;
  if (player && player.ctx.state === 'running') { const m = a.filter(n => n.lead), k = Math.max(1, m.length / 18), at = player.ctx.currentTime + .03; for (let i = 0; i < m.length; i += k) { const n = m[i | 0]; player.note({ ...n, dur: 4, u: n.x / L.W }, at + (n.x + 90) / (L.W + 180) * DAWN, .16, 2, 1); } }
}
/* 絵に戻る。重ねてあるときは、いちばん上の絵だけをはがして、下の楽譜に乗せた所へ戻る */
function edit() {
  if (mode === 'live') finish(false); stop(); forget(); plan = flip = null; pops = []; growing = []; rings = []; hops = []; doneAt = -9; const r = runs.pop(); if (r) lay(r.src);
  if (r && r.had) { pages.length = r.had; for (const p of pages) { if (p.layers[p.layers.length - 1].run === r) { p.layers.pop(); join(p); } p.stale = true; } chosen = runs[runs.length - 1]; again = r.set; open(r.page); } else bare();
  go('edit'); redrawArt(); tint();
}
function play() {
  const p = sound(); if (!p || !X) return; if (p.on) return stop();
  const run = () => { if (mode !== 'score' || p.on) return; plain(); for (const q of pages) if (q.stale) inkPage(q); p.load(pages.map(q => q.X)); p.wake(); p.start(pg); lastStep = -1; held = false; $('play').textContent = '止める'; dirty = true; teach(); setTimeout(() => { if (p.on) learn(2); }, 6000); };
  gather(p, bands(), 6).then(() => p.ctx.resume()).then(run, run);
}
function stop() { if (player && player.on) { player.stop(); if (mode === 'score') learn(2); } $('play').textContent = '再生'; dirty = true; }

/* ---- この瞬間の曲。金属の板の上で約1分演奏し、同時に録画する ---- */
let piece = null, film = null, made = {}, plate = { t: 0, look: 'candy', from: null, turn: -9, end: -9, x: 0, y: 0, tx: 0, ty: 0, touch: -99, q: 1 };
const settle = () => new Promise(r => setTimeout(r, 30)), metalOk = () => !!(G && G.gl && !G.gl.isContextLost() && meltFx.ok && !G.weak);   // weak=この機器では金属の板を描けなかった
/* 画像処理の部品 (GPU)。別のアプリに切り替えると失われることがあるので、そのときは作り直す */
function gpu() { if (!G || (G.gl && G.gl.isContextLost())) { G = new MO.GL(document.createElement('canvas')); meltFx = new MO.Melt(G); plates = []; } }
/* i ページ目の金属の板を用意する。fine=書き出し用に細かく作る。P を渡すと、その曲の刻印と現れる時刻も入れる */
function forge(i, P, fine) {
  const q = pages[i], area = fine ? 3e6 : Math.min(1.15e6, 3.6e6 / pages.length), k = Math.min(fine ? 2.6 : 1.6, Math.sqrt(area / (L.W * L.H))), m = plates[i] ||= new MO.Metal(G);   // ページが多いときは、機器の記憶に収まるよう1枚ずつを粗くする
  if (!m.made || (fine ? m.K < k : m.K > k * 1.01)) m.prepare({ L, X: q.X, layers: q.layers, groups: q.groups, lines: q.lines, paint: q.paint, frame: q.frame, words: q.X.mood.words }, k); if (P && (m.piece !== P || m.made < 2)) m.load(P, i, i ? null : sheetView(0)); return m;
}
/* 板をひととおり描いてみる。だめな機器では、紙の楽譜のまま演奏する */
async function ignite() {
  const P = piece; if (metalOk()) try { for (const i of pages.keys()) { forge(i, P); await settle(); if (piece !== P || mode !== 'ready') return; } for (const [k] of MO.LOOKS) plates[0].draw(0, { width: 64, look: k }); } catch (e) { console.warn('metal fallback', e); G.weak = true; }   // 初めて使う質感で引っかからないよう、小さく一度ずつ描いておく
  $('looks').style.visibility = metalOk() ? '' : 'hidden';
}
/* 曲の s 秒目に見せるページ。めくっている間は、from から to へ u だけ進んだ所 */
function paging(s) { const T = piece.turns; let j = T.length - 1; while (j && T[j].t > s) j--; return { from: T[Math.max(0, j - 1)].page, to: T[j].page, u: j ? ease(MO.clamp((s - T[j].t) / FLIP, 0, 1)) : 1 }; }
/* s 秒目の板を描く。めくっている間は2枚を並べる */
function show(s, o) { const { from, to, u } = paging(s), d = to < from ? -1 : 1; if (u < 1) plates[from].draw(s, { ...o, shift: -u * d }); return plates[to].draw(s, { ...o, shift: (1 - u) * d, over: u < 1 }); }
function forget() { piece = null; made = {}; plates.forEach(m => m.free()); plates = []; }
/* 楽譜を眺めているあいだに、時間のかかる下ごしらえを済ませておく */
async function warm(all) { if (mode === 'score') was.width = was.height = 1;
  const away = () => pages !== all || mode !== 'score', jobs = metalOk() ? [() => forge(0), ...MO.LOOKS.map(([k]) => () => plates[0].material(k)), ...all.slice(1).map((_, i) => () => forge(i + 1))] : [];
  jobs.push(async () => { if (!player) return; for (const k of bands()) await player.prepare(k); if (!away()) await player.ready(MO.piece(all.map(p => p.X), new Date(), taste()), away); });
  jobs.push(...all.map(p => () => pack(p)));
  for (const job of jobs) { do { await new Promise(r => setTimeout(r, 160)); if (away()) return; } while (player && player.on); try { await job(); } catch (e) { console.warn(e); } }
}
const taste = () => ({ rate: st.speed / 100, thick: st.thick / 100, set: st.set, backing: st.backing, length: st.length, album: pages.length > 1 && runs.some(r => r.src.album.length) });
async function make(length) { st.length = length; $('spans').hidden = true; const date = new Date(), p = sound(); if (!p || mode !== 'score') return; stop(); dress(); piece = MO.piece(pages.map(p => p.X), date, taste()); made = {}; piece.date = date; tip(clockOf(piece) + ' の曲をつくっています'); await settle(); perform(); }
/* 演奏する。2回目からは同じ曲をもう一度。はじめての曲は、鳴らす前に棚へしまう (手間取っても、曲は待たせない) */
async function perform() {
  const p = sound(), P = piece; if (!P || !p) return; go('ready');
  try { await settle(); gpu(); await ignite(); await gather(p, bands()); await p.ready(P, () => piece !== P, 7); if (!own && !P.kept) { P.kept = true; keeping = store(P); await kept(6000); } await Promise.race([p.ctx.resume().catch(() => { }), settle()]); } catch (e) { console.warn(e); if (piece === P && mode === 'ready') { back(); tip('うまく始められませんでした。もう一度お試しください', 3400); } return; }
  if (piece !== P || mode !== 'ready') return; if (document.hidden) return back();                      // 準備のあいだに別のアプリへ移ったとき
  tip('画面に触れると、曲に合った音が鳴ります', 4200); fresh = []; hands.clear(); echo = 0; $('info').textContent = P.stamp.replace('  ', ' '); plate.t = 0; plate.turn = -9; go('live'); mark = 0; nudge = 21; lag = .016;
  if (MO.Film.kind()) try { const F = MO.frame(L); film = new MO.Film(p, F.tall ? 720 : 1280, F.tall ? 1280 : 720, metalOk() ? show(0, { width: F.tall ? 720 : 1280, look: plate.look }) : cv); } catch (e) { film = null; }
  p.perform(P.take?.length ? { ...P, events: [...P.events, ...P.take].sort((a, b) => a.t - b.t) } : P, () => finish(true)); p.ready(P, () => !p.show);
}
/* 演奏の終わり。whole=最後まで演奏したか */
async function finish(whole) { if (mode !== 'live') return; stop(); plate.end = now(); open(paging(plate.t).to); go('done'); tip(whole ? '' : 'もう一度聴くと、最初から録り直します', 4000); const f = film, P = piece, look = plate.look; film = null; if (whole && fresh.length) { P.take = [...(P.take || []), ...fresh].sort((a, b) => a.t - b.t); delete made.mp3; } if (whole) { remember(P); if (P.safe != null && !P.told) { P.told = true; tip(P.safe ? 'この曲を、棚にしまいました' : 'この曲は棚に残せません。動画か音で、保存してください', P.safe ? 3000 : 6000); } } fresh = []; hands.clear(); if (f) { const raw = await f.stop(whole); saves(); const v = await MO.tidy(raw, P.total), say = s => piece === P && mode === 'done' && tip(s, 7000); if (v && piece === P) { Object.assign(made, { video: v, look }); MO.span(v).then(d => d && d < P.total * .85 && say('動画の後ろが切れました。iPhoneはiOSの更新で直ります')); } else if (whole) say('録画が途中で止まりました。もう一度聴くと、録り直します'); } saves(); }
function back() { if (own) return mode === 'live' ? finish(false) : shelve(goHome()); if (mode === 'live') finish(false); go('score'); info(); inkAll(); tip(''); }
/* 前に作った曲の画面へ戻る */
async function recall() { const P = piece; if (!P) return; stop(); go('ready'); await settle(); if (piece !== P || mode !== 'ready') return; gpu(); await ignite(); if (piece !== P || mode !== 'ready') return; $('info').textContent = piece.stamp.replace('  ', ' '); plate.end = -99; plate.turn = -9; go('done'); saves(); }
const clockOf = P => P.digits.replace(/(..)(..)(..)/, '$1:$2:$3');
/* 紙の楽譜を、動画の枠いっぱいに描いたもの。金属に溶ける前の姿に使う */
function sheetView(i, k = 1.4, stamp = '') { const F = MO.frame(L), c = sheetOf(F.w * k, F.h * k), x = c.getContext('2d'), { mood } = pages[i].X; if (pages[i].stale) inkPage(pages[i]); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.scale(k, k); x.translate(-F.x, -F.y); new MO.Staff(L).draw(x, 0, { words: mood.words, bpm: Math.round(mood.bpm * st.speed / 100) }); x.drawImage(pages[i].ink, 0, 0, L.W, L.H); if (stamp) { x.fillStyle = MO.INK; x.textAlign = 'right'; x.font = '600 15px "Shippori Mincho","Hiragino Mincho ProN",serif'; x.fillText(stamp, L.W - 18, 41); } return c; }
let mark = 0, nudge = 0;
function drawPiece(t, dt) {
  const P = piece, live = mode === 'live', p = player; if (live) { const c = p.clock(); plate.t += dt; const e = c - plate.t; plate.t = Math.max(0, plate.t + (Math.abs(e) > .15 ? e : e * .12)); lag = lag * .92 + Math.min(.1, dt) * .08; if (plate.t > 2 && lag > .045 && plate.q > .5) { plate.q -= .25; lag = .016; } } else plate.t = P.total + t - plate.end;
  const s = plate.t, glide = 1 - Math.exp(-dt * 7); if (live && P.take) while (echo < P.take.length && P.take[echo].t <= s + .05) glint(P.take[echo++]); if (t - plate.touch > 1.6 && live) { plate.tx = plate.ty = 0; } plate.x += (plate.tx - plate.x) * glide; plate.y += (plate.ty - plate.y) * glide;
  const wipe = Math.min(1, (t - plate.turn) / .75);
  if (metalOk()) try {
    const F = MO.frame(L), big = Math.min(cv.width * F.w / L.W, Math.sqrt(1.6e6 * F.w / F.h)) * plate.q, o = { width: Math.max(360, Math.round(big / 2) * 2), look: plate.look, from: plate.from, wipe, tilt: [plate.x, plate.y], rich: plate.q > .7 && !calm.matches ? 1 : 0 }, c = live ? show(s, o) : (plates[pg]?.made > 1 ? plates[pg] : forge(pg, P)).draw(s, o), z = c.width / F.w;
    cx.drawImage(c, -F.x * z, -F.y * z, L.W * z, L.H * z, 0, 0, L.W, L.H); if (film) film.frame(c);
  } catch (e) { console.warn('metal fallback', e); G.weak = true; return true; } else {                                                // 画像処理の部品が使えない機器では、紙の楽譜のまま演奏する
    if (live) { const { to } = paging(s); if (to !== pg) open(to, true); while (mark < P.hits.length && P.hits[mark].t <= s) { const h = P.hits[mark++]; if (h.v && h.page === pg) hit(X.notes[h.id], t); } } sheet(false, t, { words: X.mood.words, bpm: P.bpm }); blit(ink); bounce(t); if (film) film.frame(cv);
  }
  if (live && s > nudge) { nudge += 21; if (t - plate.touch > 15 && matchMedia('(pointer:coarse)').matches) tip('ときどき触れると、画面が消えません', 3200); }
  if (live) { const row = $('parts').children; for (let i = 0; i < row.length; i++) row[i].style.setProperty('--p', Math.min(1, Math.max(0, (s - P.parts[i].from) / (P.parts[i].to - P.parts[i].from))).toFixed(3)); }
  return live || wipe < 1 || Math.abs(plate.x - plate.tx) + Math.abs(plate.y - plate.ty) > .004;
}
/* ---- はじめての人への案内 (1回だけ) ---- */
/* 次に押すボタンを光らせて、ひとこと添える。一度「溶かす」まで進んだ人には、次に開いたときからは出さない */
const STEPS = [['edit', 'melt', 'この絵を、音楽に変えます。「溶かす」を押してください'], ['score', 'play', '楽譜になりました。「再生」を押すと鳴ります'], ['score', 'make', '「曲にする」を押すと、いまこの瞬間だけの曲になります'], ['done', 'saves', 'できた曲は、動画・音・絵で残せます'], ['edit', 'photo', '次は、自分の写真や動画でどうぞ']];
let lesson = STEPS.length, bye; const memo = { get seen() { try { return localStorage.getItem('guide'); } catch (e) { return ''; } }, set seen(v) { try { localStorage.setItem('guide', v); } catch (e) { } } };
function learn(n) { if (lesson >= n || lesson >= STEPS.length) return; lesson = n; memo.seen = 1; teach(); }
function teach(now = true) {
  const [at, id, say] = STEPS[lesson] || [], on = now && at === mode && !(id === 'play' && player?.on) && !(id === 'saves' && $(id).dataset.off), old = hint; hint = on ? say : ''; document.querySelectorAll('.lit').forEach(e => e.classList.remove('lit')); clearTimeout(bye);
  if (on) { $(id).classList.add('lit'); if (!told) tip(say); if (lesson > 2) bye = setTimeout(() => learn(lesson + 1), 12000); } else if (old && $('tip').textContent === old) tip('');
}
const lecture = () => { lesson = Math.max(0, STEPS.findIndex(s => s[0] === mode)); teach(); };   // もう一度見るときは、いまの画面から始める
const own1 = () => { if (lesson === 4 && mode === 'edit') learn(5); };   // 自分の写真を選んだら、案内は終わり

/* ---- 保存 ---- */
async function saves() { $('unplay').hidden = !piece?.take?.length; body.dataset.take = piece?.take?.length ? 1 : ''; const d = await MO.door(); $('saves').dataset.off = d ? '' : 1; teach(); $('video').disabled = !made.video; }
MO.opened = () => saves();
const file = (P, ext, i) => `tokeruoto-${P.stamp.slice(0, 10).replaceAll('.', '')}-${P.digits}${ext === 'jpg' && pages.length > 1 ? '-' + (i + 1) : ''}.${ext}`; let busySave = false;
/* make(曲, その曲の書き出し済みの置き場, 確認) で中身を作って保存する。書き出し中にこの画面を離れたら、そこでやめる */
async function save(make, ext) {
  if (busySave || mode !== 'done') return; busySave = true; const P = piece, i = pg, here = () => { if (piece !== P || mode !== 'done') throw Error('left'); };
  try { const b = await make(P, made, here); here(); learn(4); const name = b && file(P, typeof ext === 'string' ? ext : ext(b), i), d = await MO.door(), f = b && d?.parcel?.(name, b); if (f) gift(f); else tip(b ? await MO.keep(name, b) : 'うまく作れませんでした。もう一度お試しください', 3400); } catch (e) { if (e.message !== 'left') { console.warn(e); tip('うまく作れませんでした。もう一度お試しください', 3400); } } busySave = false; dirty = true;
}
/* ホームページとしてスマホで開いたとき。作ったものを、送るか保存するかを選ぶ。iPhoneでは、どちらも共有の画面から行う */
function gift(f) {
  const what = f.type.startsWith('video') ? '動画' : f.type.startsWith('audio') ? '音' : '絵', [h, p] = $('gift').children; tip(''); h.textContent = what + 'ができました';
  p.textContent = MO.apple ? { 動画: '次の画面で「ビデオを保存」を選ぶと、写真に入ります。LINEやXなどにも送れます。', 音: '次の画面で「“ファイル”に保存」を選ぶと、残せます。LINEなどにも送れます。', 絵: '次の画面で「画像を保存」を選ぶと、写真に入ります。LINEやXなどにも送れます。' }[what] : /webm/.test(f.type) ? 'この形式の動画は、SNSによっては送れません。Chromeで開くと、どこにでも送れる形で作れます。' : 'LINEやX、Instagramなどに、このまま送れます。';
  $('send').textContent = MO.apple ? '保存・投稿する' : '送る・投稿する'; $('keepit').hidden = MO.apple; $('gift').showModal();
  $('send').onclick = async () => { try { await navigator.share({ files: [f] }); $('gift').close(); } catch (e) { if (e.name !== 'AbortError') { p.textContent = 'うまく開けませんでした。もう一度押してください。'; $('keepit').hidden = false; } } };
  $('keepit').onclick = async () => { const s = await MO.keep(f.name, f); $('gift').close(); tip(s, 3400); };
}
$('video').onclick = () => save(async (P, made) => made.video, b => b.type.includes('mp4') ? 'mp4' : 'webm');
$('mp3').onclick = () => save(async (P, made, here) => { if (made.mp3) return made.mp3; const say = (from, to) => u => { here(); tip(`音を書き出しています ${Math.round(100 * (from + (to - from) * u))}%`); }; say(0, 0)(0); await gather(sound(), bands()); here(); const a = await MO.record({ ...P, events: [...P.events, ...(P.take || [])] }, { step: say(0, .4) }); here(); return made.mp3 = await MO.mp3(a, say(.5, 1)); }, 'mp3');
$('still').onclick = () => save(async (P, made, here) => { const i = pg, k = plate.look, id = k + i; if (made[id]) return made[id]; tip('絵を書き出しています'); await settle(); here(); gpu(); if (!metalOk()) return new Promise(r => sheetView(i, 4, P.stamp).toBlob(r, 'image/jpeg', .93));
  const m = forge(i, P, true), { F } = m; for (const w of [2160, 1440]) { const b = await new Promise(r => m.draw(P.total + 99, { width: F.tall ? w : Math.round(w * F.w / F.h), look: k, rich: 0 }).toBlob(r, 'image/jpeg', .93)); if (b) { made[id] = b; break; } } here(); if (pages.length > 1) m.free(); return made[id]; }, 'jpg');   // ページが多いときは、細かい板をすぐ片づける (見せるときに作り直す)

/* ---- 曲に合わせて弾く ---- */
/* 触れた所の音を、曲の和音と拍に合わせて鳴らす。高さは指の高さで、絵の音符に触れたときはその音符の高さ。指を動かしている間は、拍ごとに1つずつ鳴る。
   hands=触れている指、fresh=この回に弾いた音、piece.take=最後まで聴いた回に弾いた音、echo=take をどこまで光らせたか */
let hands = new Map(), fresh = [], echo = 0; const GRAB = 17, SOLO = [1, 2, 2, 8, 1];   // GRAB=絵の音符をつかむ近さ、SOLO=場面ごとの音量 (dB)。曲より前に出すぎず、山場でも埋もれないように
const glint = e => plates[e.page]?.spark?.(e.x, e.y, e.t, e.c, 1);
function jam(id, p, down) {
  const P = piece, pl = player, g = P.grid, h = hands.get(id) || {}, soon = Math.max(0, pl.ctx.currentTime - pl.t1 + .008); hands.set(id, h); if (soon > P.parts[4].to - 2.5 || (!down && Math.hypot(p.x - h.x, p.y - h.y) < 9)) return;
  const fine = P.bpm < 100 ? 2 : 1, when = k => { const j = Math.min(g.length - 2, Math.floor(k)); return g[j] + (g[j + 1] - g[j]) * (k - j); }; let j = 0; while (j < g.length - 2 && g[j + 1] <= soon) j++;
  let k = Math.ceil((j + (soon - g[j]) / (g[j + 1] - g[j])) * fine) / fine; if (down && soon - when(k - 1 / fine) < Math.min(.04 + MO.lag(pl.ctx), (when(k) - when(k - 1 / fine)) / 2)) k -= 1 / fine; if (k === h.k) return;   // 聞こえている拍をわずかに過ぎたときは、次を待たずに鳴らす。1本の指は、1つの拍に1音まで
  const i = paging(plate.t).to; let n = null, far = GRAB; for (const a of pages[i].X.notes) { const d = Math.hypot(a.x - p.x, a.y - p.y); if (d < far) { far = d; n = a; } }
  const c = P.har[Math.min(P.har.length - 1, Math.floor(k) >> 3)], raw = n ? n.raw : 33 + (L.y1 - p.y) / (L.y1 - L.y0) * 65, band = n ? n.band : MO.clamp(Math.floor((p.y - 46) / 80), 0, 9), [name, d] = MO.sets[n?.set || P.set].weave[band], m = MO.near(c.air, MO.clamp(raw + Math.round((c.key - P.home + 18) % 12) - 6, 38, 96));
  const t = when(k), part = P.parts.findIndex(q => t < q.to - .1), e = { t, name, base: m, midi: m, len: 30 / P.bpm, v: Math.pow(10, (SOLO[part] + (down ? 3 : 0) + d + (k % 4 ? 0 : 1.5)) / 20), pan: MO.clamp(p.x / L.W * 6, 0, 6), ring: 1.4, must: 1, to: 1, fi: 0, cut: 0, role: '演奏', page: i, x: n ? n.x : p.x, y: n ? n.y : p.y, c: n ? n.glow : [255, 226, 180] };
  Object.assign(h, { k, x: p.x, y: p.y }); pl.fire(e, Math.max(pl.ctx.currentTime, pl.t1 + t)); fresh.push(e); if (metalOk()) { glint(e); if (down) plates[i].spark(p.x, p.y, plate.t, e.c, .1); } else if (n) hit(n, now());
}
$('unplay').onclick = () => { piece.take = []; delete made.mp3; delete made.video; remember(piece); saves(); tip('弾いた音を消しました。もう一度聴くと、元の曲で録り直します', 3600); };

/* ---- 作った曲の棚 ---- */
let own = null, keeping = null;                               // own=棚の曲を見ている間、しまっておく自分の絵と楽譜  keeping=曲をしまっている途中の作業
const kept = ms => Promise.race([keeping, new Promise(r => setTimeout(r, ms))]);   // しまい終わるのを待つ。手間取る機器では、待つのをあきらめて先へ進む
const LONGS = { 30: '30秒', 60: '1分', 120: '2分' }, picture = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
/* 棚に並べる札の絵。1枚目の板の、いま選んでいる質感の姿 */
const cover = P => picture(metalOk() ? forge(0, P).draw(P.total + 99, { width: 300, look: plate.look, rich: 0 }) : sheetView(0, .5, P.stamp), 'image/jpeg', .86);
/* 棚にしまう絵。重ねた絵は1枚にまとめて縮める。時間がかかるので、楽譜を眺めている間に済ませておく。l=その楽譜の紙 (しまう途中で、別の大きさの紙の曲を開かれてもよいように) */
async function pack(p, l = L) { if (p.art) return; const now = L, a = sheetOf(l.W * 2, l.H * 2), x = a.getContext('2d'); x.scale(2, 2); L = l; try { p.paint(x); p.lines ||= MO.linesOf(p.layers); } finally { L = now; } p.art = await picture(a, 'image/webp', .86); a.width = 0; }
/* 演奏し直すのに要るものだけを取り出して、棚にしまう */
async function store(P) {
  try {
    const { songs, take, kept, ...all } = P, id = P.date.getTime(), l = L, mine = pages.map(p => [p, p.X]), look = plate.look, sets = bands(), img = await cover(P), sheets = [];
    for (const [p, X] of mine) { if (p.X !== X) return; await pack(p, l); sheets.push({ notes: X.notes.map(({ group, ...n }) => n), mood: X.mood, lines: p.lines, frame: !!p.frame, tone: p.tone, art: p.art }); }
    P.safe = await MO.shelf.put({ id, W: l.W, look, sets, piece: all, take: P.take || [], sheets }, { id, stamp: P.stamp, set: P.set, length: P.length, n: mine.length, look, img }); showShelf(); if ($('shelf').open) shelve(true);
  } catch (e) { console.warn('store', e); }
}
/* 弾いた音と、選んだ質感を、しまってある曲に書き足す */
async function remember(P) {
  const look = plate.look; await kept(6000); const s = await MO.shelf.get(P.date.getTime()), c = s && (await MO.shelf.list()).find(c => c.id === s.id); if (!c) return; if (c.look !== look && piece === P) { c.look = look; c.img = await cover(P); } await MO.shelf.put({ ...s, take: P.take || [], look }, c);
}
async function showShelf() { const n = (await MO.shelf.list()).length; $('rack').hidden = !n; $('rack').lastChild.textContent = n ? `棚 ${n}` : '棚'; }
let urls = [], tidy = false;                                 // tidy=消す曲を選んでいる間
/* 棚を開く。again=true は、開いている間に曲がしまい終わったときの並べ直し (その間に閉じられていたら、何もしない) */
async function shelve(again) {
  if (again !== true) { stop(); const slow = setTimeout(() => tip('曲をしまっています'), 150); await kept(6000); clearTimeout(slow); } const a = await MO.shelf.list(); if (again === true && !$('shelf').open) return; const year = String(new Date().getFullYear()), put = (tag, s) => Object.assign(document.createElement(tag), { textContent: s }); urls.forEach(u => URL.revokeObjectURL(u)); urls = []; tidy = tidy && a.length > 0;
  $('empty').hidden = !!a.length; $('count').textContent = tidy ? '消す曲に触れてください' : a.length ? `${a.length}曲` : ''; $('tidy').hidden = $('note').hidden = !a.length; $('tidy').textContent = tidy ? 'やめる' : '曲を消す'; $('shelf').dataset.tidy = tidy ? 1 : '';
  $('cards').replaceChildren(...a.map(c => {
    const b = document.createElement('button'), i = new Image(), [day, time] = c.stamp.split('  '), u = URL.createObjectURL(c.img); urls.push(u); i.src = u; i.alt = ''; if (c.n > 1) b.dataset.many = 1;
    b.append(i, put('b', `${day.startsWith(year) ? day.slice(5) : day} ${time}`), put('span', MO.sets[c.set].name), put('span', LONGS[c.length] + (c.n > 1 ? `・${c.n}枚` : '')));
    b.onclick = async () => { if (!tidy) return visit(c.id); if (!b.dataset.sure) { for (const o of $('cards').children) o.dataset.sure = ''; b.dataset.sure = 1; $('count').textContent = 'もう一度触れると消えます'; return; } await MO.shelf.drop(c.id); showShelf(); shelve(); }; return b;
  })); if (!$('shelf').open) $('shelf').showModal();
}
const shut = () => { tidy = false; if ($('shelf').open) $('shelf').close(); }; $('tidy').onclick = () => { tidy = !tidy; shelve(); };
/* 棚の曲を開く。自分の絵と楽譜は、そのまましまっておく */
async function visit(id) {
  if (!own && piece && piece.date.getTime() === id) { shut(); return recall(); }
  const s = await MO.shelf.get(id); if (!s) { shut(); showShelf(); return tip('この曲は開けませんでした', 3000); }
  plates.forEach(m => m.free()); plates = []; own ||= { L, staff, pages, pg, chosen, piece, made, look: plate.look, mode }; own.sets = s.sets; L = MO.layout(s.W / 880); staff = new MO.Staff(L);
  pages = await Promise.all(s.sheets.map(async q => { const img = await createImageBitmap(q.art), by = []; for (const n of q.notes) (by[n.of] ||= []).push(n); const layers = by.filter(Boolean).map(notes => ({ X: { notes }, run: {}, groups: MO.engrave(notes, L) })); return { layers, X: { notes: q.notes, mood: q.mood, L }, groups: layers.flatMap(l => l.groups), paint: c => c.drawImage(img, 0, 0, L.W, L.H), lines: q.lines, frame: q.frame, tone: q.tone, ink: sheetOf(), stale: true }; }));
  piece = { ...s.piece, take: s.take, kept: true }; made = {}; plate.look = s.look; pick($('looks'), MO.LOOKS.findIndex(([k]) => k === s.look)); body.dataset.guest = 1; $('home').lastChild.textContent = '棚に戻る'; $('replay').textContent = '聴く'; pg = 0; fit(); open(0); shut(); await recall(); if (own) tip('動画は、もう一度聴くと録れます', 3600);
}
/* 棚の曲から、自分の絵と楽譜へ戻る */
function goHome() {
  plates.forEach(m => m.free()); plates = []; const m = own.mode; ({ L, staff, pages, pg, chosen, piece, made } = own); plate.look = own.look; pick($('looks'), MO.LOOKS.findIndex(([k]) => k === plate.look)); own = null; body.dataset.guest = ''; $('home').lastChild.textContent = '楽譜に戻る'; $('replay').textContent = 'もう一度聴く';
  fit(); if (pages.length) open(pg); else bare(); go(m === 'done' ? 'score' : m); if (pages.length) info(); tint(); tip('');
}
$('rack').onclick = shelve; $('shut').onclick = shut; $('shelf').onclose = () => tidy = false;

/* ---- このアプリについて・ブラウザで開く ---- */
const LINK = 'https://tokeruoto.github.io/', HOST = LINK.slice(8, -1), LINE = /\bLine\//.test(navigator.userAgent);
for (const d of document.querySelectorAll('.card')) d.onclick = e => { const r = d.getBoundingClientRect(); if ('shut' in e.target.dataset || (e.target === d && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right))) d.close(); };   // 札の外に触れても閉じる
$('who').onclick = () => /edit|score|done/.test(mode) && $('about').showModal(); $('again').onclick = () => { $('about').close(); lecture(); };
/* 保存できない場所で開いているとき。LINEだけは、リンクの後ろに印を付けると、ブラウザで開き直せる (LINEの公式の仕組み) */
function outside(first) { const [h, p] = $('outside').children; h.textContent = first ? 'ほかのアプリの中で開いています' : 'ブラウザで開くと、保存できます'; p.textContent = (first ? 'このままでも遊べます。ただ、作った曲の保存と、カメラは使えません。ブラウザで開くと、全部使えます。' : 'いま開いている所からは、保存できません。') + (LINE ? '' : `リンクをコピーして、${BROWSER}に貼って開いてください。`); $('hop').hidden = !LINE; $('copy').classList.toggle('go', !LINE); $('outside').showModal(); }
$('how').onclick = () => outside(); $('hop').onclick = () => location.href = LINK + '?openExternalBrowser=1'; $('copy').onclick = async () => { $('outside').close(); copied(); };
const copied = async () => tip(await toClip(LINK) ? `リンクをコピーしました。${BROWSER}のアドレス欄に、貼って開いてください` : `コピーできませんでした。${BROWSER}で ${HOST} を開いてください`, 6000);

/* ---- 毎コマの描画 ---- */
let lastStep = -1, held = false, slow = 0, lastF = 0, lag = .016;
function hit(n, t) { pops.push({ n, t }); staff.pluck(n.x, n.y, 1.2 + n.vel * 2.6, t, n.glow); }
function draw() {
  requestAnimationFrame(draw); const t = now(), dt = t - lastF; lastF = t;
  if (mode === 'ready') return; const live = mode === 'live' || mode === 'done';
  const busy = mode === 'melt' || mode === 'aim' || mode === 'live' || flip || (mode === 'edit' && clip) || (player && player.on) || pops.length || growing.length || staff.hits.size; if (!busy && !dirty) return; dirty = false;
  // めくっている間は、前の画面を横へ送り、新しいページをその隣に描く
  let slide = 0; if (flip) { const u = ease(MO.clamp((t - flip.t) / FLIP, 0, 1)); if (u < 1) { slide = Math.round(cv.width * flip.dir * (1 - u)); cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.drawImage(gone, slide - cv.width * flip.dir, 0); } else flip = null; } at0 = slide;
  if (live) { cx.setTransform(K, 0, 0, K, slide, 0); cx.globalAlpha = 1; dirty = drawPiece(t, Math.min(.1, dt)) || dirty; return; }
  if (player && player.on) { slow = slow * .95 + (dt > .05 ? .05 : 0); if (slow > .6 && player.cap > 40) { player.cap -= 8; slow = 0; } }  // 動きが重い機器では重ねる音を減らす
  cx.setTransform(K, 0, 0, K, slide, 0); cx.globalAlpha = 1;
  if (mode === 'edit' || mode === 'aim') {
    const over = pages.length > 0; sheet(false, t); if (over) { cx.globalAlpha = .6; blit(ink); cx.globalAlpha = 1; } const u = calm.matches ? 1 : Math.min(1, (t - placed) / .42), z = 1 + .09 * Math.pow(1 - u, 2);
    if (u < 1) { dirty = true; cx.globalAlpha = Math.min(1, u * 2.2); } else if (placed > 0) { placed = -9; if (!calm.matches) for (let i = 0; i < L.staves * 5; i++) staff.pluck(L.W * (.25 + .5 * Math.random()), L.y0 + 20 + i * 16, 1.6, t); }
    if (clip && mode === 'edit') { const b = placeBase(clip.width, clip.height, st.spot); cx.save(); cx.translate(L.W * (1 - z) / 2, L.H * (1 - z) / 2); cx.scale(z, z); cx.beginPath(); cx.rect(b.cx, b.cy, b.cw, b.ch); cx.clip(); cx.drawImage(clip.view, b.x, b.y, b.w, b.h); cx.restore(); }   // 五線の上で動く動画
    cx.drawImage(art, L.W * (1 - z) / 2, L.H * (1 - z) / 2, L.W * z, L.H * z); cx.globalAlpha = .28 * u; staff.draw(cx, t); if (over && (photo || clip)) { cx.globalAlpha = .3 * u; blit(ink); } cx.globalAlpha = 1; if (mode === 'aim') aim(t); return;
  }
  const s = Math.max(0, t - t0), fin = t - doneAt, dawning = mode === 'score' && fin < DAWN && !calm.matches, dark = mode === 'melt' && !calm.matches;
  const words = { words: X.mood.words, bpm: Math.round(X.mood.bpm * st.speed / 100), show: calm.matches ? 1 : Math.min(1, fin / .8) };
  if (mode === 'melt') {
    lag = lag * .9 + Math.min(.1, dt) * .1; meltFx.lite = meltFx.lite || (s > .6 && lag > .042);
    const r = meltFx.dusk(s), all = r >= meltFx.reach, old = was.width > 1; if (!all) { sheet(false, t); if (old && dark) blit(ink); }
    if (r > 0) within(() => cx.arc(meltFx.touch.x, meltFx.touch.y, r, 0, 7), !all, () => { sheet(true, t); if (old) { cx.globalAlpha = .6; blit(was); cx.globalAlpha = 1; } });
    if (r > 0 && !all) for (const [w, al] of [[26, .16], [9, .4], [2.5, .95]]) { cx.strokeStyle = MO.rgb(glow, al); cx.lineWidth = w; cx.beginPath(); cx.arc(meltFx.touch.x, meltFx.touch.y, r, 0, 7); cx.stroke(); }
    meltFx.picture(cx, s); blit(dark ? dim : ink);
  } else if (dawning) {
    dirty = true; const x = beam(fin); within(() => cx.rect(0, 0, x, L.H), 1, () => { sheet(false, t, words); blit(ink); }); within(() => cx.rect(x, 0, L.W, L.H), 1, () => { sheet(true, t); if (was.width > 1) { cx.globalAlpha = .6; blit(was); cx.globalAlpha = 1; } blit(dim); });
    while (hops.length && hops[0].x < x) hit(hops.shift(), t);
  } else { sheet(false, t, words); blit(ink); }
  growing = growing.filter(g => { const u = (t - g.t) / .28; if (u >= 1) { g.done = 1; bind(g); MO.stems(cx, g, L, 1, dark); return false; } MO.stems(cx, g, L, 1 - Math.pow(1 - u, 3), dark); return true; });
  const pos = player ? player.position() : -1;
  if (player && player.on && pos >= 0) {
    const q = player.seq, i = Math.floor(pos) % q.length; if (i !== lastStep) { let j = lastStep < 0 ? i : (lastStep + 1) % q.length; for (let g = 0; g < 8; g++) { if (q[j].page === pg) for (const n of q[j].notes) if (MO.heard(n, st.thick / 100)) hit(n, t); if (j === i) break; j = (j + 1) % q.length; } lastStep = i; }
    if (q[i].page === pg) held = false; const soon = q[(i + 2) % q.length].page; if (soon !== pg && !flip && !held) open(soon, true);   // 次のページは、音より少し早くめくる
    if (q[i].page === pg) { const x = L.x0 + (q[i].k + pos - i) * L.dx, g = cx.createLinearGradient(x - 70, 0, x, 0);
    g.addColorStop(0, MO.rgb(glow, 0)); g.addColorStop(1, MO.rgb(glow, .55)); cx.globalCompositeOperation = 'multiply'; cx.fillStyle = g; cx.fillRect(x - 70, 52, 70, L.H - 80); cx.globalCompositeOperation = 'source-over'; cx.fillStyle = MO.INK; cx.fillRect(x - .7, 52, 1.4, L.H - 80); }
  }
  bounce(t, dark);
  if (rings.length) { cx.globalCompositeOperation = dark ? 'lighter' : 'source-over'; rings = rings.filter(q => { const u = (t - q.t) / .5; if (u > 1) return false; cx.strokeStyle = MO.rgb(q.c, .7 * (1 - u)); cx.lineWidth = 1; cx.beginPath(); cx.ellipse(q.x, q.y, 2 + u * q.r * 9, 1 + u * q.r * 3.6, 0, 0, 7); cx.stroke(); return true; }); cx.globalCompositeOperation = 'source-over'; }
  if (mode === 'melt') { if (!plan || !plan.skip) meltFx.drops(cx, s, land, splat); if (s > meltFx.end && !left && !pops.length && !growing.length && plan && plan.next) { const f = plan.next; plan.next = null; f(); } }
  if (dawning) {                                          // 夜明けの光
    const x = beam(fin), band = (w, a, c) => { const g = cx.createLinearGradient(x - w, 0, x + w, 0); g.addColorStop(0, MO.rgb(c, 0)); g.addColorStop(.5, MO.rgb(c, a)); g.addColorStop(1, MO.rgb(c, 0)); cx.fillStyle = g; cx.fillRect(x - w, 0, w * 2, L.H); };
    cx.globalCompositeOperation = 'lighter'; band(170, .55, glow); band(46, .9, [255, 246, 226]); cx.globalCompositeOperation = 'source-over'; band(7, 1, [255, 255, 255]);
  }
}
let at0 = 0;                                                  // めくっている間の、横へのずれ
/* 着地した音符と、鳴った音符の動き */
function bounce(t, dark) {
  pops = pops.filter(p => {
    const n = p.n, u = t - p.t, life = p.land ? .42 : Math.max(.5, n.dur * (player && X ? 15 / (X.mood.bpm * st.speed / 100) : .16)); if (u > life) { if (p.land) { commit(n); MO.tail(cx, n, L, 1, dark && MO.rgb(n.glow, .9)); MO.head(cx, n, 1, dark && MO.rgb(n.glow)); } return false; }
    if (p.land) {                                         // 着地：光ってつぶれて、弾んで、音符の形に落ち着く
      const q = Math.exp(-u * 9) * Math.cos(u * 26) * .55, r = 4 + u * 62, c = dark ? n.glow : n.color, e = (15 + 40 * n.vel) * n.z * (1 - u / life);
      if (dark) { cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = 1 - u / life; cx.drawImage(MO.orb(c), n.x - e, n.y - e, e * 2, e * 2); }
      cx.strokeStyle = MO.rgb(c, .6 * (1 - u / life)); cx.lineWidth = 1.3; cx.beginPath(); cx.ellipse(n.x, n.y, r, r * .42, 0, 0, 7); cx.stroke(); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
      MO.tail(cx, n, L, Math.min(1, u / .36), dark && MO.rgb(c, .9)); MO.head(cx, n, 1, dark && MO.rgb(c), 1 + q, 1 - q);
    } else {                                              // 演奏：光って跳ねる
      const e = Math.exp(-u * 5.5), y = -Math.sin(Math.min(1, u / .3) * Math.PI) * 7 * n.vel, R = 9 + 17 * (1 - e); cx.fillStyle = MO.rgb(n.color, .3 * e); cx.beginPath(); cx.arc(n.x, n.y, R, 0, 7); cx.fill();
      if (n.long) { cx.save(); cx.beginPath(); cx.rect(n.x, n.y - 9, n.dur * L.dx * Math.min(1, u / life), 18); cx.clip(); cx.lineCap = 'round'; cx.strokeStyle = MO.rgb(n.color, .9); cx.lineWidth = 3.6; cx.beginPath(); for (let i = 0; i <= n.dur * L.dx - 14; i += 4) cx.lineTo(n.x + 8 + i, n.y + Math.sin(i * .35 - u * 26) * 1.8 * e * 2); cx.stroke(); cx.restore(); }
      cx.save(); cx.translate(0, y); MO.head(cx, n, 1 + .75 * e); cx.restore();
    }
    return true;
  });
}
function sheet(dark, t, o) { cx.fillStyle = dark ? night : '#fff'; cx.fillRect(0, 0, L.W, L.H); staff.draw(cx, t, { ...o, night: dark, glow: !(meltFx && meltFx.lite) }); }   // 紙と五線
function within(path, on, f) { cx.save(); if (on) { cx.beginPath(); path(); cx.clip(); } f(); cx.restore(); }
function blit(v) { cx.save(); cx.setTransform(1, 0, 0, 1, at0, 0); cx.drawImage(v, 0, 0); cx.restore(); }
function aim(t) { const a = aimAt; if (a.wait) return; for (let i = 0; i < 3; i++) { const u = (t * .7 + i / 3) % 1; cx.strokeStyle = `rgba(255,255,255,${1 - u})`; cx.lineWidth = 5; cx.beginPath(); cx.arc(a.x, a.y, 8 + u * 46, 0, 7); cx.stroke(); cx.strokeStyle = `rgba(23,22,26,${1 - u})`; cx.lineWidth = 2; cx.stroke(); } }
let aimAt = { x: 0, y: 0 };

/* ---- 指・マウス ---- */
const at = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * L.W, y: (e.clientY - r.top) / r.height * L.H }; };
let cur = null; const fingers = new Map(), played = new WeakMap();
function rub(id, p) {                                          // なぞった音符を鳴らす
  const pl = sound(), touch = fingers.get(id); fingers.set(id, p); if (!pl) return; const t = now(), n = Math.max(1, Math.ceil(Math.hypot(p.x - touch.x, p.y - touch.y) / 8)), found = [];
  for (let i = 1; i <= n; i++) { const x = touch.x + (p.x - touch.x) * i / n, y = touch.y + (p.y - touch.y) * i / n; for (const a of X.notes) if (Math.abs(a.x - x) < 9 && Math.abs(a.y - y) < 9 && !(t - (played.get(a) ?? -9) < .3)) { played.set(a, t); found.push(a); } }
  found.slice(0, 10).forEach(a => { pl.note({ ...a, dur: Math.max(3, a.dur), u: a.x / L.W }, pl.ctx.currentTime + .005, .16, found.length, 1.5); hit(a, t); });
}
cv.addEventListener('pointerdown', e => {
  if (e.button) return; e.preventDefault(); const p = at(e);
  if (mode === 'aim') return melt(p);
  if (mode === 'live' || mode === 'done') { cv.setPointerCapture(e.pointerId); if (mode === 'live') jam(e.pointerId, p, true); return shine(p); }
  if (mode === 'score') { cv.setPointerCapture(e.pointerId); fingers.set(e.pointerId, p); rub(e.pointerId, p); return; }
  if (mode !== 'edit' || cur) return; cv.setPointerCapture(e.pointerId); cur = { id: e.pointerId, s: { c: COLORS[st.color][1], w: SIZES[st.size][1] * (st.erase ? 1.8 : 1), e: st.erase, p: [[p.x / L.W, p.y / L.H]] } }; st.strokes.push(cur.s); stroke(cur.s); dirty = true; $('undo').disabled = false;
});
function shine(p) { plate.tx = (p.x / L.W - .5) * 1.5; plate.ty = (p.y / L.H - .5) * 1.5; plate.touch = now(); dirty = true; }   // なぞった方向に、光の向きを変える
cv.addEventListener('pointermove', e => {
  if (mode === 'live' && hands.has(e.pointerId)) jam(e.pointerId, at(e)); if (mode === 'live' || mode === 'done') return shine(at(e));
  if (mode === 'score' && fingers.has(e.pointerId)) return rub(e.pointerId, at(e)); if (!cur || cur.id !== e.pointerId) return;
  const P = cur.s.p; for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = at(q), l = P[P.length - 1]; if (Math.hypot(p.x - l[0] * L.W, p.y - l[1] * L.H) > 2.2) { P.push([+(p.x / L.W).toFixed(4), +(p.y / L.H).toFixed(4)]); stroke({ ...cur.s, p: P.slice(-4) }); } } dirty = true;
});
const up = e => { fingers.delete(e.pointerId); hands.delete(e.pointerId); if (cur && cur.id === e.pointerId) { cur = null; redrawArt(); tint(); } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
// 紙の上の素早い動きを、ブラウザがスクロールと思い込むと、すぐあとの一押しが「止める合図」として飲み込まれる。紙の上の指は、全部こちらで受け取る
cv.addEventListener('touchstart', e => e.cancelable && e.preventDefault(), { passive: false });

/* ---- ボタン ---- */
const pick = (box, i) => [...box.children].forEach((b, j) => { b.setAttribute('aria-checked', j === i); b.tabIndex = j === i ? 0 : -1; });
const radio = box => box.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const a = [...box.children], b = a[(a.indexOf(document.activeElement) + d + a.length) % a.length]; b.focus(); b.click(); });
COLORS.forEach(([n, c], i) => { const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', n); b.innerHTML = `<i style="--c:${c}"></i>`; b.onclick = () => { st.color = i; pick($('colors'), i); erase(false); leaveAim(); }; $('colors').append(b); });
for (const k of TONES) { const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.textContent = MO.sets[k].name; b.onclick = () => tone(k); $('sets').append(b); }
MO.LOOKS.forEach(([k, name], i) => { const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.textContent = name; b.onclick = () => { if (k === plate.look) return; plate.from = plate.look; plate.look = k; plate.turn = now(); pick($('looks'), i); dirty = true; if (mode === 'done' && made.video && made.look !== k) tip('もう一度聴くと、動画もこの質感に', 3200); }; $('looks').append(b); }); pick($('looks'), 0);
radio($('colors')); radio($('sets')); radio($('looks')); radio($('layers')); $('stack').onclick = stack; $('cancel').onclick = unstack; $('wipe').onclick = wipe; $('make').onclick = () => { stop(); $('spans').hidden = !$('spans').hidden; [...$('spans').querySelectorAll('button')].forEach(b => b.setAttribute('aria-pressed', +b.value === st.length)); };
for (const b of $('spans').querySelectorAll('button')) b.onclick = () => make(+b.value);
 $('replay').onclick = perform; $('quit').onclick = $('home').onclick = back;
function erase(v) { st.erase = v; $('erase').setAttribute('aria-pressed', v); }
function leaveAim() { plan = null; if (mode === 'aim') { go('edit'); tip(''); if (clip) redrawArt(); } }
/* 紙に乗せる絵を差し替える。photo=写真、base=見本、movie=動画 */
function put({ photo: a = null, base = null, movie = null } = {}) {
  if (own) goHome();
  if (mode === 'melt') edit(); else if (mode !== 'edit' && mode !== 'aim') { if (full()) { if (movie) movie.close(); return false; } if (mode !== 'score') back(); stack(); }   // 楽譜の上に放り込まれた絵は、重ねる
  plan = coming = null; if (clip && clip !== movie) clip.close(); lay({ photo: a, clip: movie, base, strokes: [] }); go('edit'); redrawArt(); tint(); placed = now(); return true;
}
function size() { $('dot').setAttribute('r', [2.2, 4.6, 8.5][st.size]); $('size').setAttribute('aria-label', '太さ：' + SIZES[st.size][0]); }
$('size').onclick = () => { st.size = (st.size + 1) % 3; size(); leaveAim(); };
$('erase').onclick = () => { erase(!st.erase); leaveAim(); };
$('undo').onclick = () => { st.strokes.pop(); leaveAim(); redrawArt(); tint(); };
$('blank').onclick = () => { put(); placed = -9; tip('五線の上に、自由に描いてください', 2400); };
$('sample').onclick = () => { const b = st.base; put({ base: { sample: b && 'sample' in b ? (b.sample + 1) % MO.samples.length : 0 } }); tip('見本：' + MO.samples[st.base.sample].name, 1400); };
$('photo').onclick = () => { leaveAim(); own1(); $('file').click(); };
for (const i of ['file', 'snap', 'reel']) $(i).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f); };
/* つなぐ写真は、まとめて選べる。ただし、まとめて選ぶと1枚も届かないアプリがあるので、一度も届いていないうちに空振りしたら、次からは1枚ずつにする */
let many = false; $('more').onclick = () => { leaveAim(); $('plus').click(); };
$('plus').onchange = e => { const f = [...e.target.files]; e.target.value = ''; many ||= e.target.multiple && f.length > 0; chain(f, true); };
$('plus').oncancel = e => { if (many || !e.target.multiple) return; e.target.multiple = false; tip('写真が入らないときは、1枚ずつ選んでみてください', 4600); };
/* カメラ。「写真を撮る」「動画を撮る」を選ぶと、スマホのカメラが開く。Androidのアプリの中に出したページからは開けない (アルバムが開いてしまう) ので、代わりの方法を見せる */
const inApp = MO.inApp, BROWSER = /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? 'Safari' : 'Chrome';
const shoot = (on, other = inApp) => { $('shoot').hidden = !on; $('shoot').dataset.other = other ? 1 : ''; $('camera').setAttribute('aria-expanded', on); }; $('hint').textContent = `リンクを${BROWSER}に貼って開くと、直接撮れます`;
async function toClip(s) { try { await navigator.clipboard.writeText(s); return true; } catch (e) { } const t = document.createElement('textarea'); t.value = s; t.className = 'film'; body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } t.remove(); return ok; }
$('stuck').onclick = () => shoot(true, true); $('shot').onclick = () => { shoot(false); $('file').click(); };
$('link').onclick = () => { shoot(false); copied(); };
$('camera').onclick = () => { leaveAim(); shoot($('shoot').hidden); }; $('takephoto').onclick = () => { shoot(false); $('snap').click(); }; $('takevideo').onclick = () => { shoot(false); $('reel').click(); };
addEventListener('pointerdown', e => { if (!$('shoot').hidden && !e.target.closest('#shoot,#camera')) shoot(false); if (!e.target.closest('#spans,#make')) $('spans').hidden = true; if (!$('order').hidden && !e.target.closest('#order,#strip')) { $('order').hidden = true; if (e.target === cv) e.stopPropagation(); } }, true);
$('prev').onclick = () => leaf(-1); $('next').onclick = () => leaf(1); $('skip').onclick = () => { if (!plan || !plan.busy) return; plan.skip = true; tip('楽譜にしています'); const f = plan.next; plan.next = null; if (f) f(); };
$('melt').onclick = async () => {
  sound(); if (mode === 'aim') return melt(null); if (!hasInk()) return empty(); const c = clip;
  if (c && !c.scenes) { c.eager = true; tip('動画を読み取っています'); await c.job; if (clip !== c || mode !== 'edit' || plan) return; }
  aimAt = { x: L.W / 2, y: L.H / 2, wait: true }; if (album.length) turnTo(0); const run = scout(); if (c) redrawArt(run.list[0].paint); go('aim'); tip('溶かしたい所に触れてください');
  const A = await run.list[0].job; if (plan !== run || run.busy) return; if (A.notes.length) aimAt = loudest(A); else if (run.list.length < 2) { leaveAim(); empty(); }
};
function empty() { tip('まだ絵がありません。線を描くか、写真を選んでください', 3200); }
function hasInk() { if (clip) return true; const t = sheetOf(48, 48), c = t.getContext('2d', { willReadFrequently: true }); c.drawImage(art, 0, 0, 48, 48); return c.getImageData(0, 0, 48, 48).data.some((v, i) => i % 4 === 3 && v > 0); }
$('play').onclick = play; $('back').onclick = edit;
$('speed').oninput = e => { st.speed = +e.target.value; if (player) player.rate = st.speed / 100; dirty = true; };
let thickF = 0; $('thick').oninput = e => { st.thick = +e.target.value; if (player) player.thick = st.thick / 100; cancelAnimationFrame(thickF); thickF = requestAnimationFrame(() => { if (mode !== 'score') return; inkAll(); info(); }); };
function backing() { $('backing').setAttribute('aria-pressed', st.backing); $('backing').textContent = st.backing ? '伴奏あり' : '伴奏なし'; }
$('backing').onclick = () => { st.backing = !st.backing; backing(); if (player) player.backing = st.backing; };
addEventListener('keydown', e => { if (e.code === 'Space' && mode === 'score' && (e.target === body || e.target === cv)) { e.preventDefault(); play(); } if ((e.ctrlKey || e.metaKey) && e.key === 'z' && mode === 'edit' && st.strokes.length) { e.preventDefault(); $('undo').click(); } });

/* ---- 写真をつなぐ ---- */
/* 見出しに並ぶ、小さな写真の帯。触れるとその写真が五線に乗り、順番を変えたり、外したりできる */
function strip() {
  const on = mode === 'edit' || mode === 'aim', n = album.length; body.dataset.album = on && n ? 1 : ''; $('more').hidden = !on || !photo || !!clip || n >= MOST; $('more').textContent = n ? '＋' : '＋写真をつなぐ';
  $('strip').replaceChildren(...album.map((s, i) => { const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `${i + 1}枚目の写真`); if (!s.face) { const p = s.photo, q = Math.min(p.width, p.height), c = s.face = sheetOf(72, 72), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(p, (p.width - q) / 2, (p.height - q) / 2, q, q, 0, 0, 72, 72); } b.append(s.face); b.onclick = () => { leaveAim(); turnTo(i); $('order').hidden = false; }; return b; })); pick($('strip'), leafAt); $('toleft').disabled = !leafAt; $('toright').disabled = leafAt >= n - 1;
}
function turnTo(i) { tuck(); leafAt = i; face(album[i]); redrawArt(); tint(); placed = -9; strip(); }
const swap = d => { tuck(); const a = album, j = leafAt + d; [a[leafAt], a[j]] = [a[j], a[leafAt]]; leafAt = j; strip(); };
$('toleft').onclick = () => swap(-1); $('toright').onclick = () => swap(1);
$('out').onclick = () => { album.splice(leafAt, 1); leafAt = Math.min(leafAt, album.length - 1); face(album[leafAt]); if (album.length < 2) { album = []; leafAt = 0; $('order').hidden = true; } redrawArt(); tint(); strip(); };
/* 写真を撮った日時。写真のファイルに書かれていなければ、ファイルの日付 */
async function taken(f) {
  try { const d = new DataView(await f.slice(0, 131072).arrayBuffer()); if (d.getUint16(0) !== 0xffd8) throw 0;
    for (let p = 2; p < d.byteLength - 12;) { const mark = d.getUint16(p), len = d.getUint16(p + 2); if (mark !== 0xffe1 || d.getUint32(p + 4) !== 0x45786966) { if (mark >> 8 !== 0xff || mark === 0xffda) break; p += 2 + len; continue; }
      const o = p + 10, le = d.getUint16(o) === 0x4949, u16 = i => d.getUint16(o + i, le), u32 = i => d.getUint32(o + i, le), find = (at, tag) => { for (let i = 0, n = u16(at); i < n; i++) if (u16(at + 2 + i * 12) === tag) return at + 2 + i * 12; return 0; }, sub = find(u32(4), 0x8769), a = sub && find(u32(sub + 8), 0x9003), b = a || find(u32(4), 0x132);
      if (b) { let s = ''; for (let i = 0; i < 19; i++) s += String.fromCharCode(d.getUint8(o + u32(b + 8) + i)); const t = Date.parse(s.replace(/^(\d+):(\d+):(\d+) /, '$1-$2-$3T')); if (t > 0) return t; } break; } } catch (e) { }
  return f.lastModified || 0;
}
const opened = f => new Promise((ok, no) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => { URL.revokeObjectURL(u); no(Error('image')); }; i.src = u; });
/* 何枚かの写真を選んだとき。撮った順に並べる。add=いまある写真に足す */
async function chain(files, add) {
  if (mode === 'melt') return; const f = files.filter(f => f.type.startsWith('image/') || (!f.type && !/\.(mp4|mov|m4v|webm)$/i.test(f.name))), mine = coming = {}; if (!f.length) return files[0] ? add ? tip('つなげるのは写真だけです', 2600) : load(files[0]) : null; if (!add && f.length < 2) return load(f[0]);
  tuck(); const had = add && photo ? album.length ? album : [source()] : [], room = MOST - had.length, list = []; let bad = 0;
  for (const [i, a] of f.slice(0, room).entries()) { tip(`写真を開いています ${i + 1}/${Math.min(room, f.length)}`); try { list.push({ photo: shrunk(await opened(a), 1400), when: await taken(a), base: null, strokes: [] }); } catch (e) { bad++; } if (mine !== coming || mode === 'melt') return; }
  if (!list.length) return tip('この画像は開けませんでした。別の写真を試してください', 3200); list.sort((a, b) => a.when - b.when); if (!had.length && !put({ photo: list[0].photo })) return; const spot = st.spot; album = [...had, ...list.map(a => ({ ...a, spot }))]; if (album.length < 2) album = [];
  leafAt = had.length; if (album.length) face(album[leafAt]); redrawArt(); tint(); placed = now(); strip(); tip(f.length > room ? `つなげるのは${MOST}枚までです` : bad ? `${bad}枚は開けませんでした` : had.length ? '小さな写真に触れると、並べかえられます' : `${album.length}枚を、撮った順に並べました`, 3000);
}

/* ---- 写真と動画 ---- */
const shrunk = (img, most = 2000) => { const k = Math.min(1, most / Math.max(img.naturalWidth, img.naturalHeight)), c = sheetOf(Math.max(1, img.naturalWidth * k), Math.max(1, img.naturalHeight * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c; };
function load(f) {
  if (f.type.startsWith('video/') || (!f.type && /\.(mp4|mov|m4v|webm)$/i.test(f.name))) return loadClip(f);
  if (!f.type.startsWith('image/') && f.type) return tip('写真か動画を選んでください', 2600); const url = URL.createObjectURL(f), img = new Image(), mine = coming = {};
  img.onload = () => { URL.revokeObjectURL(url); if (mine === coming && put({ photo: shrunk(img) })) tip('写真の上にも描けます', 2000); };
  img.onerror = () => { URL.revokeObjectURL(url); if (mine === coming) tip('この画像は開けませんでした。別の写真を試してください', 3200); }; img.src = url;
}
/* 動画を紙に乗せて動かし、そのあいだに、見た目の違う場面を探す */
async function loadClip(f) {
  tip('動画を開いています'); const c = new MO.Clip(f), mine = coming = {}; try { await c.open(); } catch (e) { const seen = c.view.videoWidth; c.close(); if (mine === coming) tip(seen ? '動画を読み取れませんでした。省電力モードを切ると、読み取れることがあります' : 'この動画は開けませんでした。別の動画を試してください', 4200); return; }
  if (mine !== coming || mode === 'melt') return c.close(); if (!put({ movie: c })) return;
  c.job = c.scan(u => { if (clip === c && mode === 'edit' && now() - sure > 4 && (c.eager || u < 1)) tip(`動画を読み取っています ${Math.round(u * 100)}%`); }).catch(e => { console.warn(e); return c.scenes = c.scenes || [{ t: 0, img: c.grab() }]; });
  await c.job; const n = c.scenes.length; if (clip === c && mode === 'edit' && !c.eager && now() - sure > 4) tip(n < 2 ? '動画の上にも描けます' : pages.length ? `${n}つの場面を、楽譜に重ねます` : `${n}つの場面が、${n}ページの楽譜になります`, 2800);
}
let coming = null;                                            // いちばん新しく選ばれた写真か動画のしるし。先に選んだものが、あとから割り込まないように
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer.files]; if (mode === 'melt') return; if (f.length > 1) chain(f); else if (f[0]) load(f[0]); });
addEventListener('paste', e => { const f = [...e.clipboardData.files][0]; if (f && mode !== 'melt') load(f); });

/* ---- 画面の大きさが変わったとき。楽譜ができたあとは紙の形を保つ ---- */
let rz; const ro = new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(reshape, 60); });
function reshape() { if (!L || (!pages.length && (mode === 'edit' || mode === 'aim'))) { const r = $('stage').getBoundingClientRect(); if (r.width > 40 && r.height > 40 && (!L || Math.abs(MO.layout(r.width / r.height).W - L.W) > 1 || cv.width < 2)) { const c = cur; leaveAim(); paper(); cur = c; return; } } fit(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) mode === 'live' ? finish(false) : stop(); else if (mode === 'done' && !metalOk()) recall(); else if (mode === 'edit' && clip) clip.play(); });

/* ---- 開始 (新しい版に差し替わっても、描きかけの絵を戻す) ---- */
function boot(d) {
  if (d && d.strokes) { Object.assign(st, { strokes: d.strokes, base: d.base, spot: d.spot ?? .5, color: d.color, size: d.size, set: d.set, backing: d.backing, speed: d.speed, thick: d.thick ?? 50, length: d.length ?? 60 }); if (d.photo) { const i = new Image(); i.onload = () => { photo = shrunk(i); st.base = null; redrawArt(); tint(); strip(); }; i.src = d.photo; } }
  pick($('colors'), st.color); pick($('sets'), Object.keys(MO.sets).indexOf(st.set)); size(); $('speed').value = st.speed; $('thick').value = st.thick; backing();
  MO.door().then(d => $('saves').dataset.off = d ? '' : 1);
  const stock = () => MO.band.fetch(MO.sets[st.set].band); if (MO.alone) addEventListener('pointerdown', stock, { once: true, capture: true }); else setTimeout(stock, 1200);   // 楽器の録音 (約5MB) は、開いたらすぐ裏で取り寄せておく。ホームページでは、開いただけで帰る人の通信量を使わないよう、最初に触れたときに
  paper(); tint(); go('edit'); placed = now(); ro.observe($('stage')); requestAnimationFrame(draw); document.fonts?.addEventListener?.('loadingdone', () => dirty = true); for (const m of Object.values(MO.moods)) document.fonts?.load('600 17px "Shippori Mincho"', m.words + '= 0123456789').then(() => dirty = true, () => { }); document.fonts?.load('700 21px "Shippori Mincho"', '0123456789.:').catch(() => { });
}
/* 新しい版へ引き継げるのは約256KBまで。超えるときは、写真を縮め、線の点を間引く。重ねる絵をまだ乗せていないときは、いちばん上の絵を引き継ぐ */
function keep() {
  const s = runs.length && !hasInk() ? runs[runs.length - 1].src : { ...source(), clip }, all = { ...st, base: s.base, spot: s.spot }, photo = s.photo || (s.clip && s.clip.scenes && s.clip.scenes[0].img) || null;   // 動画は、最初の場面を写真として引き継ぐ
  const shrink = side => { const k = Math.min(1, side / Math.max(photo.width, photo.height)), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.max(1, photo.width * k); c.height = Math.max(1, photo.height * k); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(photo, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .8); };
  for (const [side, skip] of [[1400, 1], [1000, 1], [1000, 2], [700, 2], [500, 4], [350, 8]]) {
    const d = { ...all, strokes: s.strokes.map(s => ({ ...s, p: s.p.filter((_, i) => i % skip === 0 || i === s.p.length - 1) })), photo: photo && shrink(side) }; if (JSON.stringify(d).length < 25e4) return d;
  }
  return { ...all, strokes: [], photo: photo && shrink(350) };
}
const hot = window.claude?.hot; hot?.snapshot?.(keep);
if (hot?.ready) hot.ready(boot); else boot(hot?.data); showShelf(); if (!memo.seen) { lesson = 0; if (MO.alone && inApp) { outside(true); $('outside').onclose = () => { $('outside').onclose = null; teach(); }; } else teach(); }
MO.up = true;   // ここまで動いた印 (古いブラウザ向けの案内を出さない)
if (location.protocol === 'file:') window.__mo = { get mode() { return mode; }, get X() { return X; }, get player() { return player; }, get L() { return L; }, get meltFx() { return meltFx; }, get metal() { return plates[pg]; }, get plates() { return plates; }, get pages() { return pages; }, get pg() { return pg; }, get clip() { return clip; }, get plan() { return plan; }, get dim() { return dim; }, art, leaf, show, tip, get air() { return [left, growing.length, pops.length]; }, get runs() { return runs; }, get sel() { return sel; }, get piece() { return piece; }, get made() { return made; }, get album() { return album; }, get own() { return own; }, get fresh() { return fresh; }, jam, chain, shelve, visit, make, back, get plate() { return plate; }, perform, taste, get t0() { return t0; }, set time(v) { fake = v; dirty = true; }, melt, play, sound };   // 手元での試験用
}
