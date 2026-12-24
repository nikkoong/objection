// Every sound is made in the browser, so there is nothing to download.
let ctx;
let muted = localStorage.getItem('objection_muted') === '1';

export const isMuted = () => muted;
export function setMuted(value) {
  muted = value;
  localStorage.setItem('objection_muted', value ? '1' : '0');
}

// Browsers only allow sound after the first tap
addEventListener('pointerdown', () => {
  ctx ??= window.AudioContext && new AudioContext();
  ctx?.resume();
});

function note(freq, at, length, { type = 'triangle', to = freq, volume = 0.2 } = {}) {
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length);
}

const knock = (at) => {
  note(190, at, 0.12, { to: 70, volume: 0.6 });
  note(900, at, 0.03, { type: 'square', to: 300, volume: 0.1 });
};

const sounds = {
  gavel: () => { knock(0); knock(0.18); },
  objection: () => {
    note(220, 0, 0.5, { type: 'sawtooth', to: 110, volume: 0.25 });
    note(330, 0, 0.5, { type: 'sawtooth', to: 165, volume: 0.2 });
    knock(0);
  },
  turn: () => { note(523, 0, 0.15); note(784, 0.12, 0.3); },
  hit: () => { note(523, 0, 0.12); note(659, 0.1, 0.12); note(784, 0.2, 0.35); },
  tick: () => note(1100, 0, 0.05, { type: 'square', volume: 0.06 }),
  win: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.13, i === 3 ? 0.7 : 0.16)),
};

export function play(name) {
  if (!muted && ctx?.state === 'running') sounds[name]();
}

export function buzz(pattern) {
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern);
}
