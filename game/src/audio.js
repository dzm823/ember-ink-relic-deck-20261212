// audio.js — tiny synthesized blips with WebAudio; no files, no network.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function tone(freq, dur, type = "sine", gain = 0.06, slideTo = null) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch (err) { /* audio is decoration; never break the game for it */ }
}

export const sfx = {
  play: () => tone(520, 0.12, "triangle", 0.05, 760),
  hit: () => tone(180, 0.16, "sawtooth", 0.05, 70),
  block: () => tone(320, 0.1, "square", 0.03, 240),
  draw: () => tone(880, 0.07, "sine", 0.03, 1180),
  hurt: () => tone(140, 0.22, "sawtooth", 0.06, 60),
  win: () => { tone(523, 0.18, "triangle", 0.06); setTimeout(() => tone(659, 0.18, "triangle", 0.06), 130); setTimeout(() => tone(784, 0.3, "triangle", 0.07), 260); },
  lose: () => tone(330, 0.5, "triangle", 0.06, 110),
  pick: () => tone(700, 0.1, "sine", 0.04, 990),
  coin: () => tone(1320, 0.09, "square", 0.025, 1760),
};
