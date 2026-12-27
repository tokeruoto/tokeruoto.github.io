/* WebGL2 (スマホの画像処理専用の部品を使う描画) の共通部品と、しずく */
(function (root) {
const MO = root.MO = root.MO || {};
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t);
MO.clamp = clamp; MO.ease = ease;

/* 機種によって答えが変わる書き方を避けるための部品。sq=2乗 (負の数のべき乗は、計算できない機種がある)、ss=両端が逆向きでも使えるなめらかな段差 */
const SAFE = `#version 300 es
precision highp float; float sq(float v){ return v*v; } float ss(float a,float b,float v){ float t=clamp((v-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }`;
MO.GL = class {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false }); this.canvas = canvas; if (!gl) return;
    this.tri = this.buffer(new Float32Array([-1, -1, 3, -1, -1, 3])); this.quad = this.buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); this.fullVao = this.vao([[0, 2, this.tri, 0, 0, 0]]);
  }
  buffer(data) { const { gl } = this, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
  /* 頂点の並び。[番号, 個数, データ, 1件の長さ, 開始位置, 何件ごとに進めるか] */
  vao(list) { const { gl } = this, v = gl.createVertexArray(); gl.bindVertexArray(v); for (const [i, n, b, stride, off, div] of list) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(i, div); } gl.bindVertexArray(null); return v; }
  /* 描き方の部品を組み立てる。同じものは一度だけ */
  prog(vs, fs) { const k = vs + fs; return (this.made ||= new Map()).get(k) || (this.made.set(k, this.build(vs, fs)), this.made.get(k)); }
  build(vs, fs) {
    const { gl } = this, sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s.replace('#version 300 es', SAFE).replaceAll('smoothstep(', 'ss(')); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; };
    const p = gl.createProgram(), loc = {}; gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = n => loc[n] ??= gl.getUniformLocation(p, n);
    return { p, set: o => { gl.useProgram(p); for (const k in o) { const v = o[k]; Array.isArray(v) ? gl['uniform' + v.length + 'f'](u(k), ...v) : gl.uniform1f(u(k), v); } }, tex: o => { gl.useProgram(p); for (const k in o) gl.uniform1i(u(k), o[k]); } };
  }
  tex(unit, t, fill, mip) {
    const { gl } = this; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); if (fill) fill(gl);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t;
  }
  full() { const { gl } = this; gl.bindVertexArray(this.fullVao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  size(w, h) { w = Math.round(w); h = Math.round(h); if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } this.gl.viewport(0, 0, w, h); }
  clear() { const { gl } = this; gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
};
MO.VS = `#version 300 es
layout(location=0) in vec2 p; out vec2 uv; void main(){ uv=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }`;
MO.VS0 = MO.VS.replace('.5-p.y', '.5+p.y');                    // 画像に描き込むとき用 (上下を返さない)
// 色を光に変える。黒い線は白い光に、色のある所はいちばん鮮やかな明るさにする
MO.LUMI = `vec3 lumi(vec3 c){ float m=max(c.r,max(c.g,c.b)), s=(m-min(c.r,min(c.g,c.b)))/max(m,.04); return mix(vec3(.84,.91,1.)*(.62+.38*m),c/max(m,.02)*(.72+.28*m),smoothstep(.12,.42,s)); }`;
/* 同じ計算を、音符の色 (0〜255) に対して行う */
MO.lumi = c => { const m = Math.max(...c) / 255, s = (m - Math.min(...c) / 255) / Math.max(m, .04), k = ease(clamp((s - .12) / .3, 0, 1)); return c.map((v, i) => Math.round(255 * Math.min(1, [.86, .92, 1][i] * (.8 + .2 * m) * (1 - k) + v / 255 / Math.max(m, .02) * (.86 + .14 * m) * k))); };

/* ===== しずく =====
   輪郭からふくらみ、糸を引いて落ち、弾んで音符の場所に戻る。動きは時刻だけで決まるので、何千粒でもGPUが一度に描く */
const DV = `#version 300 es
precision highp float;
layout(location=0) in vec2 p; layout(location=1) in vec4 a0; layout(location=2) in vec4 a1; layout(location=3) in vec4 a2;   // a0=生まれる所と着く所  a1=生まれる時刻・速さ・落ちる長さ・傾き  a2=色と大きさ (負の大きさは、音符にならない雨粒)
uniform vec4 at; uniform float time, aura; out vec2 q; flat out vec4 c0, c1; flat out vec3 col;
void main(){
  const float A=.42,B=.86,C=1.2; gl_Position=vec4(9.,9.,0.,1.); q=vec2(0.); c0=c1=vec4(0.); col=a2.rgb;
  vec2 o=a0.xy, c=o; float R=abs(a2.w), r=R, neck=0., v=0.;
  if(a2.w<0.){
    float u=time-a1.x-.16, dy=u<0.?0.:260.*u*u; if(u<-.16||dy>a1.z) return;
    r=R*min(1.,(u+.16)/.16); c.y+=dy; o=vec2(c.x,c.y-min(dy,5.+max(0.,u)*26.)); neck=.55;
  } else {
    float u=(time-a1.x)/a1.y; if(u<0.||u>=C) return;
    if(u<A){ float k=u/A; r=R*(1.-pow(1.-k,3.))*(1.+.22*sin(k*9.)*(1.-k)); c.y+=k*k*3.; }
    else if(u<B){ float k=(u-A)/(B-A), f=k*k*(1.5-.5*k); c=o+vec2(a1.w*f*k,3.+(a1.z-3.)*f); neck=1.-.72*k; v=k*.32; }
    else { float k=(u-B)/(C-B), f=k<.5?2.*k*k:1.-sq(2.-2.*k)*.5; c=mix(o+a1.wz,a0.zw,f)-vec2(0.,sin(k*3.14159)*5.); neck=max(0.,.28-k*.8); v=-.1; }
  }
  float m=r*aura+1.5; vec2 lo=c-m, hi=c+m; if(neck>0.){ lo=min(lo,o-R-1.5); hi=max(hi,o+R+1.5); }
  q=mix(lo,hi,p*.5+.5); c0=vec4(c,r,v); c1=vec4(o,neck,R); gl_Position=vec4((q.x-at.x)/at.z*2.-1.,1.-(q.y-at.y)/at.w*2.,0.,1.);
}`;
const DF = `#version 300 es
precision highp float; in vec2 q; flat in vec4 c0, c1; flat in vec3 col; uniform float px, aura, metal; uniform vec4 tint; out vec4 o;
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
void main(){
  float r=c0.z; vec2 s=vec2(1.-c0.w*.55,1.+c0.w); float d=(length((q-c0.xy)/s)-r)*min(s.x,s.y), dc=length(q-c0.xy)/max(r,.01);
  if(c1.z>0.){                                                         // 輪郭としずくをつなぐ糸
    float w0=c1.w*.84*c1.z, w1=c1.w*.6*c1.z; vec2 ab=c0.xy-c1.xy; float t=clamp(dot(q-c1.xy,ab)/max(dot(ab,ab),.01),0.,1.);
    d=smin(d,length(q-c1.xy-ab*t)-max(.35,mix(w0,w1,t)*(1.-(1.-c1.z)*3.*t*(1.-t))),r*.9);
  }
  float a=smoothstep(.75,-.75,d*px), h=clamp(-d/max(r,.01),0.,1.); vec2 g=vec2(dFdx(d),-dFdy(d))*px;   // 縁からの深さを厚みとみなして、丸い立体に見せる
  float nz=sqrt(1.-(1.-h)*(1.-h)); vec3 n=normalize(vec3(g*(1.-h),nz+.05)), c;
  if(metal>.5){ vec3 f=reflect(vec3(0.,0.,-1.),n); float y=-f.y*.5+.5; float e=.1+1.1*smoothstep(.62,.98,y)+.9*smoothstep(.07,.0,abs(y-.6-.1*f.x))+.35*smoothstep(.45,.1,y); c=mix(mix(vec3(.93,.95,1.),col,.55),tint.rgb,tint.a)*e+smoothstep(.9,1.5,e)*.5; }
  else c=col*(.6+.5*nz)+pow(max(0.,dot(n,vec3(-.46,-.6,.655))),26.)*.95+col*.35*pow(max(0.,dot(n,vec3(.5,.62,.6))),4.);
  float gl=(exp(-max(d,0.)/(r*.7+.01))*.62+exp(-max(d,0.)/(r*2.1+.01))*.26)*(1.-smoothstep(aura*.45,aura,dc))*(1.-a)*(metal>.5?.0:1.);
  vec3 L=min(c,1.)*a+col*gl; o=vec4(L,clamp(max(a,max(L.r,max(L.g,L.b))),0.,1.));
}`;
/* 光の粒。輪郭から舞うもの (色は輪郭の絵から拾う) と、着地で飛び散るもの (色つき) */
const PV = `#version 300 es
precision highp float; layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform sampler2D edg; uniform vec4 at, tint; uniform vec2 size; uniform float time, px; out vec3 col; out float br;
float h(float n){ return fract(sin(n*91.345)*47453.5453); }
void main(){
  bool sp=b.a>.5; float life=sp?.4+.45*h(a.w+.1):.7+1.7*h(a.w+.1), u=(time-a.z)/life; col=b.rgb; br=0.; gl_PointSize=1.; gl_Position=vec4(9.,9.,0.,1.); if(u<0.||u>1.) return;
  float s=u*life, an=6.283*h(a.w+.2), up=h(a.w+.5); vec2 q=a.xy;
  if(sp){ float k=-3.14159*(.08+.84*h(a.w+.2)), v=45.+130.*sq(h(a.w+.3)); q+=vec2(cos(k),sin(k))*v*s+vec2(0.,300.*s*s); }
  else { q+=vec2(cos(an),sin(an))*(10.+95.*pow(h(a.w+.3),3.))*(1.-exp(-s*2.4))/2.4+vec2(sin(s*3.+a.w*50.)*9.*u,up>.35?-(14.+40.*h(a.w+.4))*s*s*.6:70.*s*s); vec4 e=textureLod(edg,a.xy/size,1.6); col=e.rgb/max(e.a,.02); }
  col=mix(col,tint.rgb,tint.a); br=smoothstep(0.,.07,u)*pow(1.-u,1.5)*(.6+.4*sin(time*26.+a.w*90.)); gl_PointSize=px*(sp?2.6+4.*h(a.w+.6):2.2+7.*pow(h(a.w+.6),2.5));
  gl_Position=vec4((q.x-at.x)/at.z*2.-1.,1.-(q.y-at.y)/at.w*2.,0.,1.);
}`;
const PF = `#version 300 es
precision highp float; in vec3 col; in float br; out vec4 o;
void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); if(r>1.) discard; vec3 c=mix(col,vec3(1.),.85*exp(-r*16.))*(exp(-r*4.5)*.75+exp(-r*30.))*br*(1.-r); o=vec4(min(c,1.),clamp(max(c.r,max(c.g,c.b)),0.,1.)); }`;

MO.LANDS = 1.2;                                               // しずくが着地するまで (n.pace を掛けた秒数)
MO.Drops = class {
  constructor(G) { this.G = G; this.drop = G.prog(DV, DF); this.dust = G.prog(PV, PF); this.dust.tex({ edg: 2 }); this.n = this.m = 0; }
  /* notes=音符になるしずく (sx,sy,x,y,born,pace,fall,lean,z,glow)、rain=ならないしずく、grains=輪郭の粒 [x,y,生まれる時刻,種] */
  load(L, notes, rain = [], grains = [], sparks = 0) {
    const { G } = this, D = new Float32Array((notes.length + rain.length) * 12), c = v => v.map(x => x / 255); this.L = L; let i = 0;
    for (const w of rain) D.set([w.x, w.y, w.x, w.y, w.born, 1, w.fall, 0, ...c(w.c), -w.r], 12 * i++);
    for (const n of notes) D.set([n.sx, n.sy, n.x, n.y, n.born, n.pace, n.fall, n.lean, ...c(n.glow), 5.7 * n.z], 12 * i++);
    const P = new Float32Array((grains.length + notes.length * sparks) * 8); let j = 0; for (const g of grains) { P.set(g, 8 * j); j++; }
    for (let k = 0; k < sparks; k++) for (const n of notes) P.set([n.x, n.y, n.born + MO.LANDS * n.pace, (j * .618) % 97, ...c(n.glow), 1], 8 * j++);
    this.free(); this.see = null;
    this.db = G.buffer(D); this.pb = G.buffer(P); this.n = i; this.m = j; this.grains = grains.length;
    this.dv = G.vao([[0, 2, G.quad, 0, 0, 0], [1, 4, this.db, 12, 0, 1], [2, 4, this.db, 12, 4, 1], [3, 4, this.db, 12, 8, 1]]); this.pv = G.vao([[0, 4, this.pb, 8, 0, 0], [1, 4, this.pb, 8, 4, 0]]);
  }
  free() { const { gl } = this.G; for (const b of [this.db, this.pb]) if (b) gl.deleteBuffer(b); for (const v of [this.dv, this.pv]) if (v) gl.deleteVertexArray(v); this.db = this.pb = this.dv = this.pv = null; this.n = this.m = 0; }
  /* at=描く枠の位置と大きさ、tint=金属の色 (4つめは、どれだけ染めるか) */
  draw(time, px, { lite = false, metal = 0, at = { x: 0, y: 0, w: this.L.W, h: this.L.H }, tint = [1, 1, 1, 0] } = {}) {
    const { gl } = this.G; if (!this.n) return; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.see = { at: [at.x, at.y, at.w, at.h], tint }; this.drop.set({ ...this.see, time, px, aura: metal ? 1.3 : lite ? 2.4 : 5, metal }); gl.bindVertexArray(this.dv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n); if (!lite) this.specks(time, px, this.grains, this.m - this.grains);
  }
  /* 粒だけを描く。何番目から何個 */
  specks(time, px, from = 0, count = this.grains) { const { gl } = this.G; if (count <= 0) return; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); this.dust.set({ at: [0, 0, this.L.W, this.L.H], tint: [1, 1, 1, 0], ...this.see, size: [this.L.W, this.L.H], time, px }); gl.bindVertexArray(this.pv); gl.drawArrays(gl.POINTS, from, count); }
};
})(typeof window === 'undefined' ? globalThis : window);
