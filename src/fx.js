// ============================================================
//  fx.js – Blut, Flecken (Decals), Fleischbrocken, Feuer, Rauch,
//  Leuchtspuren, Nägel, Augen, Maden. Alles mit festen Obergrenzen.
// ============================================================
const FXQ = { blood: 700, decals: 420, gibs: 140, fire: 320, smoke: 140, nails: 160, maggots: 90 };
const FX = {};
const _q = new T.Quaternion(), _s = new V3(), _p = new V3(), _m = new T.Matrix4(), _c = new T.Color(), _u = new V3(0, 1, 0), _z = new V3(0, 0, 1), _e = new T.Euler();
let fxScene = null, fxCam = null;
const ZERO_M = new T.Matrix4().makeScale(0, 0, 0);

function splatTex() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#fff';
    const blob = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    blob(64, 64, 34);
    for (let i = 0; i < 14; i++) { const a = rng() * TAU, d = R(22, 42); blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, R(7, 16)); }
    for (let i = 0; i < 18; i++) { const a = rng() * TAU, d = R(44, 60); blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, R(2, 5)); }
  });
}
function glowTex() {
  return canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
}
function puffTex() {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = '#fff';
    for (let i = 0; i < 7; i++) { g.globalAlpha = 0.55; g.beginPath(); g.arc(32 + R(-12, 12), 32 + R(-12, 12), R(10, 18), 0, TAU); g.fill(); }
  });
}

class Inst {
  constructor(geo, mat, n, scene) {
    this.mesh = new T.InstancedMesh(geo, mat, n);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.n = n;
    this.mesh.setColorAt(0, _c.set(1, 1, 1));
    scene.add(this.mesh);
  }
  set(i, m, col) { this.mesh.setMatrixAt(i, m); if (col) this.mesh.setColorAt(i, col); }
  done(count) { this.mesh.count = count; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}

function initFX(scene, cam, q) {
  fxScene = scene; fxCam = cam;
  // Blut-Tropfen
  FX.blood = { inst: new Inst(geoIco(0), new T.MeshLambertMaterial({ color: '#fff' }), 700, scene), a: [] };
  // Flecken
  const dmat = new T.MeshLambertMaterial({ map: splatTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, alphaTest: 0.05 });
  FX.dec = { inst: new Inst(new T.PlaneGeometry(1, 1), dmat, 420, scene), list: [], idx: 0, grow: [] };
  FX.dec.inst.mesh.renderOrder = 1;
  // Fleischbrocken
  FX.gibs = { inst: new Inst(geoIco(0), new T.MeshLambertMaterial({ color: '#fff' }), 140, scene), a: [] };
  FX.gibs.inst.mesh.castShadow = true;
  // Feuer / Funken / Blitze (additiv)
  const fmat = new T.MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false });
  FX.fire = { inst: new Inst(new T.PlaneGeometry(1, 1), fmat, 320, scene), a: [] };
  FX.fire.inst.mesh.renderOrder = 3;
  const smat = new T.MeshLambertMaterial({ map: puffTex(), transparent: true, depthWrite: false, opacity: 0.55 });
  FX.smoke = { inst: new Inst(new T.PlaneGeometry(1, 1), smat, 140, scene), a: [] };
  FX.smoke.inst.mesh.renderOrder = 2;
  // Leuchtspuren
  const tg = new T.BufferGeometry();
  tg.setAttribute('position', new T.BufferAttribute(new Float32Array(64 * 6), 3).setUsage(T.DynamicDrawUsage));
  tg.setAttribute('color', new T.BufferAttribute(new Float32Array(64 * 6), 3).setUsage(T.DynamicDrawUsage));
  FX.tr = { line: new T.LineSegments(tg, new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })), a: [] };
  FX.tr.line.frustumCulled = false; scene.add(FX.tr.line);
  // Nägel
  const no = new Obj().cyl(0.006, 0.12, 0, -0.06, 0, '#9aa3ad', { seg: 5 }).cyl(0.018, 0.008, 0, 0.0, 0, '#c8ced6', { seg: 6 });
  FX.nails = { inst: new Inst(objGeo(no), VCMAT, 160, scene), a: [] };
  // Augen (leuchten im Dunkeln)
  FX.eyes = { inst: new Inst(geoIco(0), new T.MeshBasicMaterial({ color: '#fff', fog: false }), 64, scene), a: [] };
  // Maden
  const mo = new Obj().cyl(0.012, 0.045, 0, 0, 0, '#efe6c8', { seg: 5, rz: PI / 2 }).sph(0.011, 0.024, 0, 0, '#d8c9a0', { seg: 5 });
  FX.mag = { inst: new Inst(objGeo(mo), VCMAT, 90, scene), a: [] };
}

// ---------- Blut / Partikel ----------
// kind: 0 Blut, 1 Rauch-dunkel (Blut aus), 2 Funke, 3 Schleim
function spawnBlood(p, v, n = 10, spread = 1.5, size = 1, kind = 0) {
  const A = FX.blood.a;
  if (!BLOOD_ON && kind === 0) kind = 1;
  for (let i = 0; i < n; i++) {
    if (A.length >= FXQ.blood) A.shift();
    const s = (kind === 2 ? 0.01 : RR(0.01, 0.024)) * size;
    A.push({
      x: p.x + RR(-0.03, 0.03), y: p.y + RR(-0.03, 0.03), z: p.z + RR(-0.03, 0.03),
      vx: v.x + RR(-spread, spread), vy: v.y + RR(-spread, spread) * 0.8, vz: v.z + RR(-spread, spread),
      s, t: 0, life: kind === 1 ? RR(0.4, 0.9) : RR(1.2, 2.5), k: kind,
      r: kind === 1 ? 0.12 : kind === 2 ? 1 : kind === 3 ? 0.55 : RR(0.45, 0.8), g: kind === 1 ? 0.11 : kind === 2 ? RR(0.6, 0.9) : kind === 3 ? 0.62 : 0.02, b: kind === 1 ? 0.1 : kind === 2 ? 0.2 : kind === 3 ? 0.18 : 0.04,
    });
  }
}
function updBlood(dt) {
  const A = FX.blood.a, inst = FX.blood.inst;
  const g = PHYS.g * PHYS.gScale;
  let n = 0;
  for (let i = A.length - 1; i >= 0; i--) {
    const b = A[i];
    b.t += dt;
    if (b.t > b.life) { A.splice(i, 1); continue; }
    if (b.k === 1) { b.vx *= 0.96; b.vy = b.vy * 0.96 + 0.6 * dt; b.vz *= 0.96; }
    else b.vy -= (b.k === 2 ? g * 0.5 : g) * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.k !== 1 && b.k !== 2) {
      if (b.y <= 0.005) { if (Math.random() < 0.55) addDecal(_p.set(b.x, 0.004, b.z), _u, b.s * RR(6, 12), b.k === 3 ? 3 : 0); A.splice(i, 1); continue; }
      _p.set(b.x, b.y, b.z);
      let hit = false;
      for (const o of OBBS) { if (o.ghost) continue; const d = sphereOBB(_p, 0.02, o); if (d > 0) { if (Math.random() < 0.7) addDecal(_p.addScaledVector(_cn, d - 0.015), _cn, b.s * RR(5, 10), b.k === 3 ? 3 : 0); hit = true; break; } }
      if (hit) { A.splice(i, 1); continue; }
    } else if (b.y < 0) { b.y = 0; b.vy *= -0.3; }
  }
  for (let i = 0; i < A.length; i++) {
    const b = A[i];
    _p.set(b.x, b.y, b.z);
    const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
    const fade = b.k === 1 ? 1 + b.t * 3 : 1 - Math.max(0, b.t - b.life + 0.3) / 0.3;
    const st = b.k === 1 ? 1 : 1 + Math.min(sp * 0.12, 2.2);
    if (sp > 0.01) _q.setFromUnitVectors(_u, _s.set(b.vx / sp, b.vy / sp, b.vz / sp)); else _q.identity();
    _m.compose(_p, _q, _s.set(b.s * fade, b.s * st * fade, b.s * fade));
    inst.set(n, _m, _c.setRGB(b.r, b.g, b.b)); n++;
  }
  inst.done(n);
}

// ---------- Flecken ----------
// kind 0 Blut, 1 Ruß, 2 Einschussloch, 3 Schleim
function addDecal(p, nrm, size, kind = 0, grow = 0) {
  const D = FX.dec;
  if (!BLOOD_ON && kind === 0) { kind = 1; size *= 0.6; if (Math.random() < 0.6) return -1; }
  const i = D.idx; D.idx = (D.idx + 1) % FXQ.decals;
  const it = D.list[i] || (D.list[i] = {});
  it.p = p.clone().addScaledVector(nrm, 0.002 + (i % 7) * 0.0004);
  it.n = nrm.clone(); it.rot = Math.random() * TAU; it.s = size; it.sx = RR(0.75, 1.25);
  it.col = kind === 0 ? new T.Color().setRGB(RR(0.32, 0.55), 0.01, 0.02) : kind === 1 ? new T.Color(0.06, 0.06, 0.06) : kind === 2 ? new T.Color(0.04, 0.04, 0.04) : new T.Color(0.4, 0.5, 0.12);
  it.grow = grow; it.cur = grow ? size * 0.2 : size;
  writeDecal(i);
  if (D.list.length > D.inst.mesh.count) D.inst.done(Math.min(FXQ.decals, D.list.length));
  else { D.inst.mesh.instanceMatrix.needsUpdate = true; D.inst.mesh.instanceColor.needsUpdate = true; }
  if (grow) D.grow.push(i);
  return i;
}
function writeDecal(i) {
  const it = FX.dec.list[i];
  _q.setFromUnitVectors(_z, it.n);
  const q2 = new T.Quaternion().setFromAxisAngle(_z, it.rot);
  _q.multiply(q2);
  _m.compose(it.p, _q, _s.set(it.cur * it.sx, it.cur / it.sx, 1));
  FX.dec.inst.set(i, _m, it.col);
}
function updDecals(dt) {
  const D = FX.dec;
  if (!D.grow.length) return;
  for (let k = D.grow.length - 1; k >= 0; k--) {
    const i = D.grow[k], it = D.list[i];
    it.cur = Math.min(it.s, it.cur + it.grow * dt);
    writeDecal(i);
    if (it.cur >= it.s) D.grow.splice(k, 1);
  }
  D.inst.mesh.instanceMatrix.needsUpdate = true;
}
function clearDecals() { FX.dec.list.length = 0; FX.dec.idx = 0; FX.dec.grow.length = 0; FX.dec.inst.done(0); }

// ---------- Fleischbrocken ----------
function spawnGibs(p, v, n, col, size = 1, spread = 3, only = false) {
  const A = FX.gibs.a;
  for (let i = 0; i < n; i++) {
    if (A.length >= FXQ.gibs) A.shift();
    const c = only ? col.clone().multiplyScalar(RR(0.85, 1.1)) : BLOOD_ON ? (col && Math.random() < 0.45 ? col : (Math.random() < 0.7 ? new T.Color().setRGB(RR(0.45, 0.75), 0.03, 0.05) : new T.Color(0.95, 0.85, 0.75))) : (col && Math.random() < 0.6 ? col : new T.Color(0.25, 0.25, 0.27));
    A.push({
      x: p.x + RR(-0.08, 0.08), y: p.y + RR(-0.08, 0.08), z: p.z + RR(-0.08, 0.08),
      vx: v.x + RR(-spread, spread), vy: v.y + RR(0, spread * 1.2), vz: v.z + RR(-spread, spread),
      s: RR(0.025, 0.07) * size, sy: RR(0.6, 1.4), ax: new V3(RR(-1, 1), RR(-1, 1), RR(-1, 1)).normalize(), a: Math.random() * TAU, w: RR(-12, 12),
      t: 0, life: RR(25, 45), c, rest: false, bled: false,
    });
  }
}
function updGibs(dt) {
  const A = FX.gibs.a, inst = FX.gibs.inst, g = PHYS.g * PHYS.gScale;
  let n = 0;
  for (let i = A.length - 1; i >= 0; i--) {
    const b = A[i]; b.t += dt;
    if (b.t > b.life) { A.splice(i, 1); continue; }
    if (!b.rest) {
      b.vy -= g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt;
      if (b.y < b.s * 0.6) {
        b.y = b.s * 0.6;
        if (!b.bled && BLOOD_ON) { addDecal(_p.set(b.x, 0.004, b.z), _u, RR(0.12, 0.3), 0); b.bled = true; if (Math.random() < 0.3) sfx.splat(_p, 0.25); }
        b.vy *= -0.25; b.vx *= 0.6; b.vz *= 0.6; b.w *= 0.6;
        if (Math.abs(b.vy) < 0.4 && b.vx * b.vx + b.vz * b.vz < 0.05) b.rest = true;
      }
      _p.set(b.x, b.y, b.z);
      for (const o of OBBS) { if (o.ghost) continue; const d = sphereOBB(_p, b.s, o); if (d > 0) { b.x += _cn.x * d; b.y += _cn.y * d; b.z += _cn.z * d; const vn = b.vx * _cn.x + b.vy * _cn.y + b.vz * _cn.z; if (vn < 0) { b.vx -= 1.4 * vn * _cn.x; b.vy -= 1.4 * vn * _cn.y; b.vz -= 1.4 * vn * _cn.z; } if (BLOOD_ON && Math.random() < 0.2) addDecal(_p, _cn, 0.15, 0); } }
    }
  }
  for (let i = 0; i < A.length; i++) {
    const b = A[i];
    const sc = b.t > b.life - 2 ? (b.life - b.t) / 2 : 1;
    _q.setFromAxisAngle(b.ax, b.a);
    _m.compose(_p.set(b.x, b.y, b.z), _q, _s.set(b.s * sc, b.s * b.sy * sc, b.s * sc));
    inst.set(n++, _m, b.c);
  }
  inst.done(n);
}
function clearGibs() { FX.gibs.a.length = 0; FX.gibs.inst.done(0); }

// ---------- Feuer, Funken, Blitze ----------
function spawnFire(p, v, n = 1, size = 1, life = 0.6, hot = 0) {
  const A = FX.fire.a;
  for (let i = 0; i < n; i++) {
    if (A.length >= FXQ.fire) A.shift();
    A.push({ x: p.x, y: p.y, z: p.z, vx: v.x + RR(-0.4, 0.4), vy: v.y + RR(0, 0.6), vz: v.z + RR(-0.4, 0.4), s: size * RR(0.25, 0.45), t: 0, life: life * RR(0.7, 1.2), hot, up: hot === 2 ? -6 : 1.6 });
  }
}
function updFire(dt) {
  const A = FX.fire.a, inst = FX.fire.inst;
  let n = 0;
  _q.copy(fxCam.quaternion);
  for (let i = A.length - 1; i >= 0; i--) {
    const b = A[i]; b.t += dt;
    if (b.t > b.life) { A.splice(i, 1); continue; }
    b.vy += b.up * dt; b.vx *= 0.97; b.vz *= 0.97;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y < 0.02 && b.hot === 2) { b.y = 0.02; b.vy *= -0.4; }
  }
  for (let i = 0; i < A.length; i++) {
    const b = A[i], k = b.t / b.life;
    const sc = b.hot === 1 ? b.s * (0.4 + k * 2.6) : b.hot === 2 ? b.s * (1 - k) : b.s * (0.6 + Math.sin(k * PI) * 1.1);
    _m.compose(_p.set(b.x, b.y, b.z), _q, _s.set(sc, sc, sc));
    if (b.hot === 2) _c.setRGB(1, 0.85 - k * 0.4, 0.4 - k * 0.3);
    else if (b.hot === 1) _c.setRGB(1 - k * 0.5, 0.75 - k * 0.55, 0.35 - k * 0.3);
    else _c.setRGB(0.95 - k * 0.3, 0.45 - k * 0.38, 0.08 * (1 - k));
    const fade = (1 - k * k) * 0.8;
    _c.multiplyScalar(fade);
    inst.set(n++, _m, _c);
  }
  inst.done(n);
}
function spawnSmoke(p, n = 1, size = 1, dark = 0.2, rise = 0.8) {
  const A = FX.smoke.a;
  for (let i = 0; i < n; i++) {
    if (A.length >= FXQ.smoke) A.shift();
    A.push({ x: p.x + RR(-0.15, 0.15), y: p.y, z: p.z + RR(-0.15, 0.15), vx: RR(-0.3, 0.3), vy: rise * RR(0.6, 1.4), vz: RR(-0.3, 0.3), s: size * RR(0.4, 0.7), t: 0, life: RR(1.4, 2.6), d: dark, rot: Math.random() * TAU });
  }
}
function updSmoke(dt) {
  const A = FX.smoke.a, inst = FX.smoke.inst;
  let n = 0;
  for (let i = A.length - 1; i >= 0; i--) {
    const b = A[i]; b.t += dt;
    if (b.t > b.life) { A.splice(i, 1); continue; }
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vx *= 0.98; b.vz *= 0.98;
  }
  for (let i = 0; i < A.length; i++) {
    const b = A[i], k = b.t / b.life;
    _q.copy(fxCam.quaternion).multiply(new T.Quaternion().setFromAxisAngle(_z, b.rot + k));
    const sc = b.s * (0.6 + k * 1.8);
    _m.compose(_p.set(b.x, b.y, b.z), _q, _s.set(sc, sc, sc));
    const v = b.d * (1 - k * 0.5);
    inst.set(n++, _m, _c.setRGB(v, v, v));
  }
  inst.done(n);
}
function clearSmokeFire() { FX.fire.a.length = 0; FX.smoke.a.length = 0; }

// ---------- Leuchtspuren ----------
function addTracer(a, b, col = [1, 0.85, 0.4], life = 0.07) {
  const A = FX.tr.a; if (A.length >= 64) A.shift();
  A.push({ a: a.clone(), b: b.clone(), t: 0, life, col });
}
function updTracers(dt) {
  const A = FX.tr.a, pos = FX.tr.line.geometry.attributes.position, col = FX.tr.line.geometry.attributes.color;
  let n = 0;
  for (let i = A.length - 1; i >= 0; i--) { A[i].t += dt; if (A[i].t > A[i].life) A.splice(i, 1); }
  for (const s of A) {
    const k = 1 - s.t / s.life;
    // kurzer Strich, der vom Lauf zum Ziel wandert
    const t0 = Math.min(1, s.t / s.life * 1.6), t1 = Math.min(1, t0 + 0.35);
    pos.setXYZ(n * 2, lerp(s.a.x, s.b.x, t0), lerp(s.a.y, s.b.y, t0), lerp(s.a.z, s.b.z, t0));
    pos.setXYZ(n * 2 + 1, lerp(s.a.x, s.b.x, t1), lerp(s.a.y, s.b.y, t1), lerp(s.a.z, s.b.z, t1));
    col.setXYZ(n * 2, s.col[0] * k * 0.4, s.col[1] * k * 0.4, s.col[2] * k * 0.4);
    col.setXYZ(n * 2 + 1, s.col[0] * k, s.col[1] * k, s.col[2] * k);
    n++;
  }
  FX.tr.line.geometry.setDrawRange(0, n * 2);
  pos.needsUpdate = true; col.needsUpdate = true;
}

// ---------- Nägel ----------
function addNail(pc, wp, wdir) {
  const A = FX.nails.a;
  if (A.length >= FXQ.nails) { const o = A.shift(); if (o.pc) detach(o); }
  const nl = { pc: null, l: new V3(), w: wp.clone(), d: wdir.clone().normalize(), dl: new V3(), onRemove: (e) => { e.pc = null; e.dead = true; } };
  if (pc) { updateFrame(pc); w2l(pc, wp, _p); attach(nl, pc, _p); dirW2L(pc, nl.d, nl.dl); }
  A.push(nl);
  return nl;
}
function updNails() {
  const A = FX.nails.a, inst = FX.nails.inst;
  let n = 0;
  for (let i = A.length - 1; i >= 0; i--) if (A[i].dead) A.splice(i, 1);
  for (const nl of A) {
    if (nl.pc) { l2w(nl.pc, nl.l, nl.w); dirL2W(nl.pc, nl.dl, nl.d); }
    _q.setFromUnitVectors(_u, _s.copy(nl.d).negate());
    _m.compose(nl.w, _q, _s.set(1, 1, 1));
    inst.set(n++, _m);
  }
  inst.done(n);
}
function clearNails() { for (const n of FX.nails.a) if (n.pc) detach(n); FX.nails.a.length = 0; FX.nails.inst.done(0); }

// ---------- Augen ----------
function updEyes(list, blackout) {
  const inst = FX.eyes.inst;
  let n = 0;
  for (const e of list) {
    if (!e.pc || !e.pc.alive || n >= 64) continue;
    l2w(e.pc, e.l, _p);
    const s = e.on ? (blackout ? 0.022 : 0.016) : 0.012;
    _m.compose(_p, _q.identity(), _s.set(s, s, s));
    inst.set(n++, _m, e.on ? _c.setRGB(1, 0.08, 0.05) : _c.setRGB(0.05, 0.03, 0.03));
  }
  inst.done(n);
}

// ---------- Maden (eklig) ----------
function addMaggot(pc, l, w) {
  const A = FX.mag.a; if (A.length >= FXQ.maggots) A.shift();
  const m = { pc: null, l: new V3(), w: w ? w.clone() : new V3(), ph: Math.random() * TAU, dir: Math.random() * TAU, sp: RR(0.03, 0.08), onRemove: (e) => { e.pc = null; } };
  if (pc) attach(m, pc, l);
  A.push(m);
}
function updMaggots(dt, t) {
  const A = FX.mag.a, inst = FX.mag.inst;
  let n = 0;
  for (const m of A) {
    m.ph += dt * 9;
    if (m.pc) l2w(m.pc, m.l, _p);
    else { m.dir += RR(-2, 2) * dt; m.w.x += Math.cos(m.dir) * m.sp * dt; m.w.z += Math.sin(m.dir) * m.sp * dt; _p.copy(m.w); }
    const wig = Math.sin(m.ph) * 0.5;
    _e.set(0, m.dir + wig, Math.sin(m.ph * 0.7) * 0.3);
    _q.setFromEuler(_e);
    const sq = 1 + Math.sin(m.ph * 2) * 0.25;
    _m.compose(_p, _q, _s.set(sq, 1 / sq, 1 / sq));
    inst.set(n++, _m);
  }
  inst.done(n);
}
function clearMaggots() { for (const m of FX.mag.a) if (m.pc) detach(m); FX.mag.a.length = 0; FX.mag.inst.done(0); }

function updFX(dt, t) {
  updBlood(dt); updDecals(dt); updGibs(dt); updFire(dt); updSmoke(dt); updTracers(dt); updNails(); updMaggots(dt, t);
}
