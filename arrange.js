/* 編曲。組み立てた曲 (piece.js) を、どの場面でどの楽器がどう弾くか。音色の組ごとに1つずつある。強さの単位はデシベル (0 = 1つの楽器が静かに歌う大きさ) */
(function (root) {
const MO = root.MO = root.MO || {};
/* 2分の曲で息をつく4小節の、楽器の減らし方。[歌の場面, 山場]。「楽器+番号」「楽器/役割」「楽器」「役割」「そのほか全部 (all)」の順に探し、足す強さか、代わりに弾く楽器を決める。-99 は休み */
MO.rests = {
  orchestra: [{ 'violin/旋律': 'clarinet', 'viola/旋律': -99, pizz: -99, contra: -4, all: -2 }, { 'violin/旋律': -99, 'horn/旋律': -99, grand: -99, 'flute/旋律': 2, trem: -99, spic: -99, timp: -99, drum: -99, thud: -99, crash: -9, contra: -9, swell: 0, '絵': -7, all: -5 }],
  box: [{ 'piano/旋律': 'flute', pizz: -99, contra: -4, all: -2 }, { 'violin/旋律': -99, 'piano/旋律': -99, 'piano/刻み': -99, 'flute/旋律': 1, 'box/旋律': 0, pizz: -99, contra: -9, gong: -99, swell: 0, '絵': -7, all: -5 }],
  synth: [{ 'lead/旋律': 'glassy', 'epiano/刻み': -99, kit36: -99, kit37: -99, kit38: -99, kit39: -99, kit40: -99, sbass: -5, all: -2 }, { 'lead/旋律': -99, 'violin/旋律': -99, 'epiano/旋律': 3, 'epiano/刻み': -99, kit36: -99, kit38: -99, kit39: -99, kit40: -99, kit46: -99, sbass: -10, crash: -9, swell: 0, '絵': -7, all: -5 }],
  game: [{ 'pulse/旋律': 'sq50', 'sq50/旋律': -99, 'sq25/刻み': -99, zip: -99, chip46: -99, all: -1 }, { 'pulse/旋律': 'sq50', 'sq50/旋律': -99, 'sq25/旋律': -4, 'sq25/刻み': -99, 'sq50/和音': -99, 'sq50/低音': -99, zip: -99, chip36: -99, chip42: -99, chip46: -99, '絵': -7, all: -5 }]
};
MO.arrange = {
  /* オーケストラ：ピアノの独奏から始まり、弦が加わり、管の独り言をはさんで、全員で主題を歌う */
  orchestra(o) {
    const { as, put, hold, voice, glow, song, answer, strings, bass, broken, motif, weave, sweep, at, ch, fold, volume, pages, pg, size, I, A, B, C, Z, fin, mid, minor, D, many, tops, st, turn, side, loud } = o, key = ch(0).key, fast = st < .145;
    /* 1. 始まり：低いうねりと鐘。金属が溶ける響きの中で、6つの数字が鳴る */
    volume(0); put(0, 'windup', 0, 40, -10); put(0, 'gong', 0, 60, -5);
    hold(0, 'contra', fold(key, 28), A, -15, { fi: 1.2, to: 9 }); hold(0, 'cello', fold(key + 7, 43), A, -17, { fi: 1.6, to: 8 });
    hold(0, 'violin', fold(key, 80), A * .97, -22, { fi: 1.8, to: 8, pan: 1.2 }); hold(0, 'violin', fold(key + 7, 74), A * .97, -22, { fi: 2.2, to: 8, pan: 4.6 });
    sweep(.5, Math.min(12, A / 2), 'harp', 48, 86, 13, -13, 5);
    const gap = size[0] * 4, tick = [0, 0, 1, 1, 2, 2].map((g, i) => gap + g * gap + (i % 2 ? Math.round(gap * .375) : 0)); motif(tick, -1, .42); motif(tick, -9, .42, 12, 'vibes');
    /* 2. 歌：1回目はピアノの独奏、2回目は弦が同じ旋律を受けとる */
    let first = null; for (let q = 0; q < many; q++) {
      const s0 = A + q * 64, end = q === many - 1, page = pg(q), line = song(page, s0, end, first); if (!first) first = line; glow(line, page);
      if (!q) {
        volume(0); voice(line, 'piano', 3); broken(s0, 64, 'piano', fast ? [0, 2, 1, 2] : [0, 1, 2, 3, 2, 1, 2, 1], 2, -4, { lo: 48, hi: 67, acc: [0, 8], ring: 1.8, pan: 2.7 }); bass(s0, 64, [[0, 7.6, 0], [8, 7.6, -2]], -2, 'piano', false);
        strings(s0 + (many > 1 ? 32 : 16), many > 1 ? 32 : 48, 3, -11, { to: 5, lo: 50, hi: 70 }); weave(page, s0, 64, { few: 7, v: -8, most: 1, grid: 2 });
        if (many === 1) voice(line.filter(n => n.b > 1), 'violin', 0, { up: 0 }), bass(s0 + 32, 32, [[0, 7.8, 0], [8, 7.8, -1]], -5);
      } else {
        volume(end ? 1 : 0); voice(line, 'violin', 4); voice(line, 'viola', -1, { up: line.every(n => n.m > 59) ? -12 : 0, pan: 3.7 }); if (end) voice(line, 'flute', -4, { up: 12, pan: 3.4 });
        as('対旋律', () => o.sing2(answer(s0, 4, line, 45, 60), 'cello', -1)); strings(s0, 64, 3, -8, { lo: 50, hi: 69, to: 3 }); bass(s0, 64, [[0, 7.8, 0], [8, 7.8, -1]], -3); bass(s0, 64, [[0, 3, 0], [6, 2, -3], [8, 3, -1], [14, 2, -3]], -3, 'pizz');
        broken(s0, 64, 'harp', [0, 1, 2, 3, 4, 3, 2, 1], fast ? 2 : 1, -6, { lo: 50, hi: 82, n: 5, acc: [0, 8] }); weave(page, s0, 64, { few: 18, v: -7, most: 2, grid: 1 });
        if (end) put(s0 + 56, 'swell', 0, 20, -14);
      }
    }
    /* 3. 寄り道：静かになり、笛がひとりで歌う。最後の小節で、全員が下から駆け上がる */
    volume(0); const calm = (size[2] - 1) * 16, slow = o.wander(calm);
    voice(slow, minor ? 'clarinet' : 'flute', 3, { pan: 3.3 }); strings(B, calm, 3, -10, { name: 'trem', lo: 60, hi: 79, to: 2, fi: .4 }); bass(B, calm, [[0, 15, 0]], -6); broken(B, calm, 'harp', [0, 2, 3, 1], 4, -4, { lo: 52, hi: 76 }); weave(side, B, calm, { few: 6, v: -9, most: 1, grid: 2, back: true, max: 1, only: n => n.band < 6 });
    for (let b = 0; b * 16 < calm; b++) motif([0, 2, 4, 6, 8, 10].map(k => B + b * 16 + k), -7 + Math.min(3, b), .11 + .02 * b, 12, 'glock', 3);
    o.climb(C - 16, 16); const V = ch(C - 1); put(C - 16, 'roll', fold(V.set[0], 31), 17, -13, { to: 13, ring: 1, fi: .3 }); put(C - 16, 'swell', 0, 40, -3, { must: 1, late: at(C) - at(C - 16) - 1.32, jit: 0 });
    hold(C - 16, 'contra', fold(V.set[0], 28), 15.5, -10, { to: 11 }); hold(C - 16, 'cello', fold(V.set[0], 36), 15.5, -11, { to: 11 }); hold(C - 16, 'horn', fold(V.set[0], 50), 15, -12, { to: 12, fi: .3 }); strings(C - 16, 15, 4, -13, { lo: 55, hi: 79, to: 10 });
    sweep(C - 8, 7.4, 'spic', 55, 86, fast ? 8 : 15, -9, 8); sweep(C - 4, 3.8, 'harp', 50, 98, 16, -7, 7);
    /* 4. 山場：転調して、主題が全員で戻ってくる。絵の音符は全部が光り、同じ瞬間に重なる中では目立つものが鳴る。時刻の旋律も鐘で鳴る */
    volume(3); turn.forEach(([a, b], p) => { if (b > a) weave(p, C + a, b - a, { every: true, v: -5, most: 5, max: 4 }); });
    for (let q = 0; q < tops; q++) {
      volume(q || tops === 1 ? 3 : 1.4); const s0 = C + q * 64, end = q === tops - 1, line = o.reprise(q, first);
      const top = Math.max(...line.map(n => n.m)); voice(line, 'violin', 7, { up: top > 76 ? 0 : 12, pan: 1.5 }); voice(line, 'violin', 2, { up: top > 76 ? -12 : 0, pan: 2.3 }); voice(line, 'horn', 4, { up: top > 77 ? -12 : 0, pan: 3.8 }); voice(line, 'grand', 0, { up: 12 }); if (q || !end) voice(line, 'flute', 0, { up: 12, pan: 3.4 });
      as('対旋律', () => o.sing2(answer(s0, 4, line, 43, 60), 'cello', 3)); strings(s0, 64, 4, -5, { lo: 53, hi: 76 }); strings(s0, 64, 3, -8, { lo: 72, hi: 88, name: 'trem' });
      bass(s0, 64, [[0, 5.8, 0], [6, 2, -2], [8, 5.8, 0], [14, 2, -2]], 2); bass(s0, 64, [[0, 3, 0], [3, 3, -3], [6, 2, -2], [8, 3, 0], [11, 3, -3], [14, 2, -2]], -1, 'grand', false);
      broken(s0, 64, 'spic', fast ? [0, 2, 1, 3] : [0, 2, 1, 2, 3, 2, 1, 2], fast ? 2 : 1, 0, { lo: 55, hi: 76, acc: [0, 3, 6, 8, 11, 14], must: 0, pan: 2 }); broken(s0, 64, 'spic', [0, 1], 2, 0, { lo: 43, hi: 58, n: 2, acc: [0, 6, 8, 14], pan: 4.2 });
      motif([0, 8, 16, 24, 32, 40].map(k => s0 + k), 1, .15, 0, 'bell', 10);
      put(s0, 'crash', 0, 40, q ? 0 : 3); put(s0, 'thud', 0, 16, 5); for (let b = 0; b < 4; b++) { const h = ch(s0 + b * 16), t = m => { let x = fold(m, 33); return x > 44 ? x - 12 : x; }; put(s0 + b * 16, 'timp', t(h.bass), 8, 4); put(s0 + b * 16 + 8, 'timp', t(ch(s0 + b * 16 + 8).set[2]), 8, 0); if (b % 2) for (const k of [12, 13, 14, 15]) put(s0 + b * 16 + k, 'timp', t(ch(s0 + b * 16 + 15).set[0]), 2, -6 + (k - 12) * 2); if (b) put(s0 + b * 16, 'drum', 0, 8, 1); }
      put(s0 + 56, 'swell', 0, 30, -5, { late: at(s0 + 64) - at(s0 + 56) - 1.32, jit: 0 });
    }
    /* 5. 終わり：大きく解けて、ピアノだけが主題の始まりを思い出す */
    volume(1); const L = ch(Z), E = ch(fin), low = m => fold(m, 28); put(Z, 'crash', 0, 50, 2); put(Z, 'thud', 0, 16, 4); put(Z, 'timp', fold(L.set[0], 33), 12, 5); put(Z, 'gong', 0, 60, -2); hold(Z, 'contra', low(L.set[0]), fin - Z, 1, { to: -9 }); hold(Z, 'cello', low(L.set[0]) + 12, fin - Z, 0, { to: -9 });
    strings(Z, fin - Z, 5, -2, { lo: 55, hi: 84, to: -9, fi: .02 }); hold(Z, 'horn', fold(L.set[0], 52), Math.min(12, fin - Z), 0, { to: -10 });
    motif([0, 1, 2, 3, 4, 5].map(i => Z + 2 + Math.round(i * (fin - Z - 2) / 6)), -4, .34); weave(pg(pages.length - 1), Z, fin - Z, { few: 8, v: -13, most: 1, grid: 2, max: 1 });
    volume(-1); const memo = o.memory(first); voice(memo, 'piano', 1, { ring: 2 });
    put(fin, 'piano', low(E.set[0]), 32, 0, { ring: 3 }); put(fin, 'piano', low(E.set[0]) + 12, 32, -3, { ring: 3 }); hold(fin, 'contra', low(E.set[0]), 22, -7, { to: -5 }); [0, 1, 2, 3].forEach(i => hold(fin, i > 1 ? 'violin' : 'viola', E.on.filter(m => m > 54)[i], 20, -11 - i, { fi: .5, to: -4 }));
    const tones = E.on.filter(m => m >= 52); [0, 1, 2, 3, 4, 5, 6, 8].forEach((k, i) => tones[k] && put(fin, i > 5 ? 'vibes' : 'harp', tones[k], 24, -4 - i * .5, { late: .08 + i * .09, pan: 1 + i * .55, ring: 2.4 })); put(fin, 'winddown', 0, 60, -13, { late: .5 });
  },
  /* オルゴール：静かな夜。オルゴールの独奏に、ピアノと弦がそっと寄り添う */
  box(o) {
    const { as, put, hold, voice, glow, song, answer, strings, bass, broken, motif, weave, sweep, at, ch, fold, volume, pages, pg, size, A, B, C, Z, fin, mid, minor, D, many, tops, st, turn, side } = o, key = ch(0).key, fast = st < .145, rock = fast ? [0, 2, 3, 2] : [0, 2, 1, 3, 2, 3, 1, 2];
    volume(0); put(0, 'windup', 0, 40, -17); put(0, 'vibes', fold(key, 53), 30, -8); put(0, 'vibes', fold(key + 7, 53), 30, -10, { late: .05 }); hold(0, 'cello', fold(key + 7, 43), A, -21, { fi: 1.4, to: 5 }); hold(0, 'violin', fold(key, 79), A * .97, -26, { fi: 2, to: 6 });
    const gap = size[0] * 4, tick = [0, 0, 1, 1, 2, 2].map((g, i) => gap + g * gap + (i % 2 ? Math.round(gap * .375) : 0)); motif(tick, 1, .42, 12, 'box'); motif(tick, -7, .42);
    let first = null; for (let q = 0; q < many; q++) {
      const s0 = A + q * 64, end = q === many - 1, page = pg(q), line = song(page, s0, end, first); if (!first) first = line; glow(line, page);
      if (!q) { voice(line, 'box', 4, { up: 12, ring: 1.6 }); broken(s0, 64, 'box', rock, 2, -3, { lo: 60, hi: 79, acc: [0, 8], ring: 1.8, pan: 2.6 }); bass(s0, 64, [[0, 7.8, 0], [8, 7.8, -2]], -2, 'harp', false); strings(s0 + 32, 32, 3, -13, { to: 4, lo: 52, hi: 70 }); weave(page, s0, 64, { few: 6, v: -10, most: 1, grid: 2, only: n => n.band < 6 }); }
      else {
        voice(line, 'piano', 4); voice(line, 'box', -2, { up: 12, pan: 4 }); if (end) voice(line, 'violin', -5, { pan: 1.8 }); as('対旋律', () => o.sing2(answer(s0, 4, line, 45, 60), 'cello', -3)); strings(s0, 64, 3, -10, { lo: 50, hi: 69, to: 2 });
        bass(s0, 64, [[0, 15, 0]], -5); bass(s0, 64, [[0, 4, 0], [8, 4, -2]], -4, 'pizz', false); broken(s0, 64, 'harp', [0, 1, 2, 3, 4, 3, 2, 1], 2, -3, { lo: 48, hi: 79, n: 5, acc: [0, 8], ring: 1.6 }); weave(page, s0, 64, { few: 12, v: -8, most: 1, grid: 2 });
      }
    }
    const calm = (size[2] - 1) * 16, slow = o.wander(calm); voice(slow, 'vibes', 4, { ring: 2, pan: 3.3 }); voice(slow, minor ? 'clarinet' : 'flute', -3, { pan: 2.6 }); strings(B, calm, 3, -13, { lo: 57, hi: 74, to: 2, fi: .4 }); bass(B, calm, [[0, 15, 0]], -4, 'harp', false); broken(B, calm, 'piano', [0, 2, 3, 1], 4, -5, { lo: 52, hi: 74, ring: 2 }); weave(side, B, calm, { few: 5, v: -12, most: 1, grid: 2, back: true, max: 1, only: n => n.band < 6 });
    for (let b = 0; b * 16 < calm; b++) motif([0, 2, 4, 6, 8, 10].map(k => B + b * 16 + k), -7 + Math.min(3, b), .11 + .02 * b, 12, 'box', 3);
    o.climb(C - 16, 16, -15, 'harp'); const V = ch(C - 1); put(C - 16, 'swell', 0, 40, -13, { late: at(C) - at(C - 16) - 1.32, jit: 0 }); hold(C - 16, 'contra', fold(V.set[0], 28), 15.5, -14, { to: 9 }); strings(C - 16, 15, 4, -16, { lo: 50, hi: 74, to: 9 }); sweep(C - 5, 4.8, 'harp', 50, 91, 13, -9, 6);
    volume(1); turn.forEach(([a, b], p) => { if (b > a) weave(p, C + a, b - a, { every: true, v: -6, most: 4, max: 4 }); });
    for (let q = 0; q < tops; q++) {
      volume(q || tops === 1 ? 2 : .5); const s0 = C + q * 64, line = o.reprise(q, first);
      voice(line, 'violin', 4, { pan: 1.7 }); voice(line, 'piano', 3, { up: 12, pan: 3 }); voice(line, 'box', 2, { up: 12, pan: 4.2 }); if (q) voice(line, 'flute', -3, { up: 12, pan: 3.4 }); as('対旋律', () => o.sing2(answer(s0, 4, line, 43, 60), 'cello', 1)); strings(s0, 64, 4, -4, { lo: 50, hi: 74 });
      bass(s0, 64, [[0, 7.8, 0], [8, 7.8, -2]], -1); bass(s0, 64, [[0, 4, 0], [6, 2, -4], [8, 4, -2], [14, 2, -4]], -3, 'pizz'); broken(s0, 64, 'harp', [0, 1, 2, 3, 4, 5, 4, 3, 2, 1], fast ? 2 : 1, 0, { lo: 45, hi: 84, n: 6, acc: [0, 8], ring: 1.5 }); broken(s0, 64, 'piano', [0, 2, 1, 2], 2, -2, { lo: 50, hi: 70, acc: [0, 8] });
      motif([0, 8, 16, 24, 32, 40].map(k => s0 + k), 0, .15, 0, 'chime', 10); if (!q) put(s0, 'windup', 0, 40, -11); put(s0, 'gong', 0, 40, -12); put(s0 + 56, 'swell', 0, 30, -13, { late: at(s0 + 64) - at(s0 + 56) - 1.32, jit: 0 });
    }
    volume(0); const L = ch(Z), E = ch(fin), low = m => fold(m, 28); hold(Z, 'contra', low(L.set[0]), fin - Z, -3, { to: -9 }); strings(Z, fin - Z, 4, -7, { lo: 50, hi: 76, to: -9, fi: .02 }); put(Z, 'piano', low(L.set[0]) + 12, 24, 0, { ring: 2 }); sweep(Z, 5, 'harp', 48, 86, 9, -7, -5);
    motif([0, 1, 2, 3, 4, 5].map(i => Z + 2 + Math.round(i * (fin - Z - 2) / 6)), -5, .34); weave(pg(pages.length - 1), Z, fin - Z, { few: 6, v: -14, most: 1, grid: 2, max: 1 });
    const memo = o.memory(first); voice(memo, 'box', 3, { up: 12, ring: 2 }); [0, 1, 2, 3, 4].forEach(i => put(fin, 'box', E.on.filter(m => m > 59)[i], 24, -2 - i * .6, { late: i * .13, ring: 2 })); put(fin, 'box', fold(E.set[0], 84), 24, 0, { late: .95, ring: 2 });
    put(fin, 'piano', low(E.set[0]) + 12, 32, -4, { ring: 3 }); hold(fin, 'contra', low(E.set[0]), 20, -12, { to: -5 }); [0, 1, 2].forEach(i => hold(fin, i > 1 ? 'violin' : 'viola', E.on.filter(m => m > 52)[i], 18, -15 - i, { fi: .5, to: -4 })); put(fin, 'winddown', 0, 60, -17, { late: 1 });
  },
  /* シンセ：リズムのある曲。ドラムと低音が進み、寄り道で止まって、山場で全部が戻る */
  synth(o) {
    const { as, put, hold, voice, glow, song, answer, strings, bass, broken, motif, weave, sweep, at, ch, fold, volume, pages, pg, size, A, B, C, Z, fin, mid, minor, D, many, tops, bpm, turn, side } = o, key = ch(0).key, slowly = bpm < 86, quick = bpm > 118, both = (m, s, v, d = 3) => { m(s, v); };
    const kick = slowly ? [[0, 10], [0, 7, 10], [0, 3, 10], [0, 6, 10, 15]][D[2] % 4] : quick ? [0, 4, 8, 12] : [[0, 6, 10], [0, 8, 10], [0, 7, 8, 14], [0, 3, 8, 10]][D[2] % 4], snare = slowly ? [8] : [4, 12], run = slowly ? [[0, 5.5, 0], [6, 1.6, -3], [8, 1.6, -2], [10, 4, 0], [15, 1, -4]] : [[0, 2.6, 0], [3, 2.6, -2], [6, 1.6, -1], [8, 1.6, -1], [10, 2.6, 0], [14, 1.8, -2]];
    /* ドラム1小節。full=0 はすみのほうで刻むだけ、1 は軽く、2 は全部 */
    const beat = (s, full, v, fill = 0) => as('ドラム', () => {
      const k = (n, at, d, pan = 3, jit = .003) => put(s + at, 'kit', n, 1, v + d, { pan, jit, ring: .8 });
      for (const i of kick) if (!fill || i < 12) k(36, i, full > 1 ? 7 : 3 + (i ? -2 : 0)); if (!full) return; for (const i of snare) k(full > 1 ? 38 : 37, i, full > 1 ? 4 : -4, 3.2); if (full > 1) for (const i of snare) k(39, i, -2, 3.6);
      for (let i = 0; i < 16; i += slowly || full > 1 ? 1 : 2) k(i % 8 === 0 ? 44 : 42, i, (i % 4 === 0 ? -6 : i % 4 === 2 ? -4 : -11) - (full > 1 ? 0 : 3), 4.1); if (full > 1) { for (const i of [2, 6, 10, 14]) k(quick ? 46 : i === 14 ? 46 : 70, i, quick ? -7 : -6, 1.8); for (const i of [0, 4, 8, 12]) k(69, i, -9, 1.8); k(40, slowly ? 13 : 7, -10, 3.1); }
      if (fill) [12, 13, 14, 15].forEach((i, j) => k(j % 2 ? 40 : 38, i, -4 + j * 2, 2.4 + j * .5));
    });
    /* 1拍ごとに息をするように鳴る和音 (ドラムに合わせて音量が沈む) */
    const pump = (s0, len, v, { lo = 53, hi = 74, n = 4, name = 'pad' } = {}) => as('和音', () => { if (!o.backing) return; let prev = null; const w = 20 * Math.log10(Math.max(.03, o.under)); for (let i = 0; i < len; i += 4) { prev = o.voicing(ch(s0 + i), i % 8 ? prev : prev, n, lo, hi); prev.forEach((m, j) => put(s0 + i, name, m, 4.05, v + w, { fi: .17, cut: .3 + (i / 4 % 4) * .55, pan: [1.4, 4.6, 2.2, 3.8, 3][j], must: j < 3 ? 1 : 0, jit: 0 })); } });
    /* やまびこ：付点8分音符おくれて、小さく返ってくる */
    const delay = (line, name, v, x = {}) => { voice(line, name, v, x); [1, 2].forEach(k => voice(line.map(n => ({ ...n, s: n.s + 3 * k })).filter(n => n.s < Z + 8), name, v - 9 * k, { ...x, pan: k % 2 ? 1.2 : 4.8 })); };
    const keys = (s0, len, hit, v, name = 'epiano') => as('刻み', () => { if (!o.backing) return; let prev = null; for (let i = 0; i < len; i += 16) for (const [k, l] of hit) { prev = o.voicing(ch(s0 + i + k), prev, 4, 55, 76); prev.forEach((m, j) => put(s0 + i + k, name, m, l, v - (j === 0 ? 2 : 0), { pan: 2 + j * .5, late: j * .004, must: 0 })); } });
    volume(0); put(0, 'windup', 0, 40, -13); strings(0, A, 4, -15, { name: 'pad', lo: 50, hi: 74, to: 7, fi: 1.2 }); hold(0, 'sbass', fold(key, 28), A, -15, { fi: .8, to: 5 }); broken(A / 2, A / 2, 'plucky', [0, 2, 1, 3], 1, -19, { lo: 60, hi: 84, to: 9 }); put(A - 16, 'swell', 0, 20, -15, { late: at(A) - at(A - 16) - 1.32, jit: 0 });
    const gap = size[0] * 4, tick = [0, 0, 1, 1, 2, 2].map((g, i) => gap + g * gap + (i % 2 ? Math.round(gap * .375) : 0)); motif(tick, 1, .42); motif(tick, -3, .42, 0, 'epiano'); [3, 6].forEach(k => motif(tick.map(s => s + k), -6 - k, 0, 12));
    let first = null; for (let q = 0; q < many; q++) {
      const s0 = A + q * 64, end = q === many - 1, page = pg(q), line = song(page, s0, end, first); if (!first) first = line; glow(line, page);
      if (!q) { voice(line, 'epiano', 5, { ring: 1.4 }); voice(line, 'glassy', -4, { up: 12 }); strings(s0, 64, 4, -8, { name: 'pad', lo: 52, hi: 71, to: 2 }); bass(s0, 64, [[0, 7.8, 0], [8, 7.8, -1]], -5, 'sbass', false); broken(s0 + 32, 32, 'plucky', [0, 2, 1, 3], 2, -5, { lo: 60, hi: 79, to: 3 }); for (let b = 0; b < 4; b++) beat(s0 + b * 16, b > 1 ? 1 : 0, -2, 0); weave(page, s0, 64, { few: 7, v: -7, most: 1, grid: 2 }); }
      else { delay(line, 'lead', 3); voice(line, 'epiano', -1, { up: 12 }); pump(s0, 64, -5); keys(s0, 64, slowly ? [[0, 3], [6, 2], [12, 3]] : [[0, 2], [3, 2], [6, 3], [11, 2]], -5); bass(s0, 64, run, 0, 'sbass'); broken(s0, 64, 'plucky', [0, 2, 1, 3, 2, 1, 3, 2], 1, -5, { lo: 60, hi: 84, acc: [0, 3, 6, 8, 11, 14] }); for (let b = 0; b < 4; b++) beat(s0 + b * 16, 2, -3, b === 3); weave(page, s0, 64, { few: 18, v: -6, most: 2, grid: 1 }); if (q === 1) put(s0, 'crash', 0, 30, -4); }
    }
    const calm = (size[2] - 1) * 16, slow = o.wander(calm); put(B, 'crash', 0, 40, -8); delay(slow, 'glassy', 3, { up: 12 }); voice(slow, 'epiano', 1, { ring: 1.6 }); strings(B, calm, 4, -8, { name: 'pad', lo: 55, hi: 76, to: 3, fi: .3 }); bass(B, calm, [[0, 15, 0]], -4, 'sbass', false); weave(side, B, calm, { few: 6, v: -10, most: 1, grid: 2, back: true, max: 1, only: n => n.band < 6 });
    for (let b = 0; b * 16 < calm; b++) { motif([0, 2, 4, 6, 8, 10].map(k => B + b * 16 + k), -7 + Math.min(4, b * 2), .11 + .02 * b, 12, 'plucky', 3); as('ドラム', () => { for (let i = 2; i < 16; i += 4) put(B + b * 16 + i, 'kit', 70, 1, -12, { pan: 1.8 }); }); }
    o.climb(C - 16, 16, -10); as('ドラム', () => { [0, 4, 8, 10, 12, 13, 14, 15].forEach((k, i) => put(C - 16 + k, 'kit', 38, 1, -11 + i * 1.7, { pan: 3 })); [0, 4, 8, 12].forEach((k, i) => put(C - 16 + k, 'kit', 36, 1, -2 + i * 1.5)); }); put(C - 16, 'swell', 0, 40, -4, { late: at(C) - at(C - 16) - 1.32, jit: 0 });
    strings(C - 16, 15, 4, -12, { name: 'pad', lo: 55, hi: 79, to: 9 }); broken(C - 16, 15, 'plucky', [0, 1, 2, 3], 1, -12, { lo: 58, hi: 82, to: 9 }); hold(C - 16, 'sbass', fold(ch(C - 1).set[0], 30), 14, -8, { to: 8 });
    volume(2); turn.forEach(([a, b], p) => { if (b > a) weave(p, C + a, b - a, { every: true, v: -5, most: 5, max: 4 }); });
    for (let q = 0; q < tops; q++) {
      volume(q || tops === 1 ? 3 : 1.8); const s0 = C + q * 64, line = o.reprise(q, first), top = Math.max(...line.map(n => n.m));
      delay(line, 'lead', 5); voice(line, 'violin', 5, { up: top > 76 ? 0 : 12, pan: 1.7 }); voice(line, 'epiano', 1, { up: 12 }); as('対旋律', () => o.sing2(answer(s0, 4, line, 48, 64), 'cello', 0)); pump(s0, 64, -1, { n: 5, lo: 50, hi: 79 }); keys(s0, 64, slowly ? [[0, 3], [6, 2], [12, 3]] : [[0, 2], [3, 2], [6, 3], [11, 2]], -6); bass(s0, 64, run, 4, 'sbass');
      broken(s0, 64, 'plucky', [0, 2, 1, 3, 2, 4, 3, 1], 1, -1, { lo: 60, hi: 88, n: 5, acc: [0, 3, 6, 8, 11, 14] }); motif([0, 8, 16, 24, 32, 40].map(k => s0 + k), 1, .15, 12, 'glassy', 10); for (let b = 0; b < 4; b++) beat(s0 + b * 16, 2, 0, b === 3); put(s0, 'crash', 0, 40, 2); put(s0 + 56, 'swell', 0, 30, -8, { late: at(s0 + 64) - at(s0 + 56) - 1.32, jit: 0 });
    }
    volume(1); const L = ch(Z), E = ch(fin), low = m => fold(m, 28); put(Z, 'crash', 0, 50, 2); put(Z, 'kit', 36, 2, 8, { role: 'ドラム' }); hold(Z, 'sbass', low(L.set[0]), Math.min(20, fin - Z), 2, { to: -8 }); strings(Z, fin - Z, 5, -7, { name: 'pad', lo: 50, hi: 79, to: -7, fi: .02 }); broken(Z, Math.min(16, fin - Z), 'plucky', [0, 2, 1, 3], 2, -8, { lo: 60, hi: 84, to: -14 });
    const memo = o.memory(first); voice(memo, 'epiano', 3, { ring: 2 }); const last = [0, 1, 2, 3, 4, 5].map(i => Z + 2 + Math.round(i * (fin - Z - 2) / 6)); motif(last, -2, .34); motif(last.map(s => s + 3), -11, 0, 12); weave(pg(pages.length - 1), Z, fin - Z, { few: 8, v: -12, most: 1, grid: 2, max: 1 });
    hold(fin, 'sbass', low(E.set[0]), 18, -5, { to: -8 }); [0, 1, 2, 3].forEach(i => { hold(fin, 'pad', E.on.filter(m => m > 52)[i], 20, -12, { fi: .3, to: -6, pan: 1.5 + i }); put(fin, 'epiano', E.on.filter(m => m > 52)[i + 1], 24, -2 - i, { late: i * .07, ring: 2 }); }); put(fin, 'glassy', fold(E.set[0], 84), 20, -3, { late: .4, ring: 2 }); put(fin, 'winddown', 0, 60, -15, { late: .5 });
  },
  /* ゲーム機：昔のゲームの「冒険の始まり」。小太鼓が始めから終わりまで刻む行進曲。旋律・はもり・三角波の低音・雑音の太鼓だけで組み立てる */
  game(o) {
    const { as, put, voice, glow, song, answer, broken, motif, weave, sweep, ch, fold, volume, pages, pg, size, A, B, C, Z, fin, many, tops, turn, side, backing, under } = o, w = 20 * Math.log10(Math.max(.03, under)), J = { jit: 0, ring: .35 }, art = { long: .84, ring: .6 }, high = l => Math.max(...l.map(n => n.m)) > 76 ? 0 : 12;
    /* 太鼓の譜面。1文字が16分音符1つ (X=強く x=中くらい o=弱く)。[太鼓の番号, 1小節分, 強さ, 左右] */
    const bar = (...l) => l.flatMap(([n, line, v, pan]) => [...line].flatMap((c, i) => c === '.' ? [] : [[i, n, v + { X: 0, x: -4, o: -9 }[c], pan]]));
    const light = bar([36, 'X.......X.......', 2], [38, 'o.ooo.ooo.ooo.oo', 0]), steady = bar([36, 'X.......X.......', 4], [38, 'o.ooX.ooo.ooX.oo', 0], [46, '..x...x...x...x.', -8, 4]), full = bar([36, 'X...x...X...x...', 5], [38, 'o.ooX.oox.ooX.xo', 1], [46, '..X...X...X...X.', -8, 4], [42, 'x...x...x...x...', -8, 4]), roll = [[8, -7], [10, -7], [11, -7], [12, -2], [13, -6], [14, -1], [15, 0]];
    const beat = (s, notes, v, end) => as('ドラム', () => { for (const [i, n, d, pan] of notes) if (!end || i < 8) put(s + i, 'chip', n, 1, v + d, { pan, jit: 0 }); if (end) for (const [i, d] of roll) put(s + i, 'chip', 38, 1, v + d, { jit: 0 }); }), cym = (s, v) => as('ドラム', () => put(s, 'chip', 49, 1, v, { pan: 4, jit: 0 }));
    /* 低音「ズンチャ」。半小節ごとに [位置, 根っこから何半音上か (v は五度), 長さ, 強さ]。1オクターブ上の四角い波を小さく重ね、スマホでも聞こえるようにする */
    const walk = [[0, 0, 1.7], [4, 'v', 1.7, -1]], hop = [[0, 0, 1.7], [2, 12, 1.1, -5], [4, 'v', 1.7, -1], [6, 12, 1.1, -5]], drive = [0, 2, 4, 6].map(k => [k, 0, 1.6]);
    const low = (s0, len, step, v, body = -9) => as('低音', () => { if (backing) for (let i = 0; i < len; i += 8) { const h = ch(s0 + i), r = fold(h.bass, 33); for (const [k, up, l, d = 0] of step) if (k < len - i) { const m = up === 'v' ? fold(h.set[2], 33) : r + up; put(s0 + i + k, 'tri', m, l, v + w + d, J); put(s0 + i + k, 'sq50', m + 12, l, v + w + d + body, { ...J, must: 0 }); } } });
    /* 裏拍に短く入る和音と、細かく回り続ける和音 */
    const stab = (s0, len, v) => as('和音', () => { let prev = null; if (backing) for (let i = 2; i < len; i += 4) { prev = o.voicing(ch(s0 + i), prev, 3, 57, 76); prev.forEach((m, j) => put(s0 + i, 'sq50', m, .9, v + w, { ...J, pan: 1 + j * 2, must: j ? 0 : 1 })); } });
    const spin = (s0, len, step, v, x = {}) => broken(s0, len, 'sq25', step < 1 ? [0, 1, 2] : [0, 1, 2, 3, 2, 1], step, v, { lo: 60, hi: 84, n: step < 1 ? 3 : 4, acc: [0, 3, 6, 8, 11, 14], ring: .3, pan: 1, ...x });
    /* 旋律と、3つ遅れて小さく返るやまびこ。はもりは、旋律のすぐ下の和音の音 */
    const lead = (line, name, v, x = {}, end = Z) => { voice(line, name, v, { ...art, ...x }); voice(line.map(n => ({ ...n, s: n.s + 3 })).filter(n => n.s < end), 'sq12', v - 9, { ...art, ...x, pan: 5 }); };
    const below = (line, name, v, up) => voice(line.map(n => ({ ...n, m: ch(n.s).on.filter(m => m < n.m - 2).pop() })), name, v, { ...art, up, pan: 1 });
    /* 旋律がのびている間の合いの手。和音の音を、駆け上がるか、駆け下りる */
    const reply = (line, v, up) => as('刻み', () => line.forEach((n, i) => { const s = n.s + n.len - 4, l = ch(s).on.filter(m => m > n.m + up + 2).slice(0, 4); if (n.len < 6 || l.length < 4 || s > Z - 4) return; (i % 2 ? l.reverse() : l).forEach((m, j) => put(s + j, 'sq12', m, .9, v + j * .8, { ...J, pan: 5, must: 0 })); }));
    /* 全員でそろえて鳴らす和音 */
    const tutti = (s, len, v, to = 0) => { const h = ch(s), x = { jit: 0, ring: .6, to }; as('和音', () => h.on.filter(m => m > 58 && h.set.indexOf(m % 12) < 3).slice(0, 4).forEach((m, j) => put(s, j > 2 ? 'sq25' : 'sq50', m, len, v - 2, { ...x, pan: [1, 2, 4, 5][j] }))); as('低音', () => put(s, 'tri', fold(h.bass, 33), len, v + 6, x)); as('ドラム', () => put(s, 'chip', 36, 1, v + 7, { jit: 0 })); };
    const snare = (s, v) => as('ドラム', () => put(s, 'chip', 38, 1, v, { jit: 0 })), zip = (s, m, v, pan = 3) => put(s, 'zip', m, 2, v, { jit: 0, pan });

    /* 1. 始まり：太鼓の転がしと、時刻の6つの数字のファンファーレ */
    const call = size[0] === 1 ? [4, 6, 8, 10, 12, 14] : [8, 11, 12, 16, 22, 24].map(k => k * size[0] / 2); volume(0); cym(0, -2); tutti(0, 2, -3); sweep(0, 4, 'sq12', 60, 98, 9, -8, 4);
    for (let i = 2; i < call[0]; i++) snare(i, -15 + 9 * i / call[0]); call.forEach((s, i) => tutti(s, Math.min(6, (call[i + 1] ?? s + 5) - s) * .8, -5)); motif(call, 5, .42, 12, 'pulse', 2.6); motif(call, -2, .42, 0, 'sq25', 2.6); beat(A - 16, [], -3, true);
    /* 2. 歌：2回目からは、はもりと細かい和音が加わる */
    let first = null; for (let q = 0; q < many; q++) {
      const s0 = A + q * 64, end = q === many - 1, page = pg(q), line = song(page, s0, end, first), up = high(line); if (!first) first = line; glow(line, page); volume(end ? 1 : 0); if (!q) cym(s0, -4);
      lead(line, 'pulse', 5, { up }); if (q) below(line, 'sq50', 0, up); reply(line, 0, up); low(s0, 64, q ? hop : walk, 0); stab(s0, 64, q ? -1 : -4); if (q) { spin(s0, 64, 1, -2); zip(s0 - 2, 72, -3, 2); }
      for (let b = 0; b < 4; b++) beat(s0 + b * 16, steady, -3, b === 3); weave(page, s0, 64, { few: q ? 16 : 9, v: -5, most: q ? 2 : 1, grid: q ? 1 : 2 });
    }
    /* 3. 寄り道：太鼓は軽くなり、絵を逆から読んだ旋律が歌う。最後の小節で一気に駆け上がり、一瞬止まる */
    volume(0); const calm = (size[2] - 1) * 16, slow = o.wander(calm), hi = high(slow); lead(slow, 'sq50', 5, { long: .9, ring: .8, up: hi }, B + calm); reply(slow, -1, hi); low(B, calm, walk, -2); stab(B, calm, -6);
    for (let b = 0; b * 16 < calm; b++) { beat(B + b * 16, light, -4); motif([0, 2, 4, 6, 8, 10].map(k => B + b * 16 + k), -7 + Math.min(3, b), .11 + .02 * b, 12, 'sq12', 1.4); } weave(side, B, calm, { few: 8, v: -7, most: 1, grid: 2, back: true, max: 1 });
    o.climb(C - 16, 14.5, -8); low(C - 16, 14, drive, -2); for (let i = 0; i < 14; i += i < 8 ? 2 : 1) snare(C - 16 + i, -11 + i * .8); as('ドラム', () => { for (const i of [0, 4, 8, 12]) put(C - 16 + i, 'chip', 36, 1, i / 4, { jit: 0 }); }); spin(C - 8, 6, .5, -5, { to: 8 }); zip(C - 2, 70, 2);
    /* 4. 山場：転調して、全員で。絵の音符は全部が光り、同じ瞬間に重なる中では目立つものが鳴る */
    turn.forEach(([a, b], p) => { if (b > a) weave(p, C + a, b - a, { every: true, v: -4.5, most: 5, max: 2 }); });
    for (let q = 0; q < tops; q++) {
      volume(q || tops === 1 ? 3 : 2); const s0 = C + q * 64, line = o.reprise(q, first), up = high(line); cym(s0, 1);
      lead(line, 'pulse', 6, { up }); voice(line, 'sq50', 0, { ...art, up: up - 12, pan: 2 }); below(line, 'sq25', 1, up); if (q % 2 || q === tops - 1) as('対旋律', () => o.sing2(answer(s0, 4, line, 50, 66), 'sq50', 1, { pan: 5 })); reply(line, 2, up);
      low(s0, 64, hop, 2, -7); stab(s0, 64, 1); spin(s0, 56, 1, 1, { n: 5, hi: 88 }); spin(s0 + 56, 8, .5, 1, { hi: 88 }); if (q) zip(s0 - 2, 72, 0, 2); motif([0, 8, 16, 24, 32, 40].map(k => s0 + k), 0, .15, 12, 'sq25', 2); for (let b = 0; b < 4; b++) beat(s0 + b * 16, full, -1, b === 3);
    }
    /* 5. 終わり：速さを落とさず、時刻のファンファーレから、「ジャン・ジャン・ジャーン」とそろって決める */
    volume(2); cym(Z, 1); tutti(Z, 3, -3); low(Z, fin - Z, hop, 1); stab(Z, fin - Z, -1); for (let s = Z; s < fin; s += 16) beat(s, full, -2, s + 16 >= fin); const run = [4, 6, 8, 10, 12, 14].map(k => Z + k); motif(run, 5, .34, 12, 'pulse', 1.6); motif(run, -1, .34, 0, 'sq25', 1.6);
    const memo = o.memory(first).filter(n => n.s > run[5]); if (memo.length) lead(memo, 'pulse', 6, { up: high(memo) }); weave(pg(pages.length - 1), Z, fin - Z, { few: 10, v: -10, most: 1, grid: 2, max: 1 });
    const E = ch(fin), end = fin + 8; for (const s of [fin, fin + 4, end]) { const len = s === end ? 12 : 2.8, to = s === end ? -14 : 0; tutti(s, len, s === end ? 0 : -2, to); snare(s, 0); as('旋律', () => put(s, 'pulse', fold(E.set[0], 79), len, 5, { jit: 0, ring: .6, to })); } cym(end, 2);
    as('刻み', () => E.on.filter(m => m > 59 && E.set.indexOf(m % 12) < 3).slice(0, 10).forEach((m, i) => put(end, 'sq12', m, 1.4, -5, { ...J, late: .1 + i * .045, pan: 1 + i * .4, must: 0 })));
  }
};
})(typeof window === 'undefined' ? globalThis : window);
