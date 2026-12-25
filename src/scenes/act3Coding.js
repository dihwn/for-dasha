/**
 * Act 3: Live panic-coding "for_dasha.py" with pastel Python syntax highlighting,
 * realistic typing cadence, live typo ("rose" -> pause 250ms -> backspace -> "sakura"),
 * and completion beat ("Фух, успел.. запускаю!").
 */

const CODE_STEPS = [
  { text: '# только не спались..\n', baseMs: 28 },
  { text: 'recipient = "Даша"\n', baseMs: 26 },
  { text: 'flower = "rose"', baseMs: 28 },
  { pause: 260 },
  { backspace: 5, baseMs: 42 }, // deletes: rose"
  { text: 'sakura"\n', baseMs: 24 },
  { text: 'mood = "10/10"\n', baseMs: 24 },
  { text: 'message = "ты лучшая"\n\n', baseMs: 24 },
  { text: 'def render():\n', baseMs: 26 },
  { text: '    bloom(flower, petals=20000, glow=True)\n', baseMs: 21 },
  { text: '    return message\n\n', baseMs: 24 },
  { text: 'render()', baseMs: 30 }
];

export const FINAL_CODE_TEXT = `# только не спались..
recipient = "Даша"
flower = "sakura"
mood = "10/10"
message = "ты лучшая"

def render():
    bloom(flower, petals=20000, glow=True)
    return message

render()`;

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Minimal pastel Python highlighter preserving partial strings while live-typing.
 */
export function highlightPython(source) {
  let out = '';
  let i = 0;
  const n = source.length;

  while (i < n) {
    const ch = source[i];

    // Comment
    if (ch === '#') {
      let j = i;
      while (j < n && source[j] !== '\n') j++;
      out += `<span class="tok-comment">${escapeHtml(source.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // String literal (including unclosed while typing)
    if (ch === '"' || ch === "'") {
      const q = ch;
      let j = i + 1;
      while (j < n && source[j] !== q && source[j] !== '\n') j++;
      if (j < n && source[j] === q) j++;
      out += `<span class="tok-string">${escapeHtml(source.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // Number
    if (ch >= '0' && ch <= '9') {
      let j = i;
      while (j < n && ((source[j] >= '0' && source[j] <= '9') || source[j] === '.')) j++;
      out += `<span class="tok-number">${escapeHtml(source.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // Identifier / keyword / function
    if (/[a-zA-Zа-яА-ЯёЁ_]/.test(ch)) {
      let j = i;
      while (j < n && /[a-zA-Zа-яА-ЯёЁ0-9_]/.test(source[j])) j++;
      const word = source.slice(i, j);
      if (word === 'def' || word === 'return') {
        out += `<span class="tok-keyword">${escapeHtml(word)}</span>`;
      } else if (word === 'True' || word === 'False' || word === 'None') {
        out += `<span class="tok-bool">${escapeHtml(word)}</span>`;
      } else if (word === 'render' || word === 'bloom') {
        out += `<span class="tok-fn">${escapeHtml(word)}</span>`;
      } else {
        out += `<span class="tok-ident">${escapeHtml(word)}</span>`;
      }
      i = j;
      continue;
    }

    // Punctuation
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

/**
 * Create a frame-driven typing controller for Act 3 (no runaway intervals,
 * easy to pause/cancel cleanly on act jumps).
 */
export function createTyper({ onTick, onDone }) {
  let text = '';
  let stepIdx = 0;
  let charIdx = 0;
  let deleted = 0;
  let waitMs = 260;
  let done = false;
  let tickCount = 0;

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

      if (step.pause) {
        stepIdx++;
        waitMs = step.pause;
        return;
      }

      if (step.backspace) {
        if (deleted < step.backspace) {
          text = text.slice(0, -1);
          deleted++;
          waitMs = step.baseMs + Math.random() * 24;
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
        const jitter = Math.random() * 22;
        const extra = ch === '\n' ? 85 : ch === ',' ? 45 : ch === ' ' ? 12 : 0;
        waitMs = step.baseMs + jitter + extra;
        onTick?.(text, tickCount++, false);
      } else {
        charIdx = 0;
        stepIdx++;
        waitMs = 35;
      }
    }
  };
}

export function configureAct3Physics(system) {
  system.resetModes();
  system.setParallaxEnabled(false);
  system.springK = 26.0;
  system.damping = 0.84;
  system.colorLerp = 0.12;
  system.windAmp = 0.015;
  system.windFreq = 0.9;
  system.shimmerAmp = 0.04;
  system.touchRadius = 1.1;
  system.touchStrength = 0.9;
  system.touchSwirl = 0.95;
  system.touchHapticsEnabled = false;
}
