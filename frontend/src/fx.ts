import { useEffect, useState } from "react";

// ---------------------------------------------------------------------------
// Celebration effects: confetti, flying coins, "+1" pops and short sounds.
// No libraries and no sound files: confetti is drawn on a <canvas>, sounds are
// made with the browser's Web Audio API. Sound is OFF until the 🔇 button is clicked.
// ---------------------------------------------------------------------------

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// ---- Sound on / off (remembered in this browser) ----
const SOUND_KEY = "bounty-board-sound";
let soundOn = (() => {
  try {
    return localStorage.getItem(SOUND_KEY) === "on";
  } catch {
    return false;
  }
})();
const listeners = new Set<(on: boolean) => void>();

export function useSound() {
  const [on, setOn] = useState(soundOn);
  useEffect(() => {
    listeners.add(setOn);
    return () => void listeners.delete(setOn);
  }, []);
  const toggle = () => {
    soundOn = !soundOn;
    try {
      localStorage.setItem(SOUND_KEY, soundOn ? "on" : "off");
    } catch {
      /* private mode */
    }
    listeners.forEach((l) => l(soundOn));
    if (soundOn) play("coin");
  };
  return { on, toggle };
}

let audio: AudioContext | undefined;
type SoundName = "win" | "coin" | "pop" | "join";

/** Plays a few short notes. Quiet on purpose (volume 0.08). */
export function play(name: SoundName) {
  if (!soundOn) return;
  try {
    audio ??= new AudioContext();
    const notes: Record<SoundName, [number, number][]> = {
      win: [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36]], // C E G C fanfare
      coin: [[988, 0], [1319, 0.08]], // the classic "bling"
      pop: [[660, 0]],
      join: [[440, 0], [660, 0.1]],
    };
    for (const [freq, at] of notes[name]) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = name === "win" ? "triangle" : "square";
      osc.frequency.value = freq;
      const t = audio.currentTime + at;
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (name === "win" ? 0.35 : 0.15));
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    }
  } catch {
    /* no audio available */
  }
}

// ---- Confetti ----
export function confetti(pieces = 160) {
  if (reducedMotion()) return;
  const canvas = document.createElement("canvas");
  canvas.className = "fx-canvas";
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.scale(dpr, dpr);
  const colors = ["#ffcc00", "#ff4d8d", "#7c5cff", "#22d3ee", "#34d399", "#ff8a3d"];
  const parts = Array.from({ length: pieces }, (_, i) => {
    const fromLeft = i % 2 === 0;
    return {
      x: fromLeft ? 0 : innerWidth,
      y: innerHeight * 0.7,
      vx: (fromLeft ? 1 : -1) * (4 + Math.random() * 9),
      vy: -(9 + Math.random() * 12),
      size: 6 + Math.random() * 7,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.4,
      color: colors[i % colors.length],
    };
  });
  const start = performance.now();
  const frame = (t: number) => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.35;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    if (t - start < 3500) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

// ---- Flying coins and floating text ----
/** Where an effect should start: an element (e.g. the button you clicked) or the middle of the screen. */
function originOf(el?: Element | null) {
  if (el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return { x: innerWidth / 2, y: innerHeight / 2 };
}

/** A shower of 🪙 coins, e.g. when ETH is locked in a bounty or paid out. */
export function coins(from?: Element | null, count = 12) {
  if (reducedMotion()) return;
  const { x, y } = originOf(from);
  for (let i = 0; i < count; i++) {
    const c = document.createElement("span");
    c.className = "fx-coin";
    c.textContent = "🪙";
    c.style.left = `${x}px`;
    c.style.top = `${y}px`;
    c.style.setProperty("--dx", `${(Math.random() - 0.5) * 260}px`);
    c.style.setProperty("--dy", `${-80 - Math.random() * 160}px`);
    c.style.animationDelay = `${i * 30}ms`;
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 1600 + i * 30);
  }
}

/** Floating text like "+1" or "+20 XP" that rises and fades. */
export function popText(text: string, from?: Element | null, kind: "vote" | "xp" | "info" = "xp") {
  const { x, y } = originOf(from);
  const el = document.createElement("span");
  el.className = `fx-pop fx-pop-${kind}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1500);
}

/** Big banner in the middle of the screen, e.g. "🏆 Brave Otter wins!". */
export function banner(title: string, sub?: string) {
  const el = document.createElement("div");
  el.className = "fx-banner";
  el.innerHTML = "<b></b><span></span>";
  el.querySelector("b")!.textContent = title;
  el.querySelector("span")!.textContent = sub ?? "";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}
