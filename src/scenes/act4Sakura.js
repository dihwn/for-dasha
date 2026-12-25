import * as THREE from 'three';
import { GLYPH_MAP } from '../engine/ParticleSystem.js';

/**
 * Act 4: ONE big, vibrant, lush 5-layer 3D blooming sakura blossom
 * facing directly toward the camera (with gentle organic 3D tilt & rotation),
 * rendered entirely out of crisp glowing Cyrillic letters from "ты лучшая "!
 *
 * True Z-buffer occlusion + directional/Fresnel shading gives rich sculptural
 * magenta/crimson/pink/pearl petals + glowing warm golden stamen center.
 * NO bottom caption! Touching or dragging scatters the letters in a silky vortex.
 */

const COLS = 44;
const ROWS = 40;
const CELL_COUNT = COLS * ROWS; // 1,760 crisp Cyrillic glyph cells
const GLOW_OFFSET = CELL_COUNT; // 1,760 paired soft neon aura halos
const DRIFT_OFFSET = CELL_COUNT * 2; // 3,520
const DRIFT_COUNT = 260; // subtle outer floating letters & golden pollen sparks
const PHRASE = 'ты лучшая ';
const PHRASE_GLYPHS = Array.from(PHRASE).map((ch) => GLYPH_MAP[ch] || 0);

// 5 lush concentric cupped petal layers (30 overlapping sculptural petals!)
// Facing +Z toward camera so you look directly INTO the luminous blooming sakura cup!
const LAYERS = [
  { count: 5, len: 0.42, widthMul: 0.96, tiltStart: 0.22, tiltEnd: 0.56, offset: 0.05, cup: 0.34, zBase: 0.22 },
  { count: 5, len: 0.64, widthMul: 0.92, tiltStart: 0.36, tiltEnd: 0.86, offset: Math.PI / 5 + 0.08, cup: 0.30, zBase: 0.14 },
  { count: 6, len: 0.86, widthMul: 0.88, tiltStart: 0.52, tiltEnd: 1.08, offset: 0.22, cup: 0.25, zBase: 0.05 },
  { count: 7, len: 1.06, widthMul: 0.84, tiltStart: 0.66, tiltEnd: 1.26, offset: 0.52, cup: 0.20, zBase: -0.05 },
  { count: 7, len: 1.24, widthMul: 0.80, tiltStart: 0.78, tiltEnd: 1.40, offset: 0.12, cup: 0.16, zBase: -0.16 }
];

// Studio light from upper-left-front for luscious velvet shadows + bright glowing petal lips
const LIGHT_DIR = new THREE.Vector3(-0.46, 0.58, 0.67).normalize();

function easeOutCubic(x) {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Evaluate a lush cupped sakura petal centered around the +Z camera axis:
 *  - phi rotates around Z (angle of petal on the flower face)
 *  - tilt opens outward from +Z (0 = pointing straight at viewer as closed bud, pi/2 = flat open flower)
 *  - v in [-1, 1] is across petal width, u in [0, 1] is base -> notched outer lip
 */
function evalPetalZUp(phi, tilt, len, widthMul, cup, zBase, u, v, outP, outN) {
  // Broad lush sakura/rose petal silhouette with delicate heart cleft notch at tip
  const wProfile = Math.sin(Math.pow(u, 0.56) * Math.PI * 0.94) * (0.34 + 0.82 * Math.pow(u, 0.24));
  const halfW = len * widthMul * 0.52 * wProfile;
  const notch = 0.145 * Math.exp(-(v * v) / 0.07) * Math.pow(Math.max(u - 0.58, 0) / 0.42, 1.8);
  const uShape = u - notch * 0.72;

  const along = uShape * len;
  const across = v * halfW;
  // Soft inner cup curve + subtle recurved lip near tip for realistic 3D folds
  const arch = cup * len * (0.55 * u * u - 0.28 * Math.pow(u, 3.2) + 0.42 * v * v * Math.sin(u * Math.PI));

  // Tilt open from +Z axis toward radial X-Y direction
  const sinT = Math.sin(tilt);
  const cosT = Math.cos(tilt);
  const rLocal = along * sinT + arch * cosT;
  const zLocal = zBase + along * cosT - arch * sinT;

  // Rotate around Z axis by phi
  const sinP = Math.sin(phi);
  const cosP = Math.cos(phi);
  outP.set(
    rLocal * cosP - across * sinP,
    rLocal * sinP + across * cosP,
    zLocal
  );

  // Curved analytic surface normal (gives crisp dark crease shadows between overlapping petals!)
  const nxL = -v * 0.62;
  const nyL = 0.42 - u * 0.68;
  const nzL = 1.0;
  const nLen = Math.hypot(nxL, nyL, nzL);
  const ax = nxL / nLen;
  const ay = nyL / nLen;
  const az = nzL / nLen;

  const nr = ay * sinT + az * cosT;
  const nz = ay * cosT - az * sinT;
  outN.set(
    nr * cosP - ax * sinP,
    nr * sinP + ax * cosP,
    nz
  ).normalize();
}

export class SakuraBloomScene {
  constructor(system) {
    this.system = system;
    this.zbuf = new Float32Array(CELL_COUNT);
    this.shadeBuf = new Float32Array(CELL_COUNT);
    this.layerBuf = new Uint8Array(CELL_COUNT);
    this.uBuf = new Float32Array(CELL_COUNT);
    this.goldBuf = new Float32Array(CELL_COUNT);
    this.worldZBuf = new Float32Array(CELL_COUNT);
    this.cellGlyph = new Uint8Array(CELL_COUNT);

    // Repeating horizontal "ты лучшая " pattern across the blossom
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const ci = row * COLS + col;
        const gIdx = (col + row * 3) % PHRASE_GLYPHS.length;
        this.cellGlyph[ci] = PHRASE_GLYPHS[gIdx];
      }
    }

    this.tmpP = new THREE.Vector3();
    this.tmpN = new THREE.Vector3();
    this.rotMat = new THREE.Matrix4();
    this.euler = new THREE.Euler();
  }

  enter(system, instant = false) {
    this.system = system;
    system.resetModes();
    system.setParallaxEnabled(false);
    system.springK = 28.0;
    system.damping = 0.84;
    system.colorLerp = 0.18;
    system.windAmp = 0.0;
    system.shimmerAmp = 0.0;
    system.touchRadius = 1.40;
    system.touchStrength = 1.32;
    system.touchSwirl = 1.18;
    system.touchHapticsEnabled = true;

    const { width: W, height: H } = system.getWorldBounds();
    const glyph = system.glyph;
    const mode = system.mode;
    const driftOrigin = system.driftOrigin;
    const driftMeta = system.driftMeta;
    const target = system.target;
    const tCol = system.targetCol;
    const tSize = system.targetSize;
    const tAlpha = system.targetAlpha;
    const tSoft = system.targetSoftness;

    for (let i = 0; i < CELL_COUNT; i++) {
      glyph[i] = this.cellGlyph[i];
      mode[i] = 0;
    }

    for (let i = 0; i < CELL_COUNT; i++) {
      const gi = GLOW_OFFSET + i;
      glyph[gi] = 0;
      mode[gi] = 0;
      tSoft[gi] = 0.96;
    }

    // Subtle delicate drifting letters & golden pollen sparks (not noisy!)
    for (let k = 0; k < DRIFT_COUNT; k++) {
      const idx = DRIFT_OFFSET + k;
      const i3 = idx * 3;
      const i4 = idx * 4;
      mode[idx] = 1;
      driftOrigin[i3] = (Math.random() - 0.5) * W * 1.12;
      driftOrigin[i3 + 1] = (Math.random() - 0.5) * H * 1.04;
      driftOrigin[i3 + 2] = -1.6 + Math.random() * 2.6;
      driftMeta[i4] = 0.13 + Math.random() * 0.22;
      driftMeta[i4 + 1] = (Math.random() - 0.5) * 0.10 - 0.04;
      driftMeta[i4 + 2] = 0.12 + Math.random() * 0.22;
      driftMeta[i4 + 3] = 0.45 + Math.random() * 0.55;
      target[i3] = 0;
      target[i3 + 1] = 0;
      target[i3 + 2] = 0;

      const isLetter = k < 68;
      const isGold = !isLetter && Math.random() < 0.36;
      if (isLetter) {
        const g = PHRASE_GLYPHS[k % PHRASE_GLYPHS.length];
        glyph[idx] = g === 0 ? GLYPH_MAP['т'] : g;
        tCol[i3] = 1.0;
        tCol[i3 + 1] = 0.56 + Math.random() * 0.32;
        tCol[i3 + 2] = 0.78 + Math.random() * 0.18;
        tSize[idx] = 8.4 + Math.random() * 3.4;
        tAlpha[idx] = 0.16 + Math.random() * 0.18;
        tSoft[idx] = 0.2;
      } else if (isGold) {
        glyph[idx] = 0;
        tCol[i3] = 1.0;
        tCol[i3 + 1] = 0.90;
        tCol[i3 + 2] = 0.46;
        tSize[idx] = 3.0 + Math.random() * 2.2;
        tAlpha[idx] = 0.22 + Math.random() * 0.24;
        tSoft[idx] = 0.70;
      } else {
        glyph[idx] = 0;
        tCol[i3] = 1.0;
        tCol[i3 + 1] = 0.46 + Math.random() * 0.32;
        tCol[i3 + 2] = 0.74 + Math.random() * 0.20;
        tSize[idx] = 2.4 + Math.random() * 2.2;
        tAlpha[idx] = 0.16 + Math.random() * 0.18;
        tSoft[idx] = 0.78;
      }
    }

    for (let i = DRIFT_OFFSET + DRIFT_COUNT; i < system.count; i++) {
      const i3 = i * 3;
      glyph[i] = 0;
      mode[i] = 0;
      target[i3] = (Math.random() - 0.5) * 0.6;
      target[i3 + 1] = (Math.random() - 0.5) * 0.6;
      target[i3 + 2] = -1.0;
      tAlpha[i] = 0.0;
      tSize[i] = 1.0;
    }

    system.glyphAttr.needsUpdate = true;

    this.updateFrame(system, instant ? 3.5 : 0.05, instant ? 3.5 : 0.05);
    if (instant) {
      system.snapTargetsToCurrent();
    }
  }

  updateFrame(system, actTime, elapsed) {
    const { width: W, height: H } = system.getWorldBounds();

    // Lush centered giant blossom filling ~92% of 390px phone width!
    const flowerWorldW = Math.min(W * 0.94, H * 0.52, 4.42);
    const flowerWorldH = flowerWorldW * 0.96;
    const cellW = flowerWorldW / COLS;
    const cellH = flowerWorldH / ROWS;
    const halfFW = flowerWorldW * 0.5;
    const halfFH = flowerWorldH * 0.5;
    const centerY = 0.05;

    // Smooth unfolding bloom over ~2.8s, followed by alive gentle breathing
    const rawBloom = easeOutCubic(Math.min(1, actTime / 2.8));
    const breath = 1.0 + Math.sin(elapsed * 0.95) * 0.028;
    const bloom = Math.min(1.05, rawBloom * breath);

    // Subtle organic 3D tilt looking straight into the flower + pointer parallax!
    const pYaw = system.pointerActive ? system.pointerNormX * 0.34 : 0;
    const pPitch = system.pointerActive ? -system.pointerNormY * 0.28 : 0;
    const rotY = Math.sin(elapsed * 0.42) * 0.22 + pYaw;
    const rotX = Math.cos(elapsed * 0.33) * 0.16 + pPitch;
    const spin = elapsed * 0.12;

    this.euler.set(rotX, rotY, 0, 'YXZ');
    this.rotMat.makeRotationFromEuler(this.euler);

    this.zbuf.fill(-999);
    this.shadeBuf.fill(0);
    this.layerBuf.fill(0);
    this.uBuf.fill(0);
    this.goldBuf.fill(0);
    this.worldZBuf.fill(0);

    const p = this.tmpP;
    const n = this.tmpN;
    const rm = this.rotMat;
    const uSteps = 22;
    const vSteps = 18;
    const projScale = 2.62; // fits full 1.24-radius blossom cleanly with breathing margins!

    for (let li = 0; li < LAYERS.length; li++) {
      const layer = LAYERS[li];
      const layerBloom = Math.max(0.10, Math.min(1.0, (bloom - li * 0.06) / (1 - li * 0.06)));
      const tilt = THREE.MathUtils.lerp(layer.tiltStart, layer.tiltEnd, layerBloom);
      const len = layer.len * (0.46 + 0.54 * layerBloom);

      for (let pi = 0; pi < layer.count; pi++) {
        const phi = layer.offset + spin * (li % 2 === 0 ? 1 : 0.72) + (pi * Math.PI * 2) / layer.count;

        for (let iu = 1; iu <= uSteps; iu++) {
          const u = iu / uSteps;
          for (let iv = 0; iv <= vSteps; iv++) {
            const v = (iv / vSteps) * 2 - 1;
            evalPetalZUp(phi, tilt, len, layer.widthMul, layer.cup, layer.zBase, u, v, p, n);

            p.applyMatrix4(rm);
            n.transformDirection(rm);

            const persp = 1.0 / (1.0 - p.z * 0.16);
            const sx = (p.x * persp) / projScale;
            const sy = (p.y * persp) / projScale;

            const col = Math.floor((sx + 0.5) * COLS);
            const row = Math.floor((0.5 - sy) * ROWS);
            if (col < 0 || col >= COLS || row < 0 || row >= ROWS) continue;

            const ci = row * COLS + col;
            if (p.z > this.zbuf[ci]) {
              this.zbuf[ci] = p.z;
              this.worldZBuf[ci] = p.z;
              this.layerBuf[ci] = li;
              this.uBuf[ci] = u;

              // Reference-video petal shading:
              //  - deep berry-crimson shadow at base (u < 0.28)
              //  - vibrant luminous rose/magenta mid-petal modulated by studio directional light
              //  - blazing pearl-white glow right along EVERY petal's curved outer rim (u > 0.80)!
              const ndl = Math.max(0, n.dot(LIGHT_DIR));
              const bodyLight = (0.28 + 0.72 * ndl) * (0.45 + 0.55 * Math.pow(u, 0.6));
              const petalLipRim = Math.pow(Math.max(0, u - 0.72) / 0.28, 1.55) * 0.82;
              const sideRim = Math.pow(Math.abs(v), 3.2) * Math.pow(u, 0.7) * 0.28;
              const layerDepth = 0.72 + (li / (LAYERS.length - 1)) * 0.28;
              const shade = Math.min(1.0, bodyLight * layerDepth + petalLipRim + sideRim);
              this.shadeBuf[ci] = shade;
              this.goldBuf[ci] = 0;
            }
          }
        }
      }
    }

    // Glowing warm golden stamen heart right at the center of the sakura blossom!
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      const rr = (k < 12 ? 0.045 : 0.115 + (k % 3) * 0.03) * (0.60 + 0.40 * rawBloom);
      p.set(Math.cos(a) * rr, Math.sin(a) * rr, 0.42).applyMatrix4(rm);
      const persp = 1.0 / (1.0 - p.z * 0.16);
      const col = Math.floor(((p.x * persp) / projScale + 0.5) * COLS);
      const row = Math.floor((0.5 - (p.y * persp) / projScale) * ROWS);
      if (col >= 0 && col < COLS && row >= 0 && row < ROWS) {
        const ci = row * COLS + col;
        this.zbuf[ci] = Math.max(this.zbuf[ci], p.z + 0.2);
        this.worldZBuf[ci] = p.z + 0.2;
        this.shadeBuf[ci] = 1.0;
        this.goldBuf[ci] = k < 12 ? 1.0 : 0.78;
      }
    }

    const target = system.target;
    const tCol = system.targetCol;
    const tSize = system.targetSize;
    const tAlpha = system.targetAlpha;
    const tSoft = system.targetSoftness;

    const glyphBaseSize = THREE.MathUtils.clamp((flowerWorldW / 4.2) * 13.0, 9.2, 15.8);
    const glowBaseSize = glyphBaseSize * 2.25;

    for (let row = 0; row < ROWS; row++) {
      const wy = centerY + halfFH - (row + 0.5) * cellH;
      for (let col = 0; col < COLS; col++) {
        const ci = row * COLS + col;
        const wx = -halfFW + (col + 0.5) * cellW;
        const i3 = ci * 3;
        const gi = GLOW_OFFSET + ci;
        const g3 = gi * 3;

        if (this.zbuf[ci] > -500 && this.cellGlyph[ci] > 0) {
          const s = this.shadeBuf[ci];
          const gold = this.goldBuf[ci];
          const li = this.layerBuf[ci];
          const wz = this.worldZBuf[ci] * 0.38;

          let r, g, b;
          if (gold > 0.35) {
            // Radiant golden-yellow heart (#FFE66D -> #FFF9C4)
            r = 1.0;
            g = THREE.MathUtils.lerp(0.80, 0.96, gold);
            b = THREE.MathUtils.lerp(0.28, 0.62, gold);
          } else {
            // High-contrast reference palette: deep velvet crimson -> electric magenta -> sakura pink -> pearl highlight
            if (s < 0.34) {
              const k = s / 0.34;
              r = THREE.MathUtils.lerp(0.28, 0.85, k);
              g = THREE.MathUtils.lerp(0.02, 0.08, k);
              b = THREE.MathUtils.lerp(0.14, 0.36, k);
            } else if (s < 0.70) {
              const k = (s - 0.34) / 0.36;
              r = THREE.MathUtils.lerp(0.85, 1.0, k);
              g = THREE.MathUtils.lerp(0.08, 0.44, k);
              b = THREE.MathUtils.lerp(0.36, 0.72, k);
            } else {
              const k = (s - 0.70) / 0.30;
              r = 1.0;
              g = THREE.MathUtils.lerp(0.44, 0.95, k);
              b = THREE.MathUtils.lerp(0.72, 0.98, k);
            }
          }

          target[i3] = wx;
          target[i3 + 1] = wy;
          target[i3 + 2] = wz + 0.06;
          tCol[i3] = r;
          tCol[i3 + 1] = g;
          tCol[i3 + 2] = b;
          tSize[ci] = glyphBaseSize * (0.90 + 0.22 * s);
          tAlpha[ci] = Math.min(1.0, 0.34 + 0.66 * s);
          tSoft[ci] = 0.0;

          target[g3] = wx;
          target[g3 + 1] = wy;
          target[g3 + 2] = wz - 0.10;
          tCol[g3] = r;
          tCol[g3 + 1] = g * 0.84;
          tCol[g3 + 2] = b * 0.96;
          tSize[gi] = glowBaseSize * (0.85 + 0.45 * s);
          tAlpha[gi] = 0.036 + 0.125 * s * s;
          tSoft[gi] = 0.96;
        } else {
          target[i3] = wx;
          target[i3 + 1] = wy;
          target[i3 + 2] = -0.5;
          tAlpha[ci] = 0.0;
          tSize[ci] = 1.0;

          target[g3] = wx;
          target[g3 + 1] = wy;
          target[g3 + 2] = -0.5;
          tAlpha[gi] = 0.0;
          tSize[gi] = 1.0;
        }
      }
    }
  }
}
