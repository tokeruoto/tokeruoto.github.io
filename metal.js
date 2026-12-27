/* 金属の板。楽譜の形から高さと色の下地を作り、光の映り込みを計算して金属に見せる。
   見た目は「曲の何秒目か」だけで決まる。音符は、初めて鳴る瞬間に輪郭からしずくになって現れ、熱を帯びて光り、冷めて固まる */
(function (root) {
const MO = root.MO = root.MO || {}, { clamp } = MO; MO.sign = 'とけるおと';   // 動画と絵の右下に、小さく彫る名前
MO.LOOKS = [['candy', '色つき'], ['gold', '黒と金'], ['silver', '銀'], ['liquid', '液体']];
/* 重ねた絵の輪郭を、1枚の濃淡にまとめる */
MO.linesOf = layers => { const { w, h } = layers[0].X.edges, ed = new Uint8Array(w * h); for (const { X: { edges: E }, frame } of layers) for (let j = 0; j < ed.length; j++) if (E.thin[j]) ed[j] = Math.max(ed[j], 255 * Math.min(1, E.thin[j] / (E.hi * 1.8)) * (frame ? Math.pow(MO.coarse(E, j % E.w, j / E.w | 0), 1.4) : 1) * Math.min(1, E.len[j] / (frame ? 70 : 25))); return { w, h, ed }; };
/* 動画や画像に使う枠 (紙の座標)。縦長の楽譜は9:16、横長は16:9 */
MO.frame = L => { const m = 12, tall = L.W <= L.H; let w = L.W + 2 * m, h = tall ? w * 16 / 9 : Math.max(L.H + 2 * m, w * 9 / 16); if (!tall) w = h * 16 / 9; return { x: (L.W - w) / 2, y: (L.H - h) * .44, w, h, tall }; };

const NOISE = `float hs(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }`;

/* ---- 下地を作る計算。ぼかしは、色の成分ごとに違う幅でまとめて行う ---- */
const blur = pick => `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D s0,s1,s2; uniform vec2 dir; uniform vec4 sig;
vec4 pick(vec2 u){ ${pick} }
void main(){ vec4 a=vec4(0.),w=vec4(0.); int R=int(ceil(max(max(sig.x,sig.y),max(sig.z,sig.w))*2.6)); for(int i=-R;i<=R;i++){ float f=float(i); vec4 k=exp(-f*f/(2.*sig*sig)); a+=pick(uv+dir*f)*k; w+=k; } o=a/w; }`;
const FROM_MASK = blur('vec4 m=texture(s0,u); return vec4(m.r,m.r,m.g,m.b);'), FROM_ART = blur('vec4 c=texture(s2,u); return vec4(texture(s0,u).b,texture(s1,u).r,dot(c.rgb,vec3(.3,.59,.11)),c.a);'), AGAIN = blur('return texture(s0,u);');
const MERGE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D s0,s1; uniform float photo;
void main(){ vec4 a=texture(s0,uv), b=texture(s1,uv); o=vec4(min(1.,a.x*.45+a.y*.8)*min(1.,a.x*2.2),a.z,mix(.35+.65*b.z,b.z,photo),b.w); }`;
/* 液体の金属の盛り上がり。輪郭と音符をひと続きの形にまとめ、縁からの距離を丸みに変える */
const EDGE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D s0,s1; uniform float photo,R; uniform vec2 dir;
bool in_(vec2 u){ return texture(s0,u).w*.8+texture(s1,u).x*.35+texture(s1,u).y*mix(2.1,1.7,photo)>.52; }
void main(){ float d=0.; if(in_(uv)){ d=R; for(int i=1;i<int(R)+1;i++) if(!in_(uv+dir*float(i))||!in_(uv-dir*float(i))){ d=float(i); break; } } o=vec4(d/R); }`;
const DOME = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D s0; uniform float R; uniform vec2 dir;
void main(){ float m=1.; int r=int(R); for(int i=-r;i<=r;i++){ float g=texture(s0,uv+dir*float(i)).r, y=float(i)/R; m=min(m,g*g+y*y); } float t=min(1.,sqrt(m)); o=vec4(.2925*sqrt(1.-(1.-t)*(1.-t))); }`;
/* 現れる時刻の地図。いちばん近い音符の時刻を、2つの成分に分けて書き込む */
const BV = `#version 300 es
precision highp float; layout(location=0) in vec2 p; layout(location=1) in vec4 a; layout(location=2) in vec4 b; uniform vec2 page; out vec2 q; flat out vec4 s, k;
void main(){ s=a; k=b; q=mix(min(a.xy,a.zw)-b.y,max(a.xy,a.zw)+b.y,p*.5+.5); gl_Position=vec4(q.x/page.x*2.-1.,q.y/page.y*2.-1.,0.,1.); }`;
const BF = `#version 300 es
precision highp float; in vec2 q; flat in vec4 s, k; uniform float span; out vec4 o;
void main(){ vec2 d=s.zw-s.xy; float t=clamp(dot(q-s.xy,d)/max(dot(d,d),.01),0.,1.), r=length(q-s.xy-d*t)/k.y; if(r>1.) discard; gl_FragDepth=clamp(r*.5+k.z,0.,1.); float v=clamp(k.x/span,0.,1.)*255.; o=vec4(floor(v)/255.,fract(v),k.w,1.); }`;
/* 鳴った音符の熱。くり返し鳴るたびに光り、磨いた金属の筋に沿って横へも走る。強い音からは輪が広がる */
const HV = `#version 300 es
precision highp float; layout(location=0) in vec2 p; layout(location=1) in vec4 a; layout(location=2) in vec4 b; uniform vec4 F; uniform float t; out vec2 q; flat out vec2 k; flat out vec3 c;
void main(){ float u=(t-a.z)/a.w; q=p*vec2(66.,25.); k=vec2(u,b.a); c=vec3(0.); gl_Position=vec4(9.,9.,0.,1.); if(u<0.||u>1.) return; c=b.rgb*b.a*smoothstep(0.,.05,u); vec2 w=(a.xy+q-F.xy)/F.zw; gl_Position=vec4(w.x*2.-1.,w.y*2.-1.,0.,1.); }`;
const HF = `#version 300 es
precision highp float; in vec2 q; flat in vec2 k; flat in vec3 c; out vec4 o; void main(){ float r=dot(q,q), l=sqrt(r), f=1.-k.x, x=abs(q.x);
  float g=(exp(-r*.028)*1.2+exp(-r*.0055)*.42)*(pow(f,3.2)+.22*f)+exp(-q.y*q.y*.32-x/(9.+26.*k.x))*.8*pow(f,3.4)+exp(-sq((l-4.-19.*(1.-pow(f,2.6)))/1.5))*.6*pow(f,3.4)*smoothstep(.62,1.,k.y);
  o=vec4(c*g*smoothstep(66.,48.,x)*smoothstep(25.,18.,abs(q.y)),1.); }`;

/* ---- 金属に見せる本体 ---- */
const FS = look => `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D A,Q,B,C,D,E,P; uniform vec4 F; uniform vec2 page,tilt; uniform float t,span,res,front,glint,beat,dusk,wipe,rich;
// A = (音符の高さ, 線の高さ, 絵の明るさ, 絵の有無)  Q = 液体の盛り上がり  B = 音符の色  C = 絵の色  D = 現れる時刻  E = 熱  P = 紙の楽譜
${NOISE}
float brush(vec2 q){ return ns(vec2(q.x*.0156,q.y*.81))*.4+ns(vec2(q.x*.034+9.,q.y*1.42))*.35+ns(vec2(q.x*.0078+3.,q.y*.35))*.25; }   // 磨いた金属の横筋
float sheen(vec2 u){ float x=u.x*1.05+u.y*.42+tilt.x*.42+tilt.y*.2; return .34+.5*exp(-sq((x-.42)/.17))+.34*exp(-sq((x-1.08)/.13))+.14*exp(-sq((x-.75)/.1))+.8*exp(-sq((x-glint)/.075)); }   // 板全体のゆるい照り
float studio(vec3 r){ float y=r.y*.5+.5+tilt.y*.16, x=r.x+tilt.x*.5, e=.05+.3*smoothstep(.5,.98,y);   // 撮影スタジオの映り込み。明るい帯と暗い床が金属らしさを作る
  e+=1.5*smoothstep(.075,.03,abs(y-.70-.06*x)); e+=.55*smoothstep(.05,.0,abs(y-.36+.12*x)); e+=.9*smoothstep(.16,.05,abs(x+.52))*smoothstep(.35,.75,y); e+=.35*smoothstep(.1,.0,abs(x-.62)); return e; }
// 十字にきらめく小さな星。升目ごとに場所と間合いをずらす
float stars(vec2 q){ float s=0.; for(int k=0;k<2;k++){ float c=k==0?27.:41.; vec2 g=q/c+float(k)*7.3, i=floor(g); float a=hs(i+float(k)*3.1), b=hs(i+17.7); vec2 d=(fract(g)-.5-(vec2(a,b)-.5)*.5)*c; float w=pow(max(0.,sin(t*(1.6+2.6*b)+a*40.)),24.); s+=w*(.35+a*b*1.8)*(exp(-dot(d,d)*.55)*1.5+exp(-abs(d.x)*.42-d.y*d.y*2.4)+exp(-abs(d.y)*.52-d.x*d.x*2.4)*.8); } return s; }
vec3 clean(sampler2D s,vec2 u){ vec4 c=texture(s,u); if(c.a<.3) c=textureLod(s,u,2.5); return c.rgb/max(c.a,.02); }
void main(){
  vec2 q=F.xy+uv*F.zw, u=q/page, e=.385/page; bool in_=u==clamp(u,0.,1.);
  vec4 d=in_?texture(D,u):vec4(1.,1.,0.,1.); float age=t-(floor(d.r*255.+.5)+d.g)/255.*span, on=smoothstep(0.,.14,age), pop=on*(1.+.4*exp(-max(age,0.)*6.)*cos(age*21.)), hot=on*exp(-max(age,0.)*1.15), ink=d.b>.5?on:1.;
  // 溶けた前線。下から上へ紙をのみこみ、通りすぎた所は赤く熱い金属になって、だんだん冷める
  float wave=front*1.32-(1.-uv.y)-.10*ns(uv*vec2(5.,7.)+3.)-.035*ns(uv*vec2(19.,30.)+t*.7), warm=wave<0.?0.:exp(-wave*1.35)*smoothstep(3.4,1.6,front);
  vec2 rip=warm*.9*vec2(ns(uv*vec2(9.,14.)+vec2(0.,t*1.3))-.5,ns(uv*vec2(9.,14.)+vec2(7.,-t*1.1))-.5);
  vec4 a=texture(A,u); if(!in_) a=vec4(0.);
  vec4 g1=texture(A,u+vec2(e.x,0.))-texture(A,u-vec2(e.x,0.)), g2=texture(A,u+vec2(0.,e.y))-texture(A,u-vec2(0.,e.y));
  float bn=brush(vec2(q.x*2.6,uv.y*res)), st=bn-.5, sh=sheen(uv)*(1.+.3*beat), onL=smoothstep(.2,.7,a.y)*ink, w=a.w; vec2 g; vec3 col, P0=clean(C,u), N=clean(B,u);
  float mark=step(.5,d.b)*smoothstep(.1,.32,a.x*on); if(d.b>.5) a.x=g1.x=g2.x=0.;   // 日時の刻印
  ${look}
  // 演奏中は板を暗くして、鳴っている音符の熱と光を引き立てる。もとの明るさを超えた分は、白に近づけて受けとめる
  col*=1.-dusk*DIM; col=mix(col,mix(MARK,vec3(.97,.94,.87),smoothstep(.12,.5,dusk))*(.72+.4*sh),mark); onN=max(onN,mark); vec3 h=texture(E,uv).rgb; h=mix(h,dot(h,vec3(.4,.45,.35))*TINT.rgb,TINT.a); vec3 glow=mix(N/max(.3,max(N.r,max(N.g,N.b))),TINT.rgb,TINT.a), add=h*(.42+.75*bn+1.9*onN)+onN*hot*(glow*.9+vec3(.5,.38,.2));
  if(rich>.5&&dusk>.01){ float tw=ns(q*1.7+floor(t*11.)*7.3); add+=h*smoothstep(.86,1.,tw)*2.2+stars(q)*dusk*dusk*(.12+.75*w+.35*onL)*(.55+.9*beat)*(TINT.rgb*.7+.3); }
  add+=warm*vec3(1.6,.52,.11)*(.45+.9*warm+1.1*ns(uv*vec2(7.,12.)+vec2(t*.4,-t*.9))*warm); add+=exp(-sq(wave/.017))*vec3(3.,1.9,.8)*step(-.9,front-.0001);
  col+=(1.-min(col,1.))*(1.-exp(-add));
  if(wave<0.){ vec3 paper=texture(P,uv).rgb; float c=smoothstep(-.16,0.,wave); col=paper*mix(vec3(1.),vec3(.42,.2,.08),c*c)+vec3(1.,.42,.08)*pow(c,5.)*.8; }
  else { vec2 b=min(uv,1.-uv)*F.zw; float ed=min(b.x,b.y); col*=mix(.55,1.,smoothstep(0.,1.9,ed)); col+=.35*exp(-sq((ed-2.3)/.55)); }   // 板のふち
  o=vec4(pow(clamp(col,0.,1.),vec3(1./1.06)),1.); if(wipe<1.){ float m=smoothstep(0.,.05,wipe*1.25-uv.x*.8-uv.y*.35); o.rgb+=.6*m*(1.-m); o*=m; }
}`;
const BASE = (hn, hl, hp) => `const float GN=2.6; g=vec2(g1.x*pop,g2.x*pop)*${hn}+vec2(g1.y,g2.y)*ink*${hl}+vec2(g1.z*w+a.z*g1.w,g2.z*w+a.z*g2.w)*${hp};
  vec3 view=normalize(vec3((uv-.5)*vec2(.55,-.8),1.)), n=normalize(vec3(-g.x*GN+rip.x,g.y*GN+rip.y,1.)), r=reflect(-view,n); float s=studio(r), onN=smoothstep(.12,.4,a.x*on), drop=smoothstep(.02,.3,texture(A,u+vec2(1.2,-1.8)/page).x*on)*(1.-onN);
  float slope=clamp(dot(normalize(vec3(-g.x,g.y,0.)+1e-5),normalize(vec3(-.5,.8,0.)))*length(g)*GN*.55,-.8,.9)+dot(rip,vec2(-.6,.9)); vec3 P1=P0;`;
const LOOK = {
  candy: ['vec4(1.,.8,.5,0.)', '.6', 'vec3(.07,.07,.09)', BASE('3.4', '.5', '1.3') + `
  col=vec3(.90,.905,.92)*(sh*1.02+st*.16)*(1.+slope*.4); vec3 paint=P1*(.38+.95*sh+st*.1)*(1.+slope*.8)+sq(max(0.,sh-.45))*.5; col=mix(col,paint,w*.9);
  col=mix(col,col*.34,onL*.85); vec3 bead=mix(N,vec3(1.),.06)*(.16+1.25*s)+vec3(1.)*smoothstep(.95,1.7,s)*.75; col=mix(col*(1.-.5*drop),bead,onN);`],
  gold: ['vec4(1.,.66,.22,1.)', '.4', 'vec3(1.,.8,.42)', BASE('3.4', '.9', '1.7') + `
  vec3 au=vec3(1.,.76,.36), cu=vec3(.86,.47,.27); col=vec3(.085,.08,.09)*(.7+1.1*sh+st*.7)*(1.+slope);
  vec3 rel=mix(cu,au,smoothstep(.1,.9,a.z))*(.07+.62*a.z*a.z+.12*a.z)*(.45+.9*sh+st*.2)*(1.+slope*1.3); col=mix(col,rel,w*.94);
  col=mix(col,au*(.28+.5*sh),onL*.55); vec3 bead=au*(.13+1.05*s)+vec3(1.,.93,.75)*smoothstep(.95,1.7,s)*.7; col=mix(col*(1.-.65*drop),bead,onN);`],
  silver: ['vec4(.72,.86,1.,1.)', '.6', 'vec3(.06,.06,.08)', BASE('3.2', '.6', '2.1') + `
  float z=mix(.74,a.z,w); vec3 ag=mix(vec3(.05,.055,.075),vec3(.95,.94,.91),smoothstep(.03,.97,z)); col=ag*(.36+.86*sh+st*.12)*(1.+slope*.75)+sq(max(0.,sh-.5))*.25;
  col=mix(col,col*.32,onL*.8); vec3 bead=vec3(.93,.95,1.)*(.1+1.02*s)+smoothstep(.95,1.7,s)*.7; col=mix(col*(1.-.6*drop),bead,onN);
  vec2 c=abs(uv-.5)*2.; float rim=smoothstep(.86,1.2,max(c.x,c.y)*.62+length(c)*.42+.05*(ns(uv*9.)-.5)); col*=1.-.42*rim;`],
  liquid: ['vec4(1.,.9,.8,.3)', '.52', 'vec3(.15,.16,.2)', `float dm=in_?texture(Q,u).r:0.; g=vec2(texture(Q,u+vec2(e.x,0.)).r-texture(Q,u-vec2(e.x,0.)).r,texture(Q,u+vec2(0.,e.y)).r-texture(Q,u-vec2(0.,e.y)).r)*pop;
  vec3 view=normalize(vec3((uv-.5)*vec2(.4,-.5),1.)), n=normalize(vec3(-g.x*13.+rip.x*1.6,g.y*13.+rip.y*1.6,1.)), r=reflect(-view,n);
  float y=clamp(r.y*.5+.62+.05*sin(r.x*4.+uv.x*9.+tilt.x*3.)+tilt.y*.14,0.,1.), s=y>.52?mix(.30,1.12,pow(max(0.,(y-.52)/.48),.8)):mix(.98,.42,y/.52); s*=1.-.86*exp(-sq((y-.5)/.045)); s+=.8*smoothstep(.05,.0,abs(y-.80-.04*r.x)); s+=.35*exp(-sq((r.x+tilt.x*.4-.6)/.12));
  float onN=smoothstep(.05,.10,dm*on), drop=smoothstep(.0,.3,texture(Q,u+vec2(2.,-3.5)/page).r*on)*(1.-onN), melt=smoothstep(.02,.5,warm);
  vec3 lite=mix(P0,vec3(1.),.12); col=mix(vec3(.80,.815,.85),lite,w*.8)*(.62+.5*sh); col=mix(col,col*.55,onL*.6); col=mix(col,vec3(.93,.95,1.)*s,melt*.7); col*=1.-.55*drop;
  vec3 hotc=N/max(.4,max(N.r,max(N.g,N.b))), cr=mix(vec3(.93,.95,1.),hotc,.34)*s; cr=mix(cr,vec3(1.),smoothstep(1.05,1.5,s)*.8); col=mix(col,cr,onN);`]
};

const SPARE = 64;
MO.Metal = class {
  constructor(G) { this.G = G; const { gl } = G; this.float = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); this.progs = {}; this.fb = gl.createFramebuffer(); this.look = 'candy'; this.t = {}; }
  prog(k, vs, fs) { return this.progs[k] ||= this.G.prog(vs, fs); }
  /* k番の質感の描き方を用意する */
  material(k) { const [tint, dim, mark, code] = LOOK[k], p = this.progs['look' + k]; if (p) return p; const n = this.prog('look' + k, MO.VS, FS(code).replaceAll('TINT.rgb', tint + '.rgb').replaceAll('TINT.a', tint + '.a').replace('DIM', dim).replace('MARK', mark)); n.tex({ A: 0, Q: 1, B: 2, C: 3, D: 4, E: 5, P: 6 }); return n; }
  free() { const { gl } = this.G; for (const t of Object.values(this.t)) gl.deleteTexture(t); this.t = {}; this.made = 0; this.piece = null; if (this.heat) { gl.deleteBuffer(this.heat); gl.deleteVertexArray(this.hv); this.heat = null; } if (this.spray) this.spray.free(); }
  /* 描き込み先になる画像 */
  target(name, w, h, deep, filter) { const { G } = this, { gl } = G, t = this.t[name] ||= gl.createTexture(); G.tex(7, t, g => deep && this.float ? g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null) : g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null)); if (filter) for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return t; }
  into(name, w, h, prog, srcs, u) { const { G } = this, { gl } = G; srcs.forEach((s, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.t[s]); }); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.t[name], 0); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); prog.tex({ s0: 0, s1: 1, s2: 2 }); prog.set(u); G.full(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }

  /* 下地になる形を描く。日時がなくてもできる所まで。K = 楽譜の1単位を何ドットで作るか */
  prepare({ L, X, groups, paint, frame, words, layers, lines }, K = 1.6) {
    this.made = 0;                                             // 途中で失敗したら、次は最初から作り直す
    const { G } = this, { gl } = G, W = this.w = Math.round(L.W * K), H = this.h = Math.round(L.H * K), mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.scale(K, K); return [c, x]; };
    this.src = { L, X, groups, paint, frame, words }; this.K = K; this.L = L; this.F = MO.frame(L);
    const [ink, i] = mk(), [mask, m] = mk(), [tmp, t] = mk(), stain = c => { t.globalCompositeOperation = 'source-in'; t.fillStyle = c; t.fillRect(0, 0, L.W, L.H); t.globalCompositeOperation = 'source-over'; m.globalCompositeOperation = 'lighter'; m.setTransform(1, 0, 0, 1, 0, 0); m.drawImage(tmp, 0, 0); t.clearRect(0, 0, L.W, L.H); };
    for (const n of X.notes) { MO.tail(i, n, L); MO.head(i, n); } for (const g of groups) MO.stems(i, g, L);
    m.fillStyle = '#000'; m.fillRect(0, 0, L.W, L.H); t.setTransform(1, 0, 0, 1, 0, 0); t.drawImage(ink, 0, 0); t.scale(K, K); stain('#f00');
    new MO.Staff(L).draw(t, 0); new MO.Staff(L).draw(t, 0); t.fillStyle = '#000'; t.font = '600 15px "Shippori Mincho","Hiragino Mincho ProN","Yu Mincho",serif'; t.textAlign = 'right'; t.fillText(words, L.W - 18, 40); if (MO.sign) { t.font = t.font.replace('15px', '14px'); t.fillText(MO.sign, L.W - 18, L.H - 14); } stain('#0f0');
    for (const n of X.notes) { MO.tail(t, n, L); MO.head(t, n, 1.12); } stain('#00f'); this.mask = mask; this.ink = ink;
    const [art, a] = mk(); paint(a); const { w: ew, h: eh, ed } = lines || MO.linesOf(layers);
    const up = (name, src, alpha) => { this.t[name] ||= gl.createTexture(); G.tex(7, this.t[name], g => { g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!alpha); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); if (alpha) g.generateMipmap(g.TEXTURE_2D); }, alpha); };
    up('C', art, 1); this.t.edge ||= gl.createTexture(); G.tex(7, this.t.edge, g => { g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, g.R8, ew, eh, 0, g.RED, g.UNSIGNED_BYTE, ed); g.pixelStorei(g.UNPACK_ALIGNMENT, 4); });
    this.up = up; this.made = 1;
  }
  /* 日時の刻印を足して、高さ・現れる時刻・熱の下地を仕上げる */
  load(piece, page = 0, paper) {
    const { G, L, K, w, h, src: { X, groups, frame } } = this, { gl } = G, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w; c.height = h; x.drawImage(this.mask, 0, 0); x.globalCompositeOperation = 'lighter'; x.scale(K, K);
    const hue = document.createElement('canvas'), y = hue.getContext('2d'); hue.width = w; hue.height = h; y.drawImage(this.ink, 0, 0); y.scale(K, K); y.fillStyle = '#e9edf4'; x.font = y.font = '700 21px "Shippori Mincho","Hiragino Mincho ProN","Yu Mincho",serif';
    const cells = []; let cx = 58; for (const ch of piece.stamp) { const wd = x.measureText(ch).width; x.fillStyle = '#f00'; x.fillText(ch, cx, 41); y.fillText(ch, cx, 41); cells.push([cx, wd]); cx += wd + (ch === ' ' ? 1 : .5); }
    this.piece = piece; this.up('mask', c); this.up('B', hue, 1); const o = 1 / w, v = 1 / h, s = (...a) => a.map(q => q * K), ph = frame ? 1 : 0;
    for (const n of ['s1', 's2', 'tmp', 'A', 'Q']) this.target(n, w, h, 1);
    const one = this.prog('b1', MO.VS0, FROM_MASK), two = this.prog('b2', MO.VS0, FROM_ART), again = this.prog('b3', MO.VS0, AGAIN);
    this.into('tmp', w, h, one, ['mask'], { dir: [o, 0], sig: s(.55, 1.6, .35, 1.7) }); this.into('s1', w, h, again, ['tmp'], { dir: [0, v], sig: s(.55, 1.6, .35, 1.7) });
    const g2 = s(3.25, 1.3, frame ? .55 : 1, .6); this.into('tmp', w, h, two, ['mask', 'edge', 'C'], { dir: [o, 0], sig: g2 }); this.into('s2', w, h, again, ['tmp'], { dir: [0, v], sig: g2 });
    this.into('A', w, h, this.prog('merge', MO.VS0, MERGE), ['s1', 's2'], { photo: ph }); const R = 4.5 * K;
    this.into('tmp', w, h, this.prog('edge', MO.VS0, EDGE), ['s1', 's2'], { photo: ph, R, dir: [o, 0] }); this.into('Q', w, h, this.prog('dome', MO.VS0, DOME), ['tmp'], { R, dir: [0, v] }); const q = s(.95, .95, .95, .95);
    this.into('tmp', w, h, again, ['Q'], { dir: [o, 0], sig: q }); this.into('Q', w, h, again, ['tmp'], { dir: [0, v], sig: q }); for (const n of ['s1', 's2', 'tmp', 'mask']) { gl.deleteTexture(this.t[n]); delete this.t[n]; }

    /* 現れる時刻の地図 */
    const at = n => piece.birth[page][n.id], P = []; for (const n of X.notes) { P.push(n.x, n.y, n.x, n.y, at(n), 16, 0, 0); if (n.long) P.push(n.x, n.y, n.x + n.dur * L.dx, n.y, at(n), 6, .04, 0); }
    for (const g of groups) {
      const x0 = g.sx(g.chords[0]), wd = g.sx(g.chords[g.chords.length - 1]) - x0 || 1, end = c => g.a + (g.b - g.a) * (g.sx(c) - x0) / wd; let prev = null;
      for (const c of g.chords) { const k = Math.min(...c.notes.map(at)), xx = g.sx(c); P.push(xx, g.up ? c.bot : c.top, xx, end(c), k, g.chords.length > 1 ? 4 : 9, .1, 0); if (prev) P.push(g.sx(prev[0]), end(prev[0]), xx, end(c), Math.max(k, prev[1]), 7, .1, 0); prev = [c, k]; }
    }
    cells.forEach(([cx, wd], i) => P.push(cx + wd / 2, 25, cx + wd / 2, 41, piece.marks[i], wd / 2 + 1.5, 0, 1));
    const dw = Math.round(L.W * 1.25), dh = Math.round(L.H * 1.25), buf = G.buffer(new Float32Array(P)), vao = G.vao([[0, 2, G.quad, 0, 0, 0], [1, 4, buf, 8, 0, 1], [2, 4, buf, 8, 4, 1]]), z = gl.createRenderbuffer(), bp = this.prog('birth', BV, BF);
    this.target('D', dw, dh, 0, 1); gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, dw, dh); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.t.D, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
    const span = this.span = Math.max(64, piece.total + 4), rest = (piece.parts[3].from * .4 + piece.parts[3].to * .6) / span * 255; gl.viewport(0, 0, dw, dh); gl.clearColor(Math.floor(rest) / 255, rest % 1, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND); bp.set({ page: [L.W, L.H], span }); gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, P.length / 8); gl.disable(gl.DEPTH_TEST);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteRenderbuffer(z); gl.deleteBuffer(buf); gl.deleteVertexArray(vao);

    /* 熱としずく */
    const Z = [], note = X.notes, col = n => n.glow.map(v => v / 255); for (const e of piece.hits) if (e.page === page && e.v > 0) { const n = note[e.id]; Z.push(n.x, n.y, e.t, .95 + .75 * e.v, ...col(n), .35 + .65 * e.v); }
    const lamp = (i, t, v, life) => Z.push(cells[i][0] + cells[i][1] / 2, 34, t, life, 1, .85, .55, v); for (let i = 0; i < 10; i++) lamp(i, piece.marks[i], .7, .6);
    for (const b of piece.tolls) lamp([12, 13, 15, 16, 18, 19][b.i], b.t, .55 + 1.3 * Math.min(1, b.v * 2.4), 1.6);   // 時刻の旋律が鳴るたびに、その数字が光る
    if (this.heat) { gl.deleteBuffer(this.heat); gl.deleteVertexArray(this.hv); }
    this.free0 = Z.length / 8; this.turn = 0; for (let i = 0; i < SPARE; i++) Z.push(0, 0, 1e6, 1, 0, 0, 0, 0);
    this.heat = G.buffer(new Float32Array(Z)); this.hv = G.vao([[0, 2, G.quad, 0, 0, 0], [1, 4, this.heat, 8, 0, 1], [2, 4, this.heat, 8, 4, 1]]); this.hn = Z.length / 8; this.ew = 300; this.eh = Math.round(300 * this.F.h / this.F.w); this.target('E', this.ew, this.eh, 1);
    const r = MO.rng(5); this.spray ||= new MO.Drops(G); this.spray.load(L, note.map(n => { const pace = .52 + .2 * r(); return { ...n, pace, born: at(n) - MO.LANDS * pace, fall: 13 + 30 * r() * r(), lean: (r() - .5) * 7 }; }), [], [], 4);
    this.made = 2;
    if (paper) { this.t.P ||= gl.createTexture(); G.tex(7, this.t.P, g => g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, paper)); }
  }
  /* 触れて弾いた音の光。t秒目に (x, y) が光る。空きの枠を順に使い回す */
  spark(x, y, t, c, v) { if (this.made < 2) return; const { gl } = this.G; gl.bindBuffer(gl.ARRAY_BUFFER, this.heat); gl.bufferSubData(gl.ARRAY_BUFFER, (this.free0 + this.turn++ % SPARE) * 32, new Float32Array([x, y, t, .95 + .75 * v, c[0] / 255, c[1] / 255, c[2] / 255, .35 + .65 * v])); gl.bindBuffer(gl.ARRAY_BUFFER, null); }
  /* t秒目の明かり。曲の場面に合わせて決める */
  light(t) {
    const { parts, beats, total } = this.piece, [, song, off, peak, end] = parts.map(p => p.from), up = (a, b) => MO.ease(clamp((t - a) / (b - a), 0, 1)); let glint = -9, beat = 0;
    for (const s of [song, off, peak, end, total - 3.4]) if (t >= s && t < s + 2.2) glint = (t - s) / 2.2 * 1.9 - .25;   // 場面の変わり目に、光が板を横切る
    for (const b of beats) if (b <= t) beat = Math.exp((b - t) * 5.5); const rest = 1 - up(total - 3, total);
    return { front: t < 1.5 ? .02 + .98 * Math.pow(Math.max(0, t) / 1.5, 1.25) : 1 + (t - 1.5) * .8, dusk: (.42 * up(2, song + 1) - .12 * up(off - 1, off + 1) + .7 * up(peak - 2.2, peak + .3)) * (1 - up(end, total - 1.5)), beat, glint, sway: [.42 * Math.sin(t * .31 + .4) * rest, .4 * Math.sin(t * .23) * rest] };
  }
  /* t秒目の姿を描く。width=横幅のドット数、tilt=指で動かした光の向き、shift=横にずらす量 (1で枠1つぶん)、over=先に描いた板を残す */
  draw(t, { width = 720, look = this.look, from = null, wipe = 1, tilt = [0, 0], rich = 1, shift = 0, over = false } = {}) {
    const { G, F, L } = this, { front, dusk, beat, glint, sway } = this.light(t), { gl } = G, height = Math.round(width * F.h / F.w), px = width / F.w;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.t.E, 0); gl.viewport(0, 0, this.ew, this.eh); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    this.prog('heat', HV, HF).set({ F: [F.x, F.y, F.w, F.h], t }); gl.bindVertexArray(this.hv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.hn); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    G.size(width, height); if (shift && !over) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); } gl.viewport(Math.round(shift * width * 1.03), 0, width, height); ['A', 'Q', 'B', 'C', 'D', 'E', 'P'].forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.t[n] || this.t.E); });
    const lay = (k, w) => { const p = this.material(k); p.set({ F: [F.x, F.y, F.w, F.h], page: [L.W, L.H], tilt: [tilt[0] + sway[0], tilt[1] + sway[1]], t, span: this.span, res: height, front, glint, beat, dusk, wipe: w, rich }); gl.disable(gl.BLEND); if (w < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } if (height < 2000) return G.full(); gl.enable(gl.SCISSOR_TEST); for (let y = 0; y < height; y += 240) { gl.scissor(0, y, width, 240); G.full(); gl.flush(); } gl.disable(gl.SCISSOR_TEST); };   // 大きな絵は帯に分けて描き、機器に負担をかけない
    if (from && wipe < 1) { lay(from, 1); lay(look, wipe); } else lay(look, 1);
    if (t < this.piece.total && front > .9) { const c = { candy: [1, 1, 1, 0], gold: [1, .74, .32, 1], silver: [.9, .94, 1, 1], liquid: [.93, .95, 1, .6] }[look]; this.spray.draw(t, px, { metal: 1, lite: !rich, at: F, tint: c }); }
    return G.canvas;
  }
};
})(window);
