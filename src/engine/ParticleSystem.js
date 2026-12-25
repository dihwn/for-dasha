import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  attribute float aSoftness;

  uniform float uPixelRatio;
  uniform float uScaleFactor;
  uniform float uFocusDist;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSoftness;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float viewDist = max(-mvPosition.z, 0.5);

    // Subtle depth-of-field bokeh relative to z=0 plane
    float dofDist = abs(viewDist - uFocusDist);
    float dof = clamp(dofDist * 0.19, 0.0, 0.85);

    float pointSize = aSize * uScaleFactor * uPixelRatio * (1.0 + dof * 0.55) * (uFocusDist / viewDist);
    gl_PointSize = clamp(pointSize, 1.0, 68.0);

    // Slight attenuation out of focus for dreamy engraving depth
    vAlpha = aAlpha * (1.0 - dof * 0.28);
    vSoftness = clamp(aSoftness + dof * 0.35, 0.0, 1.0);
    vColor = aColor;

    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSoftness;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    // Sharp stipple dot with rich luminous halo for engraving points (softness ~ 0.15-0.4)
    // Smooth wide velvety glow for Kappi's eyes & soft auras (softness ~ 0.75-1.0)
    float sharpCore = pow(max(1.0 - d, 0.0), 1.85);
    float sharpHalo = exp(-d * d * 4.2) * 0.72;
    float crispDot = sharpCore * 0.95 + sharpHalo * 0.58;

    float softGlow = exp(-d * d * 2.45) * pow(max(1.0 - d, 0.0), 1.15);

    float shape = mix(crispDot, softGlow, vSoftness);
    float alpha = shape * vAlpha;
    if (alpha < 0.004) discard;

    // Luminous pearl hot-core for crisp engraving highlights
    vec3 col = vColor * (1.05 + sharpCore * (1.0 - vSoftness) * 0.35);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function getTelegramHaptic() {
  return window.Telegram?.WebApp?.HapticFeedback || null;
}

export class ParticleSystem {
  constructor(canvas, count = 20000) {
    this.canvas = canvas;
    this.count = count;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setClearColor(0x000000, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);

    this.focusDist = 12.0;
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    this.camera.position.set(0, 0, this.focusDist);

    // Typed simulation arrays (single shared pool across all acts)
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.target = new Float32Array(count * 3);
    this.col = new Float32Array(count * 3);
    this.targetCol = new Float32Array(count * 3);
    this.size = new Float32Array(count);
    this.targetSize = new Float32Array(count);
    this.alpha = new Float32Array(count);
    this.targetAlpha = new Float32Array(count);
    this.softness = new Float32Array(count);
    this.targetSoftness = new Float32Array(count);

    this.swayWeight = new Float32Array(count);
    this.phase = new Float32Array(count);
    this.speedMul = new Float32Array(count);
    // mode: 0 = anchored/spring target, 1 = free falling petal particle
    this.mode = new Uint8Array(count);
    // Free-falling offset/drift storage
    this.driftOrigin = new Float32Array(count * 3);
    this.driftMeta = new Float32Array(count * 4); // speedY, speedX, swayAmp, swayFreq

    // Initialize particles into a delicate dark ambient sphere so first frame is clean
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const r = 1.5 + Math.random() * 6.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      this.pos[i3] = r * Math.sin(phi) * Math.cos(theta);
      this.pos[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      this.pos[i3 + 2] = r * Math.cos(phi) * 0.45;
      this.target[i3] = this.pos[i3];
      this.target[i3 + 1] = this.pos[i3 + 1];
      this.target[i3 + 2] = this.pos[i3 + 2];
      this.col[i3] = 1;
      this.col[i3 + 1] = 1;
      this.col[i3 + 2] = 1;
      this.targetCol[i3] = 1;
      this.targetCol[i3 + 1] = 1;
      this.targetCol[i3 + 2] = 1;
      this.size[i] = 2.0;
      this.targetSize[i] = 2.0;
      this.alpha[i] = 0.0;
      this.targetAlpha[i] = 0.0;
      this.softness[i] = 0.35;
      this.targetSoftness[i] = 0.35;
      this.phase[i] = Math.random() * Math.PI * 2;
      this.speedMul[i] = 0.72 + Math.random() * 0.56;
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3);
    this.colAttr = new THREE.BufferAttribute(this.col, 3);
    this.sizeAttr = new THREE.BufferAttribute(this.size, 1);
    this.alphaAttr = new THREE.BufferAttribute(this.alpha, 1);
    this.softAttr = new THREE.BufferAttribute(this.softness, 1);

    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.alphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.softAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aColor', this.colAttr);
    this.geometry.setAttribute('aSize', this.sizeAttr);
    this.geometry.setAttribute('aAlpha', this.alphaAttr);
    this.geometry.setAttribute('aSoftness', this.softAttr);

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        uPixelRatio: { value: this.pixelRatio },
        uScaleFactor: { value: 1.0 },
        uFocusDist: { value: this.focusDist }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);

    // Simulation physics tuning
    this.springK = 28.0;
    this.damping = 0.84;
    this.colorLerp = 0.085;
    this.windAmp = 0.0;
    this.windFreq = 0.85;
    this.shimmerAmp = 0.0;
    this.enableParallax = false;

    // Pointer / Touch demagnetization state
    this.pointerActive = false;
    this.pointerDown = false;
    this.pointerNormX = 0;
    this.pointerNormY = 0;
    this.pointerX = 0;
    this.pointerY = 0;
    this.prevPointerX = 0;
    this.prevPointerY = 0;
    this.pointerVX = 0;
    this.pointerVY = 0;
    this.touchRadius = 1.25;
    this.touchStrength = 1.0;
    this.touchSwirl = 0.95;

    // Parallax group rotation
    this.rotX = 0;
    this.rotY = 0;
    this.targetRotX = 0;
    this.targetRotY = 0;

    // Haptics throttling
    this.lastSelectionHaptic = 0;
    this.touchHapticsEnabled = false;

    // Resize tracking
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.worldWidth = 5;
    this.worldHeight = 10;
    this.resize();
  }

  resize() {
    this.width = Math.max(window.innerWidth, 1);
    this.height = Math.max(window.innerHeight, 1);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);

    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    this.worldHeight = 2 * Math.tan(vFov / 2) * this.focusDist;
    this.worldWidth = this.worldHeight * this.camera.aspect;

    // Scale point sizes cleanly relative to an 844px mobile reference height
    const scaleFactor = THREE.MathUtils.clamp(this.height / 844, 0.72, 1.45);
    this.material.uniforms.uPixelRatio.value = this.pixelRatio;
    this.material.uniforms.uScaleFactor.value = scaleFactor;
  }

  getWorldBounds() {
    return {
      width: this.worldWidth,
      height: this.worldHeight,
      pixelWidth: this.width,
      pixelHeight: this.height
    };
  }

  worldToScreen(wx, wy, wz = 0) {
    const v = new THREE.Vector3(wx, wy, wz);
    v.project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.width,
      y: (-v.y * 0.5 + 0.5) * this.height
    };
  }

  screenToWorld(sx, sy) {
    const nx = (sx / this.width) * 2 - 1;
    const ny = -((sy / this.height) * 2 - 1);
    return {
      nx,
      ny,
      x: nx * (this.worldWidth * 0.5),
      y: ny * (this.worldHeight * 0.5)
    };
  }

  setPointer(sx, sy, active, isDown = false) {
    const w = this.screenToWorld(sx, sy);
    this.pointerNormX = w.nx;
    this.pointerNormY = w.ny;
    if (!this.pointerActive && active) {
      this.prevPointerX = w.x;
      this.prevPointerY = w.y;
    }
    this.pointerX = w.x;
    this.pointerY = w.y;
    this.pointerActive = active;
    this.pointerDown = isDown;

    if (this.enableParallax) {
      this.targetRotY = active ? w.nx * 0.14 : 0;
      this.targetRotX = active ? -w.ny * 0.10 : 0;
    }

    if (isDown && this.touchHapticsEnabled) {
      const now = performance.now();
      const speed = Math.hypot(this.pointerX - this.prevPointerX, this.pointerY - this.prevPointerY);
      if (speed > 0.04 && now - this.lastSelectionHaptic > 110) {
        this.lastSelectionHaptic = now;
        try {
          getTelegramHaptic()?.selectionChanged();
        } catch {
          // ignore outside Telegram
        }
      }
    }
  }

  clearPointer() {
    this.pointerActive = false;
    this.pointerDown = false;
    this.pointerVX *= 0.35;
    this.pointerVY *= 0.35;
    if (this.enableParallax) {
      this.targetRotX = 0;
      this.targetRotY = 0;
    }
  }

  setParallaxEnabled(enabled) {
    this.enableParallax = enabled;
    if (!enabled) {
      this.targetRotX = 0;
      this.targetRotY = 0;
    }
  }

  snapTargetsToCurrent() {
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      if (this.mode[i] === 1) {
        this.pos[i3] = this.driftOrigin[i3] + this.target[i3];
        this.pos[i3 + 1] = this.driftOrigin[i3 + 1] + this.target[i3 + 1];
        this.pos[i3 + 2] = this.driftOrigin[i3 + 2] + this.target[i3 + 2];
      } else {
        this.pos[i3] = this.target[i3];
        this.pos[i3 + 1] = this.target[i3 + 1];
        this.pos[i3 + 2] = this.target[i3 + 2];
      }
    }
    this.col.set(this.targetCol);
    this.size.set(this.targetSize);
    this.alpha.set(this.targetAlpha);
    this.softness.set(this.targetSoftness);
    this.vel.fill(0);
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
    this.softAttr.needsUpdate = true;
  }

  resetModes() {
    this.mode.fill(0);
    this.swayWeight.fill(0);
  }

  triggerVortexBurst(radialStrength = 5.6, swirlStrength = 7.2, zScatter = 2.8) {
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      const x = this.pos[i3];
      const y = this.pos[i3 + 1];
      const d = Math.hypot(x, y) + 0.18;
      const nx = x / d;
      const ny = y / d;
      const jitter = 0.6 + Math.random() * 0.9;
      const radial = radialStrength * jitter * (0.55 + Math.min(d, 3.0) * 0.2);
      const swirl = swirlStrength * jitter;
      this.vel[i3] += nx * radial - ny * swirl;
      this.vel[i3 + 1] += ny * radial + nx * swirl;
      this.vel[i3 + 2] += (Math.random() - 0.5) * zScatter * 2.0;
    }
  }

  update(dt, elapsed) {
    const clampedDt = Math.min(Math.max(dt, 0.001), 0.033);

    // Smooth pointer velocity
    if (this.pointerActive) {
      const rawVX = (this.pointerX - this.prevPointerX) / clampedDt;
      const rawVY = (this.pointerY - this.prevPointerY) / clampedDt;
      this.pointerVX = this.pointerVX * 0.55 + THREE.MathUtils.clamp(rawVX, -22, 22) * 0.45;
      this.pointerVY = this.pointerVY * 0.55 + THREE.MathUtils.clamp(rawVY, -22, 22) * 0.45;
      this.prevPointerX = this.pointerX;
      this.prevPointerY = this.pointerY;
    } else {
      this.pointerVX *= 0.85;
      this.pointerVY *= 0.85;
    }

    // Parallax damping
    this.rotX += (this.targetRotX - this.rotX) * 0.065;
    this.rotY += (this.targetRotY - this.rotY) * 0.065;
    this.points.rotation.x = this.rotX;
    this.points.rotation.y = this.rotY;

    const px = this.pointerX;
    const py = this.pointerY;
    const pvx = this.pointerVX;
    const pvy = this.pointerVY;
    const pSpeed = Math.hypot(pvx, pvy);
    const hasTouch = this.pointerActive && (this.pointerDown || pSpeed > 0.25);
    const touchR = this.touchRadius;
    const touchR2 = touchR * touchR;
    const tStr = this.touchStrength * (this.pointerDown ? 1.0 : 0.62);
    const tSwirl = this.touchSwirl;

    const pos = this.pos;
    const vel = this.vel;
    const target = this.target;
    const col = this.col;
    const targetCol = this.targetCol;
    const size = this.size;
    const targetSize = this.targetSize;
    const alpha = this.alpha;
    const targetAlpha = this.targetAlpha;
    const softness = this.softness;
    const targetSoftness = this.targetSoftness;
    const swayWeight = this.swayWeight;
    const phase = this.phase;
    const speedMul = this.speedMul;
    const mode = this.mode;
    const driftOrigin = this.driftOrigin;
    const driftMeta = this.driftMeta;

    const baseK = this.springK;
    const damp = Math.pow(this.damping, clampedDt * 60);
    const cLerp = 1 - Math.pow(1 - this.colorLerp, clampedDt * 60);
    const wAmp = this.windAmp;
    const wFreq = this.windFreq;
    const sAmp = this.shimmerAmp;

    const halfW = this.worldWidth * 0.5 + 1.1;
    const halfH = this.worldHeight * 0.5 + 1.2;

    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      let x = pos[i3];
      let y = pos[i3 + 1];
      let z = pos[i3 + 2];
      let vx = vel[i3];
      let vy = vel[i3 + 1];
      let vz = vel[i3 + 2];

      let tx, ty, tz;
      if (mode[i] === 1) {
        // Free-falling 3D petal cluster particle
        const i4 = i * 4;
        const dySpeed = driftMeta[i4];
        const dxSpeed = driftMeta[i4 + 1];
        const swAmp = driftMeta[i4 + 2];
        const swFreq = driftMeta[i4 + 3];

        // Advance anchor origin gently diagonally downward-left
        let ox = driftOrigin[i3] + dxSpeed * clampedDt;
        let oy = driftOrigin[i3 + 1] - dySpeed * clampedDt;
        let oz = driftOrigin[i3 + 2];

        // Wrap smoothly around screen edges
        if (oy < -halfH || ox < -halfW) {
          oy = halfH - Math.random() * 0.8;
          ox = -halfW * 0.25 + Math.random() * (halfW * 1.45);
          // Also teleport the particle so no streak flies across the screen
          x += ox - driftOrigin[i3];
          y += oy - driftOrigin[i3 + 1];
        }
        driftOrigin[i3] = ox;
        driftOrigin[i3 + 1] = oy;
        driftOrigin[i3 + 2] = oz;

        const ph = phase[i];
        const sway = Math.sin(elapsed * swFreq + ph) * swAmp;
        const tumble = Math.cos(elapsed * (swFreq * 1.25) + ph);
        tx = ox + target[i3] * (0.45 + 0.55 * Math.abs(tumble)) + sway;
        ty = oy + target[i3 + 1] * (0.55 + 0.45 * Math.sin(elapsed * swFreq * 1.1 + ph * 0.7));
        tz = oz + target[i3 + 2] + Math.sin(elapsed * swFreq * 0.9 + ph) * 0.14;
      } else {
        tx = target[i3];
        ty = target[i3 + 1];
        tz = target[i3 + 2];

        if (wAmp > 0.0001) {
          const sw = swayWeight[i];
          if (sw > 0.001) {
            const ph = phase[i];
            const gust = Math.sin(elapsed * wFreq + tx * 0.42 + ty * 0.28)
              + 0.42 * Math.sin(elapsed * (wFreq * 1.73) + ph * 0.35);
            tx += gust * wAmp * sw;
            ty += Math.cos(elapsed * (wFreq * 0.92) + tx * 0.55) * wAmp * 0.46 * sw;
            tz += Math.sin(elapsed * (wFreq * 1.15) + ty * 0.48) * wAmp * 0.6 * sw;
          }
        }
      }

      // Spring force pulling back to target
      const k = baseK * speedMul[i];
      vx += (tx - x) * k * clampedDt;
      vy += (ty - y) * k * clampedDt;
      vz += (tz - z) * (k * 0.9) * clampedDt;

      // Vortex + radial repulsion touch physics ("отмагничивание")
      if (hasTouch) {
        const dx = x - px;
        const dy = y - py;
        const dist2 = dx * dx + dy * dy;
        if (dist2 < touchR2 && dist2 > 0.00001) {
          const dist = Math.sqrt(dist2);
          const falloff = 1.0 - dist / touchR;
          const smooth = falloff * falloff;
          const invD = 1.0 / dist;
          const nx = dx * invD;
          const ny = dy * invD;

          // Radial push + tangential swirl + pointer drag wake
          const push = smooth * 22.0 * tStr;
          const swirlSign = ((i & 1) === 0 ? 1 : -1) * 0.28 + 0.72;
          const swirl = smooth * 18.5 * tStr * tSwirl * swirlSign;

          vx += (nx * push - ny * swirl + pvx * smooth * 0.55 * tStr) * clampedDt;
          vy += (ny * push + nx * swirl + pvy * smooth * 0.55 * tStr) * clampedDt;
          vz += smooth * Math.sin(phase[i] + elapsed * 3.0) * 7.5 * tStr * clampedDt;
        }
      }

      vx *= damp;
      vy *= damp;
      vz *= damp;

      x += vx * clampedDt;
      y += vy * clampedDt;
      z += vz * clampedDt;

      pos[i3] = x;
      pos[i3 + 1] = y;
      pos[i3 + 2] = z;
      vel[i3] = vx;
      vel[i3 + 1] = vy;
      vel[i3 + 2] = vz;

      // Smooth visual interpolation
      col[i3] += (targetCol[i3] - col[i3]) * cLerp;
      col[i3 + 1] += (targetCol[i3 + 1] - col[i3 + 1]) * cLerp;
      col[i3 + 2] += (targetCol[i3 + 2] - col[i3 + 2]) * cLerp;
      size[i] += (targetSize[i] - size[i]) * cLerp;
      softness[i] += (targetSoftness[i] - softness[i]) * cLerp;

      let ta = targetAlpha[i];
      if (sAmp > 0.001 && ta > 0.02) {
        ta *= 1.0 + Math.sin(elapsed * (1.8 + speedMul[i] * 1.4) + phase[i]) * sAmp;
      }
      alpha[i] += (ta - alpha[i]) * cLerp;
    }

    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
    this.softAttr.needsUpdate = true;

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.renderer.dispose();
  }
}
