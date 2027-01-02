/* What happens to each screen when you scroll through it. One function for each kind.
   Everything here depends only on the scroll position, so it also runs backwards.
   projects.js chooses the kind with `door`. You never need to change this file to add a project. */
import * as THREE from "three";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const lin = (a, b, v) => clamp((v - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
const rgb = h => new THREE.Color(h);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** A short flicker of a bad lamp: 0 or 1, the same at the same place of the scroll. */
const flicker = v => (Math.sin(v * 190) * Math.sin(v * 77 + 1.3) > -.15 ? 1 : 0);
const spring = v => v <= 0 ? 0 : 1 - Math.exp(-v * 6) * Math.cos(v * 11);

/* ---------- shader parts ---------- */
// Metal and plastic: small scratches bend the light, edges reflect more (Fresnel), and the room is mirrored in it.
const PBR = `vec3 room(vec3 r,vec3 a,float ro){float u=r.y*.5+.5;vec3 c=mix(a*.16,a*.95,smoothstep(.15,.8,u));
  vec3 L=normalize(vec3(-.5,.72,.5));float s=mix(90.,7.,ro);c+=vec3(1.,.95,.88)*pow(max(dot(r,L),0.),s)*mix(3.2,.55,ro);
  c+=vec3(1.,.96,.9)*smoothstep(.10,.0,abs(r.x-.35))*smoothstep(-.1,.5,r.y)*(1.-ro)*.55;return c;}
vec3 solid(vec3 alb,float me,float ro,vec3 a){vec3 n=normalize(N),V=normalize(cameraPosition-w);if(!gl_FrontFacing)n=-n;
  vec2 q=vec2(o.x+o.z*.7,o.y+o.z*.4);float sc=ns(vec2(q.x*26.+q.y*4.,q.y*230.))*.6+ns(vec2(q.x*210.,q.y*19.))*.4;float ding=fbm(q*9.);
  n=normalize(n+(vec3(sc,ding,1.-sc)-.5)*(.16+.1*ro));ro=clamp(ro+(ding-.45)*.5,.06,1.);
  float nv=max(dot(n,V),0.);vec3 f0=mix(vec3(.045),alb,me),F=f0+(1.-f0)*pow(1.-nv,5.)*(1.-ro*.7);
  vec3 L=normalize(vec3(-.5,.72,.5));float d=max(dot(n,L),0.)*.75+.25*(n.y*.5+.5);
  return alb*(1.-me)*(a*.45+.55)*(.25+d)*(.82+.3*ding)+room(reflect(-V,n),a,ro)*F*(.8+.35*sc);}`;
const IVERT = `attribute float id;varying float k;varying vec2 v;varying vec3 w,N,o;void main(){v=uv;k=id;o=position;mat4 m=modelMatrix*instanceMatrix;vec4 p=m*vec4(position,1.);w=p.xyz;N=normalize(mat3(m)*normal);gl_Position=projectionMatrix*viewMatrix*p;}`;
// a sheet that bends along its length s, from a hinge: the exact curve of a sheet with an even bend
const BEND = `vec2 bend(float s,float a,float b){return abs(b)<.001?vec2(cos(a),sin(a))*s:vec2(sin(a+b*s)-sin(a),cos(a)-cos(a+b*s))/b;}
mat3 eul(vec3 r){vec3 s=sin(r),c=cos(r);return mat3(c.y*c.z,c.y*s.z,-s.y,s.x*s.y*c.z-c.x*s.z,s.x*s.y*s.z+c.x*c.z,s.x*c.y,c.x*s.y*c.z+s.x*s.z,c.x*s.y*s.z-s.x*c.z,c.x*c.y);}`;
const TAIL = `vec4 P4=modelMatrix*vec4(p,1.);w=P4.xyz;o=position;gl_Position=projectionMatrix*viewMatrix*P4;`;
// Paper lets light through: its back glows softly in the colour of the light behind it.
const PAPER = `vec3 paper(vec3 c,vec3 back){vec3 n=normalize(cross(dFdx(w),dFdy(w))),V=normalize(cameraPosition-w);if(dot(n,V)<0.)n=-n;
  float d=max(dot(n,normalize(vec3(-.45,.7,.55))),0.);float fib=ns(v*vec2(420.,300.))*.5+ns(v*vec2(90.,700.))*.5;
  c*=(.68+.55*d)*(.965+.06*fib);c+=back*pow(1.-abs(dot(n,V)),1.5)*.22;return c;}`;

export function doorKit({ mat, add, glowMat, slab, P, G, own = [] }) { // own: pictures made here, film.js throws them away when the window changes
  const glowing = m => { m.layers.enable(1); return m; };
  const solid = (col, metal, rough, air, o = {}) => mat(`${PBR}uniform vec3 c0,a0,heat;uniform float dim;void main(){gl_FragColor=vec4(fog(solid(c0,${metal.toFixed(2)},${rough.toFixed(2)},a0)*dim+heat,w),1.);}`,
    { c0: { value: rgb(col) }, a0: { value: rgb(air) }, heat: { value: rgb("#000000") }, dim: { value: 1 } }, o);

  /** Sparks: each one flies its own curve and is drawn as a streak along its speed, like on film. */
  function sparks(parent, { n = 90, at, size = .03, speed = 5, up = 2.2, out = V3(0, 0, 1), spread = 1, col = "#ffb04a", g = 9, life = .9, seed = 5 }) {
    if (P) n = Math.ceil(n * .55); const R = dice(seed), q = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry(); geo.index = q.index; geo.setAttribute("position", q.attributes.position); geo.instanceCount = n;
    const A = new Float32Array(n * 3), S = new Float32Array(n * 3), L = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const a = at(R, i), th = R() * 6.283, ph = Math.acos(2 * R() - 1), m = speed * (.35 + R() * R() * 1.3);
      A.set([a.x, a.y, a.z], i * 3); S.set([Math.sin(ph) * Math.cos(th) * m * spread + out.x * speed * .5, Math.cos(ph) * m * .7 * spread + up * (.4 + R()), Math.abs(Math.sin(ph) * Math.sin(th)) * m * spread + out.z * speed * .35], i * 3); L.set([life * (.4 + R() * .8), R() * .12], i * 2);
    }
    geo.setAttribute("a0", new THREE.InstancedBufferAttribute(A, 3)); geo.setAttribute("v0", new THREE.InstancedBufferAttribute(S, 3)); geo.setAttribute("l0", new THREE.InstancedBufferAttribute(L, 2));
    const u = { age: { value: -1 }, sz: { value: size }, g: { value: g }, col: { value: rgb(col) }, ...G };
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 a0,v0;attribute vec2 l0;uniform float age,sz,g;varying float k;varying vec2 v;
      void main(){float t=max(age-l0.y,0.);k=step(.0001,t)*max(0.,1.-t/l0.x);vec3 p=a0+v0*t-vec3(0.,.5*g*t*t,0.);vec3 ve=v0-vec3(0.,g*t,0.);if(p.y<.02){p.y=.02+abs(p.y)*.25;ve.y*=-.4;}
      vec4 c=modelViewMatrix*vec4(p,1.);vec3 d=mat3(modelViewMatrix)*ve;vec2 dir=normalize(d.xy+vec2(1e-4)),nr=vec2(-dir.y,dir.x);float len=clamp(length(d.xy)*.03,sz,sz*16.);
      c.xy+=dir*position.x*len+nr*position.y*sz;v=position.xy;gl_Position=k>0.?projectionMatrix*c:vec4(2.,2.,2.,1.);}`,
      fragmentShader: `uniform vec3 col;varying float k;varying vec2 v;void main(){float a=smoothstep(.5,.05,abs(v.y))*smoothstep(.5,.1,abs(v.x));gl_FragColor=vec4(mix(col,vec3(1.,.95,.85),k*k)*a*k*2.4,1.);}` }));
    m.frustumCulled = false; m.renderOrder = 9; parent.add(glowing(m)); return age => { m.visible = age > 0 && age < life * 1.5; u.age.value = age; };
  }
  /** A cloud of dust that grows and thins out. */
  function dustCloud(parent, w, h, x, y, z, col) { const m = add(parent, new THREE.PlaneGeometry(w, h), glowMat(`vec2 p=(v-vec2(.5,.1))*vec2(2.,1.4);float f=fbm(v*vec2(7.,4.)+vec2(a*1.5,a*2.));gl_FragColor=vec4(c0,smoothstep(1.,.1,length(p)/(.35+a*.7))*smoothstep(.28,.75,f)*(1.-a)*.7*step(.001,a));`, { c0: { value: rgb(col) } }, THREE.NormalBlending), x, y, z); m.renderOrder = 7; m.visible = false; return a => { m.visible = a > 0 && a < 1; m.material.uniforms.a.value = clamp(a); }; }
  function label(lines, w, h, paint) { const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d"), lines); const t = new THREE.CanvasTexture(c); own.push(t); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t; }
  // a piece of the screen: a box whose front shows only the part from u0 to u1 and v0 to v1
  function piece(tex, w, h, d, [u0, u1, v0, v1], extra = "", uniforms = {}, edge = "#120a08") {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, lerp(u0, u1, uv.getX(i)), lerp(v0, v1, uv.getY(i)));
    return new THREE.Mesh(g, mat(`uniform sampler2D t;uniform vec3 edge;${Object.keys(uniforms).map(q => `uniform float ${q};`).join("")}void main(){vec3 n=normalize(N),V=normalize(cameraPosition-w);float f=step(${(d / 2 - .004).toFixed(4)},o.z);vec3 c=texture2D(t,v).rgb;
      float fr=pow(1.-max(dot(n,V),0.),4.);c=c*(.72+.28*max(dot(n,normalize(vec3(-.2,.75,.65))),0.)+.06)+fr*.16*(.6+.8*fbm(v*7.));vec3 sd=edge*(.45+.75*max(dot(n,normalize(vec3(-.5,.7,.5))),0.))+edge*fr*.8;c=mix(sd,c,f);${extra}gl_FragColor=vec4(fog(c,w),1.);}`, { t: { value: tex }, edge: { value: rgb(edge) }, ...uniforms }));
  }
  return { mat, add, glowMat, slab, P, G, glowing, solid, sparks, dustCloud, label, piece };
}

/* ====================================================================== THE BIG ROOMS
   c: { door, room, tex, dw, dh, n, out, wall, next, light, RW, RH, RL, names }
   Each one returns { set(o, time) } and may return a shake. o goes from 0 (closed) to 1 (you are through). */
export const rooms = {
  swing(k, c) {
    const sd = -c.out, piv = new THREE.Group(); piv.position.x = sd * c.dw / 2; const s = k.slab(c.tex, c.dw, c.dh, .16, "#2a0a10"); s.position.set(-sd * c.dw / 2, 0, .02); piv.add(s); c.door.add(piv);
    return { set: o => { piv.rotation.y = -sd * ss(0, 1, o) * 1.82; } };
  },

  /* SAATCHI. A steel chain holds the screen shut. Its weakest link gets hot and breaks, and the screen falls open like a bridge. */
  chain(k, c) {
    const { dw, dh, door } = c, s = k.slab(c.tex, dw, dh, .2, "#1a2030"); s.position.z = .02; door.add(s);
    const pitch = k.P ? .15 : .205, wire = pitch * .17, yA = dh * .17, reach = dw / 2 + (k.P ? .16 : .36), N = Math.round(reach / pitch), step = reach / (N + .5);
    class Link extends THREE.Curve { getPoint(t) { const L = step * .5, r = pitch * .36, a = t * 6.2832, x = Math.cos(a), y = Math.sin(a); return V3(Math.sign(x) * L * Math.min(1, Math.abs(x) * 3) * .78 + x * r * .72, y * r, 0); } }
    const count = N * 2 + 1, geo = new THREE.TubeGeometry(new Link(), k.P ? 26 : 40, wire, k.P ? 7 : 10, true); geo.setAttribute("id", new THREE.InstancedBufferAttribute(new Float32Array(count).map((_, i) => i === count - 1 ? 1 : 0), 1));
    const m = new THREE.InstancedMesh(geo, k.mat(`${PBR}varying float k;uniform float hot;void main(){vec3 c=solid(mix(vec3(.88,.90,.93),vec3(.62,.44,.34),k),.92,mix(.22,.5,k),vec3(.80,.88,1.05));float e=k*hot;c=mix(c,vec3(1.9,.52,.10)*(.55+.6*fbm(o.xy*22.+time*.6)),clamp(e*1.15,0.,1.));gl_FragColor=vec4(fog(c,w),1.);}`, { hot: { value: 0 } }, { vert: IVERT }), count); m.frustumCulled = false; door.add(m);
    const halo = k.glowing(k.add(door, new THREE.PlaneGeometry(pitch * 9, pitch * 9), k.glowMat(`float r=length(v-.5)*2.;gl_FragColor=vec4(vec3(1.,.36,.08)*pow(max(0.,1.-r),2.4)*a,1.);`), 0, yA, .34)); halo.renderOrder = 8;
    const steel = k.solid("#9aa3b2", .95, .32, c.wall), r0 = pitch * .62;
    for (const sg of [-1, 1]) {
      k.add(door, new THREE.BoxGeometry(pitch * 1.9, pitch * 2.3, .06), steel, sg * (reach + pitch * .2), yA, .035);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.add(door, new THREE.CylinderGeometry(.03, .034, .05, 6), steel, sg * (reach + pitch * .2) + a * pitch * .68, yA + b * pitch * .85, .08).rotation.x = Math.PI / 2;
      const ring = k.add(door, new THREE.TorusGeometry(r0 * .62, wire * 1.15, 8, 22), steel, sg * (reach - pitch * .05), yA, .14); ring.rotation.y = Math.PI / 2;
    }
    const shower = k.sparks(door, { n: 150, at: R => V3((R() - .5) * .12, yA, .24), speed: 5.6, up: 3, seed: 11, size: .034 }), ember = k.sparks(door, { n: 36, at: R => V3((R() - .5) * .3, yA, .26), speed: 1.1, up: .3, seed: 3, size: .018, life: 1.3, col: "#ff7a2a" });
    const dust = [-1, 0, 1].map(i => k.dustCloud(door, dw * .62, 1.5, i * dw * .33, .62, -dh * .55 + Math.abs(i) * .4, c.next));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), X = V3(1, 0, 0), pos = V3(), dir = V3(), one = V3(1, 1, 1), A = .40;
    return {
      set(o, time) {
        const tens = ss(0, A, o), tau = Math.max(0, o - A) * 4.2, broke = o > A; m.material.uniforms.hot.value = ss(.06, A - .04, o) * (broke ? Math.exp(-tau * 1.5) : 1); halo.material.uniforms.a.value = m.material.uniforms.hot.value * (broke ? .35 : .8);
        const sag = .16 * (1 - tens), hum = tens * (broke ? 0 : 1) * .012 * Math.sin(time * 60);
        for (let h = 0; h < 2; h++) {
          const sg = h ? 1 : -1; pos.set(sg * reach, yA + hum, .16);
          for (let i = 0; i < N; i++) {
            const f = (i + .5) / N; let a = sag * (1 - f) * 1.6, zc = 0;
            if (broke) { const q = clamp(tau * 1.15 - f * .22); a = lerp(a, 1.5708, 1 - Math.pow(1 - q, 2.2)) - f * 2.3 * Math.exp(-tau * 2.1) * Math.sin(Math.min(tau * 5.5, 9) + f * 1.2) ; zc = .75 * f * Math.exp(-tau * 1.3) * Math.sin(tau * 6 + f * 2.5); }
            dir.set(-sg * Math.cos(a), -Math.sin(a), zc).normalize(); if (pos.y + dir.y * step < wire * 2.4) { dir.y = 0; dir.z += .55; dir.normalize(); }
            pos.addScaledVector(dir, step); Q.setFromUnitVectors(X, dir); Q2.setFromAxisAngle(X, i % 2 ? .62 : -.95); Q.multiply(Q2); M.compose(pos.clone().addScaledVector(dir, -step * .5), Q, one); m.setMatrixAt(h * N + i, M);
          }
          if (!h) this.l = pos.clone();
        }
        // the weakest link in the middle
        if (!broke) { Q.setFromAxisAngle(X, .5); M.compose(V3(0, (this.l.y + pos.y) / 2, .16), Q, V3(1 + tens * .16, 1 - tens * .1, 1)); }
        else { Q.setFromEuler(new THREE.Euler(tau * 7, tau * 5, tau * 9)); M.compose(V3(tau * .5, Math.max(.05, yA + 2.4 * tau - 4.9 * tau * tau), .2 + tau * 3.2), Q, one); }
        m.setMatrixAt(count - 1, M); m.instanceMatrix.needsUpdate = true;
        shower((o - A) * 2.6); ember(o < A ? (o - .2) * 3 : -1);
        const f = Math.max(0, (o - A - .03) / .33), down = f < 1 ? f * f : 1 - .05 * Math.exp(-(f - 1) * 7) * Math.abs(Math.sin((f - 1) * 16)); s.rotation.x = -1.5708 * down; s.position.y = .03 * down;
        dust.forEach((d, i) => d((o - .76 - i * .01) * 3.2));
        return (o > A && o < A + .12 ? Math.exp(-(o - A) * 45) * .05 : 0) + (f > 1 ? Math.exp(-(f - 1) * 11) * .05 : 0) + tens * (broke ? 0 : 1) * .0022 * (o > .15);
      },
    };
  },

  /* CLINTURN. The screen is a slip. It runs out of the printer, tears off and flies past you. Tokens follow. */
  print(k, c) {
    const { dw, dh, door, out } = c, hw = dw / 2, R = Math.min(.42, dh * .15);
    const body = k.solid("#22302c", .15, .5, c.wall), yB = dh + (k.P ? .07 : .09); k.add(door, new THREE.BoxGeometry(dw + .24, k.P ? .15 : .2, .34), body, 0, yB, .17);
    k.add(door, new THREE.BoxGeometry(dw + .1, .035, .1), k.solid("#c9d2cf", .95, .25, c.wall), 0, dh - .005, .29);
    const led = k.glowing(k.add(door, new THREE.BoxGeometry(dw * .3, .022, .012), k.mat(`uniform float a;void main(){gl_FragColor=vec4(vec3(.35,1.,.72)*a,1.);}`, { a: { value: 1 } }), out * dw * .3, yB, .345));
    const g = new THREE.PlaneGeometry(dw, dh, k.P ? 14 : 22, k.P ? 40 : 64); g.translate(0, dh / 2, 0);
    const u = { t: { value: c.tex }, f: { value: 0 }, q: { value: 0 }, torn: { value: 0 }, back: { value: rgb(c.next) }, path: { value: V3() }, rot: { value: V3() }, cb: { value: 0 } };
    const sheet = k.add(door, g, k.mat(`${PAPER}uniform sampler2D t;uniform vec3 back;uniform float torn;void main(){float z=abs(fract(v.x*${(dw * 9).toFixed(1)})-.5)*.022;if(torn>.5&&v.y>.994-z)discard;vec3 c=gl_FrontFacing?texture2D(t,v).rgb:vec3(.93,.95,.93)*(.94+.08*fbm(v*40.));gl_FragColor=vec4(fog(paper(c,back),w),1.);}`, u, {
      vert: `${BEND}uniform float f,q,cb;uniform vec3 path,rot;varying vec2 v;varying vec3 w,N,o;void main(){v=uv;N=normal;float y=position.y-f,R=${R.toFixed(3)},y0=R+.03;vec3 a=vec3(position.x,y,.03);
      if(y<y0){float s=y0-y,an=min(s/R,1.5708);vec3 b=vec3(position.x,y0-R*sin(an),.03+R*(1.-cos(an))+max(0.,s-R*1.5708));b.y+=.012*sin(b.z*9.+position.x*3.);a=mix(a,b,smoothstep(0.,.05,f));}
      float s=position.y-${(dh / 2).toFixed(3)};vec2 e=bend(s,1.5708,cb);vec3 l=vec3(position.x,e.y,e.x+.10*sin(position.x*1.7+q*7.));l=eul(rot)*l+path;
      vec3 p=mix(a,l,smoothstep(0.,.16,q));${TAIL}}`, o: { side: THREE.DoubleSide } })); sheet.frustumCulled = false; sheet.renderOrder = 2;
    const names = ["A7", "A8", "A9", "B1"], atlas = k.label(names, 1024, 320, (x, l) => { l.forEach((n, i) => { const X = i * 256; x.fillStyle = "#fdfdf8"; x.fillRect(X, 0, 256, 320); x.fillStyle = "#0a3b2c"; x.textAlign = "center"; x.font = "600 30px Instrument, sans-serif"; x.fillText("Your token", X + 128, 62); x.font = "150px Anton, Impact, sans-serif"; x.fillText(n, X + 128, 218); x.fillRect(X + 34, 250, 188, 4); x.fillRect(X + 34, 268, 120, 4); x.fillRect(X + 34, 286, 150, 4); }); });
    const nS = k.P ? 8 : 15, sg = new THREE.PlaneGeometry(.52, .65, 4, 8), Rn = dice(21), seed = new Float32Array(nS * 4).map(() => Rn()); const ig = new THREE.InstancedBufferGeometry(); ig.index = sg.index; for (const a of ["position", "uv", "normal"]) ig.setAttribute(a, sg.attributes[a]); ig.instanceCount = nS; ig.setAttribute("sd", new THREE.InstancedBufferAttribute(seed, 4)); ig.setAttribute("id", new THREE.InstancedBufferAttribute(new Float32Array(nS).map((_, i) => i), 1));
    const u2 = { t: { value: atlas }, oo: { value: 0 }, back: { value: rgb(c.next) } };
    const slips = k.add(door, ig, k.mat(`${PAPER}uniform sampler2D t;uniform vec3 back;void main(){vec3 c=texture2D(t,v).rgb;if(!gl_FrontFacing)c=vec3(.94,.96,.94);gl_FragColor=vec4(fog(paper(c,back),w),1.);}`, u2, {
      vert: `${BEND}attribute vec4 sd;attribute float id;uniform float oo;varying vec2 v;varying vec3 w,N,o;void main(){N=normal;v=vec2((uv.x+mod(id,4.))*.25,uv.y);float t=clamp((oo-.34-id*.022)*2.3,0.,1.6);float s=position.y;vec2 e=bend(s,0.,.9*sin(t*8.+sd.x*6.));
      vec3 l=eul(vec3(t*(3.+5.*sd.y)*(sd.z>.5?1.:-1.),t*4.*(sd.x-.5),t*3.*(sd.y-.5)))*vec3(position.x,e.x,e.y);vec3 c=vec3((sd.x-.5)*${(dw * .8).toFixed(2)},${(dh - .1).toFixed(2)},.34);
      c+=vec3((sd.x-.5)*${(dw * 1.5).toFixed(2)}*t,(1.2+sd.y*2.)*t-2.3*t*t,t*(5.5+sd.w*5.));vec3 p=c+l*smoothstep(0.,.05,t);${TAIL}}`, o: { side: THREE.DoubleSide } })); slips.frustumCulled = false;
    return {
      set(o, time) {
        const run = ss(.02, .36, o), st = Math.floor(run * 15) / 15, f = lerp(st, run, .35) * dh * .58, q = lin(.36, .92, o); u.f.value = f; u.q.value = q; u.torn.value = +(o > .34); led.material.uniforms.a.value = o > .02 && o < .6 ? .5 + 1.1 * flicker(o * 2.2) : .7 + .25 * Math.sin(time * 2);
        const e = q * q * (3 - 2 * q); u.path.value.set(out * (.2 + 3.1 * e) * (k.P ? .62 : 1), dh * .28 + 1.9 * Math.sin(q * 2.6) * (k.P ? .8 : 1), .3 + 10.5 * Math.pow(q, 1.55)); u.rot.value.set(-.5 * Math.sin(q * 5) - q * .9, out * (.9 * q + .35 * Math.sin(q * 6)), out * -.9 * q); u.cb.value = .55 * Math.sin(q * 7 + .6) / (dh / 2.4);
        sheet.visible = q < 1; u2.oo.value = o; slips.visible = o > .34;
        return run > .02 && run < .98 ? .0035 * Math.abs(Math.sin(run * 47)) : o > .34 && o < .42 ? .012 : 0;
      },
    };
  },

  /* BLACKOUT. The lamps die one after the other, the letters stay lit, then the power comes back and the door slides open. */
  power(k, c) {
    const { dw, dh, door, room, RW, far } = c, L = new THREE.Group(), R = new THREE.Group(); door.add(L, R);
    for (const [g, sg, uv] of [[L, -1, [0, .5, 0, 1]], [R, 1, [.5, 1, 0, 1]]]) { const s = k.piece(c.tex, dw / 2, dh, .16, uv, "c*=pw;", { pw: { value: 1 } }, "#3a2a1a"); s.position.set(sg * dw / 4, dh / 2, -.06); g.add(s); g.m = s.material; }
    const nL = k.P ? 4 : 5, tube = new THREE.CylinderGeometry(.045, .045, 1.5, 10), ids = new Float32Array(nL * 2); tube.setAttribute("id", new THREE.InstancedBufferAttribute(ids, 1));
    const lit = { k0: { value: 99 }, fl: { value: 1 } }, tubes = new THREE.InstancedMesh(tube, k.mat(`varying float k;uniform float k0,fl;void main(){float a=step(k,k0)*mix(1.,fl,step(k0-1.,k));vec3 n=normalize(N),V=normalize(cameraPosition-w);gl_FragColor=vec4(fog(mix(vec3(.10,.08,.06)+pow(1.-abs(dot(n,V)),3.)*.2,vec3(1.8,1.55,1.1),a),w),1.);}`, lit, { vert: IVERT }), nL * 2);
    const pool = new THREE.PlaneGeometry(2.6, 3.6); pool.setAttribute("id", new THREE.InstancedBufferAttribute(ids, 1)); const pools = new THREE.InstancedMesh(pool, k.mat(`varying float k;uniform float k0,fl;void main(){float a=step(k,k0)*mix(1.,fl,step(k0-1.,k));float r=length((v-.5)*vec2(2.4,2.));gl_FragColor=vec4(vec3(1.,.86,.55)*pow(max(0.,1.-r),2.)*a*.42,1.);}`, lit, { vert: IVERT, o: { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } }), nL * 2);
    const cap = k.solid("#4a3a28", .8, .4, c.wall), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
    for (let i = 0; i < nL; i++) for (let s = 0; s < 2; s++) { const sg = s ? 1 : -1, x = sg * (RW / 2 - .09), y = k.P ? 2.2 : 2.5, z = far + 1.1 + i * (k.P ? 2.1 : 2); ids[i * 2 + s] = nL - 1 - i; M.makeTranslation(x, y, z); tubes.setMatrixAt(i * 2 + s, M); Q.setFromEuler(new THREE.Euler(0, -sg * Math.PI / 2, 0)); M.compose(V3(sg * (RW / 2 - .02), y, z), Q, V3(1, 1, 1)); pools.setMatrixAt(i * 2 + s, M); for (const e of [-.78, .78]) k.add(room, new THREE.BoxGeometry(.14, .09, .14), cap, x, y + e, z); }
    room.add(tubes, pools); tubes.frustumCulled = pools.frustumCulled = false;
    const seam = k.glowing(k.add(door, new THREE.PlaneGeometry(1, dh), k.glowMat(`float x=abs(v.x-.5)*2.;gl_FragColor=vec4(c0*(exp(-x*26.)*2.2+exp(-x*5.)*.35)*a*smoothstep(0.,.05,v.y)*smoothstep(1.,.95,v.y),1.);`, { c0: { value: rgb("#bfeaff") } }), 0, dh / 2, .05)); seam.renderOrder = 6;
    // the light that falls through the opening door, as slices in the air
    const shafts = []; for (let i = 0; i < (k.P ? 4 : 7); i++) { const m = k.add(door, new THREE.PlaneGeometry(dw * (1.1 + i * .16), dh * (1.15 + i * .12)), k.glowMat(`vec2 q=(v-.5)*2.;float e=smoothstep(1.,.35,abs(q.x)/max(op,.02))*smoothstep(1.,.2,abs(q.y));gl_FragColor=vec4(c0*e*a*(.55+.9*fbm(v*vec2(5.,3.)+vec2(${(i * 1.7).toFixed(1)},time*.05))),1.);`, { c0: { value: rgb(c.next) }, op: { value: 0 } }), 0, dh / 2, .5 + i * .95); m.renderOrder = 7; shafts.push(m); }
    const arc = k.sparks(door, { n: 90, at: R2 => V3((R2() > .5 ? 1 : -1) * dw * .5, dh * (.3 + R2() * .6), .12), speed: 3.4, up: 1.4, seed: 31, col: "#9fdcff", size: .022 }), arc2 = k.sparks(door, { n: 70, at: R2 => V3((R2() - .5) * .1, dh * .96, .1), speed: 3.8, up: 1, seed: 37, col: "#ffd08a", size: .024 });
    const nameMat = c.names[0].material.uniforms, ink = ["r0", "r1", "r2", "r3"].map(q => nameMat[q].value.clone()), amber = rgb("#ff8a1e"), warm0 = nameMat.warm.value.clone(), warm1 = rgb("#5a2400"), flat0 = nameMat.flat_.value; 
    return {
      set(o, _, inside) {
        // glow only while you are in this room, or it would shine through the walls
        tubes.layers[inside ? "enable" : "disable"](1);
        // 1 to 0: the lamps, from the back of the room to the front
        const off = lin(.16, .38, o), n = nL * (1 - off), on = ss(.66, .78, o); lit.k0.value = o < .62 ? Math.ceil(n) - .5 : on > 0 ? nL * on + .5 : -.5; lit.fl.value = o < .62 ? (n % 1 > .45 ? 1 : flicker(o * 3)) : flicker(o * 4);
        const dark = o < .62 ? off : 1 - on * (.82 + .18 * flicker(o * 3.3)); c.light(lerp(1, .055, dark));
        const sign = ss(.33, .40, o) * (o < .47 ? flicker(o * 3.7) : 1) * (1 - on * .999); ["r0", "r1", "r2", "r3"].forEach((q, i) => nameMat[q].value.copy(ink[i]).lerp(amber, sign)); nameMat.flat_.value = lerp(flat0, 1, sign); nameMat.warm.value.copy(warm0).lerp(warm1, sign); nameMat.lit.value = lerp(1.08 * lerp(1, .12, dark), .92, sign); c.names.forEach(m => m.layers[sign > .05 ? "enable" : "disable"](1));
        const scr = o < .30 ? 1 : o < .36 ? flicker(o * 5) * .8 : .05 + .95 * ss(.60, .70, o); L.m.uniforms.pw.value = R.m.uniforms.pw.value = scr;
        const op = ss(.60, .90, o); L.position.x = -op * dw * .505; R.position.x = op * dw * .505; seam.material.uniforms.a.value = ss(.48, .6, o) * (1 - ss(.62, .72, o)); seam.scale.x = .6 + op * 2;
        shafts.forEach((m, i) => { m.material.uniforms.op.value = op; m.material.uniforms.a.value = op * dark * .28 * (1 - i / shafts.length * .6) + op * .03; });
        arc((o - .37) * 2.6); arc2((o - .3) * 2.6);
        return (o > .3 && o < .44 ? Math.exp(-Math.abs(o - .37) * 50) * .018 : 0) + (o > .6 && o < .7 ? .01 * Math.exp(-(o - .6) * 40) : 0);
      },
      ink: o => o > .27 && o < .74 ? "#ffe6c4" : "",
    };
  },

  /* PATHFINDER. The screen folds into steps, and you climb them to the flag. */
  steps(k, c) {
    const { dw, dh, door, out } = c, n = 6, s = dh / n, rise = (k.P ? .30 : .36) * dh / n, T = [], run = s * .98;
    for (let i = 0; i < n; i++) { const m = k.piece(c.tex, dw, s, .15, [0, 1, i / n, (i + 1) / n], "c+=vec3(1.,.30,.26)*gw*(1.-f)*1.3;", { gw: { value: 0 } }, "#3a0c12"); door.add(m); T.push(m); }
    const riser = T.map((_, i) => { const m = k.add(door, new THREE.BoxGeometry(dw * .985, 1, .06), k.solid("#4a141b", .1, .6, c.wall)); m.userData.i = i; return m; });
    const red = k.solid("#f2f0ea", .2, .4, c.wall), pole = k.add(door, new THREE.CylinderGeometry(.022, .028, 1.15, 10), red), fg = new THREE.PlaneGeometry(.78, .5, 18, 6); fg.translate(.39, 0, 0);
    const flag = k.add(door, fg, k.mat(`uniform float a;void main(){vec3 n=normalize(cross(dFdx(w),dFdy(w)));float d=abs(dot(n,normalize(vec3(-.4,.5,.75))));float weave=.94+.08*ns(v*vec2(160.,110.));gl_FragColor=vec4(fog(vec3(1.,.72,.22)*(.5+.62*d)*weave,w),1.);}`, {}, { vert: `uniform float time;varying vec2 v;varying vec3 w,N,o;void main(){v=uv;N=normal;vec3 p=position;float q=uv.x;p.z+=sin(q*7.-time*5.)*.07*q;p.y+=sin(q*5.-time*4.)*.025*q-q*q*.05;${TAIL}}`, o: { side: THREE.DoubleSide } }));
    const puff = T.map((_, i) => k.dustCloud(door, dw * .8, .7, 0, (i + 1) * rise + .15, (n - i) * run * .5, "#ffd9d2"));
    const fx = (k.P ? .42 : .27) * dw * out, big = k.P ? .55 : 1;
    return {
      set(o) {
        let hit = 0; T.forEach((m, i) => {
          const q = ss(.02 + i * .075, .34 + i * .075, o), a = q * 1.5708, y0 = (i + .5) * s, z0 = .02 - .075, y1 = (i + 1) * rise - .075, z1 = (n - 1 - i) * run + s * .5 - .2;
          m.rotation.x = -a; m.position.set(0, lerp(y0, y1, q) + Math.sin(q * 3.1416) * .34, lerp(z0, z1, ss(0, 1, q)) + Math.sin(q * 3.1416) * .5); m.material.uniforms.gw.value = Math.sin(q * 3.1416) * .55;
          const r = riser[i], top = y1 - .07, g = ss(.9, 1, q); r.visible = g > .01; r.scale.y = Math.max(.001, top * g); r.position.set(0, top - top * g / 2, z1 + s * .5 - .05);
          const land = o - (.34 + i * .075); puff[i](land * 5); if (land > 0 && land < .1) hit = Math.max(hit, Math.exp(-land * 60) * .014);
        });
        const up = spring((o - .50) * 3.4), y = n * rise; pole.visible = flag.visible = up > .02; pole.scale.y = Math.max(.001, up); pole.position.set(fx, y + .575 * up, -.1); flag.position.set(fx + .02, y + (1.15 - .22 * big) * up, -.1); flag.scale.set(up * big * (out > 0 ? -1 : 1), up * big, up);
        return hit;
      },
      cam: { mid: [.5, n * rise * .35 + (k.P ? 1.0 : 1.35)], end: n * rise + (k.P ? .62 : .95) },
    };
  },

  /* ASK INDIA'S DATA. The screen becomes a chart. The bars grow, then the ones in the middle go down and let you pass. */
  chart(k, c) {
    const { dw, dh, door } = c, n = k.P ? 11 : 17, bw = dw / n, B = [], ht = [.62, .78, .55, .9, .7, 1.05, .84, .6, .95, .74, 1.1, .66, .88, .58, .8, .97, .7], mid = (n - 1) / 2;
    for (let i = 0; i < n; i++) {
      const g = new THREE.BoxGeometry(bw, dh, bw), uv = g.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setX(q, (i + uv.getX(q)) / n); g.translate(0, dh / 2, -bw / 2);
      const u = { t: { value: c.tex }, h: { value: 1 }, dat: { value: 0 }, seed: { value: i } }, m = k.add(door, g, k.mat(`${PBR}uniform sampler2D t;uniform float h,dat,seed;void main(){vec3 n=normalize(N),V=normalize(cameraPosition-w);float f=step(-.004,o.z);vec3 pic=texture2D(t,v).rgb;
        float y=o.y/${dh.toFixed(3)};float ly=fract(w.y*7.);float line=smoothstep(.0,.06,ly)*smoothstep(1.,.9,ly);float row=hs(vec2(floor(w.y*7.),seed));vec3 cer=mix(vec3(.05,.085,.03),vec3(.30,.42,.06),smoothstep(0.,1.1,w.y/${dh.toFixed(3)}))*(.75+.5*row);
        vec3 b=solid(cer,.25,.3,vec3(.72,.95,.25));b=mix(vec3(.02,.03,.01),b,line);b+=vec3(.78,1.,.22)*smoothstep(.03,.0,abs(y-1.+.012))*1.1*dat;
        b+=vec3(.7,1.,.2)*step(.86,row)*line*.22*(.6+.4*sin(time*2.+seed*3.+w.y*4.));vec3 c=mix(mix(vec3(.05,.07,.03)*(.5+max(dot(n,normalize(vec3(-.5,.7,.5))),0.)),pic,f),b,dat);gl_FragColor=vec4(fog(c,w),1.);}`, u), 0, 0, .02);
      const top = k.glowing(k.add(m, new THREE.BoxGeometry(bw * .98, .03, bw * .98), k.mat(`uniform float a;void main(){gl_FragColor=vec4(fog(vec3(.85,1.25,.3)*a,w),1.);}`, { a: { value: 0 } }), 0, dh + .012, -bw / 2)); B.push({ m, u, top, x: (i + .5) * bw - dw / 2, d: Math.abs(i - mid) / mid });
    }
    const pts = k.sparks(door, { n: 110, at: R => V3((R() - .5) * dw, .1 + R() * .4, .25 + R() * .3), speed: .8, up: 3.1, seed: 44, col: "#d4ff4d", g: .8, size: .03, life: 1.3, spread: .8 });
    return {
      set(o, time) {
        let hit = 0; B.forEach((b, i) => {
          const s1 = ss(.03 + b.d * .05, .24 + b.d * .05, o), h1 = ht[i % ht.length], grow = ss(.28 + (i % 5) * .018, .48 + (i % 5) * .018, o), gap = b.d < .46 ? 1 : 0, go = ss(.50 + b.d * .12, .76 + b.d * .12, o);
          let h = lerp(1, .18 + .1 * h1, s1); h = lerp(h, h1 * .86, grow); h = lerp(h, gap ? -.03 : h1 * (.35 + .5 * b.d), go); h += s1 * (1 - go * gap) * .012 * Math.sin(time * 1.7 + i);
          b.m.position.set(b.x + Math.sign(b.x) * go * (1 - gap) * .12, dh * (h - 1), .02 + s1 * (.15 + .25 * (i % 3)) * (1 - gap * go)); b.m.scale.x = 1 - .13 * s1; b.u.dat.value = s1; b.top.material.uniforms.a.value = s1 * (1 + .5 * Math.sin(grow * 3.1416));
          const l = o - (.48 + (i % 5) * .018); if (l > 0 && l < .06) hit = Math.max(hit, Math.exp(-l * 80) * .008);
        });
        pts((o - .27) * 2.2); return hit;
      },
    };
  },

  /* CHAOSLLM. It crashes, as it always did. Now the glass sends sparks. The pieces themselves are made in film.js. */
  crash(k, c) {
    const at = R => V3(c.dw * .16 + (R() - .5) * .5, c.dh * .46 + (R() - .5) * .4, .12), sp = k.sparks(c.door, { n: 170, at, speed: 7.5, up: 1.6, seed: 71, col: "#ff6a4a", size: .026 }), dust = k.sparks(c.door, { n: 120, at, speed: 3.6, up: .8, seed: 73, col: "#bfe4ff", size: .016, g: 4, life: 1.2 });
    const wave = k.glowing(k.add(c.door, new THREE.PlaneGeometry(c.dw * 1.6, c.dw * 1.6), k.glowMat(`float r=length(v-.5)*2.;gl_FragColor=vec4(vec3(1.,.5,.38)*smoothstep(.10,.0,abs(r-a))*(1.-a)*.9+vec3(1.,.6,.45)*pow(max(0.,1.-r),3.)*max(0.,1.-a*5.)*1.6,1.);`), c.dw * .16, c.dh * .46, .2)); wave.renderOrder = 8;
    return { set(o) { sp((o - .13) * 2.3); dust((o - .13) * 2); const a = (o - .13) * 2.4; wave.visible = a > 0 && a < 1; wave.material.uniforms.a.value = clamp(a); return 0; } };
  },
};

/* ====================================================================== THE DARK HALL
   c: { root, tex, w, h, y, dir, next }: root stands in the middle under the screen. dir is the side where the screen leaves.
   set(q, time): q is the scroll, 0 when the screen hangs straight in front of you, about 0.9 when you are past it.
   lit: 0 to 1, how much light the screen has. */
export const hang = {
  turn(k, c) {
    const piv = new THREE.Group(), s = k.slab(c.tex, c.w, c.h, .14, "#3a120a", 1); piv.position.set(c.dir * c.w / 2, 0, 0); s.position.set(-c.dir * c.w / 2, c.y, 0); piv.add(s); c.root.add(piv);
    return { set(q, time, lit) { const o = ss(.45, .92, q); piv.rotation.y = k.P ? -o * 1.75 : -c.dir * .55 * o; s.material.uniforms.lit.value = lit * 1.12; return 0; }, gone: q => ss(.44, .62, q) };
  },

  /* POINTSMAN. The screen hangs on a rail. The signal turns green, the points move, and a small train pulls it to the other line. */
  rail(k, c) {
    const { root, w, h, y, dir } = c, yR = y + h + .3, far = k.P ? 1.1 : 1.7, LX = w * .5 + .3; // the track: straight behind the screen, then a bend to the back
    const at = s => { const L = LX + .2, r = 1.5; if (s < L) return [dir * s, 0, 0]; const a = Math.min((s - L) / r, 1.35), e = Math.max(0, s - L - r * 1.35); return [dir * (L + Math.sin(a) * r + Math.cos(1.35) * e), -(1 - Math.cos(a)) * r - Math.sin(1.35) * e, a]; };
    const at2 = s => { const L = LX + .2; return s < L ? [dir * s, 0, 0] : [dir * s, -.02 * (s - L) ** 2, .04 * (s - L)]; };
    const steel = k.solid("#a8a29a", .95, .3, "#6a2a14"), brass = k.solid("#d6a24a", .9, .3, "#6a2a14");
    const line = (fn, a, b, off) => { const p = []; for (let i = 0; i <= 40; i++) { const s = lerp(a, b, i / 40), q = fn(s); p.push(V3(q[0], yR, q[1] + off)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 60, .022, 6); return k.add(root, g, steel); };
    for (const o of [-.1, .1]) { line(at, -LX * 1.5, LX + 7, o); line(at2, LX + .5, LX + 6, o); }
    const nT = k.P ? 16 : 26, ties = new THREE.InstancedMesh(new THREE.BoxGeometry(.09, .035, .34), k.mat(`${PBR}void main(){gl_FragColor=vec4(fog(solid(vec3(.30,.17,.10),0.,.8,vec3(.5,.2,.1)),w),1.);}`, {}, { vert: IVERT.replace("attribute float id;", "const float id=0.;") }), nT), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Yx = V3(0, 1, 0);
    for (let i = 0; i < nT; i++) { const q = at(-LX * 1.5 + i * (LX * 2.5 + 3.6) / nT); Q.setFromAxisAngle(Yx, dir * q[2]); M.compose(V3(q[0], yR - .03, q[1]), Q, V3(1, 1, 1)); ties.setMatrixAt(i, M); } ties.frustumCulled = false; root.add(ties);
    // the moving blade of the points
    const blade = k.add(root, new THREE.BoxGeometry(.9, .03, .03), k.solid("#ffd9a0", .9, .2, "#a04a20"), dir * (LX + .2), yR + .012, 0); blade.geometry.translate(dir * .45, 0, 0);
    // the signal
    const sx = -dir * (w * .5 + (k.P ? -.12 : .32)), yS = yR + (k.P ? .55 : .42); k.add(root, new THREE.CylinderGeometry(.025, .03, k.P ? .5 : 1, 8), steel, sx, yR + (k.P ? .25 : 0), .18); k.add(root, new THREE.BoxGeometry(.2, .42, .12), k.solid("#17120f", .3, .45, "#6a2a14"), sx, yS, .2);
    const lamps = ["#ff3b22", "#38ff9a"].map((cl, i) => { const u = { a: { value: 0 }, c0: { value: rgb(cl) } }; k.glowing(k.add(root, new THREE.CircleGeometry(.062, 20), k.mat(`uniform float a;uniform vec3 c0;void main(){float r=length(v-.5)*2.;gl_FragColor=vec4(c0*(.12+a*1.9*(1.15-r*.5))+vec3(a*.5*smoothstep(.5,0.,r)),1.);}`, u), sx, yS + (i ? -.095 : .095), .265)); const h2 = k.glowing(k.add(root, new THREE.PlaneGeometry(1.1, 1.1), k.glowMat(`float r=length(v-.5)*2.;gl_FragColor=vec4(c0*pow(max(0.,1.-r),3.)*a*.6,1.);`, { c0: { value: rgb(cl) } }), sx, yS + (i ? -.095 : .095), .3)); return v2 => { u.a.value = v2; h2.material.uniforms.a.value = v2; }; });
    // the train: an engine with a headlight and two cars with warm windows
    const cars = [0, 1, 2].map(i => {
      const g = new THREE.Group(); k.add(g, new THREE.BoxGeometry(.56, .24, .22), k.solid(i ? "#1f6b52" : "#d8402c", .3, .3, "#a04a20"), 0, .2, 0); k.add(g, new THREE.BoxGeometry(.52, .05, .19), k.solid("#f3e6cf", .1, .5, "#a04a20"), 0, .345, 0);
      for (const a of [-.17, 0, .17]) k.glowing(k.add(g, new THREE.BoxGeometry(.11, .09, .006), k.mat(`void main(){gl_FragColor=vec4(fog(vec3(1.3,.72,.28)*(.85+.3*v.y),w),1.);}`), a, .22, .113));
      for (const a of [-.18, .18]) k.add(g, new THREE.CylinderGeometry(.06, .06, .24, 14), brass, a, .07, 0).rotation.x = Math.PI / 2;
      if (!i) { k.glowing(k.add(g, new THREE.SphereGeometry(.04, 12, 8), k.mat(`void main(){gl_FragColor=vec4(vec3(2.2,1.9,1.3),1.);}`), dir * .29, .2, 0)); const be = k.glowing(k.add(g, new THREE.PlaneGeometry(2.4, .9), k.glowMat(`float x=${dir > 0 ? "v.x" : "1.-v.x"};float s=abs(v.y-.5)*2.;gl_FragColor=vec4(vec3(1.,.82,.5)*smoothstep(x*.95+.05,0.,s)*pow(1.-x,1.6)*.55*a,1.);`), dir * 1.5, .2, .02)); be.renderOrder = 8; }
      root.add(g); return g;
    });
    const s = k.slab(c.tex, w, h, .14, "#3a120a", 1), hold = new THREE.Group(); s.position.set(0, -.3 - h, .07); hold.add(s); for (const a of [-.36, .36]) { k.add(hold, new THREE.CylinderGeometry(.016, .016, .32, 8), steel, a * w, -.15, 0); k.add(hold, new THREE.BoxGeometry(.16, .07, .28), brass, a * w, .0, 0); } root.add(hold);
    const sp = k.sparks(root, { n: 60, at: R => V3(dir * (LX + .2), yR + .03, (R() - .5) * .2), speed: 2.6, up: 1, seed: 81, size: .02 });
    const put = (g, s2, dy = 0) => { const q = at(s2); g.position.set(q[0], yR + dy, q[1]); g.rotation.y = dir * q[2]; };
    return {
      set(q, time, lit) {
        const come = ss(-.55, .28, q), go = Math.pow(lin(.36, .98, q), 1.5), wait = w * .5 + .1, trav = go * (w + 4.6), jolt = q > .28 && q < .4 ? Math.sin((q - .28) * 90) * .02 * Math.exp(-(q - .28) * 20) : 0;
        put(hold, trav + jolt * dir); hold.rotation.x = Math.sin(time * 1.1) * .006 + go * (1 - go) * .12; cars.forEach((g, i) => { const s2 = lerp(-LX - 5.5, wait + .3 - w * .5 + (2 - i) * .62 - .62, come) + trav; put(g, s2, .03); g.visible = s2 > -LX * 1.5 + .2; });
        const green = ss(.26, .32, q); lamps[0](lit * (1 - green)); lamps[1](lit * green); blade.rotation.y = lerp(.0, dir * .34, ss(.30, .40, q)); sp((q - .62) * 2.2); s.material.uniforms.lit.value = lit * 1.12;
        return q > .3 && q < .36 ? .006 : 0;
      }, gone: q => ss(.42, .8, q),
    };
  },

  /* REPOROUND. A red pen draws a ring around the page, then the pages turn. */
  page(k, c) {
    const { root, w, h, y, dir } = c, g0 = new THREE.Group(); g0.position.set(dir * w / 2, y, 0); root.add(g0);
    // the pen line, drawn a little shaky, as a hand does it
    const INK = `float pen(vec2 p,float pr){vec2 c=vec2(.30,.60),q=(p-c)/vec2(.285,.335);float a=atan(q.y,q.x)/6.2832;a=fract(a+.62);float tot=pr*1.12;float r=length(q);float l=0.;for(int i=0;i<2;i++){float t=a+float(i);if(t<tot){float R=1.+.05*sin(t*9.)+.03*sin(t*23.)+float(i)*.055-(1.-min(t*3.,1.))*.05;float wd=.020+.012*ns(vec2(t*30.,1.));l=max(l,smoothstep(wd,wd*.45,abs(r-R))*(.82+.18*ns(p*400.)));}}return l;}`;
    const sheets = []; const nP = k.P ? 2 : 3;
    for (let i = 0; i < nP; i++) {
      const g = new THREE.PlaneGeometry(w, h, 56, 2); g.translate(w / 2, h / 2, 0); const u = { t: { value: c.tex }, A: { value: 0 }, B: { value: 0 }, pr: { value: 0 }, lit: { value: 1 }, own: { value: i } };
      const m = k.add(g0, g, k.mat(`${PAPER}${INK}uniform sampler2D t;uniform float pr,lit,own;
        float row(float y,float n){return step(.38,fract(y*n))*step(fract(y*n),.62);}
        void main(){vec2 p=vec2(${dir > 0 ? "1.-v.x" : "v.x"},v.y);vec3 c=vec3(.96,.945,.90);float red=0.;
        if(own<.5&&${dir > 0 ? "gl_FrontFacing==false" : "gl_FrontFacing"}){c=texture2D(t,p).rgb;red=pen(p,pr);}
        else{vec2 q=p;float n=floor(q.y*17.),r=hs(vec2(n,own+3.)),ind=.10+.05*floor(hs(vec2(n,7.))*3.);float ln=row(q.y,17.)*step(ind,q.x)*step(q.x,ind+.12+r*.55)*step(.06,q.y)*step(q.y,.94)*step(.12,r);c=mix(c,mix(vec3(.20,.19,.18),vec3(.12,.32,.44),step(.7,r)),ln*.72);red=step(.86,hs(vec2(n,own+11.)))*smoothstep(.012,.004,abs(fract(q.y*17.)-.24-.05*sin(q.x*60.))*.06)*step(ind,q.x)*step(q.x,ind+.5);}
        c=mix(c,vec3(.80,.10,.07),red*.92);gl_FragColor=vec4(fog(paper(c,vec3(1.,.42,.2))*lit*1.1,w),1.);}`, u, {
        vert: `${BEND}uniform float A,B;varying vec2 v;varying vec3 w,N,o;void main(){v=uv;N=normal;float tw=(uv.y-.5)*.35;vec2 e=bend(position.x,A,B*(1.+tw));vec3 p=vec3(${dir > 0 ? "-" : ""}e.x,position.y,e.y);${TAIL}}`, o: { side: THREE.DoubleSide } }), 0, 0, -.012 * i); m.frustumCulled = false; sheets.push({ u, m });
    }
    const pen = new THREE.Group(), red = k.solid("#c81e14", .15, .22, "#8a3a1e"), gold = k.solid("#e2b45a", .95, .25, "#8a3a1e"); k.add(pen, new THREE.CylinderGeometry(.045, .045, .95, 18), red, 0, .72, 0); k.add(pen, new THREE.CylinderGeometry(.046, .016, .2, 18), k.solid("#1c1512", .4, .3, "#8a3a1e"), 0, .145, 0); k.add(pen, new THREE.ConeGeometry(.014, .05, 10), gold, 0, .024, 0).rotation.x = Math.PI; k.add(pen, new THREE.CylinderGeometry(.048, .048, .03, 18), gold, 0, .26, 0); k.add(pen, new THREE.CylinderGeometry(.046, .04, .12, 18), gold, 0, 1.25, 0); k.add(pen, new THREE.BoxGeometry(.022, .42, .02), gold, 0, 1.02, .055); root.add(pen);
    const shadow = k.add(root, new THREE.PlaneGeometry(.5, .5), k.glowMat(`float r=length(v-.5)*2.;gl_FragColor=vec4(0.,0.,0.,pow(max(0.,1.-r),2.)*.5*a);`, {}, THREE.NormalBlending)); shadow.renderOrder = 3;
    return {
      set(q, time, lit) {
        const pr = ss(-.32, .30, q), o = lin(.40, .98, q);
        sheets.forEach(({ u, m }, i) => { m.visible = !i || q > .38; const e = ss(0, 1, clamp((o - i * .11) / .78)); u.A.value = e * 3.0; u.B.value = -Math.sin(e * 3.1416) * 1.55 / w * 1.7 + e * (1 - e) * .2; u.pr.value = pr; u.lit.value = lit; });
        const tt = pr * 1.12, a = (tt - .62) * 6.2832, lift = ss(.30, .46, q), jit = pr > 0 && pr < 1 ? 1 : 0, rr = 1 + .05 * Math.sin(tt * 9), px = (.30 + Math.cos(a) * .285 * rr - .5) * w, py = y + (.60 + Math.sin(a) * .335 * rr) * h; pen.position.set(px + lift * -dir * 1.4, py + lift * 1.3, .03 + lift * 1.6); pen.rotation.set(.62 + .05 * Math.sin(time * 1.3) * (1 - jit), 0, -.55 + .1 * Math.sin(a) - lift * 1.1); pen.visible = q > -.75 && lift < .999; shadow.position.set(px + .12, py - .04, .012); shadow.material.uniforms.a.value = (1 - ss(0, .3, lift)) * ss(-.7, -.4, q);
        return 0;
      }, gone: q => ss(.42, .85, q),
    };
  },

  /* AUTOREEL. Light cuts the screen into five upright Reels. They come forward and are swiped away, one after the other. */
  cut(k, c) {
    const { root, w, h, y, dir } = c, n = 5, sw = w / n, S = [];
    for (let i = 0; i < n; i++) {
      const u = { cv: { value: 0 }, lit: { value: 1 }, rnd: { value: 0 } }, m = k.piece(c.tex, sw, h, .09, [i / n, (i + 1) / n, 0, 1], `vec2 q=abs(o.xy)-vec2(${(sw / 2).toFixed(4)},${(h / 2).toFixed(4)})+.13*rnd;if(rnd>.01&&length(max(q,0.))>.13*rnd&&min(q.x,q.y)>0.)discard;c*=lit;c+=vec3(1.,.42,.62)*smoothstep(.05,.0,${(sw / 2).toFixed(4)}-abs(o.x))*cv*f*1.4;`, u, "#4a1230"); m.position.set((i + .5) * sw - w / 2, y + h / 2, 0); root.add(m);
      S.push({ m, u, x: (i + .5) * sw - w / 2, i: i - 2 });
    }
    const cuts = []; for (let i = 1; i < n; i++) cuts.push(k.glowing(k.add(root, new THREE.PlaneGeometry(.5, h * 1.06), k.glowMat(`float x=abs(v.x-.5)*2.;float y=1.-v.y;float head=smoothstep(.07,.0,abs(y-a));float tr=step(y,a)*exp(-(a-y)*5.);gl_FragColor=vec4((vec3(1.,.75,.85)*exp(-x*34.)*(tr*1.1+head*2.6)+vec3(1.,.3,.55)*exp(-x*7.)*(head*.9+tr*.18))*step(.001,a)*step(a,1.12),1.);`), i * sw - w / 2, y + h / 2, .07)));
    const chips = k.sparks(root, { n: 110, at: (R, i) => V3((1 + i % 4) * sw - w / 2, y + h * R(), .08), speed: 1.9, up: .5, seed: 91, col: "#ff8ab0", size: .018, g: 5 });
    const P = k.P; return {
      set(q, time, lit) {
        cuts.forEach((m, i) => { const a = lin(.10 + i * .035, .34 + i * .035, q) * 1.12; m.material.uniforms.a.value = a; m.visible = a > 0 && a < 1.12; }); chips((q - .2) * 2);
        S.forEach((s, i) => {
          const fr = ss(.36, .54, q), go = lin(.52 + i * .05, .86 + i * .05, q), e = go * go, side = P ? (s.i || .6) : s.i; s.u.cv.value = ss(.2, .36, q) * (1 - ss(.5, .6, q)); s.u.lit.value = lit * 1.1; s.u.rnd.value = fr;
          s.m.position.set(s.x + side * sw * .32 * fr + e * (P ? side * 1.5 : dir * (.8 + i * .3)), y + h / 2 + fr * .05 * Math.sin(time * 1.6 + i) + e * (P ? 3.6 : 5.2), fr * (.7 - .16 * s.i * s.i) + e * 1.6); s.m.rotation.set(-e * .5, -s.i * .16 * fr - e * .5 * dir, -s.i * .045 * fr + e * .25 * (i % 2 ? 1 : -1)); s.m.scale.set(1 - .1 * fr, 1 - .1 * fr + .22 * e * (1 - e), 1);
        });
        return q > .3 && q < .5 ? .004 : 0;
      }, gone: q => ss(.4, .7, q),
    };
  },

  /* CAMPUSBOT. The chat leaves the screen: every message becomes a real bubble and floats past you. */
  chat(k, c) {
    const { root, w, h, y, dir } = c, base = hang.turn(k, c), talk = ["cn qb", "Here is your question bank", "my seat", "Hall 8, row 5, seat 34", "tomorrow", "5 classes, the first at 9", "yes", "Done. I told everybody", "notes"], nB = k.P ? 7 : 9, B = [], R = dice(57);
    talk.slice(0, nB).forEach((text, i) => {
      const me = i % 2 === 0, H = k.P ? .25 : .29, cv = document.createElement("canvas").getContext("2d"), f = "600 46px Instrument, sans-serif"; cv.font = f; const tw = cv.measureText(text).width + 64, W = H * tw / 92, r = H * .42, a = -W / 2, b = W / 2, d = -H / 2, e = H / 2, sh = new THREE.Shape();
      sh.moveTo(a + r, d); if (me) { sh.lineTo(b + H * .16, d); sh.quadraticCurveTo(b, d + H * .08, b, d + r); } else { sh.lineTo(b - r, d); sh.quadraticCurveTo(b, d, b, d + r); } sh.lineTo(b, e - r); sh.quadraticCurveTo(b, e, b - r, e); sh.lineTo(a + r, e); sh.quadraticCurveTo(a, e, a, e - r); if (me) { sh.lineTo(a, d + r); sh.quadraticCurveTo(a, d, a + r, d); } else { sh.lineTo(a, d + r); sh.quadraticCurveTo(a, d + H * .08, a - H * .16, d); sh.lineTo(a + r, d); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: .05, bevelEnabled: true, bevelThickness: .025, bevelSize: .022, bevelSegments: 4, curveSegments: 10 }), tex = k.label(text, Math.ceil(tw), 92, x => { x.clearRect(0, 0, tw, 92); x.font = f; x.fillStyle = "#fff"; x.textBaseline = "middle"; x.textAlign = "center"; x.fillText(text, tw / 2, 48); });
      const m = k.add(root, g, k.mat(`${PBR}uniform sampler2D t;uniform vec3 c0;uniform float lit;void main(){vec3 c=solid(c0,.05,.18,vec3(.9,.45,.25));vec3 n=normalize(N),V=normalize(cameraPosition-w);c+=c0*pow(1.-max(dot(n,V),0.),2.)*.6;vec2 q=vec2(o.x/${W.toFixed(4)}+.5,o.y/${H.toFixed(4)}+.5);float a=texture2D(t,q).a*step(.07,o.z);c=mix(c,vec3(1.12),a);gl_FragColor=vec4(fog(c*lit,w),1.);}`, { t: { value: tex }, c0: { value: rgb(me ? "#27b07c" : "#3b7fba") }, lit: { value: 1 } }));
      const from = V3((me ? .34 : -.02) * w + (R() - .5) * .1 * w, y + h * (.95 - i / (nB - 1) * .88), .06); B.push({ m, me, from, W, a: R(), b: R(), i });
    });
    return {
      set(q, time, lit) {
        base.set(q, time, lit); B.forEach(s => {
          const early = s.i < 3, t0 = early ? -.14 + s.i * .13 : .26 + (s.i - 3) * .07, pop = spring((q - t0) * 3.4), fl = Math.max(0, q - Math.max(t0 + .05, .36)), e = fl * fl, side = k.P ? (s.i % 2 ? 1 : -1) : (s.a > .35 ? -dir : dir);
          s.m.visible = pop > .01; s.m.scale.setScalar(Math.max(.001, pop)); s.m.position.set(s.from.x + side * ((k.P ? .5 : .7) * pop * .3 + e * (4 + s.b * 4)), s.from.y + .05 * Math.sin(time * 1.5 + s.i * 1.9) * pop + fl * (s.b - .25) * 1.5, s.from.z + pop * (.28 + s.a * .35) + fl * (2.2 + s.a * 3.4) + e * 5); s.m.rotation.set(.08 * Math.sin(time + s.i), side * -.25 * fl * 2 + .1 * Math.sin(time * .9 + s.i), (s.a - .5) * .25 * pop); s.m.material.uniforms.lit.value = lit;
        }); return 0;
      }, gone: base.gone,
    };
  },
};

/** How big the screen may be when something needs room above it. */
hang.rail.fit = .82;
