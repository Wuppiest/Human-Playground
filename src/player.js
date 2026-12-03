// ============================================================
//  player.js – Ich-Sicht-Spieler + Eingabe (Touch zuerst, dann Maus/Tastatur)
// ============================================================
const PLAYER = {
  pos: new V3(0, 0, 9), vel: new V3(), yaw: PI, pitch: -0.05, onGround: true, speedH: 0, lookDX: 0, lookDY: 0,
  hp: 100, dead: false, eye: 1.62, hurtT: 0, stepT: 0, opt: null, regen: 0,
  hurt(n, src) {
    if (this.dead || this.opt.god) { if (!this.dead) { this.hurtT = 0.25; sfx.thud(this.pos, 0.6); } return; }
    this.hp -= n; this.hurtT = 0.5; sfx.thud(this.pos, 1); sfx.splat(this.pos, 0.5);
    if (src && src.root) { const dx = this.pos.x - src.root.x, dz = this.pos.z - src.root.z, l = Math.hypot(dx, dz) || 1; this.vel.x += dx / l * 4; this.vel.z += dz / l * 4; }
    this.regen = 4;
    if (this.hp <= 0) { this.hp = 0; this.dead = true; gameEvent('playerdead', {}); }
  },
  respawn() { this.hp = 100; this.dead = false; this.pos.copy(WORLD.spawn); this.vel.set(0, 0, 0); this.yaw = WORLD.spawnYaw; this.pitch = -0.05; },
};

const INPUT = {
  keys: {}, move: new V3(), look: { dx: 0, dy: 0 }, touch: false, locked: false,
  joy: { id: -1, ox: 0, oy: 0, x: 0, y: 0 }, lookPtr: { id: -1, x: 0, y: 0 }, atk: { id: -1, x0: 0, y0: 0, t0: 0, fired: false, moved: false, lx: 0, ly: 0 },
  mouseHist: [], sprint: false, jump: false, enabled: false,
};
const SENS = { mouse: 0.0023, touch: 0.0052 };

function setupInput(canvas, ui) {
  const K = INPUT.keys;
  addEventListener('keydown', (e) => {
    if (e.repeat && !['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) return;
    audioInit();
    if (INPUT.touch && e.code !== 'Escape') { INPUT.touch = false; document.body.classList.remove('touch'); }
    if (e.code === 'Escape' || e.code === 'KeyP') { ui.onEsc(); e.preventDefault(); return; }
    if (e.code === 'Tab') { e.preventDefault(); if (INPUT.enabled || ui.panelOpen()) ui.togglePanel(); return; }
    if (e.code === 'KeyE') { if (INPUT.enabled && ui.nearPult()) ui.togglePanel(); return; }
    if (!INPUT.enabled) return;
    K[e.code] = true;
    if (e.code === 'Space') e.preventDefault();
    if (e.code.startsWith('Digit')) { const n = parseInt(e.code.slice(5)); if (n >= 1 && n <= CATS.length) selectCat(n - 1); }
    if (e.code === 'KeyQ') selectWeapon(WEP.cur + 1);
    if (e.code === 'KeyR') reload();
    if (e.code === 'KeyF') weaponAlt(true);
    if (e.code === 'KeyC') ui.toggleWeapons();
  });
  addEventListener('keyup', (e) => { K[e.code] = false; if (e.code === 'KeyF') weaponAlt(false); });
  addEventListener('blur', () => { for (const k in K) K[k] = false; if (WEP.held) weaponPress(false); });

  // ---- Maus ----
  canvas.addEventListener('pointerdown', (e) => {
    audioInit();
    if (e.pointerType === 'touch') return touchDown(e);
    if (!INPUT.enabled) return;
    if (!INPUT.locked && canvas.requestPointerLock) { try { canvas.requestPointerLock(); } catch (er) {} }
    if (e.button === 0) weaponPress(true, mouseSlashDir());
    if (e.button === 2) weaponAlt(true);
  });
  addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') return touchUp(e);
    if (e.button === 0 && WEP.held) weaponPress(false);
    if (e.button === 2) weaponAlt(false);
  });
  addEventListener('pointercancel', (e) => { if (e.pointerType === 'touch') touchUp(e); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return touchMove(e);
    if (!INPUT.enabled) return;
    if (INPUT.locked) {
      INPUT.look.dx += e.movementX * SENS.mouse * 430; INPUT.look.dy += e.movementY * SENS.mouse * 430;
      const now = performance.now();
      INPUT.mouseHist.push({ t: now, x: e.movementX, y: e.movementY });
      while (INPUT.mouseHist.length && now - INPUT.mouseHist[0].t > 130) INPUT.mouseHist.shift();
    }
  });
  addEventListener('wheel', (e) => { if (INPUT.enabled && !ui.anyOverlay()) selectWeapon(WEP.cur + (e.deltaY > 0 ? 1 : -1)); }, { passive: true });
  document.addEventListener('pointerlockchange', () => {
    INPUT.locked = document.pointerLockElement === canvas;
    if (!INPUT.locked && INPUT.enabled && !INPUT.touch && !ui.anyOverlay()) ui.onEsc(true);
  });

  // ---- Touch-Knöpfe ----
  const atk = document.getElementById('bAtk');
  atk.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation(); audioInit(); setTouch();
    const A = INPUT.atk; A.id = e.pointerId; A.x0 = A.lx = e.clientX; A.y0 = A.ly = e.clientY; A.t0 = performance.now(); A.fired = false; A.moved = false;
    try { atk.setPointerCapture(e.pointerId); } catch (er) {}
    atk.classList.add('on');
    const w = weaponDef();
    if (w.kind !== 'melee' && w.kind !== 'blunt') { weaponPress(true, null); A.fired = true; }
  });
  atk.addEventListener('pointermove', (e) => {
    const A = INPUT.atk; if (e.pointerId !== A.id) return;
    const w = weaponDef();
    const dx = e.clientX - A.x0, dy = e.clientY - A.y0;
    if (w.kind === 'melee' || w.kind === 'blunt') {
      if (!A.fired && Math.hypot(dx, dy) > 18) { A.fired = true; weaponPress(true, [dx, -dy]); weaponPress(false); }
    } else {
      // Halten + Wischen = nachzielen
      INPUT.look.dx += (e.clientX - A.lx) * SENS.touch * 300; INPUT.look.dy += (e.clientY - A.ly) * SENS.touch * 300;
    }
    A.lx = e.clientX; A.ly = e.clientY;
  });
  const atkUp = (e) => {
    const A = INPUT.atk; if (e.pointerId !== A.id) return;
    A.id = -1; atk.classList.remove('on');
    const w = weaponDef();
    if (w.kind === 'melee' || w.kind === 'blunt') { if (!A.fired) { weaponPress(true, null); weaponPress(false); } }
    else weaponPress(false);
  };
  atk.addEventListener('pointerup', atkUp); atk.addEventListener('pointercancel', atkUp);
  const hold = (id, down, up) => {
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); audioInit(); setTouch(); el.classList.add('on'); down(); });
    const u = (e) => { el.classList.remove('on'); if (up) up(); };
    el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); el.addEventListener('pointerleave', u);
  };
  hold('bAlt', () => weaponAlt(true), () => weaponAlt(false));
  hold('bJump', () => { INPUT.jump = true; }, () => {});
  hold('bRun', () => { INPUT.sprintTouch = !INPUT.sprintTouch; document.getElementById('bRun').classList.toggle('lock', INPUT.sprintTouch); });
}
function setTouch() { if (!INPUT.touch) { INPUT.touch = true; document.body.classList.add('touch'); } }
function mouseSlashDir() {
  let x = 0, y = 0; for (const h of INPUT.mouseHist) { x += h.x; y += h.y; }
  if (Math.hypot(x, y) < 8) return null;
  return [x, -y];
}
function touchDown(e) {
  setTouch();
  if (!INPUT.enabled) return;
  const half = innerWidth * 0.42;
  if (e.clientX < half && INPUT.joy.id < 0) {
    INPUT.joy.id = e.pointerId; INPUT.joy.ox = e.clientX; INPUT.joy.oy = e.clientY; INPUT.joy.x = 0; INPUT.joy.y = 0;
    const j = document.getElementById('joy'); j.style.left = e.clientX + 'px'; j.style.top = e.clientY + 'px'; j.classList.add('show');
  } else if (INPUT.lookPtr.id < 0) {
    INPUT.lookPtr.id = e.pointerId; INPUT.lookPtr.x = e.clientX; INPUT.lookPtr.y = e.clientY;
  }
}
function touchMove(e) {
  if (e.pointerId === INPUT.joy.id) {
    const J = INPUT.joy, R = 56;
    let dx = e.clientX - J.ox, dy = e.clientY - J.oy;
    const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
    J.x = dx / R; J.y = dy / R;
    document.getElementById('joyKnob').style.transform = `translate(${dx}px,${dy}px)`;
  } else if (e.pointerId === INPUT.lookPtr.id) {
    INPUT.look.dx += (e.clientX - INPUT.lookPtr.x) * SENS.touch * 300; INPUT.look.dy += (e.clientY - INPUT.lookPtr.y) * SENS.touch * 300;
    INPUT.lookPtr.x = e.clientX; INPUT.lookPtr.y = e.clientY;
  }
}
function touchUp(e) {
  if (e.pointerId === INPUT.joy.id) { INPUT.joy.id = -1; INPUT.joy.x = INPUT.joy.y = 0; document.getElementById('joy').classList.remove('show'); document.getElementById('joyKnob').style.transform = ''; }
  if (e.pointerId === INPUT.lookPtr.id) INPUT.lookPtr.id = -1;
}
function resetInput() {
  for (const k in INPUT.keys) INPUT.keys[k] = false;
  INPUT.joy.id = -1; INPUT.joy.x = INPUT.joy.y = 0; INPUT.lookPtr.id = -1; INPUT.atk.id = -1;
  document.getElementById('joy').classList.remove('show');
  if (WEP.held) weaponPress(false);
  if (WEP.altHeld) weaponAlt(false);
}

// ---------- Spieler bewegen ----------
const _pa = new V3(), _pb = new V3();
function updPlayer(dt, cam) {
  const P = PLAYER, K = INPUT.keys, opt = P.opt;
  // Blick
  P.lookDX = INPUT.look.dx; P.lookDY = INPUT.look.dy;
  P.yaw -= INPUT.look.dx * 0.0024; P.pitch -= INPUT.look.dy * 0.0024;
  INPUT.look.dx = 0; INPUT.look.dy = 0;
  P.pitch = clamp(P.pitch, -1.45, 1.4);
  if (P.dead) { P.vel.set(0, 0, 0); }
  // Bewegung
  let mx = 0, mz = 0;
  if (K.KeyW || K.ArrowUp) mz -= 1; if (K.KeyS || K.ArrowDown) mz += 1;
  if (K.KeyA || K.ArrowLeft) mx -= 1; if (K.KeyD || K.ArrowRight) mx += 1;
  mx += INPUT.joy.x; mz += INPUT.joy.y;
  const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
  const sprint = K.ShiftLeft || K.ShiftRight || INPUT.sprintTouch || (INPUT.touch && Math.hypot(INPUT.joy.x, INPUT.joy.y) > 0.95);
  if (P.adren > 0) P.adren -= dt;
  const sp = (sprint ? 7.5 : 4.6) * (P.dead ? 0 : 1) * (P.adren > 0 ? 1.6 : 1) * (P.slowMul || 1);
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  const wx = (mx * cy + mz * sy) * sp, wz = (-mx * sy + mz * cy) * sp;
  const acc = P.onGround ? 14 : 3;
  P.vel.x = damp(P.vel.x, wx, acc, dt); P.vel.z = damp(P.vel.z, wz, acc, dt);
  if ((K.Space || INPUT.jump) && P.onGround && !P.dead) { P.vel.y = opt.superJump ? 11 : 5.2; P.onGround = false; }
  INPUT.jump = false;
  if (P.hookP) {
    // Enterhaken zieht den Spieler zum Haken
    _pa.set(P.hookP.x - P.pos.x, P.hookP.y - P.pos.y - 1, P.hookP.z - P.pos.z);
    const d = _pa.length(); if (d > 0.01) { _pa.multiplyScalar(1 / d); P.vel.lerp(_pa.multiplyScalar(17), Math.min(1, dt * 6)); }
    P.onGround = false;
  } else P.vel.y -= PHYS.g * Math.max(0.15, PHYS.gScale) * dt;
  P.pos.addScaledVector(P.vel, dt);
  P.onGround = false;
  if (P.pos.y <= 0) { P.pos.y = 0; if (P.vel.y < 0) P.vel.y = 0; P.onGround = true; }
  // Wände/Kisten (zwei Kugeln)
  for (const hgt of [0.38, 1.25]) {
    for (const b of OBBS) {
      if (!b.solid || b.ghost) continue;
      _pa.set(P.pos.x, P.pos.y + hgt, P.pos.z);
      const d = sphereOBB(_pa, 0.34, b);
      if (d > 0) {
        if (_cn.y > 0.55 && hgt < 1) { P.pos.y += _cn.y * d; if (P.vel.y < 0) P.vel.y = 0; P.onGround = true; }
        else { P.pos.x += _cn.x * d; P.pos.z += _cn.z * d; const vn = P.vel.x * _cn.x + P.vel.z * _cn.z; if (vn < 0) { P.vel.x -= _cn.x * vn; P.vel.z -= _cn.z * vn; } if (_cn.y < -0.5 && P.vel.y > 0) P.vel.y = 0; }
      }
    }
  }
  const B = WORLD.bounds;
  P.pos.x = clamp(P.pos.x, B.x0 + 0.4, B.x1 - 0.4); P.pos.z = clamp(P.pos.z, B.z0 + 0.4, B.z1 - 0.4);
  P.speedH = Math.hypot(P.vel.x, P.vel.z);
  // Schritte
  if (P.onGround && P.speedH > 1) { P.stepT -= dt * P.speedH; if (P.stepT < 0) { P.stepT = 2.2; sfx.step(); } }
  // Dummies wegschieben
  for (const pc of PIECES) {
    if (!pc.alive) continue;
    for (const s of pc.sph) {
      epPos(s, _pa);
      if (_pa.y > P.pos.y + 1.8 || _pa.y < P.pos.y - 0.2) continue;
      const dx = _pa.x - P.pos.x, dz = _pa.z - P.pos.z, d = Math.hypot(dx, dz), rr = s.r + 0.33;
      if (d < rr && d > 1e-4) { const pen = (rr - d) * 0.5; epShift(s, dx / d * pen, 0, dz / d * pen); }
    }
  }
  // Heilen
  if (P.regen > 0) P.regen -= dt; else if (!P.dead && P.hp < 100) P.hp = Math.min(100, P.hp + dt * 6);
  if (P.hurtT > 0) P.hurtT -= dt;
  // Kamera
  const bob = P.onGround ? Math.sin(WEP.bob * 2) * 0.025 * Math.min(1, P.speedH / 5) : 0;
  cam.position.set(P.pos.x, P.pos.y + (P.dead ? 0.35 : P.eye) + bob, P.pos.z);
  cam.rotation.set(P.pitch, P.yaw, P.dead ? 0.5 : 0, 'YXZ');
  cam.updateMatrixWorld();
  AU.listener.p.copy(cam.position); AU.listener.r.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
}
