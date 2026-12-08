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

// Three stations, each a loop of its own: a slow calm one, the chase tune the
// game has always had, and a harder one for when the police are close. A station
// is four chords, one to a bar, over a soft bass pulse with a sparse melody
// above it. Nothing here is a raw square wave, and every voice is filtered and
// takes its time to rise: that is what keeps a synth from buzzing. Bass sits
// around A2 rather than A1, because a phone's speaker cannot reproduce a 55 Hz
// note and only turns it into mud.
const STATIONS = [
  {
    name: 'Night Drive', // calm: slow, soft, and nothing sharp in it
    bpm: 72,
    perStar: 6,
    bass: 'triangle',
    bassCutoff: 380,
    bassGain: 0.095,
    padGain: 0.03,
    melodyType: 'sine',
    melodyCutoff: 1700,
    melodyGain: 0.05,
    ticks: false,
    roots: [130.81, 110.0, 98.0, 116.54], // C3, A2, G2, Bb2
    chords: [
      [261.63, 329.63, 392.0], // C:  C4 E4 G4
      [220.0, 261.63, 329.63], // Am: A3 C4 E4
      [196.0, 246.94, 293.66], // G:  G3 B3 D4
      [233.08, 293.66, 349.23] // Bb: Bb3 D4 F4
    ],
    melody: [0, 523.25, 0, 0, 0, 440.0, 0, 0, 0, 392.0, 0, 0, 0, 349.23, 0, 0]
  },
  {
    name: 'Neon Chase', // the chase the game always had: Am, F, C, G
    bpm: 92,
    perStar: 12,
    bass: 'triangle',
    bassCutoff: 520,
    bassGain: 0.1,
    padGain: 0.031,
    melodyType: 'sine',
    melodyCutoff: 2400,
    melodyGain: 0.05,
    ticks: true,
    roots: [110.0, 87.31, 130.81, 98.0], // A2, F2, C3, G2
    chords: [
      [220.0, 261.63, 329.63], // Am: A3 C4 E4
      [174.61, 220.0, 261.63], // F:  F3 A3 C4
      [261.63, 329.63, 392.0], // C:  C4 E4 G4
      [196.0, 246.94, 293.66] // G:  G3 B3 D4
    ],
    melody: [0, 0, 0, 440.0, 0, 0, 0, 523.25, 0, 0, 0, 659.25, 0, 0, 0, 587.33]
  },
  {
    name: 'Redline', // harder: a saw bass, faster, with the beat pushed
    bpm: 118,
    perStar: 14,
    bass: 'sawtooth',
    bassCutoff: 700,
    bassGain: 0.075,
    padGain: 0.024,
    melodyType: 'triangle',
    melodyCutoff: 2600,
    melodyGain: 0.05,
    ticks: true,
    roots: [110.0, 98.0, 116.54, 130.81], // A2, G2, Bb2, C3
    chords: [
      [220.0, 261.63, 329.63], // Am
      [196.0, 246.94, 293.66], // G
      [233.08, 293.66, 349.23], // Bb
      [261.63, 329.63, 392.0] // C
    ],
    melody: [440.0, 0, 523.25, 0, 0, 587.33, 0, 392.0, 466.16, 0, 349.23, 0, 523.25, 0, 659.25, 0]
  }
];

/// How many stations the stereo has.
export const STATION_COUNT = STATIONS.length;

// The one the stereo is tuned to. Station 1 is the chase tune the game always
// had, so a player who never touches the dial hears what they always heard.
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
  { to = 0, type = 'square', at = 0, dur = 0.12, gain = 0.15, attack = 0.008, cutoff = 0 } = {}
) {
  const t = ctx.currentTime + Math.max(0, at);
  const osc = ctx.createOscillator();
  const env = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);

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

/// A rising and falling wail: another police car has joined in, or the sirens
/// are right behind a car dragging on a flat tyre, when they come up louder.
export function playSiren(louder = false) {
  if (!usable()) return;
  const gain = louder ? 0.2 : 0.09;
  tone(620, { to: 990, type: 'sawtooth', dur: 0.3, gain });
  tone(990, { to: 620, type: 'sawtooth', at: 0.28, dur: 0.34, gain });
  if (louder) tone(1240, { to: 780, type: 'sawtooth', at: 0.12, dur: 0.3, gain: gain * 0.5 });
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
    const i = tune.step % 16;
    const bar = Math.floor(i / 4);
    const pos = i % 4;
    const at = tune.next - now;

    // The bass pulse: felt on the beat, lighter on the off-beats.
    tone(st.roots[bar], {
      type: st.bass,
      at,
      dur: step * 0.9,
      gain: pos === 0 ? st.bassGain : st.bassGain * 0.55,
      attack: 0.012,
      cutoff: st.bassCutoff
    });

    // Two soft chord tones in the middle of each bar.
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

    // The melody: a note or two to the bar, all of them tones of the chord.
    if (st.melody[i]) {
      tone(st.melody[i], {
        type: st.melodyType,
        at,
        dur: step * 1.6,
        gain: st.melodyGain,
        attack: 0.02,
        cutoff: st.melodyCutoff
      });
    }

    // A quiet tick on the off-beats keeps the time without any hiss.
    if (st.ticks && (pos === 1 || pos === 3)) noise(at, 0.035, 0.012, 5200);

    tune.step += 1;
    tune.next += step;
  }
}
