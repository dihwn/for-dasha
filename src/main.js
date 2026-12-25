import './style.css';
import { ParticleSystem, getTelegramHaptic } from './engine/ParticleSystem.js';
import { buildAct1, syncOpenButtonDOM } from './scenes/act1Intro.js';
import { KappiRig, configureAct2Physics } from './scenes/act2Kappi.js';
import { createTyper, highlightPython, configureAct3Physics } from './scenes/act3Coding.js';
import { SakuraBloomScene } from './scenes/act4Sakura.js';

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
const sakuraScene = new SakuraBloomScene(system);

// --- 4. Act 2 Realistic Beat-by-Beat Script ---
const ACT2_BEATS = [
  { start: 0.05, text: 'Быстрее, быстрее..', typeSpeed: 0.028 },
  { start: 1.50, text: 'Стоп..', typeSpeed: 0.045 },
  { start: 2.30, text: 'Что?!', typeSpeed: 0.032, shock: true },
  { start: 2.95, text: 'Что?! УЖЕ?!', typeSpeed: 0.028 },
  { start: 4.10, text: 'Я же буквально ничего не успел..', typeSpeed: 0.032 },
  {
    start: 6.15,
    text: 'Подожди пожалуйста пару секунд, я по-быстрому доделаю и всё будет готово',
    typeSpeed: 0.028
  }
];
const ACT2_END_TIME = 9.55;

// --- 5. State Machine ---
let currentAct = 1;
let actTime = 0;
let act1Bounds = null;
let openTriggered = false;

// Act 2 state
let act2BeatIdx = -1;
let act2ShownText = '';
let act2TypedChars = 0;
let act2TypeTimer = 0;
let act2ShockFired = false;

// Act 3 state
let typer = null;
let act3Phase = 'typing'; // 'typing' | 'done' | 'dissolve'
let act3DoneTimer = 0;
let act3SaccadeTimer = 0;
let act3TargetLookX = -0.35;
let act3TargetLookY = -0.22;
let act3LookX = 0;
let act3LookY = 0;
let act3TypoFlinch = 0;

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
  openTriggered = false;
  clearOverlays();
  const res = buildAct1(system);
  act1Bounds = res.buttonBounds;
  syncOpenButtonDOM(openBtn, system, act1Bounds);
  openBtn.classList.add('active');
  if (instant) {
    system.snapTargetsToCurrent();
  }
}

function triggerOpenFromAct1() {
  if (currentAct !== 1 || openTriggered) return;
  openTriggered = true;
  hapticImpact('medium');
  enterAct2();
}

function enterAct2() {
  currentAct = 2;
  actTime = 0;
  clearOverlays();
  configureAct2Physics(system);
  system.triggerVortexBurst(5.6, 7.2, 2.8);

  act2BeatIdx = -1;
  act2ShownText = '';
  act2TypedChars = 0;
  act2TypeTimer = 0;
  act2ShockFired = false;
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
  act3SaccadeTimer = 0.2;
  act3TargetLookX = -0.35;
  act3TargetLookY = -0.28;
  act3LookX = 0;
  act3LookY = 0;
  act3TypoFlinch = 0;

  codeContentEl.innerHTML = '';
  codeCursorEl.classList.remove('hidden');
  codeWindowEl.classList.add('visible');

  typer = createTyper({
    onEvent(tag) {
      if (tag === 'typo_pause') {
        act3TypoFlinch = 1.0;
        hapticImpact('light');
      }
    },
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
    system.triggerVortexBurst(6.0, 8.0, 3.2);
  }
  sakuraScene.enter(system, instant);
}

// --- 6. Bulletproof Tap Handling & Global Touch Vortex ---
function isInsideOpenButtonWorld(clientX, clientY) {
  if (!act1Bounds) return false;
  const w = system.screenToWorld(clientX, clientY);
  return (
    Math.abs(w.x - act1Bounds.cx) <= act1Bounds.w * 0.70 &&
    Math.abs(w.y - act1Bounds.cy) <= act1Bounds.h * 0.92
  );
}

// Unconditional click handler on #open-btn (works on mouse, mobile tap, keyboard)
openBtn.addEventListener('click', (e) => {
  e.preventDefault();
  triggerOpenFromAct1();
});

let tapStart = null;

window.addEventListener('pointerdown', (e) => {
  tapStart = { x: e.clientX, y: e.clientY };
  system.setPointer(e.clientX, e.clientY, true, true);
});

window.addEventListener('pointermove', (e) => {
  system.setPointer(e.clientX, e.clientY, true, e.buttons > 0 || e.pointerType === 'touch' || tapStart !== null);
});

window.addEventListener('pointerup', (e) => {
  if (currentAct === 1 && tapStart) {
    const moveDist = Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y);
    if (
      moveDist < 42 &&
      (isInsideOpenButtonWorld(tapStart.x, tapStart.y) || isInsideOpenButtonWorld(e.clientX, e.clientY))
    ) {
      triggerOpenFromAct1();
    }
  }
  tapStart = null;
  system.clearPointer();
});

window.addEventListener('pointercancel', () => {
  tapStart = null;
  system.clearPointer();
});

window.addEventListener('pointerleave', () => {
  system.clearPointer();
});

// Resize & Telegram delayed viewport sync
function handleResize() {
  system.resize();
  if (currentAct === 1) {
    const res = buildAct1(system);
    act1Bounds = res.buttonBounds;
    syncOpenButtonDOM(openBtn, system, act1Bounds);
  }
}

let resizeRaf = null;
window.addEventListener('resize', () => {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(handleResize);
});

try {
  tg?.onEvent?.('viewportChanged', () => {
    requestAnimationFrame(handleResize);
  });
} catch {
  // ignore outside Telegram
}

// --- 7. Main Animation Loop ---
let lastTime = performance.now();
let elapsed = 0;

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function tick(now) {
  const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.033);
  const dtMs = dt * 1000;
  lastTime = now;
  elapsed += dt;
  actTime += dt;

  // Always catch Telegram WebView delayed expand() viewport changes
  if (system.syncSizeIfChanged()) {
    if (currentAct === 1) {
      const res = buildAct1(system);
      act1Bounds = res.buttonBounds;
      syncOpenButtonDOM(openBtn, system, act1Bounds);
    }
  }

  const { height: H } = system.getWorldBounds();

  if (currentAct === 2) {
    // Advance beat-by-beat dialogue
    let activeIdx = 0;
    for (let i = 0; i < ACT2_BEATS.length; i++) {
      if (actTime >= ACT2_BEATS[i].start) activeIdx = i;
    }

    if (activeIdx !== act2BeatIdx) {
      act2BeatIdx = activeIdx;
      const beat = ACT2_BEATS[activeIdx];
      // Preserve common prefix (so "Что?!" seamlessly expands into "Что?! УЖЕ?!")
      if (beat.text.startsWith(act2ShownText) && act2ShownText.length > 0) {
        act2TypedChars = act2ShownText.length;
      } else {
        act2TypedChars = 0;
        act2ShownText = '';
      }
      act2TypeTimer = 0.02;
      dialogueEl.textContent = act2ShownText;
      dialogueEl.classList.add('visible');

      if (beat.shock && !act2ShockFired) {
        act2ShockFired = true;
        hapticImpact('heavy');
      }
    }

    const curBeat = ACT2_BEATS[act2BeatIdx];
    if (curBeat && act2TypedChars < curBeat.text.length) {
      act2TypeTimer -= dt;
      if (act2TypeTimer <= 0) {
        act2TypedChars++;
        act2ShownText = curBeat.text.slice(0, act2TypedChars);
        dialogueEl.textContent = act2ShownText;
        const ch = act2ShownText[act2TypedChars - 1];
        act2TypeTimer = ch === '.' || ch === '?' || ch === '!' ? 0.09 : ch === ',' ? 0.06 : curBeat.typeSpeed;
      }
    }

    // Expressive choreographed Kappi acting!
    const baseY = Math.min(H * 0.085, 0.88);
    let centerX = 0;
    let centerY = baseY;
    let lookX = 0;
    let lookY = 0;
    let headRoll = 0;
    let leftScale = 1.0;
    let rightScale = 1.0;
    let eyeWidth = 1.0;
    let eyeHeight = 1.0;
    let topLidLeft = 0;
    let topLidRight = 0;
    let topTiltLeft = 0;
    let topTiltRight = 0;
    let botLidLeft = 0;
    let botLidRight = 0;

    if (actTime < 1.50) {
      // Beat 1: Busy working, unaware of user — looking down-right with subtle work-bobbing!
      lookX = 0.44 + Math.sin(actTime * 7.2) * 0.14;
      lookY = -0.24 + Math.cos(actTime * 9.5) * 0.06;
      centerX = 0.08 + Math.sin(actTime * 4.2) * 0.04;
      centerY = baseY - 0.06 + Math.sin(actTime * 10.5) * 0.04;
      headRoll = -0.07 + Math.sin(actTime * 5.0) * 0.025;
      topLidLeft = 0.22;
      topLidRight = 0.22;
      topTiltLeft = -0.22;
      topTiltRight = -0.22;
    } else if (actTime < 2.30) {
      // Beat 2: FREEZE — "Стоп.." — snaps eyes to viewer, slight curious head tilt
      const p = smoothstep(1.50, 1.72, actTime);
      lookX = 0.44 * (1 - p);
      lookY = -0.24 * (1 - p);
      centerY = baseY;
      headRoll = -0.07 * (1 - p) + 0.08 * p;
      topLidLeft = 0.22 * (1 - p);
      topLidRight = 0.22 * (1 - p);
      topTiltLeft = -0.22 * (1 - p);
      topTiltRight = -0.22 * (1 - p);
    } else if (actTime < 4.10) {
      // Beat 3: SHOCK! — "Что?!" -> "Что?! УЖЕ?!" — startled hop, wide asymmetric eyes, nervous darts!
      const s = actTime - 2.30;
      const pop = Math.exp(-s * 6.0) * Math.sin(s * 22.0) * 0.16;
      const hop = Math.exp(-s * 7.0) * 0.28;
      centerY = baseY + hop;
      headRoll = Math.sin(s * 18.0) * Math.exp(-s * 3.5) * 0.10;
      // Asymmetric cute cartoon shock size
      leftScale = 1.24 + pop;
      rightScale = 1.16 + pop;
      eyeHeight = 1.12;
      eyeWidth = 1.02;

      if (s > 0.65) {
        // Nervous left-right glance during "УЖЕ?!"
        const d = s - 0.65;
        lookX = Math.sin(d * 8.5) * 0.26 * Math.exp(-d * 0.8);
        centerX = lookX * 0.14;
      }
      // Quick startled blink right after "Что?!"
      if (s > 0.36 && s < 0.50) {
        const b = Math.sin(((s - 0.36) / 0.14) * Math.PI);
        topLidLeft = b * 0.82;
        topLidRight = b * 0.82;
      }
    } else if (actTime < 6.15) {
      // Beat 4: Flustered / pleading — "Я же буквально ничего не успел.."
      const p = smoothstep(4.10, 4.45, actTime);
      const t = actTime - 4.10;
      lookX = Math.sin(t * 2.2) * 0.22;
      lookY = -0.10 + Math.sin(t * 3.1) * 0.05;
      centerY = baseY - 0.04 * p + Math.sin(t * 2.5) * 0.03;
      headRoll = 0.085 * Math.sin(t * 1.4);
      leftScale = 1.16 - 0.14 * p;
      rightScale = 1.12 - 0.10 * p;
      topLidLeft = 0.24 * p;
      topLidRight = 0.24 * p;
      // Worried pleading inner-up tilt!
      topTiltLeft = 0.42 * p;
      topTiltRight = 0.42 * p;
      // Soft shy blink
      if (t > 1.05 && t < 1.24) {
        const b = Math.sin(((t - 1.05) / 0.19) * Math.PI);
        topLidLeft = Math.max(topLidLeft, b * 0.88);
        topLidRight = Math.max(topLidRight, b * 0.88);
      }
    } else {
      // Beat 5: Determined & warm — "Подожди пожалуйста пару секунд..."
      const p = smoothstep(6.15, 6.60, actTime);
      const t = actTime - 6.15;
      centerY = baseY - 0.04 + Math.sin(t * 4.5) * 0.025;
      lookX = Math.sin(t * 2.0) * 0.08;
      lookY = 0.04;
      headRoll = -0.05 * p + Math.sin(t * 2.4) * 0.02;
      topLidLeft = 0.16 * p;
      topLidRight = 0.16 * p;
      topTiltLeft = 0.16 * (1 - p) - 0.22 * p;
      topTiltRight = 0.16 * (1 - p) - 0.22 * p;
      botLidLeft = 0.18 * p;
      botLidRight = 0.18 * p;
      // Friendly quick blink
      if (t > 1.75 && t < 1.92) {
        const b = Math.sin(((t - 1.75) / 0.17) * Math.PI);
        topLidLeft = Math.max(topLidLeft, b * 0.88);
        topLidRight = Math.max(topLidRight, b * 0.88);
      }
    }

    kappi.apply(system, {
      centerX,
      centerY,
      scale: 1.0,
      lookX,
      lookY,
      headRoll,
      leftScale,
      rightScale,
      eyeWidth,
      eyeHeight,
      topLidLeft,
      topLidRight,
      topTiltLeft,
      topTiltRight,
      botLidLeft,
      botLidRight,
      alphaMul: 1.0
    });

    if (actTime >= ACT2_END_TIME) {
      enterAct3();
    }
  } else if (currentAct === 3) {
    const topY = Math.min(H * 0.285, 2.82);
    let headRoll = 0;
    let centerX = 0;
    let centerY = topY;
    let topLidLeft = 0.14;
    let topLidRight = 0.14;
    let topTiltLeft = -0.20;
    let topTiltRight = -0.20;
    let botLidLeft = 0;
    let botLidRight = 0;
    let leftScale = 1.0;
    let rightScale = 1.0;

    if (act3Phase === 'typing') {
      typer?.update(dtMs);

      act3SaccadeTimer -= dt;
      if (act3SaccadeTimer <= 0) {
        act3SaccadeTimer = 0.16 + Math.random() * 0.24;
        act3TargetLookX = (Math.random() * 2 - 1) * 0.44;
        act3TargetLookY = -0.34 + (Math.random() - 0.5) * 0.10;
      }
      act3LookX += (act3TargetLookX - act3LookX) * Math.min(1, dt * 16);
      act3LookY += (act3TargetLookY - act3LookY) * Math.min(1, dt * 16);

      // Lively typing bob & leaning slightly left/right following gaze
      centerX = act3LookX * 0.18;
      centerY = topY + Math.sin(elapsed * 11.0) * 0.032;
      headRoll = -act3LookX * 0.16;

      // Mini-panic eye widen when he accidentally types "rose"!
      if (act3TypoFlinch > 0.01) {
        act3TypoFlinch = Math.max(0, act3TypoFlinch - dt * 2.2);
        leftScale = 1.0 + act3TypoFlinch * 0.20;
        rightScale = 1.0 + act3TypoFlinch * 0.14;
        topLidLeft = 0.14 * (1 - act3TypoFlinch);
        topLidRight = 0.14 * (1 - act3TypoFlinch);
        topTiltLeft = 0.25 * act3TypoFlinch;
        topTiltRight = 0.25 * act3TypoFlinch;
      }
    } else if (act3Phase === 'done') {
      act3DoneTimer += dt;
      act3LookX += (0 - act3LookX) * Math.min(1, dt * 10);
      act3LookY += (0 - act3LookY) * Math.min(1, dt * 10);
      centerY = topY + Math.sin(act3DoneTimer * 5.0) * 0.04;
      headRoll = 0.07;

      // Happy relieved curved ^ ^ eyes + cheeky quick wink!
      topLidLeft = 0.05;
      topLidRight = 0.05;
      topTiltLeft = 0.0;
      topTiltRight = 0.0;
      botLidLeft = 0.42;
      botLidRight = 0.42;

      if (act3DoneTimer > 0.22 && act3DoneTimer < 0.56) {
        const wt = (act3DoneTimer - 0.22) / 0.34;
        topLidRight = Math.sin(wt * Math.PI) * 0.90;
        botLidRight = Math.max(botLidRight, Math.sin(wt * Math.PI) * 0.65);
      }

      if (act3DoneTimer >= 1.25) {
        act3Phase = 'dissolve';
        codeWindowEl.classList.remove('visible');
        dialogueEl.classList.remove('visible');
        enterAct4(false);
      }
    }

    if (currentAct === 3) {
      kappi.apply(system, {
        centerX,
        centerY,
        scale: 0.78,
        lookX: act3LookX,
        lookY: act3LookY,
        headRoll,
        leftScale,
        rightScale,
        eyeWidth: 1.0,
        eyeHeight: 1.0,
        topLidLeft,
        topLidRight,
        topTiltLeft,
        topTiltRight,
        botLidLeft,
        botLidRight,
        alphaMul: 1.0
      });
    }
  } else if (currentAct === 4) {
    sakuraScene.updateFrame(system, actTime, elapsed);
  }

  system.update(dt, elapsed);
  requestAnimationFrame(tick);
}

enterAct1(false);
requestAnimationFrame(tick);

window.__APP__ = {
  getState: () => ({
    act: currentAct,
    actTime,
    act2BeatIdx,
    act2Text: dialogueEl.textContent,
    act3Phase,
    particleCount: system.count,
    buttonBounds: act1Bounds,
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
