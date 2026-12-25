/**
 * High-DPI OffscreenCanvas / 2D canvas stipple sampler for crisp Cyrillic text
 * and luminous button geometry inside the unified WebGL2 particle pool.
 */

function createCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Sample points from rendered text, prioritizing edges for sharp engraving legibility
 * while keeping smooth interior stippling.
 */
export function sampleTextPoints({
  text,
  targetCount,
  worldWidth,
  centerY = 0,
  centerZ = 0,
  fontWeight = 500,
  fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif',
  letterSpacing = 0,
  canvasWidth = 1280,
  canvasHeight = 320,
  fontSize = 156,
  edgeRatio = 0.56
}) {
  const canvas = createCanvas(canvasWidth, canvasHeight);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;

  // Manual letter spacing for broad compatibility across WebViews
  if (letterSpacing !== 0) {
    const chars = Array.from(text);
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + letterSpacing * (chars.length - 1);
    let cursorX = canvasWidth * 0.5 - totalW * 0.5;
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cursorX + widths[i] * 0.5, canvasHeight * 0.5);
      cursorX += widths[i] + letterSpacing;
    }
  } else {
    ctx.fillText(text, canvasWidth * 0.5, canvasHeight * 0.5);
  }

  const img = ctx.getImageData(0, 0, canvasWidth, canvasHeight).data;

  // Tight bounding box of rendered text
  let minX = canvasWidth;
  let maxX = 0;
  let minY = canvasHeight;
  let maxY = 0;
  const edgePixels = [];
  const innerPixels = [];

  for (let y = 1; y < canvasHeight - 1; y++) {
    for (let x = 1; x < canvasWidth - 1; x++) {
      const idx = (y * canvasWidth + x) * 4 + 3;
      const a = img[idx];
      if (a > 125) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        // Detect edge pixel via 4-neighborhood
        const up = img[((y - 1) * canvasWidth + x) * 4 + 3];
        const dn = img[((y + 1) * canvasWidth + x) * 4 + 3];
        const lt = img[(y * canvasWidth + (x - 1)) * 4 + 3];
        const rt = img[(y * canvasWidth + (x + 1)) * 4 + 3];
        const isEdge = up < 180 || dn < 180 || lt < 180 || rt < 180;
        if (isEdge) {
          edgePixels.push(x, y, a / 255);
        } else if ((x + y) % 2 === 0 || Math.random() < 0.35) {
          innerPixels.push(x, y, a / 255);
        }
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return { points: [], bounds: { w: worldWidth, h: 0.5 } };
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const scale = worldWidth / spanX;
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;

  const points = new Array(targetCount);
  const edgeCount = Math.floor(targetCount * edgeRatio);
  const numEdge = edgePixels.length / 3;
  const numInner = innerPixels.length / 3;

  for (let i = 0; i < targetCount; i++) {
    const pickEdge = (i < edgeCount && numEdge > 0) || numInner === 0;
    const arr = pickEdge ? edgePixels : innerPixels;
    const total = pickEdge ? numEdge : numInner;
    const pIdx = Math.floor(Math.random() * total) * 3;
    const px = arr[pIdx] + (Math.random() - 0.5) * 0.9;
    const py = arr[pIdx + 1] + (Math.random() - 0.5) * 0.9;
    const coverage = arr[pIdx + 2];

    points[i] = {
      x: (px - cx) * scale,
      y: centerY - (py - cy) * scale,
      z: centerZ + (Math.random() - 0.5) * 0.04,
      isEdge: pickEdge,
      coverage
    };
  }

  return {
    points,
    bounds: {
      w: spanX * scale,
      h: spanY * scale,
      cx: 0,
      cy: centerY
    }
  };
}

/**
 * Sample a luminous rounded-pill button composed of:
 *  - razor-crisp pure-white outline (double band for engraving depth)
 *  - ultra-soft glowing white aura halo around the pill
 *  - subtle luminous inner fill mist so the white pill feels cohesive on #000000
 *  - dense pure-white crisp "Открыть" text inside
 */
export function sampleButtonPoints({
  label = 'Открыть',
  targetCount = 9400,
  width = 2.38,
  height = 0.78,
  centerY = -1.0
}) {
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const r = halfH; // Full rounded pill ends
  const straightHalf = Math.max(halfW - r, 0);

  // Exact perimeter point on rounded rectangle pill
  const straightLen = straightHalf * 2;
  const arcLen = Math.PI * r;
  const perimeter = straightLen * 2 + arcLen * 2;

  function pointOnPill(t, offsetR = 0) {
    let s = ((t % 1) + 1) % 1 * perimeter;
    const rr = r + offsetR;
    if (s < straightLen) {
      // Top edge left -> right
      return {
        x: -straightHalf + s,
        y: halfH + offsetR,
        nx: 0,
        ny: 1
      };
    }
    s -= straightLen;
    if (s < arcLen) {
      // Right semicircle top -> bottom
      const a = Math.PI * 0.5 - (s / arcLen) * Math.PI;
      const nx = Math.cos(a);
      const ny = Math.sin(a);
      return {
        x: straightHalf + nx * rr,
        y: ny * rr,
        nx,
        ny
      };
    }
    s -= arcLen;
    if (s < straightLen) {
      // Bottom edge right -> left
      return {
        x: straightHalf - s,
        y: -halfH - offsetR,
        nx: 0,
        ny: -1
      };
    }
    s -= straightLen;
    // Left semicircle bottom -> top
    const a = -Math.PI * 0.5 - (s / arcLen) * Math.PI;
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    return {
      x: -straightHalf + nx * rr,
      y: ny * rr,
      nx,
      ny
    };
  }

  function isInsidePill(x, y) {
    const ax = Math.max(Math.abs(x) - straightHalf, 0);
    return ax * ax + y * y <= (r - 0.015) * (r - 0.015);
  }

  const labelCount = Math.floor(targetCount * 0.44);
  const crispBorderCount = Math.floor(targetCount * 0.30);
  const haloCount = Math.floor(targetCount * 0.14);
  const innerMistCount = targetCount - labelCount - crispBorderCount - haloCount;

  const textRes = sampleTextPoints({
    text: label,
    targetCount: labelCount,
    worldWidth: width * 0.54,
    centerY,
    centerZ: 0.05,
    fontWeight: 500,
    letterSpacing: 3,
    canvasWidth: 960,
    canvasHeight: 280,
    fontSize: 150,
    edgeRatio: 0.52
  });

  const points = [];

  // Crisp glowing label
  for (let i = 0; i < textRes.points.length; i++) {
    const p = textRes.points[i];
    points.push({
      x: p.x,
      y: p.y,
      z: p.z,
      role: 'label',
      isEdge: p.isEdge
    });
  }

  // Dense luminous white pill border
  for (let i = 0; i < crispBorderCount; i++) {
    const t = i / crispBorderCount + (Math.random() - 0.5) * (0.6 / crispBorderCount);
    // Double rim thickness for refined glowing white contour
    const jitter = (Math.random() - 0.5) * 0.028;
    const p = pointOnPill(t, jitter);
    points.push({
      x: p.x,
      y: centerY + p.y,
      z: 0.02 + (Math.random() - 0.5) * 0.03,
      role: 'border'
    });
  }

  // Soft white glowing halo expanding smoothly outward
  for (let i = 0; i < haloCount; i++) {
    const t = Math.random();
    const spread = Math.pow(Math.random(), 1.85) * 0.32;
    const side = Math.random() < 0.72 ? 1 : -0.65;
    const p = pointOnPill(t, spread * side);
    points.push({
      x: p.x,
      y: centerY + p.y,
      z: -0.10 - spread * 0.6,
      role: 'halo',
      falloff: 1.0 - spread / 0.32
    });
  }

  // Very subtle white inner frosted shimmer so the button reads as luminous white glass
  let placed = 0;
  let guard = 0;
  while (placed < innerMistCount && guard < innerMistCount * 5) {
    guard++;
    const x = (Math.random() * 2 - 1) * halfW;
    const y = (Math.random() * 2 - 1) * halfH;
    if (isInsidePill(x, y)) {
      points.push({
        x,
        y: centerY + y,
        z: -0.05 + (Math.random() - 0.5) * 0.04,
        role: 'mist'
      });
      placed++;
    }
  }

  return {
    points,
    bounds: {
      cx: 0,
      cy: centerY,
      w: width,
      h: height
    }
  };
}
