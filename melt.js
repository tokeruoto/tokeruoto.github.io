/* 溶けるエフェクト。溶けている間は紙が夜になり、色は光として描く。
   1) 絵は WebGL2 で「輪郭が光る → ゆるむ → にじむ → 垂れる → なくなる」。輪郭からは光の粒も舞う
   2) 輪郭からふくらんだしずくが糸を引いて落ち、弾んで戻り、五線に着地して音符になる */
(function (root) {
const MO = root.MO = root.MO || {};
const { clamp, ease } = MO;

const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D art, map, edg; uniform float t, time, far, photo, nr, rich, dense; uniform vec2 size, touch;
${MO.LUMI}
float hs(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
float prog(vec2 u){ return (t-texture(map,u).r)/.2; }
// 絵の具の厚み。0 より下は、もう絵の具が無い所
float thick(vec2 u){
  float p=prog(u); vec2 q=u*size;
  float n=ns(vec2(q.x/12.,q.y/30.-time*.55))*.6+ns(q/7.+vec2(7.,-time*.3))*.4;
  return 1.-p+(n-.5)*1.3*smoothstep(-.1,.7,p);
}
void main(){
  vec2 q=uv*size, dv=q-touch; float d=length(dv), R=far*pow(t/.62,1.176), k=(d-R);
  float env=exp(-k*k/1500.)*smoothstep(0.,.05,t)*(1.-.55*min(1.,R/far)), wave=sin(k/6.5)*env;   // 触れた所から広がる波紋
  vec2 dir=dv/max(d,1.);
  float p=prog(uv), soft=smoothstep(-.45,1.05,p), nt=smoothstep(nr+9.,nr-9.,d);                  // nt: ここが夜かどうか
  float run=ns(vec2(q.x/9.,2.))*ns(vec2(q.x/31.,5.));
  float drip=soft*soft*(10.+165.*run);                                   // 垂れる長さは縦の筋ごとに違う
  float sway=(ns(q/30.+vec2(0.,-time*.7))-.5)*soft*20.;
  vec2 s=uv-(vec2(sway,drip)+dir*wave*6.)/size; vec4 c=vec4(0.);
  float jit=hs(floor(q*2.)+.5);
  for(int i=0;i<8;i++) c+=texture(art,s-vec2(0.,(float(i)+jit)*soft*5./size.y)); c*=.125;   // 縦に流れるにじみ
  float h=thick(uv), e=1.8; vec2 px=e/size;
  vec2 g=vec2(thick(uv+vec2(px.x,0.))-thick(uv-vec2(px.x,0.)),thick(uv+vec2(0.,px.y))-thick(uv-vec2(0.,px.y)))*.5;
  float wet=smoothstep(-.4,.3,p), body=smoothstep(0.,.08,h);
  float rim=(1.-smoothstep(.03,.4,h))*wet;                               // 縁。昼は色がたまり、夜はいちばん明るく光る
  vec3 n=normalize(vec3(-g*9.-dir*cos(k/6.5)*env*.5,1.));
  float shine=pow(max(0.,dot(n,normalize(vec3(-.42,-.6,.72)))),30.)*wet*.6+max(0.,cos(k/6.5))*env*.3;
  float edge=texture(map,uv).g, trace=edge*exp(-sq((p+.5)/.26));     // 溶ける直前、輪郭に火がつく
  vec3 P=c.rgb/max(c.a,.003); P=mix(P,mix(lumi(P),P*.96,photo),nt);
  float hot=smoothstep(-.7,.3,p)*nt;
  float mx=max(P.r,max(P.g,P.b)), up=min(1.+hot*(.3+1.6*rim),mix(1.6,min(1./max(mx,.35),mix(3.,1.+.18+.5*rim,photo)),hot));            // 白く飛ばないよう、いちばん明るい色が1に届く所で止める
  vec3 col=P*(1.-.34*rim*(1.-nt))*(1.-.16*edge*wet*(1.-nt))*(1.+.12*wave)*up+vec3(1.,.95,.86)*rim*rim*hot*.5;
  vec4 b=vec4((col+shine)*c.a*body,c.a*body);
  vec3 li=vec3(0.);
  if(nt>0.){
    float act=smoothstep(-1.3,-.35,p)*(1.-smoothstep(.45,1.65,p));       // 輪郭から広がる光。遠くほど遅れて届く
    vec4 e0=textureLod(edg,uv,.8); vec3 ec=e0.rgb/max(e0.a,.02);
    li=dense*(textureLod(edg,uv,2.2).rgb*.7+textureLod(edg,uv,3.6).rgb*1.05+rich*(textureLod(edg,uv,5.).rgb*1.35+textureLod(edg,uv,6.2).rgb*1.1))*act;
    vec4 au=textureLod(art,s,4.4); li+=rich*lumi(au.rgb/max(au.a,.01))*au.a*.42*smoothstep(-.3,.5,p)*(1.-smoothstep(.8,1.7,p));   // 溶けた色のにじむ光
    li=1.-exp(-li*1.25); li+=mix(ec,vec3(1.,.97,.9),.55)*trace*mix(1.7,.95,photo);
    li*=nt;
  }
  li+=vec3(trace*.42*(1.-nt))*c.a;
  b.rgb+=li*(1.-b.rgb*.7); b.a=clamp(max(b.a,max(b.r,max(b.g,b.b))),0.,1.); o=vec4(min(b.rgb,vec3(b.a)),b.a);
}`;
// 輪郭の光の元。色のついた輪郭を1枚に描き、縮小版 (ミップマップ) をぼかしとして使う
const ES = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D art, map; ${MO.LUMI}
void main(){ vec2 u=vec2(uv.x,1.-uv.y); vec4 c=textureLod(art,u,1.8); float e=texture(map,u).g; o=vec4(lumi(c.rgb/max(c.a,.01))*e,e); }`;   // 絵として描き出すと上下が逆になるので戻しておく
/* 光の玉。色ごとに1枚作って使い回す */
const orbs = new Map();
MO.orb = c => {
  const key = (c[0] >> 5) << 6 | (c[1] >> 5) << 3 | c[2] >> 5; let v = orbs.get(key); if (v) return v;
  v = document.createElement('canvas'); v.width = v.height = 48; const x = v.getContext('2d'), g = x.createRadialGradient(24, 24, 0, 24, 24, 24), w = c.map(q => Math.round(q + (255 - q) * .55));
  g.addColorStop(0, MO.rgb(w, .9)); g.addColorStop(.16, MO.rgb(c, .62)); g.addColorStop(.42, MO.rgb(c, .2)); g.addColorStop(1, MO.rgb(c, 0)); x.fillStyle = g; x.fillRect(0, 0, 48, 48);
  if (orbs.size > 700) orbs.clear(); orbs.set(key, v); return v;
};
const NIGHT = .7, GRAINS = 6500;                              // 夜が広がりきるまでの秒数、光の粒の数
MO.Melt = class {
  constructor(G) {
    this.G = G; this.ok = false; this.lite = false; if (!this.G.gl) return;
    try { this.main = this.G.prog(MO.VS, FS); this.pre = this.G.prog(MO.VS, ES); this.spray = new MO.Drops(this.G); const { gl } = this.G; this.ta = gl.createTexture(); this.tm = gl.createTexture(); this.te = gl.createTexture(); this.fb = gl.createFramebuffer(); this.ok = true; }
    catch (e) { console.warn('melt fallback', e); }
  }
  /* art=絵, X=抽出結果, touch=触った場所, brisk=2枚目からは手短に */
  start({ art, X, L, touch, quick, photo, brisk }) {
    const E = X.edges, k = E.w / L.W, notes = X.notes, rnd = MO.rng(3); this.L = L; this.art = art; this.notes = notes; this.quick = quick;
    let far = 60; for (const n of notes) far = Math.max(far, Math.hypot(n.sx - touch.x, n.sy - touch.y));
    this.reach = 0; for (const [x, y] of [[0, 0], [L.W, 0], [0, L.H], [L.W, L.H]]) { const r = Math.hypot(x - touch.x, y - touch.y); far = Math.max(far, r * .8); this.reach = Math.max(this.reach, r + 12); }
    const dist = (x, y) => Math.pow(Math.min(1, Math.hypot(x - touch.x, y - touch.y) / far), .85) * .62;
    this.dur = quick ? .7 : brisk ? clamp(2.2 + notes.length / 700, 2.4, 3.4) : clamp(5 + notes.length / 260, 5.4, 9);
    this.touch = touch; this.far = far;

    // 溶け始める時刻の地図：触った所に近いほど、輪郭に近いほど早い
    const mw = E.w, mh = E.h, n0 = mw * mh, D = new Float32Array(n0).fill(1e3); let g = new Float32Array(n0); const line = [];
    for (let i = 0; i < n0; i++) if (E.thin[i]) { D[i] = 0; g[i] = Math.min(1, E.thin[i] / (E.hi * 2)); line.push(i); }
    const rel = (i, j, d) => { if (D[j] + d < D[i]) D[i] = D[j] + d; };
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const i = y * mw + x; if (x) rel(i, i - 1, 1); if (y) { rel(i, i - mw, 1); if (x) rel(i, i - mw - 1, 1.41); if (x < mw - 1) rel(i, i - mw + 1, 1.41); } }
    for (let y = mh - 1; y >= 0; y--) for (let x = mw - 1; x >= 0; x--) { const i = y * mw + x; if (x < mw - 1) rel(i, i + 1, 1); if (y < mh - 1) { rel(i, i + mw, 1); if (x) rel(i, i + mw - 1, 1.41); if (x < mw - 1) rel(i, i + mw + 1, 1.41); } }
    let T = new Float32Array(n0);
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const i = y * mw + x; T[i] = .06 + dist(x / k, y / k) + .19 * Math.min(1, D[i] / k / 48); }
    T = MO.blur(MO.blur(T, mw, mh), mw, mh); g = MO.blur(g, mw, mh);
    const px = new Float32Array(n0 * 4); for (let i = 0; i < n0; i++) { px[i * 4] = T[i]; px[i * 4 + 1] = Math.min(1, g[i] * 2.6); px[i * 4 + 3] = 1; }

    // しずく：目立つ輪郭ほど早く生まれる
    for (const n of notes) {
      n.born = quick ? rnd() * .3 : (.075 + dist(n.sx, n.sy) + .1 * (1 - n.vel) + .05 * rnd()) * this.dur; n.glow = MO.lumi(n.color);
      n.fall = (16 + 58 * rnd() * rnd() + (n.vel > .85 ? 12 : 0)) * (n.long ? 1.15 : 1); n.lean = (rnd() - .5) * 26; n.pace = .92 + rnd() * .4; n.state = 0;
    }
    for (const n of notes) n.lands = quick ? n.born + .1 : n.born + MO.LANDS * n.pace;
    this.queue = [...notes].sort((a, b) => a.lands - b.lands); this.head = 0; this.end = Math.max(this.dur * 1.02, ...notes.map(n => n.lands + .1));
    // 音符にならず、五線をはじいて消えるしずく
    this.rain = quick ? [] : Array.from({ length: clamp(notes.length | 0, 200, 900) }, () => { const n = notes[rnd() * notes.length | 0], r = 1.1 + 2.7 * rnd() * rnd(), fall = 40 + 190 * rnd() * rnd(), born = n.born + .1 + rnd() * 1.1; return { x: n.sx + (rnd() - .5) * 12, y: n.sy + (rnd() - .5) * 8, r, c: n.glow, fall, born, ends: born + .16 + Math.sqrt(fall / 260) }; }).sort((a, b) => a.ends - b.ends); this.wet = 0;

    if (this.ok) {
      const { G } = this, { gl } = G; this.scale = this.lite ? .8 : Math.min(1.5, art.width / L.W);
      G.tex(0, this.ta, g => { g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, art); g.generateMipmap(g.TEXTURE_2D); }, 1);
      G.tex(1, this.tm, g => { g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, mw, mh, 0, g.RGBA, g.FLOAT, px); });
      G.tex(2, this.te, g => g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, mw, mh, 0, g.RGBA, g.UNSIGNED_BYTE, null)); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.te, 0); gl.viewport(0, 0, mw, mh); this.pre.tex({ art: 0, map: 1 }); G.full(); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      G.tex(2, this.te, g => g.generateMipmap(g.TEXTURE_2D), 1);
      let sum = 0; for (let i = 0; i < n0; i++) sum += px[i * 4 + 1];
      this.main.tex({ art: 0, map: 1, edg: 2 }); this.main.set({ size: [L.W, L.H], touch: [touch.x, touch.y], far, photo: photo ? 1 : 0, dense: clamp(.055 / (sum / n0), .16, 1) });   // 輪郭だらけの写真では、光が重なりすぎないよう弱める
      this.spray.load(L, notes, this.rain, line.length && !quick ? Array.from({ length: GRAINS }, (_, i) => { const j = line[rnd() * line.length | 0]; return [(j % mw + rnd()) / k, ((j / mw | 0) + rnd()) / k, (T[j] - .1) * this.dur + rnd() * 1.1, i * .618 % 97]; }) : [], 5);
    }
  }
  /* 夜の広がり (触れた所からの半径) */
  dusk(s) { return this.quick ? 0 : this.reach * ease(clamp(s / NIGHT, 0, 1)) + .01; }
  /* 溶けていく絵を描く。s は開始からの秒数 */
  picture(c, s) { this.clock = s;
    const { L } = this, t = s / this.dur; if (t > 1.3) return;
    if (this.ok && !this.quick) {
      const { G } = this; if (this.lite) this.scale = Math.min(this.scale, .8);
      G.size(L.W * this.scale, L.H * this.scale); G.clear(); G.gl.disable(G.gl.BLEND); this.main.set({ t, time: s, nr: this.dusk(s), rich: this.lite ? 0 : 1 }); G.full();
      this.spray.specks(s, this.scale * 1.5, 0, this.lite ? this.spray.grains >> 2 : this.spray.grains); c.drawImage(G.canvas, 0, 0, L.W, L.H);
    } else {                                              // 簡易版：触った所から円く消える
      c.save(); c.globalAlpha = this.quick ? Math.max(0, 1 - t) : 1;
      if (!this.quick) { const r = Math.hypot(L.W, L.H) * t; c.beginPath(); c.rect(0, 0, L.W, L.H); c.arc(this.touch.x, this.touch.y, r, 0, 7); c.clip('evenodd'); }
      c.drawImage(this.art, 0, 0, L.W, L.H); c.restore();
    }
  }
  /* しずくと着地。land(n) は五線に着いた瞬間に1回だけ、splat(x,y,色,大きさ) は音符にならないしずくが落ちたときに呼ばれる */
  drops(c, s, land, splat) {
    while (this.head < this.queue.length && this.queue[this.head].lands <= s) land(this.queue[this.head++]);
    while (this.wet < this.rain.length && this.rain[this.wet].ends <= s) { const w = this.rain[this.wet++]; if (this.wet % (this.lite ? 6 : 2) === 0) splat(w.x, w.y + w.fall, w.c, w.r); }
    if (this.quick) return;
    if (this.ok) { const { G } = this, { L } = this; G.size(L.W * this.scale, L.H * this.scale); G.clear(); this.spray.draw(s, this.scale, { lite: this.lite }); c.drawImage(G.canvas, 0, 0, L.W, L.H); return; }
    for (let i = this.head; i < this.queue.length; i++) {   // 簡易版：丸いしずくだけ
      const n = this.queue[i], u = (s - n.born) / n.pace; if (u < 0) continue; const q = clamp((u - .42) / .44, 0, 1), k = ease(clamp((u - .86) / .34, 0, 1)), x = n.sx + n.lean * q * q * q, y = n.sy + n.fall * q * q; c.fillStyle = MO.rgb(n.glow); c.beginPath(); c.arc(x + (n.x - x) * k, y + (n.y - y) * k, 5.7 * n.z * Math.min(1, u / .42), 0, 7); c.fill();
    }
  }
};
})(window);
