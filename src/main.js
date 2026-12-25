import './style.css';
import { ParticleSystem, getTelegramHaptic } from './engine/ParticleSystem.js';
import { buildAct1, syncOpenButtonDOM } from './scenes/act1Intro.js';
import { KappiRig, ACT2_LINES, configureAct2Physics } from './scenes/act2Kappi.js';
import { createTyper, highlightPython, configureAct3Physics } from './scenes/act3Coding.js';
import { buildAct4Sakura } from './scenes/act4Sakura.js';

// --- 1. Telegram WebApp Initialization ---
const tg = window.Telegram?.WebApp || null;
try {
  if (tg) {
    tg.ready();
    tg.expand();
    tg.setHeaderColor('#000000');
    tg.setBackgroundColor('#000000');
    tg.setBottomBarColor?.('#000000');
    tg.disableVerticalSwipes?.();
  }
} catch {
  // Safe outside Telegram
}

function hapticImpact(style) {
  try {
    getTelegramHaptic()?.impactOccurred(style);
  } catch {
    // ignore outside Telegram
  }
}

// --- 2. DOM References ---
const canvas = document.getElementById('scene');
const openBtn = document.getElementById('open-btn');
const dialogueEl = document.getElementById('dialogue');
const codeWindowEl = document.getElementById('code-window');
const codeContentEl = document.getElementById('code-content');
const codeCursorEl = document.getElementById('code-cursor');

// --- 3. Unified WebGL2 Particle Engine (20,000 particles) ---
const system = new ParticleSystem(canvas, 20000);
const kappi = new KappiRig(20000);

// --- 4. State Machine ---
let currentAct = 1;
let actTime = 0;
let act1Bounds = null;

// Act 2 state
let act2Shocked = false;
let act2LineIdx = -1;
let act2TypedChars = 0;
let act2TypeTimer = 0;
let act2LineHoldTimer = 0;
let act2FadingLine = false;

// Act 3 state
let typer = null;
let act3Phase = 'typing'; // 'typing' | 'done' | 'dissolve'
let act3DoneTimer = 0;
let act3SaccadeTimer = 0;
let act3TargetLookX = -0.35;
let act3TargetLookY = -0.22;
let act3LookX = 0;
let act3LookY = 0;

function clearOverlays() {
  openBtn.classList.remove('active');
  dialogueEl.classList.remove('visible', 'compact-top');
  dialogueEl.textContent = '';
  codeWindowEl.classList.remove('visible');
  codeCursorEl.classList.remove('hidden');
}

function enterAct1(instant = false) {
  currentAct = 1;
  actTime = 0;
  clearOverlays();
  const res = buildAct1(system);
  act1Bounds = res.buttonBounds;
  syncOpenButtonDOM(openBtn, system, act1Bounds);
  openBtn.classList.add('active');
  if (instant) {
    system.snapTargetsToCurrent();
  }
}

function enterAct2() {
  currentAct = 2;
  actTime = 0;
  clearOverlays();
  configureAct2Physics(system);
  system.triggerVortexBurst(5.8, 7.6, 3.0);

  act2Shocked = false;
  act2LineIdx = -1;
  act2TypedChars = 0;
  act2TypeTimer = 0;
  act2LineHoldTimer = 0;
  act2FadingLine = false;
}

function enterAct3() {
  currentAct = 3;
  actTime = 0;
  dialogueEl.classList.remove('visible', 'compact-top');
  dialogueEl.textContent = '';
  openBtn.classList.remove('active');
  configureAct3Physics(system);

  act3Phase = 'typing';
  act3DoneTimer = 0;
  act3SaccadeTimer = 0.25;
  act3TargetLookX = -0.32;
  act3TargetLookY = -0.28;
  act3LookX = 0;
  act3LookY = 0;

  codeContentEl.innerHTML = '';
  codeCursorEl.classList.remove('hidden');
  codeWindowEl.classList.add('visible');

  typer = createTyper({
    onTick(fullText, tickIdx) {
      codeContentEl.innerHTML = highlightPython(fullText);
      if (tickIdx % 7 === 0) {
        hapticImpact('light');
      }
    },
    onDone() {
      act3Phase = 'done';
      act3DoneTimer = 0;
      codeCursorEl.classList.add('hidden');
      dialogueEl.classList.add('compact-top');
      dialogueEl.textContent = 'Фух, успел.. запускаю!';
      dialogueEl.classList.add('visible');
      hapticImpact('light');
    }
  });
}

function enterAct4(instant = false) {
  currentAct = 4;
  actTime = 0;
  clearOverlays();
  if (!instant) {
    system.triggerVortexBurst(6.2, 8.2, 3.4);
  }
  buildAct4Sakura(system);
  if (instant) {
    system.snapTargetsToCurrent();
  }
}

// --- 5. Pointer / Touch Physics & Open Button Handling ---
let btnDownPos = null;

openBtn.addEventListener('pointerdown', (e) => {
  if (currentAct !== 1) return;
  btnDownPos = { x: e.clientX, y: e.clientY };
  system.setPointer(e.clientX, e.clientY, true, true);
});

openBtn.addEventListener('pointermove', (e) => {
  system.setPointer(e.clientX, e.clientY, true, e.buttons > 0 || btnDownPos !== null);
});

openBtn.addEventListener('pointerup', (e) => {
  if (currentAct !== 1) return;
  const dist = btnDownPos ? Math.hypot(e.clientX - btnDownPos.x, e.clientY - btnDownPos.y) : 0;
  btnDownPos = null;
  system.clearPointer();
  if (dist < 16) {
    hapticImpact('medium');
    enterAct2();
  }
});

openBtn.addEventListener('pointercancel', () => {
  btnDownPos = null;
  system.clearPointer();
});

// Keyboard accessibility fallback
openBtn.addEventListener('click', (e) => {
  if (currentAct === 1 && e.detail === 0) {
    hapticImpact('medium');
    enterAct2();
  }
});

// Global canvas touch/drag demagnetization on ALL acts
window.addEventListener('pointerdown', (e) => {
  if (e.target === openBtn) return;
  system.setPointer(e.clientX, e.clientY, true, true);
});

window.addEventListener('pointermove', (e) => {
  system.setPointer(e.clientX, e.clientY, true, e.buttons > 0 || e.pointerType === 'touch');
});

window.addEventListener('pointerup', () => {
  system.clearPointer();
});

window.addEventListener('pointercancel', () => {
  system.clearPointer();
});

window.addEventListener('pointerleave', () => {
  system.clearPointer();
});

// Responsive resize handling
let resizeRaf = null;
window.addEventListener('resize', () => {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    system.resize();
    if (currentAct === 1) {
      const res = buildAct1(system);
      act1Bounds = res.buttonBounds;
      syncOpenButtonDOM(openBtn, system, act1Bounds);
    } else if (currentAct === 4) {
      buildAct4Sakura(system);
    }
  });
});

// --- 6. Smooth Main Animation Loop ---
let lastTime = performance.now();
let elapsed = 0;

function tick(now) {
  const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.033);
  const dtMs = dt * 1000;
  lastTime = now;
  elapsed += dt;
  actTime += dt;

  const { height: H } = system.getWorldBounds();

  if (currentAct === 2) {
    // Choreography:
    // 0.00 - 0.65s: swirl in while looking slightly aside
    // 0.65 - 1.10s: 0.45s unaware glance to the side
    // 1.10s+:       SNAP to center, shocked widened eyes + 'o' mouth + heavy haptic!
    const shockStart = 1.10;
    let lookX = 0.28;
    let lookY = 0.08;
    let eyeScaleX = 0.96;
    let eyeScaleY = 0.96;
    let mouthShock = 0;

    if (actTime >= shockStart) {
      if (!act2Shocked) {
        act2Shocked = true;
        hapticImpact('heavy');
        act2LineIdx = 0;
        act2TypedChars = 0;
        act2TypeTimer = 0.14;
        dialogueEl.textContent = '';
        dialogueEl.classList.add('visible');
      }
      const s = actTime - shockStart;
      // Snappy eye centering & shocked spring overshoot
      const snap = Math.min(1, s * 10);
      lookX = 0.28 * (1 - snap);
      lookY = 0.08 * (1 - snap);
      const bounce = Math.exp(-s * 6.5) * Math.sin(s * 24) * 0.16;
      const widen = s < 1.35 ? 1.24 + bounce : Math.max(1.04, 1.24 - (s - 1.35) * 0.18);
      eyeScaleX = widen;
      eyeScaleY = widen * 1.03;
      // Snap cleanly into 'o' on shock, then relax smoothly back to gentle smile on line 2
      if (act2LineIdx >= 1) {
        mouthShock = Math.max(0, mouthShock * 0.0);
      } else {
        mouthShock = s < 1.7 ? Math.min(1, s * 12) : Math.max(0, 1.0 - (s - 1.7) * 2.2);
      }

      // Gentle breathing after initial shock
      eyeScaleY *= 1.0 + Math.sin(elapsed * 2.4) * 0.02;
    } else {
      // Subtle occupied glance movement before noticing user
      lookX = 0.28 + Math.sin(actTime * 4.2) * 0.05;
      lookY = 0.08 + Math.cos(actTime * 3.1) * 0.03;
    }

    kappi.apply(system, {
      centerY: Math.min(H * 0.08, 0.85),
      scale: 1.02,
      lookX,
      lookY,
      eyeScaleX,
      eyeScaleY,
      mouthShock,
      mouthTense: 0,
      alphaMul: 1.0
    });

    // Character-by-character Act 2 dialogue reveal
    if (act2LineIdx >= 0 && act2LineIdx < ACT2_LINES.length) {
      const fullLine = ACT2_LINES[act2LineIdx];
      if (!act2FadingLine) {
        if (act2TypedChars < fullLine.length) {
          act2TypeTimer -= dt;
          if (act2TypeTimer <= 0) {
            act2TypedChars++;
            const ch = fullLine[act2TypedChars - 1];
            dialogueEl.textContent = fullLine.slice(0, act2TypedChars);
            act2TypeTimer = ch === '.' || ch === '?' || ch === '!' ? 0.11 : ch === ',' ? 0.07 : 0.032;
          }
        } else {
          act2LineHoldTimer += dt;
          const holdFor = act2LineIdx === 0 ? 1.25 : 1.35;
          if (act2LineHoldTimer >= holdFor) {
            if (act2LineIdx === 0) {
              act2FadingLine = true;
              act2LineHoldTimer = 0;
              dialogueEl.classList.remove('visible');
            } else {
              enterAct3();
            }
          }
        }
      } else {
        act2LineHoldTimer += dt;
        if (act2LineHoldTimer >= 0.42) {
          act2FadingLine = false;
          act2LineHoldTimer = 0;
          act2LineIdx = 1;
          act2TypedChars = 0;
          act2TypeTimer = 0.06;
          dialogueEl.textContent = '';
          dialogueEl.classList.add('visible');
        }
      }
    }
  } else if (currentAct === 3) {
    const topY = Math.min(H * 0.28, 2.78);
    let leftBlink = 0;
    let rightBlink = 0;
    let eyeScaleX = 0.96;
    let eyeScaleY = 0.92;
    let mouthShock = 0;
    let mouthTense = 1.0;

    if (act3Phase === 'typing') {
      typer?.update(dtMs);

      // Focused panicked darting saccades left-right
      act3SaccadeTimer -= dt;
      if (act3SaccadeTimer <= 0) {
        act3SaccadeTimer = 0.18 + Math.random() * 0.28;
        act3TargetLookX = (Math.random() * 2 - 1) * 0.42;
        act3TargetLookY = -0.34 + (Math.random() - 0.5) * 0.12;
      }
      act3LookX += (act3TargetLookX - act3LookX) * Math.min(1, dt * 16);
      act3LookY += (act3TargetLookY - act3LookY) * Math.min(1, dt * 16);
    } else if (act3Phase === 'done') {
      act3DoneTimer += dt;
      act3LookX += (0 - act3LookX) * Math.min(1, dt * 10);
      act3LookY += (0 - act3LookY) * Math.min(1, dt * 10);

      // Relaxed eyes + cute quick wink + warm smile!
      eyeScaleX = 1.03;
      eyeScaleY = 1.02;
      mouthTense = 0.0;
      mouthShock = 0.0;
      if (act3DoneTimer > 0.24 && act3DoneTimer < 0.52) {
        const wt = (act3DoneTimer - 0.24) / 0.28;
        rightBlink = Math.sin(wt * Math.PI);
      }

      if (act3DoneTimer >= 1.2) {
        act3Phase = 'dissolve';
        codeWindowEl.classList.remove('visible');
        dialogueEl.classList.remove('visible');
        enterAct4(false);
      }
    }

    if (currentAct === 3) {
      kappi.apply(system, {
        centerY: topY,
        scale: 0.78,
        lookX: act3LookX,
        lookY: act3LookY,
        eyeScaleX,
        eyeScaleY,
        leftBlink,
        rightBlink,
        mouthShock,
        mouthTense,
        alphaMul: 1.0
      });
    }
  }

  system.update(dt, elapsed);
  requestAnimationFrame(tick);
}

// Start seamlessly in Act 1
enterAct1(false);
requestAnimationFrame(tick);

// Lightweight debug inspection hook (zero visual footprint)
window.__APP__ = {
  getState: () => ({
    act: currentAct,
    actTime,
    act2LineIdx,
    act2Shocked,
    act3Phase,
    particleCount: system.count,
    worldBounds: system.getWorldBounds()
  }),
  jumpToAct: (n) => {
    if (n === 1) enterAct1(true);
    else if (n === 2) {
      enterAct2();
      system.snapTargetsToCurrent();
    } else if (n === 3) enterAct3();
    else if (n === 4) enterAct4(true);
  }
};
