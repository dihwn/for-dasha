/**
 * Act 3: Spoiler-free live panic-coding "for_dasha.py".
 * Zero "ты лучшая" spoiler inside the code!
 * Keeps the funny live typo: flower = "rose" -> 260ms panic pause -> backspace -> "sakura".
 */

const CODE_STEPS = [
  { text: '# только не спались..\n', baseMs: 28 },
  { text: 'flower = "rose"', baseMs: 26, tag: 'typing_rose' },
  { pause: 280, tag: 'typo_pause' },
  { backspace: 5, baseMs: 40, tag: 'typo_fix' }, // deletes: rose"
  { text: 'sakura"\n', baseMs: 24 },
  { text: 'layers = 4\n', baseMs: 24 },
  { text: 'glow = True\n\n', baseMs: 25 },
  { text: 'def bloom(petals, depth):\n', baseMs: 24 },
  { text: '    shade(petals, light=0.85, rim=True)\n', baseMs: 20 },
  { text: '    return unfold(flower, depth)\n\n', baseMs: 22 },
  { text: 'bloom(petals=5, depth=layers)', baseMs: 26 }
];

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function highlightPython(source) {
  let out = '';
  let i = 0;
  const n = source.length;

  while (i < n) {
    const ch = source[i];

    if (ch === '#') {
      let j = i;
      while (j < n && source[j] !== '\n') j++;
      out += `<span class="tok-comment">${escapeHtml(source.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const q = ch;
      let j = i + 1;
      while (j < n && source[j] !== q && source[j] !== '\n') j++;
      if (j < n && source[j] === q) j++;
      out += `<span class="tok-string">${escapeHtml(source.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    if (ch >= '0' && ch <= '9') {
      let j = i;
      while (j < n && ((source[j] >= '0' && source[j] <= '9') || source[j] === '.')) j++;
      out += `<span class="tok-number">${escapeHtml(source.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    if (/[a-zA-Zа-яА-ЯёЁ_]/.test(ch)) {
      let j = i;
      while (j < n && /[a-zA-Zа-яА-ЯёЁ0-9_]/.test(source[j])) j++;
      const word = source.slice(i, j);
      if (word === 'def' || word === 'return') {
        out += `<span class="tok-keyword">${escapeHtml(word)}</span>`;
      } else if (word === 'True' || word === 'False' || word === 'None') {
        out += `<span class="tok-bool">${escapeHtml(word)}</span>`;
      } else if (word === 'bloom' || word === 'shade' || word === 'unfold') {
        out += `<span class="tok-fn">${escapeHtml(word)}</span>`;
      } else {
        out += `<span class="tok-ident">${escapeHtml(word)}</span>`;
      }
      i = j;
      continue;
    }

    if ('=(),:'.includes(ch)) {
      out += `<span class="tok-punct">${escapeHtml(ch)}</span>`;
      i++;
      continue;
    }

    out += escapeHtml(ch);
    i++;
  }

  return out;
}

export function createTyper({ onTick, onEvent, onDone }) {
  let text = '';
  let stepIdx = 0;
  let charIdx = 0;
  let deleted = 0;
  let waitMs = 240;
  let done = false;
  let tickCount = 0;
  let lastTag = null;

  return {
    getText() {
      return text;
    },
    isDone() {
      return done;
    },
    update(dtMs) {
      if (done) return;
      waitMs -= dtMs;
      if (waitMs > 0) return;

      const step = CODE_STEPS[stepIdx];
      if (!step) {
        done = true;
        onDone?.();
        return;
      }

      if (step.tag && step.tag !== lastTag) {
        lastTag = step.tag;
        onEvent?.(step.tag);
      }

      if (step.pause) {
        stepIdx++;
        waitMs = step.pause;
        return;
      }

      if (step.backspace) {
        if (deleted < step.backspace) {
          text = text.slice(0, -1);
          deleted++;
          waitMs = step.baseMs + Math.random() * 20;
          onTick?.(text, tickCount++, true);
        } else {
          deleted = 0;
          stepIdx++;
          waitMs = 95;
        }
        return;
      }

      if (charIdx < step.text.length) {
        const ch = step.text[charIdx++];
        text += ch;
        const jitter = Math.random() * 20;
        const extra = ch === '\n' ? 75 : ch === ',' ? 40 : ch === ' ' ? 10 : 0;
        waitMs = step.baseMs + jitter + extra;
        onTick?.(text, tickCount++, false);
      } else {
        charIdx = 0;
        stepIdx++;
        waitMs = 30;
      }
    }
  };
}

export function configureAct3Physics(system) {
  system.resetModes();
  system.setParallaxEnabled(false);
  system.springK = 28.0;
  system.damping = 0.83;
  system.colorLerp = 0.14;
  system.windAmp = 0.015;
  system.windFreq = 0.9;
  system.shimmerAmp = 0.03;
  system.touchRadius = 1.1;
  system.touchStrength = 0.9;
  system.touchSwirl = 0.95;
  system.touchHapticsEnabled = false;
}
