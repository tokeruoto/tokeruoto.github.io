/* 楽譜と、ボタンを押した日時から、約1分の曲を組み立てる。計算だけの部品で、画面にも音にも触れない。
   時刻の6つの数字 → 鐘の旋律と、歌のリズム／曜日と日付 → 和音の進み方と、山場の転調／時間帯 → 音の明るさと速さ。
   絵の輪郭の上がり下がり → 歌の旋律。輪郭から出た音符は、伴奏のきらめきになる。山場では全部が光り、同じ瞬間に重なる中では目立つものが鳴る。
   同じ楽譜と同じ日時からは、いつも同じ曲ができる */
(function (root) {
const MO = root.MO = root.MO || {};
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, two = v => String(v).padStart(2, '0'), dB = v => Math.pow(10, v / 20), mod = v => (v % 12 + 12) % 12;
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], FIVE = { major: [0, 2, 4, 7, 9], minor: [0, 3, 5, 7, 10] };
/* 和音の進み方。数字=音階の何番目の和音か。b#=半音の上げ下げ、Mm=長短、s=つった響き、/のあと=いちばん低い音。「.」で1小節に2つ。
   歌は [始めの2小節, 続きへ開く2小節, 閉じる2小節]。始めの2小節を2回くり返すので、旋律が耳に残る */
const SONG = {
  major: ['1 5/7|6 5s.5|4.5s 1', '4 5|3 6|2.5 1', '1 3|4 4m|4.5 1', '6 4|1 5/7|1/5.5 1', '1 6|4 5|2.5 1', '1 1/3|4 5|4.4m 1', '1 4/1|5/1 5|2.5 1'],
  minor: ['1 6|3 7|4.5M 1', '1 7|6 5M|6.5M 1', '1 4|7 3|5s.5M 1', '6 7|1 5|4.5M 1', '1 3|7 4M|6.5M 1', '1 5M/#7|3/7 4M/#6|6.5M 1', '1 6|4 5M|3.7 1']
};
const AWAY = { major: ['6 3 4 1/3 2 6 4m', '4m 1/3 2 6 4 3 2', 'b6 b3 4 1/5 b6 b7 4m', '2 3 4 6 2 3 4'], minor: ['6 3 4 1 6 7 4', '4 7 3 6 4 7 6', '3 7/2 1 4 6 3 4', 'b2 6 4 1 b2 6 4'] };
const OPEN = { major: ['1', '4/1', '1', '5s/1'], minor: ['1', '7/1', '1', '4/1'] }, ENDS = { major: ['1 4m/1 1', '1 4/1 1', '1 b6 1'], minor: ['1 4/1 1', '1 6 1M', '1 b2/1 1'] };
/* 歌のリズム。1小節を16に分けたときの、音の始まる位置。時刻の数字がそのまま番号になる */
const CELL = [[0, 6, 8, 12], [0, 4, 8, 12], [0, 4, 6, 8, 12], [0, 8, 12], [0, 6, 8, 10, 12], [0, 6, 8], [0, 2, 4, 8, 12], [0, 8, 10, 12], [0, 4, 8, 10, 12, 14], [0, 4, 10, 12]];
const HALF = [[0, 8, 12, 14], [0, 6, 8, 12, 14], [0, 12, 14]], FULL = [[0, 8], [0, 6, 8], [0, 4, 8]], SLOW = [[0, 8], [0, 12], [0, 6, 8], [0, 8]];
const PARTS = ['始まり', '歌', '寄り道', '山場', '終わり'];
/* 2分の曲の組み立て。1文字が4小節で、A=いつもの歌、B=絵を右から左へ読んだ、もう1つの歌。小文字は、楽器を減らして息をつく所。FORM=歌の場面、PEAK=山場 */
const FORM = { 2: 'AA', 3: 'AbA', 4: 'AAbA', 5: 'AAbBA', 6: 'AAbBAA', 7: 'AAbBAbA', 8: 'AAbBAAbA' };
const PEAK = { 2: 'AA', 3: 'AbA', 4: 'ABaA', 5: 'AABaA', 6: 'AABbAA', 7: 'AABBaAA', 8: 'AABBaABA' };
/* 曲の骨組み。top=速さの上限、bars=5つの場面の小節数の候補、goal=場面の長さの目安 (秒)、slack=場面ごとに速さがゆれて延びる割合、long=場面を合わせた長さ (秒)、tail=最後の小節の頭から曲の終わりまで (秒)。30 と 120 は、30秒と2分の曲で変わる所 */
const FREE = {
  top: 144, bars: [[1, 2, 4], [4, 8, 16], [2, 3, 4, 5, 8], [4, 8, 12, 16], [2, 3, 4]], goal: [5.5, 20, 9, 18, 6.5], slack: [1, 1.01, 1.03, .985, 1.3], long: 57.4, tail: 5.2, song: SONG, open: OPEN, last: ENDS, cell: CELL, half: HALF, full: FULL,
  30: { bars: [[1, 2], [4, 8], [1, 2, 3], [4, 8], [2]], goal: [2.4, 10, 4, 10, 4.6], long: 27.8, tail: 4.4 },
  120: { bars: [[2, 3, 4], [8, 12, 16, 20, 24], [4, 5, 6, 7, 8], [8, 12, 16, 20, 24], [3, 4]], goal: [8, 42, 17, 42, 9.5], long: 117.6, form: FORM, peak: PEAK }
};
/* ゲーム機の行進曲。tempo=1分の拍数の幅 (おだやかな絵ほど左、にぎやかな絵ほど右)。どんな絵でも速く、和音は濁りの無い形だけ、歌は「タッタカ」と弾むリズム。最後まで速さを落とさない */
const MARCH = {
  tempo: [126, 150], top: 196, spice: 'plain', even: 1, bars: [[1, 2, 4], [4, 8, 12, 16], [2, 3, 4, 5, 8], [4, 8, 12, 16], [2, 3, 4]], goal: [3.6, 20.5, 8, 21, 5], slack: [1, 1, 1, 1, 1], long: 57.2, tail: 3.8,
  30: { bars: [[1, 2], [4, 8], [2, 3], [4, 8], [2]], goal: [1.8, 11, 4, 11, 3.4], long: 27.7, tail: 3.4 },
  120: { bars: [[2, 4], [12, 16, 20, 24, 28, 32], [4, 5, 6, 7, 8], [12, 16, 20, 24, 28, 32], [3, 4]], goal: [4.5, 45, 14, 48, 6], long: 117.4, form: FORM, peak: PEAK },
  song: {
    major: ['1 5/7|6 4.5|4.5 1', '4 5|3 6|4.5 1', '1 b7|4 5|4.5 1', '6 4|1 5|4.5 1', '1 6|4 5|b6.b7 1', '1 1/3|4 5|2.5 1', '1 3|4 5|b6.b7 1'],
    minor: ['1 6|7 5M|6.7 1', '1 7|6 5M|6.5M 1', '1 4|7 3|6.7 1', '6 7|1 5M|6.7 1', '1 3|6 7|4.5M 1', '1 1/3|4 5M|6.7 1', '1 6|4 5M|6.7 1']
  },
  open: { major: ['1', '4', '1', '5'], minor: ['1', '7', '6', '5M'] }, last: { major: ['1 4.5 1', '1 b6.b7 1', '1 2.5 1'], minor: ['1 6.7 1', '1 4.5M 1', '1 b2.5M 1'] },
  cell: [[0, 6, 8, 12], [0, 3, 4, 8, 11, 12], [0, 4, 6, 8, 12], [0, 8, 11, 12], [0, 4, 7, 8, 12], [0, 3, 4, 8, 12, 14], [0, 6, 8, 11, 12], [0, 4, 8, 10, 12], [0, 3, 4, 7, 8, 12], [0, 8, 10, 12, 14]],
  half: [[0, 4, 8], [0, 3, 4, 8], [0, 8, 12]], full: [[0, 3, 4, 8], [0, 4, 8], [0, 2, 4, 8]]
};

/* 和音の書き方 → 鳴らしてよい音 (0〜11) の組 */
const TOK = /^([b#]?)([1-7])([Mm]?)(s?)(?:\/([b#]?)([1-7]))?$/, alt = c => c === 'b' ? -1 : c === '#' ? 1 : 0;
function chord(tok, minor, key, spice) {
  const sc = minor ? MINOR : MAJOR, [, a, d, q, s, ba, bd] = TOK.exec(tok), k = d - 1, deg = i => sc[i % 7] + 12 * (i / 7 | 0), r = sc[k] + alt(a), M = q === 'M' || (!q && !!a), base = q || a;
  const pc = [r, r + (s ? 5 : base ? (M ? 4 : 3) : deg(k + 2) - deg(k)), r + (base ? 7 : deg(k + 4) - deg(k))], dom = d === '5' && (!minor || q === 'M'), third = pc[1] - r;
  if (dom && !s) pc.push(r + 10); else if (spice === 'cool' && !a && !s) pc.push(r + (third === 4 ? 11 : 10)); else if (spice !== 'plain' && !s && (d === '1' || d === '4' || a)) pc.push(r + 2);
  let scale = [...sc]; for (const v of pc.map(mod)) if (!scale.includes(v)) { const old = !minor || v === 1 ? v + 1 : v - 1; scale = scale.filter(x => x !== mod(old)); scale.push(v); }
  const up = l => [...new Set(l.map(v => mod(v + key)))], set = up(pc), near = v => set.some(x => x !== v && (mod(x - v) === 1 || mod(v - x) === 1)), all = up(scale), soft = up([...pc, ...FIVE[minor ? 'minor' : 'major']]).filter(v => set.includes(v) || (all.includes(v) && !near(v)));
  const bass = bd ? mod(sc[bd - 1] + alt(ba) + key) : set[0], low = [bass, set[0], ...(bd ? [] : [set[2]])], grid = l => { const o = []; for (let m = 26; m < 109; m++) if ((m < 48 ? low : l).includes(m % 12)) o.push(m); return o; };
  return { key, set, bass, scale: all, on: grid(set), air: grid(soft), dom };
}

MO.piece = function (pages, date, { rate = 1, thick = .5, set = 'orchestra', backing = true, length = 60, album = false } = {}) {
  const digits = two(date.getHours()) + two(date.getMinutes()) + two(date.getSeconds()), D = [...digits].map(Number), day = date.getDate(), week = date.getDay();
  const stamp = `${date.getFullYear()}.${two(date.getMonth() + 1)}.${two(day)}  ${digits.slice(0, 2)}:${digits.slice(2, 4)}:${digits.slice(4)}`;
  const mood = pages[0].mood, minor = /Dark/.test(mood.kind), fam = minor ? 'minor' : 'major', home = mod(mood.root + (mood.kind === 'coolBright' ? 7 : 0)), S = MO.sets[set], base = S.march ? MARCH : FREE, K = { ...base, ...base[length] }, spice = K.spice || (/cool/.test(mood.kind) ? 'cool' : '');
  const sky = Math.cos((date.getHours() + date.getMinutes() / 60 - 13) / 12 * Math.PI);   // 昼の1時が1、真夜中の1時が-1
  const rnd = MO.rng(D.reduce((a, d) => a * 10 + d, day * 31 + date.getMonth())), pace = K.tempo ? K.tempo[0] + (K.tempo[1] - K.tempo[0]) * clamp((mood.bpm - 62) / 48, 0, 1) : mood.bpm, want = clamp(pace * rate * (1 + .04 * sky), 54, K.top);
  const loud = thick < .5 ? Math.pow(thick * 2, 1.4) : 1, e = MO.over(thick), under = Math.min(1, thick * 2) * (1 + .3 * e);

  /* 4小節ずつの歌が崩れないように、5つの場面の小節数を選び、1分に収まるよう速さをわずかに合わせる */
  let size = null, bpm = want, least = 1e9;
  for (const a of K.bars[0]) for (const b of K.bars[1]) for (const c of K.bars[2]) for (const d of K.bars[3]) for (const f of K.bars[4]) {
    const n = [a, b, c, d, f], v = n.reduce((s, x, i) => s + x * K.slack[i], 0) * 240 / K.long, w = (Math.log(v / want) / .07) ** 2 + n.reduce((s, x, i) => s + 1.6 * ((x * K.slack[i] * 240 / v - K.goal[i]) / K.goal[i]) ** 2, 0); if (w < least) { least = w; size = n; bpm = v; }
  }
  const st = 15 / bpm, from = size.map((_, i) => size.slice(0, i).reduce((a, b) => a + b, 0)), all = from[4] + size[4], [I, A, B, C, Z] = from.map(v => v * 16), fin = (all - 1) * 16;
  /* 拍の時刻。歌の切れ目でわずかに息をつき、山場の手前でため、終わりはだんだんゆっくりにする */
  const T = new Float64Array(all * 16 + 1); T[0] = .06;
  for (let i = 0; i < all * 16; i++) T[i + 1] = T[i] + st * (K.even ? 1 : i >= Z ? 1 + .6 * Math.pow((i - Z) / (all * 16 - Z), 1.3) : S.steady ? 1 : i >= C ? .985 : i >= C - 2 ? 1.45 : i >= C - 6 ? 1.12 : i % 64 > 59 && i >= A ? 1.05 : i >= B ? 1.03 : 1);
  const at = s => { const i = clamp(Math.floor(s), 0, all * 16 - 1); return T[i] + (T[i + 1] - T[i]) * (s - i); }, sec = (s, len) => at(s + len) - at(s);

  /* ---- 和音。半小節ごとに1つ ---- */
  const lift = [2, 3, 1, 2][day % 4], har = [], ch = s => har[clamp(s >> 3, 0, har.length - 1)], lay = (list, up) => { for (const bar of list) { const [p, q = p] = bar.split('.'); for (const t of [p, q]) har.push(chord(t, minor, mod(home + up), spice)); } };
  const [head, open, close] = K.song[fam][week].split('|').map(s => s.split(' ')), verse = [...head, ...open], chorus = [...head, ...close], epic = [...head, ...(minor ? ['6', '7'] : ['b6', 'b7'])], many = Math.max(1, size[1] / 4), tops = size[3] / 4, form = K.form?.[many] || '', peak = K.peak?.[tops] || '';
  const [h2, o2] = K.song[fam][(week + 3) % 7].split('|').map(s => s.split(' ')), alt = l => /b/i.test(l || '');
  lay(K.open[fam].slice(-size[0]).map((t, i, l) => l.length < 3 && !i ? '1' : t), 0);
  for (let q = 0; q < many; q++) lay(alt(form[q]) ? [...h2, ...(form[q] === 'b' ? o2 : minor ? ['6', '5M'] : ['2', '5'])] : q === many - 1 ? chorus : q % 2 ? [...AWAY[fam][(day + 1) % 4].split(' ').slice(0, 3), '5'] : verse, 0);
  lay(AWAY[fam][(day >> 2) % 4].split(' ').slice(0, size[2] - 1), 0); lay([minor ? '5s.5M' : '5s.5'], lift);
  for (let q = 0; q < tops; q++) lay(alt(peak[q]) ? [...h2, ...o2] : q === tops - 1 ? epic : q % 2 ? chorus : verse, lift);
  const last = K.last[fam][D[3] % 3].split(' '); lay(size[4] === 2 ? [last.slice(0, 2).join('.'), last[2]] : size[4] === 3 ? last : [last[0], '6', ...last.slice(1)], lift);

  const ev = [], hits = [], birth = pages.map(X => new Float32Array(X.notes.length).fill(1e4));
  /* 音を1つ置く。v は強さ (デシベル。0 が静かに歌う大きさ)、to は終わりまでにどれだけ強く/弱くなるか、must は機器が苦しいときも省かない音 */
  const rest = [...form].flatMap((l, q) => l === 'b' ? [[A + q * 64, 0]] : []).concat([...peak].flatMap((l, q) => l === l.toLowerCase() ? [[C + q * 64, 1]] : [])), thin = (s, name, midi) => { const w = rest.find(([a]) => s >= a && s < a + (/kit|chip|timp|drum/.test(name) ? 48 : 64)), m = w && MO.rests[S.style || set][w[1]]; return m ? m[name + midi] ?? m[name + '/' + role] ?? m[name] ?? m[role] ?? m.all : 0; };   // 太鼓だけは、最後の1小節で先に戻ってくる
  let vol = 0, role = '飾り', turnr = 0;   // turnr: 同じ録音が続くと機械っぽいので、となりの録音と交互に使う
  const as = (r, f) => { const old = role; role = r; const x = f(); role = old; return x; }, put = (s, name, midi, len, v, { pan, ring = 1, late = 0, must = 1, to = 0, fi = 0, cut = 0, jit = .006 } = {}) => { const k = rest.length && thin(s, name, midi); if (k) { if (k.big) name = k; else v += k; } if (v + vol > -40) ev.push({ t: Math.max(0, at(s) + late + (rnd() - .5) * jit), name, base: name === 'spic' ? midi + (turnr = (turnr + 1) % 3) * 3 - 3 : midi, midi, len: sec(s, len), v: dB(v + vol), pan: pan ?? MO.seat(name), ring, must, to: dB(to), fi, cut, role }); };
  /* 弦や管を長くのばす。録音より長い分は、重ねてつなぐ */
  const hold = (s, name, midi, len, v, o = {}) => { const all = sec(s, len), n = Math.ceil(all / 3.3); for (let i = 0; i < n; i++) put(s + len * i / n, name, midi, len / n * (i < n - 1 ? 1.12 : 1), v + (o.to || 0) * i / n, { ...o, to: (o.to || 0) / n, fi: i ? .3 : o.fi || 0, cut: i ? .25 : o.cut || 0 }); };
  const show = (page, n, t, v) => { hits.push({ t, page, id: n.id, v }); if (t < birth[page][n.id]) birth[page][n.id] = t; };
  const fold = (pc, lo) => { let m = mod(pc); while (m < lo) m += 12; return m; }, close2 = (pc, to) => { let m = mod(pc) + 12 * Math.floor(to / 12); if (m - to > 6) m -= 12; if (to - m > 6) m += 12; return m; };
  const span = X => { let a = 1e9, b = 0; for (const n of X.notes) { a = Math.min(a, n.step); b = Math.max(b, n.step); } return [a, Math.max(b + 1, a + 8)]; }, pg = i => i % pages.length;

  /* ---- 旋律。絵のいちばん目立つ輪郭の上がり下がりを手本に、歌いやすくて和音に合う音をつないでいく ---- */
  const lines = pages.map(X => { const l = X.notes.filter(n => n.lead), src = (l.length > 3 ? l : X.notes).slice().sort((p, q) => p.step - q.step), [a, b] = span(X), m = src.reduce((s, n) => s + n.raw, 0) / src.length, d = Math.max(2.5, Math.sqrt(src.reduce((s, n) => s + (n.raw - m) ** 2, 0) / src.length)); return { src, a, b, z: u => { const k = a + u * (b - a); let w = 0, o = 0; for (const n of src) { const g = Math.exp(-(((n.step - k) / 2.2) ** 2)) * (.4 + n.vel) + 1e-9; w += g; o += g * (n.raw - m) / d; } return clamp(o / w, -1.7, 1.7); }, note: u => { const k = a + u * (b - a); return src.reduce((p, n) => Math.abs(n.step - k) - n.vel < Math.abs(p.step - k) - p.vel ? n : p, src[0]); } }; });
  let mid = home + 60; while (mid > 67) mid -= 12; while (mid < 56) mid += 12;   // 歌の主音
  /* slots = [{s 位置, len 長さ, u 絵の横位置, want 手本の高さ, ref くり返す元の音, end 終わり方}] */
  const tune = (slots, lo, hi) => {
    const cand = slots.map(o => { const c = ch(o.s), l = []; for (let m = lo; m <= hi; m++) if (c.scale.includes(m % 12)) { const tone = c.set.includes(m % 12), strong = o.s % 8 === 0 || o.len > 5; let k = Math.abs(m - o.want) * (o.ref ? .95 : .34) + (tone ? 0 : strong ? 6 : o.s % 4 ? .3 : 2.2); if (!tone && c.set.includes((m + 11) % 12)) k += strong ? 3 : .6; if (o.end) { const d = mod(m - c.key); k += o.end === 'full' ? d === 0 ? 0 : d === 4 || d === 3 ? 1.4 : d === 7 ? 3 : 14 : tone ? (d === 0 ? 4 : 0) : 10; } l.push({ m, tone, k }); } return l; });
    let S0 = cand[0].map(c => [{ k: c.k, way: [c.m] }, null, null]);   // 直前の動き: 0=順番どおり, 1=大きく上がった, 2=大きく下がった
    for (let i = 1; i < slots.length; i++) S0 = cand[i].map(q => { const out = [null, null, null]; cand[i - 1].forEach((p, j) => S0[j].forEach((w, d) => { if (!w) return; const v = q.m - p.m, g = Math.abs(v); let k = g === 0 ? 1.3 : g < 3 ? 0 : g < 5 ? .7 : g === 5 ? 1.3 : g === 7 ? 2 : g === 6 ? 7 : g < 10 ? 3.2 : g === 12 ? 3 : 9; if (!p.tone && g > 2) k += 5; if (!q.tone && g > 4) k += 3; if (d && g > 2 && (d === 1) === v > 0) k += 3; if (d && g < 3 && g && (d === 1) !== v > 0) k -= .8; const c = w.k + q.k + k, to = g > 4 ? v > 0 ? 1 : 2 : 0; if (!out[to] || c < out[to].k) out[to] = { k: c, way: [...w.way, q.m] }; })); return out; });
    return S0.flat().filter(Boolean).reduce((a, b) => b.k < a.k ? b : a);
  };
  let other = null; const songs = [], cells = [K.cell[D[3]], K.cell[D[1]], K.half[D[5] % 3], K.full[D[5] % 3]], from4 = mid - 3, to4 = mid + 14;
  /* 4小節の歌。1・3小節目は同じ形、2・4小節目で動く。full なら閉じて終わる */
  const song = (page, s0, full, head2 = null, high = 0, rise = false, B2 = s0 < B && alt(form[(s0 - A) / 64])) => {
    const read = album ? (_, s) => { const w = seen(s); return lines[w.page].z((s - w.a) / (w.b - w.a)); } : lines[page].z, z = B2 ? (u, s) => read(1 - u, s) + .35 : read, c0 = B2 ? K.cell[(D[3] + 4) % 10] : cells[0], c1 = B2 ? K.cell[(D[1] + 7) % 10] : cells[1], beat = [c0, c1, c0, full ? cells[3] : rise ? CELL[1] : cells[2]].map((c, b) => c.map((k, i) => ({ s: s0 + b * 16 + k, len: (c[i + 1] ?? 16) - k, b, i, u: (b === 2 ? 0 : b) / 4 + k / 64, p: (b * 16 + k) / 64 }))), slots = beat.flat();
    for (const o of slots) o.want = mid + 4 + high + 5.2 * z(o.u, o.s) + 3 * Math.sin(Math.PI * Math.min(1, o.p * 1.25)); if (rise) for (const o of slots) if (o.b > 1) o.want = mid + high + 5 + 20 * (o.p - .5); if (!rise) slots[slots.length - 1].end = full ? 'full' : 'half';
    if (B2 && s0 < B) head2 = other;
    if (head2) { const keep = head2.filter(o => o.b < 2); slots.forEach((o, i) => { if (o.b < 2 && keep[i]) { o.want = keep[i].m; o.ref = 1; } }); }
    const lo = from4 + high, hi = to4 + high + (rise ? 3 : 0); let best = null; for (const d of rise ? [0] : [-4, -2, 0, 2, 4]) {   // 3小節目は、1小節目を上下にずらしてくり返す。いちばん自然なずらし方を選ぶ
      const first = tune(slots.filter(o => o.b < 2), lo, hi), two = slots.map((o, i) => o.b === 2 && !rise ? { ...o, want: first.way[o.i] + d, ref: 1 } : o), r = tune(two, lo, hi); r.k += Math.abs(d) * .1; if (!best || r.k < best.k) best = r;
    }
    slots.forEach((o, i) => o.m = best.way[i]); if (B2 && !other) other = slots; songs.push(slots); return slots;
  };
  /* 旋律を楽器で歌う。山なりに強弱をつけ、長い音はふくらませる */
  const voice = (line, name, v, { up = 0, long = 1, ring = 1.3, pan, late = 0 } = {}) => line.forEach((o, i) => { const n = line[i + 1], leg = n && Math.abs(n.m - o.m) < 5 && n.s === o.s + o.len, prev = i && line[i - 1].s + line[i - 1].len === o.s, arc = 2.2 * Math.sin(Math.PI * Math.min(1, (o.p ?? .5) * 1.15)) - 1, acc = o.s % 16 === 0 ? .8 : o.s % 8 === 0 ? .3 : o.s % 4 ? -1.2 : -.4; put(o.s, name, o.m + up, o.len * (leg ? 1.03 : .94) * long, v + arc + acc, { ring, pan, late, to: o.len > 5 ? (n ? 1.5 : -3) : 0, cut: prev && MO.long(name) ? .06 : 0, fi: prev && MO.long(name) ? .05 : 0 }); });
  const glow = (line, page) => { for (const o of line) { const w = album && seen(o.s), p = album ? w.page : page; show(p, lines[p].note(album ? (o.s - w.a) / (w.b - w.a) : o.u), at(o.s), 1); } };
  /* 旋律の下で、反対向きにゆっくり動く声 */
  const answer = (s0, bars, line, lo, hi) => {
    const slots = Array.from({ length: bars * 2 }, (_, i) => { const s = s0 + i * 8, o = line.filter(n => n.s < s + 8 && n.s + n.len > s), m = o.length ? o.reduce((a, n) => a + n.m, 0) / o.length : mid + 6; return { s, len: 8, u: 0, m0: m }; }), mean = slots.reduce((a, o) => a + o.m0, 0) / slots.length, c = (lo + hi) / 2;
    let way = null; const S1 = slots.map(o => { const h = ch(o.s), l = []; for (let m = lo; m <= hi; m++) if (h.set.includes(m % 12)) l.push({ m, k: Math.abs(m - (c - (o.m0 - mean) * .9)) * .22 + (m % 12 === h.set[0] ? 1.2 : 0) + (m % 12 === h.bass ? .8 : 0) + ((Math.round(o.m0) - m) % 12 === 0 ? 1.5 : 0) }); return l; });
    let P = S1[0].map(c => ({ k: c.k, way: [c.m] })); for (let i = 1; i < S1.length; i++) P = S1[i].map(q => { let b = null; S1[i - 1].forEach((p, j) => { const g = Math.abs(q.m - p.m), k = P[j].k + q.k + (g === 0 ? .9 : g < 3 ? 0 : g < 6 ? 1.2 : 4); if (!b || k < b.k) b = { k, way: [...P[j].way, q.m] }; }); return b; }); way = P.reduce((a, b) => b.k < a.k ? b : a).way;
    const out = []; way.forEach((m, i) => { const s = s0 + i * 8, q = way[i + 1], last = out[out.length - 1]; if (last && last.m === m && last.len < 16) { last.len += 8; return; } const g = q === undefined ? 0 : q - m, pass = Math.abs(g) > 2 && Math.abs(g) < 6 ? ch(s).scale.map(p => close2(p, (m + q) / 2)).filter(x => (x - m) * (x - q) < 0).sort((x, y) => Math.abs(x - (m + q) / 2) - Math.abs(y - (m + q) / 2))[0] : null; out.push({ s, len: pass ? 6 : 8, m, p: i / way.length }); if (pass) out.push({ s: s + 6, len: 2, m: pass, p: i / way.length }); }); return out;
  };

  /* ---- 伴奏 ---- */
  /* 和音の並べ方。前の和音からいちばん近い形を選ぶので、内側の声がなめらかにつながる */
  const voicing = (h, prev, n, lo, hi) => { const opts = []; const go = (l, m) => { if (l.length === n) { opts.push(l); return; } for (let x = m; x <= hi; x++) if (h.set.includes(x % 12) && (!l.length || x - l[l.length - 1] > (x < 60 ? 3 : 1)) && (!l.length || x - l[l.length - 1] < 10)) go([...l, x], x + 1); }; go([], lo); let best = null, k = 1e9; for (const l of opts) { const pcs = new Set(l.map(m => m % 12)); let c = (h.set.slice(0, 3).filter(p => !pcs.has(p)).length) * 5 + (l.length - pcs.size) * 1.5 + (prev && prev.length === n ? l.reduce((s, m, i) => s + Math.abs(m - prev[i]), 0) * .6 : Math.abs(l.reduce((a, b) => a + b, 0) / n - (lo + hi) / 2) * .5); if (h.dom && l.filter(m => m % 12 === h.set[1]).length > 1) c += 4; if (c < k) { k = c; best = l; } } return best || h.on.filter(m => m >= lo).slice(0, n); };
  /* 弦がのばす和音。同じ和音が続く間は弾き直さない */
  const strings = (s0, len, n, v, { lo = 52, hi = 74, name, to = 0, fi = .12 } = {}) => { if (!backing) return; let prev = null, i = 0; const w = 20 * Math.log10(Math.max(.03, under)); while (i < len) { const h = ch(s0 + i); let k = 8; while (i + k < len && ch(s0 + i + k).set.join() === h.set.join() && k < 32) k += 8; prev = voicing(h, prev, n, lo, hi); prev.forEach((m, j) => hold(s0 + i, name || (m < 55 ? 'cello' : m < 64 ? 'viola' : 'violin'), m, k * 1.02, v + w + to * i / len - (j === n - 1 ? 1 : 0), { fi, late: j * .008, to: to * k / len + (to ? 0 : k > 8 ? 1 : 0), pan: [4.4, 3.6, 2.2, 1.4, 1][j] ?? 3 })); i += k; } };
  /* 低音。次の和音へ、順番に歩いてつなぐ */
  const root = (h, prev) => { let m = close2(h.bass, clamp(prev, 35, 42)); return m < 31 ? m + 12 : m > 45 ? m - 12 : m; };
  let floor = 40; const bass = (s0, len, hit, v, name = 'contra', walk = true) => { if (!backing) return; const w = 20 * Math.log10(Math.max(.03, under)); for (let i = 0; i < len; i += 8) { const h = ch(s0 + i), m = root(h, floor), nx = root(ch(s0 + i + 8), m), step = h.scale.map(p => close2(p, nx)).filter(x => (x - m) * (x - nx) < 0).sort((a, b) => Math.abs(a - nx) - Math.abs(b - nx))[0]; for (const [k, l, d] of hit) if ((k >> 3) === (i % 16 >> 3)) put(s0 + (i >> 4 << 4) + k, name, walk && i % 16 === 8 && k > 13 && step ? step : m, l, v + w + d); floor = m; } };
  /* 分散和音。[和音の下から何番目か] の並びをくり返す */
  const broken = (s0, len, name, pat, step, v, { lo = 48, hi = 72, n = 4, acc = [0], ring = 1.4, pan, to = 0, must = 0 } = {}) => { if (!backing) return; let prev = null, key = ''; const w = 20 * Math.log10(Math.max(.03, under)); for (let i = 0; i < len; i += step) { const h = ch(s0 + i), id = h.set.join(); if (id !== key) { prev = voicing(h, prev, n, lo, hi); key = id; } const j = i / step, m = prev[Math.min(n - 1, pat[j % pat.length])]; put(s0 + i, name, m, step * 1.1, v + w + to * i / len + (acc.includes(i % 16) ? 0 : -3.5) + (rnd() - .5) * 1.2, { ring, pan, must }); } };
  /* 時刻の旋律。数字0〜9を、よく響く5つの音×2オクターブに置き換える */
  const tolls = [], motif = (steps, v, shine, up = 0, name = S.bell, len = 8) => steps.map((s, i) => { tolls.push({ t: at(s), i, v: shine }); const h = ch(s), m = fold(h.key, S.bell === 'bell' ? 56 : 60) + FIVE[fam][D[i] % 5] + (D[i] > 4 ? 12 : 0) + up; put(s, name, m, len, v, { pan: i % 2 ? 4 : 2, ring: 1.8, jit: 0 }); return at(s); });

  /* ---- 絵の音符で弾く。輪郭の左から右 (寄り道だけは右から左) へ読んでいく ---- */
  const weave = (page, s0, len, o) => { if (!album || o.every) return read(pg(page), s0, len, o); for (const w of order.map((o, i) => ({ page: o.page, a: Math.max(s0, o.s), b: Math.min(s0 + len, order[i + 1]?.s ?? 1e9) }))) if (w.b > w.a) read(w.page, w.a, w.b - w.a, o); };   // アルバムでは、見えている写真ごとに分けて弾く
  const read = (page, s0, len, { few = 1e9, v = -10, most = 3, grid = 1, max = 2, back = false, only, every = false, set: W = S.weave } = {}) => {
    const X = pages[page], [a, b] = span(X), turns = clamp(Math.round(len / (b - a)), 1, max), run = len / turns, cap = every ? loud : Math.min(.55, few * len / 16 / X.notes.length) * loud * (1 + e * .4), up = Math.round((ch(s0).key - home + 18) % 12) - 6;
    for (let q = 0; q < turns; q++) {
      const by = new Map(); for (const n of X.notes) { let s = s0 + Math.floor(q * run + (back ? b - 1 - n.step : n.step - a) * run / (b - a)); s -= (s - s0) % grid; if (!by.has(s)) by.set(s, []); by.get(s).push(n); }
      for (const [s, list] of by) {
        const h = ch(s), used = {}, gain = s % 16 === 0 ? 1.5 : s % 4 === 0 ? 0 : s % 2 ? -4 : -2; let k = 0;
        list.sort((p, q) => q.lead - p.lead || q.vel - p.vel); const lim = Math.round(most * (1 + e * .8));
        for (const n of list) {
          const t = at(s), ok = (n.lead || n.rank < cap) && (!only || only(n)), i = Math.min(9, n.band), [name, d] = W[i];
          if (ok && k < lim && !used[i] && !(n.raw < 50 && s % 4) && !(n.raw < 60 && s % 2)) {
            used[i] = 1; k++; const m = MO.near(s % 4 ? h.air : h.on, clamp(n.raw + up, 30, 100)), x = n.x / X.L.W * 6, l = Math.max(2, n.dur);
            put(s, n.set ? MO.sets[n.set].weave[i][0] : name, m, l, v + d + gain + (n.vel - .6) * 6, { pan: x, must: 0, ring: 1.2, late: k * .006 }); if (every && e > .3) put(s, name, m + (i > 4 ? 12 : -12), l, v + d + gain - 6, { pan: 6 - x, must: 0, late: .012 });
            if (every && n.long && k < 3) put(s, MO.sets[n.set || set].long || (m < 55 ? 'cello' : m < 66 ? 'viola' : 'violin'), m, l * 1.4, v + gain - 3, { pan: x, must: 0, fi: .1 });
          }
          if (ok) show(page, n, t, n.vel); else if (every && !q && birth[page][n.id] > 1e3) show(page, n, t, 0);   // 鳴らさない音符も、山場では姿を見せる
        }
      }
    }
  };
  /* 下から上へ駆け上がる音 */
  const sweep = (s0, len, name, lo, hi, n, v, to = 0) => { const h = ch(s0), l = h.air.filter(m => m >= lo && m <= hi); for (let i = 0; i < n; i++) put(s0 + len * i / n, name, l[Math.round(i / (n - 1) * (l.length - 1))], 3, v + to * i / n, { pan: 1 + 4 * i / n, must: 0, ring: 1.3 }); };

  /* アルバムの、写真を替える位置。山場の手前までを等分し、いちばん近い歌の切れ目 (4小節・2小節・1小節の順に優先) に合わせる。始まりの半分は1枚目の持ち時間に数える */
  const leaves = () => { const a = A / 2, w = (C - 16 - a) / pages.length, cost = s => (s - A) % 64 === 0 || s === B ? 0 : (s - A) % 32 === 0 ? .1 : (s - A) % 16 === 0 ? .2 : .4; return pages.map((_, i) => { if (!i) return [0, 0]; let to = 0, k = 1e9; for (let s = A; s < C - 16; s += 4) { const d = Math.abs(s - a - w * i) / w; if (d < .5 && d + cost(s) + (s % 8 ? 1 : 0) < k) { k = d + cost(s) + (s % 8 ? 1 : 0); to = s; } } return [to, i]; }); };
  /* どの時刻に、どのページを見せるか。山場では全部のページを順に見せる。小節が足りないときは、半小節ずつ分ける */
  const laps = album ? clamp(Math.round(size[3] / pages.length / 4), 1, 3) : 1, views = pages.length * laps, unit = size[3] < views ? 8 : 16, share = i => Math.round(size[3] * 16 / unit * i / views) * unit, turn = Array.from({ length: views }, (_, i) => [share(i), share(i + 1)]), side = pg(Math.floor(pages.length / 2)), order = [];
  for (const [s, p] of [...(album ? leaves() : [...Array.from({ length: many }, (_, q) => [q ? A + q * 64 : 0, pg(q)]), [B, side]]), [C - 16, 0], ...turn.flatMap(([a, b], p) => b > a ? [[C + a, pg(p)]] : []), [Z, pg(pages.length - 1)]]) if (!order.length || order[order.length - 1].page !== p) order.push({ s, t: s ? at(s) - .18 : 0, page: p });   // めくる動きは音より少し早く始める
  const pageAt = s => order.reduce((p, o) => o.s <= s ? o : p).page, seen = s => { let i = order.length - 1; while (i && order[i].s > s) i--; return { page: order[i].page, a: i ? order[i].s : A / 2, b: order[i + 1]?.s ?? all * 16 }; };
  /* 山場の手前で、絵の音符が下から上へ駆け上がる */
  const climb = (s0, len, v = -9, name) => { const X = pages[0], h = ch(s0 + len - 1), up = [...X.notes].sort((p, q) => p.rank - q.rank).slice(0, clamp(Math.round(42 * loud), 8, 42)).sort((p, q) => q.y - p.y); up.forEach((n, i) => { const q = i / up.length, s = s0 + (len - .6) * Math.pow(q, .85); put(s, name || S.weave[Math.min(9, n.band)][0], MO.near(h.on, clamp(n.raw, 34, 96)), 2, v + 11 * q, { pan: n.x / X.L.W * 6, must: 0 }); show(0, n, at(s), .4 + .6 * q); }); };

  /* 寄り道で、絵を右から左へ読んで作るゆったりした旋律 */
  const wander = len => { if (!len) return []; const l = []; for (let b = 0; b * 16 < len; b++) [[0, 8], [0, 6, 8], [0, 8, 12]][(b + D[4]) % 3].forEach((k, i, c) => l.push({ s: B + b * 16 + k, len: (c[i + 1] ?? 16) - k, u: 1 - (b * 16 + k + .5) / len, p: (b * 16 + k) / len })); const z = album ? (_, s) => { const w = seen(s); return lines[w.page].z(1 - (s - w.a) / (w.b - w.a)); } : lines[side].z; l.forEach(n => n.want = mid + 5 + 5 * z(n.u, n.s)); const r = tune(l, mid - 3, mid + 14); l.forEach((n, i) => n.m = r.way[i]); glow(l, side); return l; };
  /* 山場で戻ってくる主題。最後の回は上へ登りつめて、終わりの1拍目で着地する */
  const reprise = (q, first) => { const end = q === tops - 1, B2 = !!other && alt(peak[q]), l = song(0, C + q * 64, false, (B2 ? other : first).map(n => ({ ...n, m: n.m + lift })), lift, end, B2); if (end) { const h = ch(Z), top = l[l.length - 1].m; l.push({ s: Z, len: 14, m: h.on.filter(m => { const i = h.set.indexOf(m % 12); return i > -1 && i < 3; }).sort((a, b) => Math.abs(a - top - 1.6) - Math.abs(b - top - 1.6))[0], u: .99, p: .7 }); } for (const n of l) { n.page = pageAt(n.s); glow([n], n.page); } return l; };
  /* 終わりに思い出す、主題の始まり */
  const memory = first => { if (fin - 16 <= Z) return []; const l = first.filter(n => n.b === 0).map(n => { const s = fin - 16 + n.s - A, m = n.m + lift; return { ...n, s, m: ch(s).scale.includes(m % 12) ? m : m + 1 }; }); glow(l, pg(pages.length - 1)); return l; };
  const tag = (r, f) => (...a) => as(r, () => f(...a));
  MO.arrange[S.style || set]({ as, sing2: voice, voicing, wander, reprise, memory, turn, side, pageAt, climb, put, hold, voice: tag('旋律', voice), glow, song, answer, strings: tag('和音', strings), bass: tag('低音', bass), broken: tag('刻み', broken), motif: tag('時刻', motif), weave: tag('絵', weave), sweep, show, at, ch, fold, close2, rnd, pages, pg, size, from, st, bpm, all, fin, I, A, B, C, Z, home, lift, mid, minor, fam, D, thick, loud, e, backing, under, S, many, tops, tune, lines, span, birth, volume: v => { vol = v; } });

  ev.sort((a, b) => a.t - b.t); hits.sort((a, b) => a.t - b.t);
  const intro = tolls.slice(0, 6).map(o => o.t), total = at(fin) + K.tail, bounds = [...from.map(v => T[v * 16]), total], first = .35, marks = [];   // 刻印：日付は順に、時刻の数字は鐘と同時に
  [...stamp].forEach((c, i) => marks.push(i < 12 ? first + (intro[0] - .12 - first) * Math.min(1, i / 10) : intro[[0, 1, 2, 2, 3, 4, 4, 5][i - 12]]));
  marks.slice(0, 10).forEach((t, i) => ev.push({ t, name: 'tick', base: 96, midi: 96 + i % 2, len: .1, v: .08, pan: 2, ring: 1, must: 0, to: 1, fi: 0, cut: 0 })); ev.sort((a, b) => a.t - b.t);
  const beats = []; for (let s = C; s < Z; s += K.even ? 8 : 4) beats.push(at(s));
  return { date, stamp, digits, set, thick, backing, length, sky, bpm: Math.round(bpm), form, peak, grid: T, beats, turns: order.map(({ t, page }) => ({ t, page })), size, home, lift, events: ev, hits, tolls, birth, marks, total, songs, parts: PARTS.map((name, i) => ({ name, from: bounds[i], to: bounds[i + 1] })), har };
};
})(typeof window === 'undefined' ? globalThis : window);
