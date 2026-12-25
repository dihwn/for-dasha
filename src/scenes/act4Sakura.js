import * as THREE from 'three';
import { sampleTextPoints } from '../engine/textSampler.js';

/**
 * Act 4: Masterpiece 3D Luminous Botanical Sakura Engraving + "ты лучшая"
 *
 * Total pool: 20,000 particles
 *  - ~3,600  Asymmetric 3D cubic-Bezier branches (woody plum/graphite #3D2A33..#755462 + soft rim)
 *  - ~11,600 Parametric 5-petal 3D notched sakura flowers & buds (#FFF9FB -> #FFC8DD -> #F28CB1 + #FFE8B6 stamens)
 *  - ~3,400  Pearl-pink stippled text "ты лучшая" balanced cleanly below the branch
 *  - ~1,400  (7%) Free-falling 3D notched petals & delicate luminous pollen drifting diagonally
 */

// Deterministic seeded PRNG so the sakura composition is art-directed & reproducible
function makeRng(seed = 20260412) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function evalCubicBezier(p0, p1, p2, p3, t, out) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  out.set(
    uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
    uuu * p0.z + 3 * uu * t * p1.z + 3 * u * tt * p2.z + ttt * p3.z
  );
  return out;
}

function evalCubicBezierTangent(p0, p1, p2, p3, t, out) {
  const u = 1 - t;
  out.set(
    3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
    3 * u * u * (p1.z - p0.z) + 6 * u * t * (p2.z - p1.z) + 3 * t * t * (p3.z - p2.z)
  ).normalize();
  return out;
}

function makeBranchCurve(pts, r0, r1, sway0, sway1, level, weight) {
  return {
    p0: new THREE.Vector3(...pts[0]),
    p1: new THREE.Vector3(...pts[1]),
    p2: new THREE.Vector3(...pts[2]),
    p3: new THREE.Vector3(...pts[3]),
    r0,
    r1,
    sway0,
    sway1,
    level,
    weight
  };
}

function getBranchPointAndFrame(branch, t) {
  const pos = evalCubicBezier(branch.p0, branch.p1, branch.p2, branch.p3, t, new THREE.Vector3());
  const tan = evalCubicBezierTangent(branch.p0, branch.p1, branch.p2, branch.p3, t, new THREE.Vector3());
  const upRef = Math.abs(tan.z) > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  const n1 = new THREE.Vector3().crossVectors(tan, upRef).normalize();
  const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
  const radius = THREE.MathUtils.lerp(branch.r0, branch.r1, Math.pow(t, 0.88));
  const sway = THREE.MathUtils.lerp(branch.sway0, branch.sway1, t);
  return { pos, tan, n1, n2, radius, sway };
}

/**
 * Sample a single notched sakura petal in local 2D/3D space:
 * u in [0, 1] (base -> tip), v in [-1, 1] (left margin -> right margin).
 * Includes the signature sakura apical cleft notch at the petal tip!
 */
function sampleSakuraPetalLocal(u, v, petalLen, petalMaxWidth, cupDepth) {
  // Natural teardrop width profile widening near outer third (u ~ 0.68)
  const widthProfile = Math.sin(Math.pow(u, 0.62) * Math.PI * 0.93) * (0.26 + 0.84 * Math.pow(u, 0.34));
  const halfW = petalMaxWidth * 0.5 * widthProfile;

  // Classic sakura heart-shaped notch at tip (sharp V-like dip centered at v = 0)
  const notchStrength = Math.pow(Math.max(u - 0.52, 0) / 0.48, 2.0);
  const notchDip = 0.215 * Math.exp(-(v * v) / 0.048) * notchStrength;
  const sideRound = 0.095 * v * v * notchStrength;

  const y = petalLen * (u - notchDip - sideRound);
  const x = v * halfW;

  // 3D cup concavity + subtle midrib groove for sculpted relief
  const z =
    cupDepth * (0.48 * u * u + 0.36 * v * v * Math.sin(u * Math.PI))
    - cupDepth * 0.16 * Math.exp(-(v * v) / 0.05) * u;

  return { x, y, z };
}

export function buildAct4Sakura(system) {
  const { width: W, height: H } = system.getWorldBounds();
  const count = system.count;
  const rng = makeRng(20260718);

  // Fit art-directed composition nicely on 9:16 mobile AND desktop screens
  const fit = Math.min(W / 4.59, H / 9.94);
  const sx = fit;
  const sy = fit;

  const branchCount = 3550;
  const blossomCount = 11650;
  const textCount = 3400;
  const fallingCount = count - branchCount - blossomCount - textCount; // 1400 = 7.0%

  // --- 1. Art-Directed Asymmetric Japanese Sakura Branches ---
  // Sweeps gracefully from lower-right edge up across the upper-center leaving
  // clean dark breathing room below y = -2.2 * sy for "ты лучшая".
  const branches = [
    // Level 0: Primary sweeping bough (graceful S-curve)
    makeBranchCurve(
      [[2.55, -1.65, -0.35], [1.20, -0.20, -0.10], [-0.45, 0.95, 0.12], [-1.92, 3.05, 0.05]],
      0.145, 0.022, 0.0, 0.72, 0, 1.35
    ),
    // Level 1: Secondary arching boughs
    // Upper-right sweeping fan
    makeBranchCurve(
      [[0.78, 0.12, -0.12], [1.28, 1.05, 0.04], [1.72, 1.72, 0.14], [2.10, 2.72, -0.04]],
      0.088, 0.016, 0.16, 0.88, 1, 0.62
    ),
    // Classic Japanese horizontal low-left bough (ikebana balance!)
    makeBranchCurve(
      [[0.92, -0.05, -0.14], [0.02, -0.12, 0.12], [-0.92, -0.58, 0.18], [-1.94, -0.40, 0.02]],
      0.082, 0.015, 0.15, 0.86, 1, 0.58
    ),
    // Tall crown bough reaching delicately toward upper center-right
    makeBranchCurve(
      [[-0.35, 1.08, 0.06], [0.05, 2.02, 0.18], [0.46, 2.86, 0.10], [0.96, 3.72, -0.08]],
      0.072, 0.014, 0.34, 0.96, 1, 0.50
    ),
    // Upper-left airy fork
    makeBranchCurve(
      [[-0.95, 1.72, 0.08], [-1.42, 1.56, 0.18], [-1.86, 1.38, 0.10], [-2.18, 1.66, -0.05]],
      0.054, 0.013, 0.45, 0.95, 1, 0.36
    ),
    // Lower-right slender reach
    makeBranchCurve(
      [[1.52, -0.60, -0.22], [1.76, -0.18, 0.02], [2.04, 0.16, 0.14], [2.20, 0.68, 0.06]],
      0.050, 0.012, 0.08, 0.68, 1, 0.32
    ),

    // Level 2: Fine tertiary twigs
    makeBranchCurve(
      [[1.12, -0.22, -0.12], [0.76, 0.42, 0.06], [0.35, 0.88, 0.16], [0.04, 1.38, 0.14]],
      0.036, 0.010, 0.22, 0.78, 2, 0.22
    ),
    makeBranchCurve(
      [[1.46, 1.34, 0.08], [1.14, 1.78, 0.20], [0.84, 2.15, 0.16], [0.58, 2.52, 0.08]],
      0.032, 0.009, 0.44, 0.92, 2, 0.20
    ),
    makeBranchCurve(
      [[1.76, 1.88, 0.10], [1.96, 1.52, 0.22], [2.12, 1.24, 0.14], [2.22, 1.00, 0.05]],
      0.028, 0.009, 0.56, 0.94, 2, 0.16
    ),
    makeBranchCurve(
      [[-0.25, -0.22, 0.10], [-0.46, -0.78, 0.22], [-0.62, -1.24, 0.18], [-0.90, -1.56, 0.08]],
      0.034, 0.009, 0.38, 0.92, 2, 0.22
    ),
    makeBranchCurve(
      [[-1.08, -0.48, 0.16], [-1.32, 0.08, 0.24], [-1.52, 0.46, 0.18], [-1.74, 0.80, 0.08]],
      0.032, 0.009, 0.56, 0.98, 2, 0.20
    ),
    makeBranchCurve(
      [[-0.78, 1.52, 0.10], [-0.58, 2.18, 0.22], [-0.42, 2.74, 0.14], [-0.28, 3.24, 0.02]],
      0.030, 0.009, 0.44, 0.98, 2, 0.18
    ),
    makeBranchCurve(
      [[0.18, 2.32, 0.15], [0.56, 2.28, 0.24], [0.94, 2.46, 0.18], [1.30, 2.74, 0.08]],
      0.028, 0.009, 0.56, 0.98, 2, 0.17
    ),
    makeBranchCurve(
      [[0.46, 2.98, 0.10], [0.12, 3.40, 0.20], [-0.14, 3.74, 0.12], [-0.42, 3.96, 0.04]],
      0.026, 0.009, 0.72, 1.0, 2, 0.15
    ),
    makeBranchCurve(
      [[-1.34, 2.28, 0.10], [-0.94, 2.74, 0.20], [-0.74, 3.08, 0.12], [-0.62, 3.42, 0.04]],
      0.026, 0.009, 0.60, 0.98, 2, 0.14
    ),
    makeBranchCurve(
      [[0.22, 0.52, 0.06], [0.58, 0.78, 0.22], [0.88, 1.06, 0.24], [1.14, 1.32, 0.12]],
      0.028, 0.009, 0.26, 0.74, 2, 0.15
    )
  ];

  // Apply responsive scale to branches
  for (const b of branches) {
    b.p0.multiply(new THREE.Vector3(sx, sy, fit));
    b.p1.multiply(new THREE.Vector3(sx, sy, fit));
    b.p2.multiply(new THREE.Vector3(sx, sy, fit));
    b.p3.multiply(new THREE.Vector3(sx, sy, fit));
    b.r0 *= fit;
    b.r1 *= fit;
  }

  system.resetModes();
  system.setParallaxEnabled(true);
  system.springK = 19.0;
  system.damping = 0.85;
  system.colorLerp = 0.065;
  system.windAmp = 0.075;
  system.windFreq = 0.72;
  system.shimmerAmp = 0.10;
  system.touchRadius = 1.25;
  system.touchStrength = 1.05;
  system.touchSwirl = 1.05;
  system.touchHapticsEnabled = true;

  const target = system.target;
  const tCol = system.targetCol;
  const tSize = system.targetSize;
  const tAlpha = system.targetAlpha;
  const tSoft = system.targetSoftness;
  const sway = system.swayWeight;
  const mode = system.mode;
  const driftOrigin = system.driftOrigin;
  const driftMeta = system.driftMeta;

  let idx = 0;

  // Allocate branch particles proportional to visual weight
  const totalBranchWeight = branches.reduce((acc, b) => acc + b.weight, 0);
  const branchAlloc = branches.map((b) => Math.max(40, Math.round((b.weight / totalBranchWeight) * branchCount)));
  // Adjust rounding drift on main bough
  const branchSum = branchAlloc.reduce((a, b) => a + b, 0);
  branchAlloc[0] += branchCount - branchSum;

  for (let bi = 0; bi < branches.length; bi++) {
    const b = branches[bi];
    const nPts = branchAlloc[bi];
    for (let i = 0; i < nPts && idx < count; i++, idx++) {
      // Slightly denser near base/mid for organic wood weight
      const t = Math.pow(rng(), 0.96);
      const { pos, n1, n2, radius, sway: sw } = getBranchPointAndFrame(b, t);

      // Bias slightly toward silhouette edges & front face so the dark branch reads cleanly
      let theta = rng() * Math.PI * 2;
      const edgeBias = rng() < 0.52;
      if (edgeBias) {
        // Concentrate around left/right rim for woodcut engraving contour
        theta = (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 0.95;
      }
      const rMul = 0.82 + rng() * 0.24;
      const px = pos.x + (n1.x * Math.cos(theta) + n2.x * Math.sin(theta)) * radius * rMul;
      const py = pos.y + (n1.y * Math.cos(theta) + n2.y * Math.sin(theta)) * radius * rMul;
      const pz = pos.z + (n1.z * Math.cos(theta) + n2.z * Math.sin(theta)) * radius * rMul;

      const i3 = idx * 3;
      target[i3] = px;
      target[i3 + 1] = py;
      target[i3 + 2] = pz;

      // Woody plum / warm graphite gradient (#4A313D -> #946A7C) with delicate luminous rim
      const tone = Math.min(1, (Math.sin(theta) * 0.38 + 0.48) + (edgeBias ? 0.30 : 0.0) + t * 0.14);
      const barkR = THREE.MathUtils.lerp(0.32, 0.66, tone);
      const barkG = THREE.MathUtils.lerp(0.21, 0.46, tone);
      const barkB = THREE.MathUtils.lerp(0.26, 0.54, tone);
      tCol[i3] = barkR;
      tCol[i3 + 1] = barkG;
      tCol[i3 + 2] = barkB;

      // Sculpted engraving bark stipple clearly visible on AMOLED #000000
      tSize[idx] = edgeBias ? 3.2 + rng() * 1.4 : 3.6 + rng() * 1.9;
      tAlpha[idx] = edgeBias ? 0.52 + rng() * 0.22 : 0.28 + rng() * 0.18;
      tSoft[idx] = edgeBias ? 0.28 : 0.58;
      sway[idx] = sw * 0.85;
    }
  }

  // --- 2. Art-Directed 3D Sakura Flowers & Buds ---
  // Hand-curated hero + mid + delicate tip blooms placed along branch curves so
  // individual 5-petal notched blossoms shine with unmistakable clarity (NO blobby cloud!).
  const flowerSpecs = [
    // [branchIdx, t, offsetX, offsetY, offsetZ, radius, tiltX, tiltY, rotZ, weight]
    // Hero foreground blooms (nearly facing camera so 5 notched petals read razor-sharp!)
    [0, 0.52, -0.05, 0.16, 0.34, 0.46, 0.22, -0.18, 0.35, 1.35],
    [2, 0.62, -0.12, -0.14, 0.36, 0.44, 0.20, 0.22, 0.90, 1.32],
    [1, 0.52, 0.12, 0.14, 0.32, 0.42, -0.24, -0.20, 0.15, 1.25],
    [0, 0.78, 0.08, 0.16, 0.32, 0.41, 0.28, 0.14, 1.12, 1.22],
    [3, 0.52, -0.12, 0.12, 0.34, 0.43, -0.18, 0.26, 0.58, 1.26],

    // Rich secondary cluster blooms (varied 3D tilts for volume)
    [0, 0.34, 0.12, 0.22, 0.22, 0.34, 0.46, -0.35, 0.80, 1.0],
    [0, 0.65, -0.22, -0.12, 0.24, 0.35, -0.40, 0.30, 0.22, 1.02],
    [0, 0.92, -0.10, 0.12, 0.24, 0.32, 0.36, -0.28, 1.40, 0.92],
    [0, 0.99, 0.02, 0.10, 0.16, 0.25, 0.55, 0.20, 0.45, 0.74],

    [1, 0.28, -0.16, 0.14, 0.20, 0.33, 0.42, 0.38, 0.62, 0.95],
    [1, 0.76, 0.14, -0.10, 0.22, 0.36, -0.32, -0.42, 1.15, 1.02],
    [1, 0.96, 0.04, 0.14, 0.16, 0.28, 0.48, -0.34, 0.28, 0.80],

    [2, 0.24, 0.06, -0.20, 0.24, 0.31, 0.50, -0.24, 0.50, 0.88],
    [2, 0.84, -0.14, 0.12, 0.22, 0.35, -0.36, 0.34, 0.10, 0.98],
    [2, 0.98, -0.06, -0.06, 0.18, 0.27, 0.44, 0.40, 0.88, 0.78],

    [3, 0.26, 0.20, 0.08, 0.20, 0.32, 0.40, -0.32, 1.02, 0.90],
    [3, 0.76, -0.12, 0.16, 0.22, 0.34, -0.38, 0.24, 0.42, 0.96],
    [3, 0.98, 0.06, 0.12, 0.18, 0.26, 0.52, -0.30, 0.72, 0.74],

    [4, 0.64, -0.08, -0.14, 0.26, 0.31, 0.34, 0.38, 0.16, 0.86],
    [4, 0.98, -0.04, 0.12, 0.20, 0.25, -0.46, 0.28, 1.24, 0.70],

    [5, 0.58, -0.08, 0.12, 0.24, 0.30, 0.38, -0.36, 0.66, 0.84],
    [5, 0.98, 0.04, 0.10, 0.18, 0.24, -0.50, -0.26, 0.96, 0.68],

    // Tertiary twig blossoms
    [6, 0.60, -0.10, 0.14, 0.26, 0.30, 0.32, 0.32, 0.44, 0.82],
    [6, 0.98, 0.02, 0.12, 0.22, 0.28, -0.28, -0.30, 1.08, 0.78],
    [7, 0.92, -0.08, 0.10, 0.26, 0.31, 0.30, -0.34, 0.24, 0.84],
    [8, 0.88, 0.06, -0.06, 0.24, 0.26, -0.44, 0.22, 0.76, 0.72],
    [9, 0.66, 0.10, -0.12, 0.26, 0.29, 0.34, -0.28, 0.54, 0.80],
    [9, 0.98, -0.04, -0.10, 0.22, 0.25, -0.36, 0.32, 1.32, 0.70],
    [10, 0.90, -0.06, 0.10, 0.24, 0.30, 0.28, 0.38, 0.82, 0.82],
    [11, 0.92, 0.06, 0.08, 0.24, 0.28, -0.32, -0.28, 0.18, 0.76],
    [12, 0.94, 0.04, 0.10, 0.24, 0.27, 0.42, 0.24, 0.94, 0.74],
    [13, 0.92, -0.06, 0.08, 0.22, 0.25, -0.38, 0.36, 0.48, 0.70],
    [14, 0.94, -0.04, 0.08, 0.22, 0.26, 0.36, -0.22, 1.18, 0.70],
    [15, 0.88, 0.08, 0.10, 0.28, 0.33, 0.26, 0.24, 0.60, 0.88]
  ];

  // Buds tucked organically near twig tips and branch axils
  const budSpecs = [
    [0, 0.20, -0.16, 0.18, 0.18, 0.14],
    [0, 0.44, 0.20, -0.14, 0.16, 0.12],
    [1, 0.42, -0.20, -0.08, 0.16, 0.12],
    [2, 0.46, 0.10, 0.18, 0.18, 0.13],
    [3, 0.40, -0.18, -0.06, 0.18, 0.12],
    [4, 0.35, -0.10, 0.16, 0.16, 0.11],
    [5, 0.32, 0.14, -0.10, 0.14, 0.11],
    [6, 0.36, 0.12, -0.08, 0.16, 0.11],
    [7, 0.48, 0.14, 0.08, 0.16, 0.11],
    [9, 0.42, -0.14, -0.08, 0.16, 0.11],
    [10, 0.52, -0.12, -0.10, 0.14, 0.11],
    [12, 0.56, 0.10, -0.10, 0.14, 0.11],
    [13, 0.52, -0.12, 0.10, 0.14, 0.11],
    [14, 0.48, 0.10, -0.08, 0.13, 0.10]
  ];

  const budBudget = 920;
  const openFlowerBudget = blossomCount - budBudget;
  const totalFlowerWeight = flowerSpecs.reduce((acc, f) => acc + f[9], 0);
  const flowerAlloc = flowerSpecs.map((f) => Math.round((f[9] / totalFlowerWeight) * openFlowerBudget));
  flowerAlloc[0] += openFlowerBudget - flowerAlloc.reduce((a, b) => a + b, 0);

  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const pLocal = new THREE.Vector3();

  for (let fi = 0; fi < flowerSpecs.length; fi++) {
    const [bIdx, t, ox, oy, oz, radRaw, tiltX, tiltY, rotZ] = flowerSpecs[fi];
    const b = branches[bIdx];
    const { pos: bPos, sway: bSway } = getBranchPointAndFrame(b, t);

    const cx = bPos.x + ox * fit;
    const cy = bPos.y + oy * fit;
    const cz = bPos.z + oz * fit;
    const flowerR = radRaw * fit;
    const petalMaxW = flowerR * 0.72;
    const cupD = flowerR * 0.34;

    euler.set(tiltX, tiltY, rotZ, 'YXZ');
    quat.setFromEuler(euler);

    const nPts = flowerAlloc[fi];
    for (let i = 0; i < nPts && idx < count; i++, idx++) {
      const i3 = idx * 3;
      const roleRoll = rng();

      if (roleRoll < 0.095) {
        // Stamen filaments + tiny cream-gold anther sparks (#FFE8B6) in flower heart!
        const stAngle = rng() * Math.PI * 2;
        const isTip = rng() < 0.62;
        const sr = isTip ? flowerR * (0.14 + rng() * 0.14) : flowerR * (0.04 + rng() * 0.16);
        pLocal.set(
          Math.cos(stAngle) * sr,
          Math.sin(stAngle) * sr,
          cupD * 0.42 + (isTip ? flowerR * (0.07 + rng() * 0.08) : flowerR * rng() * 0.06)
        ).applyQuaternion(quat);

        target[i3] = cx + pLocal.x;
        target[i3 + 1] = cy + pLocal.y;
        target[i3 + 2] = cz + pLocal.z;

        if (isTip) {
          // Cream-gold anther spark (#FFE8B6)
          tCol[i3] = 1.0;
          tCol[i3 + 1] = 0.91;
          tCol[i3 + 2] = 0.71;
          tSize[idx] = 3.4 + rng() * 1.6;
          tAlpha[idx] = 0.78 + rng() * 0.22;
          tSoft[idx] = 0.24;
        } else {
          // Soft warm rose core glow radiating inside flower heart
          tCol[i3] = 0.96;
          tCol[i3 + 1] = 0.55;
          tCol[i3 + 2] = 0.72;
          tSize[idx] = 6.2 + rng() * 3.8;
          tAlpha[idx] = 0.18 + rng() * 0.12;
          tSoft[idx] = 0.86;
        }
        sway[idx] = bSway + 0.08;
        continue;
      }

      // 5 distinct petals spaced evenly around the center
      const pIdx = i % 5;
      const petalAngle = pIdx * ((Math.PI * 2) / 5) + (rng() - 0.5) * 0.015;
      const cosA = Math.cos(petalAngle);
      const sinA = Math.sin(petalAngle);

      let u, v, isContour = false;
      if (roleRoll < 0.62) {
        // High-density engraved petal contour + crisp apical notch!
        isContour = true;
        const edgePick = rng();
        if (edgePick < 0.44) {
          // Left margin
          u = 0.08 + rng() * 0.92;
          v = -1.0 + rng() * 0.08;
        } else if (edgePick < 0.88) {
          // Right margin
          u = 0.08 + rng() * 0.92;
          v = 1.0 - rng() * 0.08;
        } else {
          // Outer notched rim
          u = 0.94 + rng() * 0.06;
          v = rng() * 2.0 - 1.0;
        }
      } else {
        // Delicate interior stipple & subtle radial engraving lines
        const isVein = rng() < 0.45;
        u = 0.10 + Math.pow(rng(), 0.78) * 0.86;
        if (isVein) {
          const veinIdx = Math.floor(rng() * 5) - 2; // -2..2
          v = veinIdx * 0.34 + (rng() - 0.5) * 0.10;
        } else {
          v = (rng() * 2 - 1) * 0.90;
        }
      }

      const lp = sampleSakuraPetalLocal(u, v, flowerR, petalMaxW, cupD);
      // Rotate petal within flower plane
      const rx = lp.x * cosA - lp.y * sinA;
      const ry = lp.x * sinA + lp.y * cosA;
      pLocal.set(rx, ry, lp.z).applyQuaternion(quat);

      target[i3] = cx + pLocal.x;
      target[i3 + 1] = cy + pLocal.y;
      target[i3 + 2] = cz + pLocal.z;

      // Refined sakura palette gradient:
      // Core (#F28CB1) -> mid pale pink (#FFC8DD) -> pearl blush tip (#FFF2F7)
      const grad = Math.min(1, Math.max(0, u * 0.85 + Math.abs(v) * 0.18 + (isContour ? 0.14 : 0.0)));
      if (grad < 0.52) {
        const k = grad / 0.52;
        tCol[i3] = THREE.MathUtils.lerp(0.95, 1.0, k);
        tCol[i3 + 1] = THREE.MathUtils.lerp(0.46, 0.72, k);
        tCol[i3 + 2] = THREE.MathUtils.lerp(0.64, 0.84, k);
      } else {
        const k = (grad - 0.52) / 0.48;
        tCol[i3] = 1.0;
        tCol[i3 + 1] = THREE.MathUtils.lerp(0.72, 0.90, k);
        tCol[i3 + 2] = THREE.MathUtils.lerp(0.84, 0.95, k);
      }

      if (isContour) {
        tSize[idx] = 2.75 + rng() * 1.15;
        tAlpha[idx] = 0.52 + rng() * 0.22;
        tSoft[idx] = 0.26;
      } else {
        tSize[idx] = 4.0 + rng() * 1.9;
        tAlpha[idx] = 0.24 + rng() * 0.15;
        tSoft[idx] = 0.68;
      }
      sway[idx] = bSway + 0.06;
    }
  }

  // Closed & half-open 3D teardrop buds
  const perBud = Math.floor(budBudget / budSpecs.length);
  for (let bi = 0; bi < budSpecs.length; bi++) {
    const [bIdx, t, ox, oy, oz, radRaw] = budSpecs[bi];
    const b = branches[bIdx];
    const { pos: bPos, sway: bSway } = getBranchPointAndFrame(b, t);
    const cx = bPos.x + ox * fit;
    const cy = bPos.y + oy * fit;
    const cz = bPos.z + oz * fit;
    const br = radRaw * fit;

    euler.set((rng() - 0.5) * 0.6, (rng() - 0.5) * 0.6, rng() * Math.PI * 2);
    quat.setFromEuler(euler);

    const nPts = bi === budSpecs.length - 1 ? budBudget - perBud * (budSpecs.length - 1) : perBud;
    for (let i = 0; i < nPts && idx < count; i++, idx++) {
      const u = rng();
      const phi = rng() * Math.PI * 2;
      const w = Math.sin(u * Math.PI) * (0.48 + 0.18 * (1 - u)) * br;
      pLocal.set(Math.cos(phi) * w * 0.72, u * br * 1.45, Math.sin(phi) * w * 0.72).applyQuaternion(quat);

      const i3 = idx * 3;
      target[i3] = cx + pLocal.x;
      target[i3 + 1] = cy + pLocal.y;
      target[i3 + 2] = cz + pLocal.z;

      tCol[i3] = THREE.MathUtils.lerp(0.95, 1.0, u);
      tCol[i3 + 1] = THREE.MathUtils.lerp(0.55, 0.82, u);
      tCol[i3 + 2] = THREE.MathUtils.lerp(0.70, 0.89, u);

      tSize[idx] = 2.9 + rng() * 1.3;
      tAlpha[idx] = 0.46 + rng() * 0.22;
      tSoft[idx] = 0.34;
      sway[idx] = bSway + 0.08;
    }
  }

  // --- 3. Particle Text "ты лучшая" (balanced cleanly beneath the branch) ---
  const textY = -Math.min(H * 0.335, 3.35);
  const textW = Math.min(W * 0.68, 3.45);
  const textRes = sampleTextPoints({
    text: 'ты лучшая',
    targetCount: textCount,
    worldWidth: textW,
    centerY: textY,
    centerZ: 0.35,
    fontWeight: 400,
    letterSpacing: 4,
    canvasWidth: 1200,
    canvasHeight: 280,
    fontSize: 148,
    edgeRatio: 0.45
  });

  for (let i = 0; i < textRes.points.length && idx < count; i++, idx++) {
    const p = textRes.points[i];
    const i3 = idx * 3;
    target[i3] = p.x;
    target[i3 + 1] = p.y;
    target[i3 + 2] = p.z;

    // Luminous pearl-pink glow (#FFF0F6 -> #FFC4DC)
    const k = rng();
    tCol[i3] = 1.0;
    tCol[i3 + 1] = THREE.MathUtils.lerp(0.77, 0.92, k);
    tCol[i3 + 2] = THREE.MathUtils.lerp(0.86, 0.96, k);

    tSize[idx] = p.isEdge ? 2.95 + rng() * 1.1 : 2.85 + rng() * 1.3;
    tAlpha[idx] = p.isEdge ? 0.36 + rng() * 0.16 : 0.24 + rng() * 0.13;
    tSoft[idx] = p.isEdge ? 0.22 : 0.42;
    sway[idx] = 0.06;
  }

  // --- 4. Free-Falling 3D Petals (~7% of pool: miniature notched petals + delicate pollen) ---
  const numPetals = 44;
  const ptsPerPetal = 27; // 1188 particles as actual drifting petal shapes
  const petalGroupEnd = Math.min(idx + numPetals * ptsPerPetal, count);

  for (let pi = 0; pi < numPetals && idx < petalGroupEnd; pi++) {
    const ox = (rng() - 0.35) * W * 1.25;
    const oy = (rng() - 0.5) * H * 1.15;
    const oz = -0.7 + rng() * 2.1;
    const pLen = (0.14 + rng() * 0.10) * fit;
    const pWid = pLen * 0.72;
    const rot = rng() * Math.PI * 2;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    const dySpeed = 0.30 + rng() * 0.34;
    const dxSpeed = -(0.14 + rng() * 0.22);
    const swAmp = 0.22 + rng() * 0.28;
    const swFreq = 0.75 + rng() * 0.65;

    for (let k = 0; k < ptsPerPetal && idx < count; k++, idx++) {
      // Sample around miniature notched petal silhouette
      let u, v;
      if (k < 19) {
        u = 0.08 + rng() * 0.92;
        v = k < 9 ? -0.95 + rng() * 0.12 : k < 18 ? 0.95 - rng() * 0.12 : rng() * 1.8 - 0.9;
      } else {
        u = 0.18 + rng() * 0.74;
        v = (rng() * 2 - 1) * 0.72;
      }
      const lp = sampleSakuraPetalLocal(u, v, pLen, pWid, pLen * 0.24);
      const i3 = idx * 3;
      const i4 = idx * 4;

      // Local offset around driftOrigin
      target[i3] = lp.x * cosR - lp.y * sinR;
      target[i3 + 1] = lp.x * sinR + lp.y * cosR;
      target[i3 + 2] = lp.z;

      mode[idx] = 1;
      driftOrigin[i3] = ox;
      driftOrigin[i3 + 1] = oy;
      driftOrigin[i3 + 2] = oz;
      driftMeta[i4] = dySpeed;
      driftMeta[i4 + 1] = dxSpeed;
      driftMeta[i4 + 2] = swAmp;
      driftMeta[i4 + 3] = swFreq;
      system.phase[idx] = pi * 1.37;

      const grad = Math.min(1, u);
      tCol[i3] = 1.0;
      tCol[i3 + 1] = THREE.MathUtils.lerp(0.75, 0.97, grad);
      tCol[i3 + 2] = THREE.MathUtils.lerp(0.85, 0.99, grad);
      tSize[idx] = 2.7 + rng() * 1.2;
      tAlpha[idx] = 0.46 + rng() * 0.24;
      tSoft[idx] = 0.30;
    }
  }

  // Remaining drifting micro-sparks (delicate ambient stardust drifting with wind)
  while (idx < count) {
    const i3 = idx * 3;
    const i4 = idx * 4;
    mode[idx] = 1;
    driftOrigin[i3] = (rng() - 0.5) * W * 1.25;
    driftOrigin[i3 + 1] = (rng() - 0.5) * H * 1.15;
    driftOrigin[i3 + 2] = -1.6 + rng() * 3.0;
    driftMeta[i4] = 0.16 + rng() * 0.28;
    driftMeta[i4 + 1] = -(0.06 + rng() * 0.16);
    driftMeta[i4 + 2] = 0.12 + rng() * 0.24;
    driftMeta[i4 + 3] = 0.5 + rng() * 0.6;
    target[i3] = 0;
    target[i3 + 1] = 0;
    target[i3 + 2] = 0;

    const isGold = rng() < 0.28;
    tCol[i3] = 1.0;
    tCol[i3 + 1] = isGold ? 0.91 : 0.85;
    tCol[i3 + 2] = isGold ? 0.72 : 0.93;
    tSize[idx] = 2.2 + rng() * 2.0;
    tAlpha[idx] = 0.22 + rng() * 0.22;
    tSoft[idx] = 0.65;
    idx++;
  }
}
