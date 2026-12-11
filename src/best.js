// The best run so far, kept in localStorage so it survives a reload, a restart
// and closing the game. Anything unexpected in storage is treated as no record
// rather than being allowed to break the start screen.
//
// Besides the takings and the clock it keeps the best of the four things a run
// does, so the summary at the end can mark the ones that beat it. A record saved
// before those existed simply reads as none of them.

const KEY = 'neon-streets-best';

const EMPTY = { cash: 0, time: 0, combo: 0, fares: 0, cars: 0, rammed: 0 };

const count = (value) => Math.max(0, Number(value) || 0);

/// The stored record, or an empty one when nothing has been stored yet.
export function loadBest() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const saved = JSON.parse(raw);
    return {
      cash: count(saved.cash),
      time: count(saved.time),
      combo: count(saved.combo),
      fares: count(saved.fares),
      cars: count(saved.cars),
      rammed: count(saved.rammed)
    };
  } catch (err) {
    // Storage can be unavailable (private browsing, a blocked cookie jar) or
    // hold something that is not JSON. Either way, start from scratch.
    return { ...EMPTY };
  }
}

/// Stores a record. A save that fails costs the run its place in history and
/// nothing more, so the error is swallowed on purpose.
export function saveBest(best) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        cash: count(best.cash),
        time: count(best.time),
        combo: count(best.combo),
        fares: count(best.fares),
        cars: count(best.cars),
        rammed: count(best.rammed)
      })
    );
  } catch (err) {
    // Nothing to do: the run still counted for this session.
  }
}

const CAR_KEY = 'neon-streets-car';

/// Which car was last taken out, or -1 when nothing has been chosen yet.
export function loadCarChoice() {
  try {
    const saved = Number(localStorage.getItem(CAR_KEY));
    return Number.isInteger(saved) && saved >= 0 ? saved : -1;
  } catch (err) {
    return -1;
  }
}

export function saveCarChoice(index) {
  try {
    localStorage.setItem(CAR_KEY, String(index));
  } catch (err) {
    // The choice just will not outlive this session.
  }
}


const STATION_KEY = 'neon-streets-station';

/// Which station the stereo was last tuned to, or -1 when none has been picked.
export function loadStation() {
  try {
    const raw = localStorage.getItem(STATION_KEY);
    if (raw === null) return -1;
    const saved = Number(raw);
    return Number.isInteger(saved) && saved >= 0 ? saved : -1;
  } catch (err) {
    return -1;
  }
}

export function saveStation(index) {
  try {
    localStorage.setItem(STATION_KEY, String(index));
  } catch (err) {
    // The station just will not outlive this session.
  }
}


const PAINT_KEY = 'neon-streets-paint';

/// The paint each of the three cars was last left in, or an empty list when
/// nothing has been repainted yet. -1 marks one that was never painted.
export function loadPaints() {
  try {
    const raw = localStorage.getItem(PAINT_KEY);
    if (raw === null) return [];
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) return [];
    return saved.map((value) => (Number.isInteger(value) && value >= 0 ? value : -1));
  } catch (err) {
    return [];
  }
}

export function savePaints(paints) {
  try {
    localStorage.setItem(PAINT_KEY, JSON.stringify(paints));
  } catch (err) {
    // The paint just will not outlive this session.
  }
}


const MOTION_KEY = 'neon-streets-motion';

/// Whether motion was turned down. It is not unless it was asked for, and
/// anything unreadable in storage leaves the game moving as it always has.
export function loadReduceMotion() {
  try {
    return localStorage.getItem(MOTION_KEY) === 'on';
  } catch (err) {
    return false;
  }
}

export function saveReduceMotion(on) {
  try {
    localStorage.setItem(MOTION_KEY, on ? 'on' : 'off');
  } catch (err) {
    // The setting just will not outlive this session.
  }
}


const RUNS_KEY = 'neon-streets-runs';

/// The last few runs, newest first: what each one made, how long it lasted and
/// how it ended. Anything unreadable in storage is left out rather than allowed
/// to break the sheet.
export function loadRuns() {
  try {
    const raw = localStorage.getItem(RUNS_KEY);
    if (raw === null) return [];
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) return [];
    return saved
      .filter((run) => run && typeof run === 'object')
      .map((run) => ({
        cash: count(run.cash),
        time: count(run.time),
        end: typeof run.end === 'string' ? run.end : 'Busted',
        combo: count(run.combo),
        fastest: count(run.fastest),
        fares: count(run.fares),
        cars: count(run.cars),
        rammed: count(run.rammed)
      }))
      .slice(0, 8);
  } catch (err) {
    return [];
  }
}

export function saveRuns(runs) {
  try {
    localStorage.setItem(RUNS_KEY, JSON.stringify(runs.slice(0, 8)));
  } catch (err) {
    // The list just will not outlive this session.
  }
}


// ---- The day's challenge -------------------------------------------------

const CHALLENGE_KEY = 'neon-streets-challenge';

/// The one challenge for a given day, worked out from the date alone: the same
/// day reads the same challenge on every device and after every reload, and
/// midnight brings the next one. Half the days ask for a cash target, which any
/// car can meet; the rest ask for a time survived in one named car.
export function dailyChallenge(dateKey, carNames) {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const kind = h % 2 === 0 ? 'cash' : 'time';
  if (kind === 'cash') {
    const amount = [1000, 1500, 2000, 2500][(h >>> 3) % 4];
    return { kind, amount, text: `Today · take $${amount} in one run` };
  }
  const seconds = [60, 90, 120][(h >>> 3) % 3];
  const carIndex = (h >>> 6) % Math.max(1, carNames.length);
  return {
    kind,
    seconds,
    carIndex,
    text: `Today · survive ${seconds}s in the ${carNames[carIndex]}`
  };
}

/// Whether today's challenge has been met, kept with the date it was met on:
/// a tick from yesterday reads as unmet the moment the day turns.
export function loadChallenge() {
  try {
    const raw = localStorage.getItem(CHALLENGE_KEY);
    if (!raw) return { date: '', met: false };
    const saved = JSON.parse(raw);
    return {
      date: typeof saved.date === 'string' ? saved.date : '',
      met: Boolean(saved.met)
    };
  } catch (err) {
    return { date: '', met: false };
  }
}

export function saveChallenge(saved) {
  try {
    localStorage.setItem(
      CHALLENGE_KEY,
      JSON.stringify({ date: saved.date, met: Boolean(saved.met) })
    );
  } catch (err) {
    // The tick just will not outlive this session.
  }
}

// ---- The first-run tutor -------------------------------------------------

const TUTOR_KEY = 'neon-streets-taught';

/// Whether the first-run hints have already done their job: once the driver
/// has taken a bag from Sal the hints stand down for good.
export function loadTutor() {
  try {
    return localStorage.getItem(TUTOR_KEY) === 'done';
  } catch (err) {
    return false;
  }
}

export function saveTutor() {
  try {
    localStorage.setItem(TUTOR_KEY, 'done');
  } catch (err) {
    // The hints will simply come round again next time.
  }
}

// ---- The how-to-play sheet -----------------------------------------------

const GUIDE_KEY = 'neon-streets-guide';

/// Whether the how-to-play sheet has been opened and closed once. A fresh
/// device gets it on the first start screen; after that it waits behind the
/// start and pause buttons instead of interrupting a returning player.
export function loadGuide() {
  try {
    return localStorage.getItem(GUIDE_KEY) === 'seen';
  } catch (err) {
    return false;
  }
}

export function saveGuide() {
  try {
    localStorage.setItem(GUIDE_KEY, 'seen');
  } catch (err) {
    // The sheet will simply offer itself once more on the next start screen.
  }
}