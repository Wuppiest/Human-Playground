// ============================================================
//  arsenal.js – alle weiteren Waffen: Klingen, Wucht, Pistolen, Gewehre,
//  schwere Waffen, Wurfwaffen, Spezial (Loch-Werfer, Alien-Rad, Enterhaken),
//  Spritzen. Dazu Geschosse, Effekte an Dummies (Eis, Säure, Zombie …).
// ============================================================
const _aa = new V3(), _ab = new V3(), _ac = new V3(), _ad = new V3(), _ae = new V3(), _aq = new T.Quaternion(), _aq2 = new T.Quaternion(), _am = new T.Matrix4();
function W(def) { WDEF[def.id] = def; WEAPONS.push(def); return def; }
const SEMI = (w) => { w.semi = true; return w; };

// ---------- kleine Helfer ----------
// Richtung vom Lauf genau zum Fadenkreuz-Ziel (sonst fliegt es knapp daneben)
function aimVel(cam, from, speed) { camVecs(cam); const h = raycastAll(cam.position, _wf, 80, {}); const t = h && h.t > 1.2 ? h.p.clone() : cam.position.clone().addScaledVector(_wf, 40); return t.sub(from).normalize().multiplyScalar(speed); }
function aimHit(cam, range = 60, skip) { camVecs(cam); return raycastAll(cam.position, _wf, range, skip ? { skip } : {}); }
function piecesInCone(cam, range, ang, fn) {
  camVecs(cam);
  for (const pc of PIECES.slice()) {
    if (!pc.alive) continue;
    const c = pieceCenter(pc, _ac), v = _ad.subVectors(c, cam.position), dist = v.length();
    if (dist > range + pc.rad || v.angleTo(_wf) > ang + pc.rad / Math.max(1, dist)) continue;
    fn(pc, c.clone(), dist);
  }
}
function piecesNear(p, r, fn) { for (const pc of PIECES.slice()) { if (!pc.alive) continue; const c = pieceCenter(pc, _ac); const d = c.distanceTo(p); if (d < r + pc.rad * 0.5) fn(pc, c.clone(), d); } }
function dummyOf(pc) { return pc && pc.owner && pc.owner.isDummy ? pc.owner : null; }
function groupPieces(pc) { const g = pc.group; return PIECES.filter(q => q.alive && q.group === g); }
function colorize(pc, lp, rad, col, amt) {
  const r2 = rad * rad;
  for (const s of pc.shells) {
    const P = s.p, C = s.c;
    for (let k = 0, ci = 0; k < P.length; k += 9, ci += 3) {
      const cx = (P[k] + P[k + 3] + P[k + 6]) / 3 - lp.x, cy = (P[k + 1] + P[k + 4] + P[k + 7]) / 3 - lp.y, cz = (P[k + 2] + P[k + 5] + P[k + 8]) / 3 - lp.z;
      const d2 = cx * cx + cy * cy + cz * cz;
      if (d2 < r2) { const f = amt * (1 - d2 / r2 * 0.6); C[ci] = lerp(C[ci], col[0], f); C[ci + 1] = lerp(C[ci + 1], col[1], f); C[ci + 2] = lerp(C[ci + 2], col[2], f); }
    }
  }
  if (pc.owner && pc.owner.isDummy) pc.owner.dirty = true;
}
function pieceQuat(pc, out) { updateFrame(pc); _am.makeBasis(pc.ex, pc.ey, pc.ez); return out.setFromRotationMatrix(_am); }

// ---------- Mesh-Cache für Geschosse ----------
const PGEO = {};
function pMesh(key, build, glow = false) {
  if (!PGEO[key]) PGEO[key] = objGeo(build(new Obj()));
  const m = new T.Mesh(PGEO[key], glow ? GLOWMAT : VCMAT); m.castShadow = !glow;
  WEP.scene.add(m); return m;
}
function freeMesh(m) { if (m && m.parent) m.parent.remove(m); }

// ---------- Steckende Dinge (Axt im Kopf, Kaktus, C4 …) ----------
const STUCK = [];
function stickTo(mesh, pc, wp, life = 20, extra = {}) {
  const s = Object.assign({ mesh, pc: null, l: new V3(), q: new T.Quaternion(), t: 0, life, w: wp.clone() }, extra);
  if (pc) {
    updateFrame(pc); w2l(pc, wp, _aa);
    s.pcRef = { pc: null, l: new V3(), onRemove: (e) => { e.pc = null; } };
    attach(s.pcRef, pc, _aa);
    pieceQuat(pc, _aq); s.q.copy(_aq).invert().multiply(mesh.quaternion);
  } else s.wq = mesh.quaternion.clone();
  mesh.position.copy(wp);
  STUCK.push(s);
  return s;
}
function updStuck(dt) {
  for (let i = STUCK.length - 1; i >= 0; i--) {
    const s = STUCK[i]; s.t += dt;
    if (s.t > s.life || s.dead) { if (s.pcRef && s.pcRef.pc) detach(s.pcRef); if (!s.keep) freeMesh(s.mesh); STUCK.splice(i, 1); continue; }
    if (s.pcRef) {
      const pc = s.pcRef.pc;
      if (!pc || !pc.alive) { if (s.onLoose) s.onLoose(s); s.pcRef = null; s.wq = s.mesh.quaternion.clone(); s.life = Math.min(s.life, s.t + 6); s.falling = new V3(); continue; }
      l2w(pc, s.pcRef.l, s.mesh.position); pieceQuat(pc, _aq); s.mesh.quaternion.copy(_aq).multiply(s.q);
    } else if (s.falling) {
      s.falling.y -= 9.81 * dt; s.mesh.position.addScaledVector(s.falling, dt);
      if (s.mesh.position.y < 0.05) { s.mesh.position.y = 0.05; s.falling = null; }
    }
    if (s.upd) s.upd(s, dt);
  }
}
function clearStuck() { for (const s of STUCK) { if (s.pcRef && s.pcRef.pc) detach(s.pcRef); freeMesh(s.mesh); } STUCK.length = 0; }

// ============================================================
//  Geschosse
// ============================================================
const PROJ = [];
// Verzögerte Aktionen in Spielzeit (pausiert mit dem Spiel, läuft mit Zeitlupe)
const LATER = [];
function later(t, fn) { LATER.push({ t, fn }); }
function updLater(dt) { for (let i = LATER.length - 1; i >= 0; i--) { const L = LATER[i]; if ((L.t -= dt) <= 0) { LATER.splice(i, 1); L.fn(); } } }
// o: p, v, mesh, g (Schwerkraft-Faktor), r (Radius), life, hit(h, pr) → true = weg, upd(pr, dt), face (Richtung = Flug), spin (V3)
function addProj(o) {
  const pr = Object.assign({ t: 0, g: 1, r: 0.06, life: 8, face: false, spin: null, skip: null, drag: 0 }, o);
  pr.p = pr.p.clone(); pr.v = pr.v.clone();
  if (pr.mesh) pr.mesh.position.copy(pr.p);
  PROJ.push(pr); return pr;
}
function killProj(pr) { pr.dead = true; if (!pr.keepMesh) freeMesh(pr.mesh); }
function updProjectiles(wdt, rdt, cam) {
  for (let i = PROJ.length - 1; i >= 0; i--) {
    const pr = PROJ[i];
    if (pr.dead) { PROJ.splice(i, 1); continue; }
    const dt = wdt;
    pr.t += dt;
    if (pr.t > pr.life) { if (pr.expire) pr.expire(pr); killProj(pr); PROJ.splice(i, 1); continue; }
    if (pr.upd) pr.upd(pr, dt);
    if (pr.dead) { PROJ.splice(i, 1); continue; }
    pr.v.y -= 9.81 * pr.g * PHYS.gScale * dt;
    if (pr.drag) pr.v.multiplyScalar(Math.exp(-pr.drag * dt));
    const step = pr.v.length() * dt;
    if (step > 1e-6) {
      _aa.copy(pr.v).normalize();
      const h = pr.noHit ? null : raycastAll(pr.p, _aa, step + pr.r, { skip: (q) => (pr.skip ? pr.skip(q) : false) });
      if (h && pr.hit) {
        const gone = pr.hit(h, pr);
        if (gone) { if (!pr.dead) killProj(pr); PROJ.splice(i, 1); continue; }
      } else pr.p.addScaledVector(pr.v, dt);
    }
    if (pr.p.y < -2 || Math.abs(pr.p.x) > 60 || Math.abs(pr.p.z) > 60) { killProj(pr); PROJ.splice(i, 1); continue; }
    if (pr.mesh) {
      pr.mesh.position.copy(pr.p);
      if (pr.face && pr.v.lengthSq() > 0.01) { _ab.copy(pr.v).normalize(); pr.mesh.quaternion.setFromUnitVectors(_z, _ab); }
      if (pr.spin) { pr.mesh.rotation.x += pr.spin.x * dt; pr.mesh.rotation.y += pr.spin.y * dt; pr.mesh.rotation.z += pr.spin.z * dt; }
    }
  }
  updLater(wdt);
  updStuck(wdt);
  updDummyFX(wdt);
  updHoles(wdt);
  updPortals(wdt);
  updZeroG(wdt);
  updRope(rdt, cam);
  updWheel(rdt);
}
function clearProjectiles() { LATER.length = 0; for (const pr of PROJ) freeMesh(pr.mesh); PROJ.length = 0; clearStuck(); for (const h of HOLES) freeMesh(h.mesh); HOLES.length = 0; clearPortals(); ZG.length = 0; }

// ---------- Drehende Klingen-Geschosse (Bumerang, Schild, Axt, Laserschwert) ----------
// cut: Schnittkraft (0 = stumpf), ret: kommt zurück, bounce: springt zu nächstem Dummy
function throwBlade(cam, o) {
  camVecs(cam);
  const p = cam.position.clone().addScaledVector(_wf, 0.6).addScaledVector(_wr, 0.15).addScaledVector(_wu, -0.12);
  const v = _wf.clone().multiplyScalar(o.speed || 20).addScaledVector(_wu, o.up || 0.5);
  const right = _wr.clone();
  const pr = addProj({
    p, v, mesh: o.mesh, g: o.g != null ? o.g : 0.15, r: o.r || 0.18, life: o.life || 6, spin: o.spin || new V3(0, 0, 0), noHit: true,
    hits: new Map(), bounces: o.bounce || 0, back: false, right, kind: o.kind,
    upd(pr, dt) {
      // Bumerang-Kurve und Rückkehr
      if (o.curve) pr.v.addScaledVector(pr.right, -o.curve * dt * (pr.back ? 0 : 1));
      if (o.ret && (pr.t > (o.outT || 0.75) || pr.back)) {
        pr.back = true;
        const tgt = _ab.copy(PLAYER.pos).setY(PLAYER.pos.y + 1.2);
        const d = _ac.subVectors(tgt, pr.p); const dist = d.length();
        pr.v.lerp(d.normalize().multiplyScalar(Math.max(14, o.speed || 20)), Math.min(1, dt * 5)); pr.g = 0;
        if (dist < 0.9) { killProj(pr); if (o.caught) o.caught(); sfx.click(); return; }
      }
      // Treffer an Teilen entlang des Wegs
      const step = pr.v.length() * dt;
      for (const pc of PIECES.slice()) {
        if (!pc.alive) continue;
        const c = pieceCenter(pc, _ac);
        if (c.distanceTo(pr.p) > pc.rad + pr.r + step) continue;
        const last = pr.hits.get(pc.owner || pc); if (last != null && pr.t - last < 0.5) continue;
        pr.hits.set(pc.owner || pc, pr.t);
        const d = dummyOf(pc);
        _ad.copy(pr.v).normalize();
        if (o.onPiece && o.onPiece(pc, c, pr)) return;
        if (d) {
          const wasDead = d.dead;
          if (o.cut) {
            const n = _ae.set(0, 1, 0).applyAxisAngle(_ad, RR(-0.3, 0.3)).normalize();
            const r = cutPiece(pc, n, pr.p.clone().setY(c.y), o.cut, o.id, o.burn);
            if (r) { addVelocity(r.front, _ad.clone().multiplyScalar(2)); addVelocity(r.back, _ad.clone().multiplyScalar(3)); }
            else { woundAt(pc, c, _ad, 0.08, o.id, 30); impulseAt(pc, c, _ad.clone().multiplyScalar(pc.mass * 3)); }
          } else {
            woundAt(pc, c, _ad, 0.07, o.id, o.dmg || 30);
            for (const q of groupPieces(pc)) addVelocity(q, _ad.clone().multiplyScalar(5).add(_ae.set(0, 2.5, 0)));
            if (!d.dead) d.setDown(RR(2, 3));
            sfx.clang(c, 1); sfx.thud(c, 1.2);
          }
          impactFlash(c, o.burn ? '#ff6a3a' : '#ffffff', 0.4, 0.06); hitMarker(!wasDead && d.dead ? 2 : 0); shake(0.12);
          if (pr.bounces > 0) {
            // zum nächsten Dummy springen
            pr.bounces--;
            let best = null, bd = 9;
            for (const dd of DUMMIES) { if (dd === d || dd.dead) continue; const pp = dd.pelvisPos(_ae); const dist = pp.distanceTo(pr.p); if (dist < bd) { bd = dist; best = pp.clone().setY(pp.y + 0.4); } }
            if (best) pr.v.copy(best.sub(pr.p).normalize().multiplyScalar(o.speed || 20)); else pr.back = true;
          } else if (o.ret && !o.pierce) pr.back = true;
        } else if (pc.owner && pc.owner.isProp) { pc.owner.damage(40); impulseAt(pc, c, _ad.clone().multiplyScalar(30)); sfx.thud(c); if (o.ret) pr.back = true; }
      }
      // Wände
      _aa.copy(pr.v).normalize();
      const h = raycastAll(pr.p, _aa, step + 0.12, { skip: () => true });
      if (h) {
        if (o.stick) { o.stick(pr, h); return; }
        sfx.clang(h.p, 0.8); spawnBlood(h.p, h.n.clone().multiplyScalar(2), 8, 1.4, 1, 2);
        pr.v.reflect(h.n).multiplyScalar(0.8); pr.p.copy(h.p).addScaledVector(h.n, 0.1);
        if (o.ret) pr.back = true;
      }
      pr.p.addScaledVector(pr.v, dt);
      if (o.trailCol && Math.random() < 0.8) spawnFire(pr.p, _ae.set(0, 0, 0), 1, 0.5, 0.18, 1);
    },
    expire() { if (o.caught) o.caught(); },
  });
  pr.v.addScaledVector(_wu, 0);
  sfx.whoosh(1);
  return pr;
}

// ============================================================
//  Effekte an Dummies
// ============================================================
const ICECOL = [0.62, 0.86, 1.0], ACIDCOL = [0.35, 0.85, 0.15];
function freezeDummy(d, t = 14) {
  if (!d || d.pieces.length === 0) return;
  d.fx.ice = t; d.tint = ICECOL; d.tintK = 0.65; d.dirty = true;
  for (const e of d.eyes) e.on = false;
  for (const pc of d.pieces) if (pc.alive) pc.burn = 0;
  spawnSmoke(d.pelvisPos(_aa), 3, 0.8, 0.05, 0.3); sfx.hiss(_aa);
}
function shatterDummy(d, p) {
  if (!d.fx.ice) return false;
  const v = new V3();
  for (const pc of d.pieces.slice()) {
    if (!pc.alive) continue;
    const c = pieceCenter(pc, new V3());
    v.subVectors(c, p || c).setY(0.5).normalize().multiplyScalar(RR(2, 4));
    spawnGibs(c, v, clamp(Math.round(pc.mass * 1.2), 3, 9), new T.Color(0.75, 0.9, 1), 1, 2, true);
    removePiece(pc); d.freeBones.push(pc.bone);
  }
  d.pieces.length = 0; d.fx.ice = 0; d.dirty = true;
  sfx.crack(p || d.root); sfx.clang(p || d.root, 1.2); sfx.ping(p || d.root);
  spawnBlood(p || d.root, _aa.set(0, 2, 0), 20, 2.5, 1, 2);
  if (!d.dead) d.die('eis');
  gameEvent('shatter', { d });
  return true;
}
function acidDummy(d, t = 7) { if (!d) return; d.fx.acid = Math.max(d.fx.acid || 0, t); if (!d.dead) { d.panic = 6; sfx.scream(d.pelvisPos(_aa), d.voice * 1.2, 1); } }
function zombify(d) {
  if (!d || d.zombie) return;
  const from = LOOKS[d.look].body, to = LOOKS[4].body; const cf = COL(from), ct = COL(to);
  for (const pc of d.pieces) for (const s of pc.shells) { const C = s.c; for (let i = 0; i < C.length; i += 3) { const r = C[i] / cf.r, g = C[i + 1] / (cf.g || 1e-3), b = C[i + 2] / (cf.b || 1e-3); if (Math.abs(r - g) < 0.3 && Math.abs(r - b) < 0.4 && r > 0.6 && r < 1.4) { C[i] = ct.r * r; C[i + 1] = ct.g * r; C[i + 2] = ct.b * r; } } }
  d.look = 4; d.zombie = 1; d.dirty = true; d.hp = Math.max(d.hp, 150); d.panic = 0;
  if (d.dead && d.headOn) { reviveDummy(d); }
  sfx.groan(d.pelvisPos(_aa), 0.7); spawnBlood(_aa, _ab.set(0, 1, 0), 10, 1, 1, 3);
}
function reviveDummy(d) {
  if (!d.dead) return false;
  d.checkBody();
  const ok = d.part(0) && d.part(1) && d.part(2) && d.legs;
  if (!ok) return false;
  d.dead = false; d.hp = 100; d.state = 'down'; d.downT = 1.2; d.dyingT = 0; d.headless = 0; d.twitchT = 0; d.kT = 0.11;
  for (const e of d.eyes) e.on = true;
  for (const e of d.emitters) e.life = Math.min(e.life, e.t + 0.3);
  return true;
}
function healDummy(d) {
  if (!d) return;
  for (const e of d.emitters) e.life = Math.min(e.life, e.t + 0.2);
  for (const pc of d.pieces) pc.burn = 0;
  d.fx.acid = 0; d.fx.shock = 0;
  if (d.dead) { if (reviveDummy(d)) pop('WIEDERBELEBT!', 'y'); }
  else d.hp = 100;
  spawnBlood(d.pelvisPos(_aa), _ab.set(0, 1.5, 0), 20, 1, 1.2, 3);
}
function inflateDummy(d) { if (!d || d.pieces.length === 0) return; d.fx.inflate = Math.max(d.fx.inflate || 0, 0.01); if (!d.dead) d.panic = 8; }
function shrinkDummy(d) {
  if (!d) return;
  const p = d.pelvisPos(new V3());
  const whole = d.pieces.length === 11 && d.pieces.every(pc => pc.alive && pc.group === d.coreGroup);
  spawnSmoke(p, 6, 0.9, 0.05, 0.4); sfx.hiss(p);
  if (!whole) { for (const pc of d.pieces.slice()) if (pc.alive && pc.anat >= 3) { explodePiece(pc, _u, 'spritze', 0.4); break; } return; }
  if (d.scale < 0.3) { for (const pc of d.pieces.slice()) explodePiece(pc, _u, 'spritze', 0.5); pop('PLOPP!', 'y'); return; }
  const nd = new Dummy(d.scene, p.x, p.z, d.yaw, { look: d.look, scale: d.scale * 0.5 });
  nd.voice = d.voice * 1.8; nd.zombie = d.zombie; nd.state = 'down'; nd.downT = 0.8; nd.setDown(0.8);
  if (d.dead) nd.die('klein');
  d.dispose();
  pop('GESCHRUMPFT!', 's');
}
function adrenalineDummy(d) { if (!d || d.dead) return; d.fx.adren = 9; d.panic = 0; sfx.scream(d.pelvisPos(_aa), d.voice * 1.3, 0.8); }
function shockDummy(d, t = 1.5) { if (!d) return; d.fx.shock = Math.max(d.fx.shock || 0, t); if (!d.dead) d.setDown(t + RR(0.8, 1.5)); }

const _fxv = new V3();
function updDummyFX(dt) {
  let shocking = 0;
  for (const d of DUMMIES.slice()) {
    const F = d.fx; if (!F) continue;
    if (F.ice > 0) {
      F.ice -= dt;
      if (F.ice <= 0) { d.tint = null; d.dirty = true; if (!d.dead) for (const e of d.eyes) e.on = true; }
      else if (Math.random() < dt * 2) spawnSmoke(d.pelvisPos(_fxv), 1, 0.4, 0.02, 0.1);
    }
    if (F.acid > 0) {
      F.acid -= dt;
      const live = d.pieces.filter(pc => pc.alive);
      if (live.length) {
        const pc = pick(live), c = pieceCenter(pc, _fxv);
        if (Math.random() < dt * 14) { spawnBlood(c, _ab.set(0, -0.5, 0), 2, 0.4, 1.1, 3); colorize(pc, w2l(pc, c, _ac).add(_ad.set(RR(-0.05, 0.05), RR(-0.1, 0.1), RR(-0.05, 0.05))), 0.09, ACIDCOL.map(v => v * RR(0.5, 0.9)), 0.7); }
        if (Math.random() < dt * 6) spawnSmoke(c, 1, 0.35, 0.05, 0.6);
        if (Math.random() < dt * 2) sfx.hiss(c);
        for (const q of live) { q.hp -= dt * 9 * (q.anat === 0 || q.anat === 1 ? 0.5 : 1); }
        const melt = live.find(q => q.hp < -20 && q.anat !== 0);
        if (melt) { const mc = pieceCenter(melt, new V3()); spawnBlood(mc, _ab.set(0, 0.5, 0), 14, 1, 1.3, 3); addDecal(_ac.set(mc.x, 0.003, mc.z), _u, RR(0.4, 0.7), 0); explodePiece(melt, _u, 'saeure', 0.2); }
        if (!d.dead) d.hurt(dt * 7, 'saeure');
      }
    }
    if (F.adren > 0) {
      F.adren -= dt;
      if (!d.dead) { d.tiltTarget = RR(-0.5, 0.5); if (Math.random() < dt * 3) sfx.laugh(d.pelvisPos(_fxv)); }
      if (F.adren <= 0 && !d.dead) { d.die('herz'); d.twitchT = 6; pop('HERZINFARKT!', 'y'); }
    }
    if (F.shock > 0) {
      F.shock -= dt; shocking++;
      const live = d.pieces.filter(pc => pc.alive);
      for (const pc of live) if (Math.random() < dt * 30) impulseAt(pc, pieceCenter(pc, _fxv), _ab.set(RR(-1, 1), RR(0, 1.4), RR(-1, 1)).multiplyScalar(pc.mass * 1.4));
      if (live.length && Math.random() < dt * 25) { const pc = pick(live); spawnBlood(pieceCenter(pc, _fxv), _ab.set(0, 1, 0), 3, 2, 1, 2); impactFlash(_fxv, '#8fd8ff', 0.25, 0.04); }
      for (const e of d.eyes) e.on = Math.random() < 0.5;
      for (const pc of live) pc.char = Math.min(0.8, pc.char + dt * 0.08);
      d.dirty = d.dirty || Math.random() < dt * 4;
      if (!d.dead) { d.hurt(dt * 9, 'strom'); if (d.state !== 'down') d.setDown(F.shock + 1); }
      if (F.shock <= 0 && !d.dead) for (const e of d.eyes) e.on = true;
    }
    if (F.inflate > 0) {
      F.inflate += dt / 2.6;
      d.inflate = Math.min(1, F.inflate);
      for (const pc of d.pieces) if (pc.alive) pc.gMul = 1 - clamp((d.inflate - 0.35) * 2.2, 0, 1.15);
      if (!d.dead && d.state !== 'down') d.setDown(99);
      if (Math.random() < dt * 4) sfx.hiss(d.pelvisPos(_fxv));
      if (F.inflate >= 1) {
        F.inflate = 0; d.inflate = 0;
        const p = d.pelvisPos(new V3());
        for (const pc of d.pieces.slice()) if (pc.alive) { pc.gMul = 1; explodePiece(pc, _ab.subVectors(pieceCenter(pc, _ac), p).normalize(), 'spritze', 2); }
        spawnBlood(p, _ab.set(0, 1, 0), 60, 5, 1.4, 0);
        sfx.boom(p, 0.5); shake(0.4); pop('GEPLATZT!', 'y');
        if (!d.dead) d.die('platzen');
      }
    }
  }
  loopSet('shock', shocking ? 0.3 : 0, PLAYER.pos);
}

// ---------- Schwarzes Loch ----------
const HOLES = [];
function addHole(p) {
  const m = pMesh('hole', o => o.sph(0.35, 0, 0, 0, '#000000', { seg: 10 }));
  const ring = pMesh('holering', o => o.torus(0.75, 0.08, 0, 0, 0, '#b05cff', { seg: 16 }), true);
  ring.rotation.x = PI / 2; m.add(ring); WEP.scene.remove(ring);
  m.position.copy(p);
  HOLES.push({ p: p.clone(), t: 0, life: 4.5, mesh: m, ring });
  sfx.powerDown();
}
function updHoles(dt) {
  for (let i = HOLES.length - 1; i >= 0; i--) {
    const H = HOLES[i]; H.t += dt;
    const k = H.t / H.life;
    H.mesh.scale.setScalar(k < 0.1 ? k / 0.1 : k > 0.9 ? (1 - k) / 0.1 * 1.4 : 1 + Math.sin(H.t * 30) * 0.05);
    H.ring.rotation.z += dt * 9;
    if (H.t > H.life) { freeMesh(H.mesh); HOLES.splice(i, 1); explosion(H.p, 3.5, 14, 'alien'); continue; }
    for (const pc of PIECES.slice()) {
      if (!pc.alive) continue;
      const c = pieceCenter(pc, _aa), d = _ab.subVectors(H.p, c), dist = d.length();
      if (dist > 8) continue;
      if (dist < 0.45) { const dd = dummyOf(pc); if (dd || (pc.owner && pc.owner.isProp)) { if (dd) explodePiece(pc, _u, 'alien', 0.2); else removePiece(pc); } continue; }
      const f = (1 - dist / 8); d.normalize().multiplyScalar(dt * 38 * f * f + dt * 4);
      addVelocity(pc, d); pc.gMul = 0.2;
      const dd = dummyOf(pc); if (dd && !dd.dead && dd.state !== 'down') { dd.setDown(3); sfx.scream(c, dd.voice, 0.6); }
    }
    if (Math.random() < dt * 30) { _aa.set(RR(-1, 1), RR(-1, 1), RR(-1, 1)).normalize().multiplyScalar(2.5); spawnFire(_ab.copy(H.p).add(_aa), _aa.clone().multiplyScalar(-3), 1, 0.4, 0.3, 0); }
    const pd = _ab.subVectors(H.p, PLAYER.pos).setY(0); if (pd.length() < 7) PLAYER.vel.addScaledVector(pd.normalize(), dt * 6);
  }
  for (const pc of PIECES) if (pc.gMul === 0.2 && !HOLES.length) pc.gMul = 1;
}

// ---------- Schwerelos-Blase ----------
const ZG = [];
function zeroGAt(p, r = 3, t = 6) {
  piecesNear(p, r, (pc) => { pc.gMul = -0.04; addVelocity(pc, _aa.set(RR(-0.5, 0.5), RR(0.8, 1.6), RR(-0.5, 0.5))); ZG.push({ pc, t }); const d = dummyOf(pc); if (d && !d.dead) d.setDown(t + 1); });
  for (let i = 0; i < 24; i++) spawnFire(_aa.copy(p).add(_ab.set(RR(-r, r), RR(0, r), RR(-r, r))), _ab.set(0, 0.3, 0), 1, 0.4, 0.8, 0);
  sfx.powerDown();
}
function updZeroG(dt) { for (let i = ZG.length - 1; i >= 0; i--) { const z = ZG[i]; z.t -= dt; if (z.t <= 0 || !z.pc.alive) { z.pc.gMul = 1; ZG.splice(i, 1); } } }

// ---------- Blitz: springt von Dummy zu Dummy ----------
function lightning(from, dir) {
  const hit = [];
  let p = from.clone(), d = dir.clone();
  let target = null, best = 1e9;
  for (const dm of DUMMIES) { if (dm.pieces.length === 0) continue; const c = dm.pelvisPos(_aa).setY(_aa.y + 0.3); const v = _ab.subVectors(c, from); const dist = v.length(); if (dist > 28) continue; const ang = v.angleTo(dir); if (ang > 0.3) continue; const s = dist * (1 + ang * 5); if (s < best) { best = s; target = dm; } }
  if (!target) { const h = raycastAll(from, dir, 30); const e = h ? h.p : from.clone().addScaledVector(dir, 30); boltLine(p, e); if (h) { impactFlash(h.p, '#9fe0ff', 0.7, 0.1); addDecal(h.p, h.n, 0.5, 1); } return; }
  for (let n = 0; n < 5 && target; n++) {
    hit.push(target);
    const c = target.pelvisPos(new V3()).setY(target.pelvisPos(_aa).y + 0.3);
    boltLine(p, c); impactFlash(c, '#9fe0ff', 0.8, 0.12);
    shockDummy(target, 2.2);
    const pc = pick(target.pieces.filter(q => q.alive)); if (pc) { woundAt(pc, pieceCenter(pc, _aa), _ab.set(0, -1, 0), 0.06, 'alien', 30); if (Math.random() < 0.3) ignite(pc, 3); }
    p = c; let nb = null, nd = 6;
    for (const dm of DUMMIES) { if (hit.includes(dm) || dm.pieces.length === 0) continue; const dist = dm.pelvisPos(_aa).distanceTo(c); if (dist < nd) { nd = dist; nb = dm; } }
    target = nb;
  }
  hitMarker(0); shake(0.3); sfx.thunder(from);
}
function boltLine(a, b) {
  let prev = a.clone(); const n = 8;
  for (let i = 1; i <= n; i++) {
    const t = i / n, q = a.clone().lerp(b, t);
    if (i < n) q.add(_ac.set(RR(-0.25, 0.25), RR(-0.25, 0.25), RR(-0.25, 0.25)));
    addTracer(prev, q, [0.6, 0.85, 1], 0.16); addTracer(prev, q, [0.9, 0.95, 1], 0.08);
    prev = q;
  }
}

// ============================================================
//  Loch-Werfer (Portale)
// ============================================================
const PORT = [null, null];
const PORTCOL = ['#38a8ff', '#ff8a1f'];
function placePortal(i, cam) {
  camVecs(cam);
  const h = raycastAll(cam.position, _wf, 60, { skip: () => true });
  if (!h) { sfx.empty(); return; }
  if (PORT[i]) freeMesh(PORT[i].mesh);
  const n = h.n.clone().normalize();
  const m = new T.Group();
  const ring = pMesh('pring' + i, o => o.torus(0.85, 0.09, 0, 0, 0, PORTCOL[i], { seg: 20 }), true); m.add(ring);
  const disc = pMesh('pdisc' + i, o => o.cyl(0.82, 0.01, 0, 0, 0, i ? '#3a1a05' : '#05203a', { seg: 20, rx: PI / 2 }), true); m.add(disc);
  WEP.scene.add(m);
  m.position.copy(h.p).addScaledVector(n, 0.03);
  m.quaternion.setFromUnitVectors(_z, n);
  let p = h.p.clone();
  if (n.y > 0.7) p.y = 0.0; // Boden-Portal
  PORT[i] = { p, n, mesh: m, ring };
  for (let k = 0; k < 14; k++) spawnFire(_aa.copy(h.p).addScaledVector(n, 0.1), _ab.copy(n).multiplyScalar(2).add(_ac.set(RR(-1, 1), RR(-1, 1), RR(-1, 1))), 1, 0.5, 0.3, 0);
  addTracer(muzzleWorld(cam, _aa), h.p, i ? [1, 0.6, 0.2] : [0.3, 0.7, 1], 0.12);
  sfx.zap(h.p, i);
}
function clearPortals() { for (let i = 0; i < 2; i++) if (PORT[i]) { freeMesh(PORT[i].mesh); PORT[i] = null; } }
function portalXform(A, B) {
  // -nA → nB
  _aq.setFromUnitVectors(_ab.copy(A.n).negate(), B.n);
  return _aq;
}
function updPortals(dt) {
  if (!PORT[0] && !PORT[1]) return;
  for (const P of PORT) if (P) P.ring.rotation.z += dt * 2;
  if (!PORT[0] || !PORT[1]) return;
  const done = new Set();
  for (let i = 0; i < 2; i++) {
    const A = PORT[i], B = PORT[1 - i];
    const floorA = A.n.y > 0.7;
    // Teile
    for (const pc of PIECES) {
      if (!pc.alive || done.has(pc.group) || (pc.portT && PHYS.time - pc.portT < 0.6)) continue;
      const c = pieceCenter(pc, _aa); const rel = _ab.subVectors(c, A.p); const dn = rel.dot(A.n);
      const lat = rel.addScaledVector(A.n, -dn).length();
      if (lat > 0.8 || dn > (floorA ? 0.55 : 0.4) || dn < -0.3) continue;
      const v = pieceVel(pc, _ac);
      if (!floorA && v.dot(A.n) > -0.5) continue;
      done.add(pc.group);
      teleportGroup(pc, A, B);
    }
    // Spieler
    if (!PLAYER.portT || PHYS.time - PLAYER.portT > 0.8) {
      const c = _aa.copy(PLAYER.pos).setY(PLAYER.pos.y + 0.8); const rel = _ab.subVectors(c, A.p); const dn = rel.dot(A.n);
      const lat = rel.addScaledVector(A.n, -dn).length();
      if (lat < 0.8 && dn < (floorA ? 0.9 : 0.6) && dn > -0.4 && (floorA || PLAYER.vel.dot(A.n) < -0.5)) {
        const q = portalXform(A, B);
        PLAYER.pos.copy(B.p).addScaledVector(B.n, 0.7); if (B.n.y > 0.7) PLAYER.pos.y = 0.3; else PLAYER.pos.y = Math.max(0, B.p.y - 0.8);
        const sp = Math.max(4, PLAYER.vel.length()); PLAYER.vel.applyQuaternion(q); if (PLAYER.vel.dot(B.n) < sp * 0.5) PLAYER.vel.addScaledVector(B.n, sp);
        const fq = _ac.set(-Math.sin(PLAYER.yaw), 0, -Math.cos(PLAYER.yaw)).applyQuaternion(q); if (Math.abs(fq.y) < 0.9) PLAYER.yaw = Math.atan2(-fq.x, -fq.z);
        PLAYER.portT = PHYS.time; sfx.zap(PLAYER.pos, 2);
      }
    }
    // Granaten / Geschosse
    for (const g of [...WEP.grenades, ...PROJ]) {
      if (g.portT && PHYS.time - g.portT < 0.5) continue;
      const rel = _ab.subVectors(g.p, A.p); const dn = rel.dot(A.n); const lat = rel.addScaledVector(A.n, -dn).length();
      if (lat < 0.8 && dn < 0.3 && dn > -0.3 && g.v.dot(A.n) < 0) { const q = portalXform(A, B); g.p.copy(B.p).addScaledVector(B.n, 0.35); if (B.n.y > 0.7) g.p.y = 0.4; g.v.applyQuaternion(q); g.portT = PHYS.time; }
    }
  }
}
function teleportGroup(pc, A, B) {
  const list = groupPieces(pc);
  const q = portalXform(A, B);
  const outP = _ad.copy(B.p).addScaledVector(B.n, 0.5); if (B.n.y > 0.7) outP.y = 0.5;
  const c0 = pieceCenter(pc, new V3());
  for (const p of list) {
    for (const pt of p.P) {
      _ae.set(pt.x - c0.x, pt.y - c0.y, pt.z - c0.z).applyQuaternion(q);
      const vx = pt.x - pt.px, vy = pt.y - pt.py, vz = pt.z - pt.pz;
      const vv = _ab.set(vx, vy, vz).applyQuaternion(q);
      pt.x = outP.x + _ae.x; pt.y = outP.y + _ae.y; pt.z = outP.z + _ae.z;
      pt.px = pt.x - vv.x; pt.py = pt.y - vv.y; pt.pz = pt.z - vv.z;
    }
    p.portT = PHYS.time;
    const sp = pieceVel(p, _ab).length();
    addVelocity(p, _ab.copy(B.n).multiplyScalar(Math.max(0, 3.5 - sp * 0.3)));
    updateFrame(p);
  }
  const d = dummyOf(pc);
  if (d && !d.dead) { d.setDown(1.5); d.root.copy(outP).setY(0); }
  for (let k = 0; k < 8; k++) spawnFire(_aa.copy(B.p).addScaledVector(B.n, 0.2), _ab.copy(B.n).multiplyScalar(2).add(_ac.set(RR(-1, 1), RR(-1, 1), RR(-1, 1))), 1, 0.4, 0.25, 0);
  sfx.zap(B.p, 2);
  gameEvent('portal', {});
}

// ============================================================
//  Seil (Enterhaken, Taser)
// ============================================================
const ROPE = { line: null, on: false, a: new V3(), b: new V3(), col: '#c9ced6', jag: 0 };
function updRope(dt, cam) {
  if (!ROPE.line) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * 32), 3).setUsage(T.DynamicDrawUsage));
    ROPE.line = new T.Line(g, new T.LineBasicMaterial({ color: '#d8dde4', fog: false })); ROPE.line.frustumCulled = false; WEP.scene.add(ROPE.line);
  }
  ROPE.line.visible = ROPE.on;
  if (!ROPE.on) return;
  const pos = ROPE.line.geometry.attributes.position;
  ROPE.line.material.color.set(ROPE.col);
  for (let i = 0; i < 32; i++) {
    const t = i / 31;
    const sag = ROPE.jag ? 0 : Math.sin(t * PI) * 0.06;
    const j = ROPE.jag ? (i && i < 31 ? ROPE.jag : 0) : 0;
    pos.setXYZ(i, lerp(ROPE.a.x, ROPE.b.x, t) + RR(-j, j), lerp(ROPE.a.y, ROPE.b.y, t) - sag + RR(-j, j), lerp(ROPE.a.z, ROPE.b.z, t) + RR(-j, j));
  }
  pos.needsUpdate = true;
}

// ============================================================
//  Rad (Alien-Waffe, Spritzen)
// ============================================================
function showWheel(items, idx) {
  let el = document.getElementById('wheel');
  if (!el) { el = document.createElement('div'); el.id = 'wheel'; document.getElementById('hud').appendChild(el); }
  const n = items.length;
  el.innerHTML = items.map((it, i) => { const a = i / n * TAU - PI / 2; return `<div class="wseg${i === idx ? ' on' : ''}" style="left:${50 + Math.cos(a) * 38}%;top:${50 + Math.sin(a) * 38}%;--c:${it.col}"><i>${it.ic}</i><span>${it.name}</span></div>`; }).join('') + `<div class="wmid">${items[idx].ic}<b>${items[idx].name}</b></div>`;
  el.className = 'show'; WEP.wheelT = 1.1;
}
function updWheel(dt) { if (WEP.wheelT > 0) { WEP.wheelT -= dt; if (WEP.wheelT <= 0) { const el = document.getElementById('wheel'); if (el) el.className = ''; } } }

// ============================================================
//  Viewmodel-Helfer
// ============================================================
function pistolVM(o, body, slide, len = 0.24, X, extra) {
  armObj(o, 0, -0.07);
  o.box(0.05, 0.11, 0.06, 0, -0.06, 0.0, body, { rx: 0.25 });
  o.box(0.042, 0.2, 0.05, 0, -0.2, 0.03, '#1a1b1e', { rx: 0.2 });
  o.box(0.055, 0.055, len, 0, 0.03, -len / 3, slide);
  o.box(0.05, 0.03, len * 0.8, 0, -0.01, -len / 4, body);
  if (extra) extra(o);
  X.muzzle.set(0, 0.03, -len * 0.85 - 0.04);
}
function rifleVM(o, X, c) {
  armObj(o, 0, -0.08);
  o.box(0.045, 0.12, 0.06, 0, -0.07, 0.02, c.grip || '#1d1e22', { rx: 0.25 });
  o.box(0.06, 0.08, 0.36, 0, 0.0, -0.1, c.body);
  o.box(0.05, 0.06, 0.2, 0, -0.01, 0.17, c.stock || c.body);
  o.box(0.04, 0.16, 0.05, 0, -0.1, -0.12, c.mag || '#1a1b1e', { rx: c.magR || 0.15 });
  o.cyl(0.014, c.barrel || 0.3, 0, 0.02, -0.42, '#2a2c31', { rx: PI / 2, seg: 6 });
  o.box(0.05, 0.05, 0.22, 0, 0.02, -0.33, c.hand || c.body);
  if (c.scope) { o.cyl(0.026, 0.22, 0, 0.085, -0.08, '#1a1b1e', { rx: PI / 2, seg: 8 }); o.cyl(0.03, 0.02, 0, 0.085, -0.19, '#333', { rx: PI / 2, seg: 8 }); }
  if (c.dot) { o.box(0.03, 0.04, 0.05, 0, 0.065, -0.05, '#222'); }
  if (c.sil) o.cyl(0.026, 0.2, 0, 0.02, -0.66, '#2a2c31', { rx: PI / 2, seg: 8 });
  X.muzzle.set(0, 0.02, -(c.sil ? 0.78 : 0.58));
}

// ============================================================
//  KLINGEN
// ============================================================
W({ id: 'schwert', cat: 0, name: 'Ritterschwert', icon: '⚔️', kind: 'melee', power: 3, reach: 2.6, dur: 0.36, cool: 0.14, trail: [0.85, 0.88, 0.95], stabDmg: 48, info: 'Breite Klinge, schneidet alles. ALT = tiefer Stich.',
  base: { s: 1, rx: 0, ry: 0, rz: 0, y: 0 },
  vm(o, sk, X) { armObj(o); o.box(0.038, 0.038, 0.16, 0, 0, -0.04, '#3a2a1a'); o.box(0.2, 0.03, 0.035, 0, 0, -0.13, '#8a8f99'); o.sph(0.028, 0, 0, 0.05, '#8a8f99', { seg: 6 }); o.box(0.016, 0.06, 0.74, 0, 0, -0.52, '#d8dee6', { jit: 0.02 }); o.box(0.006, 0.03, 0.74, 0, 0.0, -0.52, '#a8b0ba'); o.box(0.014, 0.04, 0.08, 0, 0, -0.92, '#d8dee6', { rx: 0.5 }); X.muzzle.set(0, 0, -0.9); },
  alt(d) { if (d) startSwing(null, 'stab', { dur: 0.3 }); } });
W({ id: 'axt', cat: 0, name: 'Axt', icon: '🪓', kind: 'melee', power: 2.5, reach: 2.3, dur: 0.4, cool: 0.14, trail: [0.8, 0.8, 0.82], heavy: 1, knock: 1.3, dirs: [[0.3, -1], [1, -0.4], [-0.4, -1], [-1, -0.3]], info: 'Hackt Köpfe und Glieder ab. ALT = Axt werfen, sie bleibt stecken.',
  base: { s: 1, rx: 0.3, ry: 0, rz: 0, y: -0.02 },
  vm(o, sk, X) { armObj(o); o.cyl(0.02, 0.62, 0, 0, -0.22, '#8a5f34', { rx: PI / 2, seg: 6 }); o.box(0.03, 0.17, 0.1, 0, 0.06, -0.5, '#5d646e', { jit: 0.05 }); o.box(0.032, 0.05, 0.12, 0, 0.15, -0.5, '#c9d0d8'); o.box(0.03, 0.05, 0.06, 0, -0.04, -0.5, '#4a4f57'); X.muzzle.set(0, 0.1, -0.5); },
  alt(d) {
    if (!d || WEP.thrown) return;
    WEP.thrown = 'axt';
    const m = pMesh('axt', o => o.cyl(0.02, 0.6, 0, -0.15, 0, '#8a5f34', { seg: 6 }).box(0.03, 0.1, 0.17, 0, 0.12, 0.06, '#5d646e').box(0.032, 0.12, 0.05, 0, 0.12, 0.15, '#c9d0d8'));
    camVecs(WEP.cam);
    const pr = addProj({ p: WEP.cam.position.clone().addScaledVector(_wf, 0.5).addScaledVector(_wr, 0.15), v: _wf.clone().multiplyScalar(19).addScaledVector(_wu, 1.5), mesh: m, g: 0.6, r: 0.12, life: 4, spin: new V3(-16, 0, 0),
      hit(h, pr) {
        m.rotation.set(0, 0, 0); m.quaternion.setFromUnitVectors(_u, pr.v.clone().normalize()); m.rotateX(-PI / 2);
        const d = dummyOf(h.pc);
        if (d) {
          const wasDead = d.dead, dir = pr.v.clone().normalize();
          if (h.pc.anat >= 2 && Math.random() < 0.6) { const r = cutPiece(h.pc, _ab.crossVectors(dir, _wr).normalize(), h.p, 3, 'axt'); if (r) addVelocity(r.back, dir.clone().multiplyScalar(4)); }
          if (h.pc.alive) { woundAt(h.pc, h.p, dir, 0.08, 'axt', 70); impulseAt(h.pc, h.p, dir.multiplyScalar(30)); }
          stickTo(m, h.pc.alive ? h.pc : null, h.p, 25);
          sfx.squish(h.p, 1.2); hitStop(0.06); shake(0.2); hitMarker(!wasDead && d.dead ? 2 : 0); impactFlash(h.p, '#ff5a4a', 0.4, 0.06);
        } else { stickTo(m, h.pc && h.pc.alive ? h.pc : null, h.p.clone().addScaledVector(h.n, 0.05), 25); sfx.clang(h.p, 1); spawnBlood(h.p, h.n.clone().multiplyScalar(2), 8, 1.5, 1, 2); if (h.pc && h.pc.owner && h.pc.owner.isProp) h.pc.owner.damage(40); }
        pr.keepMesh = true; return true;
      } });
    sfx.whoosh(1); WEP.swing = { t: 0, dur: 0.3, dir: [0, 1], mode: 'throw', hit: true, hitAt: 9 };
    later(0.9, () => { WEP.thrown = null; });
  } });
W({ id: 'wikaxt', cat: 0, name: 'Wikinger-Axt', icon: '🪓', kind: 'melee', power: 3, reach: 2.7, dur: 0.52, cool: 0.18, trail: [0.95, 0.75, 0.55], heavy: 1, knock: 2.2, arc: 1.3, dirs: [[1, -0.5], [-1, -0.4], [0.2, -1]], info: 'Riesige Doppelaxt. Schleudert Dummies weg. ALT = Wirbel-Angriff.',
  base: { s: 0.8, rx: 0.3, ry: -0.1, rz: 0.1, y: -0.06, z: 0.04 },
  vm(o, sk, X) { armObj(o); o.cyl(0.024, 0.85, 0, 0, -0.3, '#5a3a20', { rx: PI / 2, seg: 6 }); for (let i = 0; i < 4; i++) o.cyl(0.027, 0.03, 0, 0, -0.05 - i * 0.05, '#2a1c10', { rx: PI / 2, seg: 6 }); o.box(0.03, 0.26, 0.15, 0, 0.12, -0.68, '#6d747e', { jit: 0.05 }); o.box(0.03, 0.26, 0.15, 0, -0.12, -0.68, '#6d747e', { jit: 0.05 }); o.box(0.034, 0.3, 0.03, 0, 0.12, -0.6, '#c9d0d8'); o.box(0.034, 0.3, 0.03, 0, -0.12, -0.6, '#c9d0d8'); o.box(0.05, 0.08, 0.08, 0, 0, -0.68, '#3a3d44'); X.muzzle.set(0, 0, -0.68); },
  alt(d) { if (d) startSwing([1, 0], 'spin'); } });
W({ id: 'sense', cat: 0, name: 'Sense', icon: '🌙', kind: 'melee', power: 3, reach: 3.3, dur: 0.55, cool: 0.16, trail: [0.7, 0.75, 0.85], arc: 1.45, cone: 1.5, low: 1, dirs: [[1, -0.12], [-1, -0.18]], info: 'Riesige Reichweite, mäht ganze Gruppen um. ALT = Beine abmähen (360°).',
  base: { s: 0.85, rx: 0.15, ry: 0.1, rz: 0.3, y: -0.05 },
  vm(o, sk, X) { armObj(o); o.cyl(0.02, 1.2, 0, 0.1, -0.45, '#6a4a2a', { rx: PI / 2 - 0.15, seg: 6 }); o.box(0.07, 0.03, 0.03, 0, 0.05, -0.25, '#4a3420'); const c = new V3(0, 0.27, -1.0); for (let i = 0; i < 7; i++) { const a = i / 6; o.box(0.012, 0.06 - a * 0.04, 0.12, -0.08 - a * 0.55, 0.27 + Math.sin(a * 1.6) * 0.14, -1.02 + a * 0.08, i % 2 ? '#c9d0d8' : '#b4bcc6', { ry: PI / 2 - a * 0.5 }); } X.muzzle.copy(c); },
  alt(d) { if (d) startSwing([1, 0], 'spin', { dur: 0.7 }); } });
W({ id: 'karambit', cat: 0, name: 'Karambit', icon: '🔪', kind: 'melee', power: 1, reach: 1.7, dur: 0.15, cool: 0.03, trail: [0.9, 0.9, 1], info: 'Gebogene Klinge, sehr schnell. ALT = Dreifach-Kombo.',
  base: { s: 1, rx: 0.2, ry: 0.2, rz: -0.3, y: 0 },
  vm(o, sk, X) { armObj(o); o.box(0.028, 0.035, 0.1, 0, 0, -0.03, '#2a2c31'); o.torus(0.025, 0.25, 0, 0, 0.04, '#8a8f99', { seg: 8, rx: 0, ry: PI / 2 }); for (let i = 0; i < 5; i++) { const a = i / 4; o.box(0.008, 0.03 - a * 0.015, 0.05, 0, Math.sin(a * 1.8) * 0.07, -0.09 - a * 0.1, '#d8dee6', { rx: -a * 1.1 }); } X.muzzle.set(0, 0.06, -0.2); },
  alt(d) { if (d && !WEP.combo) WEP.combo = 3; },
  upd() { if (WEP.combo > 0 && !WEP.swing && WEP.cool <= 0) { const dirs = [[1, -0.3], [-1, 0.2], [0.2, -1]]; startSwing(dirs[3 - WEP.combo]); WEP.combo--; } } });
W({ id: 'butterfly', cat: 0, name: 'Butterfly-Messer', icon: '🦋', kind: 'melee', power: 1, reach: 1.8, dur: 0.17, cool: 0.04, trail: [0.9, 0.95, 1], info: 'ALT = Trick: Nach dem Herumwirbeln schneidet der nächste Hieb alles.',
  base: { s: 1, rx: 0.1, ry: 0.15, rz: 0, y: 0 },
  vm(o, sk, X) { armObj(o); o.box(0.024, 0.032, 0.12, 0.012, 0, -0.05, '#3a6ad8'); o.box(0.009, 0.035, 0.17, 0, 0.004, -0.2, '#d8dee6'); o.box(0.007, 0.025, 0.04, 0, 0.012, -0.3, '#d8dee6', { rx: 0.5 }); X.spin = { obj: new Obj().box(0.024, 0.032, 0.12, -0.012, 0, -0.05, '#3a6ad8').cyl(0.008, 0.06, 0, 0, -0.1, '#c9d0d8', { rz: PI / 2, seg: 5 }), pivot: new V3(0, 0, -0.11), axis: 'x' }; X.muzzle.set(0, 0, -0.3); },
  alt(d) { if (d && !WEP.trick) { WEP.trick = 0.6; sfx.click(); setTimeout(() => sfx.click(), 150); setTimeout(() => sfx.click(), 300); } },
  upd(dt) { if (WEP.trick > 0) { WEP.trick -= dt; WEP.spinV = 26; if (WEP.trick <= 0) { WEP.crit = 1; WEP.spinV = 0; WEP.vm.userData.spin.rotation.x = 0; pop('BEREIT!', 's'); } } },
  onSwing(s, cam) { if (s.mode === 'slash' && WEP.crit) { WEP.crit = 0; doSlash(cam, this, s.dir, { power: 3 }); return true; } return false; } });
const SABERCOL = { std: ['#36f3ff', [0.3, 0.9, 1]], rot: ['#ff3a3a', [1, 0.25, 0.2]], gruen: ['#4aff5a', [0.3, 1, 0.35]], lila: ['#c25aff', [0.75, 0.35, 1]] };
W({ id: 'saber', cat: 0, name: 'Laserschwert', icon: '🔆', kind: 'melee', power: 4, reach: 2.7, dur: 0.26, cool: 0.08, burn: true, trail: [0.3, 0.9, 1], info: 'Schneidet ALLES – auch den Rumpf. Wunden verschmoren. ALT = werfen, kommt zurück.',
  base: { s: 1, rx: 0, ry: 0, rz: 0, y: 0 },
  vm(o, sk, X) { const c = (SABERCOL[sk] || SABERCOL.std); armObj(o); o.cyl(0.03, 0.26, 0, 0, -0.05, '#9aa3ad', { rx: PI / 2, seg: 8 }); o.box(0.016, 0.03, 0.05, 0.03, 0, -0.04, '#2a2c31'); for (let i = 0; i < 4; i++) o.cyl(0.033, 0.012, 0, 0, 0.03 - i * 0.04, '#1d1e22', { rx: PI / 2, seg: 8 }); o.cyl(0.036, 0.03, 0, 0, -0.18, '#5d646e', { rx: PI / 2, seg: 8 }); X.glow = new Obj().cyl(0.017, 0.92, 0, 0, -0.66, c[0], { rx: PI / 2, seg: 6 }).cyl(0.009, 0.92, 0, 0, -0.66, '#ffffff', { rx: PI / 2, seg: 5 }); X.muzzle.set(0, 0, -1.0); },
  equip() { const c = (SABERCOL[WEP.skins.saber] || SABERCOL.std); this.trail = c[1]; sfx.saberOn(); },
  upd(dt) { loopSet('saber', WEP.thrown === 'saber' ? 0 : WEP.swing ? 0.3 : 0.1); if (WEP.vm.userData.glow) WEP.vm.userData.glow.visible = WEP.thrown !== 'saber'; },
  unequip() { loopSet('saber', 0); },
  alt(d) {
    if (!d || WEP.thrown) return;
    WEP.thrown = 'saber';
    const c = (SABERCOL[WEP.skins.saber] || SABERCOL.std);
    const m = pMesh('saberT' + (WEP.skins.saber || 'std'), o => o.cyl(0.022, 0.9, 0, 0.5, 0, c[0], { seg: 6 }).cyl(0.03, 0.25, 0, -0.08, 0, '#9aa3ad', { seg: 8 }), true);
    throwBlade(WEP.cam, { id: 'saber', mesh: m, speed: 18, ret: true, outT: 0.8, cut: 4, burn: true, pierce: true, spin: new V3(0, 0, 22), r: 0.45, g: 0, caught: () => { WEP.thrown = null; } });
  } });

// ============================================================
//  WUCHT
// ============================================================
W({ id: 'baseball', cat: 1, name: 'Baseballschläger', icon: '🏏', kind: 'blunt', reach: 2.4, dur: 0.42, cool: 0.15, knock: 1.5, trail: [0.6, 0.5, 0.4], info: 'Home-Run! Schleudert Dummies durch die Halle. ALT halten = Kraftschlag.',
  base: { s: 0.85, rx: 0.3, ry: -0.08, rz: 0.1, y: -0.05, z: 0.04 },
  vm(o, sk, X) { armObj(o); o.cyl(0.022, 0.25, 0, 0, -0.05, '#1d1e22', { rx: PI / 2, seg: 7 }); o.cyl(0.045, 0.6, 0, 0, -0.45, '#c8a070', { rx: PI / 2, seg: 8, rt: 1.6 }); o.cyl(0.03, 0.025, 0, 0, 0.08, '#1d1e22', { rx: PI / 2, seg: 7 }); if (sk === 'nagel') for (let i = 0; i < 8; i++) { const a = i * 2.3; o.box(0.006, 0.006, 0.09, Math.cos(a) * 0.05, Math.sin(a) * 0.05, -0.55 - (i % 4) * 0.06, '#9aa3ad', { rx: PI / 2, rz: a }); } X.muzzle.set(0, 0, -0.65); },
  alt(d) {
    if (d) { WEP.charge2 = 0.001; return; }
    if (WEP.charge2 > 0) { const k = Math.min(1, WEP.charge2 / 1); WEP.charge2 = 0; WEP.power = 1 + k * 2; startSwing([1, -0.2]); }
  },
  upd(dt) { if (WEP.charge2 > 0) WEP.charge2 += dt; },
  blunt(pc, c, J) {
    const d = pc.owner, pw = WEP.power || 1; WEP.power = 1;
    const nails = WEP.skins.baseball === 'nagel';
    if (d && d.isDummy) {
      const homer = pw > 2.2 || Math.random() < 0.25;
      if (pc.anat === 2 && (nails || Math.random() < 0.35 * pw)) { explodePiece(pc, _wf, 'baseball', 1.2); }
      else { woundAt(pc, c, _wf, 0.09, 'baseball', 30 * pw); if (pc.alive && pc.anat >= 3 && Math.random() < 0.2 * pw) dismember(pc); }
      const k = homer ? 1.8 * pw : 0.9;
      for (const q of d.pieces) if (q.alive && q.group === pc.group) addVelocity(q, J.clone().multiplyScalar(k * (q === pc ? 1 : 0.7)));
      if (!d.dead) d.setDown(RR(2.5, 3.5));
      if (homer) { pop('HOME RUN!', 'y'); slowMo(0.35, 0.3); gameEvent('homerun', { d }); }
      if (nails && pc.alive) { bloodify(pc, w2l(pc, c, _aa), 0.15, 1); spawnBlood(c, _wf.clone().multiplyScalar(2), 14, 1.5, 1, 0); }
      sfx.crack(c); sfx.thud(c, 1.5);
    } else if (d && d.isProp) { addVelocity(pc, J.clone().multiplyScalar(1.5)); d.damage(60); sfx.thud(c, 1.4); }
  } });
W({ id: 'stock', cat: 1, name: 'Schlagstock', icon: '🦯', kind: 'blunt', reach: 2.0, dur: 0.24, cool: 0.06, knock: 0.7, trail: [0.4, 0.4, 0.45], info: 'Schnelle Schläge, Dummies taumeln. ALT = Elektroschock.',
  base: { s: 1, rx: 0.25, ry: 0, rz: 0.05, y: -0.02 },
  vm(o, sk, X) { armObj(o); o.cyl(0.024, 0.2, 0, 0, -0.03, '#1d1e22', { rx: PI / 2, seg: 7 }); o.cyl(0.016, 0.36, 0, 0, -0.3, '#3a3d44', { rx: PI / 2, seg: 6 }); o.cyl(0.012, 0.16, 0, 0, -0.55, '#5d646e', { rx: PI / 2, seg: 6 }); X.glow = new Obj().sph(0.02, 0, 0, -0.64, '#8fd8ff', { seg: 5 }); X.muzzle.set(0, 0, -0.64); },
  alt(d) { if (d) startSwing(null, 'stab', { dur: 0.25 }); },
  onSwing(s, cam) {
    if (s.mode !== 'stab') return false;
    const h = aimHit(cam, 2.2);
    if (h && dummyOf(h.pc)) { shockDummy(h.pc.owner, 2); boltLine(muzzleWorld(cam, _aa), h.p); sfx.zap(h.p, 0); hitMarker(0); shake(0.15); }
    else { sfx.zap(cam.position, 0); }
    return true;
  },
  blunt(pc, c, J) {
    const d = pc.owner;
    if (d && d.isDummy) { woundAt(pc, c, _wf, 0.06, 'stock', 18); if (pc.alive) { impulseAt(pc, c, _wf.clone().multiplyScalar(pc.mass * 3)); d.hitReact(pc, _wf, 2); } if (pc.anat === 2 && Math.random() < 0.1) explodePiece(pc, _wf, 'stock', 0.8); sfx.thud(c, 1); sfx.crack(c); }
    else if (d && d.isProp) { d.damage(20); impulseAt(pc, c, J); sfx.thud(c); }
  } });
W({ id: 'schild', cat: 1, name: 'Wurfschild', icon: '🛡️', kind: 'blunt', reach: 1.9, dur: 0.3, cool: 0.2, knock: 1.2, info: 'Klick = werfen: prallt von Dummy zu Dummy und kommt zurück. ALT = Schildstoß.',
  base: { s: 1, rx: 0, ry: 0.3, rz: 0, y: -0.02, z: 0.04 },
  vm(o, sk, X) { armObj(o, 0, -0.02); const s = new Obj(); s.cyl(0.24, 0.03, 0, 0, 0, '#c9d0d8', { seg: 16, rx: PI / 2 }); s.cyl(0.19, 0.035, 0, 0, 0, '#d8202a', { seg: 16, rx: PI / 2 }); s.cyl(0.13, 0.04, 0, 0, 0, '#111', { seg: 16, rx: PI / 2 }); s.cyl(0.07, 0.045, 0, 0, 0, '#ffd21f', { seg: 16, rx: PI / 2 }); if (!WEP.thrown) o.put(s, 0.04, 0.02, -0.12, 0.6); X.muzzle.set(0, 0, -0.2); },
  press(d) {
    WEP.held = d;
    if (!d || WEP.thrown) return;
    WEP.thrown = 'schild'; selectWeapon(WEP.cur, true);
    const m = pMesh('schildT', o => o.cyl(0.24, 0.03, 0, 0, 0, '#c9d0d8', { seg: 16 }).cyl(0.19, 0.035, 0, 0, 0, '#d8202a', { seg: 16 }).cyl(0.13, 0.04, 0, 0, 0, '#111', { seg: 16 }).cyl(0.07, 0.045, 0, 0, 0, '#ffd21f', { seg: 16 }));
    throwBlade(WEP.cam, { id: 'schild', mesh: m, speed: 22, ret: true, outT: 1.2, cut: 0, dmg: 35, bounce: 3, spin: new V3(0, 25, 0), r: 0.3, g: 0, caught: () => { WEP.thrown = null; if (WEAPONS[WEP.cur].id === 'schild') selectWeapon(WEP.cur, true); } });
  },
  alt(d) { if (!d) return; camVecs(WEP.cam); piecesInCone(WEP.cam, 2.6, 0.6, (pc, c) => { addVelocity(pc, _wf.clone().multiplyScalar(9).add(_aa.set(0, 2, 0))); const dd = dummyOf(pc); if (dd && !dd.dead) dd.setDown(2); }); WEP.swing = { t: 0, dur: 0.3, dir: [0, 0], mode: 'stab', hit: true, hitAt: 9 }; sfx.thud(WEP.cam.position, 1); shake(0.2); } });

// ============================================================
//  PISTOLEN
// ============================================================
W(SEMI({ id: 'falke', cat: 2, name: 'Wüstenfalke .50', icon: '🦅', kind: 'gun', rate: 3.5, mag: 7, reload: 1.7, dmg: 70, spread: 0.008, big: 0.75, pierce: 2, shell: 1.4, recoil: 0.035, kickV: 1.2, shakeA: 0.3, push: 2.5, snd: 2, info: 'Riesen-Pistole. Reißt Arme und Beine ab, Köpfe platzen.',
  base: { s: 0.9, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.05 },
  vm(o, sk, X) { const g = sk === 'gold' ? '#d8a830' : '#8a8f99'; pistolVM(o, '#2a2c31', g, 0.3, X, (o) => { o.box(0.02, 0.025, 0.24, 0, 0.065, -0.11, g); o.box(0.06, 0.06, 0.06, 0, 0.03, -0.27, g); }); } }));
W(SEMI({ id: 'leise', cat: 2, name: 'Schalldämpfer-Pistole', icon: '🤫', kind: 'gun', rate: 6, mag: 15, reload: 1.3, dmg: 34, spread: 0.004, quiet: true, shell: 0.9, recoil: 0.008, info: 'Leise und präzise. Kopftreffer = sofort tot.',
  base: { s: 0.82, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.06 },
  vm(o, sk, X) { pistolVM(o, '#25272c', '#3a3d44', 0.22, X, (o) => o.cyl(0.024, 0.2, 0, 0.03, -0.3, '#1d1e22', { rx: PI / 2, seg: 8 })); X.muzzle.set(0, 0.03, -0.42); } }));
W({ id: 'taser', cat: 2, name: 'Taser', icon: '⚡', kind: 'special', info: 'Halten = Strom! Dummies zucken, rauchen, verkohlen. Lange halten = Feuer.',
  base: { s: 0.85, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.05 },
  vm(o, sk, X) { armObj(o, 0, -0.07); o.box(0.05, 0.11, 0.06, 0, -0.06, 0, '#1d1e22', { rx: 0.25 }); o.box(0.06, 0.07, 0.2, 0, 0.02, -0.08, '#f0c21c', { jit: 0.04 }); o.box(0.062, 0.02, 0.2, 0, 0.06, -0.08, '#1d1e22'); o.box(0.05, 0.05, 0.04, 0, 0.02, -0.2, '#2a2c31'); X.glow = new Obj().box(0.01, 0.01, 0.01, 0.015, 0.03, -0.225, '#8fd8ff').box(0.01, 0.01, 0.01, -0.015, 0.01, -0.225, '#8fd8ff'); X.muzzle.set(0, 0.02, -0.23); },
  press(d) { WEP.held = d; if (!d) { WEP.tase = null; ROPE.on = false; return; } const h = aimHit(WEP.cam, 10); if (h && dummyOf(h.pc)) { updateFrame(h.pc); WEP.tase = { pc: h.pc, l: w2l(h.pc, h.p, new V3()), t: 0 }; sfx.zap(h.p, 0); hitMarker(0); } else { sfx.zap(WEP.cam.position, 1); WEP.kick = 0.6; } },
  upd(dt, cam) {
    const T2 = WEP.tase;
    if (!T2) { ROPE.on = false; return; }
    if (!T2.pc.alive) { WEP.tase = null; ROPE.on = false; return; }
    T2.t += dt;
    const d = T2.pc.owner;
    shockDummy(d, 0.3);
    if (T2.t > 3 && Math.random() < dt * 2) ignite(T2.pc, 3);
    if (T2.t > 1.5 && !d.dead) d.hurt(dt * 10, 'strom');
    ROPE.on = true; ROPE.col = '#9fe0ff'; ROPE.jag = 0.03; muzzleWorld(cam, ROPE.a); l2w(T2.pc, T2.l, ROPE.b);
    WEP.kick = 0.15 + Math.random() * 0.1;
  },
  unequip() { WEP.tase = null; ROPE.on = false; } });

// ============================================================
//  GEWEHRE
// ============================================================
W({ id: 'k47', cat: 3, name: 'Sturmgewehr K-47', icon: '🔫', kind: 'gun', rate: 10, mag: 30, reload: 2, dmg: 26, spread: 0.028, big: 0.15, shell: 1.1, recoil: 0.009, kickV: 0.4, info: 'Viel Wumms, viel Streuung. Durchlöchert alles.',
  base: { s: 0.9, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.04 },
  vm(o, sk, X) { rifleVM(o, X, { body: '#3a3d44', stock: '#8a5530', hand: '#8a5530', mag: '#3a3d44', magR: 0.45, grip: '#5a3a20' }); } });
W({ id: 'k4', cat: 3, name: 'Karabiner K4', icon: '🎯', kind: 'gun', rate: 13, mag: 30, reload: 1.8, dmg: 21, spread: 0.016, big: 0.1, shell: 1, recoil: 0.006, info: 'Präzise und schnell. ALT = Zielen mit Rotpunkt.',
  base: { s: 0.9, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.04 },
  vm(o, sk, X) { rifleVM(o, X, { body: sk === 'wueste' ? '#b8a070' : '#2a2c31', stock: '#1d1e22', mag: '#2a2c31', dot: 1 }); },
  alt(d) { WEP.zoom = d ? 1.6 : 1; } });
W({ id: 'leiseg', cat: 3, name: 'Schalldämpfer-Gewehr', icon: '🤫', kind: 'gun', rate: 11, mag: 30, reload: 1.9, dmg: 21, spread: 0.017, quiet: true, shell: 1, recoil: 0.005, info: 'Leises Sturmgewehr. Die anderen Dummies merken nichts. ALT = Zielen.',
  base: { s: 0.88, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.02 },
  vm(o, sk, X) { rifleVM(o, X, { body: '#3a4030', stock: '#2a2c31', mag: '#2a2c31', sil: 1, dot: 1 }); },
  alt(d) { WEP.zoom = d ? 1.5 : 1; } });
W(SEMI({ id: 'sniper', cat: 3, name: 'Scharfschützengewehr', icon: '🔭', kind: 'gun', rate: 0.9, mag: 5, reload: 2.4, dmg: 300, spread: 0.0015, big: 1, pierce: 5, shell: 1.6, recoil: 0.05, kickV: 1.4, shakeA: 0.35, push: 4, snd: 2, tracerCol: [1, 1, 0.8], info: 'Durchschlägt mehrere Dummies. ALT = Zielfernrohr (4-fach).',
  base: { s: 0.85, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: 0.02 },
  vm(o, sk, X) { rifleVM(o, X, { body: '#4a5a3a', stock: '#4a5a3a', hand: '#4a5a3a', mag: '#1d1e22', barrel: 0.5, scope: 1 }); o.cyl(0.012, 0.2, 0, 0.02, -0.65, '#2a2c31', { rx: PI / 2, seg: 6 }); X.muzzle.set(0, 0.02, -0.78); },
  alt(d) { if (d) { WEP.zoom = WEP.zoom > 1 ? 1 : 4; sfx.click(); } },
  vmAnim(dt, S) { if (WEP.bolt > 0) { WEP.bolt -= dt; const k = Math.sin((1 - WEP.bolt / 0.6) * PI); S.rotation.z = -k * 0.4; S.position.y -= k * 0.04; } } }));

// ============================================================
//  SCHWER
// ============================================================
W({ id: 'minigun', cat: 4, name: 'Minigun', icon: '🌀', kind: 'gun', rate: 32, mag: 300, reload: 3, dmg: 15, spread: 0.04, big: 0.2, shell: 1, recoil: 0.004, kickV: 0.12, shakeA: 0.05, push: 1.5, info: 'Halten: Läufe drehen hoch, dann Kugelhagel. ALT = nur drehen.',
  base: { s: 0.9, rx: 0, ry: 0.05, rz: 0, y: -0.02, z: 0.02 },
  vm(o, sk, X) { armObj(o, 0, -0.08); o.box(0.12, 0.13, 0.25, 0, -0.02, 0.02, '#3a3d44', { jit: 0.04 }); o.box(0.04, 0.12, 0.05, 0, -0.12, 0.05, '#1d1e22', { rx: 0.2 }); o.box(0.08, 0.1, 0.12, 0.09, -0.05, 0.05, '#4a5030'); o.cyl(0.07, 0.04, 0, 0, -0.14, '#2a2c31', { rx: PI / 2, seg: 10 }); const s = new Obj(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; s.cyl(0.013, 0.48, Math.cos(a) * 0.045, Math.sin(a) * 0.045, -0.38, '#2a2c31', { rx: PI / 2, seg: 5 }); } s.cyl(0.065, 0.025, 0, 0, -0.5, '#5d646e', { rx: PI / 2, seg: 10 }); s.cyl(0.065, 0.025, 0, 0, -0.3, '#5d646e', { rx: PI / 2, seg: 10 }); X.spin = { obj: s, pivot: new V3(0, 0, 0), axis: 'z' }; X.muzzle.set(0, 0, -0.64); },
  press(d) { WEP.held = d; },
  alt(d) { WEP.altHeld = d; },
  upd(dt, cam, player) {
    const want = WEP.held || WEP.altHeld;
    WEP.spinUp = clamp((WEP.spinUp || 0) + (want ? dt / 0.55 : -dt / 1.2), 0, 1);
    WEP.spinV = WEP.spinUp * 45;
    loopSet('minigun', WEP.spinUp * 0.35);
    PLAYER.slowMul = want ? 0.55 : 1;
    if (WEP.held && WEP.spinUp >= 1 && WEP.reloadT <= 0) {
      WEP.fireAcc += dt * this.rate;
      while (WEP.fireAcc >= 1) { WEP.fireAcc -= 1; if (!player.opt.infAmmo && WEP.ammo.minigun <= 0) { reload(); break; } if (!player.opt.infAmmo) WEP.ammo.minigun--; fireBullet(cam, this); }
    } else WEP.fireAcc = Math.min(WEP.fireAcc, 1);
  },
  unequip() { loopSet('minigun', 0); PLAYER.slowMul = 1; WEP.spinUp = 0; } });
W({ id: 'gwerfer', cat: 4, name: 'Granatwerfer', icon: '💥', kind: 'special', mag: 6, reload: 2.2, info: 'Granaten explodieren beim Aufprall. ALT = Abpraller mit Zünder.',
  base: { s: 0.9, rx: 0, ry: 0.04, rz: 0, y: -0.01 },
  vm(o, sk, X) { armObj(o, 0, -0.08); o.box(0.045, 0.12, 0.06, 0, -0.07, 0.02, '#1d1e22', { rx: 0.25 }); o.cyl(0.1, 0.16, 0, 0.0, -0.1, '#3a4030', { rx: PI / 2, seg: 6 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; o.cyl(0.03, 0.17, Math.cos(a) * 0.06, Math.sin(a) * 0.06, -0.1, '#1d1e22', { rx: PI / 2, seg: 6 }); } o.cyl(0.045, 0.32, 0, 0.0, -0.33, '#2a2c31', { rx: PI / 2, seg: 8 }); o.box(0.05, 0.06, 0.18, 0, -0.01, 0.12, '#3a4030'); X.muzzle.set(0, 0, -0.5); },
  press(d, dir, bounce) {
    WEP.held = d; if (!d || WEP.reloadT > 0 || WEP.cool > 0) return;
    if (!PLAYER.opt.infAmmo && WEP.ammo.gwerfer <= 0) { reload(); return; }
    if (!PLAYER.opt.infAmmo) WEP.ammo.gwerfer--;
    WEP.cool = 0.5; WEP.kick = 1; shake(0.15); gameEvent('recoil', { a: 0.02 });
    camVecs(WEP.cam);
    const m = pMesh('gl', o => o.cyl(0.035, 0.09, 0, 0, 0, '#5a6a3a', { seg: 7, rx: PI / 2 }).sph(0.035, 0, 0, -0.045, '#d8a830', { seg: 6 }));
    sfx.thump(WEP.cam.position);
    addProj({ p: muzzleWorld(WEP.cam, new V3()), v: _wf.clone().multiplyScalar(24).addScaledVector(_wu, 2.2), mesh: m, g: 1, r: 0.05, life: bounce ? 1.6 : 6, face: true, fuse: bounce,
      hit(h, pr) { if (pr.fuse && h.pc == null) { pr.v.reflect(h.n).multiplyScalar(0.5); sfx.clang(h.p, 0.4); return false; } explosion(h.p.clone().addScaledVector(h.n, 0.15), 4.5, 20, 'gwerfer'); return true; },
      expire(pr) { explosion(pr.p.clone(), 4.5, 20, 'gwerfer'); } });
  },
  alt(d) { if (d) this.press(true, null, true); } });
W({ id: 'rpg', cat: 4, name: 'Raketenwerfer', icon: '🚀', kind: 'special', mag: 1, reload: 2.2, info: 'Riesen-Explosion. ALT halten = Rakete mit dem Fadenkreuz lenken.',
  base: { s: 0.9, rx: 0, ry: 0.04, rz: 0, y: 0.03, z: 0.08 },
  vm(o, sk, X) { armObj(o, 0, -0.1); o.box(0.045, 0.12, 0.06, 0, -0.09, 0.0, '#1d1e22', { rx: 0.2 }); o.cyl(0.07, 0.9, 0, 0.03, -0.1, '#4a5a3a', { rx: PI / 2, seg: 10 }); o.cyl(0.085, 0.08, 0, 0.03, 0.33, '#3a4030', { rx: PI / 2, seg: 10, rt: 1.3 }); o.box(0.03, 0.06, 0.06, 0.07, 0.08, -0.15, '#1d1e22'); if (WEP.ammo && WEP.ammo.rpg > 0 && WEP.reloadT <= 0) { o.cone(0.06, 0.16, 0, 0.03, -0.62, '#7a8a5a', { rx: -PI / 2, seg: 8 }); o.cyl(0.06, 0.05, 0, 0.03, -0.53, '#d8202a', { rx: PI / 2, seg: 8 }); } X.muzzle.set(0, 0.03, -0.6); },
  press(d) {
    WEP.held = d; if (!d || WEP.reloadT > 0) return;
    if (!PLAYER.opt.infAmmo && WEP.ammo.rpg <= 0) { reload(); return; }
    if (WEP.cool > 0) return;
    if (!PLAYER.opt.infAmmo) WEP.ammo.rpg--;
    WEP.cool = 0.9; WEP.kick = 1.4; shake(0.3); gameEvent('recoil', { a: 0.03 });
    camVecs(WEP.cam);
    const m = pMesh('rocket', o => o.cyl(0.05, 0.36, 0, 0, 0, '#7a8a5a', { seg: 8, rx: PI / 2 }).cone(0.05, 0.14, 0, 0, 0.25, '#7a8a5a', { seg: 8, rx: PI / 2 }).box(0.16, 0.01, 0.06, 0, 0, -0.15, '#3a4030').box(0.01, 0.16, 0.06, 0, 0, -0.15, '#3a4030'));
    sfx.rocket(WEP.cam.position);
    for (let i = 0; i < 10; i++) spawnSmoke(_aa.copy(WEP.cam.position).addScaledVector(_wf, -0.5), 1, 0.8, 0.5, 0.4);
    const mz0 = muzzleWorld(WEP.cam, new V3());
    addProj({ p: mz0, v: aimVel(WEP.cam, mz0, 16), mesh: m, g: 0, r: 0.06, life: 6, face: true,
      upd(pr, dt) {
        const sp = Math.min(38, pr.v.length() + dt * 40);
        if (WEP.altHeld && WEAPONS[WEP.cur].id === 'rpg') { camVecs(WEP.cam); const h = raycastAll(WEP.cam.position, _wf, 80, { skip: () => true }); const tgt = h ? h.p : WEP.cam.position.clone().addScaledVector(_wf, 80); pr.v.lerp(tgt.sub(pr.p).normalize().multiplyScalar(sp), Math.min(1, dt * 5)); }
        pr.v.setLength(sp);
        spawnSmoke(pr.p, 1, 0.6, 0.6, 0.15); spawnFire(pr.p, pr.v.clone().multiplyScalar(-0.15), 1, 0.7, 0.15, 1);
      },
      hit(h) { explosion(h.p.clone().addScaledVector(h.n, 0.2), 6.5, 32, 'rpg'); shake(0.7); return true; },
      expire(pr) { explosion(pr.p.clone(), 6.5, 32, 'rpg'); } });
    selectWeapon(WEP.cur, true);
  },
  alt(d) { WEP.altHeld = d; },
  reloadFn() { if (WEP.reloadT > 0 || WEP.ammo.rpg >= 1) return; WEP.reloadT = this.reload; sfx.reload(); setTimeout(() => { if (WEAPONS[WEP.cur].id === 'rpg') selectWeapon(WEP.cur, true); }, this.reload * 1000 + 30); } });
W({ id: 'lasergun', cat: 4, name: 'Lasergewehr', icon: '🔴', kind: 'special', info: 'Dauerstrahl. Über Dummies ziehen = zerschneiden! Bleibt er stehen, brennt es.',
  base: { s: 0.9, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.03 },
  vm(o, sk, X) { armObj(o, 0, -0.08); o.box(0.045, 0.12, 0.06, 0, -0.07, 0.02, '#1d1e22', { rx: 0.25 }); o.box(0.08, 0.09, 0.36, 0, 0.0, -0.1, '#e8eaee', { jit: 0.03 }); o.box(0.082, 0.02, 0.3, 0, 0.05, -0.1, '#2a2c31'); o.cyl(0.03, 0.18, 0, 0.0, -0.36, '#5d646e', { rx: PI / 2, seg: 8 }); o.box(0.04, 0.12, 0.05, 0, -0.08, -0.12, '#2a2c31', { rx: 0.15 }); X.glow = new Obj().box(0.084, 0.012, 0.22, 0, 0.0, -0.1, '#ff3a3a').sph(0.022, 0, 0, -0.45, '#ff6a6a', { seg: 6 }); X.muzzle.set(0, 0, -0.46); },
  press(d) { WEP.held = d; },
  upd(dt, cam) {
    const B = WEP.lbeam || (WEP.lbeam = makeBeam());
    const on = WEP.held && !(WEP.heat >= 1);
    WEP.heat = clamp((WEP.heat || 0) + (on ? dt / 5 : -dt / 2), 0, 1);
    if (WEP.heat >= 1 && !WEP.over) { WEP.over = true; sfx.hiss(cam.position); pop('ÜBERHITZT!', 's'); }
    if (WEP.over && WEP.heat < 0.35) WEP.over = false;
    const fire = WEP.held && !WEP.over;
    B.visible = fire; loopSet('laser', fire ? 0.3 : 0);
    if (!fire) { WEP.lprev = null; return; }
    camVecs(cam);
    const a = muzzleWorld(cam, new V3());
    const h = raycastAll(cam.position, _wf, 60);
    const b = h ? h.p : cam.position.clone().addScaledVector(_wf, 60);
    setBeam(B, a, b, 0.018 + Math.random() * 0.008);
    WEP.kick = 0.1 + Math.random() * 0.05;
    if (h) {
      spawnBlood(h.p, h.n.clone().multiplyScalar(1.5), 2, 1.2, 1, 2); impactFlash(h.p, '#ff4a3a', 0.35, 0.05);
      const d = dummyOf(h.pc);
      if (d) {
        const prev = WEP.lprev; const now = _wf.clone();
        if (prev && prev.angleTo(now) > 0.004 && (!h.pc.lcut || PHYS.time - h.pc.lcut > 0.12)) {
          const n = new V3().crossVectors(prev, now).normalize();
          h.pc.lcut = PHYS.time;
          const wasDead = d.dead;
          const r = cutPiece(h.pc, n, cam.position, 4, 'laser', true);
          if (r) { hitMarker(!wasDead && d.dead ? 2 : 0); for (const q of [r.front, r.back]) q.char = Math.min(1, q.char + 0.3); }
        } else { h.pc.char = Math.min(1, h.pc.char + dt * 0.8); d.dirty = true; if (!d.dead) d.hurt(dt * 25, 'laser'); if (Math.random() < dt * 1.5) ignite(h.pc, 3); if (Math.random() < dt * 8) spawnSmoke(h.p, 1, 0.3, 0.3, 0.5); }
      } else if (h.pc && h.pc.owner && h.pc.owner.isProp) { if (Math.random() < dt * 2) h.pc.owner.onIgnite(); }
      else if (Math.random() < dt * 20) addDecal(h.p, h.n, RR(0.06, 0.12), 1);
      WEP.lprev = _wf.clone();
    } else WEP.lprev = _wf.clone();
  },
  unequip() { if (WEP.lbeam) WEP.lbeam.visible = false; loopSet('laser', 0); } });
function makeBeam() {
  const g = new T.Group();
  const outer = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 6, 1, true), new T.MeshBasicMaterial({ color: '#ff3a2a', transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  const inner = new T.Mesh(new T.CylinderGeometry(0.4, 0.4, 1, 5, 1, true), new T.MeshBasicMaterial({ color: '#ffffff', fog: false }));
  g.add(outer); g.add(inner); g.visible = false; WEP.scene.add(g); g.frustumCulled = false; outer.frustumCulled = false; inner.frustumCulled = false;
  return g;
}
function setBeam(B, a, b, w) { const d = _ab.subVectors(b, a); const len = d.length(); B.position.copy(a).addScaledVector(d, 0.5); B.quaternion.setFromUnitVectors(_u, d.normalize()); B.scale.set(w, len, w); }

// ============================================================
//  WERFEN
// ============================================================
W({ id: 'c4', cat: 5, name: 'C4', icon: '🧨', kind: 'special', info: 'Klick = Sprengsatz werfen, er klebt überall (auch an Dummies). ALT = alle zünden!',
  base: { s: 1, rx: 0.2, ry: 0.3, rz: 0, y: -0.02 },
  vm(o, sk, X) { armObj(o); o.box(0.12, 0.06, 0.09, 0, 0.02, -0.06, '#d8c9a0', { jit: 0.04 }); o.box(0.122, 0.062, 0.015, 0, 0.02, -0.06, '#1d1e22'); o.box(0.05, 0.03, 0.04, 0, 0.06, -0.06, '#2a2c31'); X.glow = new Obj().box(0.012, 0.012, 0.012, 0.015, 0.08, -0.06, '#ff2a2a'); X.muzzle.set(0, 0, -0.1); },
  press(d) {
    WEP.held = d; if (!d) return;
    const list = STUCK.filter(s => s.c4).concat(PROJ.filter(p => p.c4));
    if (list.length >= 8) { pop('Max. 8 C4 – ALT zum Zünden', 's'); return; }
    camVecs(WEP.cam);
    const m = pMesh('c4', o => o.box(0.12, 0.06, 0.09, 0, 0, 0, '#d8c9a0').box(0.122, 0.062, 0.015, 0, 0, 0, '#1d1e22').box(0.02, 0.02, 0.02, 0.03, 0.035, 0, '#ff2a2a'));
    addProj({ p: WEP.cam.position.clone().addScaledVector(_wf, 0.5), v: _wf.clone().multiplyScalar(13).addScaledVector(_wu, 2), mesh: m, g: 1, r: 0.07, life: 30, spin: new V3(6, 4, 0), c4: 1,
      hit(h, pr) {
        m.quaternion.setFromUnitVectors(_u, h.n);
        stickTo(m, h.pc && h.pc.alive ? h.pc : null, h.p.clone().addScaledVector(h.n, 0.03), 120, { c4: 1, keep: false, blink: 0, upd(s, dt) { s.blink += dt; if (s.blink > 0.6) { s.blink = 0; impactFlash(s.mesh.position, '#ff2a2a', 0.15, 0.08); sfx.beep(s.mesh.position); } } });
        sfx.squish(h.p, 0.4); sfx.click(); return true;
      } });
    WEP.swing = { t: 0, dur: 0.3, dir: [0, 1], mode: 'throw', hit: true, hitAt: 9 }; sfx.whoosh();
  },
  alt(d) {
    if (!d) return;
    sfx.click(); WEP.kick = 0.8;
    const list = STUCK.filter(s => s.c4 && !s.dead);
    const flying = PROJ.filter(p => p.c4 && !p.dead);
    let i = 0;
    for (const s of list) { const p = s.mesh.position.clone(); s.dead = true; later(0.06 + i++ * 0.09, () => explosion(p, 5.5, 26, 'c4')); }
    for (const pr of flying) { const p = pr.p.clone(); killProj(pr); later(0.06 + i++ * 0.09, () => explosion(p, 5.5, 26, 'c4')); }
    if (!i) sfx.empty();
  } });
const PYROCOL = ['#ff3a6a', '#3affb0', '#ffd23a', '#3a8aff', '#ff8a2a', '#c25aff'];
W({ id: 'pyro', cat: 5, name: 'Pyrotechnik', icon: '🎆', kind: 'special', info: 'Klick = Rakete: bleibt in Dummies stecken und nimmt sie mit! ALT = Böller.',
  base: { s: 1, rx: 0.1, ry: 0.2, rz: 0, y: -0.02 },
  vm(o, sk, X) { armObj(o); o.cyl(0.03, 0.22, 0, 0.05, -0.08, '#d8202a', { rx: PI / 2 - 0.3, seg: 7 }); o.cone(0.035, 0.08, 0, 0.09, -0.21, '#ffd21f', { rx: -PI / 2 - 0.3, seg: 7 }); o.cyl(0.004, 0.4, 0, 0.0, 0.1, '#8a6a3a', { rx: PI / 2 - 0.3, seg: 4 }); X.muzzle.set(0, 0.1, -0.24); },
  press(d) {
    WEP.held = d; if (!d || WEP.cool > 0) return; WEP.cool = 0.35;
    camVecs(WEP.cam);
    const col = pick(PYROCOL);
    const m = pMesh('pyroR', o => o.cyl(0.03, 0.22, 0, 0, 0, '#d8202a', { seg: 7, rx: PI / 2 }).cone(0.035, 0.08, 0, 0, 0.15, '#ffd21f', { seg: 7, rx: PI / 2 }));
    sfx.fuse(WEP.cam.position);
    addProj({ p: WEP.cam.position.clone().addScaledVector(_wf, 0.6), v: _wf.clone().multiplyScalar(10), mesh: m, g: 0.1, r: 0.06, life: 2.6, face: true, col, ride: null,
      upd(pr, dt) {
        const sp = Math.min(22, pr.v.length() + dt * 25);
        pr.v.add(_aa.set(RR(-1, 1), RR(-0.5, 1), RR(-1, 1)).multiplyScalar(dt * 9)).setLength(sp);
        spawnFire(pr.p, pr.v.clone().multiplyScalar(-0.1), 2, 0.5, 0.25, 1);
        if (Math.random() < 0.5) spawnBlood(pr.p, pr.v.clone().multiplyScalar(-0.2), 2, 1.5, 1, 2);
        if (pr.ride) { const pc = pr.ride.pc; if (!pc || !pc.alive) { pr.ride = null; } else { l2w(pc, pr.ride.l, pr.p); for (const q of groupPieces(pc)) addVelocity(q, _aa.copy(pr.v).normalize().multiplyScalar(dt * 30 / Math.max(1, q === pc ? 1 : 3))); } }
      },
      hit(h, pr) {
        const d = dummyOf(h.pc);
        if (d && !pr.ride) { updateFrame(h.pc); pr.ride = { pc: h.pc, l: w2l(h.pc, h.p, new V3()) }; pr.noHit = true; pr.life = pr.t + 2; woundAt(h.pc, h.p, pr.v, 0.06, 'pyro', 15); ignite(h.pc, 4); if (!d.dead) d.setDown(4); sfx.scream(h.p, d.voice * 1.3, 1); pop('MITFLUG!', 's'); return false; }
        pr.v.reflect(h.n).multiplyScalar(0.6); return false;
      },
      expire(pr) { pyroBurst(pr.p.clone(), pr.col); } });
    WEP.swing = { t: 0, dur: 0.3, dir: [0, 1], mode: 'throw', hit: true, hitAt: 9 };
  },
  alt(d) {
    if (!d || WEP.cool > 0) return; WEP.cool = 0.3;
    camVecs(WEP.cam);
    const m = pMesh('boeller', o => o.cyl(0.02, 0.1, 0, 0, 0, '#d8202a', { seg: 6 }).cyl(0.003, 0.04, 0, 0.06, 0, '#8a6a3a', { seg: 3 }));
    addProj({ p: WEP.cam.position.clone().addScaledVector(_wf, 0.5), v: _wf.clone().multiplyScalar(11).addScaledVector(_wu, 3), mesh: m, g: 1, r: 0.04, life: 1.3, spin: new V3(9, 5, 3),
      upd(pr) { if (Math.random() < 0.6) spawnBlood(pr.p, _aa.set(0, 1, 0), 1, 1, 0.6, 2); },
      hit(h, pr) { pr.v.reflect(h.n).multiplyScalar(0.4); pr.p.addScaledVector(h.n, 0.03); return false; },
      expire(pr) { const p = pr.p.clone(); impactFlash(p, '#ffffff', 1.2, 0.08); sfx.crack(p); sfx.boom(p, 0.35); blastAt(p, 1.8, 10, 'pyro', false); spawnSmoke(p, 4, 0.6, 0.4, 0.6); shake(0.2); piecesNear(p, 0.8, (pc) => { const d = dummyOf(pc); if (d && pc.anat >= 3 && Math.random() < 0.6) dismember(pc); }); } });
    WEP.swing = { t: 0, dur: 0.3, dir: [0, 1], mode: 'throw', hit: true, hitAt: 9 }; sfx.whoosh();
  } });
function pyroBurst(p, col) {
  sfx.boom(p, 0.6); sfx.crack(p); impactFlash(p, col, 2.2, 0.25); flashLight(p, 1.4); shake(0.25);
  const c = new T.Color(col);
  for (let i = 0; i < 40; i++) { _aa.set(RR(-1, 1), RR(-1, 1), RR(-1, 1)).normalize().multiplyScalar(RR(4, 8)); spawnBlood(p, _aa, 1, 0.3, 1.3, 2); }
  for (let i = 0; i < 18; i++) { _aa.set(RR(-1, 1), RR(-0.5, 1), RR(-1, 1)).normalize().multiplyScalar(RR(2, 5)); spawnFire(p, _aa, 1, 0.8, 0.5, 1); }
  blastAt(p, 3, 14, 'pyro', false);
  for (let i = 0; i < 6; i++) later(0.12 + i * 0.07, () => sfx.crack(p.clone().add(_aa.set(RR(-1, 1), 0, RR(-1, 1)))));
}
W({ id: 'bumerang', cat: 5, name: 'Bumerang', icon: '🪃', kind: 'special', info: 'Fliegt eine Kurve, schneidet Glieder ab und kommt zurück.',
  base: { s: 1, rx: 0.1, ry: 0.3, rz: 0.4, y: -0.02 },
  vm(o, sk, X) { armObj(o); if (!WEP.thrown) { o.box(0.03, 0.02, 0.26, 0.06, 0.03, -0.12, '#c8843a', { ry: 0.6 }); o.box(0.03, 0.02, 0.26, -0.06, 0.03, -0.12, '#c8843a', { ry: -0.6 }); o.box(0.032, 0.022, 0.05, 0.12, 0.03, -0.22, '#1d1e22', { ry: 0.6 }); } X.muzzle.set(0, 0, -0.2); },
  press(d) {
    WEP.held = d; if (!d || WEP.thrown) return;
    WEP.thrown = 'bumerang'; selectWeapon(WEP.cur, true);
    const m = pMesh('bumerang', o => o.box(0.32, 0.02, 0.05, 0.1, 0, 0.07, '#c8843a', { ry: 0.6 }).box(0.32, 0.02, 0.05, -0.1, 0, 0.07, '#c8843a', { ry: -0.6 }));
    throwBlade(WEP.cam, { id: 'bumerang', mesh: m, speed: 19, ret: true, outT: 0.9, curve: 14, cut: 2, pierce: true, spin: new V3(0, 28, 0), r: 0.3, g: 0.05, caught: () => { WEP.thrown = null; if (WEAPONS[WEP.cur].id === 'bumerang') selectWeapon(WEP.cur, true); } });
  } });
W({ id: 'kaktus', cat: 5, name: 'Kaktuswerfer', icon: '🌵', kind: 'special', mag: 8, reload: 1.8, info: 'Schießt Kakteen. Sie bleiben stecken und platzen dann in Stacheln, die Dummies an die Wand nageln.',
  base: { s: 0.9, rx: 0, ry: 0.04, rz: 0, y: 0, z: 0.02 },
  vm(o, sk, X) { armObj(o, 0, -0.08); o.box(0.045, 0.12, 0.06, 0, -0.07, 0.02, '#1d1e22', { rx: 0.25 }); o.cyl(0.07, 0.4, 0, 0.0, -0.15, '#d88a2a', { rx: PI / 2, seg: 8 }); o.cyl(0.075, 0.05, 0, 0.0, -0.36, '#8a5530', { rx: PI / 2, seg: 8 }); o.cyl(0.05, 0.12, 0, 0.0, -0.37, '#3a8a3a', { rx: PI / 2, seg: 6 }); o.sph(0.07, 0, 0.0, 0.07, '#3a8a3a', { seg: 6 }); X.muzzle.set(0, 0, -0.44); },
  press(d) {
    WEP.held = d; if (!d || WEP.reloadT > 0 || WEP.cool > 0) return;
    if (!PLAYER.opt.infAmmo && WEP.ammo.kaktus <= 0) { reload(); return; }
    if (!PLAYER.opt.infAmmo) WEP.ammo.kaktus--;
    WEP.cool = 0.35; WEP.kick = 0.8; sfx.thump(WEP.cam.position);
    camVecs(WEP.cam);
    const m = pMesh('kaktus', o => { o.cyl(0.05, 0.28, 0, 0, 0, '#3a8a3a', { seg: 7, jit: 0.1 }); o.cyl(0.03, 0.1, 0.07, 0.03, 0, '#3a8a3a', { seg: 6, rz: -1 }); o.cyl(0.03, 0.1, -0.07, -0.03, 0, '#3a8a3a', { seg: 6, rz: 1 }); o.sph(0.03, 0, 0.15, 0, '#ff6aa8', { seg: 5 }); for (let i = 0; i < 10; i++) o.box(0.004, 0.004, 0.04, Math.cos(i) * 0.05, -0.12 + i * 0.026, Math.sin(i) * 0.05, '#efe6c8', { ry: i }); return o; });
    addProj({ p: muzzleWorld(WEP.cam, new V3()), v: _wf.clone().multiplyScalar(22).addScaledVector(_wu, 1.5), mesh: m, g: 0.8, r: 0.06, life: 5, spin: new V3(8, 0, 4),
      hit(h, pr) {
        const d = dummyOf(h.pc);
        m.rotation.set(0, 0, 0); m.quaternion.setFromUnitVectors(_u, pr.v.clone().normalize());
        if (d) { woundAt(h.pc, h.p, pr.v, 0.06, 'kaktus', 25); sfx.scream(h.p, d.voice * 1.25, 1); hitMarker(0); if (!d.dead) d.panic = 4; }
        else sfx.thud(h.p, 0.6);
        stickTo(m, h.pc && h.pc.alive ? h.pc : null, h.p.clone(), 6, { boom: 1.2, upd(s, dt) { s.boom -= dt; if (s.boom < 0 && !s.done) { s.done = true; s.dead = true; spineBurst(s.mesh.position.clone(), s.pcRef && s.pcRef.pc); } } });
        pr.keepMesh = true; return true;
      } });
  } });
function spineBurst(p, src) {
  sfx.squish(p, 1); sfx.nail(p); shake(0.1);
  spawnGibs(p, _aa.set(0, 1, 0), 8, new T.Color('#3a8a3a'), 0.8, 3, true);
  const w = { kind: 'nail', dmg: 12 };
  for (let i = 0; i < 18; i++) {
    const dir = new V3(RR(-1, 1), RR(-0.3, 0.6), RR(-1, 1)).normalize();
    const h = raycastAll(p.clone().addScaledVector(dir, 0.05), dir, 3, { skip: (q) => q === src });
    if (!h) continue;
    if (h.pc && dummyOf(h.pc)) nailHit(h.pc, h, dir, w);
    else if (!h.pc) addNail(null, h.p, dir);
    addTracer(p, h.p, [0.8, 1, 0.6], 0.06);
  }
}

// ============================================================
//  SPEZIAL
// ============================================================
W({ id: 'haken', cat: 6, name: 'Enterhaken', icon: '🪝', kind: 'special', info: 'Wand treffen = hinziehen. Dummy treffen = zu dir reißen. Nochmal klicken = loslassen.',
  base: { s: 0.9, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.05 },
  vm(o, sk, X) { armObj(o, 0, -0.07); o.box(0.05, 0.11, 0.06, 0, -0.06, 0, '#1d1e22', { rx: 0.25 }); o.box(0.07, 0.08, 0.22, 0, 0.02, -0.08, '#d8202a', { jit: 0.04 }); o.cyl(0.04, 0.06, 0.0, 0.02, 0.06, '#5d646e', { rx: PI / 2, seg: 8 }); if (!WEP.hook) { o.cyl(0.012, 0.1, 0, 0.02, -0.24, '#9aa3ad', { rx: PI / 2, seg: 5 }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; o.box(0.01, 0.01, 0.06, Math.cos(a) * 0.03, 0.02 + Math.sin(a) * 0.03, -0.27, '#c9d0d8', { rx: Math.sin(a) * 0.8, ry: -Math.cos(a) * 0.8 }); } } X.muzzle.set(0, 0.02, -0.3); },
  press(d) {
    WEP.held = d; if (!d) return;
    if (WEP.hook) { this.release(); return; }
    camVecs(WEP.cam);
    const m = pMesh('hook', o => { o.cyl(0.012, 0.12, 0, 0, 0, '#9aa3ad', { seg: 5, rx: PI / 2 }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; o.box(0.01, 0.01, 0.07, Math.cos(a) * 0.035, Math.sin(a) * 0.035, 0.06, '#c9d0d8', { rx: -Math.sin(a) * 0.8, ry: Math.cos(a) * 0.8 }); } return o; });
    WEP.hook = { state: 'fly' };
    const mz1 = muzzleWorld(WEP.cam, new V3());
    const pr = addProj({ p: mz1, v: aimVel(WEP.cam, mz1, 48), mesh: m, g: 0.25, r: 0.05, life: 1.2, face: true,
      hit(h, pr) {
        sfx.clang(h.p, 0.6);
        const d = dummyOf(h.pc);
        if (h.pc && h.pc.alive) { updateFrame(h.pc); WEP.hook = { state: 'yank', pc: h.pc, l: w2l(h.pc, h.p, new V3()), mesh: m, t: 0 }; if (d) { woundAt(h.pc, h.p, pr.v, 0.05, 'haken', 15); if (!d.dead) { d.setDown(3); sfx.scream(h.p, d.voice, 1); } } }
        else { WEP.hook = { state: 'pull', p: h.p.clone(), mesh: m, t: 0 }; m.position.copy(h.p); }
        pr.keepMesh = true; selectWeapon(WEP.cur, true); return true;
      },
      expire() { WEP.hook = null; ROPE.on = false; } });
    WEP.hook.pr = pr; selectWeapon(WEP.cur, true); sfx.shot(WEP.cam.position, 1);
  },
  release() { const H = WEP.hook; if (!H) return; if (H.link) removeLink(H.link); if (H.mesh) freeMesh(H.mesh); if (H.pr && !H.pr.dead) killProj(H.pr); WEP.hook = null; PLAYER.hookP = null; ROPE.on = false; sfx.click(); if (WEAPONS[WEP.cur].id === 'haken') selectWeapon(WEP.cur, true); },
  upd(dt, cam) {
    const H = WEP.hook; if (!H) return;
    ROPE.on = true; ROPE.col = '#cfd4da'; ROPE.jag = 0; muzzleWorld(cam, ROPE.a);
    H.t = (H.t || 0) + dt;
    if (H.state === 'fly') { ROPE.b.copy(H.pr.p); return; }
    if (H.state === 'pull') {
      ROPE.b.copy(H.p); PLAYER.hookP = H.p;
      if (PLAYER.pos.distanceTo(H.p) < 1.6 || H.t > 3) this.release();
    } else if (H.state === 'yank') {
      const pc = H.pc;
      if (!pc.alive) { this.release(); return; }
      l2w(pc, H.l, ROPE.b); H.mesh.position.copy(ROPE.b);
      if (!H.link) { const L = new Link('grab'); attach(L.A, pc, H.l); L.k = 0.25; L.breakAt = 0.9; L.B.w.copy(ROPE.b); addLink(L); H.link = L; }
      if (H.link.dead) { this.release(); return; }
      camVecs(cam);
      const tgt = _aa.copy(cam.position).addScaledVector(_wf, 1.4).setY(cam.position.y - 0.4);
      H.link.B.w.lerp(tgt, Math.min(1, dt * 6));
      const dd = dummyOf(pc); if (dd) dd.grabbed = 0.3;
      if (ROPE.b.distanceTo(tgt) < 0.6 || H.t > 2.2) this.release();
    }
  },
  unequip() { this.release(); } });
W({ id: 'loch', cat: 6, name: 'Loch-Werfer', icon: '🌀', kind: 'special', info: 'Klick = blaues Loch, ALT = oranges Loch. Alles, was reinfällt, kommt aus dem anderen raus!',
  base: { s: 0.9, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.04 },
  vm(o, sk, X) { armObj(o, 0, -0.08); o.box(0.05, 0.12, 0.06, 0, -0.07, 0.02, '#1d1e22', { rx: 0.25 }); o.box(0.09, 0.09, 0.26, 0, 0.01, -0.06, '#e8eaee', { jit: 0.03 }); o.cyl(0.05, 0.1, 0, 0.01, -0.24, '#2a2c31', { rx: PI / 2, seg: 8 }); o.box(0.03, 0.05, 0.05, 0, 0.07, 0.02, '#2a2c31'); for (let i = 0; i < 3; i++) o.box(0.012, 0.012, 0.09, Math.cos(i * 2.1) * 0.05, 0.01 + Math.sin(i * 2.1) * 0.05, -0.32, '#c9ced6', { rx: Math.sin(i * 2.1) * 0.3, ry: -Math.cos(i * 2.1) * 0.3 }); X.glow = new Obj().sph(0.03, 0, 0.01, -0.3, '#38a8ff', { seg: 6 }).box(0.092, 0.015, 0.1, 0, 0.01, -0.06, '#38a8ff'); X.muzzle.set(0, 0.01, -0.34); },
  press(d) { WEP.held = d; if (d) { placePortal(0, WEP.cam); WEP.kick = 0.6; this.col(0); } },
  alt(d) { if (d) { placePortal(1, WEP.cam); WEP.kick = 0.6; this.col(1); } },
  col(i) { const g = WEP.vm.userData.glow; if (g) { const C = g.geometry.attributes.color; const c = new T.Color(PORTCOL[i]); for (let k = 0; k < C.count; k++) C.setXYZ(k, c.r, c.g, c.b); C.needsUpdate = true; } } });
const ALIEN = [
  { id: 'eis', name: 'Eis', ic: '❄️', col: '#8fd8ff' }, { id: 'feuer', name: 'Feuer', ic: '🔥', col: '#ff7a2a' }, { id: 'saeure', name: 'Säure', ic: '🧪', col: '#6aff3a' },
  { id: 'blitz', name: 'Blitz', ic: '⚡', col: '#d8f0ff' }, { id: 'loch', name: 'Schwarzes Loch', ic: '🕳️', col: '#b05cff' }, { id: 'schwer', name: 'Schwerelos', ic: '🪐', col: '#ff8ad8' },
];
W({ id: 'alien', cat: 6, name: 'Alien-Blaster', icon: '👽', kind: 'special', info: 'ALT = Geschoss-Rad drehen: Eis, Feuer, Säure, Blitz, Schwarzes Loch, Schwerelos.',
  base: { s: 0.9, rx: 0, ry: 0.03, rz: 0, y: 0.02, z: -0.04 },
  vm(o, sk, X) { armObj(o, 0, -0.08); o.box(0.05, 0.12, 0.06, 0, -0.07, 0.02, '#2a1c3a', { rx: 0.25 }); o.sph(0.09, 0, 0.02, -0.05, '#4a3a6a', { seg: 7, sz: 1.8 }); o.torus(0.07, 0.25, 0, 0.02, -0.2, '#2a1c3a', { seg: 10 }); o.torus(0.05, 0.25, 0, 0.02, -0.28, '#2a1c3a', { seg: 10 }); o.cone(0.04, 0.12, 0, 0.02, -0.35, '#3a2a5a', { rx: -PI / 2, seg: 7 }); for (let i = 0; i < 3; i++) o.box(0.01, 0.07, 0.03, 0, 0.1, -0.02 - i * 0.07, '#2a1c3a', { rx: -0.4 }); X.glow = new Obj().sph(0.04, 0, 0.05, -0.05, '#ffffff', { seg: 6 }).sph(0.025, 0, 0.02, -0.41, '#ffffff', { seg: 5 }); X.glowCol = 1; X.muzzle.set(0, 0.02, -0.42); },
  modeName() { return ALIEN[WEP.mode % 6].ic + ' ' + ALIEN[WEP.mode % 6].name; },
  equip() { WEP.mode = WEP.amode || 0; setTimeout(() => this.col(), 0); },
  col() { const g = WEP.vm && WEP.vm.userData.glow; if (!g) return; const C = g.geometry.attributes.color; const c = new T.Color(ALIEN[WEP.mode % 6].col); for (let k = 0; k < C.count; k++) C.setXYZ(k, c.r, c.g, c.b); C.needsUpdate = true; },
  alt(d) { if (!d) return; WEP.mode = (WEP.mode + 1) % 6; WEP.amode = WEP.mode; showWheel(ALIEN, WEP.mode); sfx.ui(); this.col(); updWeaponHud(); },
  press(d) {
    WEP.held = d; if (!d || WEP.cool > 0) return;
    const M = ALIEN[WEP.mode % 6]; WEP.kick = 0.9; shake(0.1);
    camVecs(WEP.cam);
    const mz = muzzleWorld(WEP.cam, new V3());
    if (M.id === 'blitz') { WEP.cool = 0.6; lightning(mz, _wf.clone()); return; }
    WEP.cool = M.id === 'loch' ? 1.5 : M.id === 'schwer' ? 0.8 : 0.35;
    sfx.zap(mz, 3);
    const m = pMesh('orb' + M.id, o => o.ico(0.08, 0, 0, 0, M.col, { d: 1 }), true);
    addProj({ p: mz, v: aimVel(WEP.cam, mz, M.id === 'loch' ? 12 : 26), mesh: m, g: M.id === 'saeure' ? 0.5 : 0.05, r: 0.08, life: M.id === 'loch' ? 1.4 : 4, spin: new V3(5, 7, 0),
      upd(pr) { spawnFire(pr.p, _aa.set(0, 0, 0), 1, 0.45, 0.2, 0); if (M.id === 'saeure' && Math.random() < 0.5) spawnBlood(pr.p, _aa.set(0, 0, 0), 1, 0.3, 1, 3); },
      hit(h, pr) { alienImpact(M.id, h.p.clone().addScaledVector(h.n, 0.1), h); return true; },
      expire(pr) { if (M.id === 'loch' || M.id === 'schwer') alienImpact(M.id, pr.p.clone(), null); } });
  } });
function alienImpact(id, p, h) {
  impactFlash(p, ALIEN.find(a => a.id === id).col, 1.2, 0.12);
  if (id === 'eis') { piecesNear(p, 1.6, (pc) => { const d = dummyOf(pc); if (d && !d.fx.ice) freezeDummy(d); }); for (let i = 0; i < 20; i++) spawnBlood(p, _aa.set(RR(-3, 3), RR(0, 4), RR(-3, 3)), 1, 0.5, 1, 2); spawnSmoke(p, 4, 0.8, 0.02, 0.3); sfx.crack(p); if (h && !h.pc) addDecal(h.p, h.n, 0.8, 1); }
  else if (id === 'feuer') { explosion(p, 2.8, 12, 'alien'); piecesNear(p, 2.2, (pc) => ignite(pc, 6)); for (let i = 0; i < 20; i++) spawnFire(p, _aa.set(RR(-3, 3), RR(0, 3), RR(-3, 3)), 1, 1, 0.6, 1); }
  else if (id === 'saeure') { piecesNear(p, 1.9, (pc) => { const d = dummyOf(pc); if (d) acidDummy(d); }); for (let i = 0; i < 24; i++) spawnBlood(p, _aa.set(RR(-3, 3), RR(0, 3), RR(-3, 3)), 1, 0.6, 1.3, 3); addDecal(_ab.set(p.x, 0.004, p.z), _u, 1.2, 0); sfx.hiss(p); sfx.splat(p); }
  else if (id === 'loch') { addHole(p.clone().setY(Math.max(1.2, p.y))); }
  else if (id === 'schwer') { zeroGAt(p, 3.5, 7); }
  hitMarker(0);
}

// ============================================================
//  SPRITZEN
// ============================================================
const SYR = [
  { id: 'heil', name: 'Heilung', ic: '💚', col: '#3aff7a' }, { id: 'adren', name: 'Adrenalin', ic: '❤️‍🔥', col: '#ff3a3a' }, { id: 'saeure', name: 'Säure', ic: '🧪', col: '#9aff3a' },
  { id: 'zombie', name: 'Zombie', ic: '🧟', col: '#7a9a3a' }, { id: 'auf', name: 'Aufblasen', ic: '🎈', col: '#ff8ad8' }, { id: 'eis', name: 'Eis', ic: '❄️', col: '#8fd8ff' }, { id: 'klein', name: 'Schrumpfen', ic: '🔬', col: '#ffd23a' },
];
W({ id: 'spritze', cat: 7, name: 'Spritzen', icon: '💉', kind: 'special', info: 'Klick = Dummy spritzen (oder dich selbst: Heilung/Adrenalin). ALT = Sorte wechseln.',
  base: { s: 1, rx: 0.1, ry: 0.1, rz: 0, y: 0 },
  vm(o, sk, X) { armObj(o); o.cyl(0.026, 0.2, 0, 0, -0.1, '#e8eef4', { rx: PI / 2, seg: 8 }); o.cyl(0.035, 0.01, 0, 0, 0.0, '#9aa3ad', { rx: PI / 2, seg: 8 }); o.cyl(0.008, 0.08, 0, 0, 0.04, '#9aa3ad', { rx: PI / 2, seg: 5 }); o.cyl(0.024, 0.015, 0, 0, 0.08, '#9aa3ad', { rx: PI / 2, seg: 8 }); o.cyl(0.004, 0.09, 0, 0, -0.25, '#c9d0d8', { rx: PI / 2, seg: 4 }); X.glow = new Obj().cyl(0.022, 0.15, 0, 0, -0.11, '#ffffff', { rx: PI / 2, seg: 7 }); X.muzzle.set(0, 0, -0.3); },
  modeName() { const s = SYR[WEP.smode || 0]; return s.ic + ' ' + s.name; },
  equip() { setTimeout(() => this.col(), 0); },
  col() { const g = WEP.vm && WEP.vm.userData.glow; if (!g) return; const C = g.geometry.attributes.color; const c = new T.Color(SYR[WEP.smode || 0].col); for (let k = 0; k < C.count; k++) C.setXYZ(k, c.r, c.g, c.b); C.needsUpdate = true; },
  alt(d) { if (!d) return; WEP.smode = ((WEP.smode || 0) + 1) % SYR.length; showWheel(SYR, WEP.smode); sfx.ui(); this.col(); updWeaponHud(); },
  press(d) {
    WEP.held = d; if (!d || WEP.cool > 0) return;
    WEP.cool = 0.5;
    WEP.swing = { t: 0, dur: 0.35, dir: [0, 0], mode: 'stab', hit: true, hitAt: 9 };
    const S = SYR[WEP.smode || 0];
    later(0.12, () => {
      const h = aimHit(WEP.cam, 2.4);
      const d = h && dummyOf(h.pc);
      if (d) {
        woundAt(h.pc, h.p, _wf, 0.03, 'spritze', 3); sfx.squish(h.p, 0.6); hitMarker(0);
        if (S.id === 'heil') healDummy(d);
        else if (S.id === 'adren') adrenalineDummy(d);
        else if (S.id === 'saeure') acidDummy(d, 9);
        else if (S.id === 'zombie') zombify(d);
        else if (S.id === 'auf') inflateDummy(d);
        else if (S.id === 'eis') freezeDummy(d);
        else if (S.id === 'klein') shrinkDummy(d);
        pop(S.ic + ' ' + S.name.toUpperCase(), 's');
      } else if (S.id === 'heil') { PLAYER.hp = 100; PLAYER.hurtT = 0; pop('💚 GEHEILT', 's'); sfx.task(); }
      else if (S.id === 'adren') { PLAYER.adren = 10; pop('❤️‍🔥 ADRENALIN!', 'y'); sfx.heartbeat(); }
      else sfx.empty();
    });
  } });

// ---------- Kategorien sortieren, alte Waffen eintragen ----------
for (const w of WEAPONS) WDEF[w.id] = WDEF[w.id] || w;
{
  const order = ['katana', 'schwert', 'saber', 'axt', 'wikaxt', 'sense', 'messer', 'karambit', 'butterfly', 'hammer', 'baseball', 'stock', 'schild', 'mp18', 'falke', 'leise', 'taser', 'k47', 'k4', 'leiseg', 'sniper', 'minigun', 'flammen', 'gwerfer', 'rpg', 'lasergun', 'granate', 'c4', 'pyro', 'bumerang', 'kaktus', 'nagler', 'greifer', 'haken', 'loch', 'alien', 'spritze'];
  WEAPONS.sort((a, b) => (a.cat - b.cat) || (order.indexOf(a.id) - order.indexOf(b.id)));
}
SKINS.saber = [{ id: 'std', name: 'Blau' }, { id: 'rot', name: 'Rot', task: 'laser' }, { id: 'gruen', name: 'Grün', task: 'eis' }, { id: 'lila', name: 'Lila', task: 'loecher' }];
SKINS.falke = [{ id: 'std', name: 'Standard' }, { id: 'gold', name: 'Gold', task: 'falke' }];
SKINS.baseball = [{ id: 'std', name: 'Standard' }, { id: 'nagel', name: 'Mit Nägeln', task: 'homerun' }];
SKINS.k4 = [{ id: 'std', name: 'Standard' }, { id: 'wueste', name: 'Wüste', task: 'sniper' }];
