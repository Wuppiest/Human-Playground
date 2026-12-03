// ============================================================
//  dummy.js – lebendig gewordene Crashtest-Dummies
//  11 Körperteile, jedes ein eigenes starres Teil; ein SkinnedMesh pro Dummy
//  (ein Draw-Call). Lebende Dummies werden per "Pose" angetrieben, tote sind Ragdolls.
// ============================================================
const MAXB = 30;
// anat: 0 Bauch, 1 Brust, 2 Kopf, 3/4 Arm L (oben/unten), 5/6 Arm R, 7/8 Bein L, 9/10 Bein R
const ANAT = [
  { name: 'belly', parent: -1, a: [0, 0.88, 0], up: 1, mass: 12, res: 3, hp: 999 },
  { name: 'chest', parent: 0, a: [0, 1.18, 0], up: 1, mass: 14, res: 3, hp: 999 },
  { name: 'head', parent: 1, a: [0, 1.48, 0], up: 1, mass: 5, res: 2, hp: 45 },
  { name: 'uarmL', parent: 1, a: [0.225, 1.44, 0], up: -1, mass: 2.5, res: 1, hp: 50 },
  { name: 'farmL', parent: 3, a: [0.225, 1.15, 0], up: -1, mass: 2, res: 1, hp: 45 },
  { name: 'uarmR', parent: 1, a: [-0.225, 1.44, 0], up: -1, mass: 2.5, res: 1, hp: 50 },
  { name: 'farmR', parent: 5, a: [-0.225, 1.15, 0], up: -1, mass: 2, res: 1, hp: 45 },
  { name: 'thighL', parent: 0, a: [0.1, 0.88, 0], up: -1, mass: 7, res: 2, hp: 70 },
  { name: 'shinL', parent: 7, a: [0.1, 0.47, 0], up: -1, mass: 4.5, res: 2, hp: 60 },
  { name: 'thighR', parent: 0, a: [-0.1, 0.88, 0], up: -1, mass: 7, res: 2, hp: 70 },
  { name: 'shinR', parent: 9, a: [-0.1, 0.47, 0], up: -1, mass: 4.5, res: 2, hp: 60 },
];
const BIND = [], BINDI = [], LP = [];
for (let i = 0; i < ANAT.length; i++) {
  const A = ANAT[i];
  const ey = new V3(0, A.up, 0), ex = new V3(1, 0, 0), ez = new V3().crossVectors(ex, ey);
  const m = new T.Matrix4().makeBasis(ex, ey, ez).setPosition(A.a[0], A.a[1], A.a[2]);
  BIND.push(m); BINDI.push(m.clone().invert());
}
for (let i = 0; i < ANAT.length; i++) {
  const p = ANAT[i].parent;
  LP.push(p < 0 ? BIND[i].clone() : new T.Matrix4().multiplyMatrices(BINDI[p], BIND[i]));
}

const LOOKS = [
  { body: '#f2c230', dark: '#26272c', joint: '#3a3d45', hand: '#40444d', num: '07' },
  { body: '#f08a2a', dark: '#26272c', joint: '#3a3d45', hand: '#3b3f47', num: '13' },
  { body: '#d8d4c8', dark: '#2b2a2f', joint: '#4a4d55', hand: '#55585f', num: '66' },
  { body: '#e8b84a', dark: '#2a2228', joint: '#5a3d3d', hand: '#4a3a3a', num: '99' },
  { body: '#9bb06a', dark: '#2a2a22', joint: '#5a2a2a', hand: '#3d4a2a', num: '00' }, // Zombie
];

// ---------- Geometrie ----------
function shellOf(obj, cap, inv, jit = 0.06) {
  const p = [], c = [];
  const v = new V3();
  for (const pt of obj.parts) {
    const g = pt.geo.clone(); g.applyMatrix4(pt.m); g.applyMatrix4(inv);
    const a = g.attributes.position.array;
    for (let i = 0; i < a.length; i += 9) {
      for (let k = 0; k < 9; k++) p.push(a[i + k]);
      const kk = 1 + (Math.random() - 0.5) * 2 * jit;
      c.push(pt.color.r * kk, pt.color.g * kk, pt.color.b * kk);
    }
    g.dispose();
  }
  return { p, c, cap };
}
// Crashtest-Zielscheibe (schwarz/gelb geviertelt)
function targetShell(center, nrm, r, inv, colA, colB) {
  const n = nrm.clone().normalize();
  const u = Math.abs(n.y) < 0.9 ? new V3(0, 1, 0) : new V3(1, 0, 0);
  u.addScaledVector(n, -u.dot(n)).normalize();
  const w = new V3().crossVectors(n, u);
  const p = [], c = [];
  const ca = COL(colA), cb = COL(colB);
  const seg = 12;
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
    const P0 = center.clone(), P1 = center.clone().addScaledVector(u, Math.cos(a0) * r).addScaledVector(w, Math.sin(a0) * r);
    const P2 = center.clone().addScaledVector(u, Math.cos(a1) * r).addScaledVector(w, Math.sin(a1) * r);
    for (const q of [P0, P1, P2]) { q.applyMatrix4(inv); p.push(q.x, q.y, q.z); }
    const col = Math.floor(i / (seg / 4)) % 2 ? ca : cb;
    c.push(col.r, col.g, col.b);
  }
  return { p, c, cap: 0 };
}
function anatShells(i, look) {
  const inv = BINDI[i];
  const B = look.body, D = look.dark, J = look.joint, H = look.hand;
  const S = [];
  const o = () => new Obj();
  switch (i) {
    case 0:
      S.push(shellOf(o().cyl(0.165, 0.15, 0, 0.955, 0, B, { sz: 0.74, rt: 0.92, seg: 8 }), 2, inv));
      S.push(shellOf(o().cyl(0.14, 0.17, 0, 1.105, 0, B, { sz: 0.7, rt: 1.06, seg: 8 }), 2, inv));
      S.push(shellOf(o().cyl(0.172, 0.035, 0, 1.03, 0, D, { sz: 0.75, seg: 8 }).box(0.07, 0.045, 0.02, 0, 1.03, 0.128, '#8a8f99'), 0, inv, 0.02));
      break;
    case 1:
      S.push(shellOf(o().cyl(0.19, 0.27, 0, 1.315, 0, B, { sz: 0.68, rt: 1.14, seg: 8 }), 2, inv));
      S.push(shellOf(o().sph(0.072, 0.215, 1.43, 0, J, { seg: 6 }), 1, inv));
      S.push(shellOf(o().sph(0.072, -0.215, 1.43, 0, J, { seg: 6 }), 1, inv));
      S.push(shellOf(o().cyl(0.075, 0.04, 0, 1.465, 0, D, { seg: 8 }), 0, inv, 0.02));
      S.push(targetShell(new V3(0.085, 1.35, 0.1515), new V3(0, 0.08, 1), 0.045, inv, '#111', '#ffd21f'));
      S.push(targetShell(new V3(-0.085, 1.35, 0.1515), new V3(0, 0.08, 1), 0.045, inv, '#111', '#ffd21f'));
      break;
    case 2: {
      S.push(shellOf(o().cyl(0.05, 0.1, 0, 1.53, 0, J, { seg: 7 }), 2, inv));
      S.push(shellOf(o().ico(0.118, 0, 1.665, 0.004, B, { d: 1, sy: 1.12, sz: 1.02 }), 2, inv));
      const f = o();
      f.sph(0.028, 0.043, 1.685, 0.094, '#141417', { seg: 6, sz: 0.5 }).sph(0.028, -0.043, 1.685, 0.094, '#141417', { seg: 6, sz: 0.5 });
      f.box(0.085, 0.009, 0.012, 0, 1.605, 0.105, '#3a0d10', { rz: 0.12 });
      for (let k = 0; k < 4; k++) f.box(0.005, 0.024, 0.012, -0.03 + k * 0.02, 1.605 + (k - 1.5) * 0.003, 0.107, '#141417');
      S.push(shellOf(f, 0, inv, 0.02));
      S.push(targetShell(new V3(0.119, 1.67, 0), new V3(1, 0, 0), 0.036, inv, '#111', '#ffd21f'));
      S.push(targetShell(new V3(-0.119, 1.67, 0), new V3(-1, 0, 0), 0.036, inv, '#111', '#ffd21f'));
      break;
    }
    case 3: case 5: {
      const x = i === 3 ? 0.225 : -0.225;
      S.push(shellOf(o().cyl(0.052, 0.27, x, 1.295, 0, B, { seg: 7, rt: 1.08 }), 2, inv));
      S.push(shellOf(o().cyl(0.057, 0.03, x, 1.165, 0, D, { seg: 7 }), 0, inv, 0.02));
      break;
    }
    case 4: case 6: {
      const x = i === 4 ? 0.225 : -0.225;
      S.push(shellOf(o().cyl(0.045, 0.24, x, 1.02, 0, B, { seg: 7, rt: 1.1 }), 2, inv));
      S.push(shellOf(o().cyl(0.048, 0.025, x, 0.905, 0, D, { seg: 7 }), 0, inv, 0.02));
      S.push(shellOf(o().box(0.065, 0.1, 0.04, x, 0.835, 0.005, H), 1, inv));
      S.push(shellOf(o().box(0.022, 0.045, 0.025, x + (i === 4 ? -0.035 : 0.035), 0.86, 0.022, H), 0, inv));
      break;
    }
    case 7: case 9: {
      const x = i === 7 ? 0.1 : -0.1;
      S.push(shellOf(o().cyl(0.072, 0.38, x, 0.685, 0, B, { seg: 8, rt: 1.15 }), 2, inv));
      S.push(shellOf(o().box(0.09, 0.08, 0.04, x, 0.485, 0.06, D), 0, inv, 0.02));
      break;
    }
    case 8: case 10: {
      const x = i === 8 ? 0.1 : -0.1;
      S.push(shellOf(o().cyl(0.055, 0.36, x, 0.28, 0, B, { seg: 7, rt: 1.12 }), 2, inv));
      S.push(shellOf(o().cyl(0.058, 0.025, x, 0.105, 0, D, { seg: 7 }), 0, inv, 0.02));
      S.push(shellOf(o().box(0.095, 0.075, 0.23, x, 0.0375, 0.045, D), 1, inv));
      break;
    }
  }
  return S;
}
const SHELLCACHE = {};
function cloneShells(S) { return S.map(s => ({ p: s.p.slice(), c: s.c.slice(), cap: s.cap })); }
function getAnatShells(i, li) { const k = i + '_' + li; if (!SHELLCACHE[k]) SHELLCACHE[k] = anatShells(i, LOOKS[li]); return cloneShells(SHELLCACHE[k]); }

// ---------- Dummy ----------
const DUMMIES = [];
const DMAT = new T.MeshLambertMaterial({ vertexColors: true });
const _M = new T.Matrix4(), _M2 = new T.Matrix4(), _E = new T.Euler(), _Q = new T.Quaternion(), _V = new V3(), _V2 = new V3(), _V3 = new V3();
const ROTS = [];
for (let i = 0; i < 11; i++) ROTS.push(new T.Matrix4());

class Dummy {
  constructor(scene, x, z, yaw, opt = {}) {
    this.scene = scene;
    this.look = opt.look != null ? opt.look : Math.floor(Math.random() * 4);
    this.root = new V3(x, opt.y || 0, z); this.yaw = yaw; this.vel = new V3();
    this.pieces = []; this.links = []; this.eyes = [];
    this.M = []; for (let i = 0; i < 11; i++) this.M.push(new T.Matrix4());
    this.state = 'idle'; this.st = 0; this.k = 0.11; this.kT = 0.11;
    this.hp = 100; this.dead = false; this.deadT = 0; this.age = 0; this.phase = Math.random() * TAU;
    this.goal = new V3(x, 0, z); this.speed = 0; this.burning = 0; this.panic = 0;
    this.voice = 0.85 + Math.random() * 0.4; this.nextVoice = RR(2, 6); this.hurtT = 0; this.attackT = 0; this.atkHit = false;
    this.headLook = new V3(); this.tilt = 0; this.tiltT = 0; this.stagger = 0; this.grabbed = 0;
    this.emitters = []; this.dirty = true; this.charDirty = 0; this.maggots = 0; this.pinned = 0; this.zombie = 0;
    this.lastHitBy = ''; this.downT = 0; this.coreGroup = -1; this.legs = true; this.headOn = true;
    this.isDummy = true; this.twitchT = 0; this.stumble = new V3(); this.dyingT = 0; this.headless = 0; this.fx = {}; this.scale = opt.scale || RR(0.94, 1.06);
    // Knochen
    this.bones = []; this.freeBones = [];
    for (let i = 0; i < MAXB; i++) { const b = new T.Bone(); b.matrixAutoUpdate = false; this.bones.push(b); this.freeBones.push(MAXB - 1 - i); }
    this.skel = new T.Skeleton(this.bones, this.bones.map(() => new T.Matrix4()));
    for (const b of this.bones) b.matrixWorld.copy(ZERO_M);
    this.mesh = new T.SkinnedMesh(new T.BufferGeometry(), DMAT);
    this.mesh.bind(this.skel, new T.Matrix4());
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    // Teile
    this.poseTargets(0);
    const sc = this.scale;
    for (let i = 0; i < 11; i++) {
      const A = ANAT[i];
      const pc = new Piece(this, A.name);
      pc.anat = i; pc.res = A.res; pc.hp = A.hp;
      pc.setMass(A.mass * sc * sc * sc);
      const sh = getAnatShells(i, this.look);
      if (sc !== 1) for (const s of sh) for (let k = 0; k < s.p.length; k++) s.p[k] *= sc;
      const M = this.M[i];
      const fr = { o: new V3().setFromMatrixPosition(M), ex: new V3(), ey: new V3(), ez: new V3() };
      M.extractBasis(fr.ex, fr.ey, fr.ez);
      const ol = fitPiece(pc, sh, fr, null);
      pc.off.copy(ol);
      pc.bone = this.freeBones.pop();
      this.pieces.push(pc); PIECES.push(pc);
    }
    // Gelenke
    for (let i = 1; i < 11; i++) {
      const pi = ANAT[i].parent, P = this.pieces[pi], C = this.pieces[i];
      const jp = new V3().setFromMatrixPosition(LP[i]).multiplyScalar(sc);
      const L = new Link('joint');
      attach(L.A, P, jp.clone().sub(P.off)); attach(L.B, C, new V3().sub(C.off));
      L.breakAt = 0.5;
      L.onBreak = (lk) => { ripJoint(lk); };
      this.links.push(addLink(L));
    }
    // Grenzen (damit nichts komplett umknickt)
    const lim = (a, la, b, lb, mn) => {
      const L = new Link('limit');
      attach(L.A, this.pieces[a], new V3(...la).multiplyScalar(sc).sub(this.pieces[a].off));
      attach(L.B, this.pieces[b], new V3(...lb).multiplyScalar(sc).sub(this.pieces[b].off));
      L.min = mn * sc; L.k = 0.5; this.links.push(addLink(L));
    };
    lim(3, [0, 0, 0], 4, [0, 0.33, 0], 0.22); lim(5, [0, 0, 0], 6, [0, 0.33, 0], 0.22);
    lim(7, [0, 0, 0], 8, [0, 0.45, 0], 0.32); lim(9, [0, 0, 0], 10, [0, 0.45, 0], 0.32);
    lim(1, [0, 0.0, 0], 2, [0, 0.3, 0], 0.52); lim(0, [0, 0, 0], 1, [0, 0.3, 0], 0.5);
    // Knie + Ellbogen als Scharnier: knicken nur in eine Richtung, nicht seitlich
    for (const [t, s2] of [[7, 8], [9, 10]]) { lim(t, [0, 0.41, -0.2], s2, [0, 0.41, 0], 0.448); lim(t, [0.2, 0.41, 0], s2, [0, 0.41, 0], 0.44); lim(t, [-0.2, 0.41, 0], s2, [0, 0.41, 0], 0.44); }
    for (const [u, f] of [[3, 4], [5, 6]]) { lim(u, [0, 0.29, 0.15], f, [0, 0.3, 0], 0.325); lim(u, [0.15, 0.29, 0], f, [0, 0.3, 0], 0.318); lim(u, [-0.15, 0.29, 0], f, [0, 0.3, 0], 0.318); }
    // Hüfte: Bein nicht weit nach hinten
    lim(0, [0.1, 0, -0.3], 7, [0, 0.41, 0], 0.35); lim(0, [-0.1, 0, -0.3], 9, [0, 0.41, 0], 0.35);
    lim(7, [0, 0.42, 0], 1, [0, 0.3, 0], 0.5); lim(9, [0, 0.42, 0], 1, [0, 0.3, 0], 0.5);
    lim(0, [0, 0.3, 0], 8, [0, 0.46, 0], 0.55); lim(0, [0, 0.3, 0], 10, [0, 0.46, 0], 0.55);
    // Augen
    const head = this.pieces[2];
    for (const s of [1, -1]) {
      const e = { pc: null, l: new V3(), on: true, onRemove: (ee) => { ee.pc = null; } };
      _V.set(0.043 * s, 1.685, 0.1).multiplyScalar(sc).applyMatrix4(BINDI[2]).sub(head.off);
      attach(e, head, _V);
      this.eyes.push(e);
    }
    DUMMIES.push(this);
    if (opt.drop) { this.setDown(3); }
    this.rebuild();
    groupsDirty = true;
  }

  // ----- Pose aus Animation -----
  poseTargets(t) {
    const rt = _M.makeRotationY(this.yaw).setPosition(this.root.x, this.root.y, this.root.z);
    if (this.scale !== 1) rt.scale(_V.set(this.scale, this.scale, this.scale));
    const r = this.anim(t);
    for (let i = 0; i < 11; i++) {
      const e = r[i];
      ROTS[i].makeRotationFromEuler(_E.set(e[0], e[1], e[2], 'YXZ'));
      const p = ANAT[i].parent;
      if (p < 0) this.M[i].multiplyMatrices(rt, LP[i]).multiply(ROTS[i]);
      else this.M[i].multiplyMatrices(this.M[p], LP[i]).multiply(ROTS[i]);
    }
    if (this.scale !== 1) for (let i = 0; i < 11; i++) { /* Skalierung nur für Positionen */ this.M[i].extractBasis(_V, _V2, _V3); _V.normalize(); _V2.normalize(); _V3.normalize(); const pos = new V3().setFromMatrixPosition(this.M[i]); this.M[i].makeBasis(_V, _V2, _V3).setPosition(pos); }
  }
  anim(t) {
    const R = this._r || (this._r = Array.from({ length: 11 }, () => [0, 0, 0]));
    for (const e of R) { e[0] = 0; e[1] = 0; e[2] = 0; }
    const sp = this.speed, amp = clamp(sp / 1.4, 0, 1.25), ph = this.phase;
    const s1 = Math.sin(ph), c1 = Math.cos(ph);
    // Beine
    R[7][0] = -s1 * 0.55 * amp; R[9][0] = s1 * 0.55 * amp;
    R[8][0] = Math.max(0, Math.sin(ph + 1.9)) * 0.95 * amp + 0.05; R[10][0] = Math.max(0, Math.sin(ph + 1.9 + PI)) * 0.95 * amp + 0.05;
    // Rumpf
    R[0][1] = s1 * 0.08 * amp; R[0][0] = 0.06 + amp * 0.1;
    R[1][1] = -s1 * 0.12 * amp; R[1][0] = 0.04 + (this.zombie ? 0.25 : 0);
    // Arme
    const st = this.state;
    if (st === 'chase' || this.zombie) {
      R[3][0] = -1.35 + s1 * 0.15; R[5][0] = -1.35 - s1 * 0.15; R[4][0] = -0.15; R[6][0] = -0.15;
      R[3][2] = -0.08; R[5][2] = 0.08;
    } else if (this.panic > 0) {
      R[3][0] = -2.4 + Math.sin(t * 17) * 0.5; R[5][0] = -2.5 + Math.sin(t * 15 + 1) * 0.5; R[3][2] = -0.5; R[5][2] = 0.5; R[4][0] = -0.6; R[6][0] = -0.6;
    } else {
      R[3][0] = s1 * 0.45 * amp; R[5][0] = -s1 * 0.45 * amp;
      R[3][2] = -0.1; R[5][2] = 0.1; R[4][0] = -0.25 - amp * 0.2; R[6][0] = -0.25 - amp * 0.2;
    }
    if (this.attackT > 0) {
      const k = 1 - this.attackT / 0.55;
      const sw = k < 0.45 ? -2.6 * (k / 0.45) : -2.6 + (k - 0.45) / 0.55 * 2.9;
      R[5][0] = sw; R[6][0] = -0.3; R[5][2] = 0.3; R[1][1] = 0.35 * Math.sin(k * PI);
    }
    // Kopf: zuckt unheimlich zur Seite
    R[2][2] = this.tilt; R[2][0] = -0.05 + (this.state === 'idle' ? Math.sin(t * 0.7 + this.phase) * 0.08 : 0);
    R[2][1] = clamp(this.lookYaw || 0, -1, 1);
    // Atmung
    R[1][0] += Math.sin(t * 2.1 + this.phase) * 0.02;
    if (this.state === 'frozen') for (const e of R) { e[0] *= 0.3; e[1] *= 0.3; }
    // Stolpern nach Treffer: Oberkörper kippt in Schlagrichtung
    const sl = this.stumble.length();
    if (sl > 0.05) { const lx = Math.cos(this.yaw) * this.stumble.x - Math.sin(this.yaw) * this.stumble.z, lz = Math.sin(this.yaw) * this.stumble.x + Math.cos(this.yaw) * this.stumble.z; R[1][0] += clamp(lz * 0.35, -0.6, 0.6); R[1][2] += clamp(-lx * 0.35, -0.5, 0.5); R[3][2] -= sl * 0.4; R[5][2] += sl * 0.4; }
    if (this.dead && this.dyingT > 0 && !this.headless) {
      // Zusammensacken: Knie geben nach, Arme fallen
      const f = 1 - this.dyingT / 0.7;
      R[7][0] = -1.1 * f; R[9][0] = -0.9 * f; R[8][0] = 1.9 * f; R[10][0] = 1.7 * f; R[1][0] = 0.5 * f; R[2][0] = 0.4 * f; R[3][0] = 0.2; R[5][0] = 0.2; R[3][2] = -0.05; R[5][2] = 0.05;
    }
    if (this.headless > 0) { R[3][0] = -2 + Math.sin(t * 13) * 0.7; R[5][0] = -1.6 + Math.sin(t * 11 + 2) * 0.8; R[3][2] = -0.6; R[5][2] = 0.6; R[1][0] += 0.25; }
    return R;
  }

  // ----- pro Unterschritt: Teile zur Pose ziehen -----
  drive() {
    const k = this.k;
    if (k <= 0.0005 || (this.dead && this.dyingT <= 0)) return;
    const core = this.coreGroup;
    const kv = Math.min(0.9, k * 1.4);
    for (const pc of this.pieces) {
      if (!pc.alive || pc.group !== core || pc.anat < 0) continue;
      let kk = k;
      if (!this.legs && (pc.anat >= 7)) kk = 0;
      if (this.grabbed > 0) kk *= 0.15;
      if (pc.pinned) kk *= 0.3;
      if (pc.limp > 0) kk *= 1 - Math.min(1, pc.limp);
      if (kk <= 0) continue;
      const M = this.M[pc.anat].elements;
      for (let i = 0; i < 3; i++) {
        const p = pc.P[i];
        const lx = (i === 2 ? pc.w : 0) + pc.off.x, ly = (i === 1 ? pc.L : 0) + pc.off.y, lz = pc.off.z;
        const tx = M[0] * lx + M[4] * ly + M[8] * lz + M[12];
        const ty = M[1] * lx + M[5] * ly + M[9] * lz + M[13];
        const tz = M[2] * lx + M[6] * ly + M[10] * lz + M[14];
        const dx = (tx - p.x) * kk, dy = (ty - p.y) * kk, dz = (tz - p.z) * kk;
        p.x += dx; p.y += dy; p.z += dz;
        // Geschwindigkeit dämpfen
        const vx = p.x - p.px - dx, vy = p.y - p.py - dy, vz = p.z - p.pz - dz;
        p.px = p.x - vx * (1 - kv) - dx * 0.6; p.py = p.y - vy * (1 - kv) - dy * 0.6; p.pz = p.z - vz * (1 - kv) - dz * 0.6;
      }
    }
  }

  get core() {
    let best = null;
    for (const pc of this.pieces) if (pc.alive && pc.anat === 0 && (!best || pc.mass > best.mass)) best = pc;
    if (!best) for (const pc of this.pieces) if (pc.alive && pc.anat === 1 && (!best || pc.mass > best.mass)) best = pc;
    return best;
  }
  part(anat) { let best = null; for (const pc of this.pieces) if (pc.alive && pc.anat === anat && pc.group === this.coreGroup && (!best || pc.mass > best.mass)) best = pc; return best; }
  pelvisPos(out) { const c = this.core; if (!c) return out.copy(this.root); return pieceCenter(c, out); }

  setDown(t) { if (this.dead) return; this.state = 'down'; this.downT = t; this.k = 0; this.kT = 0; }
  stun(s) { this.stagger = Math.max(this.stagger, s); }
  // Treffer-Reaktion: getroffenes Glied wird kurz schlaff, Körper stolpert
  hitReact(pc, dir, amt = 1) {
    if (this.dead) return;
    const a = pc ? pc.anat : 1;
    for (const q of this.pieces) {
      if (!q.alive) continue;
      let x = q.anat, hit = false;
      while (x >= 0) { if (x === a) { hit = true; break; } x = ANAT[x].parent; }
      if (hit) q.limp = Math.max(q.limp || 0, clamp(0.6 + amt * 0.3, 0, 1));
    }
    if (a <= 2 && pc) for (const q of this.pieces) if (q.alive && q.anat <= 2) q.limp = Math.max(q.limp || 0, 0.5 * Math.min(1, amt));
    _V.set(dir.x, 0, dir.z); if (_V.lengthSq() > 1e-6) _V.normalize();
    this.stumble.addScaledVector(_V, 1.3 * amt);
    if (this.stumble.length() > 3.2) this.stumble.setLength(3.2);
    this.stagger = Math.max(this.stagger, 0.15 * amt);
  }

  // ----- Zustand prüfen (Kopf ab? Rumpf getrennt? Beine?) -----
  checkBody() {
    const c = this.core, f = this.scale * this.scale * this.scale; // Massen-Grenzen mitskalieren (Schrumpf-Spritze)
    this.coreGroup = c ? c.group : -1;
    const chest = this.pieces.find(p => p.alive && p.anat === 1 && p.group === this.coreGroup && p.mass > 4 * f);
    const head = this.pieces.find(p => p.alive && p.anat === 2 && p.group === this.coreGroup && p.mass > 2 * f);
    const legOK = (a, b) => { const t = this.part(a), s = this.part(b); return t && s && t.mass > 3 * f && s.mass > 2 * f; };
    this.legs = legOK(7, 8) && legOK(9, 10);
    this.headOn = !!head;
    if (!this.dead && (!c || !chest || !head || c.mass < 5 * f)) this.die(!head ? 'kopf' : 'rumpf');
  }

  die(cause) {
    if (this.dead) return;
    this.dead = true; this.state = 'dead'; this.twitchT = 4;
    // nicht sofort schlaff: kurz zusammensacken (oder kopflos weiterrennen)
    const upright = this.k > 0.03 && this.legs && this.grabbed <= 0;
    this.dyingT = upright ? 0.7 : 0; this.dieK = this.k; this.kT = 0;
    if (upright && cause === 'kopf' && Math.random() < 0.75) { this.headless = RR(1.4, 2.4); this.dyingT = this.headless + 0.7; this.speed = Math.max(this.speed, 2.2); }
    if (!upright) this.k = 0;
    for (const e of this.eyes) e.on = false;
    this.deadT = 0; this.panic = 0;
    const p = this.pelvisPos(new V3());
    if (cause !== 'kopf' && Math.random() < 0.8) sfx.scream(p, this.voice * 0.9, 0.7);
    if (BLOOD_ON) setTimeout(() => sfx.gurgle(p), 300);
    gameEvent('kill', { d: this, cause, by: this.lastHitBy });
  }

  hurt(amount, by, p) {
    if (this.dead) return;
    this.hp -= amount; this.lastHitBy = by || this.lastHitBy; this.hurtT = 0.6;
    if (amount > 8 && Math.random() < 0.6) sfx.scream(p || this.root, this.voice, 0.7);
    if (this.hp <= 0) this.die('blut');
    else if (!this.zombie && this.state !== 'down' && Math.random() < 0.4) { this.panic = Math.max(this.panic, 3); }
  }

  // ----- Verhalten pro Frame -----
  update(dt, t, opt, player) {
    this.age += dt;
    this.checkBody();
    if (this.attackT > 0) this.attackT -= dt;
    if (this.hurtT > 0) this.hurtT -= dt;
    if (this.grabbed > 0) this.grabbed -= dt;
    if (this.stagger > 0) this.stagger -= dt;
    this.updEmitters(dt, t);
    this.updBurn(dt, t);
    if (this.dead) {
      this.deadT += dt;
      if (this.dyingT > 0) {
        this.dyingT -= dt;
        if (this.headless > 0) {
          this.headless -= dt;
          this.k = this.dieK; this.speed = damp(this.speed, 2.6, 3, dt);
          this.yaw += Math.sin(t * 2.3 + this.phase) * dt * 1.6;
          this.root.x += Math.sin(this.yaw) * this.speed * dt; this.root.z += Math.cos(this.yaw) * this.speed * dt; this.phase += this.speed * dt * 4.2;
          const pel = this.pelvisPos(_V); this.root.x = damp(this.root.x, pel.x, 0.8, dt); this.root.z = damp(this.root.z, pel.z, 0.8, dt);
          if (pel.y < 0.4 * this.scale || !this.legs) this.headless = 0;
          if (this.headless <= 0) this.dyingT = 0.7;
        } else { this.k = this.dieK * Math.max(0, this.dyingT / 0.7) * 0.6; this.speed = 0; }
        if (this.dyingT <= 0) this.k = 0;
        this.poseTargets(t);
      }
      if (this.twitchT > 0) {
        this.twitchT -= dt;
        if (Math.random() < dt * 9) { const pc = pick(this.pieces.filter(p => p.alive)); if (pc) impulseAt(pc, pieceCenter(pc, _V), _V2.set(RR(-1, 1), RR(0, 1.2), RR(-1, 1)).multiplyScalar(pc.mass * 0.9)); }
      }
      if (BLOOD_ON && this.deadT > 18 && this.maggots < 7 && Math.random() < dt * 0.6) {
        const pc = pick(this.pieces.filter(p => p.alive)); if (pc) { addMaggot(pc, new V3(RR(pc.min.x, pc.max.x), RR(pc.min.y, pc.max.y), pc.max.z * (Math.random() < 0.5 ? 1 : -1))); this.maggots++; if (Math.random() < 0.4) addMaggot(null, null, pieceCenter(pc, _V).setY(0.01)); }
      }
      return;
    }
    // ---- lebt ----
    this.st += dt;
    for (const pc of this.pieces) if (pc.limp > 0) pc.limp -= dt * 2.2;
    if (this.stumble.lengthSq() > 1e-4) {
      // Treffer schiebt den Dummy ein paar Schritte zurück
      this.root.addScaledVector(this.stumble, dt);
      this.phase += this.stumble.length() * dt * 5;
      this.stumble.multiplyScalar(Math.exp(-dt * 4.5));
    }
    const pel = this.pelvisPos(_V);
    // zu weit von der Pose weg (umgestoßen)? → fallen
    if (this.state !== 'down' && this.state !== 'frozen' && this.state !== 'getup') {
      const dx = pel.x - this.root.x, dz = pel.z - this.root.z;
      const dh = Math.sqrt(dx * dx + dz * dz);
      if (dh > 0.55 || pel.y < 0.45 * this.scale || !this.legs) this.setDown(this.legs ? RR(1.6, 2.6) : 999);
    }
    if (this.fx.ice > 0) { this.state = 'frozen'; this.kT = 0.6; this.k = Math.max(this.k, 0.3); this.speed = 0; this.poseTargets(this._iceT || (this._iceT = t)); return; }
    this._iceT = 0;
    if (opt.freeze) {
      if (this.state !== 'down') { this.state = 'frozen'; this.kT = 0.25; this.speed = 0; }
    } else if (this.state === 'frozen') { this.state = 'idle'; this.kT = 0.11; }

    // Stimme
    this.nextVoice -= dt;
    if (this.nextVoice < 0) {
      this.nextVoice = RR(4, 10);
      const pp = pel;
      if (this.panic > 0 || this.burning > 0) sfx.scream(pp, this.voice * 1.1, 0.8);
      else if (Math.random() < 0.5) sfx.groan(pp, this.voice);
      else if (Math.random() < 0.15) sfx.laugh(pp);
    }
    // Kopf zucken
    this.tiltT -= dt;
    if (this.tiltT < 0) { this.tiltT = RR(1.5, 4); this.tiltTarget = Math.random() < 0.4 ? RR(-0.6, 0.6) : 0; }
    this.tilt = damp(this.tilt, this.tiltTarget || 0, 18, dt);

    if (this.state === 'down') {
      this.k = 0; this.speed = 0;
      this.downT -= dt;
      if (this.downT <= 0 && this.legs && this.grabbed <= 0) {
        // aufstehen
        this.state = 'getup'; this.st = 0;
        this.root.set(pel.x, 0, pel.z);
        const ch = this.part(1);
        if (ch) { const f = ch.ez; this.yaw = Math.atan2(f.x, f.z); }
        this.kT = 0.11;
      } else if (!this.legs && Math.random() < dt * 0.8) {
        // kriechen / zappeln
        const ch = this.part(1); if (ch) impulseAt(ch, pieceCenter(ch, _V2), _V3.set(RR(-1, 1), 1.5, RR(-1, 1)).multiplyScalar(4));
      }
      if (this.burning > 0 && Math.random() < dt * 3) { const pc = pick(this.pieces.filter(p => p.alive && p.group === this.coreGroup)); if (pc) impulseAt(pc, pieceCenter(pc, _V2), _V3.set(RR(-1, 1), 1, RR(-1, 1)).multiplyScalar(pc.mass * 1.2)); }
      this.poseTargets(t);
      return;
    }
    if (this.state === 'getup') {
      this.k = Math.min(this.kT, this.k + dt * 0.12);
      if (this.st > 1.3) this.state = 'idle';
      this.root.x = damp(this.root.x, pel.x, 3, dt); this.root.z = damp(this.root.z, pel.z, 3, dt);
      this.poseTargets(t);
      return;
    }
    this.k = damp(this.k, this.stagger > 0 ? this.kT * 0.3 : this.kT, 10, dt);
    if (this.state === 'frozen') { this.poseTargets(t); return; }

    // --- Ziel wählen ---
    const pp = player.pos;
    const dxp = pp.x - this.root.x, dzp = pp.z - this.root.z, dp = Math.sqrt(dxp * dxp + dzp * dzp);
    if (this.panic > 0) this.panic -= dt;
    let want = 0, gx = this.goal.x, gz = this.goal.z;
    const aggro = (opt.aggro || this.zombie || this.fx.adren > 0) && !player.dead;
    if (!opt.ai) { this.state = 'idle'; }
    else if (this.panic > 0 || this.burning > 0) {
      this.state = 'flee';
      gx = this.root.x - dxp / (dp || 1) * 5 + Math.sin(t * 3 + this.phase) * 3; gz = this.root.z - dzp / (dp || 1) * 5 + Math.cos(t * 2.3 + this.phase) * 3;
      want = this.burning > 0 ? 3.2 : 2.6;
    } else if (aggro && dp < 16) {
      this.state = 'chase'; gx = pp.x; gz = pp.z; want = dp > 1.1 ? (this.zombie ? 2.4 : 1.7) : 0;
      if (dp < 1.35 && this.attackT <= 0) { this.attackT = 0.55; this.atkHit = false; sfx.whoosh(); }
    } else {
      if (this.state !== 'wander' && this.state !== 'idle') this.state = 'idle';
      if (this.state === 'idle' && this.st > this.idleFor) { this.state = 'wander'; this.st = 0; this.pickGoal(); }
      if (this.state === 'wander') {
        want = 1.05; gx = this.goal.x; gz = this.goal.z;
        const d2 = (gx - this.root.x) ** 2 + (gz - this.root.z) ** 2;
        if (d2 < 0.5 || this.st > 14) { this.state = 'idle'; this.st = 0; this.idleFor = RR(1, 5); }
      }
    }
    if (this.idleFor == null) this.idleFor = RR(0.5, 3);
    // Angriff trifft?
    if (this.attackT > 0 && this.attackT < 0.3 && !this.atkHit) {
      this.atkHit = true;
      if (dp < 1.6) player.hurt(this.zombie ? 16 : 10, this);
    }
    // Richtung
    if (want > 0) {
      let des = Math.atan2(gx - this.root.x, gz - this.root.z);
      // Hindernis voraus?
      for (let tries = 0; tries < 3; tries++) {
        _V2.set(this.root.x + Math.sin(des) * 0.9, 0.5, this.root.z + Math.cos(des) * 0.9);
        let blocked = false; for (const b of OBBS) if (b.solid && sphereOBB(_V2, 0.35, b) > 0) { blocked = true; break; }
        if (!blocked) break; des += (tries % 2 ? -1 : 1) * 0.9 * (tries + 1);
      }
      this.yaw += clamp(angDiff(this.yaw, des), -3.5 * dt, 3.5 * dt);
    } else if (this.state === 'chase' || this.state === 'idle' && dp < 6) {
      const des = Math.atan2(dxp, dzp); this.yaw += clamp(angDiff(this.yaw, des), -2.5 * dt, 2.5 * dt);
    }
    this.lookYaw = clamp(angDiff(this.yaw, Math.atan2(dxp, dzp)), -1, 1) * (dp < 10 ? 1 : 0);
    const turnSlow = 1;
    if (this.fx.adren > 0 && want > 0) want = Math.max(want, 2) * 2.1;
    this.speed = damp(this.speed, want * turnSlow * (this.hp < 40 && !this.fx.adren ? 0.6 : 1), 4, dt);
    this.root.x += Math.sin(this.yaw) * this.speed * dt;
    this.root.z += Math.cos(this.yaw) * this.speed * dt;
    this.phase += this.speed * dt * 4.2;
    // Kollision der Wurzel mit Wänden
    _V2.set(this.root.x, 0.5, this.root.z);
    for (const b of OBBS) { if (!b.solid) continue; const d = sphereOBB(_V2, 0.3, b); if (d > 0) { this.root.x += _cn.x * d; this.root.z += _cn.z * d; _V2.set(this.root.x, 0.5, this.root.z); } }
    // Wurzel folgt dem Körper ein wenig
    this.root.x = damp(this.root.x, pel.x, 0.8, dt); this.root.z = damp(this.root.z, pel.z, 0.8, dt);
    this.root.y = 0;
    this.poseTargets(t);
  }
  pickGoal() {
    const b = WORLD.bounds;
    for (let i = 0; i < 10; i++) {
      const x = R(b.x0 + 2, b.x1 - 2), z = R(b.z0 + 2, b.z1 - 2);
      _V2.set(x, 0.5, z); let ok = true; for (const o of OBBS) if (o.solid && sphereOBB(_V2, 0.6, o) > 0) { ok = false; break; }
      if (ok) { this.goal.set(x, 0, z); return; }
    }
    this.goal.set(this.root.x + R(-3, 3), 0, this.root.z + R(-3, 3));
  }

  // ----- Blutfontänen -----
  addEmitter(pc, l, n, life = 5, rate = 1) {
    const e = { pc: null, l: new V3(), n: n.clone().normalize(), t: 0, life, rate, acc: 0, pool: 0, onRemove: (ee) => { ee.dead = true; } };
    attach(e, pc, l); this.emitters.push(e);
    return e;
  }
  updEmitters(dt, t) {
    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const e = this.emitters[i];
      if (e.dead || !e.pc || !e.pc.alive) { if (e.pc) detach(e); this.emitters.splice(i, 1); continue; }
      e.t += dt;
      if (e.t > e.life) { detach(e); this.emitters.splice(i, 1); continue; }
      const k = 1 - e.t / e.life;
      const pulse = 0.55 + 0.45 * Math.max(0, Math.sin(t * 7.5 + i));
      e.acc += dt * 40 * e.rate * k * pulse;
      if (!this.dead && e.pc.group === this.coreGroup) this.hp -= dt * 2.2 * e.rate * k;
      if (e.acc >= 1) {
        l2w(e.pc, e.l, _V); dirL2W(e.pc, e.n, _V2);
        const n = Math.min(6, Math.floor(e.acc)); e.acc -= n;
        const sp = (1.4 + 2.6 * k) * pulse;
        if (BLOOD_ON) spawnBlood(_V, _V3.copy(_V2).multiplyScalar(sp), n, 0.35, 0.8, 0);
        else if (Math.random() < 0.3) spawnBlood(_V, _V3.copy(_V2).multiplyScalar(0.5), 1, 0.2, 1, 2);
        if (BLOOD_ON && _V.y < 0.5) {
          e.pool += dt * 3;
          if (e.pool > 1) { e.pool = 0; addDecal(_V3.set(_V.x + RR(-0.1, 0.1), 0.003, _V.z + RR(-0.1, 0.1)), _u, RR(0.5, 1.1) * (0.5 + k), 0, 0.5); }
        }
      }
    }
    if (!this.dead && this.hp <= 0) this.die('blut');
  }
  // ----- Feuer -----
  updBurn(dt, t) {
    let burning = 0;
    for (const pc of this.pieces) {
      if (!pc.alive || pc.burn <= 0) continue;
      burning++;
      pc.burn -= dt; pc.char = Math.min(1, pc.char + dt * 0.12);
      if (Math.random() < dt * 22) { pieceCenter(pc, _V); spawnFire(_V.add(_V2.set(RR(-0.08, 0.08), RR(-0.05, 0.1), RR(-0.08, 0.08))), _V3.set(0, 0.6, 0), 1, 0.9 + pc.mass * 0.04, 0.55); }
      if (Math.random() < dt * 2) spawnSmoke(pieceCenter(pc, _V), 1, 0.6, 0.12, 1);
      if (!this.dead && pc.group === this.coreGroup) this.hurt(dt * 4.5, 'feuer');
      if (Math.abs(pc.char - pc.charDrawn) > 0.08) this.dirty = true;
      // Ausbreiten
      if (Math.random() < dt * 1.5) igniteNear(pieceCenter(pc, _V), 0.55, pc);
    }
    this.burning = burning;
    if (burning) { this.burnSnd = (this.burnSnd || 0) + 1; }
  }

  // ----- Grafik -----
  rebuild() {
    this.dirty = false;
    let n = 0;
    for (const pc of this.pieces) if (pc.alive) { for (const s of pc.shells) n += s.c.length / 3; pc.charDrawn = pc.char; }
    const pos = new Float32Array(n * 9), nor = new Float32Array(n * 9), col = new Float32Array(n * 9), si = new Uint16Array(n * 12), sw = new Float32Array(n * 12);
    let t = 0;
    const a = new V3(), b = new V3(), c = new V3(), e1 = new V3(), e2 = new V3();
    for (const pc of this.pieces) {
      if (!pc.alive) continue;
      const ch = 1 - pc.char * 0.82;
      const tn = this.tint, tk = tn ? this.tintK : 0;
      for (const s of pc.shells) {
        const P = s.p, C = s.c;
        for (let k = 0, ci = 0; k < P.length; k += 9, ci += 3, t++) {
          a.fromArray(P, k); b.fromArray(P, k + 3); c.fromArray(P, k + 6);
          e1.subVectors(c, b); e2.subVectors(a, b); e1.cross(e2).normalize();
          for (let v = 0; v < 3; v++) {
            const o = t * 9 + v * 3;
            pos[o] = P[k + v * 3]; pos[o + 1] = P[k + v * 3 + 1]; pos[o + 2] = P[k + v * 3 + 2];
            nor[o] = e1.x; nor[o + 1] = e1.y; nor[o + 2] = e1.z;
            col[o] = C[ci] * ch; col[o + 1] = C[ci + 1] * ch; col[o + 2] = C[ci + 2] * ch;
            if (tk) { col[o] = lerp(col[o], tn[0], tk); col[o + 1] = lerp(col[o + 1], tn[1], tk); col[o + 2] = lerp(col[o + 2], tn[2], tk); }
            const so = t * 12 + v * 4; si[so] = pc.bone; sw[so] = 1;
          }
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4));
    g.boundingSphere = new T.Sphere(new V3(), 1e5);
    const old = this.mesh.geometry; this.mesh.geometry = g; old.dispose();
  }
  syncBones() {
    if (this.dirty) this.rebuild();
    const used = new Set();
    for (const pc of this.pieces) {
      if (!pc.alive) continue;
      const bm = this.bones[pc.bone].matrixWorld.copy(pc.mat); used.add(pc.bone);
      if (this.inflate > 0) {
        // aufblasen: um die Mitte des Teils skalieren
        const s = 1 + this.inflate * this.inflate * 1.3;
        _V.set((pc.min.x + pc.max.x) / 2, (pc.min.y + pc.max.y) / 2, (pc.min.z + pc.max.z) / 2);
        bm.multiply(_M.makeTranslation(_V.x, _V.y, _V.z)).multiply(_M2.makeScale(s, s, s)).multiply(_M.makeTranslation(-_V.x, -_V.y, -_V.z));
      }
    }
    for (let i = 0; i < MAXB; i++) if (!used.has(i)) this.bones[i].matrixWorld.copy(ZERO_M);
  }
  newBone() { return this.freeBones.length ? this.freeBones.pop() : -1; }
  dispose() {
    for (const pc of this.pieces) removePiece(pc);
    for (const L of this.links) removeLink(L);
    for (const e of this.emitters) detach(e);
    this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.skel.dispose();
    const i = DUMMIES.indexOf(this); if (i >= 0) DUMMIES.splice(i, 1);
  }
}

// ============================================================
//  Gore: Schneiden, Wunden, Zerplatzen, Abreißen
// ============================================================
const BLOODCOL = [0.5, 0.02, 0.04];
function bloodify(pc, lp, rad, amount = 0.85) {
  const col = BLOOD_ON ? BLOODCOL : [0.12, 0.11, 0.1];
  const r2 = rad * rad;
  for (const s of pc.shells) {
    const P = s.p, C = s.c;
    for (let k = 0, ci = 0; k < P.length; k += 9, ci += 3) {
      const cx = (P[k] + P[k + 3] + P[k + 6]) / 3 - lp.x, cy = (P[k + 1] + P[k + 4] + P[k + 7]) / 3 - lp.y, cz = (P[k + 2] + P[k + 5] + P[k + 8]) / 3 - lp.z;
      const d2 = cx * cx + cy * cy + cz * cz;
      if (d2 < r2) {
        const f = amount * (1 - d2 / r2 * 0.5) * RR(0.7, 1);
        C[ci] = lerp(C[ci], col[0] * RR(0.8, 1.3), f); C[ci + 1] = lerp(C[ci + 1], col[1], f); C[ci + 2] = lerp(C[ci + 2], col[2], f);
      }
    }
  }
  if (pc.owner && pc.owner.isDummy) pc.owner.dirty = true;
}

// Schnitt durch ein Teil. power: 1 Messer, 2 Axt, 3 Katana/alles
function cutPiece(pc, nW, pW, power, by, burn = false) {
  const d = pc.owner;
  if (!d || !d.isDummy || !pc.alive) return null;
  if (d.fx.ice > 0) { shatterDummy(d, pW); return null; }
  if (pc.res > power) { woundAt(pc, pW, nW.clone().cross(_u).lengthSq() > 0.01 ? _V.copy(nW) : _V.set(0, 0, 1), 0.08, by, 22); return null; }
  const bone = d.newBone(); if (bone < 0) { woundAt(pc, pW, nW, 0.07, by, 18); return null; }
  const r = slicePiece(pc, nW, pW, { sep: 0.35 });
  if (!r) { d.freeBones.push(bone); return null; }
  r.back.bone = bone;
  d.pieces.push(r.back);
  d.dirty = true;
  // Blut aus beiden Schnittflächen
  const em = burn ? 0.25 : 1;
  if (r.capF) d.addEmitter(r.front, r.capF, r.nF, RR(3.5, 6) * em, 1.2 * em);
  if (r.capB) d.addEmitter(r.back, r.capB, r.nB, RR(3.5, 6) * em, 1.2 * em);
  if (burn) { spawnBlood(pW, _V2.copy(nW).multiplyScalar(1.5), 14, 2, 1, 2); spawnSmoke(pieceCenter(r.front, _V3), 1, 0.25, 0.35, 0.8); }
  else {
    spawnBlood(pW, _V2.copy(nW).multiplyScalar(2.6), 14, 1.2, 1.1, 0);
    spawnBlood(pW, _V2.copy(nW).multiplyScalar(-2.6), 14, 1.2, 1.1, 0);
    if (BLOOD_ON) for (let i = 0; i < 2; i++) addDecal(_V3.set(pW.x + RR(-0.5, 0.5), 0.003, pW.z + RR(-0.5, 0.5)), _u, RR(0.3, 0.6), 0, 0.4);
  }
  if (!BLOOD_ON) spawnBlood(pW, _V2.set(0, 1, 0), 8, 2, 1, 2);
  sfx.slice(pW);
  d.lastHitBy = by || d.lastHitBy;
  if (!d.dead) { d.hurt(pc.anat <= 2 ? 40 : 22, by, pW); d.stun(0.5); }
  groupsDirty = true; computeGroups();
  d.checkBody();
  for (const p of [r.front, r.back]) if (p.group !== d.coreGroup) p.twitch = 3;
  gameEvent('cut', { d, pc, by });
  return r;
}

// Wunde: Blut, Farbe, Schaden. dir = Richtung des Treffers (Welt)
function woundAt(pc, wp, dir, size, by, dmg, through = null) {
  const d = pc.owner;
  if (d && d.isDummy && d.fx.ice > 0 && dmg >= 10) { shatterDummy(d, wp); return; }
  updateFrame(pc);
  const lp = w2l(pc, wp, new V3());
  bloodify(pc, lp, size * 1.6, 0.9);
  const ddir = dir.clone().normalize();
  spawnBlood(wp, _V2.copy(ddir).multiplyScalar(-1.2), 6, 1.0, 0.9, 0);
  if (through) { spawnBlood(through, _V2.copy(ddir).multiplyScalar(4.5), 12, 1.0, 1, 0); const lo = w2l(pc, through, new V3()); bloodify(pc, lo, size * 1.4, 0.9); }
  if (d && d.isDummy) {
    if (BLOOD_ON && Math.random() < 0.6) d.addEmitter(pc, lp, dirW2L(pc, ddir.clone().negate(), new V3()), RR(1, 2.5), 0.5);
    pc.hp -= dmg;
    if (!d.dead && pc.group === d.coreGroup) { d.hurt(dmg * (pc.anat === 2 ? 2.5 : 1), by, wp); d.hitReact(pc, ddir, clamp(dmg / 28, 0.3, 1.6)); }
    d.lastHitBy = by || d.lastHitBy;
    if (pc.hp <= 0 && pc.anat >= 2) {
      if (pc.anat === 2) explodePiece(pc, ddir, by);
      else shootOff(pc, by);
    }
  }
  sfx.splat(wp, 0.7);
}

// Teil zerplatzt in Brocken (Kopf, Presse, Häcksler, Explosion)
function explodePiece(pc, dir, by, force = 1) {
  if (!pc.alive) return;
  const d = pc.owner;
  const c = pieceCenter(pc, new V3());
  const vel = pieceVel(pc, new V3());
  // Stümpfe an den Nachbarn bluten lassen
  for (const e of pc.att.slice()) {
    if (!e.link || e.link.kind !== 'joint') continue;
    const other = e.link.A === e ? e.link.B : e.link.A;
    if (other.pc && d && d.isDummy) {
      const opc = other.pc, lp = other.l.clone();
      bloodify(opc, lp, 0.09, 1);
      const nrm = lp.clone().sub(_V.set((opc.min.x + opc.max.x) / 2, (opc.min.y + opc.max.y) / 2, (opc.min.z + opc.max.z) / 2)).normalize();
      d.addEmitter(opc, lp, nrm, RR(4, 7), 1.4);
    }
  }
  const vol = (pc.max.x - pc.min.x) * (pc.max.y - pc.min.y) * (pc.max.z - pc.min.z);
  const n = clamp(Math.round(vol * 900), 6, 22);
  const base = pc.shells[0] ? new T.Color(pc.shells[0].c[0], pc.shells[0].c[1], pc.shells[0].c[2]) : null;
  spawnGibs(c, vel.addScaledVector(dir || _u, 2 * force), n, base, 1, 2.5 * force);
  spawnBlood(c, _V2.set(0, 1.5, 0).addScaledVector(dir || _u, 2), 22, 2.6 * force, 1.2, 0);
  if (BLOOD_ON) for (let i = 0; i < 4; i++) addDecal(_V3.set(c.x + RR(-0.8, 0.8), 0.003, c.z + RR(-0.8, 0.8)), _u, RR(0.3, 0.8), 0);
  sfx.squish(c, 1); sfx.crack(c);
  removePiece(pc);
  if (d && d.isDummy) {
    d.freeBones.push(pc.bone); d.dirty = true; d.lastHitBy = by || d.lastHitBy;
    const i = d.pieces.indexOf(pc); if (i >= 0) d.pieces.splice(i, 1);
    gameEvent('splat', { d, pc, by });
    computeGroups(); d.checkBody();
  }
}

// Glied abschießen/abreißen: Schnitt nahe am Gelenk
function shootOff(pc, by) {
  const d = pc.owner;
  updateFrame(pc);
  const lp = new V3((pc.min.x + pc.max.x) / 2, pc.min.y + Math.min(0.05, pc.L * 0.2), (pc.min.z + pc.max.z) / 2);
  const wp = l2w(pc, lp, new V3());
  const n = pc.ey.clone();
  const r = cutPiece(pc, n, wp, 9, by);
  if (r) {
    // die kleine Scheibe am Gelenk verschwindet als Brocken
    const sliver = r.back.mass < r.front.mass ? r.back : r.front;
    if (sliver.mass < 1) explodePiece(sliver, n, by, 0.6);
    sfx.crack(wp);
  }
  return r;
}
// Gelenk wurde zu stark gedehnt → abreißen
function ripJoint(L) {
  const A = L.A, B = L.B;
  if (!A.pc || !B.pc) { removeLink(L); return; }
  const d = A.pc.owner;
  const pa = A.pc, pb = B.pc, la = A.l.clone(), lb = B.l.clone();
  removeLink(L);
  for (const [pc, l] of [[pa, la], [pb, lb]]) {
    bloodify(pc, l, 0.08, 1);
    const nrm = l.clone().sub(_V.set((pc.min.x + pc.max.x) / 2, (pc.min.y + pc.max.y) / 2, (pc.min.z + pc.max.z) / 2)).normalize();
    if (d && d.isDummy) d.addEmitter(pc, l, nrm, RR(3, 5), 1.1);
  }
  const wp = l2w(pa, la, new V3());
  spawnBlood(wp, _V2.set(0, 1, 0), 16, 2, 1, 0);
  sfx.crack(wp); sfx.splat(wp);
  if (d && d.isDummy) { computeGroups(); d.checkBody(); d.dirty = true; for (const p of [pa, pb]) if (p.group !== d.coreGroup) p.twitch = 3; gameEvent('rip', { d }); }
}
function dismember(pc) {
  for (const e of pc.att.slice()) if (e.link && e.link.kind === 'joint') ripJoint(e.link);
}

// Feuer an Teilen in der Nähe
function igniteNear(p, rad, except) {
  for (const pc of PIECES) {
    if (!pc.alive || pc === except || pc.burn > 1) continue;
    const c = pieceCenter(pc, _V3);
    if (c.distanceToSquared(p) < (rad + pc.rad * 0.6) ** 2) ignite(pc, 5);
  }
}
function ignite(pc, t) {
  const first = pc.burn <= 0;
  pc.burn = Math.max(pc.burn, t);
  if (pc.owner && pc.owner.onIgnite) pc.owner.onIgnite(pc);
  if (first && pc.owner && pc.owner.isDummy && !pc.owner.dead) { pc.owner.panic = 5; gameEvent('ignite', { d: pc.owner }); }
}

// Teile der Wirbelsäule nach außen: für Explosionen
function blastAt(p, radius, power, by, noFire) {
  for (const pc of PIECES.slice()) {
    if (!pc.alive) continue;
    const c = pieceCenter(pc, _V3);
    const dv = _V2.subVectors(c, p); const dist = dv.length();
    if (dist > radius) continue;
    const f = 1 - dist / radius;
    dv.normalize(); dv.y += 0.6; dv.normalize();
    const v = dv.multiplyScalar(power * f * 0.3 * RR(0.8, 1.15));
    addVelocity(pc, v);
    const d = pc.owner;
    if (d && d.isDummy && d.fx.ice > 0 && f > 0.2) { shatterDummy(d, p); continue; }
    if (d && d.isDummy) {
      d.setDown(RR(2.5, 4)); d.lastHitBy = by;
      if (!d.dead) d.hurt(70 * f, by, c);
      if (f > 0.55 && Math.random() < 0.7 && pc.anat !== 0) {
        if (f > 0.8 && pc.anat >= 2 && Math.random() < 0.5) explodePiece(pc, dv, by, 1.2);
        else dismember(pc);
      }
      if (f > 0.3) { bloodify(pc, w2l(pc, c, _V), 0.2, 0.6); }
      if (!noFire && f > 0.4 && Math.random() < 0.35) ignite(pc, 3);
    } else if (d && d.isProp) { d.onBlast && d.onBlast(f); }
  }
}
