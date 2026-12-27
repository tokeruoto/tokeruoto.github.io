/* 演奏の部品。楽器の音は、録音 (band.js) か、最初に1回だけ計算で作ったものを使い回すので、何十音重ねても軽い。
   その場の再生 (AudioContext) と書き出し (OfflineAudioContext) の両方で同じ処理を使う。 */
(function (root) {
const MO = root.MO = root.MO || {};
const TAU = Math.PI * 2;

/* だんだん消えていく音の重ね合わせ。parts = [倍率, 強さ, 消える速さ(秒)] */
function ring(o, sr, f, parts, click = 0) {
  for (const [r, a, d] of parts) {
    const w = TAU * f * r / sr; if (w > 2.6) continue;
    const q = Math.exp(-1 / (d * sr)), c = 2 * q * Math.cos(w), e = q * q; let y1 = 0, y2 = -a * Math.sin(w) / q;
    for (let i = 0; i < o.length; i++) { const y = c * y1 - e * y2; o[i] += y; y2 = y1; y1 = y; }
  }
  const n = sr * .004 | 0; for (let i = 0; i < n; i++) o[i] *= i / n;
  if (click) for (let i = 0; i < sr * .02; i++) o[i] += (Math.random() - .5) * click * Math.exp(-i / (sr * .004));
}
/* 弓や息のように鳴り続ける音 */
function hold(o, sr, f, harm, { det = [0], vib = 0, atk = .05, tau = 9, air = 0 }) {
  const N = 2048, tb = new Float32Array(N + 1);
  harm.forEach((a, k) => { if (a && f * (k + 1) < sr * .42) for (let i = 0; i <= N; i++) tb[i] += a * Math.sin(TAU * (k + 1) * i / N); });
  let lp = 0;
  det.forEach((d, v) => {
    let ph = v * .37;
    for (let i = 0; i < o.length; i++) {
      const t = i / sr; ph += f * (1 + d + vib * Math.min(1, t * 2.5) * Math.sin(TAU * (5.1 + v * .4) * t)) / sr; ph -= ph | 0;
      const x = ph * N, j = x | 0; o[i] += tb[j] + (tb[j + 1] - tb[j]) * (x - j);
    }
  });
  for (let i = 0; i < o.length; i++) { const t = i / sr; if (air) { lp += (Math.random() - .5 - lp) * .25; o[i] += lp * air; } o[i] *= (1 - Math.exp(-t / atk * 3)) * Math.exp(-t / tau); }
}
const H = (n, p, g = () => 1) => Array.from({ length: n }, (_, i) => g(i + 1) / Math.pow(i + 1, p));
const R = (n, p, tau, dp, inh = 0) => Array.from({ length: n }, (_, i) => [(i + 1) * Math.sqrt(1 + inh * (i + 1) ** 2), 1 / Math.pow(i + 1, p), tau / Math.pow(i + 1, dp)]);

const patches = {
  bell: (o, s, f) => ring(o, s, f, [[1, 1, 1.1], [2, .3, .8], [2.76, .4, .5], [5.4, .16, .2], [8.93, .06, .08]]),
  celesta: (o, s, f) => ring(o, s, f, [[1, 1, .9], [2, .1, .5], [4, .25, .22], [10, .05, .05]]),
  box: (o, s, f) => ring(o, s, f, [[1, 1, .85], [3, .1, .35], [6.27, .2, .16], [12, .04, .04]], .05),
  flute: (o, s, f) => hold(o, s, f, [1, .3, .14, .05, .03], { vib: .004, atk: .09, air: .5 }),
  harp: (o, s, f) => ring(o, s, f, R(10, 1.35, 1, .75), .05),
  piano: (o, s, f) => ring(o, s, f, R(16, 1.1, 1.5, .62, .0004).map((p, i) => [p[0], p[1] * (.35 + Math.abs(Math.sin(Math.PI * (i + 1) / 7.5))), p[2]]), .12),
  strings: (o, s, f) => hold(o, s, f, H(22, 1.05), { det: [-.0032, 0, .0036], vib: .0035, atk: .14 }),
  cello: (o, s, f) => hold(o, s, f, H(24, 1.12, n => 1 + .8 * Math.exp(-(((n * f - 520) / 260) ** 2))), { det: [-.002, .0024], vib: .004, atk: .12 }),
  bass: (o, s, f) => ring(o, s, f, R(12, 1.35, 1.2, .55), .08),
  glass: (o, s, f) => { hold(o, s, f, [1, .12, .2, 0, .06], { det: [-.004, .004], atk: .03, tau: 1.1 }); },
  pluck: (o, s, f) => ring(o, s, f, R(20, .95, .6, .85), 0),
  saw: (o, s, f) => hold(o, s, f, H(24, 1.12), { det: [-.006, 0, .007], atk: .03, tau: 1.4 }),
  sub: (o, s, f) => hold(o, s, f, [1, .55, .3, .14, .08], { det: [0, .003], atk: .015, tau: 1.3 }),
  sq25: (o, s, f) => hold(o, s, f, H(24, 1, n => Math.sin(Math.PI * n * .25) * 1.4), { atk: .004, tau: .5 }),
  sq50: (o, s, f) => hold(o, s, f, H(24, 1, n => n % 2), { atk: .004, tau: .6 }),
  chime: (o, s, f) => ring(o, s, f, [[1, 1, 1.9], [1.002, .35, 2.4], [2.004, .5, 1.3], [3.01, .26, .8], [4.17, .2, .5], [5.43, .1, .3], [6.79, .05, .2]], .02),
  gong: (o, s, f) => ring(o, s, f, [[1, 1, 2.6], [1.483, .55, 2.2], [1.932, .6, 1.9], [2.546, .5, 1.6], [2.63, .4, 1.7], [3.36, .34, 1.3], [3.897, .3, 1.1], [4.137, .28, 1], [5.2, .24, .8], [6.31, .2, .6], [7.77, .15, .45], [9.4, .1, .3]]),
  tick: (o, s, f) => ring(o, s, f, [[1, 1, .02], [2.71, .6, .012], [5.1, .3, .008]], .3),
  tri: (o, s, f) => hold(o, s, f, H(16, 2, n => n % 2 ? (n % 4 === 1 ? 1 : -1) : 0), { atk: .004, tau: 1.4 }),
  pulse: (o, s, f) => hold(o, s, f, H(24, 1, n => Math.sin(Math.PI * n * .25) * 1.4), { vib: .004, atk: .004, tau: 2.6 }),
  sq12: (o, s, f) => hold(o, s, f, H(30, 1, n => Math.sin(Math.PI * n * .125) * 1.7), { atk: .003, tau: .9 }),
  zip: (o, s, f) => { let ph = 0; for (let i = 0; i < o.length; i++) { const t = i / s; ph += f * Math.pow(2, Math.min(1, t / .13) * 1.6) / s; ph -= ph | 0; o[i] = (ph < .25 ? 1 : -.33) * Math.min(1, t / .003) * Math.exp(-Math.max(0, t - .07) / .05); } },
  boom: (o, s) => { let ph = 0; for (let i = 0; i < o.length; i++) { const t = i / s; ph += TAU * (46 + 190 * Math.exp(-t / .028)) / s; o[i] = Math.sin(ph) * Math.exp(-t / .11); } },
  snap: (o, s) => { hiss(o, s, .055, 7000); for (let i = 0; i < o.length; i++) o[i] += .5 * Math.sin(TAU * 190 * i / s) * Math.exp(-i / s / .035); },
  tss: (o, s) => hiss(o, s, .02, 16000), ssh: (o, s) => hiss(o, s, .11, 16000), burst: (o, s) => hiss(o, s, .5, 9000)
};
/* 昔のゲーム機の太鼓。1秒に rate 回だけ値が変わる粗い雑音を、tau 秒で消す */
function hiss(o, sr, tau, rate) { const r = MO.rng(7); let v = 0, at = 0; for (let i = 0; i < o.length; i++) { if (i >= at) { v = r() > .5 ? 1 : -1; at += sr / rate; } o[i] = v * Math.exp(-i / sr / tau); } }
/* p=「再生」で鳴らす楽器 (上の段 → 下の段)、chord と low=「再生」の伴奏の和音と低音、weave=曲の中で絵の音符を弾く楽器と強さ、long=のばす音符に重ねる楽器 (無ければ弦)、bell=時刻の旋律を鳴らす鐘、
   wet=響き、gain=仕上げの音量、play=「再生」の音符と伴奏の強さ、steady=速さをゆらさない、march=行進曲にする、band=使う録音 (書いた順に取り寄せる) */
const list = s => s.split(' ');
MO.sets = {
  orchestra: { name: 'オーケストラ', bell: 'bell', wet: 1.5, gain: .84, play: [4.2, 10.5], low: 'pizz', weave: [['glock', -3], ['glock', -1], ['harp', 0], ['harp', 0], ['piano', 0], ['piano', 0], ['harp', 0], ['pizz', 1], ['pizz', 1], ['pizz', 0]], p: ['glock', 'glock', 'harp', 'harp', 'piano', 'piano', 'viola', 'cello', 'cello', 'contra'], band: list('piano harp glock viola cello violin contra pizz bell windup gong vibes flute clarinet swell trem roll horn spic grand crash thud timp drum winddown') },
  box: { name: 'オルゴール', bell: 'chime', wet: 1.6, gain: 1.04, play: [3, 7.5], low: 'harp', weave: [['box', -4], ['box', -2], ['box', 0], ['box', 0], ['vibes', 0], ['harp', 0], ['vibes', 0], ['harp', 0], ['harp', 0], ['harp', 0]], p: ['box', 'box', 'box', 'box', 'vibes', 'box', 'harp', 'harp', 'harp', 'harp'], band: list('box vibes harp viola cello violin chime windup piano contra pizz flute clarinet swell gong winddown') },
  synth: { name: 'シンセ', bell: 'glassy', steady: 1, wet: 1.05, gain: .86, play: [4, 13], chord: 'pad', low: 'sbass', weave: [['glassy', -3], ['glassy', -1], ['plucky', 0], ['plucky', 0], ['epiano', 0], ['plucky', 0], ['epiano', 0], ['plucky', 0], ['epiano', -1], ['epiano', -2]], p: ['glassy', 'glassy', 'plucky', 'plucky', 'lead', 'plucky', 'epiano', 'epiano', 'sbass', 'sbass'], band: list('plucky epiano glassy lead sbass pad kit windup swell crash violin viola cello winddown') },
  game: { name: 'ゲーム機', bell: 'sq25', march: 1, wet: .7, gain: .93, play: [4.45, 7.46], chord: 'strings', low: 'bass', long: 'tri', weave: [['sq25', -3], ['sq25', -2], ['sq50', 0], ['sq25', 0], ['sq50', 0], ['sq50', 0], ['sq25', 0], ['tri', 1], ['tri', 1], ['tri', 1]], p: ['sq25', 'sq25', 'sq50', 'sq25', 'sq50', 'sq50', 'sq25', 'tri', 'tri', 'tri'], band: [] }
};
/* 楽器の座る場所 (0=左端, 3=まん中, 6=右端)。ホールの舞台の並びに合わせる */
const SEAT = { violin: 1.7, viola: 3.7, cello: 4.4, contra: 4.9, spic: 2.4, pizz: 3.6, trem: 1.9, flute: 2.7, clarinet: 3.4, horn: 2.2, piano: 3, grand: 3, harp: 1.5, glock: 4.1, vibes: 3.9, chime: 2.2, bell: 4.2, timp: 3.8, roll: 3.8, crash: 3.2, swell: 3.6, gong: 3.9, drum: 3.3, thud: 3, box: 3.3, epiano: 2.7, glassy: 3.6, plucky: 3.4 };
MO.seat = name => SEAT[name] ?? 3;
/* 弓や息で鳴らし続ける楽器か */
MO.long = name => LONGS.has(name); const LONGS = new Set(['violin', 'viola', 'cello', 'contra', 'trem', 'flute', 'clarinet', 'horn', 'strings', 'saw', 'glass', 'sub', 'pad', 'lead', 'sbass']);
/* 厚み (0〜1)。.5 が標準。左へ動かすほど目立つ輪郭だけになり、右へ動かすほど1オクターブ上や下の音が重なる */
MO.heard = (n, thick) => !!n.lead || n.rank < Math.pow(Math.min(1, thick * 2), 1.4);
const over = MO.over = thick => Math.max(0, thick * 2 - 1);
const twins = MO.twins = (n, e) => e > 0 && (n.lead || n.rank < e) ? n.lead ? [12, -12] : n.band > 4 ? [12] : [-12] : [];
const SUSTAIN = new Set(['flute', 'strings', 'cello', 'glass', 'saw', 'sub', 'sq25', 'sq50', 'sq12', 'tri', 'pulse']);
/* 指を離すまで鳴り続ける楽器か */
const held = name => MO.band && MO.band.has(name) ? MO.band.held(name) : SUSTAIN.has(name);
/* ホールの響き。壁からの早いはね返りと、低い音ほど長く残る余韻を、雑音から作る。まとめて作ると最初の一押しで画面が一瞬止まるので、少しずつ進める */
const halls = new Map();
function hall(ctx) {
  const sr = ctx.sampleRate; if (!halls.has(sr)) halls.set(sr, (async () => {
    const n = sr * 2.7 | 0, b = ctx.createBuffer(2, n, sr), r = MO.rng(11);
    for (let c = 0; c < 2; c++) {
      const o = b.getChannelData(c);
      for (const [f, q, len, a] of [[180, .6, 2.5, .8], [650, .6, 2.2, .75], [2300, .6, 1.7, .7], [6800, .6, .95, .5]]) {   // 高さごとに [中心, 幅, 消えるまでの秒数, 強さ]
        const w = TAU * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, k1 = -2 * Math.cos(w) / a0, k2 = (1 - al) / a0, g = al / a0 * a; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        for (let i = 0; i < n; i++) { const x = r() * 2 - 1, y = g * (x - x2) - k1 * y1 - k2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; const t = i / sr - .014; if (t > 0) o[i] += y * Math.exp(-6.9 * t / len) * Math.min(1, .25 + t / .06); }
        await new Promise(r => setTimeout(r));
      }
      for (let k = 0; k < 9; k++) { const i = (.009 + k * .0075 + r() * .006) * sr | 0, g = (k % 2 ? -1 : 1) * .5 * Math.exp(-k * .22); o[i] += g * .5; o[i + 1] += g * .35; o[i + 2] += g * .15; }
      for (let i = n - sr * .2 | 0; i < n; i++) o[i] *= (n - i) / (sr * .2);
    }
    return b;
  })()); return halls.get(sr);
}
/* 響きの量。オーケストラは深く、リズムのある曲は浅く。厚くするほど、夜になるほど深い */
const wetness = (set, thick, sky = 0) => MO.sets[set].wet * (1 + .5 * over(thick) - .2 * sky);
/* 曲の明るさ (高い音を何デシベル持ち上げるか)。昼は明るく、夜は落ち着く。行進曲はもともと高い音が多いので、昼の持ち上げを半分にする */
const shine = (set, sky) => MO.sets[set].march ? 1.25 + .75 * sky : 2 + 1.5 * sky;
const LEVEL = [.8, .85, .95, .95, 1, 1, .8, .8, .9, 1];
const basePitch = i => 33 + (846 - (86 + i * 80)) / 800 * 65;

/* 席の奥行き (響きに送る量) */
const DEPTH = { violin: .3, viola: .34, cello: .3, contra: .2, spic: .26, pizz: .3, trem: .4, flute: .36, clarinet: .36, horn: .46, piano: .2, grand: .22, harp: .32, glock: .42, vibes: .36, chime: .4, bell: .46, timp: .36, roll: .36, crash: .3, swell: .3, gong: .4, drum: .26, thud: .26, windup: .4, winddown: .4, box: .34, epiano: .24, glassy: .42, pad: .24, lead: .22, plucky: .24, sbass: .02, kit: .07 };
const LONG = { gong: 5.5, chime: 4, tick: .3, boom: .6, snap: .3, tss: .12, ssh: .5, burst: 2.2, zip: .4 };   // 音ごとの長さ (秒)。書いていないものは2.4〜3秒
/* 太鼓の番号 → 計算で作る太鼓。ゲーム機の太鼓 (chip) と、録音がまだ無いときの太鼓 (kit) に使う */
const KIT_SET = new Set(['boom', 'snap', 'tss', 'ssh', 'burst']), KIT = { 36: 'boom', 37: 'snap', 38: 'snap', 39: 'snap', 40: 'snap', 42: 'tss', 44: 'tss', 46: 'ssh', 49: 'burst', 54: 'tss', 69: 'tss', 70: 'tss' };
/* 録音がまだ無いときに、計算の音で代わりをする楽器 */
const STAND = { violin: 'strings', viola: 'strings', grand: 'piano', contra: 'cello', vibes: 'celesta', glock: 'bell', chime: 'celesta', bell: 'chime', spic: 'pluck', pizz: 'harp', trem: 'strings', clarinet: 'flute', horn: 'cello', timp: 'bass', drum: 'boom', thud: 'boom', crash: 'burst', epiano: 'celesta', glassy: 'glass', pad: 'strings', lead: 'saw', plucky: 'pluck', sbass: 'sub' };
const cache = new Map();                                  // 計算で作った音はここに残す
/* 楽器の音を取り出す。録音があれば録音、無ければ計算で作る。代わりの無い効果音は null。高さは3半音ごとに1つだけ作り、間は速さを変えて使い回す (0は高さの無い音) */
function sample(ctx, name, midi) {
  const z = MO.band && MO.band.zone(name, midi); if (z) return z;
  if (name === 'kit' || name === 'chip') { name = KIT[midi]; midi = 0; } else if (!patches[name]) name = STAND[name]; if (!name) return null; if (KIT_SET.has(name)) midi = 0;
  const base = midi && Math.round(midi / 3) * 3, key = name + '|' + base + '|' + ctx.sampleRate; if (cache.has(key)) return cache.get(key);
  const sr = ctx.sampleRate, b = ctx.createBuffer(1, sr * (LONG[name] || (SUSTAIN.has(name) ? 3 : 2.4)) | 0, sr), o = b.getChannelData(0);
  patches[name](o, sr, 440 * Math.pow(2, ((base || 30) - 69) / 12));
  /* 耳に聞こえる大きさを、録音とそろえる。下の old の通り道で高音が持ち上がる分と、耳が高音に敏感な分を足して測る */
  let e = 0, lp = 0; const m = sr * .4 | 0, c = 1 - Math.exp(-TAU * 1900 / sr); for (let i = 0; i < Math.min(m, o.length); i++) { lp += (o[i] - lp) * c; const v = lp + (o[i] - lp) * 4.4; e += v * v; }
  for (let i = o.length - sr * .05 | 0; i < o.length; i++) o[i] *= (o.length - i) / (sr * .05);
  const s = { b, base, at: 0, dur: b.duration, g: .05 / (Math.sqrt(e / m) || 1), lag: 0 }; cache.set(key, s); return { ...s, fresh: 1 };
}

/* 音符1つを、鳴らす音の一覧 [楽器, 元の高さ, 高さ, 遅れ, 長さ, 強さ, 左右, 響き] にする。crowd は同時に鳴る数で、多いほど1つずつを控えめにする */
MO.voices = function (n, stepSec, crowd, soft = 1, more = [], set = 'orchestra', deep = .5) {
  // 音が多い絵ほど、拍の頭と主旋律を立てて、ほかは背景に下げる
  const d = Math.min(1, crowd / 14), k = n.step % 16 === 0 ? 1.15 : n.step % 4 === 0 ? 1 : n.step % 2 ? .8 - .34 * d : .9 - .2 * d;
  const v = Math.pow(n.vel, 1.4) * k * LEVEL[n.band] * (n.lead ? 1 + .9 * d : 1) * MO.sets[set].play[0] / Math.pow(Math.max(1, crowd), .5) * soft;
  const pan = Math.min(6, Math.max(0, Math.round((n.u ?? .5) * 6))), long = n.lead || n.long ? 1 : 1 - .5 * d, one = (b, up, k, late, name = MO.sets[set].p[b]) => [name, basePitch(b), n.midi + up, late, n.dur * stepSec, v * k, pan, held(name) ? 1 : long];
  return [...more.map(up => one(Math.min(9, Math.max(0, n.band - Math.sign(up) * 2)), up, .3 + .35 * over(deep), .006)), one(n.band, 0, 1, 0)];   // 1オクターブ隣は、隣の楽器で重ねる
};

/* 音の消え方。鳴り続ける楽器は指を離すまで、叩く楽器は響きが消えるまで。ring=響きの長さ。鳴り続ける楽器では、1より小さいほど歯切れよく止まる */
function shape(name, s, midi, len, ring, cut = 0) {
  const pitch = s.base ? Math.pow(2, (midi - s.base) / 12) : 1, sus = held(name), hold = sus ? Math.max(ring < 1 ? .03 : .12, len) : s.base ? Math.max(.5, len * 1.1) * ring : 9, rel = sus ? .24 * Math.min(1, ring) : .4 * ring;
  return { pitch, hold, rel, end: Math.min(hold + rel * 2, s.dur / pitch - cut) };   // 消えきってから止める。途中で切ると「プチッ」と鳴る
}

/* 音を出してから耳に届くまでの秒数 */
MO.lag = ctx => Math.min(.25, ctx.outputLatency || ctx.baseLatency || 0);

MO.Player = class {
  constructor(ctx, cap = 96) {
    this.ctx = ctx; this.cap = cap; this.kind = 'orchestra'; this.backing = true; this.rate = 1; this.live = []; this.deep = .5; this.sounding = new Set();
    const node = (kind, o) => { const n = ctx['create' + kind](); for (const k in o) n[k] && n[k].value !== undefined ? n[k].value = o[k] : n[k] = o[k]; return n; }, link = (...l) => l.reduce((p, q) => (p.connect(q), q));
    const comp = node('DynamicsCompressor', { threshold: -14, ratio: 2, attack: .015, release: .3, knee: 12 }), soft = ctx.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) cv[i] = Math.tanh((i / 512 - 1) * 1.15) * .92; soft.curve = cv;
    this.in = ctx.createGain(); this.send = ctx.createGain(); this.out = node('Gain', { gain: .86 }); this.wet = node('Gain', { gain: 1 });
    this.air = node('BiquadFilter', { type: 'highshelf', frequency: 3200, gain: 2 });   // 時間帯で変わる、音全体の明るさ
    link(this.in, node('BiquadFilter', { type: 'highpass', frequency: 34, Q: .6 }), this.air, comp, this.out, soft, ctx.destination); this.last = soft;
    const room = ctx.createConvolver(); link(this.send, node('BiquadFilter', { type: 'highpass', frequency: 170, Q: .5 }), room, this.wet, this.air); this.built = hall(ctx).then(b => { room.buffer = b; });
    /* 計算で作った音は、そのままだとスマホの小さなスピーカーでこもるので、高音を持ち上げてから混ぜる */
    this.old = ctx.createGain(); const lift = link(this.old, node('BiquadFilter', { type: 'highpass', frequency: 55, Q: .6 }), node('BiquadFilter', { type: 'highshelf', frequency: 1900, gain: 9 })); lift.connect(this.in); link(lift, node('Gain', { gain: .3 }), this.send);
    this.seats = new Map(); this.pans = Array.from({ length: 7 }, (_, i) => this.chair(i, 0, this.old));
  }
  chair(pan, depth, to) { const { ctx } = this, p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (p.pan) p.pan.value = (pan - 3) * .24; p.connect(to || this.in); if (depth) { const g = ctx.createGain(); g.gain.value = depth; p.connect(g); g.connect(this.send); } return p; }
  /* 左右と奥行きのそろった席。奥の楽器ほど、ホールの響きを多くまとう */
  seat(pan, name) { const d = MO.band && MO.band.ready(name) ? DEPTH[name] ?? .3 : 0, k = Math.round(pan * 2) + d * 1000; if (!d) return this.pans[Math.round(pan)]; if (!this.seats.has(k)) this.seats.set(k, this.chair(Math.round(pan * 2) / 2, d)); return this.seats.get(k); }
  get thick() { return this.deep; } set thick(v) { this.deep = v; this.tone(); }
  get set() { return this.kind; } set set(v) { this.kind = v; this.tone(); }
  /* この音色の楽器をそろえる。録音を読み込み、most 秒たっても届かないときや、途中で止まったときは、足りない分だけ計算の音で代わりをする (届いたものから入れ替わる) */
  async prepare(set = this.kind, step = () => { }, most = 12) {
    const { band, p, chord, low } = MO.sets[set], rest = ms => new Promise(r => setTimeout(r, ms)), t = Date.now(); MO.band.load(this.ctx, band);
    while (MO.band.share(band) < 1 && Date.now() - t < most * 1000 && MO.band.still() < 8) { step(MO.band.share(band)); await rest(80); }
    for (const [name, midi] of [...p.map((name, i) => [name, basePitch(i)]), [chord || 'violin', 62], [low, 38]]) if (sample(this.ctx, name, midi)?.fresh) await rest();
  }
  voice(name, base, midi, at, len, vel, pan, ring = 1, must = 0, { to = 1, fi = 0, cut = 0 } = {}) {
    const { ctx } = this, now = ctx.currentTime; this.live = this.live.filter(v => v > now);
    if (this.live.length >= this.cap * (must ? 1.3 : 1)) return false;
    const s = sample(ctx, name, base); if (!s) return false; const src = ctx.createBufferSource(), g = ctx.createGain(), { pitch, hold, rel, end } = shape(name, s, midi, len, ring, cut), k = g.gain, v = vel * s.g; at = Math.max(now, at - s.lag * .8);
    src.buffer = s.b; src.playbackRate.value = pitch; if (fi) { k.setValueAtTime(0, at); k.linearRampToValueAtTime(v, at + fi); } else k.setValueAtTime(v, at); if (to !== 1) k.linearRampToValueAtTime(v * to, at + Math.max(hold, fi + .01)); k.setTargetAtTime(0, at + hold, rel / 3);
    src.connect(g); g.connect(this.seat(pan, name)); src.start(at, s.at + cut * pitch); src.stop(at + end + .02); this.live.push(at + Math.min(end, hold + rel * .7)); this.sounding.add(src); src.onended = () => this.sounding.delete(src);
    return true;
  }
  note(n, at, stepSec, crowd, soft = 1, more = []) { let ok = false; for (const [name, base, midi, late, len, v, pan, ring] of MO.voices(n, stepSec, crowd, soft, more, n.set || this.set, this.deep)) ok = this.voice(name, base, midi, at + late, len, v, pan, ring); return ok; }
  /* 伴奏の和音。弦のときは、高さで持ち場を分ける */
  chord(mood, pcs, at, len, v) { const name = MO.sets[this.kind].chord; pcs.slice(0, 4).forEach((pc, i) => { let p = mood.root + pc + 48; while (p < 55) p += 12; while (p > 70) p -= 12; v(i, (q, k, pan, late) => this.voice(name || (q < 55 ? 'cello' : q < 64 ? 'viola' : 'violin'), q, q, at + late + i * .012, len, k, pan), p); }); }
  back(mood, m, at, stepSec) {
    const c = mood.chords[m % mood.chords.length], len = Math.min(stepSec * 15.4, 3.4), e = over(this.deep), [, g] = MO.sets[this.kind].play, k0 = Math.min(1, this.deep * 2) * (1 + .3 * e); if (k0 < .04) return;
    this.chord(mood, c, at, len, (i, play, p) => { play(p, .085 * g * k0, 1 + i, 0); if (e > .2) play(p + (i % 2 ? 12 : -12), .05 * g * e, 5 - i, .03); });
    let b = mood.root + c[0] + 24; while (b < 33) b += 12; while (b > 45) b -= 12;
    for (const k of [0, 6, 8, 14]) this.voice(MO.sets[this.kind].low, b, b, at + k * stepSec, stepSec * 2, (k % 8 ? .1 : .17) * g * k0, 3);
  }
  /* 触れて溶け始めるときの「ぽちゃん」と、下に敷く和音 */
  drip(mood) {
    const { ctx } = this, t = ctx.currentTime + .01;
    for (const [d, a, b, v] of [[0, 480, 1250, .38], [.11, 700, 1750, .2], [.3, 560, 1420, .1]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(a, t + d); o.frequency.exponentialRampToValueAtTime(b, t + d + .07);
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(v, t + d + .006); g.gain.exponentialRampToValueAtTime(.0008, t + d + .22); o.connect(g); g.connect(this.pans[3]); o.start(t + d); o.stop(t + d + .25);
    }
    for (const k of [0, 2.5]) this.chord(mood, mood.chords[0], t + .25 + k, 2.4, (i, play, p) => play(p, .07 * MO.sets[this.kind].play[1], 1 + i, i * .04));
  }
  /* 演奏する順番を作る。seq の1つが16分音符1つぶんで、page=何ページ目、k=ページの中の位置、notes=そこで鳴る音符 */
  load(pages) {
    this.bpm = pages[0].mood.bpm; this.seq = [];
    pages.forEach(({ notes, mood, L }, page) => {
      const by = Array.from({ length: L.steps }, () => []); for (const n of notes) { n.u = n.step / L.steps; by[n.step].push(n); }
      // 絵のある小節だけをくり返す (最低2小節)。何も無い小節で間が空かないように
      let a = L.measures, b = 0; for (const n of notes) { a = Math.min(a, n.step >> 4); b = Math.max(b, n.step >> 4); } if (a >= b) b < L.measures - 1 ? b++ : a = Math.max(0, a - 1);
      for (let k = a * 16; k < (b + 1) * 16; k++) this.seq.push({ page, k, mood, notes: by[k].sort((p, q) => q.lead - p.lead || q.vel - p.vel) });   // 余裕がないときは目立つ音から鳴らす
    });
  }
  stepSec() { return 60 / (this.bpm * this.rate) / 4; }
  emit(i, at) {
    const { k, mood, notes } = this.seq[i], st = this.stepSec(), e = over(this.deep), a = notes.filter(n => MO.heard(n, this.deep)), all = a.reduce((s, n) => s + 1 + twins(n, e).length, 0);
    if (this.backing && k % 16 === 0) this.back(mood, k >> 4, at, st);
    /* 縦の輪郭は低い音からわずかにずらして鳴らす (ハープのように) */
    const roll = Math.min(.007, st * .45 / (a.length || 1)), room = Math.max(4, this.cap - this.live.filter(v => v > at).length);
    a.slice(0, room).sort((p, q) => p.midi - q.midi).forEach((n, i) => this.note(n, at + i * roll, st, all, 1, twins(n, e)));
  }
  start(page = 0) { clearInterval(this.timer); this.k = Math.max(0, this.seq.findIndex(s => s.page === page)); this.t = this.ctx.currentTime + .12; this.log = []; this.on = true; this.pump(); this.timer = setInterval(() => this.pump(), 25); }
  /* 演奏の途中で、page ページ目の頭へ移る */
  seek(page) { this.k = Math.max(0, this.seq.findIndex(s => s.page === page)); }
  pump() {
    const { ctx } = this; if (this.t < ctx.currentTime - .3) this.t = ctx.currentTime + .05;   // 画面を離れて遅れたら追いつく
    while (this.t < ctx.currentTime + .16) {
      this.emit(this.k, this.t); this.log.push([this.k, this.t, this.stepSec()]); if (this.log.length > 24) this.log.shift();
      this.t += this.stepSec(); this.k = (this.k + 1) % this.seq.length;
    }
  }
  /* いま耳に届いている位置 (小数つきの番号) */
  position() {
    if (!this.on) return -1; const now = this.ctx.currentTime - MO.lag(this.ctx);
    for (let i = this.log.length - 1; i >= 0; i--) if (this.log[i][1] <= now) return this.log[i][0] + Math.min(1, (now - this.log[i][1]) / this.log[i][2]);
    return -1;
  }
  /* 組み立てた曲 (piece.js) を通して演奏する */
  perform(piece, end) {
    clearInterval(this.timer); this.show = piece; this.i = 0; this.t1 = this.ctx.currentTime + .12; this.on = true; this.tone(piece); this.wake();
    const pump = () => { const { ctx } = this, a = piece.events; while (this.i < a.length && this.t1 + a[this.i].t < ctx.currentTime + .22) { const e = a[this.i++], t = this.t1 + e.t; if (t > ctx.currentTime - .1) this.fire(e, Math.max(t, ctx.currentTime)); } if (this.clock() > piece.total) { this.stop(); end(); } };
    pump(); this.timer = setInterval(pump, 25);
  }
  fire(e, at) { this.voice(e.name, e.base, e.midi, at, e.len, e.v, e.pan, e.ring, e.must, e); }
  /* 曲の中の、いま耳に届いている時刻 (秒) */
  clock() { return this.ctx.currentTime - this.t1 - MO.lag(this.ctx); }
  /* 時間帯で音の明るさを変える。昼は明るく、夜は暗く響きを深く */
  tone(piece) { const t = this.ctx.currentTime, s = piece ? piece.sky : 0; this.air.gain.setTargetAtTime(piece ? shine(piece.set, s) : 2, t, .1); this.wet.gain.setTargetAtTime(wetness(piece ? piece.set : this.set, piece ? piece.thick : this.deep, s), t, .1); this.out.gain.setTargetAtTime(MO.sets[piece ? piece.set : this.set].gain, t, .1); }
  /* 計算の音で代わりをする楽器の分を、出番の早い順に作っておく。until=曲の何秒目までに使う分か */
  async ready(piece, stop = () => false, until = 1e9) { const seen = new Set(); for (const e of piece.events) { if (e.t > until) return; const k = e.name + Math.round(e.base); if (seen.has(k)) continue; seen.add(k); if (sample(this.ctx, e.name, e.base)?.fresh) await new Promise(r => setTimeout(r)); if (stop()) return; } }
  /* 止める。鳴りかけの音も消し、次に鳴らす音のために音量を戻す */
  stop() { if (this.show) { this.show = null; this.tone(); } this.on = false; clearInterval(this.timer); const t = this.ctx.currentTime; for (const { gain: g } of [this.in, this.send, this.old]) { g.cancelScheduledValues(t); g.setTargetAtTime(0, t, .06); g.setValueAtTime(0, t + .4); g.linearRampToValueAtTime(1, t + .45); } for (const s of this.sounding) s.stop(t + .38); this.sounding.clear(); this.live = []; }
  wake() { const t = this.ctx.currentTime; for (const { gain: g } of [this.in, this.send, this.old]) { g.cancelScheduledValues(t); g.setValueAtTime(1, t); } }
};

/* 楽譜 (1ページ) を音声データとして書き出す。試験で使う */
MO.render = async function (score, { set = 'orchestra', backing = true, rate = 1, thick = .5, sr = 44100, cap = 1e4 } = {}) {
  const st = 60 / (score.mood.bpm * rate) / 4, make = n => { const c = new OfflineAudioContext(2, Math.max(1, sr * n | 0), sr), p = new MO.Player(c, cap); p.set = set; p.backing = backing; p.rate = rate; p.deep = thick; p.wet.gain.value = wetness(set, thick); p.out.gain.value = MO.sets[set].gain; p.load([score]); return p; };
  const n = make(.01).seq.length, p = make(n * st + 2.5), ctx = p.ctx; await p.prepare(); await p.built;
  for (let i = 0; i < n; i++) p.emit(i, .02 + i * st);
  return ctx.startRendering();
};
/* 組み立てた曲を音声データとして書き出す。千を超える音は先に自前で足し合わせ、響きや音量の仕上げだけを演奏と同じ部品に通す */
MO.record = async function (piece, { sr = 44100, step = () => { }, only = null, raw = false, wet = 1 } = {}) {
  const n = piece.total * sr | 0, c = new OfflineAudioContext(2, n, sr), p = new MO.Player(c), bus = ['in', 'send', 'old'].map(k => { const b = c.createBuffer(2, n, sr); return { k, b, L: b.getChannelData(0), R: b.getChannelData(1) }; }); p.air.gain.value = shine(piece.set, piece.sky); p.wet.gain.value = wetness(piece.set, piece.thick, piece.sky); p.out.gain.value = MO.sets[piece.set].gain;
  p.wet.gain.value *= wet; if (raw) { p.air.disconnect(); p.air.connect(c.destination); }   // 試験用: 仕上げを通さない音
  let rest = performance.now(), i = 0;
  for (const e of piece.events) {
    i++; if (only && !only(e)) continue; const s = sample(c, e.name, e.base); if (!s) continue;
    const real = MO.band && MO.band.ready(e.name), d = s.b.getChannelData(0), { pitch, hold, rel, end } = shape(e.name, s, e.midi, e.len, e.ring, e.cut), a = (((real ? Math.round(e.pan * 2) / 2 : Math.round(e.pan)) - 3) * .24 + 1) * Math.PI / 4, l = Math.cos(a), r = Math.sin(a), dep = real ? DEPTH[e.name] ?? .3 : 0, q0 = (s.at + (e.cut || 0) * pitch) * s.b.sampleRate, inc = pitch * s.b.sampleRate / sr;
    const at = Math.max(0, Math.round((e.t - s.lag * .8) * sr)), h = hold * sr, k = Math.exp(-3 / (rel * sr)), m = Math.min(n - at, (end + .02) * sr, (d.length - 2 - q0) / inc) | 0, fi = (e.fi || 0) * sr, v = e.v * s.g, to = ((e.to ?? 1) - 1) * v / Math.max(1, h - fi); let g = v, f = 1;
    const [D, W] = real ? bus : [bus[2], null];
    for (let j = 0, x = q0; j < m; j++, x += inc) { const q = x | 0, w = d[q] + (d[q + 1] - d[q]) * (x - q); if (j < fi) f = j / fi; else { f = 1; if (j <= h) g = v + to * (j - fi); else g *= k; } const y = w * g * f, yl = y * l, yr = y * r; D.L[at + j] += yl; D.R[at + j] += yr; if (W) { W.L[at + j] += yl * dep; W.R[at + j] += yr * dep; } }
    if (performance.now() - rest > 40) { step(i / piece.events.length); await new Promise(r => setTimeout(r)); rest = performance.now(); }
  }
  await p.built; for (const { k, b } of bus) { const src = c.createBufferSource(); src.buffer = b; src.connect(p[k]); src.start(); } return c.startRendering();
};
/* 同時に鳴る音の最大数 */
MO.layers = function (score, thick = .5) {
  const c = new Array(score.L.steps + 17).fill(0), e = over(thick); for (const n of score.notes) if (MO.heard(n, thick)) for (let i = 0, k = 1 + twins(n, e).length; i < n.dur; i++) c[n.step + i] += k;
  return Math.max(...c, 0);
};
})(typeof window === 'undefined' ? globalThis : window);
