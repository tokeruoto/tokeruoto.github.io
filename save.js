/* 録画・MP3・端末への保存。どれも機器の中だけで作り、外には送らない */
(function (root) {
const MO = root.MO = root.MO || {};
const KINDS = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.64001F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

/* 動画は、画面の中だけで再生する。全画面に切り替わってしまう機器 (MO.whole) では、すぐ戻して、以後は再生しない */
MO.inline = v => { v.playsInline = true; v.addEventListener('webkitbeginfullscreen', () => { MO.whole = true; v.pause(); if (v.webkitExitFullscreen) v.webkitExitFullscreen(); }); return v; };

/* 演奏しながら録画する。動画にする絵は、毎コマ frame() で渡す */
MO.Film = class {
  static kind() { return root.MediaRecorder && HTMLCanvasElement.prototype.captureStream ? KINDS.find(k => MediaRecorder.isTypeSupported(k)) || '' : ''; }
  constructor(player, w, h, first) {
    const c = this.c = document.createElement('canvas'), { ctx } = player; c.width = w; c.height = h; c.className = 'film'; this.x = c.getContext('2d'); this.x.fillStyle = '#fff'; this.x.fillRect(0, 0, w, h);
    // 映像は耳に届く時刻に合わせて描いているので、録音も同じだけ遅らせて、ずれをなくす
    this.player = player; this.late = ctx.createDelay(.5); this.late.delayTime.value = this.lag = MO.lag(ctx); this.ear = ctx.createMediaStreamDestination(); this.late.connect(this.ear); this.frame(first);
    const s = this.s = c.captureStream(30); s.addTrack(this.ear.stream.getAudioTracks()[0]); this.kind = MO.Film.kind(); this.parts = []; this.rec = new MediaRecorder(s, { mimeType: this.kind, videoBitsPerSecond: 6e6, audioBitsPerSecond: 192e3 }); this.rec.ondataavailable = e => e.data.size && this.parts.push(e.data); this.rec.start(1000);
    document.body.append(c); player.last.connect(this.late);
    // 動画を再生している間は、多くのスマホで画面が自動で消えない。録画中の映像を、目に見えない大きさで再生しておく (音は聞こえない大きさ。音量を変えられないiPhoneでは消音)
    const v = this.v = MO.inline(document.createElement('video')); v.className = 'film'; v.volume = .001; v.muted = v.volume > .5; v.srcObject = s; document.body.append(v); if (!MO.whole) v.play().catch(() => { });
  }
  frame(src) { const { c, x, player: { ctx } } = this, d = MO.lag(ctx); if (Math.abs(d - this.lag) > .008) { this.lag = d; this.late.delayTime.setTargetAtTime(d, ctx.currentTime, .3); } const k = Math.min(c.width / src.width, c.height / src.height), w = src.width * k, h = src.height * k; x.drawImage(src, (c.width - w) / 2, (c.height - h) / 2, w, h); }
  /* 録画を終える。done=最後まで録れたか */
  stop(done) { return new Promise(r => { const end = () => { this.player.last.disconnect(this.late); this.s.getTracks().forEach(t => t.stop()); this.v.srcObject = null; this.v.remove(); this.c.remove(); this.c.width = this.c.height = 0; r(done && this.parts.length ? new Blob(this.parts, { type: this.kind.split(';')[0] }) : null); }; if (this.rec.state === 'inactive') { done = false; return end(); } this.rec.onstop = end; this.rec.stop(); }); }   // 機器の都合で先に止まっていたら、途中までの録画は渡さない
};
/* 録画の長さ (秒)。読めないときは 0。後ろが切れた録画を渡す機器 (iOS 26.0〜26.1) があるので、確かめるのに使う */
MO.span = blob => new Promise(r => { const v = document.createElement('video'), u = URL.createObjectURL(blob), end = () => { clearTimeout(w); const d = v.duration; v.onloadedmetadata = v.onerror = null; v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); r(isFinite(d) ? d : 0); }, w = setTimeout(end, 4000); v.muted = true; v.preload = 'metadata'; v.onloadedmetadata = v.onerror = end; v.src = u; });

const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(Error('load')); }; document.head.append(s); });
/* 音声データをMP3にする。変換の部品 (lamejs) は、使うときに初めて読み込む */
MO.mp3 = async function (audio, step = () => { }) {
  if (!root.lamejs) await script('https://cdnjs.cloudflare.com/ajax/libs/lamejs/1.2.1/lame.min.js');
  const N = 1152 * 8, enc = new root.lamejs.Mp3Encoder(2, audio.sampleRate, 192), out = [], ch = [0, 1].map(i => audio.getChannelData(i)), n = audio.length, cut = (a, i) => { const m = Math.min(N, n - i), o = new Int16Array(m); for (let j = 0; j < m; j++) o[j] = Math.max(-1, Math.min(1, a[i + j])) * 32767; return o; }; let rest = performance.now();
  for (let i = 0; i < n; i += N) { const b = enc.encodeBuffer(cut(ch[0], i), cut(ch[1], i)); if (b.length) out.push(b); if (performance.now() - rest > 40) { step(i / n); await new Promise(r => setTimeout(r)); rest = performance.now(); } }
  const b = enc.flush(); if (b.length) out.push(b); return new Blob(out, { type: 'audio/mpeg' });
};

/* どこで開いているか。inApp=Androidの、ほかのアプリの中 (LINEやXなど)。そこでは、保存も共有もできない */
const UA = navigator.userAgent, local = root.location.protocol === 'file:'; MO.apple = /iPhone|iPad/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
MO.inApp = /; wv\)|Version\/4\.0 Chrome\//.test(UA) || !!navigator.userAgentData?.brands?.some(b => /WebView/.test(b.brand)); MO.alone = !local && !root.claude && root.top === root;   // alone=ホームページとして、じかに開いている
/* ホームページとして開いたときの保存。share は、共有の画面 (LINEやXに送る、iPhoneなら写真に入れる) を開く */
const web = {
  async save({ filename, data }) { const a = document.createElement('a'), u = URL.createObjectURL(data); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); return { status: 'saved' }; },
  parcel(filename, data) { const file = new File([data], filename, { type: data.type }); try { return matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] }) ? file : null; } catch (e) { return null; } }
};
/* 保存の窓口。使えない場所 (Androidの、ほかのアプリの中。iPhoneで、共有の画面がない所) で開いているときは null */
let door = null;
MO.door = () => door ||= MO.alone ? Promise.resolve(MO.inApp || (MO.apple && !navigator.canShare) ? null : web) : local ? Promise.resolve({ save: async f => { (root.__saved ||= []).push(f); return { status: 'saved' }; } }) : Promise.race([ask(), new Promise(r => setTimeout(r, 15000, null))]);   // 手元の試験では、渡されたものを覚えておくだけ
/* Claudeの中で開いたとき。返事が遅れて届いたら、そこで保存のボタンを出す (MO.opened) */
const ask = async () => { try { const d = await root.claude?.use?.('downloads'); if (d) { door = Promise.resolve(d); MO.opened?.(); } return d || null; } catch (e) { return null; } };
const SAY = { declined: '保存をやめました', rate_limited: '少し待ってから、もう一度押してください', too_large: 'ファイルが大きすぎて保存できませんでした', host_unavailable: 'ここでは保存できません。ブラウザで開くと、保存できます' };
MO.keep = async function (filename, data) { const d = await MO.door(); if (!d) return SAY.host_unavailable; try { await d.save({ filename, data }); return d !== web ? '保存しました' : /webm/.test(data.type) ? '「ダウンロード」に保存します。SNSによっては、送れない形の動画です' : '「ダウンロード」に保存します'; } catch (e) { return SAY[e && e.code] || 'いまは保存できません。ブラウザで開くと保存できることがあります'; } };
})(window);
