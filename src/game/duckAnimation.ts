import * as THREE from 'three';

/** Hierarchical articulated nodes of a stylized duck character. */
export interface DuckRig {
  hipsPivot: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  leftFoot: THREE.Group;
  rightFoot: THREE.Group;
  tailGroup: THREE.Group;
}

export interface DuckAnimParams {
  dt: number;
  elapsed: number;
  vx: number;
  vz: number;
  facingYaw: number;
  walkPhase: number;
  aimLeadYaw?: number;
  idleScanYaw?: number;
  isCrouching?: boolean;
  isSwimming?: boolean;
  isDashing?: boolean;
  dashProgress?: number;
  isSprinting?: boolean;
  isAds?: boolean;
  isReloading?: boolean;
  isDead?: boolean;
  hitFlinch?: number;
  recoilKick?: number;
  meleeSwing?: number;
  inLowCover?: boolean;
}

/**
 * Procedural animation solver for player, enemy, escort, and bunker NPC ducks.
 * Computes local stride vectors (forward, backpedal, lateral strafe), velocity lean,
 * counter-swinging wings, head stabilization/lead, and idle breathing without stiff bot bobbing.
 */
export function animateDuckRig(rig: DuckRig, p: DuckAnimParams): void {
  const dt = Math.min(0.05, Math.max(0.001, p.dt));
  const smooth = 1 - Math.exp(-16 * dt);
  const fastSmooth = 1 - Math.exp(-24 * dt);

  if (p.isDead) {
    rig.hipsPivot.position.y += (0 - rig.hipsPivot.position.y) * smooth;
    rig.torsoGroup.rotation.x *= 1 - smooth;
    rig.torsoGroup.rotation.z *= 1 - smooth;
    rig.headGroup.rotation.set(0.25, 0.15, 0);
    rig.leftWing.rotation.set(0.2, 0, -0.45);
    rig.rightWing.rotation.set(-0.2, 0, 0.45);
    rig.leftFoot.rotation.set(0.3, 0, 0.2);
    rig.rightFoot.rotation.set(-0.2, 0, -0.2);
    return;
  }

  const speed = Math.hypot(p.vx, p.vz);
  const sinY = Math.sin(p.facingYaw);
  const cosY = Math.cos(p.facingYaw);

  // Decompose world velocity into character-local forward & lateral components
  const localFwd = p.vx * sinY + p.vz * cosY;
  const localSide = p.vx * cosY - p.vz * sinY;

  const strideNorm = THREE.MathUtils.clamp(speed / 5.4, 0, 1.35);
  const fwdNorm = THREE.MathUtils.clamp(localFwd / 5.4, -1.2, 1.35);
  const sideNorm = THREE.MathUtils.clamp(localSide / 5.4, -1.2, 1.2);

  const flinch = THREE.MathUtils.clamp(p.hitFlinch ?? 0, 0, 1);
  const recoil = THREE.MathUtils.clamp(p.recoilKick ?? 0, 0, 1);
  const melee = THREE.MathUtils.clamp(p.meleeSwing ?? 0, 0, 1);

  if (p.isDashing) {
    const t = THREE.MathUtils.clamp(p.dashProgress ?? 0.5, 0, 1);
    const arc = Math.sin(t * Math.PI);
    const targetHipY = arc * 0.18;
    rig.hipsPivot.position.y += (targetHipY - rig.hipsPivot.position.y) * fastSmooth;
    rig.torsoGroup.rotation.x += (0.44 * arc - rig.torsoGroup.rotation.x) * fastSmooth;
    rig.torsoGroup.rotation.z += (-sideNorm * 0.14 - rig.torsoGroup.rotation.z) * fastSmooth;
    rig.headGroup.rotation.x += (-0.28 * arc - rig.headGroup.rotation.x) * fastSmooth;
    rig.headGroup.rotation.y += ((p.aimLeadYaw ?? 0) * 0.5 - rig.headGroup.rotation.y) * fastSmooth;
    rig.leftWing.rotation.set(-0.75 * arc, 0, -0.45 * arc);
    rig.rightWing.rotation.set(-0.75 * arc, 0, 0.45 * arc);
    rig.leftFoot.rotation.set(-0.55 * arc, 0, 0);
    rig.rightFoot.rotation.set(-0.42 * arc, 0, 0);
    rig.leftFoot.position.y = 0.14;
    rig.rightFoot.position.y = 0.14;
    return;
  }

  if (p.isSwimming) {
    const paddle = Math.sin(p.walkPhase);
    const paddleCos = Math.cos(p.walkPhase);
    const targetHipY = -0.24 + Math.sin(p.elapsed * 3.2) * 0.03;
    rig.hipsPivot.position.y += (targetHipY - rig.hipsPivot.position.y) * smooth;
    rig.torsoGroup.rotation.x += (0.28 - rig.torsoGroup.rotation.x) * smooth;
    rig.torsoGroup.rotation.z += (paddle * 0.07 - rig.torsoGroup.rotation.z) * smooth;
    rig.headGroup.rotation.x += (-0.22 - rig.headGroup.rotation.x) * smooth;
    rig.headGroup.rotation.y += ((p.aimLeadYaw ?? 0) - rig.headGroup.rotation.y) * smooth;

    rig.leftFoot.rotation.set(0.55 + paddle * 0.55, 0, 0);
    rig.rightFoot.rotation.set(0.55 - paddle * 0.55, 0, 0);
    rig.leftFoot.position.y = 0.14;
    rig.rightFoot.position.y = 0.14;
    rig.leftWing.rotation.set(0.25, paddleCos * 0.45, -0.48);
    rig.rightWing.rotation.set(0.25, -paddleCos * 0.45, 0.48);
    rig.tailGroup.rotation.y = paddle * 0.16;
    return;
  }

  const crouchDrop = p.isCrouching ? (p.inLowCover ? -0.19 : -0.15) : 0;
  const breath = Math.sin(p.elapsed * 2.5) * (speed < 0.25 ? 0.014 : 0.004);
  const stepBounce = Math.abs(Math.sin(p.walkPhase)) * (p.isCrouching ? 0.032 : 0.055) * Math.min(1, strideNorm);
  const targetHipY = crouchDrop + breath + stepBounce;
  rig.hipsPivot.position.y += (targetHipY - rig.hipsPivot.position.y) * fastSmooth;

  // Feet alternating stride aligned with local forward & lateral motion
  const sinW = Math.sin(p.walkPhase);
  const cosW = Math.cos(p.walkPhase);
  const swingAmp = (p.isCrouching ? 0.42 : 0.64) * Math.min(1.15, strideNorm);
  const fwdDir = Math.abs(fwdNorm) > 0.15 ? Math.sign(fwdNorm) : 0;
  const fwdWeight = THREE.MathUtils.clamp(Math.abs(fwdNorm), 0, 1);
  const sideWeight = THREE.MathUtils.clamp(Math.abs(sideNorm), 0, 1);

  const lFootX = sinW * swingAmp * (fwdDir !== 0 ? fwdDir : 0.55);
  const rFootX = -sinW * swingAmp * (fwdDir !== 0 ? fwdDir : 0.55);
  const lFootZ = sinW * 0.34 * sideNorm;
  const rFootZ = -sinW * 0.34 * sideNorm;

  const liftAmp = (p.isCrouching ? 0.045 : 0.075) * Math.min(1, strideNorm);
  const lLift = Math.max(0, cosW) * liftAmp * Math.max(fwdWeight, sideWeight * 0.8);
  const rLift = Math.max(0, -cosW) * liftAmp * Math.max(fwdWeight, sideWeight * 0.8);

  rig.leftFoot.rotation.x += (lFootX - rig.leftFoot.rotation.x) * fastSmooth;
  rig.rightFoot.rotation.x += (rFootX - rig.rightFoot.rotation.x) * fastSmooth;
  rig.leftFoot.rotation.z += (lFootZ - rig.leftFoot.rotation.z) * fastSmooth;
  rig.rightFoot.rotation.z += (rFootZ - rig.rightFoot.rotation.z) * fastSmooth;
  rig.leftFoot.position.y += (0.14 + lLift - rig.leftFoot.position.y) * fastSmooth;
  rig.rightFoot.position.y += (0.14 + rLift - rig.rightFoot.position.y) * fastSmooth;

  // Torso natural forward sprint lean, crouch tuck, strafe bank, recoil & hit flinch
  const sprintLean = p.isSprinting ? 0.18 : fwdNorm * 0.12;
  const crouchPitch = p.isCrouching ? 0.2 : 0;
  const reloadDip = p.isReloading ? 0.1 : 0;
  const meleeTwist = melee > 0 ? Math.sin(melee * Math.PI) * 0.38 : 0;
  const targetTorsoPitch = sprintLean + crouchPitch + reloadDip - flinch * 0.32 - recoil * 0.14 + melee * 0.18;
  const targetTorsoRoll = -sideNorm * 0.12 + sinW * 0.045 * Math.min(1, strideNorm) + flinch * 0.14;
  const targetTorsoYaw = -meleeTwist + (p.isAds ? -0.08 : 0);

  rig.torsoGroup.rotation.x += (targetTorsoPitch - rig.torsoGroup.rotation.x) * smooth;
  rig.torsoGroup.rotation.z += (targetTorsoRoll - rig.torsoGroup.rotation.z) * smooth;
  rig.torsoGroup.rotation.y += (targetTorsoYaw - rig.torsoGroup.rotation.y) * fastSmooth;

  // Wings: counter-swing while running, brace when ADS/reloading, flare on hit
  const adsBrace = p.isAds ? 0.55 : 1;
  const lWingX = -sinW * 0.42 * Math.min(1, strideNorm) * adsBrace + (p.isReloading ? 0.35 : 0);
  const rWingX = sinW * 0.42 * Math.min(1, strideNorm) * adsBrace - (p.isAds ? 0.22 : 0) + melee * 0.8;
  const wingFlare = flinch * 0.45 + (p.isSprinting ? 0.14 : 0.04);

  rig.leftWing.rotation.x += (lWingX - rig.leftWing.rotation.x) * smooth;
  rig.rightWing.rotation.x += (rWingX - rig.rightWing.rotation.x) * smooth;
  rig.leftWing.rotation.z += (-wingFlare - rig.leftWing.rotation.z) * smooth;
  rig.rightWing.rotation.z += (wingFlare - rig.rightWing.rotation.z) * smooth;

  // Head counter-stabilizes torso pitch & turns smoothly toward aim or idle scan
  const idleLook = speed < 0.25 ? (p.idleScanYaw ?? Math.sin(p.elapsed * 0.9) * 0.08) : (p.idleScanYaw ?? 0);
  const targetHeadYaw = THREE.MathUtils.clamp((p.aimLeadYaw ?? 0) + idleLook, -0.62, 0.62);
  const targetHeadPitch = -targetTorsoPitch * 0.62 - flinch * 0.25 + Math.sin(p.elapsed * 2.5) * 0.025;
  const targetHeadRoll = -targetTorsoRoll * 0.45 + (p.isReloading ? 0.12 : 0);

  rig.headGroup.rotation.y += (targetHeadYaw - rig.headGroup.rotation.y) * smooth;
  rig.headGroup.rotation.x += (targetHeadPitch - rig.headGroup.rotation.x) * smooth;
  rig.headGroup.rotation.z += (targetHeadRoll - rig.headGroup.rotation.z) * smooth;

  // Tail subtle wag
  rig.tailGroup.rotation.y = Math.sin(p.elapsed * (speed > 0.3 ? 10 : 3.2)) * (speed > 0.3 ? 0.14 : 0.06);
}
