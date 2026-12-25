/**
 * Expressive living Kappi rig shared by Act 2 & Act 3.
 * Pure minimalist glowing eyes (NO mouth line!) styled like smooth warm OLED light orbs:
 *  - Golden-angle Fibonacci phyllotaxis spiral with smooth Gaussian rim (ZERO beaded border!).
 *  - Smooth linear eyelid remapping (no bright white stacked bar on tilted eyelids!).
 *  - Dynamic upper/lower eyelids + inward/outward tilt + happy curved ^ ^ eyes + head motion.
 */

const GOLDEN_ANGLE = 2.399963229728653;

export class KappiRig {
  constructor(totalCount = 20000) {
    this.totalCount = totalCount;
    this.coreCount = 7400; // per eye - silky solid-feeling warm light orb
    this.haloCount = 2200; // per eye - wide diffused warm cream aura
    this.perEye = this.coreCount + this.haloCount; // 9600
    this.dustCount = totalCount - this.perEye * 2; // 800

    this.eyeSeeds = new Float32Array(this.perEye * 4);
    let p = 0;

    // 1) Even Fibonacci spiral core (no clumping, no separate beaded rim!)
    for (let i = 0; i < this.coreCount; i++, p++) {
      const r = Math.sqrt((i + 0.5) / this.coreCount) * 0.99;
      const a = i * GOLDEN_ANGLE;
      const p4 = p * 4;
      this.eyeSeeds[p4] = Math.cos(a) * r;
      this.eyeSeeds[p4 + 1] = Math.sin(a) * r;
      this.eyeSeeds[p4 + 2] = 0;
      this.eyeSeeds[p4 + 3] = 0.08 + (1 - r) * 0.06;
    }

    // 2) Wide silky warm golden-cream atmospheric halo
    for (let i = 0; i < this.haloCount; i++, p++) {
      const frac = Math.sqrt((i + 0.5) / this.haloCount);
      const r = 0.85 + frac * 1.25;
      const a = i * GOLDEN_ANGLE + 0.7;
      const p4 = p * 4;
      this.eyeSeeds[p4] = Math.cos(a) * r;
      this.eyeSeeds[p4 + 1] = Math.sin(a) * r;
      this.eyeSeeds[p4 + 2] = 1;
      this.eyeSeeds[p4 + 3] = -0.22 - frac * 0.16;
    }

    this.dustSeeds = new Float32Array(this.dustCount * 4);
    for (let i = 0; i < this.dustCount; i++) {
      const i4 = i * 4;
      this.dustSeeds[i4] = (Math.random() - 0.5) * 1.25;
      this.dustSeeds[i4 + 1] = (Math.random() - 0.5) * 1.1;
      this.dustSeeds[i4 + 2] = -2.2 + Math.random() * 3.6;
      this.dustSeeds[i4 + 3] = 0.025 + Math.random() * 0.05;
    }
  }

  apply(system, state) {
    const {
      centerX = 0,
      centerY = 0.65,
      scale = 1.0,
      lookX = 0,
      lookY = 0,
      headRoll = 0,
      leftScale = 1.0,
      rightScale = 1.0,
      eyeWidth = 1.0,
      eyeHeight = 1.0,
      topLidLeft = 0,
      topLidRight = 0,
      topTiltLeft = 0,
      topTiltRight = 0,
      botLidLeft = 0,
      botLidRight = 0,
      alphaMul = 1.0
    } = state;

    const { width: W, height: H } = system.getWorldBounds();
    const baseUnit = Math.min(W * 0.30, 1.38) * scale;
    const eyeSepX = baseUnit * 0.58;
    const baseRx = baseUnit * 0.275 * eyeWidth;
    const baseRy = baseUnit * 0.33 * eyeHeight;

    const cosR = Math.cos(headRoll);
    const sinR = Math.sin(headRoll);

    const target = system.target;
    const tCol = system.targetCol;
    const tSize = system.targetSize;
    const tAlpha = system.targetAlpha;
    const tSoft = system.targetSoftness;
    const sway = system.swayWeight;

    // Gentle scale compensation so Act 2 and Act 3 share the same luminous warm #FFF5E4 tone
    const scaleComp = Math.min(1.0, 0.72 + scale * 0.28);

    let idx = 0;

    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? -1 : 1;
      const eyeScale = side === 0 ? leftScale : rightScale;
      const topLid = side === 0 ? topLidLeft : topLidRight;
      const topTilt = side === 0 ? topTiltLeft : topTiltRight;
      const botLid = side === 0 ? botLidLeft : botLidRight;

      const rx = baseRx * eyeScale;
      const ry = baseRy * eyeScale;

      const localEx = sign * eyeSepX + lookX * baseUnit * 0.26;
      const localEy = lookY * baseUnit * 0.20;
      const ecx = centerX + localEx * cosR - localEy * sinR;
      const ecy = centerY + localEx * sinR + localEy * cosR;

      const upperBase = 1.0 - topLid * 1.72;
      const lowerBase = -1.0 + botLid * 1.28;

      for (let i = 0; i < this.perEye; i++, idx++) {
        const p4 = i * 4;
        let u = this.eyeSeeds[p4];
        let v = this.eyeSeeds[p4 + 1];
        const layer = this.eyeSeeds[p4 + 2];
        const zBase = this.eyeSeeds[p4 + 3];

        const r2 = u * u + v * v;
        if (layer === 0 && r2 > 0.001) {
          // Soft rounded squircle feel
          const sq = 1.0 + 0.075 * (u * u * v * v) * 4.0;
          u *= sq;
          v *= sq;
        }

        const i3 = idx * 3;
        let edgeMask = 1.0;

        if (layer === 0) {
          const innerness = -sign * u; // +1 nose side, -1 outer side
          const upperLine = upperBase + topTilt * innerness * 0.56;
          const lowerLine = lowerBase + botLid * (1.0 - u * u * 0.92) * 0.58;

          const span = Math.max(0.08, upperLine - lowerLine);
          // Smooth vertical remap keeps density uniform with ZERO bright white piled-up bar!
          const vn = (v + 1.0) * 0.5;
          const remappedV = lowerLine + vn * span;
          v = remappedV;

          // Smooth anti-aliased falloff at eye perimeter
          const radial = Math.min(1.0, Math.sqrt(r2));
          edgeMask = Math.pow(Math.max(0.0, 1.0 - Math.max(0, radial - 0.80) / 0.22), 1.4);
          // Compensate brightness mildly only when blinking very thin
          const blinkBoost = span < 0.45 ? 1.25 : 1.0;
          edgeMask *= blinkBoost;

          const lx = u * rx;
          const ly = v * ry;
          target[i3] = ecx + lx * cosR - ly * sinR;
          target[i3 + 1] = ecy + lx * sinR + ly * cosR;
          target[i3 + 2] = zBase;

          // Radiant warm buttery cream-white (#FFF5E4) glowing smoothly edge to edge
          tCol[i3] = 1.0;
          tCol[i3 + 1] = 0.942;
          tCol[i3 + 2] = 0.848;
          tSize[idx] = (11.5 - radial * 1.5) * scaleComp;
          tAlpha[idx] = 0.044 * alphaMul * scaleComp * edgeMask;
          tSoft[idx] = 0.94;
        } else {
          const r = Math.sqrt(r2);
          const falloff = Math.max(0, 1.0 - (r - 0.85) / 1.25);

          const lx = u * rx;
          const ly = v * ry;
          target[i3] = ecx + lx * cosR - ly * sinR;
          target[i3 + 1] = ecy + lx * sinR + ly * cosR;
          target[i3 + 2] = zBase;

          tCol[i3] = 1.0;
          tCol[i3 + 1] = 0.895;
          tCol[i3 + 2] = 0.725;
          tSize[idx] = (21.0 + (1 - falloff) * 14.0) * scaleComp;
          tAlpha[idx] = 0.025 * falloff * falloff * alphaMul;
          tSoft[idx] = 0.99;
        }
        sway[idx] = 0.04;
      }
    }

    for (let i = 0; i < this.dustCount && idx < this.totalCount; i++, idx++) {
      const d4 = i * 4;
      const i3 = idx * 3;
      target[i3] = this.dustSeeds[d4] * W;
      target[i3 + 1] = this.dustSeeds[d4 + 1] * H;
      target[i3 + 2] = this.dustSeeds[d4 + 2];
      tCol[i3] = 1.0;
      tCol[i3 + 1] = 0.92;
      tCol[i3 + 2] = 0.80;
      tSize[idx] = 1.8 + (i % 3) * 0.7;
      tAlpha[idx] = this.dustSeeds[d4 + 3] * alphaMul;
      tSoft[idx] = 0.72;
      sway[idx] = 0.6;
    }
  }
}

export function configureAct2Physics(system) {
  system.resetModes();
  system.setParallaxEnabled(false);
  system.springK = 34.0;
  system.damping = 0.82;
  system.colorLerp = 0.16;
  system.windAmp = 0.015;
  system.windFreq = 0.8;
  system.shimmerAmp = 0.03;
  system.touchRadius = 1.15;
  system.touchStrength = 0.9;
  system.touchSwirl = 0.95;
  system.touchHapticsEnabled = false;
}
