/**
 * Kappi procedural particle face shared seamlessly by Act 2 & Act 3.
 * Two round warm cream-white glowing eyes (#FFF5E4 + soft diffused halo)
 * and a delicate smile arc that morphs into a surprised 'o' or tense line.
 *
 * Precomputes deterministic local seed samples once so live eye saccades,
 * shock dilation, blinking/winking, and moving up to Act 3 cost zero GC.
 */

export class KappiRig {
  constructor(totalCount = 20000) {
    this.totalCount = totalCount;
    this.eyeCount = 7400; // per eye (14,800 total)
    this.mouthCount = 2400;
    this.dustCount = totalCount - this.eyeCount * 2 - this.mouthCount;

    // Eye seed buffers: radius norm, angle, layer (0=core, 1=rim, 2=halo), zJitter
    this.eyeSeeds = new Float32Array(this.eyeCount * 4);
    this.eyeIsLeft = new Uint8Array(this.eyeCount);
    for (let i = 0; i < this.eyeCount; i++) {
      const i4 = i * 4;
      const frac = i / this.eyeCount;
      let r, layer;
      if (frac < 0.50) {
        // Dense velvety disc interior (biased slightly outward so glow stays silky)
        r = Math.pow(Math.random(), 0.56) * 0.96;
        layer = 0;
      } else if (frac < 0.72) {
        // Crisp luminous rim contour
        r = 0.91 + (Math.random() - 0.5) * 0.14;
        layer = 1;
      } else {
        // Wide diffused warm cream halo
        r = 0.96 + Math.pow(Math.random(), 1.65) * 1.15;
        layer = 2;
      }
      this.eyeSeeds[i4] = r;
      this.eyeSeeds[i4 + 1] = Math.random() * Math.PI * 2;
      this.eyeSeeds[i4 + 2] = layer;
      this.eyeSeeds[i4 + 3] = (Math.random() - 0.5) * 0.12;
    }

    // Mouth seeds: t in [0,1], thickness jitter, z jitter
    this.mouthSeeds = new Float32Array(this.mouthCount * 3);
    for (let i = 0; i < this.mouthCount; i++) {
      const i3 = i * 3;
      this.mouthSeeds[i3] = i / this.mouthCount + (Math.random() - 0.5) * (0.8 / this.mouthCount);
      this.mouthSeeds[i3 + 1] = (Math.random() - 0.5) * 0.045;
      this.mouthSeeds[i3 + 2] = (Math.random() - 0.5) * 0.05;
    }

    // Ambient warm dust seeds (normalized screen coordinates)
    this.dustSeeds = new Float32Array(this.dustCount * 4);
    for (let i = 0; i < this.dustCount; i++) {
      const i4 = i * 4;
      this.dustSeeds[i4] = (Math.random() - 0.5) * 1.25;
      this.dustSeeds[i4 + 1] = (Math.random() - 0.5) * 1.1;
      this.dustSeeds[i4 + 2] = -2.4 + Math.random() * 3.8;
      this.dustSeeds[i4 + 3] = 0.03 + Math.random() * 0.065;
    }
  }

  /**
   * Write Kappi's current expression into the ParticleSystem's target buffers.
   */
  apply(system, state) {
    const {
      centerY = 0.58,
      scale = 1.0,
      lookX = 0,
      lookY = 0,
      eyeScaleX = 1.0,
      eyeScaleY = 1.0,
      leftBlink = 0, // 0 = open, 1 = closed
      rightBlink = 0,
      mouthShock = 0, // 0 = smile, 1 = surprised 'o'
      mouthTense = 0, // 0 = normal, 1 = focused slightly flat line
      alphaMul = 1.0
    } = state;

    const { width: W, height: H } = system.getWorldBounds();
    const baseUnit = Math.min(W * 0.28, 1.32) * scale;
    const eyeSepX = baseUnit * 0.58;
    const eyeR = baseUnit * 0.295;
    const eyeBaseY = centerY + baseUnit * 0.16;

    const target = system.target;
    const tCol = system.targetCol;
    const tSize = system.targetSize;
    const tAlpha = system.targetAlpha;
    const tSoft = system.targetSoftness;
    const sway = system.swayWeight;

    let idx = 0;

    // Two warm cream-white glowing eyes (#FFF5E4 + soft warm halo #FFE6C2)
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? -1 : 1;
      const blink = side === 0 ? leftBlink : rightBlink;
      const openY = Math.max(0.08, 1.0 - blink * 0.92);

      // Subtle 3D head-turn parallax offset when Kappi looks around
      const ecx = sign * eyeSepX + lookX * baseUnit * 0.28;
      const ecy = eyeBaseY + lookY * baseUnit * 0.18;
      const rx = eyeR * eyeScaleX * (1.0 + blink * 0.14);
      const ry = eyeR * eyeScaleY * openY;

      for (let i = 0; i < this.eyeCount; i++, idx++) {
        const i4 = i * 4;
        const r = this.eyeSeeds[i4];
        const a = this.eyeSeeds[i4 + 1];
        const layer = this.eyeSeeds[i4 + 2];
        const zj = this.eyeSeeds[i4 + 3];
        const i3 = idx * 3;

        target[i3] = ecx + Math.cos(a) * r * rx;
        target[i3 + 1] = ecy + Math.sin(a) * r * ry;
        target[i3 + 2] = layer === 2 ? -0.22 + zj : 0.10 + zj * 0.5;

        if (layer === 0) {
          // Velvety smooth warm cream-white core (#FFF5E4) without clipping white
          const scaleComp = Math.min(1.0, scale * 0.95);
          tCol[i3] = 1.0;
          tCol[i3 + 1] = 0.915;
          tCol[i3 + 2] = 0.785;
          tSize[idx] = (8.8 + (1.0 - r) * 3.4) * (0.76 + scale * 0.24);
          tAlpha[idx] = (0.031 + (1.0 - r * 0.45) * 0.015) * alphaMul * scaleComp;
          tSoft[idx] = 0.95;
        } else if (layer === 1) {
          // Delicate smooth luminous eye rim
          const scaleComp = Math.min(1.0, scale * 0.95);
          tCol[i3] = 1.0;
          tCol[i3 + 1] = 0.945;
          tCol[i3 + 2] = 0.855;
          tSize[idx] = 5.2 * (0.78 + scale * 0.22);
          tAlpha[idx] = 0.064 * alphaMul * scaleComp;
          tSoft[idx] = 0.80;
        } else {
          // Wide silky warm cream-amber diffused halo
          const falloff = Math.max(0, 1.0 - (r - 0.96) / 1.15);
          tCol[i3] = 1.0;
          tCol[i3 + 1] = 0.89;
          tCol[i3 + 2] = 0.72;
          tSize[idx] = (18.0 + (1.0 - falloff) * 14.0) * (0.78 + scale * 0.22);
          tAlpha[idx] = 0.025 * falloff * falloff * alphaMul;
          tSoft[idx] = 0.99;
        }
        sway[idx] = 0.08;
      }
    }

    // Mouth: smooth morph between delicate smile arc, tense line, and surprised 'o'
    const mouthCX = lookX * baseUnit * 0.20;
    const mouthCY = centerY - baseUnit * 0.44 + lookY * baseUnit * 0.12;

    for (let i = 0; i < this.mouthCount; i++, idx++) {
      const s3 = i * 3;
      const t = Math.max(0, Math.min(1, this.mouthSeeds[s3]));
      const thick = this.mouthSeeds[s3 + 1] * baseUnit * 0.85;
      const zj = this.mouthSeeds[s3 + 2];

      // Smile arc coordinates
      const u = (t - 0.5) * 2.0; // -1..1
      const smileX = u * baseUnit * 0.24;
      const smileCurve = (u * u - 1.0) * baseUnit * 0.11;
      const tenseCurve = Math.sin(u * Math.PI * 1.5) * baseUnit * 0.015;
      const baseMouthX = smileX * (1.0 - mouthTense * 0.25);
      const baseMouthY = smileCurve * (1.0 - mouthTense) + tenseCurve * mouthTense + thick;

      // Surprised 'o' oval ring coordinates (starts at bottom-center for symmetric morph)
      const oa = -Math.PI * 0.5 + (t - 0.5) * Math.PI * 2;
      const oRx = baseUnit * 0.11 + thick * 0.42;
      const oRy = baseUnit * 0.135 + thick * 0.42;
      const oX = Math.cos(oa) * oRx;
      const oY = Math.sin(oa) * oRy;

      // Clean symmetric blend (keep mouth symmetric during smile<->o morph)
      const i3 = idx * 3;
      const morphT = mouthShock * mouthShock * (3 - 2 * mouthShock);
      target[i3] = mouthCX + baseMouthX * (1.0 - morphT) + oX * morphT;
      target[i3 + 1] = mouthCY + baseMouthY * (1.0 - morphT) + oY * morphT;
      target[i3 + 2] = 0.08 + zj;

      tCol[i3] = 1.0;
      tCol[i3 + 1] = 0.955;
      tCol[i3 + 2] = 0.89;
      tSize[idx] = 2.7 + (i % 5 === 0 ? 1.4 : 0);
      tAlpha[idx] = (i % 5 === 0 ? 0.19 : 0.25) * alphaMul;
      tSoft[idx] = i % 5 === 0 ? 0.72 : 0.28;
      sway[idx] = 0.08;
    }

    // Ultra-dim warm ambient particles
    for (let i = 0; i < this.dustCount && idx < this.totalCount; i++, idx++) {
      const d4 = i * 4;
      const i3 = idx * 3;
      target[i3] = this.dustSeeds[d4] * W;
      target[i3 + 1] = this.dustSeeds[d4 + 1] * H;
      target[i3 + 2] = this.dustSeeds[d4 + 2];

      tCol[i3] = 1.0;
      tCol[i3 + 1] = 0.93;
      tCol[i3 + 2] = 0.83;
      tSize[idx] = 1.5 + (i % 3) * 0.65;
      tAlpha[idx] = this.dustSeeds[d4 + 3] * alphaMul;
      tSoft[idx] = 0.68;
      sway[idx] = 0.65;
    }
  }
}

export const ACT2_LINES = [
  'Быстрее, быстрее, стоп.. Что?! УЖЕ?!',
  'Я же буквально ничего не успел.. Подожди пожалуйста пару секунд, я по-быстрому доделаю и всё будет готово'
];

export function configureAct2Physics(system) {
  system.resetModes();
  system.setParallaxEnabled(false);
  system.springK = 22.0;
  system.damping = 0.82;
  system.colorLerp = 0.11;
  system.windAmp = 0.025;
  system.windFreq = 0.75;
  system.shimmerAmp = 0.05;
  system.touchRadius = 1.15;
  system.touchStrength = 0.9;
  system.touchSwirl = 0.95;
  system.touchHapticsEnabled = false;
}
