/* 動画から、見た目の違いが大きい場面を最大6つ選んで取り出す。動画は機器の中だけで読み、外には送らない */
(function (root) {
const MO = root.MO = root.MO || {};
const S = 32, wait = ms => new Promise(r => setTimeout(r, ms));
const gap = (a, b) => { let s = 0; for (let i = 0; i < a.f.length; i++) s += (a.f[i] - b.f[i]) ** 2; return Math.sqrt(s / a.f.length * 3); };   // 2コマの違いの大きさ

/* 1コマの特徴。小さく縮めた色の並び (f)、くっきり度 (sharp)、明暗の幅 (range) */
MO.look = function (d, n = S) {
  const f = new Float32Array(n * n * 3), Y = new Float32Array(n * n); let m = 0, v = 0, e = 0;
  for (let i = 0; i < n * n; i++) { const r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255, y = Y[i] = .3 * r + .59 * g + .11 * b; f[i * 3] = y; f[i * 3 + 1] = (r - y) * .7; f[i * 3 + 2] = (b - y) * .7; m += y; }
  m /= n * n; for (const y of Y) v += (y - m) * (y - m);
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x; e += Math.abs(4 * Y[i] - Y[i - 1] - Y[i + 1] - Y[i - n] - Y[i + n]); }
  return { f, sharp: e / (n * n), range: Math.sqrt(v / (n * n)) };
};
/* 違いの大きいものから順に選び、似たものしか残らなくなったら止める。返すのは時間順の番号 */
MO.scenes = function (list, max = 6, least = .07) {
  if (!list.length) return []; const top = Math.max(...list.map(a => a.sharp)) || 1, w = list.map(a => (.35 + .65 * a.sharp / top) * (a.range < .03 ? .02 : 1)), far = list.map(() => 1e9), out = [];
  let next = w.indexOf(Math.max(...w)); while (out.length < max) { out.push(next); let best = -1, top = 0; list.forEach((a, i) => { far[i] = Math.min(far[i], gap(a, list[next])); const s = far[i] * w[i]; if (far[i] >= least && w[i] > .1 && s > top) { top = s; best = i; } }); if (best < 0) break; next = best; }
  return out.sort((a, b) => a - b);
};

MO.Clip = class {
  constructor(file) { this.url = URL.createObjectURL(file); this.view = this.tag(true); this.work = this.tag(false); this.dead = false; this.late = 500; }
  /* view=五線の上で動かして見せる方、work=場面を探す方 */
  tag(loop) { const v = (MO.inline || (v => v))(document.createElement('video')); v.className = 'film'; v.muted = true; v.loop = loop; v.preload = 'auto'; v.src = this.url; document.body.append(v); return v; }
  /* 開けるまで待つ。開けない動画なら失敗を返す */
  async open(limit = 12000) {
    const v = this.view, ready = v => new Promise((ok, no) => { const end = f => () => { clearTimeout(t); f(); }, t = setTimeout(end(() => no(Error('slow'))), limit); if (v.readyState >= 2) return end(ok)(); v.addEventListener('loadeddata', end(ok), { once: true }); v.addEventListener('error', end(() => no(Error('open'))), { once: true }); });
    v.addEventListener('loadedmetadata', () => { if (v.paused) v.currentTime = .001; }, { once: true });   // 省電力モードなどで勝手に再生できない機器でも、位置を少し動かすと最初の絵が届く
    v.load(); this.play(); await ready(v); if (!v.videoWidth) throw Error('open'); this.width = v.videoWidth; this.height = v.videoHeight;
  }
  play() { if (!MO.whole && !this.dead) this.view.play().catch(() => { }); }
  /* work を t 秒へ動かし、その絵が届くのを待つ。「動いた」という知らせ (seeked) のあとから絵が届く機器があるので、絵の知らせは動かす前に頼んでおく。知らせの来ない機器では、だんだん待たなくする */
  async seek(t) {
    const v = this.work; if (Math.abs(v.currentTime - t) < .0005 && v.readyState >= 2) return;
    let on = true; const came = v.requestVideoFrameCallback ? new Promise(r => { const ask = () => on && v.requestVideoFrameCallback((_, m) => Math.abs(m.mediaTime - v.currentTime) < .4 ? r(true) : ask()); ask(); }) : wait(80);
    await new Promise(r => { const T = setTimeout(r, 2500), end = () => { clearTimeout(T); r(); }; for (const e of ['seeked', 'error']) v.addEventListener(e, end, { once: true }); v.currentTime = t; });
    if (!await Promise.race([came, wait(this.late)])) this.late = Math.max(60, this.late / 3); on = false;
  }
  /* 場面を探す。step(0〜1) は進み具合。結果は this.scenes = [{ t, img }] */
  scan(step) { return this.job ||= this.find(step); }
  async find(step = () => { }) {
    const v = this.work, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), look = v => { x.drawImage(v, 0, 0, S, S); return { t: v.currentTime, ...MO.look(x.getImageData(0, 0, S, S).data) }; }; c.width = c.height = S; x.imageSmoothingQuality = 'high'; let out = [];
    v.load(); await this.seek(.001); if (v.readyState < 2 && !MO.whole && !this.dead) await Promise.race([v.play().then(() => v.pause()).catch(() => { }), wait(1500)]);   // 一度動かさないと絵が出てこない機器がある
    if (v.readyState >= 2) {
      let len = v.duration; if (!isFinite(len)) { await this.seek(1e7); len = v.duration; if (!isFinite(len)) len = v.currentTime || 1; }
      const N = Math.max(3, Math.min(18, Math.ceil(len * 3))), list = []; for (let i = 0; i < N && !this.dead; i++) { await this.seek(Math.max(0, Math.min(len - .05, (i + .5) / N * len))); list.push(look(v)); step((i + 1) / (N + 6)); }
      const pick = list.some(a => gap(a, list[0]) > 1e-4) ? MO.scenes(list) : []; for (const i of pick) { if (this.dead) break; await this.seek(list[i].t); out.push({ t: list[i].t, img: this.grab(v) }); step((N + out.length) / (N + pick.length)); }
    }
    v.remove(); v.removeAttribute('src'); v.load(); if (!out.length) out = await this.watch(look, step); return this.scenes = out;
  }
  /* 位置を動かしても絵が変わらない機器 (縦に撮った動画でそうなるiPhoneの報告がある) や、2本目の動画を開けない機器では、五線の上で動いている方を早送りで眺めて、変わり目を拾う */
  async watch(look, step) {
    const v = this.view, len = isFinite(v.duration) ? v.duration : 6, rate = Math.max(1, Math.min(4, len / 3)), end = Math.min(6, len / rate) * 1000 + 200, t0 = performance.now(), list = []; this.play(); v.playbackRate = rate;
    for (let t = 0; t < end && !this.dead && (t < 2500 || list.length > 1); t = performance.now() - t0) { const a = look(v), z = list[list.length - 1]; if (!z || gap(a, z) > .04 + .008 * list.length) list.push({ ...a, img: this.grab(v, 1000) }); step(Math.min(.99, t / end)); await wait(100); }
    v.playbackRate = 1; list.sort((a, b) => a.t - b.t); return MO.scenes(list).map(i => ({ t: list[i].t, img: list[i].img }));
  }
  grab(v = this.view, side = 1400) { const k = Math.min(1, side / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k)); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); return c; }
  close() { this.dead = true; for (const v of [this.view, this.work]) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); } URL.revokeObjectURL(this.url); }
};
})(typeof window === 'undefined' ? globalThis : window);
