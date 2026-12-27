/* 作った曲の棚。この機器の、このブラウザの中だけにしまい、外には送らない。しまえない場所 (シークレットモードなど) では、画面を閉じるまでのあいだだけ覚えておく。
   1曲は2つに分けて置く。cards=棚に並べる札 (小さな絵と日時)、songs=演奏し直すのに要るもの全部 */
(function (root) {
const MO = root.MO = root.MO || {}, near = { songs: new Map(), cards: new Map() }; let door = null;
const open = () => door ||= new Promise(r => { try {
  const q = indexedDB.open('mieruoto', 1); q.onupgradeneeded = () => { for (const k of ['songs', 'cards']) q.result.createObjectStore(k, { keyPath: 'id' }); };
  q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); door = null; }; r(q.result); }; q.onerror = q.onblocked = () => r(null); setTimeout(() => r(null), 4000);
} catch (e) { r(null); } });
/* まとめて1回の読み書き。途中で失敗したら、何も書かれない */
const ask = async (mode, f) => { const d = await open(); if (!d) throw Error('no shelf'); return new Promise((ok, no) => { const t = d.transaction(['songs', 'cards'], mode), q = f(t.objectStore('songs'), t.objectStore('cards')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || Error('shelf')); }); };
/* 絵は、数の列に直してしまう (シークレットモードのSafariなど、画像のままではしまえない所があるため) */
const flat = async b => b && { type: b.type, data: await b.arrayBuffer() }, image = b => b && b.data ? new Blob([b.data], { type: b.type }) : b, arts = async (l, f) => Promise.all(l.map(async s => ({ ...s, art: await f(s.art) })));
/* 機器の空きが少なくなっても、ブラウザに勝手に消されにくくする。ホームページのときだけ。Firefoxは確認の窓が出てしまうので、頼まない */
const hold = () => { if (MO.alone && !/Firefox/.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => { }); };
MO.shelf = {
  /* しまう。返すのは、閉じても残るか */
  async put(song, card) { try { const a = { ...song, sheets: await arts(song.sheets, flat) }, b = { ...card, img: await flat(card.img) }; await ask('readwrite', (s, c) => { s.put(a); c.put(b); }); near.songs.delete(song.id); near.cards.delete(card.id); hold(); return true; } catch (e) { console.warn('shelf', e); near.songs.set(song.id, song); near.cards.set(card.id, card); return false; } },
  /* 札の一覧。新しい順 */
  async list() { const a = await ask('readonly', (s, c) => c.getAll()).catch(() => []); return [...near.cards.values(), ...a.map(c => ({ ...c, img: image(c.img) }))].sort((p, q) => q.id - p.id); },
  async get(id) { if (near.songs.has(id)) return near.songs.get(id); const s = await ask('readonly', s => s.get(id)).catch(() => null); return s ? { ...s, sheets: await arts(s.sheets, image) } : null; },
  async drop(id) { near.songs.delete(id); near.cards.delete(id); await ask('readwrite', (s, c) => { s.delete(id); c.delete(id); }).catch(() => { }); }
};
})(typeof window === 'undefined' ? globalThis : window);
