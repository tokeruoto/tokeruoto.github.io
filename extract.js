/* 絵 → 音符の一覧。計算だけの部品で、画面にも音にも触れない。
   座標の単位は「楽譜の単位」(1ページの高さ = 880)。 */
(function (root) {
const MO = root.MO = root.MO || {};
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* 楽譜1ページの寸法。段の数は常に10、小節の数は横幅で決まる */
MO.layout = function (aspect) {
  const H = 880, W = Math.round(clamp(H * aspect, 500, 1900));
  const measures = W > 1000 ? 8 : 4, steps = measures * 16;
  const x0 = 58, x1 = W - 16;
  return {
    W, H, S: 10, staves: 10, measures, steps, x0, x1, dx: (x1 - x0) / steps,
    y0: 46, y1: 846,
    cy: i => 86 + i * 80,                 // i段目のまん中の線
    x: k => x0 + (k + .5) * (x1 - x0) / steps
  };
};

/* 種を固定した乱数。同じ絵からは同じ楽譜ができる */
MO.rng = function (seed) {
  let s = seed >>> 0;
  return () => {
    s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
};

function blur(a, w, h) {
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = y * w, g = i => a[r + clamp(i, 0, w - 1)];
    t[r + x] = (g(x - 2) + g(x + 2) + 4 * (g(x - 1) + g(x + 1)) + 6 * a[r + x]) / 16;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const g = j => t[clamp(j, 0, h - 1) * w + x];
    o[y * w + x] = (g(y - 2) + g(y + 2) + 4 * (g(y - 1) + g(y + 1)) + 6 * t[y * w + x]) / 16;
  }
  return o;
}

MO.blur = blur;

/* 目を細めて見たとき (1/4に縮めたとき) にも残る輪郭の強さ。毛並みのような細かい模様と、形の輪郭を区別する */
function squint(ch, w, h) {
  const W = w >> 2, H = h >> 2, n = W * H, out = new Float32Array(n);
  for (const c of ch) {
    const a = new Float32Array(n);
    for (let y = 0; y < H * 4; y++) for (let x = 0; x < W * 4; x++) a[(y >> 2) * W + (x >> 2)] += c[y * w + x] / 16;
    const b = blur(a, W, H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, u = b[i + 1] - b[i - 1], v = b[i + W] - b[i - W]; out[i] += u * u + v * v; }
  }
  for (let i = 0; i < n; i++) out[i] = Math.sqrt(out[i]);
  const top = [...out].sort((p, q) => q - p)[n * .06 | 0] || 1e-3;
  return { W, H, top, v: out };
}
const coarse = MO.coarse = (E, x, y) => { const { W, H, top, v } = E.squint; let m = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) m = Math.max(m, v[clamp((y >> 2) + b, 0, H - 1) * W + clamp((x >> 2) + a, 0, W - 1)] || 0); return Math.min(1, m / top); };

/* 輪郭検出。細い線になった輪郭 (thin) と、つながりごとの長さを返す */
function findEdges(img, frame) {
  const { width: w, height: h, data: d } = img, n = w * h;
  const Y = new Float32Array(n), U = new Float32Array(n), V = new Float32Array(n), A = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const a = d[j + 3] / 255, r = (d[j] * a + 255 * (1 - a)) / 255, g = (d[j + 1] * a + 255 * (1 - a)) / 255, b = (d[j + 2] * a + 255 * (1 - a)) / 255;
    Y[i] = .299 * r + .587 * g + .114 * b; U[i] = (b - Y[i]) * .8; V[i] = (r - Y[i]) * .8; A[i] = a;
  }
  const ch = [blur(Y, w, h), blur(U, w, h), blur(V, w, h)];
  const mag = new Float32Array(n), gx = new Float32Array(n), gy = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; let sum = 0, best = 0;
    for (const c of ch) {
      const X = (c[i - w + 1] + 2 * c[i + 1] + c[i + w + 1] - c[i - w - 1] - 2 * c[i - 1] - c[i + w - 1]) / 4;
      const Z = (c[i + w - 1] + 2 * c[i + w] + c[i + w + 1] - c[i - w - 1] - 2 * c[i - w] - c[i - w + 1]) / 4;
      const m = X * X + Z * Z; sum += m;
      if (m > best) { best = m; gx[i] = X; gy[i] = Z; }
    }
    mag[i] = Math.sqrt(sum);
  }
  if (frame) {                            // 写真の四角い縁は絵の輪郭ではないので無視する
    const near = (v, a) => Math.abs(v - a) <= 4;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
      if (near(x, frame.x) || near(x, frame.x + frame.w) || near(y, frame.y) || near(y, frame.y + frame.h)) mag[y * w + x] = 0;
  }
  const hist = new Uint32Array(512); let covered = 0;
  for (let i = 0; i < n; i++) if (A[i] > .1) { covered++; hist[Math.min(511, mag[i] * 512 | 0)]++; }
  let acc = 0, p = 511;
  while (p > 0 && (acc += hist[p]) < covered * .02) p--;
  const hi = clamp(p / 512 * .42, .035, .16), lo = hi * .45;

  const thin = new Float32Array(n);
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x, m = mag[i]; if (m < lo) continue;
    const ax = Math.abs(gx[i]), ay = Math.abs(gy[i]), diag = gx[i] * gy[i] > 0 ? w + 1 : w - 1;
    const o = ax > 2.4 * ay ? 1 : ay > 2.4 * ax ? w : diag;
    if (m >= mag[i - o] && m > mag[i + o]) thin[i] = m;
  }
  const len = new Uint16Array(n), seen = new Uint8Array(n), stack = [];
  for (let s = 0; s < n; s++) {
    if (!thin[s] || seen[s]) continue;
    let peak = 0; const comp = []; stack.push(s); seen[s] = 1;
    while (stack.length) {
      const i = stack.pop(); comp.push(i); if (thin[i] > peak) peak = thin[i];
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const j = i + b * w + a; if (thin[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    const keep = peak >= hi && comp.length >= 7;
    for (const i of comp) if (keep) len[i] = Math.min(65535, comp.length); else thin[i] = 0;
  }
  return { w, h, thin, len, mag, gx, gy, Y, A, hi, squint: squint(ch, w, h) };
}

/* 絵全体の雰囲気 */
function readMood(img, E, count) {
  const d = img.data, n = E.w * E.h;
  let c = 0, L = 0, sx = 0, sy = 0, sat = 0;
  for (let i = 0; i < n; i++) {
    const a = E.A[i]; if (a < .1) continue;
    const j = i * 4, r = d[j] / 255, g = d[j + 1] / 255, b = d[j + 2] / 255;
    const al = r - (g + b) / 2, be = (g - b) * .866, s = Math.hypot(al, be);
    c++; L += E.Y[i]; sat += s; sx += al * s; sy += be * s;
  }
  c = c || 1; L /= c; sat /= c;
  const hue = (Math.atan2(sy, sx) * 180 / Math.PI + 360) % 360;
  const warm = sat < .06 ? 0 : Math.cos((hue - 25) * Math.PI / 180);
  const detail = clamp(count / 900, 0, 1);
  let kind = sat < .06 ? 'gray' : warm > 0 ? (L > .42 ? 'warmBright' : 'warmDark') : (L > .45 ? 'coolBright' : 'coolDark');
  const M = MO.moods[kind];
  return {
    kind, hue, sat, light: L, warm, detail, words: M.words, chords: M.chords, scale: M.scale,
    root: [5, 7, 2, 9, 4, 0, 10, 3][Math.floor(hue / 45) % 8],
    bpm: Math.round(clamp(M.bpm + (L - .5) * 24 + detail * 8, 58, 116))
  };
}

/* 曲調の中心の音。長調はその主音、短調は同じ音階を使う長調の主音。ページどうしを同じ調にそろえるために使う */
const SHIFT = { warmBright: 0, gray: 0, coolBright: 7, warmDark: 3, coolDark: 3 };
MO.center = mood => (mood.root + SHIFT[mood.kind]) % 12;

/* 曲調の辞書。chords は1小節ごとの和音 (主音からの半音の数) */
MO.moods = {
  warmBright: { words: 'あかるく はずんで', bpm: 96, scale: [0, 2, 4, 7, 9], chords: [[0, 4, 7, 2], [7, 11, 2], [9, 0, 4, 7], [5, 9, 0, 7]] },
  warmDark: { words: 'あつく たっぷりと', bpm: 78, scale: [0, 3, 5, 7, 10], chords: [[0, 3, 7], [8, 0, 3, 7], [5, 8, 0], [7, 10, 2, 5]] },
  coolBright: { words: 'すずしげに かろやかに', bpm: 88, scale: [0, 2, 4, 7, 11], chords: [[0, 4, 7, 11], [2, 6, 9], [9, 0, 4, 7], [7, 11, 2, 6]] },
  coolDark: { words: 'しずかに ふかく', bpm: 70, scale: [0, 2, 3, 7, 10], chords: [[0, 3, 7, 10], [8, 0, 3], [3, 7, 10, 2], [10, 2, 5]] },
  gray: { words: 'おだやかに まっすぐ', bpm: 80, scale: [0, 2, 5, 7, 9], chords: [[0, 5, 7], [5, 9, 0], [2, 5, 9], [7, 0, 2]] }
};

/* 輪郭の近くで、紙ではなく絵のほうの色を拾う */
function inkColor(img, E, i) {
  const { w, h } = E, x = i % w, y = i / w | 0, m = Math.hypot(E.gx[i], E.gy[i]) || 1;
  let best = null, score = -1;
  for (const s of [-3, 3, -1.5, 1.5, 0]) {
    const a = clamp(Math.round(x + E.gx[i] / m * s), 0, w - 1), b = clamp(Math.round(y + E.gy[i] / m * s), 0, h - 1);
    const j = (b * w + a) * 4, al = img.data[j + 3] / 255; if (al < .06) continue;
    const r = img.data[j], g = img.data[j + 1], q = img.data[j + 2];
    const v = ((Math.max(r, g, q) - Math.min(r, g, q)) / 255 + (1 - (r + g + q) / 765) * .6 + .1) * Math.min(1, al * 1.6);
    if (v > score) { score = v; best = [r, g, q]; }
  }
  best = best || [40, 40, 44];
  const Yv = (.299 * best[0] + .587 * best[1] + .114 * best[2]) / 255, k = Yv > .64 ? .64 / Yv : 1, o = best.map(v => Math.round(v * k));
  o.lum = Yv; return o;   // 白い紙の上で読める濃さに揃える
}

/* 本体：絵の画素と寸法から、音符・雰囲気・輪郭を返す */
MO.extract = function (img, L, opt = {}) {
  const k = img.width / L.W, E = findEdges(img, opt.frame), { w, thin, len } = E;
  const rnd = MO.rng(opt.seed || 7), max = opt.maxNotes || 1500;
  let total = 0; for (let i = 0; i < thin.length; i++) if (thin[i]) total++;
  const busy = total / k;                                    // 輪郭の総延長 (楽譜の単位)
  const Z = clamp(1.12 - busy / 24000, .56, 1);              // 複雑な絵ほど小さな音符をたくさん使う
  const faint = .06 + .12 * clamp((busy - 9000) / 6000, 0, 1), cand = [];
  for (let i = 0; i < thin.length; i++) {
    if (!thin[i]) continue;
    const x = (i % w + .5) / k, y = ((i / w | 0) + .5) / k;
    if (x < L.x0 || x >= L.x1 || y < L.y0 || y >= L.y1) continue;
    const step = clamp(Math.floor((x - L.x0) / L.dx), 0, L.steps - 1), off = Math.abs(x - L.x(step)) / L.dx * 2;
    const s = Math.pow(Math.min(1, thin[i] / (E.hi * 3)), .7) * Math.min(1, .35 + len[i] / 130) * (.3 + .7 * coarse(E, i % w, i / w | 0));
    if (s < faint) continue;
    // 輪郭が拍の位置とちょうど交わる点を優先する。形がずれず、拍も感じられる
    cand.push({ i, x, y, step, s, p: s - off * .3 + (step % 4 ? step % 2 ? 0 : .07 : .1) + rnd() * .03 });
  }
  cand.sort((a, b) => b.p - a.p);

  const cell = 32, cols = Math.ceil(L.W / cell) + 1, rows = Math.ceil(L.H / cell) + 1, grid = Array.from({ length: cols * rows }, () => []);
  const free = (x, y, rx, ry) => {
    const cx = x / cell | 0, cy = y / cell | 0;
    for (let b = Math.max(0, cy - 1); b <= Math.min(rows - 1, cy + 1); b++) for (let a = Math.max(0, cx - 1); a <= Math.min(cols - 1, cx + 1); a++)
      for (const p of grid[b * cols + a]) { const u = (p[0] - x) / rx, v = (p[1] - y) / ry; if (u * u + v * v < 1) return false; }
    return true;
  };
  const take = (x, y) => grid[(y / cell | 0) * cols + (x / cell | 0)].push([x, y]);
  const snapY = y => {
    const st = clamp(Math.floor((y - L.y0) / 80), 0, L.staves - 1), pos = clamp(Math.round((L.cy(st) - y) / 5), -8, 7);
    return { st, pos, y: L.cy(st) - pos * 5 };
  };
  const notes = [], used = new Set();

  for (const c of cand) {
    if (notes.length >= max) break;
    const strong = clamp(c.s, 0, 1), sp = Z * (1 + (1 - strong) * .45);
    const rx = 11.6 * sp, ry = 9.7 * sp;
    let step = c.step, q = snapY(c.y), x = L.x(step);
    if (!free(x, q.y, rx, ry)) continue;

    let dur = 0, run = null;
    if (Math.abs(E.gx[c.i]) < .3 * Math.abs(E.gy[c.i])) {     // 横向きの輪郭をたどり、のびる音にする
      const walk = dir => {
        let i = c.i, n = 0; const y0 = i / w | 0;
        while (n < 200) {
          let nx = -1;
          for (const o of [0, -w, w]) if (thin[i + dir + o] && Math.abs(((i + dir + o) / w | 0) - y0) <= 5 * k) { nx = i + dir + o; break; }
          if (nx < 0) break; i = nx; n++;
        }
        return i;
      };
      const a = walk(-1), b = walk(1), xa = (a % w) / k, xb = (b % w) / k;
      if (xb - xa > L.dx * 5) {
        const s0 = clamp(Math.ceil((xa - L.x0) / L.dx / 2) * 2, 0, L.steps - 2);
        const from = xb - xa > L.dx * 18 ? clamp(Math.floor((c.x - L.x0) / L.dx / 8) * 8, s0, L.steps - 2) : s0;
        const d = Math.min(16, Math.floor((xb - L.x0) / L.dx) - from);
        if (d >= 4 && free(L.x(from), q.y, 11 * Z, 9 * Z)) {
          step = from; x = L.x(step); dur = d >= 16 ? 16 : d >= 12 ? 12 : d >= 8 ? 8 : d >= 6 ? 6 : 4;
          run = [x, L.x(step + dur) - L.dx];
        }
      }
    }
    const id = step + '|' + q.st + '|' + q.pos;
    if (used.has(id)) continue; used.add(id);
    if (run) for (let u = run[0]; u <= run[1]; u += 9 * Z) take(clamp(u, 0, L.W - 1), q.y); else take(x, q.y);
    const color = inkColor(img, E, c.i);
    notes.push({
      step, stave: q.st, pos: q.pos, x, y: q.y, sx: run ? x : c.x, sy: c.y, dur, long: dur > 0,
      vel: clamp(.25 + strong * .75, .25, 1), z: Math.min(1, Z * (.62 + .32 * strong + (opt.frame ? .42 : .16) * (1 - color.lum))), color   // 暗い所ほど大きい玉にして、印刷の網点のように濃淡を出す
    });
  }

  /* 長さが未定の音符は、同じ段の次の音までの間隔で決める */
  const per = Array.from({ length: L.staves }, () => new Set());
  for (const a of notes) if (!a.long) per[a.stave].add(a.step);
  const next = per.map(s => { const a = [...s].sort((p, q) => p - q), m = new Map(); a.forEach((v, i) => m.set(v, (a[i + 1] ?? v + 4) - v)); return m; });
  for (const a of notes) if (!a.long) { const g = next[a.stave].get(a.step); a.dur = g >= 4 ? 4 : g >= 2 ? 2 : 1; }

  // opt.like=先にあるページの曲調。調と速さをそろえる。opt.mood=重ねる相手の曲調。和音の進み方まで同じにする
  let mood = readMood(img, E, notes.length); if (opt.like) { mood.root = (MO.center(opt.like) - SHIFT[mood.kind] + 12) % 12; mood.bpm = opt.like.bpm; } if (opt.mood) mood = { ...opt.mood }; mood.busy = busy; mood.size = Z;
  compose(notes, mood, L);
  notes.sort((a, b) => a.step - b.step || b.y - a.y); notes.forEach((a, i) => a.id = i);
  return { notes, mood, edges: { w, h: E.h, thin, len, hi: E.hi, squint: E.squint } };
};

/* 画面を止めないよう、別の作業役 (Worker) に計算してもらう。使えない場所では、その場で計算する */
let hand, turn = 0; const jobs = new Map();
MO.extractLater = (img, L, opt = {}) => new Promise((ok, no) => {
  const here = () => { try { ok(MO.extract(img, L, opt)); } catch (e) { no(e); } }, all = () => { hand = null; const a = [...jobs.values()]; jobs.clear(); a.forEach(j => j.here()); };
  if (hand === undefined) try { hand = new Worker('extract.js?v=73131872'); hand.onmessage = e => { const j = jobs.get(e.data.id); jobs.delete(e.data.id); if (j) e.data.X ? j.ok(e.data.X) : j.here(); }; hand.onerror = all; } catch (e) { hand = null; }
  if (!hand) return setTimeout(here); const id = ++turn; jobs.set(id, { ok, here }); hand.postMessage({ id, img, aspect: L.W / L.H, opt });
});
if (typeof importScripts === 'function') onmessage = ({ data: { id, img, aspect, opt } }) => { let X = null; try { X = MO.extract(img, MO.layout(aspect), opt); } catch (e) { } postMessage({ id, X }, X ? [X.edges.thin.buffer, X.edges.len.buffer, X.edges.squint.v.buffer] : []); };

/* 鳴らしてよい高さの一覧。set=使う音 (key からの半音の数)。低い所は根音と5度だけにして濁りを防ぐ */
const LO = 33, HI = 98;
MO.tones = (key, set, bass) => { const o = []; for (let m = LO - 5; m <= HI + 5; m++) { const pc = ((m - key) % 12 + 12) % 12; if (m < 47 ? pc === bass || pc === (bass + 7) % 12 : set.includes(pc)) o.push(m); } return o; };
MO.near = (t, v) => { let b = t[0]; for (const m of t) if (Math.abs(m - v) < Math.abs(b - v)) b = m; return b; };

/* 高さ・楽器・主旋律を決める。同時に鳴る音どうしでは、上の音符が下の音符より低くなることはない */
function compose(notes, mood, L) {
  if (!notes.length) return;
  const mk = mix => Array.from({ length: L.measures }, (_, i) => {
    const c = mood.chords[i % mood.chords.length];
    return MO.tones(mood.root, mix ? [...new Set([...c, ...mood.scale])] : c, c[0]);
  });
  const per = mk(false), airy = mk(notes.length < 260);   // 音が少ない絵では、拍の裏に音階の音も使って旋律らしくする

  // 絵が紙の一部だけのときは、音域を最大1.5倍に広げて楽器をまんべんなく使う
  let top = 1e9, bot = 0; for (const a of notes) { top = Math.min(top, a.y); bot = Math.max(bot, a.y); }
  const mid = (top + bot) / 2, f = clamp((L.y1 - L.y0) / ((bot - top) * 1.02 + 1), 1, 1.5), half = (bot - top) / 2 * f;
  const c2 = clamp(mid, Math.min(L.y0 + half, 446), Math.max(L.y1 - half, 446));
  for (const a of notes) {
    const y = clamp(c2 + (a.y - mid) * f, L.y0, L.y1 - 1);
    a.band = clamp(Math.floor((y - L.y0) / 80), 0, 9);
    a.raw = LO + (L.y1 - y) / (L.y1 - L.y0) * (HI - LO); a.midi = MO.near((a.step % 4 ? airy : per)[Math.min(L.measures - 1, a.step >> 4)], a.raw);
  }
  // 主旋律：いちばん目立つ輪郭を、前の音に近い高さを優先してつないでいく
  const by = Array.from({ length: L.steps }, () => []); for (const a of notes) { a.lead = false; if (a.midi >= 58 && a.midi <= 91) by[a.step].push(a); }
  let last = 76;
  by.forEach((a, i) => { if (i % 2 || !a.length) return; const b = a.reduce((p, q) => q.vel - Math.abs(q.midi - last) * .035 > p.vel - Math.abs(p.midi - last) * .035 ? q : p); b.lead = true; last = last * .4 + b.midi * .6; });
  // 目立つ順の番号 (0〜1)。厚みのつまみで、どの音符まで鳴らすかに使う
  notes.filter(a => !a.lead).sort((p, q) => q.vel + q.long * .15 - p.vel - p.long * .15).forEach((a, i, all) => a.rank = (i + .5) / all.length); for (const a of notes) if (a.lead) a.rank = 0;
}

})(typeof window === 'undefined' ? globalThis : window);
