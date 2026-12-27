/* 五線譜と音符を描く部品。座標は「楽譜の単位」のまま描き、拡大縮小は呼び出し側で行う。 */
(function (root) {
const MO = root.MO = root.MO || {};
const G = {}; for (const k in MO.glyphs) G[k] = new Path2D(MO.glyphs[k]);
const INK = '#17161a';
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
MO.rgb = rgb;

/* ===== 五線。各線は弦のように震えることができる ===== */
MO.Staff = class {
  constructor(L) { this.L = L; this.hits = new Map(); }
  /* y に近い線を x の位置ではじく。色を渡すと、夜はその色に光る */
  pluck(x, y, amp, now, color) {
    const { L } = this, st = Math.max(0, Math.min(L.staves - 1, Math.floor((y - L.y0) / 80)));
    const ln = Math.max(-2, Math.min(2, Math.round((y - L.cy(st)) / 10))), key = st * 5 + ln + 2;
    const a = this.hits.get(key) || []; a.push({ x, amp, t: now, c: color }); if (a.length > 4) a.shift(); this.hits.set(key, a);
  }
  draw(c, now, { words, bpm, show = 1, night = false, glow = true } = {}) {
    const { L } = this, ink = night ? '#dfe8ff' : INK, line = night ? 'rgba(200,216,255,.4)' : 'rgba(23,22,26,.5)', lit = [];
    c.lineWidth = .8; c.strokeStyle = line;
    for (let i = 0; i < L.staves; i++) for (let n = -2; n <= 2; n++) {
      const y = L.cy(i) + n * 10, key = i * 5 + n + 2; let a = this.hits.get(key);
      if (a) { a = a.filter(h => now - h.t < .9); a.length ? this.hits.set(key, a) : this.hits.delete(key); }
      c.beginPath(); c.moveTo(14, y);
      if (a && a.length) for (let x = 14; x <= L.x1; x += 7) {
        let o = 0; for (const h of a) { const u = now - h.t, d = (x - h.x) / (26 + u * 90); if (d > -2.6 && d < 2.6) o += h.amp * Math.exp(-u * 5 - d * d) * Math.sin(u * 62); }
        c.lineTo(x, y + o);
      }
      c.lineTo(L.x1, y); c.stroke(); if (night && a && a.length) lit.push([y, a[a.length - 1]]);
    }
    if (lit.length && glow) {                             // 夜、はじかれた線は光って震える
      c.save(); c.globalCompositeOperation = 'lighter';
      for (const [y, h] of lit) {
        const u = now - h.t, w = 34 + u * 210, k = Math.exp(-u * 4.2), q = h.c || [255, 240, 210], g = c.createLinearGradient(h.x - w, 0, h.x + w, 0); g.addColorStop(0, rgb(q, 0)); g.addColorStop(.5, rgb(q, .95 * k)); g.addColorStop(1, rgb(q, 0)); c.strokeStyle = g;
        for (const [wd, al] of [[5, .3], [1.6, 1]]) { c.lineWidth = wd; c.globalAlpha = al; c.beginPath(); for (let x = Math.max(14, h.x - w); x <= Math.min(L.x1, h.x + w); x += 7) { const d = (x - h.x) / (26 + u * 90); c.lineTo(x, y + h.amp * Math.exp(-u * 5 - d * d) * Math.sin(u * 62)); } c.stroke(); }
      }
      c.restore();
    }
    c.lineWidth = 1; c.strokeStyle = night ? 'rgba(200,216,255,.45)' : 'rgba(23,22,26,.55)';
    const top = L.cy(0) - 20, bot = L.cy(L.staves - 1) + 20;
    for (let m = 1; m < L.measures; m++) { const x = L.x0 + (L.x1 - L.x0) * m / L.measures; c.beginPath(); for (let i = 0; i < L.staves; i++) { c.moveTo(x, L.cy(i) - 20); c.lineTo(x, L.cy(i) + 20); } c.stroke(); }
    c.fillStyle = ink; c.globalAlpha = night ? .7 : 1; c.fillRect(13.4, top, 1.2, bot - top); c.fillRect(8, top - 4, 3.4, bot - top + 8);
    c.fillRect(8, top - 5.5, 8, 1.8); c.fillRect(8, bot + 3.7, 8, 1.8);
    c.fillRect(L.x1 - 6, top, 1, bot - top); c.fillRect(L.x1 - 3, top, 3.4, bot - top);
    for (let i = 0; i < L.staves; i++) {
      c.save(); c.scale(1, 1);
      const [g, o] = i < 5 ? ['gClef', 10] : i < 7 ? ['cClef', 0] : ['fClef', -10];
      c.translate(20, L.cy(i) + o); c.scale(9.2, 9.2); c.fill(G[g]); c.restore();
    }
    c.globalAlpha = 1;
    if (words) {
      c.globalAlpha = Math.max(0, show); c.fillStyle = ink; c.textBaseline = 'alphabetic'; c.font = '600 17px "Shippori Mincho","Hiragino Mincho ProN","Yu Mincho",serif';
      c.fillText(words, 58, 41); const w = c.measureText(words).width + 74;
      c.save(); c.translate(w, 40); c.scale(8, 8); c.fill(G.black); c.restore(); c.fillRect(w + 8.2, 18, 1, 21);
      c.font = '500 15px "Shippori Mincho","Hiragino Mincho ProN",serif'; c.fillText('= ' + bpm, w + 15, 41); c.globalAlpha = 1;
    }
  }
};

/* ===== 音符を和音・連桁 (横棒) のまとまりに組む ===== */
MO.engrave = function (notes, L) {
  const map = new Map(), chords = [];
  for (const n of notes) {
    const key = (n.long ? 'L' + n.pos : 'S') + n.stave + '|' + n.step;
    if (!map.has(key)) { const ch = { stave: n.stave, step: n.step, x: n.x, long: n.long, dur: n.dur, notes: [] }; map.set(key, ch); chords.push(ch); }
    map.get(key).notes.push(n);
  }
  for (const c of chords) { c.notes.sort((a, b) => a.y - b.y); c.top = c.notes[0].y; c.bot = c.notes[c.notes.length - 1].y; }
  const groups = [], beats = new Map();
  for (const c of chords) {
    if (c.long || c.dur >= 4) { groups.push([c]); continue; }
    const k = c.stave + '|' + (c.step >> 2); beats.has(k) ? beats.get(k).push(c) : beats.set(k, [c]);
  }
  for (const b of beats.values()) groups.push(b.sort((p, q) => p.step - q.step));
  return groups.map(cs => {
    const cy = L.cy(cs[0].stave), mid = cs.reduce((s, c) => s + (c.top + c.bot) / 2, 0) / cs.length, up = mid >= cy;
    const z = cs[0].notes[0].z, end = c => up ? c.top - 26 * z : c.bot + 26 * z, sx = c => c.x + (up ? 5.4 : -5.4) * z;
    let a = end(cs[0]), b = end(cs[cs.length - 1]);
    if (cs.length > 1) {
      const wd = sx(cs[cs.length - 1]) - sx(cs[0]), lim = Math.min(9 * z, wd * .35);
      if (Math.abs(b - a) > lim) { up ? (a > b ? a = b + lim : b = a + lim) : (a < b ? a = b - lim : b = a - lim); }
      const at = c => a + (b - a) * (sx(c) - sx(cs[0])) / wd; let sh = 0;
      for (const c of cs) sh = up ? Math.min(sh, c.top - 18 * z - at(c)) : Math.max(sh, c.bot + 18 * z - at(c));
      a += sh; b += sh;
    }
    const g = { chords: cs, up, a, b, z, notes: cs.flatMap(c => c.notes), sx };
    for (const n of g.notes) n.group = g; return g;
  });
};

/* 音符の玉。k は大きさの倍率 */
MO.head = function (c, n, k = 1, color, sx = 1, sy = 1) {
  const g = n.long && n.dur >= 16 ? 'whole' : n.long && n.dur >= 8 ? 'half' : 'black', w = g === 'whole' ? 1.688 : 1.18;
  k *= n.z; c.save(); c.translate(n.x, n.y); c.scale(9.8 * k * sx, 9.8 * k * sy); c.translate(-w / 2, 0); c.fillStyle = color || rgb(n.color); c.fill(G[g]); c.restore();
};
/* のびる音の尾。元の輪郭の線をそのまま残す役目もある */
MO.tail = function (c, n, L, k = 1, color) {
  if (!n.long) return;
  const h = 1.8 * n.z, a = n.x + 8.5 * n.z, b = a + (n.dur * L.dx - 15) * k; if (b <= a) return;
  c.fillStyle = color || rgb(n.color, .8); c.beginPath(); c.moveTo(a, n.y - h); c.quadraticCurveTo((a + b) / 2, n.y - h, b, n.y); c.quadraticCurveTo((a + b) / 2, n.y + h, a, n.y + h); c.fill();
};
/* 棒・横棒・旗・加線。k は 0→1 でのびていく度合い。night は夜の光の色、fade は薄さ */
MO.stems = function (c, g, L, k = 1, night = false, fade = 1) {
  const cs = g.chords, col = night ? g.notes[0].glow : g.notes[0].color.map(v => v * .72 | 0); c.strokeStyle = c.fillStyle = rgb(col, (.25 + .6 * g.z) * fade);
  const x0 = g.sx(cs[0]), wd = g.sx(cs[cs.length - 1]) - x0 || 1, dir = g.up ? 1 : -1, z = g.z;
  c.lineWidth = .45 + .7 * z; c.beginPath();
  for (const ch of cs) {
    if (ch.long && ch.dur >= 16) continue;
    const x = g.sx(ch), from = g.up ? ch.bot - 1.6 : ch.top + 1.6, to = g.a + (g.b - g.a) * (x - x0) / wd;
    c.moveTo(x, from); c.lineTo(x, from + (to - from) * k);
  }
  c.stroke();
  if (k > .8) {
    if (cs.length > 1) {
      const bar = (xa, xb, o) => { const y = x => g.a + (g.b - g.a) * (x - x0) / wd + o * dir; c.beginPath(); c.moveTo(xa - .5, y(xa)); c.lineTo(xb + .5, y(xb)); c.lineTo(xb + .5, y(xb) + 3.8 * z * dir); c.lineTo(xa - .5, y(xa) + 3.8 * z * dir); c.fill(); };
      bar(x0, x0 + wd, 0);
      for (let i = 0; i < cs.length; i++) if (cs[i].dur === 1) { const x = g.sx(cs[i]); i + 1 < cs.length ? bar(x, g.sx(cs[i + 1]), 5.8 * z) : bar(x - 5 * z, x, 5.8 * z); }
    } else if (!cs[0].long && cs[0].dur < 4) {
      const f = 'flag' + (cs[0].dur === 1 ? 16 : 8) + (g.up ? 'Up' : 'Down'); c.save(); c.translate(x0 - .5, g.a); c.scale(8.4 * z, 8.4 * z); c.fill(G[f]); c.restore();
    }
  }
  c.strokeStyle = night ? `rgba(200,216,255,${.4 * z})` : `rgba(23,22,26,${.5 * z * fade})`; c.lineWidth = .8 * z; c.beginPath();
  for (const ch of cs) { const cy = L.cy(ch.stave); for (let p = 6; p <= 7; p += 2) if (ch.top <= cy - p * 5) { c.moveTo(ch.x - 8.5 * z, cy - p * 5); c.lineTo(ch.x + 8.5 * z, cy - p * 5); } for (let p = 6; p <= 8; p += 2) if (ch.bot >= cy + p * 5) { c.moveTo(ch.x - 8.5 * z, cy + p * 5); c.lineTo(ch.x + 8.5 * z, cy + p * 5); } }
  c.stroke();
};
MO.INK = INK;
})(window);
