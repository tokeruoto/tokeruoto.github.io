/* 録画を、SNSや写真アプリで扱えるMP4に組み直す。機器の中だけで行う */
(function (root) {
const MO = root.MO = root.MO || {};
/* 録画を、ふつうのMP4に組み直す。録画したままのMP4は、細切れをつないだ形で、長さが書かれていない。そのため、SNSに断られたり、写真アプリで途中から切れたりする。
   映像と音の中身には触れず、目次 (どのコマが、どこに、何秒あるか) だけを作り直して、先頭に置く。細切れでないものや、読めない形のものは、そのまま返す */
MO.mend = async function (blob) {
  const at = async (i, n) => new DataView(await blob.slice(i, i + n).arrayBuffer()), word = (v, i) => String.fromCharCode(...[0, 1, 2, 3].map(k => v.getUint8(i + k))), top = [];
  for (let i = 0; i + 8 <= blob.size;) { const v = await at(i, 16); let n = v.getUint32(0), h = 8; if (n === 1) { n = Number(v.getBigUint64(8)); h = 16; } else if (!n) n = blob.size - i; if (n < h) return blob; top.push({ t: word(v, 4), a: i, b: i + h, z: Math.min(blob.size, i + n) }); i += n; }
  if (!top.some(x => x.t === 'moof')) return blob;
  /* 箱の中の箱を、順に読む。v=箱の中身、a=始まり、b=中身の始まり、z=終わり */
  const kids = (v, i = 0, z = v.byteLength) => { const r = []; while (i + 8 <= z) { const n = v.getUint32(i); if (n < 8) throw Error('box'); r.push({ t: word(v, i + 4), a: i, b: i + 8, z: i + n }); i += n; } return r; }, one = (l, t) => { const x = l.find(x => x.t === t); if (!x) throw Error(t); return x; };
  const m = top.find(x => x.t === 'moov'), M = await at(m.a, m.z - m.a), in1 = kids(M, 8), bytes = x => new Uint8Array(M.buffer.slice(x.a, x.z)), long = (x, w) => M.getUint8(x.b) ? x.b + w[1] : x.b + w[0], tracks = new Map(), base = new Map(); let total = 0;
  const mvhd = one(in1, 'mvhd'), rate = M.getUint32(long(mvhd, [12, 20]));
  /* 始まりをずらす印。rest=始まる前に待つ時間 (秒)、skip=頭の、切り取って鳴らさない部分 (AACの音の頭には、無音が入る) */
  const edits = x => { let rest = 0, skip = 0; if (x) { const e = one(kids(M, x.b, x.z), 'elst'), w = M.getUint8(e.b) ? 20 : 12; for (let i = 0, j = e.b + 8; i < M.getUint32(e.b + 4); i++, j += w) { const t = w > 12 ? Number(M.getBigInt64(j + 8)) : M.getInt32(j + 4); if (t >= 0) { skip = t; break; } rest += (w > 12 ? Number(M.getBigUint64(j)) : M.getUint32(j)) / rate; } } return { rest, skip }; };
  for (const x of in1.filter(x => x.t === 'mvex')) for (const t of kids(M, x.b, x.z)) if (t.t === 'trex') base.set(M.getUint32(t.b + 4), { d: M.getUint32(t.b + 12), n: M.getUint32(t.b + 16), f: M.getUint32(t.b + 20) });
  for (const x of in1.filter(x => x.t === 'trak')) { const k = kids(M, x.b, x.z), tk = one(k, 'tkhd'), md = one(k, 'mdia'), k2 = kids(M, md.b, md.z), mh = one(k2, 'mdhd'), mi = one(k2, 'minf'), k3 = kids(M, mi.b, mi.z), sb = one(k3, 'stbl'); tracks.set(M.getUint32(long(tk, [12, 20])), { tk, k2, mh, k3, sd: one(kids(M, sb.b, sb.z), 'stsd'), rate: M.getUint32(long(mh, [12, 20])), video: word(M, one(k2, 'hdlr').b + 8) === 'vide', s: [], c: [], from: null, sum: 0, end: 0, ...edits(k.find(x => x.t === 'edts')) }); }
  /* 細切れごとに、1コマずつの長さ・大きさ・場所を集める */
  const data = []; for (const x of top) if (x.t === 'mdat') { data.push({ ...x, p: total }); total += x.z - x.b; }
  for (const x of top.filter(x => x.t === 'moof')) {
    const V = await at(x.a, x.z - x.a); let next = x.a;
    for (const f of kids(V, 8).filter(f => f.t === 'traf')) {
      const k = kids(V, f.b, f.z), h = one(k, 'tfhd'), hf = V.getUint32(h.b), T = tracks.get(V.getUint32(h.b + 4)), D = { ...base.get(V.getUint32(h.b + 4)) }; if (!T) throw Error('track'); let i = h.b + 8, from = hf & 0x20000 ? x.a : next; if (hf & 1) { from = Number(V.getBigUint64(i)); i += 8; } if (hf & 2) i += 4; if (hf & 8) { D.d = V.getUint32(i); i += 4; } if (hf & 16) { D.n = V.getUint32(i); i += 4; } if (hf & 32) D.f = V.getUint32(i);
      const td = k.find(q => q.t === 'tfdt'), t = td ? V.getUint8(td.b) ? Number(V.getBigUint64(td.b + 4)) : V.getUint32(td.b + 4) : (T.from || 0) + T.sum; while (T.c.length && T.c[T.c.length - 1].at >= t) for (let n = T.c.pop().n; n--;) T.sum -= T.s.pop().d;   // 同じ一片が2回書いてあるときは、あとのほうを使う
      T.from ??= t; { const gap = t - T.from - T.sum, last = T.s[T.s.length - 1]; if (last && gap && (T.video || Math.abs(gap) > last.d) && last.d + gap > 0) { last.d += gap; T.sum += gap; } }   // 細切れの最後のコマは、長さが仮の値なので、次の細切れの始まりに合わせる
      let pos = from; const zero = T.sum; for (const r of k.filter(q => q.t === 'trun')) {
        const rf = V.getUint32(r.b), n = V.getUint32(r.b + 4); let j = r.b + 8; if (rf & 1) { pos = from + V.getInt32(j); j += 4; } let first = null; if (rf & 4) { first = V.getUint32(j); j += 4; } const box = data.find(d => pos >= d.b && pos < d.z), c = { o: box ? box.p + pos - box.b : 0, n: 0, at: t + T.sum - zero };   // 中身のない目次は、数えない (最後の一片の目次を、2回書く機器がある)
        for (let q = 0; q < n; q++) { let { d, n: size, f: flag } = D, off = 0; if (rf & 0x100) { d = V.getUint32(j); j += 4; } if (rf & 0x200) { size = V.getUint32(j); j += 4; } if (rf & 0x400) { flag = V.getUint32(j); j += 4; } else if (!q && first !== null) flag = first; if (rf & 0x800) { off = V.getInt32(j); j += 4; } pos += size; if (!box || pos > box.z) continue; c.n++; T.s.push({ d, size, off, key: !(flag & 0x10000) }); T.sum += d; } if (c.n) T.c.push(c);
      } next = pos;
    }
  }
  /* 目次を書く */
  const cat = l => { const r = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { r.set(x, i); i += x.length; } return r; }, ints = l => { const v = new DataView(new ArrayBuffer(l.length * 4)); l.forEach((x, i) => v.setUint32(i * 4, x >>> 0)); return new Uint8Array(v.buffer); }, box = (t, ...l) => { const c = cat(l); return cat([ints([c.length + 8]), Uint8Array.from(t, c => c.charCodeAt(0)), c]); };
  const runs = l => { const r = []; for (const x of l) { const e = r[r.length - 1]; if (e && e[1] === x) e[0]++; else r.push([1, x]); } return r; }, put = (x, w, v) => { const b = bytes(x), d = new DataView(b.buffer), i = b[8] ? w[1] : w[0]; b[8] ? d.setBigUint64(8 + i, BigInt(v)) : d.setUint32(8 + i, v); return b; };
  const live = [...tracks.values()].filter(T => T.s.length); if (!live.length) return blob; for (const T of live) { const from = T.from || 0; let x = 0; for (const s of T.s) T.end = Math.max(T.end, (x += s.d) + s.off); T.late = T.rest + Math.max(0, from - T.skip) / T.rate; T.trim = Math.max(0, T.skip - from); } const t0 = Math.min(...live.map(T => T.late)), wait = T => Math.round((T.late - t0) * rate), span = T => Math.round((Math.max(T.end, T.sum) - T.trim) / T.rate * rate), whole = Math.max(...live.map(T => wait(T) + span(T)));
  const head = shift => box('moov', put(mvhd, [16, 24], whole), ...live.map(T => {
    const steps = runs(T.s.map(s => s.d)), offs = T.s.some(s => s.off) ? runs(T.s.map(s => s.off)) : null, keys = T.s.map((s, i) => s.key ? i + 1 : 0).filter(Boolean), group = []; T.c.forEach((c, i) => { if (!i || T.c[i - 1].n !== c.n) group.push(i + 1, c.n, 1); });
    const stbl = box('stbl', bytes(T.sd), box('stts', ints([0, steps.length, ...steps.flat()])), ...(offs ? [box('ctts', ints([T.s.some(s => s.off < 0) ? 1 << 24 : 0, offs.length, ...offs.flat()]))] : []), ...(T.video && keys.length < T.s.length ? [box('stss', ints([0, keys.length, ...keys]))] : []), box('stsc', ints([0, group.length / 3, ...group])), box('stsz', ints([0, 0, T.s.length, ...T.s.map(s => s.size)])),
      box('stco', ints([0, T.c.length, ...T.c.map(c => shift + c.o)])));
    return box('trak', put(T.tk, [20, 28], wait(T) + span(T)), ...(wait(T) || T.trim ? [box('edts', box('elst', ints([0, wait(T) ? 2 : 1, ...(wait(T) ? [wait(T), -1, 65536] : []), span(T), T.trim, 65536])))] : []), box('mdia', put(T.mh, [16, 24], T.sum), ...T.k2.filter(x => !/mdhd|minf/.test(x.t)).map(bytes), box('minf', ...T.k3.filter(x => x.t !== 'stbl').map(bytes), stbl)));
  }));
  const ftyp = box('ftyp', Uint8Array.from('isom\0\0\x02\0isomiso2avc1mp41', c => c.charCodeAt(0))), size = ftyp.length + head(0).length + 8; if (size + total > 4e9) return blob;
  return new Blob([ftyp, head(size), ints([total + 8]), Uint8Array.from('mdat', c => c.charCodeAt(0)), ...data.map(d => blob.slice(d.b, d.z))], { type: 'video/mp4' });
};
/* 組み直した録画が、きちんと読めて、曲の長さ (secs) に足りているときだけ使う。だめなら、録画したままのものを渡す */
MO.tidy = async function (raw, secs) { if (!raw) return raw; try { const b = await MO.mend(raw); if (b === raw) return raw; const d = await MO.span(b); return d && (d > secs - 1.5 || d > await MO.span(raw) - .5) ? b : raw; } catch (e) { console.warn('mend', e); return raw; } };
})(window);
