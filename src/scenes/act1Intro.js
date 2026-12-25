import { sampleTextPoints, sampleButtonPoints } from '../engine/textSampler.js';

/**
 * Act 1: Pure AMOLED black, luminous particle headline "Открывай! ;)"
 * above center and a luminous pure-white pill button "Открыть" below center.
 */
export function buildAct1(system) {
  const { width: W, height: H } = system.getWorldBounds();
  const count = system.count;

  // Responsive vertical framing for 9:16 and wider viewports
  const safeW = Math.min(W * 0.78, 4.1);
  const titleY = Math.min(H * 0.105, 1.08);
  const btnY = -Math.min(H * 0.105, 1.05);
  const btnW = Math.min(W * 0.56, 2.72);
  const btnH = btnW * 0.325;

  const titleCount = 8200;
  const buttonCount = 10000;
  const dustCount = count - titleCount - buttonCount;

  const titleRes = sampleTextPoints({
    text: 'Открывай! ;)',
    targetCount: titleCount,
    worldWidth: safeW,
    centerY: titleY,
    centerZ: 0.08,
    fontWeight: 500,
    letterSpacing: 2,
    canvasWidth: 1280,
    canvasHeight: 320,
    fontSize: 152,
    edgeRatio: 0.44
  });

  const btnRes = sampleButtonPoints({
    label: 'Открыть',
    targetCount: buttonCount,
    width: btnW,
    height: btnH,
    centerY: btnY
  });

  system.resetModes();
  system.setParallaxEnabled(false);
  system.springK = 26.0;
  system.damping = 0.84;
  system.colorLerp = 0.11;
  system.windAmp = 0.015;
  system.windFreq = 0.7;
  system.shimmerAmp = 0.08;
  system.touchRadius = 1.1;
  system.touchStrength = 0.62;
  system.touchSwirl = 0.85;
  system.touchHapticsEnabled = false;

  const target = system.target;
  const tCol = system.targetCol;
  const tSize = system.targetSize;
  const tAlpha = system.targetAlpha;
  const tSoft = system.targetSoftness;
  const sway = system.swayWeight;

  let idx = 0;

  // 1) Headline: luminous cool pearl-white dot engraving
  for (let i = 0; i < titleRes.points.length && idx < count; i++, idx++) {
    const p = titleRes.points[i];
    const i3 = idx * 3;
    target[i3] = p.x;
    target[i3 + 1] = p.y;
    target[i3 + 2] = p.z;

    // Cool pearl-white -> bright ice shimmer
    const t = Math.random();
    tCol[i3] = 0.95 + t * 0.05;
    tCol[i3 + 1] = 0.97 + t * 0.03;
    tCol[i3 + 2] = 1.0;

    tSize[idx] = p.isEdge ? 2.9 + Math.random() * 1.2 : 2.8 + Math.random() * 1.5;
    tAlpha[idx] = p.isEdge ? 0.36 + Math.random() * 0.16 : 0.25 + Math.random() * 0.14;
    tSoft[idx] = p.isEdge ? 0.24 : 0.42;
    sway[idx] = 0.24 + Math.random() * 0.22;
  }

  // 2) Luminous pure-white button "Открыть"
  for (let i = 0; i < btnRes.points.length && idx < count; i++, idx++) {
    const p = btnRes.points[i];
    const i3 = idx * 3;
    target[i3] = p.x;
    target[i3 + 1] = p.y;
    target[i3 + 2] = p.z;

    tCol[i3] = 1.0;
    tCol[i3 + 1] = 1.0;
    tCol[i3 + 2] = 1.0;

    if (p.role === 'label') {
      tSize[idx] = p.isEdge ? 2.8 + Math.random() * 1.0 : 2.6 + Math.random() * 1.1;
      tAlpha[idx] = p.isEdge ? 0.40 + Math.random() * 0.16 : 0.30 + Math.random() * 0.14;
      tSoft[idx] = 0.22;
      sway[idx] = 0.16;
    } else if (p.role === 'border') {
      tSize[idx] = 3.1 + Math.random() * 1.4;
      tAlpha[idx] = 0.34 + Math.random() * 0.16;
      tSoft[idx] = 0.30;
      sway[idx] = 0.15;
    } else if (p.role === 'halo') {
      tSize[idx] = 9.0 + Math.random() * 10.0;
      tAlpha[idx] = (0.068 + Math.random() * 0.05) * p.falloff;
      tSoft[idx] = 0.96;
      sway[idx] = 0.35;
    } else {
      // Frosted white inner glow so pill reads unmistakably white on AMOLED black
      tSize[idx] = 6.8 + Math.random() * 5.8;
      tAlpha[idx] = 0.052 + Math.random() * 0.032;
      tSoft[idx] = 0.92;
      sway[idx] = 0.14;
    }
  }

  // 3) Very sparse ambient dust for subtle 3D depth on AMOLED black
  for (let i = 0; i < dustCount && idx < count; i++, idx++) {
    const i3 = idx * 3;
    target[i3] = (Math.random() - 0.5) * W * 1.15;
    target[i3 + 1] = (Math.random() - 0.5) * H * 1.05;
    target[i3 + 2] = -2.2 + Math.random() * 3.8;

    tCol[i3] = 0.90;
    tCol[i3 + 1] = 0.93;
    tCol[i3 + 2] = 1.0;

    tSize[idx] = 1.5 + Math.random() * 2.2;
    tAlpha[idx] = 0.04 + Math.random() * 0.07;
    tSoft[idx] = 0.65;
    sway[idx] = 0.8 + Math.random() * 0.8;
  }

  return {
    buttonBounds: btnRes.bounds
  };
}

export function syncOpenButtonDOM(btnEl, system, bounds) {
  if (!btnEl || !bounds) return;
  const leftPt = system.worldToScreen(bounds.cx - bounds.w * 0.5, bounds.cy, 0);
  const rightPt = system.worldToScreen(bounds.cx + bounds.w * 0.5, bounds.cy, 0);
  const topPt = system.worldToScreen(bounds.cx, bounds.cy + bounds.h * 0.5, 0);
  const botPt = system.worldToScreen(bounds.cx, bounds.cy - bounds.h * 0.5, 0);

  const wPx = Math.max(rightPt.x - leftPt.x, 120) + 24;
  const hPx = Math.max(botPt.y - topPt.y, 48) + 20;
  const cxPx = (leftPt.x + rightPt.x) * 0.5;
  const cyPx = (topPt.y + botPt.y) * 0.5;

  btnEl.style.left = `${cxPx}px`;
  btnEl.style.top = `${cyPx}px`;
  btnEl.style.width = `${wPx}px`;
  btnEl.style.height = `${hPx}px`;
}
