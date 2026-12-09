// Every sound in the game is synthesised with Web Audio: the project ships no
// audio files, so the cash blip, the siren, the crash and the chase tune are
// all built from oscillators and a little noise.
//
// The scene drives the tune from its own update(). Notes are scheduled a
// fraction of a second ahead of time, which is all the looping needs — there is
// no timer of any kind running behind the game.

let ctx = null;
let master = null;
let noiseBuffer = null;
let muted = false;
let tune = null;

const MASTER_GAIN = 0.5;

// The score is written as patterns now, not as a chord loop with a pulse
// underneath: each station carries its own bass pattern (a walk or a trot, per
// step), its own clop of hoofbeats over the top of that, and its own melody,
// the game's main theme — eight bars in A minor, call and answer, whistle
// first. The three stations play the same theme at three temperatures: a slow
// ride, the chase, and a gallop with a plucked riff instead of the whistle.
// Nothing here is a raw square wave, and every voice is filtered and takes its
// time to rise: that is what keeps a synth from buzzing. Bass sits around A2
// rather than A1, because a phone's speaker cannot reproduce a 55 Hz note and
// only turns it into mud.

// The main theme, eight bars: Am G Am E | Am G F E, a bare fifth to each bar,
// and a whistle that answers itself on the way back down.
const THEME_ROOTS = [110.0, 98.0, 110.0, 82.41, 110.0, 98.0, 87.31, 82.41];
const FIFTH_A = [164.81, 220.0, 329.63]; // E3 A3 E4
const FIFTH_G = [146.83, 196.0, 293.66]; // D3 G3 D4
const FIFTH_F = [130.81, 174.61, 261.63]; // C3 F3 C4
const FIFTH_E = [123.47, 164.81, 246.94]; // B2 E3 B3
const THEME_CHORDS = [FIFTH_A, FIFTH_G, FIFTH_A, FIFTH_E, FIFTH_A, FIFTH_G, FIFTH_F, FIFTH_E];
const THEME_MELODY = [
  659.25, 0, 0, 0,        // E5, held — the call
  0, 0, 0, 587.33,        // D5, off the beat
  523.25, 0, 0, 0,        // C5, held
  0, 0, 0, 440.0,         // A4, the answer
  659.25, 0, 0, 0,        // the call again, a step higher
  0, 0, 783.99, 0,        // G5
  880.0, 0, 0, 0,         // A5, held
  0, 0, 659.25, 0         // and down to E5 to start over
];

const STATIONS = [
  {
    name: 'Open Range', // calm: the theme at a walk, almost no hoofbeats
    bpm: 66,
    bars: 8,
    perStar: 5,
    bass: 'triangle',
    bassCutoff: 420,
    bassGain: 0.09,
    padGain: 0.028,
    melodyType: 'sine',
    melodyCutoff: 3000,
    melodyGain: 0.095,
    scoop: true, // the whistle slides up into each note
    roots: THEME_ROOTS,
    chords: THEME_CHORDS,
    melody: THEME_MELODY,
    bassPat: [1, 0, 0, 0], // one step on the ground to the bar
    clop: [0, 0, 0.35, 0] // a hoof, far off
  },
  {
    name: 'High Noon', // the main theme: a trotting bass and hoofbeats under it
    bpm: 92,
    bars: 8,
    perStar: 12,
    bass: 'triangle',
    bassCutoff: 520,
    bassGain: 0.1,
    padGain: 0.03,
    melodyType: 'sine',
    melodyCutoff: 3200,
    melodyGain: 0.095,
    scoop: true,
    roots: THEME_ROOTS,
    chords: THEME_CHORDS,
    melody: THEME_MELODY,
    bassPat: [1, 0, 0.6, 0.35], // the trot: beat, rest, then two lighter steps
    clop: [0, 0.5, 0, 0.7] // hooves answering the bass on the off-beats
  },
  {
    name: 'Dust Devil', // harder: the same ground at a gallop, riff instead of whistle
    bpm: 118,
    bars: 4,
    perStar: 14,
    bass: 'sawtooth',
    bassCutoff: 700,
    bassGain: 0.075,
    padGain: 0.024,
    melodyType: 'sawtooth',
    melodyCutoff: 1900,
    melodyGain: 0.08,
    scoop: true,
    pluck: true, // the riff is picked short, like strings
    roots: [110.0, 98.0, 87.31, 82.41], // Am, G, F, E
    chords: [FIFTH_A, FIFTH_G, FIFTH_F, FIFTH_E],
    melody: [440.0, 0, 659.25, 0, 880.0, 0, 659.25, 587.33, 523.25, 0, 659.25, 0, 440.0, 392.0, 329.63, 0],
    bassPat: [1, 0.45, 0.85, 0.45],
    clop: [0.6, 0, 0.9, 0.3]
  }
];

/// How many stations the stereo has.
export const STATION_COUNT = STATIONS.length;

// The one the stereo is tuned to. Station 1 is the main theme itself, so a
// player who never touches the dial hears the tune the game is built on.
let station = 1;

/// Tunes to a station. A change takes effect at once, from the top of that
/// station's loop, so the dial is not something to wait for.
export function setStation(index) {
  const pick = Math.round(Number(index));
  if (!Number.isFinite(pick)) return;
  station = Math.max(0, Math.min(STATION_COUNT - 1, pick));
  if (tune && ctx) {
    tune.step = 0;
    tune.next = ctx.currentTime + 0.08;
  }
}

/// The name of a station, for the label on the dial.
export function stationName(index = station) {
  const st = STATIONS[index];
  return st ? st.name : '';
}

/// Wires the synth to the game's own AudioContext, so it shares the browser's
/// autoplay unlock and whatever audio session the app is in. On a device with
/// no Web Audio every call below quietly does nothing.
export function initAudio(sound) {
  if (ctx) return;

  // The game's own context is used when there is one, so the synth shares the
  // browser's autoplay unlock and whatever audio session the app is in. A
  // build that comes up with no Web Audio context would otherwise leave every
  // sound below silently doing nothing, so one is made here instead.
  let context = sound ? sound.context : null;
  if (!context || typeof context.createGain !== 'function') {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    context = new Ctor();
  }

  ctx = context;
  master = ctx.createGain();
  master.gain.value = muted ? 0 : MASTER_GAIN;
  master.connect(ctx.destination);
}

export function isAudioMuted() {
  return muted;
}

export function setAudioMuted(value) {
  muted = Boolean(value);
  if (master) master.gain.value = muted ? 0 : MASTER_GAIN;
}

// A context is stopped before the first tap on the page, and again whenever
// the app is put away, a call comes in or the page's audio session is taken:
// the browser calls that "suspended", and on iOS "interrupted". Asking it to
// run again is always harmless, and nothing is heard until it does.
function usable() {
  if (!ctx) return false;
  wake();
  return true;
}

// The one place the context is asked to start again. A browser only honours
// it from a real tap or a key press, so the scene asks from its input handlers
// as well as from the game loop here.
function wake() {
  if (!ctx || ctx.state === 'running') return;
  if (typeof ctx.resume !== 'function') return;
  const asked = ctx.resume();
  if (asked && typeof asked.catch === 'function') asked.catch(() => {});
}

/// Asks for the sound to be let through. The scene calls this on every tap
/// and key press, so the music comes back after the app has been away.
export function unlockAudio() {
  wake();
}

// One note: an oscillator whose volume rises quickly and dies away. With a
// cutoff it also passes through a low-pass, which rounds off the top of the
// wave so the note sounds like an instrument rather than a test tone.
function tone(
  freq,
  { to = 0, type = 'square', at = 0, dur = 0.12, gain = 0.15, attack = 0.008, cutoff = 0, glide = 0 } = {}
) {
  const t = ctx.currentTime + Math.max(0, at);
  const osc = ctx.createOscillator();
  const env = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) {
    // A glide lands on the note early — a whistle's scoop, a string's bend.
    // Without one the whole note drifts, which is how the siren falls.
    const over = glide > 0 ? Math.min(glide, dur) : dur;
    osc.frequency.exponentialRampToValueAtTime(to, t + over);
  }

  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  osc.connect(env);

  if (cutoff) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.7;
    lp.frequency.setValueAtTime(cutoff, t);
    env.connect(lp);
    lp.connect(master);
    osc.onended = () => {
      osc.disconnect();
      env.disconnect();
      lp.disconnect();
    };
  } else {
    env.connect(master);
    osc.onended = () => {
      osc.disconnect();
      env.disconnect();
    };
  }

  osc.start(t);
  osc.stop(t + dur + 0.03);
}

// A burst of noise, filtered down as it dies: the body of an impact.
function noise(at, dur, gain, cutoff) {
  const t = ctx.currentTime + Math.max(0, at);
  const src = ctx.createBufferSource();
  const env = ctx.createGain();
  const lp = ctx.createBiquadFilter();

  src.buffer = noiseFor();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(cutoff, t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(60, cutoff * 0.15), t + dur);

  env.gain.setValueAtTime(gain, t);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  src.connect(lp);
  lp.connect(env);
  env.connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);
  src.onended = () => {
    src.disconnect();
    lp.disconnect();
    env.disconnect();
  };
}

// Half a second of white noise, made once and reused by every burst.
function noiseFor() {
  if (noiseBuffer) return noiseBuffer;
  const frames = Math.floor(ctx.sampleRate * 0.5);
  noiseBuffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

/// Two bright notes: taking cash.
export function playCash() {
  if (!usable()) return;
  tone(988, { type: 'triangle', dur: 0.06, gain: 0.16, attack: 0.005 });
  tone(1319, { type: 'triangle', at: 0.06, dur: 0.12, gain: 0.14, attack: 0.005 });
}

/// One soft tick: a near miss with a civilian car, quiet enough not to jar.
export function playTick() {
  if (!usable()) return;
  tone(1480, { type: 'sine', dur: 0.04, gain: 0.05, attack: 0.004 });
}

// The engine: a low hum under the whole run, rising with the speed. It is one
// oscillator pair held open rather than notes, so it is cheap and never steps.
let engine = null;

/// Starts the hum. Safe to call again while it is already running.
export function startEngine() {
  if (!ctx || !master || engine) return;
  const osc = ctx.createOscillator();
  const sub = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const g = ctx.createGain();
  osc.type = 'sawtooth';
  sub.type = 'square';
  osc.frequency.value = 44;
  sub.frequency.value = 22;
  lp.type = 'lowpass';
  lp.frequency.value = 200;
  g.gain.value = 0;
  osc.connect(lp);
  sub.connect(lp);
  lp.connect(g);
  g.connect(master);
  osc.start();
  sub.start();
  engine = { osc, sub, lp, g };
}

/// Sets the hum to the speed of the night: 0 parked, 1 flat out.
export function enginePitch(power) {
  if (!engine) return;
  const p = Math.max(0, Math.min(1, Number(power) || 0));
  engine.osc.frequency.value = 44 + p * 58;
  engine.sub.frequency.value = 22 + p * 29;
  engine.lp.frequency.value = 200 + p * 520;
  engine.g.gain.value = 0.014 + p * 0.05;
}

/// The hum goes out with the run, the pause, or the page.
export function stopEngine() {
  if (!engine) return;
  const e = engine;
  engine = null;
  try {
    e.osc.stop();
    e.sub.stop();
  } catch (err) {
    // An oscillator already stopped is not an error worth having.
  }
  e.osc.disconnect();
  e.sub.disconnect();
  e.lp.disconnect();
  e.g.disconnect();
}

/// A rising and falling wail: another police car has joined in, or the sirens
/// are right behind a car dragging on a flat tyre, when they come up louder.
/// `wanted` is the heat on the street: every star lifts the wail's pitch and
/// shortens its cycle, so the chase is heard closing in before the cars are
/// seen. Only the tone's speed and pitch change — the mute and the stereo live
/// above the sirens, not inside them, and neither is touched here.
export function playSiren(louder = false, wanted = 0) {
  if (!usable()) return;
  const gain = louder ? 0.2 : 0.09;
  const step = Math.max(0, wanted - 1);
  const pitch = Math.min(1.4, 1 + step * 0.09);
  const speed = Math.min(1.5, 1 + step * 0.12);
  tone(620 * pitch, { to: 990 * pitch, type: 'sawtooth', dur: 0.3 / speed, gain });
  tone(990 * pitch, {
    to: 620 * pitch,
    type: 'sawtooth',
    at: 0.28 / speed,
    dur: 0.34 / speed,
    gain
  });
  if (louder)
    tone(1240 * pitch, {
      to: 780 * pitch,
      type: 'sawtooth',
      at: 0.12 / speed,
      dur: 0.3 / speed,
      gain: gain * 0.5
    });
}

/// The crash of a run ending.
export function playBust() {
  if (!usable()) return;
  tone(220, { to: 55, type: 'sawtooth', dur: 0.7, gain: 0.2 });
  noise(0, 0.4, 0.26, 1800);
}

/// A short two-note car horn: a flat, steady honk, not a siren.
export function playHorn() {
  if (!usable()) return;
  tone(392, { type: 'square', dur: 0.26, gain: 0.07, attack: 0.012, cutoff: 1800 });
  tone(494, { type: 'square', dur: 0.26, gain: 0.06, attack: 0.012, cutoff: 1800 });
}

/// A car alarm going off: the two-tone whoop of it, over and over, for as long as
/// it is set off for.
export function playAlarm(seconds = 4) {
  if (!usable()) return;
  const whoop = 0.62; // one rise and one fall
  const times = Math.max(1, Math.round(seconds / whoop));
  for (let i = 0; i < times; i += 1) {
    const at = i * whoop;
    tone(720, { to: 1120, type: 'square', at, dur: 0.26, gain: 0.05, attack: 0.01, cutoff: 2400 });
    tone(1120, {
      to: 720,
      type: 'square',
      at: at + 0.28,
      dur: 0.26,
      gain: 0.05,
      attack: 0.01,
      cutoff: 2400
    });
  }
}

/// Starts the chase tune from the top of the riff. It is armed even when the
/// context is stopped, so the music comes in on the first frame it runs again.
export function startTune() {
  if (!ctx) return;
  wake();
  tune = { step: 0, next: ctx.currentTime + 0.12 };
}

export function stopTune() {
  tune = null;
}

/// Schedules the next part of the loop the stereo is tuned to. `wanted` is how
/// many police cars are out, and each one winds the tempo up: the chase gets
/// faster as it closes in, whichever station is playing.
export function updateTune(wanted) {
  if (!ctx || !tune) return;

  // A stopped context plays nothing, and every note put into it is thrown
  // away: it is asked to run again, and the next frame carries the loop on
  // from where it left off, rather than the music dying for the run.
  if (ctx.state !== 'running') {
    wake();
    return;
  }

  const st = STATIONS[station];
  const step = 30 / (st.bpm + Math.min(5, wanted) * st.perStar);
  const now = ctx.currentTime;

  while (tune.next < now + 0.25) {
    const loopSteps = 4 * st.bars;
    const i = tune.step % loopSteps;
    const bar = Math.floor(i / 4);
    const pos = i % 4;
    const at = tune.next - now;

    // The bass, straight off the station's pattern: a step's weight of 0 is a
    // rest, and anything under it plays that much of the note.
    const beat = st.bassPat[pos];
    if (beat) {
      tone(st.roots[bar], {
        type: st.bass,
        at,
        dur: step * 0.9,
        gain: st.bassGain * beat,
        attack: 0.012,
        cutoff: st.bassCutoff
      });
    }

    // Two soft chord tones in the middle of each bar, a bare fifth.
    if (pos === 2) {
      tone(st.chords[bar][1], {
        type: 'sine',
        at,
        dur: step * 1.1,
        gain: st.padGain,
        attack: 0.02,
        cutoff: 1600
      });
      tone(st.chords[bar][2], {
        type: 'sine',
        at,
        dur: step * 1.1,
        gain: st.padGain * 0.8,
        attack: 0.02,
        cutoff: 1600
      });
    }

    // The melody: a note or two to the bar. A whistling station slides up into
    // each note; a plucked one is picked short, like strings.
    if (st.melody[i]) {
      const f = st.melody[i];
      tone(st.scoop ? f * 0.9 : f, {
        to: st.scoop ? f : 0,
        glide: st.scoop ? 0.09 : 0,
        type: st.melodyType,
        at,
        dur: st.pluck ? step * 0.8 : step * 1.6,
        gain: st.melodyGain,
        attack: st.pluck ? 0.004 : 0.02,
        cutoff: st.melodyCutoff
      });
    }

    // The hoofbeats: a filtered tap over the bass, its own pattern to a bar.
    const hoof = st.clop ? st.clop[pos] : 0;
    if (hoof) noise(at, 0.045, 0.022 * hoof, 4200);

    tune.step += 1;
    tune.next += step;
  }
}
