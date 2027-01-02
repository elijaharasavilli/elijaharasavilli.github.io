/* The film: one camera shot through a real 3D world. Scroll moves the camera.
   You never need to change this file to add a project. Change projects.js. */
import * as THREE from "three";
import { Reflector } from "./reflector.js";
import { doorKit, hang, rooms } from "./doors.js";
import { projects, story, years, me } from "../projects.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const lerp = (a, b, t) => a + (b - a) * t;
const rgb = h => new THREE.Color(h);
const DARK = "#0a0303";

/* ---------- shared shader parts ---------- */
const NOISE = `float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}`;
const FOG = `uniform vec3 fogC;uniform float fogD;vec3 fog(vec3 c,vec3 w){return mix(fogC,c,exp(-distance(w,cameraPosition)*fogD));}`;
const VERT = `varying vec2 v;varying vec3 w,N,o;void main(){v=uv;o=position;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;N=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}`;
const HEAD = `precision highp float;varying vec2 v;varying vec3 w,N,o;uniform float time;${NOISE}${FOG}`;

export async function startFilm({ canvas, caps, track, onInk, onReady }) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  THREE.ColorManagement.enabled = false;
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  const cam = new THREE.PerspectiveCamera(40, 1, .08, 260), scene = new THREE.Scene();
  scene.background = rgb(DARK);
  const G = { time: { value: 0 }, fogC: { value: rgb(DARK) }, fogD: { value: .05 } };

  /* ---------- load ---------- */
  const loader = new THREE.TextureLoader();
  const load = (url, rep) => new Promise((ok, no) => loader.load(url, t => {
    t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
    if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    ok(t);
  }, undefined, () => no(new Error("Could not load " + url))));
  const T = {}, need = { me: "img/me.webp", walk: "img/walk.webp" };
  const jobs = Object.entries(need).map(async ([k, u]) => { T[k] = await load(u); });
  jobs.push(load("img/wall.jpg", true).then(t => { T.wall = t; T.plaster = t.clone(); T.plaster.anisotropy = 1; T.plaster.needsUpdate = true; }));
  years.forEach((y, i) => { if (y.img) jobs.push(load(y.img).then(t => { T["y" + i] = t; })); });
  projects.forEach((p, i) => jobs.push(load(p.img).then(t => { T["p" + i] = t; })));
  let font;
  jobs.push(fetch("js/glyphs.json").then(r => r.json()).then(j => { font = j; }));
  await Promise.all(jobs);

  /* ---------- small builders ---------- */
  const mat = (frag, uniforms = {}, opt = {}) => new THREE.ShaderMaterial({ vertexShader: opt.vert || VERT, fragmentShader: HEAD + frag, uniforms: { ...G, ...uniforms }, ...opt.o });
  const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); parent.add(k); return k; };

  // letters as real 3D blocks. Fits the word into w and stretches the height up to h.
  function word(text, w, h, depth, stretch = 9) {
    const s = 1 / font.cap, list = []; let pen = 0, lo = 1e9, hi = -1e9;
    for (const ch of text) {
      const g = font.g[ch] || font.g[" "], path = new THREE.ShapePath();
      let a = 1e9, b = -1e9; const X = n => { const q = (n + pen) * s; a = Math.min(a, q); b = Math.max(b, q); return q; };
      for (const c of g.d) {
        if (c[0] === "m") path.moveTo(X(c[1]), c[2] * s);
        else if (c[0] === "l") path.lineTo(X(c[1]), c[2] * s);
        else path.quadraticCurveTo((c[1] + pen) * s, c[2] * s, X(c[3]), c[4] * s);
      }
      if (g.d.length) { list.push(path); lo = Math.min(lo, a); hi = Math.max(hi, b); }
      pen += g.w;
    }
    const sx = w / (hi - lo), sy = Math.min(h, sx * stretch);
    const geos = list.map(p => {
      const g = new THREE.ExtrudeGeometry(p.toShapes(), { depth: 1, bevelEnabled: false, curveSegments: 7 });
      // bevel made by hand after the stretch, so it stays even
      g.dispose();
      const shapes = p.toShapes().map(q => {
        const f = v2 => new THREE.Vector2((v2.x - lo) * sx, v2.y * sy), e = q.extractPoints(7), n = new THREE.Shape(e.shape.map(f));
        n.holes = e.holes.map(hh => new THREE.Path(hh.map(f))); return n;
      });
      const bv = Math.min(.022, sy * .012);
      return new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 2, curveSegments: 1 });
    });
    return { geos, w, h: sy };
  }
  const letterMat = (ramp, w, h, o = {}) => mat(`uniform vec3 r0,r1,r2,r3,warm;uniform float W,H,flat_,lit;uniform sampler2D wall;
    void main(){float t=o.x/W;vec3 b=t<.3?mix(r0,r1,t/.3):t<.62?mix(r1,r2,(t-.3)/.32):mix(r2,r3,(t-.62)/.38);
    vec3 n=normalize(N),V=normalize(cameraPosition-w),L=normalize(vec3(-.55,.42,.72));float d=max(dot(n,L),0.);
    float g=texture2D(wall,o.xy*vec2(.16,.3)).r;float up=clamp(o.y/H,0.,1.);
    float front=smoothstep(.5,.95,n.z);
    vec3 face=b*mix(mix(.42,1.42,g),1.,flat_)*mix(mix(.46,1.12,up),1.,flat_)*(.45+.78*d);
    vec3 side=b*(.13+.62*max(dot(n,normalize(vec3(-.9,.35,.1))),0.));
    vec3 c=mix(side,face,front);c+=warm*pow(max(dot(reflect(-L,n),V),0.),22.)*.55*(1.-front*.6);
    c+=warm*(1.-front)*front*1.6;
    gl_FragColor=vec4(fog(c*lit,w),1.);}`,
    { r0: { value: rgb(ramp[0]) }, r1: { value: rgb(ramp[1]) }, r2: { value: rgb(ramp[2]) }, r3: { value: rgb(ramp[3]) }, warm: { value: rgb(o.warm || "#ff9a5a") }, W: { value: w }, H: { value: h }, flat_: { value: o.flat || 0 }, lit: { value: o.lit ?? 1 }, wall: { value: T.wall } });

  // a cut-out photo, shown exactly as it is: flat, no bending, no added light, no colour change
  function person(key, h) {
    const t = T[key], w = h * t.image.width / t.image.height, u = { t: { value: t }, a: { value: 1 }, bw: { value: me.photo === "bw" ? 1 : 0 } };
    const m = mat(`uniform sampler2D t;uniform float a,bw;void main(){vec4 c=texture2D(t,v);if(c.a<.01)discard;vec3 k=mix(c.rgb,vec3(dot(c.rgb,vec3(.35,.5,.15))),bw);gl_FragColor=vec4(k,c.a*a);}`, u, { o: { transparent: true, depthWrite: false } });
    const k = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); k.userData = { w, h, u }; return k;
  }
  const shadowMat = (tex, a) => mat(`uniform sampler2D t;uniform float a;void main(){float s=0.;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec2 q=(v-.5)*1.2+.5+vec2(float(i)*.034,float(j)*.014);s+=texture2D(t,q,3.5).a*step(0.,q.x)*step(q.x,1.)*step(q.y,1.)*step(0.,q.y);}gl_FragColor=vec4(.03,.004,0.,s/25.*a);}`, { t: { value: tex }, a: { value: a } }, { o: { transparent: true, depthWrite: false } });
  const glowMat = (body, u = {}, blending = THREE.AdditiveBlending) => mat(`uniform float a;${Object.entries(u).map(([q, x]) => `uniform ${x.value.isColor ? "vec3" : "float"} ${q};`).join("")}void main(){${body}}`, { a: { value: 1 }, ...u }, { o: { transparent: true, depthWrite: false, blending, side: THREE.DoubleSide } });
  const smoke = (parent, w, h, x, y, z, a, col = "1.,.36,.13") => { const m = add(parent, new THREE.PlaneGeometry(w, h), glowMat(`float f=fbm(vec2(v.x*5.+time*.045+${(-z).toFixed(2)},v.y*2.2-time*.02));f*=fbm(vec2(v.x*2.-time*.03,v.y*1.4+3.));gl_FragColor=vec4(vec3(${col})*smoothstep(.10,.5,f)*sin(v.x*3.1416)*pow(max(0.,1.-v.y),1.3)*smoothstep(0.,.2,v.y)*a*exp(-distance(w,cameraPosition)*.02),1.);`), x, y, z); m.material.uniforms.a.value = a; return m; };

  const screenFrag = `uniform sampler2D t;uniform vec3 edge;uniform float lit;void main(){vec3 n=normalize(N);vec3 c=texture2D(t,v).rgb;float f=step(.5,abs(o.z-ZF)<.004?1.:0.);
    vec3 V=normalize(cameraPosition-w);float gl=pow(1.-max(dot(n,V),0.),3.)*.18;c=mix(edge*(.35+.65*max(n.x*-.6+n.y*.8,0.)),c*lit+gl,f);gl_FragColor=vec4(fog(c,w),1.);}`;
  // a thick screen: picture on the front, coloured edges
  function slab(tex, w, h, d, edge = "#120807", lit = 1) {
    const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, -d / 2);
    return new THREE.Mesh(g, mat(screenFrag.replace("ZF", "0."), { t: { value: tex }, edge: { value: rgb(edge) }, lit: { value: lit } }));
  }

  /* ---------- the world, rebuilt when the window changes shape ---------- */
  let world, keys, beats, acts, end, P, W, H, vh, dpr, floor, bgKeys, fx = [0, 0]; const own = [];
  function build() {
    W = innerWidth; H = Math.max(canvas.clientHeight, 300);
    const asp = W / H; P = asp < .9; vh = innerHeight * .8;
    const phone = matchMedia("(pointer:coarse)").matches;
    dpr = Math.min(devicePixelRatio || 1, phone ? 2 : 1.75); if (W * H * dpr * dpr > 5.2e6) dpr = Math.sqrt(5.2e6 / (W * H));
    gl.setPixelRatio(dpr); gl.setSize(W, H, false);
    const FOV = P ? 50 : 38; cam.fov = FOV; cam.aspect = asp;
    const Hv = d => 2 * d * Math.tan(FOV * Math.PI / 360), Wv = d => Hv(d) * asp;
    if (world) { own.splice(0).forEach(x => x.dispose()); world.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); floor.dispose?.(); scene.remove(world); }
    world = new THREE.Group(); scene.add(world);
    keys = []; bgKeys = []; beats = []; acts = [];
    let t = 0; const key = (p, z, x, y, yaw = 0, pitch = 0, sh = 0, fd = .05) => keys.push([p, z, x, y, yaw, pitch, sh, fd]);
    const zones = [];

    /* 1. HIS NAME. He stands in front, the letters slam down behind him. */
    const hero = new THREE.Group(); world.add(hero);
    const cy = 1.5, D = 6, py = (f, d, sh = 0) => cy + (.5 - f - sh) * Hv(d);
    const RED = ["#ffb877", "#ff5f28", "#ee3a1d", "#a81e12"];
    const back = add(hero, new THREE.PlaneGeometry(60, 30), glowMat(`vec2 p=(v-.5)*vec2(60.,30.);float r=length((p-vec2(-2.4,1.2))*vec2(.62,1.));vec3 c=vec3(.30,.055,.026)*exp(-r*r*.07)+vec3(.05,.01,.008)*exp(-abs(p.x-6.)*.2);c*=.8+.4*fbm(p*.5+time*.03);gl_FragColor=vec4(c+vec3(.035,.010,.009),a);`, {}, THREE.NormalBlending), 0, 4, -4.5);
    back.renderOrder = -2;
    const man = person("me", 1); let mh, md;
    if (P) { mh = cy / (1 - (.5 - .285) / .86); md = mh / .86 / Hv(1); } else { mh = cy / (1 - (.5 - .115) / 1.16); md = mh / 1.16 / Hv(1); }
    const man1 = person("me", mh); man.geometry.dispose(); man.material.dispose();
    man1.position.set(0, mh / 2, D - md); man1.renderOrder = 6; hero.add(man1);
    const lt = P ? .094 : .10, lh = P ? .268 : .755, LH = lh * Hv(D), LW = Wv(D) * .94, Ly = P ? py(lt + lh, D) : Math.max(0, py(lt + lh, D));
    const gap = P ? 0 : mh * .374 * (D / md) * .33, half = LW / 2 - gap, blocks = [];
    const ink1 = me.first.slice(0, me.split), ink2 = me.first.slice(me.split);
    const place = (txt, x, w, side) => { const wd = word(txt, w, LH, .55), m = letterMat(RED, LW, wd.h); wd.geos.forEach(g => { g.translate(x + LW / 2, 0, 0); const b = add(hero, g, m, -LW / 2, Ly, -.55); b.userData.side = side; blocks.push(b); }); };
    if (P) { const all = word(me.first, LW, LH, .5), m = letterMat(RED, LW, all.h); all.geos.forEach((g, i) => { const b = add(hero, g, m, -LW / 2, Ly, -.5); b.userData.side = i < me.split ? -1 : 1; blocks.push(b); }); }
    else { place(ink1, -LW / 2, half, -1); place(ink2, gap, half, 1); }
    const sk = D / md * .98, sh1 = add(hero, new THREE.PlaneGeometry(man1.userData.w * sk * 1.2, mh * sk * 1.2), shadowMat(T.me, .8), LW * (P ? .045 : .035), cy + (mh / 2 - cy) * sk - .06, .05); sh1.renderOrder = 1;
    const puffs = blocks.map(b => { b.geometry.computeBoundingBox(); const bb = b.geometry.boundingBox, m = add(hero, new THREE.PlaneGeometry(2.6, 1.3), glowMat(`vec2 p=(v-vec2(.5,.12))*vec2(2.,1.7);float r=length(p);float f=fbm(v*vec2(6.,4.)+a*3.);gl_FragColor=vec4(vec3(.95,.42,.2),smoothstep(1.,.1,r/(.35+a))*smoothstep(.25,.75,f)*(1.-a)*.55*step(.001,a));`, {}, THREE.NormalBlending), (bb.min.x + bb.max.x) / 2 - LW / 2, Ly + .5, .25); m.material.uniforms.a.value = 0; m.renderOrder = 2; return m; });
    smoke(hero, 16, 3.4, 0, 1.3, .7, .42).renderOrder = 3; smoke(hero, 12, 1.9, 0, .7, D - md + .5, .1).renderOrder = 7;
    const beam = add(hero, new THREE.PlaneGeometry(9, 9), glowMat(`float x=v.x+v.y*.55-.75;float s=smoothstep(.32,.0,abs(x))*smoothstep(0.,.4,v.y)*smoothstep(1.,.75,v.y);gl_FragColor=vec4(vec3(1.,.5,.24)*s*.17*(.7+.6*fbm(v*4.+time*.05)),1.);`), -2.2, 2.6, 1); beam.renderOrder = 4;
    // dust in the light
    const N = P ? 160 : 320, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - .5) * 9; pos[i * 3 + 1] = Math.random() * 4.4; pos[i * 3 + 2] = Math.random() * 6 - .5; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: { ...G, px: { value: H * dpr } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `uniform float time,px;varying float k;void main(){vec3 p=position;p.x+=sin(time*.12+position.y*3.)*.35;p.y+=sin(time*.16+position.x*4.)*.25;vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;k=.35+.65*sin(time*.6+position.x*9.);gl_PointSize=clamp(px*.0045/-m.z,1.,px*.008);}`, fragmentShader: `varying float k;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.62,.34)*smoothstep(.5,.0,d)*k*.5,1.);}` })); dust.frustumCulled = false; dust.renderOrder = 8; hero.add(dust);
    key(0, D, 0, cy); key(.35, D - .35, 0, cy); beats.push({ id: "top", a: -1, b: .42 });
    const side = P ? .62 : .95;
    key(.6, D - md * .22, side * .22, cy - .1, .03, .02); key(.88, D - md * .64, side * .74, cy - .28, .07, .05); key(1.14, D - md - .3, side, cy - .42, .13, .07); key(1.55, .6, .2, cy - .3, 0, .03);
    acts.push((p, time) => {
      hero.visible = p < 2.1; if (!hero.visible) return 0; let shake = 0;
      const o = ss(.75, 1.6, p);
      blocks.forEach((b, i) => {
        const s = time - .15 - i * .17, q = clamp(s / .32); b.position.y = Ly + (1 - q * q) * 7; b.position.x = -LW / 2 + b.userData.side * o * (P ? 1.7 : 1.9); b.rotation.y = 0; b.visible = s > 0;
        const h = s - .32; if (h > 0 && h < .9) { shake += Math.exp(-h * 9) * .035; puffs[i].material.uniforms.a.value = h / .9; } else puffs[i].material.uniforms.a.value = 0;
      });
      sh1.material.uniforms.a.value = .8 * ss(.5, 1.5, time) * (1 - ss(.35, .8, p)); back.material.uniforms.a.value = 1 - ss(1.0, 1.75, p); back.material.uniforms.a.value *= ss(-.2, .8, time);
      man1.material.uniforms.a.value = ss(.25, .8, cam.position.z - man1.position.z);
      return shake;
    });

    /* 2. THE CORRIDOR. Every project hangs here. He is waiting inside. */
    const C = P ? -11.4 : -11.8, X = P ? 1.95 : 3.5, SW = P ? 3.6 : 4.9, SH = SW * .625, GAP = SW + .42, z0 = P ? 1.6 : 1.5;
    const hall = new THREE.Group(); hall.position.z = C; world.add(hall);
    const per = Math.max(4, Math.ceil(projects.length / 2)), hallMats = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i < per; i++) {
      const j = (i * 2 + (s ? 0 : 1) + (i * 2 >= projects.length ? 1 : 0)) % projects.length, g = new THREE.Group(), m = slab(T["p" + j], SW, SH, .12, "#150807", .96); m.position.y = .42; g.add(m); hallMats.push(m.material);
      const led = mat(`uniform float lit;void main(){gl_FragColor=vec4(fog(vec3(1.,.5,.24)*lit,w),1.);}`, { lit: { value: 1 } }); add(g, new THREE.BoxGeometry(SW + .1, .035, .05), led, 0, .32, 0); hallMats.push(led);
      g.position.set(s ? X : -X, 0, z0 - i * GAP); g.rotation.y = s ? -Math.PI / 2 : Math.PI / 2; hall.add(g);
    }
    const zE = C + z0 - (per - .5) * GAP - 1.1;
    const rays = add(hall, new THREE.PlaneGeometry(30, 20), glowMat(`vec2 p=(v-.5)*vec2(30.,20.);float r=length(p*vec2(1.,.8));gl_FragColor=vec4(vec3(1.,.34,.08)*(exp(-r*.42)*1.15+exp(-r*.17)*.2)*a,1.);`), 0, 2.4, zE - C + .5);
    for (const [z, a] of [[-12, 1.1], [-6, .8], [-1, .5]]) smoke(hall, 22, 4.6, 0, 2, z, a);
    const mw = P ? 3.0 : 2.95, mz = P ? 1.7 : 1.9, man2 = person("walk", mw); man2.position.set(0, mw / 2 - .02, mz); man2.renderOrder = 5; hall.add(man2);
    const ft = add(hall, new THREE.PlaneGeometry(2.6, 1.1), glowMat(`vec2 p=(v-.5)*2.;gl_FragColor=vec4(0.,0.,0.,smoothstep(1.,0.,length(p))*.75*a);`, {}, THREE.NormalBlending), .1, .012, mz + .05); ft.rotation.x = -Math.PI / 2; ft.renderOrder = 4;
    const cz = C + (P ? 7.6 : 8.3), c2 = P ? .85 : 1.35;
    key(2.2, cz, 0, 1.75, 0, 0, P ? -.02 : 0, .012); key(2.65, cz - .5, 0, 1.72, 0, 0, P ? -.02 : 0, .012); beats.push({ id: "work", a: 1.95, b: 2.8 });
    key(3.2, C + mz + 1.7, -c2 * .82, 1.2, -.12, .03, 0, .012); key(3.6, C + mz - 1.2, -c2 * .6, .85, P ? -.46 : -.42, .07, 0, .014);
    const L1 = zE - C; key(4.15, C + L1 * .45, .35, 1.15, P ? .42 : .38, .04, 0, .014); key(4.7, C + L1 * .8, 0, 1.9, 0, -.03, 0, .012); key(5.1, zE + .3, 0, 2.2, 0, -.05, 0, .008);
    acts.push(p => { hall.visible = p > .7 && p < 5.35; const k = ss(.75, 1.7, p); hallMats.forEach(m => { m.uniforms.lit.value = k; }); rays.material.uniforms.a.value = k * (1 - ss(3.9, 4.9, p) * .85); man2.material.uniforms.a.value = k * ss(.25, .9, cam.position.z - (C + mz)); ft.material.uniforms.a.value = man2.material.uniforms.a.value; });
    t = 5.1;

    /* 3. ONE ROOM FOR EACH BIG PROJECT. Its screen is the door to the next room. */
    const big = projects.map((p, i) => ({ ...p, i })).filter(p => p.big), small = projects.map((p, i) => ({ ...p, i })).filter(p => !p.big);
    const DR = P ? 10 : 10.4, RW = clamp(Wv(DR) * .9, 3, P ? 4.7 : 15), RH = P ? 5.6 : 6.5, RL = DR + 3.4, dw = P ? RW * .87 : Math.min(RW * .5, 6), dh = dw * .625, shR = P ? .1 : -.05, ry = P ? 2.0 : 2.75;
    const hole = (w, h, x, hw, hh) => { const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(a => new THREE.Vector2(...a))); s.holes.push(new THREE.Path([[x - hw / 2, .001], [x - hw / 2, hh], [x + hw / 2, hh], [x + hw / 2, .001]].map(a => new THREE.Vector2(...a)))); const g = new THREE.ExtrudeGeometry(s, { depth: .3, bevelEnabled: false }); g.translate(0, 0, -.3); return g; };
    const doorW0 = P ? 2.7 : 4.4;
    const dark = add(world, hole(40, 14, 0, doorW0, 3.3), mat(`void main(){vec3 c=vec3(.055,.016,.011);c+=vec3(.5,.13,.04)*exp(-max(length(w.xy-vec2(0.,1.6))-1.5,0.)*.9)*.55;gl_FragColor=vec4(fog(c,w),1.);}`), 0, 0, zE);
    acts.push(p => { dark.visible = p < 5.4; });
    const KINDS = Object.keys(rooms), kind0 = (b, n) => b.door || KINDS[n % KINDS.length], kit = doorKit({ mat, add, glowMat, slab, P, G, own }); fx[0] = t;
    let z = zE - .3;
    big.forEach((b, n) => {
      const far = z - RL, cx = P ? 0 : (n % 2 ? -1 : 1) * RW * .215, nx = big[n + 1], nextC = nx ? nx.wall : "#2a0a05", room = new THREE.Group(); world.add(room);
      const u = { col: { value: rgb(b.wall) }, nxt: { value: rgb(nextC) }, op: { value: 0 }, dm: { value: 1 }, wt: { value: T.plaster }, R: { value: new THREE.Vector4(RW, RH, far, z) }, dr: { value: new THREE.Vector3(cx, dh / 2, far) } };
      const wall = mat(`uniform sampler2D wt;uniform vec3 col,nxt,dr;uniform float op,dm;uniform vec4 R;void main(){vec3 n=abs(N);float a=1.;
        if(n.x<.5)a*=1.-.30*exp(-(R.x*.5-abs(w.x))*1.5);if(n.y<.5){a*=1.-.34*exp(-w.y*1.7);a*=1.-.24*exp(-(R.y-w.y)*1.5);}if(n.z<.5){a*=1.-.34*exp(-(w.z-R.z)*1.3);}
        float s=n.x>.5?.84:n.y>.5?.9:1.;a*=.93+.12*smoothstep(R.y,0.,abs(w.y-R.y*.62)*1.6);
        vec2 pq=n.x>.5?w.zy:n.y>.5?w.xz:w.xy;if(cameraPosition.y>0.){float pl=texture2D(wt,pq*.42).r,pr=texture2D(wt,pq*.42+.0022).r;a*=1.+clamp((pl-pr)*.55,-.06,.06);} // the mirror in the floor does not need the plaster

        vec2 jd=abs(w.xy-vec2(dr.x,dr.y))-vec2(${(dw / 2).toFixed(3)},${(dh / 2).toFixed(3)});if(n.z>.5)a*=1.-.22*exp(-length(max(jd,0.))*5.)*(1.-op);
        vec3 V=normalize(cameraPosition-w);a*=1.+.10*pow(1.-abs(dot(normalize(N),V)),3.);
        vec3 c=col*a*s*dm;vec3 q=w-dr;float sp=exp(-max(length(q*vec3(1.,1.,.8))-1.4,0.)*.75)*op;c=mix(c,nxt*1.05,sp*.6);
        if(w.z<R.z-.02)c=mix(col*.55*dm,nxt,op*.75);gl_FragColor=vec4(fog(c,w),1.);}`, u, { o: { side: THREE.DoubleSide } });
      add(room, hole(RW, RH, cx, dw, dh), wall, 0, 0, far);
      const sideG = new THREE.PlaneGeometry(RL, RH); const l = add(room, sideG, wall, -RW / 2, RH / 2, (z + far) / 2); l.rotation.y = Math.PI / 2; const r = add(room, sideG, wall, RW / 2, RH / 2, (z + far) / 2); r.rotation.y = -Math.PI / 2;
      const c = add(room, new THREE.PlaneGeometry(RW, RL), wall, 0, RH, (z + far) / 2); c.rotation.x = Math.PI / 2;
      zones.push([z, far - .3, b.wall, 1]);
      // the name on the wall
      const nw = RW * .915, top = P ? Math.min(1.75, RW * .46) : 1.85, wd = word(b.name, nw, top, .34, P ? 2.3 : 1.5), hh = wd.h, col = b.title || b.ink, ny = dh + (P ? .34 : Math.max(.3, (RH - dh - hh) * .34)), names = [];
      const lm = letterMat([col, col, col, col], nw, hh, { flat: .8, warm: b.wall, lit: 1.08 }); wd.geos.forEach(g => names.push(add(room, g, lm, -nw / 2, ny, far)));
      // the door
      const door = new THREE.Group(); door.position.set(cx, 0, far); room.add(door); let open;
      const tx = T["p" + b.i], kind = kind0(b, n);
      const zi = zones.length - 1, zc0 = rgb(b.wall), outS = cx ? Math.sign(cx) : 1;
      const act = (rooms[kind] || (kind === "bars" ? null : rooms.swing))?.(kit, { door, room, tex: tx, dw, dh, n, out: outS, wall: b.wall, next: nextC, RW, RH, RL, far, names, light: v => { u.dm.value = v; floor.material.uniforms.zcol.value[zi].copy(zc0).multiplyScalar(v); } });
      if (kind !== "crash" && kind !== "bars") open = null;
      else if (kind === "bars") {
        const nb = P ? 9 : 14, bw = dw / nb, bars = [], ht = [.42, .55, .5, .7, .62, .95, .74, 1, .82, .6, .86, .68, .45, .58];
        for (let i = 0; i < nb; i++) { const g = new THREE.BoxGeometry(bw, dh, .5); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / nb); g.translate(0, dh / 2, -.25); const m = add(door, g, mat(screenFrag.replace("ZF", "0."), { t: { value: tx }, edge: { value: rgb("#a9d818") }, lit: { value: 1 } }), (i + .5) * bw - dw / 2, 0, .02); bars.push(m); }
        open = o => bars.forEach((m, i) => { const v1 = ht[i % 14] * .8; m.scale.x = 1 - .012 * Math.min(1, o * 8); m.position.y = -dh * (1 - v1) * ss(0, .42, o) - dh * v1 * 1.03 * ss(.5 + (i * 5 % nb) / nb * .16, .82 + (i * 5 % nb) / nb * .16, o); });
      } else {
        const nx_ = P ? 11 : 16, ny_ = 10, pt = [], rnd = (a => () => (a = (a * 16807) % 2147483647) / 2147483647)(77 + n);
        for (let j = 0; j <= ny_; j++) for (let i = 0; i <= nx_; i++) pt.push([(i + (i && i < nx_ ? rnd() * .9 - .45 : 0)) / nx_, (j + (j && j < ny_ ? rnd() * .9 - .45 : 0)) / ny_]);
        const A = [], UV = [], CE = [], RN = [], tri = (...q) => { const m = [0, 1].map(k => (q[0][k] + q[1][k] + q[2][k]) / 3), r3 = [rnd(), rnd(), rnd()]; const f = v2 => [(v2[0] - .5) * dw, v2[1] * dh]; for (const e of q) { A.push(...f(e), 0); UV.push(...e); CE.push(...f(m), 0); RN.push(...r3); } };
        for (let j = 0; j < ny_; j++) for (let i = 0; i < nx_; i++) { const a = pt[j * (nx_ + 1) + i], b1 = pt[j * (nx_ + 1) + i + 1], c1 = pt[(j + 1) * (nx_ + 1) + i], d1 = pt[(j + 1) * (nx_ + 1) + i + 1]; if (rnd() > .5) { tri(a, b1, d1); tri(a, d1, c1); } else { tri(a, b1, c1); tri(b1, d1, c1); } }
        const g = new THREE.BufferGeometry(); for (const [k, v1, s] of [["position", A, 3], ["uv", UV, 2], ["ce", CE, 3], ["rn", RN, 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(v1), s)); g.computeVertexNormals();
        const u2 = { t: { value: tx }, op: { value: 0 }, dw: { value: dw } };
        const m = add(door, g, mat(`uniform sampler2D t;varying float q1;void main(){vec3 c=texture2D(t,v).rgb;vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);float d=.45+.75*max(dot(n,normalize(vec3(-.4,.6,.7))),0.);if(!gl_FrontFacing)c=vec3(.75,.17,.12);c*=mix(1.,d,min(q1*6.,1.));gl_FragColor=vec4(fog(c,w),1.);}`, u2, {
          vert: `attribute vec3 ce,rn;uniform float op,dw;varying float q1;varying vec2 v;varying vec3 w,N,o;mat3 rot(vec3 a,float t){a=normalize(a);float s=sin(t),c=cos(t),k=1.-c;return mat3(k*a.x*a.x+c,k*a.x*a.y+a.z*s,k*a.z*a.x-a.y*s,k*a.x*a.y-a.z*s,k*a.y*a.y+c,k*a.y*a.z+a.x*s,k*a.z*a.x+a.y*s,k*a.y*a.z-a.x*s,k*a.z*a.z+c);}
          void main(){v=uv;vec2 hit=vec2(dw*.16,dw*.24);float d=distance(ce.xy,hit)/dw;float cr=smoothstep(0.,.10,op-d*.10);float q=max(0.,op-.14-d*.22)/.86;q1=max(q,cr*.12);
          mat3 R=rot(rn-.5,cr*(rn.x-.5)*.35+q*(4.+rn.y*9.));vec3 dir=normalize(vec3((ce.xy-hit)*1.3,dw*(.28+rn.z*.6)));
          vec3 p=ce+R*(position-ce)*(1.-smoothstep(.75,1.,q)*.9)+dir*(q*(5.+rn.x*9.))+vec3(0.,-q*q*4.,cr*rn.z*.09);
          o=p;N=normalize(mat3(modelMatrix)*R*vec3(0.,0.,1.));vec4 a=modelMatrix*vec4(p,1.);w=a.xyz;gl_Position=projectionMatrix*viewMatrix*a;}`, o: { side: THREE.DoubleSide },
        }), 0, 0, .02); m.frustumCulled = false; open = o => { u2.op.value = o; m.visible = o < .995; };
      }
      const a0 = t, b0 = a0 + 1.0, sgn = cx ? Math.sign(cx) : 0;
      key(a0 + .42, z - RL * .1, (n % 2 ? -1 : 1) * (P ? .3 : 1.3), P ? 3.1 : 4.1, (n % 2 ? -1 : 1) * (P ? .03 : .1), P ? -.1 : -.15, shR * .6, .004); key(b0, far + DR, 0, ry, 0, 0, shR, .003); key(b0 + .5, far + DR - .35, 0, ry, 0, 0, shR, .003); if (kind === "crash") key(b0 + .64, far + DR + .25, 0, ry - .1, 0, .01, shR, .003);
      const cv = act?.cam; key(b0 + 1.08, far + DR * .48, cx * .55, cv ? cv.mid[1] + .5 : lerp(ry, 1.4, .6), -sgn * .2, cv ? -.06 : .03, shR * .5, .003); key(b0 + 1.55, far + .1, cx, cv ? cv.end : 1.35, 0, 0, 0, .004);
      const beat = { id: "p" + b.i, a: b0 - .35, b: b0 + .72, ink: b.ink, right: cx < 0 }; beats.push(beat);
      const t0 = a0, tB = b0;
      acts.push((p, time) => {
        room.visible = p > (n ? t0 - 1.1 : 1.2) && p < tB + 1.75; if (!room.visible) return 0;
        const o = clamp((p - tB - .5) / .85), hit = act?.set(o, time, p > t0) || 0; open?.(o); beat.now = act?.ink?.(o) || ""; u.op.value = ss(.1, .8, o);
        names.forEach((m, i) => { const q = ss(0, 1, (p - (tB - 1.05) - i * .03) / .4); m.position.z = far - .5 * (1 - q); m.visible = q > 0; }); // hidden until they come, or thin lines of them show on the wall
        return hit + (kind === "crash" ? Math.exp(-Math.abs(o - .16) * 26) * .03 * (o > .05) : 0);
      });
      t = b0 + 1.55; z = far - .3;
    });

    /* 4. THE HALL. The other projects hang in the dark. */
    const DS = P ? 7 : 7.4, sw = P ? Wv(DS) * .88 : Math.min(Wv(DS) * .56, 4.8), sh = sw * .625, sy = P ? .95 : .55, hy = P ? 1.75 : 1.85, dark2 = new THREE.Group(); world.add(dark2);
    const step = DS + 2.6; let zs = z - DS - 2; const tH = t;
    small.forEach((b, n) => {
      const sd = n % 2 ? 1 : -1, x = P ? 0 : sd * Wv(DS) * .195, dir = P ? 1 : sd, piv = new THREE.Group(), make = hang[b.door] || hang.turn; piv.position.set(x, 0, zs); dark2.add(piv);
      const fit = make.fit || 1, act = make(kit, { root: piv, tex: T["p" + b.i], w: sw * fit, h: sh * fit, y: sy, dir }); if (!P) piv.rotation.y = -sd * .2;
      const led = add(piv, new THREE.BoxGeometry(sw, .035, .06), mat(`uniform float a;void main(){gl_FragColor=vec4(fog(vec3(1.,.46,.2)*a,w),1.);}`, { a: { value: 1 } }), 0, sy - .09, 0); led.scale.x = fit;
      const halo = add(piv, new THREE.PlaneGeometry(sw * 2.2, sh * 2.6), glowMat(`vec2 p=(v-.5)*vec2(2.2,2.6);float d=length(max(abs(p)-vec2(.5),0.));gl_FragColor=vec4(vec3(1.,.27,.09)*exp(-d*5.5)*.55*a,1.);`), 0, sy + sh * fit / 2, -.3); halo.scale.setScalar(fit);
      led.layers.enable(1); const zc = zs + DS, b0 = t + .85; key(t + .42, zc + 1.5, P ? .35 : -sd * 1.5, 1.15, P ? .05 : -sd * .24, .04, P ? .05 : 0, .035);
      key(b0, zc, P ? 0 : -sd * .1, hy, 0, 0, P ? .1 : 0, .035); key(b0 + .45, zc - .35, P ? 0 : -sd * .1, hy, 0, 0, P ? .1 : 0, .035); key(b0 + .9, zs + 1.2, P ? -.5 : -sd * 1.5, 1.6, P ? 0 : sd * .05, 0, 0, .035);
      beats.push({ id: "p" + b.i, a: b0 - .4, b: b0 + .6, right: x < 0 });
      acts.push((p, time) => {
        piv.visible = p > tH - .8 && p < b0 + 1.4; if (!piv.visible) return 0; const li = n ? ss(b0 - 1.38, b0 - .85, p) : 1, hit = act.set(p - b0, time, li), o = act.gone(p - b0);
        halo.material.uniforms.a.value = (1 - o) * li; led.material.uniforms.a.value = li * (1 - o); return hit;
      });
      t = b0 + .9; zs -= step;
    });
    if (small.length) smoke(dark2, 20, 4, 0, 1.8, z - 12, .6);

    fx[1] = t;

    /* 4b. ONE STORY. The projects that belong together hang on one glowing wire. */
    let zy = small.length ? zs + step - 3 : z; const chain = (story?.names || []).map(n => projects.findIndex(p => p.name === n)).filter(i => i >= 0);
    if (chain.length > 1) {
      const DC = P ? 8.6 : 8.2, n = chain.length, zq = zy - DC - 1.4, tC = t, cg = new THREE.Group(); world.add(cg);
      const cw = P ? Wv(DC) * .4 : Wv(DC) * .92 / n - .3, ch = cw * .625, spot2 = i => P ? [(i % 2 ? 1 : -1) * Wv(DC) * .23, i < 2 ? 3.35 : 1.75] : [(i - (n - 1) / 2) * (cw + .3), 1.62 + (i % 2 ? -.2 : .2)];
      const cards = chain.map((j, i) => {
        const [x, y] = spot2(i), g = new THREE.Group(); g.position.set(x, y, zq); cg.add(g); const s = slab(T["p" + j], cw, ch, .1, "#3a120a", 1); g.add(s);
        const tag = word(story.does?.[i] || projects[j].name, Math.min(cw * .78, (story.does?.[i] || projects[j].name).length * (P ? .13 : .17)), P ? .2 : .26, .05, 2.2), m = letterMat(["#ffb877", "#ff8a45", "#ff6a30", "#ff5a24"], tag.w, tag.h, { flat: .9, lit: 1.1 });
        tag.geos.forEach(q => add(g, q, m, -cw / 2, -tag.h - .14, 0)); return g;
      });
      // one glowing wire above them, and a thin thread down to every screen
      const wy = P ? 5.35 : 4.1, span = Wv(DC) * .75, pts = [-1, -.62, -.2, .22, .6, 1].map((x, i) => new THREE.Vector3(x * span, wy + [.5, -.06, .05, -.05, .05, .5][i], zq)), curve = new THREE.CatmullRomCurve3(pts), cg2 = new THREE.Group(); cg.add(cg2);
      const at = x => { let u = 0; while (u < 1 && curve.getPoint(u).x < x) u += .004; return curve.getPoint(Math.min(1, u)).y; };
      const wire = add(cg2, new THREE.TubeGeometry(curve, 160, P ? .018 : .02, 8), mat(`uniform float a;void main(){float s=fract(v.x*2.-time*.2);float k=smoothstep(0.,.02,s)*exp(-s*11.);gl_FragColor=vec4(fog(mix(vec3(.62,.2,.08),vec3(1.,.95,.8),k)*(.7+k)*a,w),1.);}`, { a: { value: 1 } }));
      cards.forEach((g, i) => { const [x, y] = spot2(i), top = at(x), len = top - y - ch; for (const q of [-1, 1]) add(g, new THREE.BoxGeometry(.011, len, .011), mat(`uniform float a;void main(){gl_FragColor=vec4(fog(vec3(.62,.24,.11),w),1.);}`, { a: { value: 1 } }), q * cw * .34, ch + len / 2, -.12); });
      const halo2 = add(cg, new THREE.PlaneGeometry(26, 14), glowMat(`vec2 p=(v-.5)*vec2(26.,14.);gl_FragColor=vec4(vec3(1.,.27,.09)*exp(-length(p*vec2(.45,1.))*.9)*.5*a,1.);`), 0, 2.5, zq - 1);
      const b0 = tC + 1.0; key(tC + .5, zq + DC + 1.4, 0, 1.9, 0, 0, P ? .09 : .07, .012); key(b0, zq + DC, 0, P ? 2.1 : 1.95, 0, 0, P ? .1 : .05, .008); key(b0 + .7, zq + DC - .45, 0, P ? 2.1 : 1.95, 0, 0, P ? .1 : .05, .008); key(b0 + 1.25, zq + 1.4, 0, 1.75, 0, 0, P ? .1 : 0, .02);
      beats.push({ id: "story", a: b0 - .4, b: b0 + .85 });
      acts.push(p => {
        cg.visible = p > tC - .5 && p < b0 + 1.7; if (!cg.visible) return 0; const o = ss(b0 + .78, b0 + 1.25, p); let k = 0;
        cards.forEach((g, i) => { const [x, y] = spot2(i), q = clamp((p - (tC - .1) - i * .13) / .3); g.position.set(x + Math.sign(x || 1) * o * Wv(DC) * .7, y + (1 - q * q) * 5, zq); g.rotation.y = -Math.sign(x || 1) * o * .9; g.rotation.z = Math.sin(G.time.value * .7 + i * 1.7) * .012; const h = p - (tC + .2) - i * .13; if (h > 0 && h < .3) k = Math.max(k, Math.exp(-h * 30) * .012); });
        const lit = ss(tC + .1, b0 - .1, p) * (1 - ss(b0 + .95, b0 + 1.25, p)); wire.material.uniforms.a.value = lit; wire.visible = lit > .01; halo2.material.uniforms.a.value = lit; return k;
      });
      t = b0 + 1.25; zy = zq - 1.2;
    }

    /* 5. THE YEARS. Giant numbers land, and the light grows. */
    const DY = P ? 7 : 7.4, yG = new THREE.Group(); world.add(yG); let zc = zy - DY - 4.5;
    const tY = t; key(t + .75, zc + DY + 3.6, 0, 1.75, 0, 0, P ? .1 : 0, .03); beats.push({ id: "about", a: t + .3, b: t + 1.12 }); key(t + 1.05, zc + DY + 3.2, 0, 1.75, 0, 0, P ? .1 : 0, .03); t += 1.05;
    const yw = P ? Wv(DY) * .88 : Math.min(Wv(DY) * .5, 6.2), yh = P ? 1.42 : 3.0, last = years.length - 1;
    years.forEach((y, n) => {
      const sd = n % 2 ? -1 : 1, x = P ? 0 : sd * Wv(DY) * .19, wd = word(y.year, yw, yh, .6), f = last ? n / last : 1, mixc = (a, b) => "#" + rgb(a).lerp(rgb(b), f).getHexString();
      const m = letterMat(["#ffb877", "#ff6a30", mixc("#e23a1c", "#ff8a45"), mixc("#8f1c10", "#ffb070")], yw, wd.h), g = new THREE.Group(), zz = zc, tx = T["y" + n];
      let fr = null, ch = 0, base = 0; if (tx) {
        const ar = tx.image.width / tx.image.height; ch = P ? Math.min(1.95, Wv(DY) * .8 / ar) : Math.min(2.12, Wv(DY) * .34 / ar); const cw = ch * ar, b = .07; base = P ? ch + b * 2 : 0;
        fr = new THREE.Group(); const pic = slab(tx, cw, ch, .05, "#1a0906", .97), box = new THREE.Mesh(new THREE.BoxGeometry(cw + b * 2, ch + b * 2, .16), mat(`void main(){vec3 n=normalize(N);vec3 c=vec3(.10,.03,.018)*(.6+.9*max(dot(n,normalize(vec3(-.5,.6,.6))),0.));c+=vec3(1.,.5,.24)*.5*step(.5,n.y);gl_FragColor=vec4(fog(c,w),1.);}`));
        pic.position.set(0, b, .1); box.position.set(0, ch / 2 + b, 0); fr.add(box, pic);
        const hl = add(fr, new THREE.PlaneGeometry(cw * 2.4, ch * 2.2), glowMat(`vec2 p=(v-.5)*vec2(2.4,2.2);float d=length(max(abs(p)-vec2(.5),0.));gl_FragColor=vec4(vec3(1.,.36,.13)*exp(-d*6.)*.45*a,1.);`), 0, ch / 2 + b, -.2); fr.userData.hl = hl;
        if (!P) for (const s of [-1, 1]) add(fr, new THREE.BoxGeometry(.012, 9, .012), mat(`void main(){gl_FragColor=vec4(fog(vec3(.45,.17,.08),w),1.);}`), s * cw * .36, ch + b * 2 + 4.5, 0);
        yG.add(fr);
      }
      const digits = wd.geos.map(k => add(g, k, m, -yw / 2, 0, P ? -.35 : -.6)); g.position.set(x, 0, zz); g.rotation.y = P ? 0 : -sd * .16; yG.add(g); if (P) g.position.z -= .05;
      const dustP = add(yG, new THREE.PlaneGeometry(yw * 1.7, 2.2), glowMat(`vec2 p=(v-vec2(.5,.1))*vec2(2.,1.6);gl_FragColor=vec4(vec3(1.,.5,.26),smoothstep(1.,.1,length(p))*smoothstep(.25,.8,fbm(v*vec2(8.,4.)+a*2.))*(1.-a)*.6*step(.001,a));`, {}, THREE.NormalBlending), x, 1 + base, zz + .35);
      const b0 = t + .95, land = n ? b0 - .95 : tY + .25; if (n) key(t + .45, zz + DY + 1.4, P ? 0 : -sd * .7, .75, P ? 0 : -sd * .08, .17, P ? .04 : 0, .02); key(b0, zz + DY, P ? 0 : -sd * .1, 1.75, 0, 0, P ? .1 : 0, .02); key(b0 + .45, zz + DY - .35, P ? 0 : -sd * .1, 1.75, 0, 0, P ? .1 : 0, .02); key(b0 + .92, zz + .8, P ? 0 : -sd * (tx ? .95 : 1.7), 1.6, 0, 0, 0, .02);
      beats.push({ id: "y" + n, a: b0 - .35, b: b0 + .6, right: x < 0 });
      acts.push(p => {
        g.visible = p > land - .1 && p < b0 + 1.4; if (fr) fr.visible = g.visible; if (!g.visible) { dustP.visible = false; return 0; } dustP.visible = true; let k = 0; const o = ss(b0 + .5, b0 + .95, p);
        digits.forEach((d, i) => { const q = clamp((p - land - i * .09) / .3); d.position.y = base + (1 - q * q) * 6.5; d.position.x = -yw / 2 + (P ? (i < 2 ? -1 : 1) * o * yw * .6 : 0); const h = p - land - i * .09 - .3; if (h > 0) k = Math.max(k, Math.exp(-h * 30) * .03); });
        if (fr) { // the frame turns in, then swings aside when the camera comes
          const q = P ? ss(land - .1, land + .25, p) : ss(b0 - .75, b0 - .2, p); if (P) { fr.position.set(o * Wv(DY) * .95, 0, zz); fr.rotation.y = o * 1.2; fr.scale.setScalar(Math.max(.001, q)); }
          else { fr.position.set(-sd * Wv(DY) * (.285 + o * .2), 1.32 + (1 - q) * 4.5, zz + .2); fr.rotation.y = sd * (.12 + (1 - q) * 2.6 + o * .8); } fr.userData.hl.material.uniforms.a.value = q * (1 - o); }
        dustP.material.uniforms.a.value = clamp((p - land - .33) / .5) % 1; return k;
      });
      t = b0 + .92; zc -= DY + 3.4;
    });

    /* 6. LET'S TALK, in full light. */
    const Z = zc + DY + 3.4 - DY - 4.6, fin = new THREE.Group(); fin.position.z = Z; world.add(fin);
    const sun = add(world, new THREE.PlaneGeometry(150, 90), glowMat(`vec2 p=(v-.5)*vec2(150.,90.);float r=length((p-vec2(-2.,2.))*vec2(.62,1.));vec3 c=mix(vec3(1.,.62,.32),vec3(.97,.32,.10),smoothstep(0.,7.,r));c=mix(c,vec3(.70,.12,.045),smoothstep(5.,17.,r));c=mix(c,vec3(.25,.04,.02),smoothstep(14.,40.,r));c*=.93+.14*fbm(p*.35+time*.04);gl_FragColor=vec4(mix(fogC,c,a),1.);`, {}, THREE.NormalBlending), 0, 2.2, Z - 9); sun.renderOrder = -5; sun.material.transparent = false; sun.material.depthWrite = true;
    const INK = ["#4a0f07", "#2a0704", "#1f0503", "#1a0403"], put = (txt, x, y, w, h) => { const wd = word(txt, w, h, .3), m = letterMat(INK, w, wd.h, { warm: "#ff8a4a", lit: .9 }); return wd.geos.map((k, i) => { const b = add(fin, k, m, x, y, -.3); b.userData.y = y; b.userData.i = i; return b; }); };
    const all = P ? [...put("LET'S", -LW / 2, py(.085 + .165, D), LW, .165 * Hv(D)), ...put("TALK", -LW / 2, py(.27 + .165, D), LW, .165 * Hv(D))] : [...put("LET'S", -LW / 2, py(.73, D), LW * .355, .6 * Hv(D)), ...put("TALK", LW / 2 - LW * .355, py(.73, D), LW * .355, .6 * Hv(D))];
    // the same full photo, feet on the floor, placed so that the last frame shows him from the waist up
    const part = P ? 1.24 : 1.86, top3 = P ? .335 : .125, hv3 = cy / (part - .5 + top3), fd = hv3 / Hv(1), fh = part * hv3, man3 = person("me", fh); man3.position.set(0, fh / 2, D - fd); man3.renderOrder = 6; fin.add(man3);
    const sk3 = D / fd, sh3 = add(fin, new THREE.PlaneGeometry(man3.userData.w * sk3 * 1.2, fh * sk3 * 1.2), shadowMat(T.me, .5), LW * .05, cy + (man3.position.y - cy) * sk3 - .1, .06); sh3.renderOrder = 1;
    smoke(fin, 14, 2.6, 0, .9, 1, .5, "1.,.55,.25").renderOrder = 3;
    key(t + .5, Z + D + 3, P ? .3 : 1.1, 2.9, P ? .04 : .12, -.11, 0, .006); key(t + 1.2, Z + D + .15, 0, cy, 0, 0, 0, .002); key(t + 1.7, Z + D, 0, cy, 0, 0, 0, .002);
    const tF = t; end = t + 1.6; beats.push({ id: "talk", a: t + .85, b: 1e9 });
    acts.push(p => {
      sun.visible = p > tY - .5; sun.material.uniforms.a.value = lerp(.0, .5, ss(tY - .4, tF - .3, p)) + .5 * ss(tF - .4, tF + .5, p); fin.visible = p > tF - 1.4; if (!fin.visible) return 0; let k = 0;
      all.forEach((b, i) => { const s = p - (tF + .05) - i * .055, q = clamp(s / .22); b.visible = s > 0; b.position.y = b.userData.y + (1 - q * q) * 7; if (s > .22) k = Math.max(k, Math.exp(-(s - .22) * 34) * .025); });
      sh3.material.uniforms.a.value = .5 * ss(tF + .8, tF + 1.15, p); man3.material.uniforms.a.value = ss(tF - .45, tF - .15, p) * ss(.15, .5, cam.position.z - (Z + D - fd)); return k;
    });
    dark2.visible = true; acts.push(p => { dark2.visible = p > tH - .8 && p < tY + .6; floor.material.uniforms.calm.value = P ? ss(tH - .3, tH + .4, p) : .5 * ss(tH - .3, tH + .4, p); yG.visible = p > tY - 1.2 && p < tF + .8; });

    /* the wet floor: a real mirror, blurred and rippled, coloured inside each room */
    const nz = Math.max(1, zones.length), q = phone ? .5 : .6, taps = phone ? 3 : 5;
    floor = new Reflector(new THREE.PlaneGeometry(200, 700), { textureWidth: Math.round(W * dpr * q), textureHeight: Math.round(H * dpr * q), multisample: 0, clipBias: .002, shader: {
      name: "floor", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, fogC: { value: rgb(DARK) }, fogD: { value: .05 }, zz: { value: zones.length ? zones.map(a => new THREE.Vector2(a[0], a[1])) : [new THREE.Vector2(1, 0)] }, zcol: { value: zones.length ? zones.map(a => rgb(a[2])) : [rgb(DARK)] }, RWh: { value: RW / 2 }, calm: { value: 0 } },
      vertexShader: `uniform mat4 textureMatrix;varying vec4 u;varying vec3 w;void main(){u=textureMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `precision highp float;uniform sampler2D tDiffuse;uniform vec2 zz[${nz}];uniform vec3 zcol[${nz}];uniform float RWh,calm;varying vec4 u;varying vec3 w;${NOISE}${FOG}
      void main(){vec2 p=w.xz;float wet=smoothstep(.34,.6,fbm(p*.7));vec2 r=vec2(ns(p*9.),ns(p*11.))-.5;vec3 zc=vec3(0.);float in_=0.,zf=0.;for(int i=0;i<${nz};i++){float k=step(w.z,zz[i].x)*step(zz[i].y,w.z)*step(abs(w.x),RWh+.02);zc+=zcol[i]*k;in_+=k;zf+=k*zz[i].y;}
      float rough=mix(1.,.55,in_);vec2 q=u.xy/u.w+r*mix(.020,.004,wet)*mix(1.,.25,in_);vec3 c=vec3(0.);float s=0.;for(int i=-${taps};i<=${taps};i++){float f=float(i)*${(6 / taps).toFixed(2)};float k=exp(-f*f*.05);c+=texture2D(tDiffuse,clamp(q+vec2(0.,f)*mix(.007,.0018,wet)*rough,.002,.998)).rgb*k;s+=k;}c/=s;
      vec3 d=vec3(.018,.007,.005)*(.6+fbm(p*3.))+c*mix(.36,.72,wet)*mix(1.,smoothstep(4.6,8.,distance(w,cameraPosition)),calm);
      if(in_>.5){float far=w.z-zf-.3;float a=(1.-.3*exp(-max(far,0.)*1.1))*(1.-.28*exp(-(RWh-abs(w.x))*1.4));vec3 b=zc*.93*a;d=mix(b,c,.42*exp(-max(far,0.)*.5));}
      gl_FragColor=vec4(fog(d,w),1.);}` } });
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -330); floor.renderOrder = -1; world.add(floor);

    /* background and fog colour along the film */
    const BG = (p, c) => bgKeys.push([p, rgb(c)]); BG(0, DARK); BG(tY - .3, DARK); BG(tY + 1.5, "#1c0704"); BG(tF - .5, "#6a1b0a"); BG(tF + .6, "#c93a14");
    slopes(); track.style.height = Math.round(end * vh + innerHeight) + "px"; last_ = -1;
  }

  /* smooth camera path through the keys, with no overshoot (monotone cubic) */
  let M;
  function slopes() {
    const n = keys.length, d = keys[0].length; M = keys.map(() => new Float64Array(d));
    for (let c = 1; c < d; c++) {
      const s = []; for (let i = 0; i < n - 1; i++) s.push((keys[i + 1][c] - keys[i][c]) / (keys[i + 1][0] - keys[i][0]));
      for (let i = 1; i < n - 1; i++) if (s[i - 1] * s[i] > 0) { const h0 = keys[i][0] - keys[i - 1][0], h1 = keys[i + 1][0] - keys[i][0], a = 2 * h1 + h0, b = h1 + 2 * h0; M[i][c] = (a + b) / (a / s[i - 1] + b / s[i]); }
    }
  }
  const V = new Float64Array(8);
  function pose(p) {
    p = clamp(p, 0, keys[keys.length - 1][0]); let i = 0; while (i < keys.length - 2 && keys[i + 1][0] < p) i++;
    const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = (p - a[0]) / h, u2 = u * u, u3 = u2 * u;
    for (let c = 1; c < 8; c++) V[c] = (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * M[i][c] + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * M[i + 1][c];
  }

  /* ---------- the finish: light that is too bright glows over its edge (HDR bloom), and a film grade ----------
     Only between the first room and the story, so his photos stay exactly as they are. */
  const flat = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); flat.add(sheet); sheet.frustumCulled = false;
  const fsv = `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`, half = () => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }), glowRT = [half(), half(), half(), half()];
  const blur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: fsv, fragmentShader: `uniform sampler2D t;uniform vec2 d;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316;c+=(texture2D(t,v+d*3.231).rgb+texture2D(t,v-d*3.231).rgb)*.070;gl_FragColor=vec4(c,1.);}`, depthTest: false, depthWrite: false });
  const lay = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, k: { value: 1 } }, vertexShader: fsv, fragmentShader: `uniform sampler2D a,b;uniform float k;varying vec2 v;void main(){vec3 c=texture2D(a,v).rgb*.45+texture2D(b,v).rgb*.85;float m=max(c.r,max(c.g,c.b))+1e-4;vec2 q=(v-.5)*vec2(1.5,1.35);float g=(1.-.26*smoothstep(.28,1.15,dot(q,q)))*mix(.95,1.,smoothstep(0.,.9,v.y));gl_FragColor=vec4(c*(1.-exp(-m*1.1))/m*k,mix(1.,g,k));}`, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor }); // glow and grade in one go: light is added, corners get a little darker
  const pass = (m, to) => { sheet.material = m; gl.setRenderTarget(to); gl.render(flat, eye); };
  function finish(p) {
    const k = ss(fx[0] + .1, fx[0] + .6, p) * (1 - ss(fx[1] - .1, fx[1] + .3, p)); if (k < .01) return; const q = P ? 6 : 4, a = Math.max(2, Math.round(W * dpr / q)), b = Math.max(2, Math.round(H * dpr / q));
    if (glowRT[0].width !== a || glowRT[0].height !== b) { glowRT[0].setSize(a, b); glowRT[1].setSize(a, b); glowRT[2].setSize(a >> 1, b >> 1); glowRT[3].setSize(a >> 1, b >> 1); }
    const bg = scene.background; scene.background = null; cam.layers.set(1); gl.setRenderTarget(glowRT[0]); gl.setClearColor(0, 1); gl.clear(); gl.render(scene, cam); cam.layers.set(0); scene.background = bg;
    const go = (from, to, x, y) => { blur.uniforms.t.value = from.texture; blur.uniforms.d.value.set(x / to.width, y / to.height); pass(blur, to); };
    go(glowRT[0], glowRT[1], 1, 0); go(glowRT[1], glowRT[0], 0, 1); go(glowRT[0], glowRT[2], 1, 0); go(glowRT[2], glowRT[3], 0, 1); go(glowRT[3], glowRT[2], 2.4, 0); go(glowRT[2], glowRT[3], 0, 2.4);
    lay.uniforms.a.value = glowRT[0].texture; lay.uniforms.b.value = glowRT[3].texture; lay.uniforms.k.value = k; gl.autoClear = false; pass(lay, null); gl.autoClear = true;
  }

  /* ---------- draw one frame ---------- */
  let bank = 0, lastX = 0, now = 0, last_ = -1, mx = 0, my = 0, tx = 0, ty = 0, speed = 0, inkNow = "", lastShake = 0;
  const bgc = new THREE.Color();
  function draw(p, time) {
    G.time.value = time; pose(p);
    let i = 0; while (i < bgKeys.length - 2 && bgKeys[i + 1][0] < p) i++; bgc.copy(bgKeys[i][1]).lerp(bgKeys[i + 1][1], ss(bgKeys[i][0], bgKeys[i + 1][0], p));
    scene.background.copy(bgc); G.fogC.value.copy(bgc); G.fogD.value = V[7]; floor.material.uniforms.fogC.value.copy(bgc); floor.material.uniforms.fogD.value = V[7];
    const sway = P ? 1 : .5, sx = Math.sin(time * .42) * .05 * sway + mx * (P ? .1 : .2), sy = Math.sin(time * .31 + 1) * .022 * sway - my * .08;
    const push = p < 1 ? Math.pow(1 - clamp(time / 3.2), 3) * (1 - p) : 0; bank += (clamp((V[2] - lastX) * 1.1 * (Math.abs(speed) > .004), -.05, .05) - bank) * .07; lastX = V[2];
    cam.position.set(V[2] + sx - push * .5, Math.max(.3, V[3] + sy + push * .35), V[1] + push * 2.4); cam.rotation.set(V[5] - sy * .16 - push * .04, V[4] + sx * .17 - push * .05, -bank, "YXZ");
    let shake = 0; for (const f of acts) shake += f(p, time) || 0;
    lastShake = shake; if (shake) { cam.position.x += Math.sin(time * 91) * shake; cam.position.y += Math.cos(time * 113) * shake; }
    cam.fov = (P ? 50 : 38) + clamp(Math.abs(speed) * 4, 0, 4) * ss(1.2, 2, p); cam.updateProjectionMatrix(); cam.projectionMatrix.elements[9] = -2 * V[6]; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld();
    gl.render(scene, cam); finish(p);
    let ink = ""; for (const b of beats) {
      const el = caps[b.id]; if (!el) continue; const f = .2, k = Math.min(b.a < 0 ? 1 : ss(b.a, b.a + f, p), b.b > 1e8 ? 1 : 1 - ss(b.b - f * .7, b.b, p));
      if (k > .001 || el._k !== 0) { el.style.opacity = k; el.style.visibility = k > .02 ? "visible" : "hidden"; el.style.transform = `translate3d(0,${((p < (b.a + Math.min(b.b, b.a + 1)) / 2 ? 1 : -1) * (1 - k) * 34).toFixed(1)}px,0)`; el.inert = k < .5; el._k = k > .001 ? k : 0; }
      if (b.right !== undefined) el.classList.toggle("right", !!b.right);
      if (b.ink && p > b.a - .15 && p < b.b + .35) ink = b.now || b.ink;
    }
    if (ink !== inkNow) { inkNow = ink; onInk(ink); }
  }

  build();
  let mid = scrollY / vh, was = 0, settled = false, cur = scrollY / vh, t0 = performance.now(), prev = t0, slow = 0, frames = 0, on = true, raf = 0, intro = 0;
  function loop(t) {
    raf = requestAnimationFrame(loop); if (!on || document.hidden) { prev = t; return; }
    const dt = Math.min(.05, (t - prev) / 1000), real = t - prev; prev = t; now += dt; intro = now;
    const goal = clamp(scrollY / vh, 0, end), before = cur, ease = 1 - Math.exp(-dt * 8.5); mid += (goal - mid) * ease; cur += (mid - cur) * ease; speed += (((cur - before) / Math.max(dt, .001)) * .16 - speed) * .08;
    mx += (tx - mx) * .05; my += (ty - my) * .05; draw(cur, intro);
    // keep it smooth on slower phones: lower the sharpness a little when frames are late
    frames++; slow += real; if (frames === 50) { const a = slow / 50; frames = 0; slow = 0; if (settled) return; let to = 0;
      if (was && a > was.a * .9) { to = was.dpr; settled = true; } // a 30 fps screen, not a slow phone: give the sharpness back
      else if (a > 25 && a < 400 && dpr > .95) { was = { a, dpr }; to = Math.max(.95, dpr * .84); } else was = 0;
      if (to) { dpr = to; gl.setPixelRatio(dpr); gl.setSize(W, H, false); floor.getRenderTarget().setSize(Math.round(W * dpr * .5), Math.round(H * dpr * .5)); } }
  }
  addEventListener("pointermove", e => { if (e.pointerType === "mouse") { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
  let rt; addEventListener("resize", () => { if (innerWidth === W && matchMedia("(pointer:coarse)").matches) return; clearTimeout(rt); rt = setTimeout(() => { const f = cur; build(); mid = cur = Math.min(f, end); scrollTo(0, cur * vh); }, 180); });
  canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); dispatchEvent(new Event("film-lost")); });

  let touch = false, quiet = 0, glide = 0, way = 1, lastY = scrollY;
  const stopGlide = () => { cancelAnimationFrame(glide); glide = 0; }, spot = b => b.a < 0 ? 0 : b.b > 1e8 ? end : lerp(b.a, b.b, .52);
  function settle() {
    if (!on || touch || glide || going) return; const p = scrollY / vh; if (beats.some(b => p >= b.a + .12 && p <= b.b - .08)) return;
    const all = beats.map(spot), near = all.reduce((a, b) => Math.abs(b - p) < Math.abs(a - p) ? b : a), next = all.filter(s => (s - p) * way > 0).sort((a, b) => Math.abs(a - p) - Math.abs(b - p))[0];
    const q = Math.abs(near - p) < .3 || next === undefined ? near : next, d = q - p; if (Math.abs(d) < .02 || Math.abs(d) > 2.4) return;
    const from = scrollY, s = performance.now(), ms = 800 + Math.abs(d) * 800; const f = n => { const u = clamp((n - s) / ms), e = u * u * u * (u * (u * 6 - 15) + 10); scrollTo(0, from + d * vh * e); glide = u < 1 ? requestAnimationFrame(f) : 0; }; glide = requestAnimationFrame(f);
  }
  addEventListener("scroll", () => { if (scrollY !== lastY) way = scrollY > lastY ? 1 : -1; lastY = scrollY; if (glide) return; clearTimeout(quiet); quiet = setTimeout(settle, 260); }, { passive: true });
  addEventListener("wheel", stopGlide, { passive: true }); addEventListener("keydown", stopGlide); addEventListener("pointerdown", stopGlide, { passive: true });
  addEventListener("touchstart", () => { touch = true; stopGlide(); }, { passive: true }); for (const e of ["touchend", "touchcancel"]) addEventListener(e, () => { touch = false; clearTimeout(quiet); quiet = setTimeout(settle, 260); }, { passive: true });
  let going = false;
  const api = {
    play(v) { on = v; prev = performance.now(); if (v) mid = cur = clamp(scrollY / vh, 0, end); },
    beat: id => beats.find(b => b.id === id), get end() { return end; }, get vh() { return vh; }, get beats() { return beats; },
    go(id, ms = 1700) { const b = beats.find(k => k.id === id); if (!b) return; const to = (b.a < 0 ? 0 : b.b > 1e8 ? end : lerp(b.a, b.b, .52)) * vh, from = scrollY, s = performance.now(); let stop = false; going = true; stopGlide(); const kill = () => { stop = true; going = false; }; addEventListener("wheel", kill, { once: true, passive: true }); addEventListener("touchstart", kill, { once: true, passive: true }); const f = n => { if (stop) return; const u = clamp((n - s) / ms), e = u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2; scrollTo(0, from + (to - from) * e); if (u < 1) requestAnimationFrame(f); else going = false; }; requestAnimationFrame(f); },
    still(p, time = 9) { on = false; cancelAnimationFrame(raf); speed = 0; bank = 0; draw(p, time); draw(p, time); return gl.info.render; },
    size: () => ({ W, H, dpr, P }),
    /** For the sound: place in the film, speed, how hard something just landed, and what is on screen. */
    get state() { return { p: cur, place: cur / end, speed: on ? speed : 0, hit: on ? lastShake : 0, beat: beats.find(b => b.a >= 0 && cur > b.a && cur < b.b)?.id ?? "" }; },
  };
  onReady(api); raf = requestAnimationFrame(loop); return api;
}
