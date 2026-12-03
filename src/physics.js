// ============================================================
//  physics.js – eigene Ragdoll-Physik (Verlet / Position Based)
//  Jedes Teil (Piece) ist ein starres Dreieck aus 3 Partikeln.
//  Gelenke, Nägel, Greifer … sind "Links" zwischen Punkten auf Teilen.
//  Teile lassen sich an jeder Ebene zerschneiden (echter Schnitt durchs Modell).
// ============================================================
const PHYS = { dt: 1 / 120, iters: 6, g: 9.81, gScale: 1, frozen: false, time: 0 };
const PIECES = [];
const LINKS = [];
const OBBS = [];
let groupsDirty = true;

class Particle {
  constructor(x, y, z) { this.x = x; this.y = y; this.z = z; this.px = x; this.py = y; this.pz = z; }
}

let PID = 1;
class Piece {
  constructor(owner, kind) {
    this.id = PID++; this.owner = owner; this.kind = kind;
    this.P = [new Particle(0, 0, 0), new Particle(0, 0, 0), new Particle(0, 0, 0)];
    this.L = 0.3; this.w = 0.1; this.im = 1; this.mass = 1;
    this.o = new V3(); this.ex = new V3(1, 0, 0); this.ey = new V3(0, 1, 0); this.ez = new V3(0, 0, 1);
    this.mat = new T.Matrix4();
    this.shells = []; this.min = new V3(); this.max = new V3(); this.rad = 0.2;
    this.sph = []; this.att = [];
    this.alive = true; this.group = this.id; this.bone = -1;
    this.anat = -1; this.off = new V3();
    this.hp = 50; this.res = 1; this.burn = 0; this.char = 0; this.charDrawn = 0;
    this.fric = 0.55; this.bounce = 0; this.sleep = 0; this.touchFloor = false;
    this.lastHit = 0; this.cutCount = 0;
  }
  setMass(m) { this.mass = m; this.im = 3 / m; }
}

// ---------- Frame (Koordinatensystem) eines Teils ----------
function updateFrame(pc) {
  const a = pc.P[0], b = pc.P[1], c = pc.P[2];
  const ey = pc.ey.set(b.x - a.x, b.y - a.y, b.z - a.z);
  const ly = ey.length(); if (ly < 1e-9) ey.set(0, 1, 0); else ey.multiplyScalar(1 / ly);
  const ex = pc.ex.set(c.x - a.x, c.y - a.y, c.z - a.z);
  ex.addScaledVector(ey, -ex.dot(ey));
  const lx = ex.length(); if (lx < 1e-9) { ex.set(1, 0, 0); ex.addScaledVector(ey, -ex.dot(ey)).normalize(); } else ex.multiplyScalar(1 / lx);
  pc.ez.crossVectors(ex, ey);
  pc.o.set(a.x, a.y, a.z);
  pc.mat.makeBasis(ex, ey, pc.ez).setPosition(pc.o);
}
function l2w(pc, l, out) {
  return out.copy(pc.o).addScaledVector(pc.ex, l.x).addScaledVector(pc.ey, l.y).addScaledVector(pc.ez, l.z);
}
function w2l(pc, w, out) {
  const dx = w.x - pc.o.x, dy = w.y - pc.o.y, dz = w.z - pc.o.z;
  return out.set(dx * pc.ex.x + dy * pc.ex.y + dz * pc.ex.z, dx * pc.ey.x + dy * pc.ey.y + dz * pc.ey.z, dx * pc.ez.x + dy * pc.ez.y + dz * pc.ez.z);
}
function dirL2W(pc, l, out) { return out.set(0, 0, 0).addScaledVector(pc.ex, l.x).addScaledVector(pc.ey, l.y).addScaledVector(pc.ez, l.z); }
function dirW2L(pc, w, out) { return out.set(w.dot(pc.ex), w.dot(pc.ey), w.dot(pc.ez)); }
function pieceCenter(pc, out) {
  return l2w(pc, _tmpL.set((pc.min.x + pc.max.x) / 2, (pc.min.y + pc.max.y) / 2, (pc.min.z + pc.max.z) / 2), out);
}
const _tmpL = new V3();

// ---------- Punkt auf einem Teil (Anker) ----------
// Gewichte: Punkt = a*wa + b*wb + c*wc + ez*lz
function calcW(e) {
  const pc = e.pc;
  e.wb = e.l.y / pc.L; e.wc = e.l.x / pc.w; e.wa = 1 - e.wb - e.wc; e.lz = e.l.z;
  e.W = e.wa * e.wa + e.wb * e.wb + e.wc * e.wc;
}
function attach(e, pc, l) {
  if (e.pc && e.pc !== pc) detach(e);
  e.pc = pc; if (!e.l) e.l = new V3(); e.l.copy(l); calcW(e);
  if (pc.att.indexOf(e) < 0) pc.att.push(e);
  return e;
}
function detach(e) { if (e.pc) { const i = e.pc.att.indexOf(e); if (i >= 0) e.pc.att.splice(i, 1); } e.pc = null; }
function epPos(e, out) {
  if (!e.pc) return out.copy(e.w);
  const P = e.pc.P, ez = e.pc.ez;
  out.x = P[0].x * e.wa + P[1].x * e.wb + P[2].x * e.wc + ez.x * e.lz;
  out.y = P[0].y * e.wa + P[1].y * e.wb + P[2].y * e.wc + ez.y * e.lz;
  out.z = P[0].z * e.wa + P[1].z * e.wb + P[2].z * e.wc + ez.z * e.lz;
  return out;
}
function epVel(e, out) { // Verschiebung pro Schritt
  const P = e.pc.P;
  out.x = (P[0].x - P[0].px) * e.wa + (P[1].x - P[1].px) * e.wb + (P[2].x - P[2].px) * e.wc;
  out.y = (P[0].y - P[0].py) * e.wa + (P[1].y - P[1].py) * e.wb + (P[2].y - P[2].py) * e.wc;
  out.z = (P[0].z - P[0].pz) * e.wa + (P[1].z - P[1].pz) * e.wb + (P[2].z - P[2].pz) * e.wc;
  return out;
}
// verschiebt den Punkt (bei festem Rest) um s*d
function epMove(e, dx, dy, dz, s) {
  const P = e.pc.P, k = s * e.pc.im;
  let f = e.wa * k; P[0].x += dx * f; P[0].y += dy * f; P[0].z += dz * f;
  f = e.wb * k; P[1].x += dx * f; P[1].y += dy * f; P[1].z += dz * f;
  f = e.wc * k; P[2].x += dx * f; P[2].y += dy * f; P[2].z += dz * f;
}
// verschiebt den Punkt genau um d (ohne Massen-Betrachtung)
function epShift(e, dx, dy, dz) {
  const P = e.pc.P, k = 1 / e.W;
  let f = e.wa * k; P[0].x += dx * f; P[0].y += dy * f; P[0].z += dz * f;
  f = e.wb * k; P[1].x += dx * f; P[1].y += dy * f; P[1].z += dz * f;
  f = e.wc * k; P[2].x += dx * f; P[2].y += dy * f; P[2].z += dz * f;
}
// Impuls (Masse·Geschwindigkeit) an einem Punkt
function epImpulse(e, jx, jy, jz) {
  const P = e.pc.P, k = e.pc.im * PHYS.dt;
  let f = e.wa * k; P[0].px -= jx * f; P[0].py -= jy * f; P[0].pz -= jz * f;
  f = e.wb * k; P[1].px -= jx * f; P[1].py -= jy * f; P[1].pz -= jz * f;
  f = e.wc * k; P[2].px -= jx * f; P[2].py -= jy * f; P[2].pz -= jz * f;
  e.pc.sleep = 0;
}
const _ep = { pc: null, l: new V3(), wa: 0, wb: 0, wc: 0, lz: 0, W: 1 };
function impulseAt(pc, worldP, j) {
  updateFrame(pc);
  w2l(pc, worldP, _ep.l); _ep.pc = pc; calcW(_ep);
  // sehr weit außerhalb liegende Punkte nicht übertreiben
  const s = 1 / Math.max(1, Math.sqrt(_ep.W) * 0.8);
  epImpulse(_ep, j.x * s, j.y * s, j.z * s);
}
function setVelocity(pc, v) {
  const d = PHYS.dt;
  for (const p of pc.P) { p.px = p.x - v.x * d; p.py = p.y - v.y * d; p.pz = p.z - v.z * d; }
  pc.sleep = 0;
}
function addVelocity(pc, v) {
  const d = PHYS.dt;
  for (const p of pc.P) { p.px -= v.x * d; p.py -= v.y * d; p.pz -= v.z * d; }
  pc.sleep = 0;
}
function pieceVel(pc, out) {
  out.set(0, 0, 0);
  for (const p of pc.P) { out.x += p.x - p.px; out.y += p.y - p.py; out.z += p.z - p.pz; }
  return out.multiplyScalar(1 / (3 * PHYS.dt));
}

// ---------- Links (Gelenke, Nägel, Greifer, Spieße) ----------
class Link {
  constructor(kind) {
    this.kind = kind; this.A = { pc: null, l: new V3(), w: new V3(), link: this }; this.B = { pc: null, l: new V3(), w: new V3(), link: this };
    this.rest = 0; this.min = -1; this.max = -1; this.k = 1; this.dead = false; this.breakAt = 0;
  }
}
function addLink(L) { LINKS.push(L); groupsDirty = true; return L; }
function removeLink(L) {
  if (L.dead) return; L.dead = true; detach(L.A); detach(L.B);
  const i = LINKS.indexOf(L); if (i >= 0) LINKS.splice(i, 1);
  groupsDirty = true;
}
const _la = new V3(), _lb = new V3();
function solveLink(L) {
  epPos(L.A, _la); epPos(L.B, _lb);
  let dx = _lb.x - _la.x, dy = _lb.y - _la.y, dz = _lb.z - _la.z;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  let rest = L.rest;
  if (L.min >= 0 || L.max >= 0) {
    if (L.min >= 0 && len < L.min) rest = L.min;
    else if (L.max >= 0 && len > L.max) rest = L.max;
    else return;
  }
  const C = len - rest;
  if (Math.abs(C) < 1e-7) return;
  if (len < 1e-7) return;
  dx /= len; dy /= len; dz /= len;
  const WA = L.A.pc ? L.A.pc.im * L.A.W : 0, WB = L.B.pc ? L.B.pc.im * L.B.W : 0;
  const W = WA + WB; if (W <= 0) return;
  const lam = C / W * L.k;
  if (L.A.pc) epMove(L.A, dx, dy, dz, lam);
  if (L.B.pc) epMove(L.B, dx, dy, dz, -lam);
  if (L.breakAt > 0 && C > L.breakAt) L._break = true;
}

// ---------- starres Dreieck ----------
function solveRigid(pc) {
  const P = pc.P, L = pc.L, w = pc.w;
  rigidPair(P[0], P[1], L); rigidPair(P[0], P[2], w); rigidPair(P[1], P[2], Math.sqrt(L * L + w * w));
}
function rigidPair(a, b, rest) {
  let dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz); if (len < 1e-9) return;
  const f = (len - rest) / len * 0.5;
  dx *= f; dy *= f; dz *= f;
  a.x += dx; a.y += dy; a.z += dz; b.x -= dx; b.y -= dy; b.z -= dz;
}

// ---------- Teil einpassen: Ursprung = unten-Mitte der Geometrie ----------
// shells sind in "alten" lokalen Koordinaten (Frame fr). Gibt Verschiebung zurück.
function shellBounds(shells, mn, mx) {
  mn.set(1e9, 1e9, 1e9); mx.set(-1e9, -1e9, -1e9);
  for (const s of shells) {
    const p = s.p;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      if (x < mn.x) mn.x = x; if (x > mx.x) mx.x = x;
      if (y < mn.y) mn.y = y; if (y > mx.y) mx.y = y;
      if (z < mn.z) mn.z = z; if (z > mx.z) mx.z = z;
    }
  }
}
const _vA = new V3(), _vB = new V3(), _vC = new V3(), _vv = new V3();
// fr: {o,ex,ey,ez, vel(l,out)}  – Frame, in dem die shells gerade liegen
function fitPiece(pc, shells, fr, velFn) {
  const mn = new V3(), mx = new V3();
  shellBounds(shells, mn, mx);
  const ol = new V3((mn.x + mx.x) / 2, mn.y, (mn.z + mx.z) / 2);
  for (const s of shells) { const p = s.p; for (let i = 0; i < p.length; i += 3) { p[i] -= ol.x; p[i + 1] -= ol.y; p[i + 2] -= ol.z; } }
  pc.shells = shells;
  pc.min.copy(mn).sub(ol); pc.max.copy(mx).sub(ol);
  pc.L = Math.max(mx.y - mn.y, 0.02);
  pc.w = Math.max((mx.x - mn.x) / 2, 0.035);
  const hx = (mx.x - mn.x) / 2, hz = (mx.z - mn.z) / 2;
  pc.rad = Math.sqrt(hx * hx + hz * hz + pc.L * pc.L / 4);
  const toW = (lx, ly, lz, out) => out.copy(fr.o).addScaledVector(fr.ex, lx).addScaledVector(fr.ey, ly).addScaledVector(fr.ez, lz);
  const pts = [[ol.x, ol.y, ol.z], [ol.x, ol.y + pc.L, ol.z], [ol.x + pc.w, ol.y, ol.z]];
  for (let i = 0; i < 3; i++) {
    const p = pc.P[i], q = pts[i];
    toW(q[0], q[1], q[2], _vA);
    if (velFn) velFn(q[0], q[1], q[2], _vv); else _vv.set(0, 0, 0);
    p.x = _vA.x; p.y = _vA.y; p.z = _vA.z; p.px = p.x - _vv.x; p.py = p.y - _vv.y; p.pz = p.z - _vv.z;
  }
  buildSpheres(pc);
  updateFrame(pc);
  return ol;
}
function buildSpheres(pc) {
  const mn = pc.min, mx = pc.max;
  const sx = mx.x - mn.x, sy = mx.y - mn.y, sz = mx.z - mn.z;
  let r = Math.min(sx, sy, sz) / 2;
  r = clamp(r, 0.025, pc.owner && pc.owner.isProp ? 0.3 : 0.16);
  const n = (s) => Math.max(1, Math.min(3, Math.ceil(s / (2 * r * 1.35))));
  let nx = n(sx), ny = n(sy), nz = n(sz);
  while (nx * ny * nz > 8) { if (ny >= nx && ny >= nz) ny--; else if (nx >= nz) nx--; else nz--; }
  pc.sph = [];
  const at = (k, cnt, lo, s) => cnt === 1 ? lo + s / 2 : lo + r + (s - 2 * r) * k / (cnt - 1);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
    const e = { pc, l: new V3(at(i, nx, mn.x, sx), at(j, ny, mn.y, sy), at(k, nz, mn.z, sz)), r };
    calcW(e); pc.sph.push(e);
  }
}

// ---------- statische Kollisions-Boxen (OBB) ----------
class OBB {
  constructor(cx, cy, cz, hx, hy, hz, ry = 0, rx = 0, rz = 0) {
    this.c = new V3(cx, cy, cz); this.h = [hx, hy, hz];
    const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
    this.u = [new V3(1, 0, 0).applyQuaternion(q), new V3(0, 1, 0).applyQuaternion(q), new V3(0, 0, 1).applyQuaternion(q)];
    this.br = Math.sqrt(hx * hx + hy * hy + hz * hz);
    this.vel = new V3(); this.tag = '';
    this.solid = true; // Spieler kollidiert
  }
  update() { this.br = Math.sqrt(this.h[0] ** 2 + this.h[1] ** 2 + this.h[2] ** 2); }
}
const _cp = new V3(), _cn = new V3();
// Kugel gegen OBB; liefert Eindringtiefe (>0) und Normale in _cn
function sphereOBB(p, r, b) {
  const dx = p.x - b.c.x, dy = p.y - b.c.y, dz = p.z - b.c.z;
  const R2 = b.br + r; if (dx * dx + dy * dy + dz * dz > R2 * R2) return 0;
  const u = b.u, h = b.h;
  const lx = dx * u[0].x + dy * u[0].y + dz * u[0].z;
  const ly = dx * u[1].x + dy * u[1].y + dz * u[1].z;
  const lz = dx * u[2].x + dy * u[2].y + dz * u[2].z;
  if (Math.abs(lx) < h[0] && Math.abs(ly) < h[1] && Math.abs(lz) < h[2]) {
    const px = h[0] - Math.abs(lx), py = h[1] - Math.abs(ly), pz = h[2] - Math.abs(lz);
    if (px <= py && px <= pz) { _cn.copy(u[0]).multiplyScalar(Math.sign(lx) || 1); return px + r; }
    if (py <= pz) { _cn.copy(u[1]).multiplyScalar(Math.sign(ly) || 1); return py + r; }
    _cn.copy(u[2]).multiplyScalar(Math.sign(lz) || 1); return pz + r;
  }
  const qx = clamp(lx, -h[0], h[0]), qy = clamp(ly, -h[1], h[1]), qz = clamp(lz, -h[2], h[2]);
  _cp.copy(b.c).addScaledVector(u[0], qx).addScaledVector(u[1], qy).addScaledVector(u[2], qz);
  _cn.set(p.x - _cp.x, p.y - _cp.y, p.z - _cp.z);
  const d = _cn.length();
  if (d >= r || d < 1e-9) return 0;
  _cn.multiplyScalar(1 / d);
  return r - d;
}
// Strahl gegen OBB → t oder -1, Normale in _cn
function rayOBB(o, d, b, maxT) {
  const u = b.u, h = b.h;
  const rx = o.x - b.c.x, ry = o.y - b.c.y, rz = o.z - b.c.z;
  let tmin = 0, tmax = maxT, axis = -1, sgn = 1;
  for (let i = 0; i < 3; i++) {
    const e = rx * u[i].x + ry * u[i].y + rz * u[i].z;
    const f = d.x * u[i].x + d.y * u[i].y + d.z * u[i].z;
    if (Math.abs(f) < 1e-9) { if (Math.abs(e) > h[i]) return -1; continue; }
    let t1 = (-h[i] - e) / f, t2 = (h[i] - e) / f, s = -1;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = i; sgn = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  if (axis < 0) return -1; // Start innen
  _cn.copy(u[axis]).multiplyScalar(sgn);
  return tmin;
}

// ---------- Strahl gegen Teile ----------
const _ro = new V3(), _rd = new V3(), _rc = new V3();
function rayPiece(pc, o, d, maxT) {
  pieceCenter(pc, _rc);
  const ox = _rc.x - o.x, oy = _rc.y - o.y, oz = _rc.z - o.z;
  const tc = ox * d.x + oy * d.y + oz * d.z;
  if (tc < -pc.rad) return null;
  const d2 = ox * ox + oy * oy + oz * oz - tc * tc;
  if (d2 > pc.rad * pc.rad) return null;
  w2l(pc, o, _ro); dirW2L(pc, d, _rd);
  const mn = pc.min, mx = pc.max;
  let tmin = 0, tmax = maxT, axis = -1, sgn = 1;
  const lo = [mn.x, mn.y, mn.z], hi = [mx.x, mx.y, mx.z], ro = [_ro.x, _ro.y, _ro.z], rd = [_rd.x, _rd.y, _rd.z];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(rd[i]) < 1e-9) { if (ro[i] < lo[i] || ro[i] > hi[i]) return null; continue; }
    let t1 = (lo[i] - ro[i]) / rd[i], t2 = (hi[i] - ro[i]) / rd[i], s = -1;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = i; sgn = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  const n = new V3(); if (axis >= 0) n.setComponent(axis, sgn);
  return { pc, t: tmin, tOut: tmax, nl: n };
}
function raycastAll(o, d, maxT, opt = {}) {
  let best = null;
  for (const pc of PIECES) {
    if (!pc.alive || (opt.skip && opt.skip(pc))) continue;
    const h = rayPiece(pc, o, d, best ? best.t : maxT);
    if (h && (!best || h.t < best.t)) best = h;
  }
  let st = -1, sn = new V3(), sb = null;
  for (const b of OBBS) {
    if (b.noRay) continue;
    const t = rayOBB(o, d, b, best ? best.t : (st > 0 ? st : maxT));
    if (t >= 0 && (st < 0 || t < st)) { st = t; sn.copy(_cn); sb = b; }
  }
  if (d.y < -1e-6) { const t = -o.y / d.y; if (t > 0 && t < maxT && (st < 0 || t < st) && (!best || t < best.t)) { st = t; sn.set(0, 1, 0); sb = null; } }
  if (st >= 0 && (!best || st < best.t)) return { pc: null, obb: sb, t: st, p: o.clone().addScaledVector(d, st), n: sn };
  if (best) {
    best.p = o.clone().addScaledVector(d, best.t);
    best.n = dirL2W(best.pc, best.nl, new V3());
    best.pOut = o.clone().addScaledVector(d, best.tOut);
    return best;
  }
  return null;
}

// ---------- Verbundene Gruppen (für Kollisionen untereinander) ----------
function computeGroups() {
  const par = new Map();
  const find = (x) => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
  for (const pc of PIECES) par.set(pc.id, pc.id);
  for (const L of LINKS) {
    if (L.A.pc && L.B.pc && L.kind !== 'grab') { const a = find(L.A.pc.id), b = find(L.B.pc.id); if (a !== b) par.set(a, b); }
  }
  for (const pc of PIECES) pc.group = find(pc.id);
  groupsDirty = false;
}

// ---------- Hauptschritt ----------
const HASH = new Map();
const SPH = [];
const _sp = new V3(), _sv = new V3(), _sq = new V3();
let hooks = { preSolve: null, sphereHit: null };

function physStep(dt) {
  PHYS.time += dt;
  if (groupsDirty) computeGroups();
  const g = -PHYS.g * PHYS.gScale * dt * dt;
  const dampAir = PHYS.gScale === 0 ? 0.985 : 0.998;
  const maxV = 0.5;
  for (const pc of PIECES) {
    if (!pc.alive) continue;
    const P = pc.P;
    // mittlere Geschwindigkeit des Teils → Drehung dämpfen (kein wildes Kreiseln)
    const mx = (P[0].x - P[0].px + P[1].x - P[1].px + P[2].x - P[2].px) / 3;
    const my = (P[0].y - P[0].py + P[1].y - P[1].py + P[2].y - P[2].py) / 3;
    const mz = (P[0].z - P[0].pz + P[1].z - P[1].pz + P[2].z - P[2].pz) / 3;
    let ad = 0.992;
    // liegt still am Boden → stärker beruhigen (kein Zittern)
    if (pc.touchFloor && mx * mx + my * my + mz * mz < 1.2e-5) ad = 0.8;
    const gm = g * (pc.gMul != null ? pc.gMul : 1);
    for (const p of P) {
      let vx = p.x - p.px, vy = p.y - p.py, vz = p.z - p.pz;
      vx = (mx + (vx - mx) * ad) * dampAir; vy = (my + (vy - my) * ad) * dampAir; vz = (mz + (vz - mz) * ad) * dampAir;
      if (ad < 0.9) { vx *= 0.9; vz *= 0.9; }
      const v2 = vx * vx + vy * vy + vz * vz;
      if (v2 > maxV * maxV) { const s = maxV / Math.sqrt(v2); vx *= s; vy *= s; vz *= s; }
      p.px = p.x; p.py = p.y; p.pz = p.z;
      p.x += vx; p.y += vy + gm; p.z += vz;
    }
  }
  if (hooks.preSolve) hooks.preSolve(dt);
  const it = PHYS.iters;
  for (let k = 0; k < it; k++) {
    for (const pc of PIECES) if (pc.alive) { updateFrame(pc); solveRigid(pc); }
    for (let i = LINKS.length - 1; i >= 0; i--) {
      const L = LINKS[i]; if (!L.dead) solveLink(L);
      if (L._break) { L._break = false; if (L.onBreak) L.onBreak(L); else removeLink(L); }
    }
    if (k >= it - 2) collideWorld(k === it - 1);
  }
  collidePieces();
  for (const pc of PIECES) if (pc.alive) { solveRigid(pc); updateFrame(pc); }
}

function collideWorld(withFriction) {
  for (const pc of PIECES) {
    if (!pc.alive) continue;
    updateFrame(pc);
    pc.touchFloor = false;
    const fr = pc.fric;
    for (const s of pc.sph) {
      epPos(s, _sp);
      // Boden
      const pen = s.r - _sp.y;
      if (pen > 0) {
        epShift(s, 0, pen, 0); pc.touchFloor = true;
        if (withFriction) {
          epVel(s, _sv);
          epShift(s, -_sv.x * fr, (_sv.y > 0 && pc.bounce) ? 0 : 0, -_sv.z * fr);
        }
        _sp.y += pen;
      }
      // Wände / Kisten
      for (let i = 0; i < OBBS.length; i++) {
        const b = OBBS[i]; if (b.ghost) continue;
        const d = sphereOBB(_sp, s.r, b);
        if (d > 0) {
          epShift(s, _cn.x * d, _cn.y * d, _cn.z * d);
          _sp.addScaledVector(_cn, d);
          if (b.onTouch) b.onTouch(pc, s, _sp, b);
          if (withFriction) {
            epVel(s, _sv);
            // Relativbewegung zur bewegten Box
            _sv.x -= b.vel.x * PHYS.dt; _sv.y -= b.vel.y * PHYS.dt; _sv.z -= b.vel.z * PHYS.dt;
            const vn = _sv.dot(_cn);
            _sv.addScaledVector(_cn, -vn);
            epShift(s, -_sv.x * fr * 0.6, -_sv.y * fr * 0.6, -_sv.z * fr * 0.6);
          }
        }
      }
    }
  }
}

function collidePieces() {
  HASH.clear(); SPH.length = 0;
  const C = 0.5;
  for (const pc of PIECES) {
    if (!pc.alive) continue;
    for (const s of pc.sph) {
      const p = epPos(s, s.wp || (s.wp = new V3()));
      SPH.push(s);
      const key = (Math.floor(p.x / C) * 92837111) ^ (Math.floor(p.y / C) * 689287499) ^ (Math.floor(p.z / C) * 283923481);
      let arr = HASH.get(key); if (!arr) { arr = []; HASH.set(key, arr); } arr.push(s);
    }
  }
  for (const s of SPH) {
    const p = s.wp;
    const cx = Math.floor(p.x / C), cy = Math.floor(p.y / C), cz = Math.floor(p.z / C);
    for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) for (let iz = -1; iz <= 1; iz++) {
      const arr = HASH.get(((cx + ix) * 92837111) ^ ((cy + iy) * 689287499) ^ ((cz + iz) * 283923481));
      if (!arr) continue;
      for (const o of arr) {
        if (o === s || o.pc.group === s.pc.group || o.pc.id < s.pc.id) continue;
        const q = o.wp;
        const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, rr = s.r + o.r;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= rr * rr || d2 < 1e-12) continue;
        const d = Math.sqrt(d2), pen = rr - d;
        const nx = dx / d, ny = dy / d, nz = dz / d;
        const WA = s.pc.im * s.W, WB = o.pc.im * o.W, W = WA + WB;
        const lam = pen / W * 0.8;
        epMove(s, nx, ny, nz, -lam); epMove(o, nx, ny, nz, lam);
        p.addScaledVector(_sq.set(nx, ny, nz), -lam * WA); q.addScaledVector(_sq, lam * WB);
        if (hooks.sphereHit) hooks.sphereHit(s, o, pen);
      }
    }
  }
}

// ============================================================
//  Schneiden: echte Ebene durch die Geometrie eines Teils
// ============================================================
// shell: { p: [x,y,z × 3 pro Dreieck], c: [r,g,b pro Dreieck], cap: 0|1|2 }
const CAPCOL = {
  blood: [[0.42, 0.02, 0.04], [0.72, 0.05, 0.08], [0.94, 0.9, 0.8]],
  clean: [[0.82, 0.74, 0.55], [0.7, 0.6, 0.4], [0.5, 0.53, 0.58]],
};
let BLOOD_ON = true;

function clipShell(sh, n, d, front, back, pts) {
  const p = sh.p, c = sh.c;
  const fp = [], fc = [], bp = [], bc = [];
  const sv = [0, 0, 0];
  for (let t = 0, ci = 0; t < p.length; t += 9, ci += 3) {
    let pos = 0, neg = 0;
    for (let v = 0; v < 3; v++) {
      const s = n.x * p[t + v * 3] + n.y * p[t + v * 3 + 1] + n.z * p[t + v * 3 + 2] - d;
      sv[v] = s; if (s > 1e-7) pos++; else if (s < -1e-7) neg++;
    }
    const r = c[ci], g = c[ci + 1], b = c[ci + 2];
    if (neg === 0) { for (let i = 0; i < 9; i++) fp.push(p[t + i]); fc.push(r, g, b); continue; }
    if (pos === 0) { for (let i = 0; i < 9; i++) bp.push(p[t + i]); bc.push(r, g, b); continue; }
    // Polygon schneiden
    const polyF = [], polyB = [];
    for (let v = 0; v < 3; v++) {
      const w = (v + 1) % 3;
      const ax = p[t + v * 3], ay = p[t + v * 3 + 1], az = p[t + v * 3 + 2];
      const bx = p[t + w * 3], by = p[t + w * 3 + 1], bz = p[t + w * 3 + 2];
      const sa = sv[v], sb = sv[w];
      if (sa >= 0) polyF.push([ax, ay, az]);
      if (sa <= 0) polyB.push([ax, ay, az]);
      if ((sa > 0 && sb < 0) || (sa < 0 && sb > 0)) {
        const k = sa / (sa - sb);
        const q = [ax + (bx - ax) * k, ay + (by - ay) * k, az + (bz - az) * k];
        polyF.push(q); polyB.push(q);
        if (pts) pts.push(q);
      } else if (Math.abs(sa) <= 1e-7 && pts) pts.push([ax, ay, az]);
    }
    const fan = (poly, P, Cc) => { for (let i = 1; i < poly.length - 1; i++) { P.push(...poly[0], ...poly[i], ...poly[i + 1]); Cc.push(r, g, b); } };
    fan(polyF, fp, fc); fan(polyB, bp, bc);
  }
  front.push({ p: fp, c: fc, cap: sh.cap });
  back.push({ p: bp, c: bc, cap: sh.cap });
}
function hull2D(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 1e-12) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 1e-12) up.pop(); up.push(p); }
  up.pop(); lo.pop();
  return lo.concat(up);
}
// Deckel auf die Schnittfläche (Fleisch + Knochen)
function makeCap(pts3, n, d, faceSign, capType) {
  if (pts3.length < 3) return null;
  const u = Math.abs(n.x) < 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0);
  u.addScaledVector(n, -u.dot(n)).normalize();
  const v = new V3().crossVectors(n, u);
  const p2 = pts3.map(q => [q[0] * u.x + q[1] * u.y + q[2] * u.z, q[0] * v.x + q[1] * v.y + q[2] * v.z]);
  const h = hull2D(p2);
  if (h.length < 3) return null;
  let cx = 0, cy = 0; for (const q of h) { cx += q[0]; cy += q[1]; } cx /= h.length; cy /= h.length;
  const cols = BLOOD_ON ? CAPCOL.blood : CAPCOL.clean;
  const P = [], Cc = [];
  const to3 = (x, y, off) => [n.x * d + u.x * x + v.x * y + n.x * off * faceSign, n.y * d + u.y * x + v.y * y + n.y * off * faceSign, n.z * d + u.z * x + v.z * y + n.z * off * faceSign];
  const ring = (scale, off, col, jit) => {
    for (let i = 0; i < h.length; i++) {
      const a = h[i], b = h[(i + 1) % h.length];
      const A = to3(cx + (a[0] - cx) * scale, cy + (a[1] - cy) * scale, off);
      const B = to3(cx + (b[0] - cx) * scale, cy + (b[1] - cy) * scale, off);
      const Cn = to3(cx, cy, off);
      // Hülle ist gegen den Uhrzeigersinn bzgl. (u,v) → Normale +n
      if (faceSign > 0) P.push(...Cn, ...A, ...B); else P.push(...Cn, ...B, ...A);
      const k = 1 + (Math.random() - 0.5) * jit;
      Cc.push(col[0] * k, col[1] * k, col[2] * k);
    }
  };
  ring(1, 0, cols[0], 0.25);
  ring(0.62, 0.0015, cols[1], 0.3);
  if (capType === 2) ring(0.24, 0.003, cols[2], 0.08);
  return { p: P, c: Cc, cap: capType, center: new V3(n.x * d + u.x * cx + v.x * cy, n.y * d + u.y * cx + v.y * cy, n.z * d + u.z * cx + v.z * cy) };
}

function shellsTriCount(shells) { let n = 0; for (const s of shells) n += s.c.length / 3; return n; }

// Schneidet Teil pc an Welt-Ebene (Normale nW, Punkt pW).
// Rückgabe: { front: pc, back: neues Teil, capF, capB } oder null
const _nl = new V3(), _pl = new V3();
function slicePiece(pc, nW, pW, opt = {}) {
  updateFrame(pc);
  dirW2L(pc, nW, _nl).normalize();
  w2l(pc, pW, _pl);
  const n = _nl.clone(), d = n.dot(_pl);
  const F = [], B = [], ptsByShell = [];
  for (const sh of pc.shells) {
    const pts = sh.cap ? [] : null;
    clipShell(sh, n, d, F, B, pts);
    if (pts) ptsByShell.push({ pts, cap: sh.cap, idx: F.length - 1 });
  }
  const nf = shellsTriCount(F), nb = shellsTriCount(B);
  if (nf < 4 || nb < 4) return null;
  // Mindestgröße beider Hälften
  const mn = new V3(), mx = new V3();
  shellBounds(F, mn, mx); const sf = mx.clone().sub(mn);
  shellBounds(B, mn, mx); const sb = mx.clone().sub(mn);
  const minS = opt.minSize || 0.03;
  if (Math.max(sf.x, sf.y, sf.z) < minS || Math.max(sb.x, sb.y, sb.z) < minS) return null;
  // Deckel
  let capF = null, capB = null;
  for (const it of ptsByShell) {
    const cf = makeCap(it.pts, n, d, -1, it.cap), cb = makeCap(it.pts, n, d, +1, it.cap);
    if (cf) { F[it.idx].p.push(...cf.p); F[it.idx].c.push(...cf.c); if (!capF || it.cap === 2) capF = cf.center; }
    if (cb) { B[it.idx].p.push(...cb.p); B[it.idx].c.push(...cb.c); if (!capB || it.cap === 2) capB = cb.center; }
  }
  const clean = (arr) => arr.filter(s => s.c.length > 0);
  const Fs = clean(F), Bs = clean(B);
  // alter Frame + Geschwindigkeiten merken
  const fr = { o: pc.o.clone(), ex: pc.ex.clone(), ey: pc.ey.clone(), ez: pc.ez.clone() };
  const P = pc.P, L = pc.L, w = pc.w;
  const v0 = new V3(P[0].x - P[0].px, P[0].y - P[0].py, P[0].z - P[0].pz);
  const v1 = new V3(P[1].x - P[1].px, P[1].y - P[1].py, P[1].z - P[1].pz);
  const v2 = new V3(P[2].x - P[2].px, P[2].y - P[2].py, P[2].z - P[2].pz);
  const velFn = (lx, ly, lz, out) => { const wb = ly / L, wc = lx / w, wa = 1 - wb - wc; return out.set(0, 0, 0).addScaledVector(v0, wa).addScaledVector(v1, wb).addScaledVector(v2, wc); };
  const nb2 = new Piece(pc.owner, pc.kind);
  nb2.anat = pc.anat; nb2.off.copy(pc.off); nb2.setMass(Math.max(0.3, pc.mass * nb / (nf + nb)));
  pc.setMass(Math.max(0.3, pc.mass * nf / (nf + nb)));
  nb2.res = pc.res; nb2.hp = pc.hp; nb2.burn = pc.burn; nb2.char = pc.char; nb2.fric = pc.fric; nb2.cutCount = pc.cutCount + 1; pc.cutCount++;
  const atts = pc.att.slice();
  // Anhänge auf die Seiten verteilen
  const side = atts.map(e => (n.dot(e.l) - d) >= 0);
  const olF = fitPiece(pc, Fs, fr, velFn);
  const olB = fitPiece(nb2, Bs, fr, velFn);
  pc.off.add(olF); nb2.off.add(olB);
  pc.att = [];
  atts.forEach((e, i) => {
    const tgt = side[i] ? pc : nb2, ol = side[i] ? olF : olB;
    e.l.sub(ol); e.pc = tgt; calcW(e); tgt.att.push(e);
    if (e.n) {} // Richtung bleibt (Orientierung unverändert)
  });
  if (capF) capF.sub(olF); if (capB) capB.sub(olB);
  PIECES.push(nb2);
  groupsDirty = true;
  // Trennimpuls
  const sep = (opt.sep != null ? opt.sep : 0.6);
  const nWn = nW.clone().normalize();
  addVelocity(pc, nWn.clone().multiplyScalar(sep)); addVelocity(nb2, nWn.clone().multiplyScalar(-sep));
  // Normale der Deckel (lokal): vorne zeigt Deckel nach -n, hinten nach +n
  return { front: pc, back: nb2, capF, capB, nF: n.clone().negate(), nB: n.clone() };
}

function removePiece(pc) {
  if (!pc.alive) return;
  pc.alive = false;
  for (const e of pc.att.slice()) { if (e.link) removeLink(e.link); else if (e.onRemove) e.onRemove(e); }
  pc.att = [];
  const i = PIECES.indexOf(pc); if (i >= 0) PIECES.splice(i, 1);
  groupsDirty = true;
}
