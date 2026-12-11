// The whole game: a top-down street grid. Drive the car, collect cash, and keep
// out of the police cars that chase you. More police join the longer you stay
// on the street. Every rule and drawing here is original, made in code.

import { registerIcons } from '../icons.js';
import { haptic } from '../haptics.js';
import { makeTextures, PALETTE, PED_VARIANTS, TRAFFIC_TINTS } from '../textures.js';
import { loadBest, saveBest, loadCarChoice, saveCarChoice, loadStation, saveStation, loadPaints, savePaints, loadRuns, saveRuns, loadReduceMotion, saveReduceMotion, dailyChallenge, loadChallenge, saveChallenge, loadTutor, saveTutor, loadGuide, saveGuide } from '../best.js';
import { RunFlow, STATE } from '../fsm.js';
import {
  initAudio,
  isAudioMuted,
  setAudioMuted,
  playCash,
  playSiren,
  playBust,
  playAlarm,
  playHorn,
  playTick,
  startTune,
  stopTune,
  updateTune,
  unlockAudio,
  startEngine,
  enginePitch,
  stopEngine,
  setStation,
  stationName,
  STATION_COUNT
} from '../audio.js';

const BLOCK = 260; // side of one city block
const ROAD = 140; // width of one road
const COLS = 6; // blocks across and down
const WORLD = COLS * (BLOCK + ROAD) + ROAD;
const START_JUNCTION = 3;
const CAR_SPEED = 240;
const CASH_COUNT = 10;
const CASH_VALUE = 100;
const CASH_RESPAWN_MS = 3000;
const COMBO_WINDOW_MS = 2000; // pick up again inside this and the combo rises
const COMBO_MAX = 5;
const FIRST_WANTED_MS = 30000; // the first police car comes at half a minute: the night starts learnable
const WANTED_EVERY_MS = 20000; // and the chase builds slowly after that
const MAX_POLICE = 6;
const COOL_START_MS = 12000; // unseen this long and one star comes off
const COOL_EVERY_MS = 8000; // and one more for every stretch this long after that
const COOL_SIGHT = 520; // a police car this close has the car in its sight
const CONTROL_BAND = 170; // bottom strip reserved for the touch controls
const STICK_RADIUS = 56;
const BUTTON_RADIUS = 52;
const CAMERA_PAD = 800; // how far the camera may look past the city's edge
const HUD_TOP = 20; // where the HUD starts, clear of the mirror strip
const MIRROR_H = 16; // the depth of the strip along the top edge
const MIRROR_POLICE = 780; // how far back the mirror shows the police
const MIRROR_TRAFFIC = 520; // and the headlights of the cars behind
// The city is looked at from a little above and to the south-east rather than
// straight down, so every block stands up off the pavement: its roof sits on top
// of its sides, set back from the kerb, and the block throws its shadow across
// the street. A car throws one too, so nothing reads as paint on the road.
const STREET_LIFT = 13; // how far a roof is set in from the south and east kerbs
const STREET_SLOPE = 3; // and the sliver of wall left along the two lit sides
const SHADOW_DROP = 30; // how far the shadow of a block falls to the south-east
const CAR_SHADOW = 6; // and how far the shadow of a car sits off it, the same way
// The three cars a run can be taken out in. Each drives its own way: the coupe
// is quick but slides on a wet road, the sedan holds the road but is slow, and
// the stock car sits between the two.
const CARS = [
  { name: 'Coupe', speed: 285, boost: 1.9, grip: 0.02, tint: 0x7cff9b },
  { name: 'Stock', speed: 240, boost: 1.7, grip: 0.00003, tint: 0x00e5ff },
  { name: 'Sedan', speed: 205, boost: 1.5, grip: 0.00000001, tint: 0xffb020 }
];
const STOCK_CAR = 1;
const CAR_TURN = 14; // how fast a car swings round to face where it is going
// A motorcycle taken off the street. It is quicker than any of the three cars
// and swings round tighter, but it is much lighter, so it carries its turns a
// good deal further on a wet road and further still on ice.
const BIKE_SPEED = 320; // its own top speed, above the quickest car
const BIKE_BOOST = 2.05; // and its own nitro
const BIKE_GRIP = 0.09; // larger than any car's, so the back end steps out
const BIKE_TURN = 20; // and it turns in quicker than a car
const BIKE_CHANCE = 6; // one car in six on the roads is a bike instead
const ALARM_MS = 4000; // how long a taken car's alarm whoops for
const ALARM_CHECK_MS = 800; // how often it tries to call a car in
const ALARM_CHANCE = 0.12; // how likely the first try is; each one after is likelier
// The pit manoeuvre: from four stars a police car pulls alongside and swerves
// into the rear quarter, throwing the car into a spin that has to be caught.
const PIT_FROM = 4; // the wanted level that brings it out
const PIT_COOLDOWN_MS = 5000; // it is never tried twice inside this
const PIT_SPIN_MS = 800; // how long the car is out of control
const PIT_SPIN_RATE = 7; // how fast it spins, in radians a second
const PIT_SWING = 0.6; // how far off its line the hit throws it
const PIT_SLIDE = 0.8; // and how much of its speed it keeps while sliding
const PIT_RANGE = 70; // how close the police car has to be
const PIT_LEVEL = 6; // it has to be level with the player, not out in front
const PIT_REACH = 70; // and no further back than this
const PIT_ALONGSIDE = 12; // nor straight behind: it has to be out at the side
const PIT_MIN_SPEED = 140; // the car has to be moving for it to matter
const DEFAULT_STATION = 1; // the chase tune, until the dial is turned
const BOOST_DRAIN = 0.55; // tank spent per second of boost
const BOOST_RECHARGE = 0.16; // tank refilled per second of driving
const PERK_ARMOUR_FLOOR = 0.25; // armour picks halve the bites, to this floor
const PERK_HOLD_MS = 4000; // how long the upgrade cards wait before auto-resume
const BOOST_MIN = 0.15; // tank needed before a burst can start
const PED_COUNT = 12;
const PED_SPEED = 55;
const PED_COST = 100; // what hitting someone on foot takes off the takings
const PED_RESPAWN_MS = 4000;
const PED_PAD = 26; // how far the sidewalk sits outside a block
const GARAGE_COUNT = 4;
const GARAGE_HIDE_MS = 3000; // how long the car stays out of sight
const GARAGE_COOLDOWN_MS = 6000; // how long a door stays shut after it opens
const BANK_PAY = 900; // what the vault pays: a fat slice, never the whole debt on its own
const BANK_HOLD_MS = 6000; // the car has to stand still beside the door this long
const BANK_RANGE = 150; // how close to the door the car has to be
const BANK_SETTLE_MS = 250; // a car that has eased off this long is counted as stopped
const BANK_DRIVE_OFF = 120; // a car moving faster than this has driven off and loses the hold
const BANK_RING = 40; // the ring drawn on the road at the door
const BANK_SHOW = 360; // the ring appears once the car is this near
const SPRAY_COST = 500; // what a respray takes off the takings
const SPRAY_SHUT_MS = 20000; // how long the shop stays shut afterwards
const SPRAY_RANGE = 80; // how close to the door the car has to be
const SPRAY_SLOW = 50; // and how near a stop, so it is never charged by accident
const DAMAGE_TRAFFIC = 0.06; // what a shunt with a civilian car takes off the car
const DAMAGE_ROADBLOCK = 0.1; // and driving into a roadblock
const DAMAGE_SPIKE = 0.08; // and running over a strip of spikes
const DAMAGE_SMOKE = 0.35; // below this the bonnet smokes
const GARAGE_REPAIR = 0.5; // what a visit to a garage puts right
const BAY_REPAIR_MS = 4000; // how long the home bay takes to put the car's damage right
const SCAN_HOLD_MS = 3000; // how long a line from the police scanner stays up
const TRAFFIC_CARS = 20; // the fleet: fewer than the streets could hold, so a phone keeps its frames
const TRAFFIC_SPEED = 130;
const TRAFFIC_LANE = 30; // how far each direction runs from a road's centre line
const TRAFFIC_TURN = 0.35; // how often a car turns at a junction
const TRAFFIC_COST = 60; // what a shunt takes off the takings
const TRAFFIC_STOP_MS = 700; // how long a shunt holds the player's car still
const TRAFFIC_GRACE_MS = 1200; // a second touch during that stop is not charged
const RIVAL_SPEED = 200; // quick enough to beat the player to a bundle
const RIVAL_TAKE = 48; // how close it has to be to swipe one
const RIVAL_DIVE = 140; // this close, it goes straight at the money
const RIVAL_AWAY_MS = 10000; // how long a rammed rival stays off the street
const RIVAL_STRAY = 380; // this far past the edge of the view, it is brought back
const RIVAL_RESPAWN_MS = 6000; // a bundle it takes is back on the street later
const ROADBLOCK_FROM = 4; // the wanted level that brings the barriers out
const ROADBLOCK_CLEAR_MS = 8000; // a barrier is taken down after this
const ROADBLOCK_EVERY_MS = 7000; // how soon another can be set up
const ROADBLOCK_COST = 150; // what driving into one costs
const ROADBLOCK_SIDE = 30; // how far each parked car sits from the centre line
const SPIKE_FROM = 4; // the wanted level that brings the spike strips out
const SPIKE_CLEAR_MS = 12000; // a strip is lifted off the road after this
const SPIKE_EVERY_MS = 9000; // how long the road stays clear before another
const SPIKE_BURST_MS = 6000; // how long a burst tyre drags and will not boost
const SPIKE_PULL = 72; // how hard the flat drags the car to one side, in px/s
const SPIKE_SIREN_MS = 1600; // the siren sounds this often while a tyre is out
const SPIKE_SPAN = ROAD - 60; // how much of the road the strip covers
const SPIKE_OFFSET = 24; // it blocks one side, leaving a gap along the other kerb
const SPIKE_THICK = 26; // how deep the strip lies along the road
// A spare wheel on one street, for a burst tyre. Picked up by driving over it,
// it is gone for the rest of the run and back on the next one.
const SPARE_RADIUS = 14; // the size of the tyre drawn on the road
const SPARE_PICK = 26; // how close the car has to pass over it to take it
const RAIN_MS = 40000; // how long a shower lasts once it starts
const RAIN_FIRST = [30000, 50000]; // when the first shower of a run arrives
const RAIN_GAP = [55000, 85000]; // how long the streets stay dry in between
const RAIN_DROPS = 90;
const ICE_SLIP = 0.35; // black ice multiplies how far the car carries its turn
const ICE_SOON_MS = 6000; // the radar calls the ice this long before it arrives
const HELI_FROM = 3; // the wanted level that puts a helicopter up
const HELI_SPEED = 165; // slower than the car, so it trails instead of catching
const HELI_ORBIT = 70; // how far off the car it circles
const HELI_BEAM = 0.8; // how fast its searchlight sweeps round, in radians a second
const HELI_REACH = 165; // how far from the aircraft the pool of light falls
const HELI_POOL = 66; // the radius of that pool on the street
const HELI_CALL_MS = 6000; // how soon the light can call another car in
const FARE_PAY = 400; // what a fare pays however late it is
const FARE_TIP = 300; // the full tip for arriving on time
const FARE_TIP_STEP = 15; // the tip loses this much for every second late
const FARE_CLEAN_BONUS = 100; // on top of fare and tip for a fare with no hit on the way
const CLEAN_RIDE_MS = 2000; // how long the CLEAN RIDE tag flashes for
const FARE_MS = 20000; // the run to the drop-off is worth a full tip up to here
const FARE_PICKUP_RANGE = 80; // how close the car has to stop beside a passenger
const FARE_DROP_RANGE = 90;
const FARE_SLOW = 60; // the car must be near a stop for a passenger to get in
const FARE_NEAR = [200, 450]; // close enough to be seen from the car
const FARE_AWAY = 700; // how far the drop-off is from the pickup
const DELIVERY_BOX = 100; // the box fee, paid however the food arrives
const DELIVERY_PAY = 500; // on top of it when the food gets there hot
const DELIVERY_MS = 40000; // the window to make the drop-off
const DELIVERY_COLD_MS = 20000; // after that the food is cold: the box fee alone
const DELIVERY_AWAY = 1150; // the drop-off is across the city, not round the corner
const DELIVERY_NEAR = [200, 460]; // how far out the restaurant is when it turns up
const DELIVERY_RANGE = 85; // how close the car has to be to pick the box up
const DELIVERY_DROP_RANGE = 95; // and to hand it over
const DELIVERY_SLOW = 60; // the car must be near a stop for the box to go in
// The other courier: a scooter after the same restaurant bags.
const COURIER_SPEED = 175; // quicker through the back streets than it looks
const COURIER_TAKE = 46; // how close it has to be to a bag or a door
const COURIER_CARRY_MS = 3000; // how long it runs off with a bag it took
const COURIER_STUN_MS = 700; // how long a shove keeps it off its route
const DELIVERY_BONUS = 150; // paid on top when the player reaches the door first
// Sal's corner: the liquor store on the block, and the fifteen hundred the run
// starts in the red for. Every job Sal hands over is a bag carried across the
// city, everything the night makes comes off what is owed, and the run is won
// the moment the debt is clear — the night ends with Sal letting you go.
const SAL_DEBT = 2500; // what the run owes Sal before a wheel turns: a night of work, not one lucky hit
const SAL_PAY = 600; // what the first job from Sal pays off the debt
const SAL_PAY_STEP = 300; // and each job after it pays this much more
const SAL_COL = 4; // the block Sal's store stands on
const SAL_ROW = 4;
const SAL_RANGE = 150; // how close to the corner the bag is handed over
const SAL_AWAY = [700, 1500]; // how far across the city the drop-off sits
const SAL_MARK = 112; // how far ahead of the car the chevron floats
const HEAT_SEGS = MAX_POLICE; // one segment of heat for each car called out
const RUNS_KEPT = 8; // how many runs the sheet on the start screen holds
const BOOK_HOLD_MS = 700; // how long the book, or Backspace, is held to ask about clearing
// The far side of the tunnel: a second city with wider streets and fewer blocks,
// laid out east of the one the run starts in.
const FAR_GAP = 760; // the open ground between the two cities
const FAR_X = WORLD + FAR_GAP; // where the far city begins
const FAR_BLOCK = 340; // its blocks are bigger
const FAR_ROAD = 220; // its streets are wider
const FAR_COLS = 3; // and there are far fewer of them
const FAR_W = FAR_COLS * (FAR_BLOCK + FAR_ROAD) + FAR_ROAD;
const FAR_H = FAR_W;
const FAR_WORLD = FAR_X + FAR_W; // the whole world the two cities sit in
const TUNNEL_MOUTH = 96; // how far into a mouth the car has to be to cross
const HOME_C = COLS - 1; // the block the player's own garage takes: the bottom corner
const HOME_R = COLS - 1;
const HOME_COOLDOWN_MS = 20000; // how long before the doors will drop the heat again
const JACK_RANGE = 110; // how close a civilian car has to be to be taken
const JACK_SIGHT = 420; // how close the police must be to see the swap
const JACK_DECOY_MS = 4000; // how long they keep driving to the car left behind
const SWAP_RADIUS = 38; // the touch button for taking a car
const HORN_RADIUS = 34; // the touch button for the horn, sized for a thumb
const DOOR_RADIUS = 34; // the touch button for getting out of the car or back in
const WALK_SPEED = 90; // the driver on foot walks at this pace
const GET_IN_RANGE = 60; // how close on foot to the car it can be got back into
const ON_FOOT_CAR_RANGE = 70; // how close on foot a car can be got into, from any side
const OFFICER_FROM = 200; // a police car this close to a figure on foot stops and sends one out
const OFFICER_SPEED = 110; // out on foot: catchable on a straight, outwalkable round corners
const OFFICER_CATCH = 14; // how close an officer gets before the run is over
const MAG_SIZE = 8; // rounds to a magazine
const RELOAD_MS = 1000; // how long putting a magazine in takes
const SHOT_GAP_MS = 220; // how soon the next round can leave the gun
const SHOT_RANGE = 420; // how far a round reaches
const AIM_AHEAD = 120; // how far ahead of the figure the crosshair sits with no pointer
const PED_STOP_MS = 3000; // a pedestrian who is shot stands where they are this long
const POLICE_HOLD_MS = 1200; // a police car that is shot is held up this long
const FOOT_HIT = 0.34; // what a police car running the figure down takes off the bar
const KNOCK_MS = 1000; // how long the figure is flat after a hit
const KNOCK_SLIDE = 190; // how fast the ragdoll is thrown away from the hit
const KNOCK_DRAG = 3.2; // and how quickly the slide drags to a stop
const HORN_RANGE = 120; // pedestrians this close to the nose jump aside
const HORN_STEP_MS = 450; // how often a held horn sounds and clears again
const HORN_SCARE_MS = 900; // how long someone keeps stepping away from the car
const HORN_AWAY = 170; // how fast they step
const NIGHT_FIRST = 45000; // halfway into a normal run the city goes dark
const NIGHT_MS = 40000; // how long night lasts before the day comes back
const SKID_FADE_MS = 10000; // how long a mark stays on the road
const SKID_MAX = 150; // how many marks are kept before the oldest goes
const SKID_SPEED = 110; // how fast the car must be going to leave any
const SKID_TURN = 2.4; // how fast it must be swinging round, in rad per second
const SKID_BRAKE = 1400; // or how hard it must be stopping, in px per second
// The drift bonus: a slide at speed, with the nose well off where the car is
// going, fills a meter that pays out in short steps while the slide is held.
const DRIFT_SPEED = 150; // the car must be moving at least this fast to drift
const DRIFT_ANGLE = 0.35; // and its nose must be this far off its line, in radians
const DRIFT_RATE = 60; // how fast the meter fills, in points a second
const DRIFT_PAY_STEP = 40; // the meter pays out in cash each time it reaches this
// The near miss: a civilian car that goes by close enough to be felt, but never
// touches the car, pays a little and keeps the cash combo alive. Each car pays
// once per pass, and it has to pull well clear before it can pay again.
const NEAR_MISS_REACH = 46; // how close the two centres have to come, in pixels
const NEAR_MISS_CLEAR = 80; // how far apart they have to be again before it can pay again
const NEAR_MISS_PAY = 40; // what a near miss pays into the takings: pocket money, not the mortgage
// The railway: a freight line over the west edge of the city, through the top
// row of blocks, with two level crossings and a shed it runs into at the end.
const RAIL_ROW = 0; // the block row the line runs through
const RAIL_FROM = 0; // it comes in over the west edge of the city
const RAIL_TO = 2 * (BLOCK + ROAD); // and ends short of the third street across
const RAIL_Y = ROAD + BLOCK / 2; // the centre line of the track
const RAIL_BED = 46; // how far the ballast lies out from it
const RAIL_CROSSINGS = 2; // how many streets it crosses
const RAIL_SHED = 96; // how deep the shed at the end of the yard is
const RAIL_WARN_MS = 15000; // the barriers are down this long before a train
const RAIL_GAP = [16000, 30000]; // the crossing stands open in between
const RAIL_FIRST = [15000, 26000]; // when the first warning of a run comes
const TRAIN_SPEED = 300; // px per second, so a train clears the yard in four
const TRAIN_CARS = 3;
const TRAIN_CAR = 150; // the length of one vehicle
const TRAIN_GAP = 14; // the coupling between two of them
const TRAIN_LEN = TRAIN_CARS * TRAIN_CAR + (TRAIN_CARS - 1) * TRAIN_GAP;
const TRAIN_HALF = 28; // half the width of the widest vehicle across the rails
const RAIL_HIT = 34; // this near the rails, the car is on the track
const FONT = '-apple-system, system-ui, sans-serif';

// ---- The how-to-play sheet's words --------------------------------------
// The sheet is a static explainer, but its figures are read from the same
// constants the street pays from, so it cannot quietly drift out of step with
// the run. Chinese is the body; the game's English terms stay as they are.
const GUIDE_LATE_PAY = Math.round((DELIVERY_BOX + DELIVERY_PAY) / 2);

const GUIDE_START_ROWS = [
  { kind: 'h', text: '目标' },
  {
    kind: 'p',
    text: `欠 Sal $${SAL_DEBT}。把债还清就赢；被警察抓到 = BUSTED，车毁 = WRECKED。`
  },
  { kind: 'h', text: '第一步' },
  {
    kind: 'p',
    text:
      '跟绿色箭头到绿圈，减速停下拿 Sal 的包；再跟紫色箭头到紫圈送达。' +
      '送达后三选一强化卡：点一张，或按 1 / 2 / 3。'
  },
  { kind: 'h', text: '操作' },
  {
    kind: 'p',
    text: '手机：左摇杆开车；右侧按钮是加速 / 氮气、喇叭、车门、换车。'
  },
  {
    kind: 'p',
    text:
      '桌面：WASD / 方向键 · Space 手刹 · Shift 氮气 · E 换车 · F 下车 · ' +
      'Q 换弹 · P 暂停 · M 静音 · R 重开。'
  },
  { kind: 'h', text: '警察' },
  {
    kind: 'p',
    text: `星星越多，警察越多。躲进车库可以降星；喷漆店 $${SPRAY_COST} 清空全部星。`
  },
  { kind: 'h', text: '步行' },
  {
    kind: 'p',
    text:
      'F 或车门按钮下车。摇杆 / 方向键走路，鼠标 / 手指瞄准，' +
      'Space 开枪，Q 换弹，E 回车上。'
  }
];

const GUIDE_MONEY_INTRO = '每一笔收入都先还 Sal 的债。Sal 的包是主线，其余是外快：';

const GUIDE_MONEY_ITEMS = [
  {
    title: 'Sal 的包 · 主线',
    body:
      `首单 $${SAL_PAY}，之后每单 +$${SAL_PAY_STEP}。` +
      '跟绿圈取包、紫圈送达；每次送完还能三选一强化卡。'
  },
  {
    title: '出租车载客',
    body:
      `慢速停在乘客旁接人：车费 $${FARE_PAY} + 小费最高 $${FARE_TIP} + ` +
      `无碰撞奖励 $${FARE_CLEAN_BONUS}。`
  },
  {
    title: '外卖',
    body:
      `餐盒费 $${DELIVERY_BOX} + 热乎送达 $${DELIVERY_PAY}；` +
      `迟到减半（共 $${GUIDE_LATE_PAY}），凉了只剩餐盒费 $${DELIVERY_BOX}；` +
      `先于 rival courier 送达再 +$${DELIVERY_BONUS}。`
  },
  {
    title: '银行金库',
    body: `在门口停满 ${BANK_HOLD_MS / 1000} 秒得 $${BANK_PAY}，但会招来全城警察。`
  },
  {
    title: '街上现金包',
    body:
      `每个 $${CASH_VALUE}；${COMBO_WINDOW_MS / 1000} 秒内连续捡，` +
      `连击最高 ×${COMBO_MAX}。`
  },
  {
    title: '险些擦车 · near miss',
    body: `贴着 civilian 车擦过但不碰撞：$${NEAR_MISS_PAY}。`
  },
  {
    title: '漂移',
    body: `高速漂移，把计量表攒满一段：$${DRIFT_PAY_STEP}。`
  },
  {
    title: '喷漆店 · 花钱保命',
    body: `花 $${SPRAY_COST} 清空全部星，之后关门 ${SPRAY_SHUT_MS / 1000} 秒。`
  },
  {
    title: '车库 · 躲藏修车',
    body:
      `躲进车库 ${GARAGE_HIDE_MS / 1000} 秒：降 1 星、修 ${GARAGE_REPAIR * 100}% 车损；` +
      '自家车库还能换车、改色、修满。'
  }
];

// Centre line of road i. Road i runs along x = roadCentre(i) and along y = roadCentre(i).
const roadCentre = (i) => i * (BLOCK + ROAD) + ROAD / 2;

// The far city's roads, across and down.
const farRoadX = (i) => FAR_X + i * (FAR_BLOCK + FAR_ROAD) + FAR_ROAD / 2;
const farRoadY = (i) => i * (FAR_BLOCK + FAR_ROAD) + FAR_ROAD / 2;

// A wall is the paint of a block with the light off it. The whole city is lit by
// one light, standing to the north-west, so the two faces of a block turned away
// from it are darker than the roof it carries and the two turned toward it.
function wallTone(color, k) {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * k));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * k));
  const b = Math.min(255, Math.round((color & 0xff) * k));
  return (r << 16) | (g << 8) | b;
}

function formatTime(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  // The run's state, read and written in one place: a write goes through the
  // machine (Loading → Ready → Playing ⇄ Paused → Settlement) in src/fsm.js, so
  // a move the table does not allow is dropped rather than made.
  get state() {
    return this.flow.state;
  }

  set state(next) {
    this.flow.enter(next);
  }

  create(data) {
    // Loading: the world is built here, and the state moves to ready with the
    // start screen at the end of it.
    this.flow = new RunFlow();
    makeTextures(this);
    registerIcons(this, ['siren', 'pause', 'banknote', 'zap', 'volume-2', 'volume-x', 'cloud-rain', 'repeat', 'radio', 'flame', 'user', 'car', 'snowflake', 'wrench', 'book', 'x', 'check', 'megaphone', 'door-open', 'crosshair', 'rotate-ccw', 'shield', 'gauge']);
    initAudio(this.sound);

    // The station the stereo was last left on, or the chase tune it always had.
    const savedStation = loadStation();
    this.station =
      savedStation >= 0 && savedStation < STATION_COUNT ? savedStation : DEFAULT_STATION;
    setStation(this.station);

    // Decided once: the stick is for touch screens only, and the band it takes
    // is given to the street. Never use 'ontouchstart' for this.
    this.touchUi = window.matchMedia('(any-pointer: coarse)').matches;

    // The world is up and the start screen is going on: ready.
    this.state = STATE.READY;
    this.clock = 0; // ms since the scene began, always running (for UI timing)
    this.elapsed = 0; // ms of driving, frozen while paused or busted
    this.cash = 0;
    // What is still owed to Sal on the corner. Everything the run makes comes
    // off it, and the night is won the moment it is clear.
    this.debt = SAL_DEBT;
    this.jobPay = SAL_PAY; // what the bag waiting at Sal's door pays
    this.job = null; // that job: a bag on the pavement, or one to be carried
    this.combo = 1; // what the next pickup is worth, up to COMBO_MAX
    this.comboUntil = 0; // ms of driving the combo stays alive until
    this.wanted = 0;
    this.nextWanted = FIRST_WANTED_MS;
    this.coolAt = 0; // when the next star comes off, if nothing finds the car
    this.restartAt = 0;
    this.best = loadBest(); // the record this run is measured against
    // Motion turned down on purpose: no camera shake on a hit, and the
    // searchlight is not swept round. The choice is kept between sessions.
    this.reduceMotion = loadReduceMotion();
    this.respawns = [];
    this.joyId = null;
    this.joyVec = { x: 0, y: 0 };
    this.joyKnob = { x: 0, y: 0 };
    this.boost = 1; // 0..1 nitro in the tank, full at the start of a run
    this.boosting = false;
    this.boostHeld = false; // a finger is holding the on-screen button
    this.boostBtnId = null;
    this.hidden = false; // the car is tucked in a garage, out of sight
    this.hiddenBy = null; // the garage holding it
    this.hiddenUntil = 0; // ms of driving before it comes back out
    this.stopUntil = 0; // a shunt by traffic holds the car still until then
    this.crashGrace = 0; // no second charge while still stuck on the first
    this.roadblocks = []; // barriers standing in the street right now
    this.nextRoadblockAt = 0;
    this.rival = null; // the black car going after the same money
    this.spike = null; // the one strip of spikes on the road, if any are down
    this.nextSpikeAt = 0;
    this.tyreUntil = 0; // ms of driving a burst tyre drags the car for
    this.tyreSide = 1; // which way it pulls while it is flat
    this.nextSirenAt = 0;
    this.raining = false;
    this.rainUntil = 0;
    this.nextWeatherAt = Phaser.Math.Between(RAIN_FIRST[0], RAIN_FIRST[1]);
    this.raindrops = null;
    this.night = false;
    this.nightUntil = 0;
    this.nextNightAt = NIGHT_FIRST;
    // The run is set in one of the two seasons: a winter of black ice, or a
    // summer whose dusk sits on the city for the whole run.
    this.season = Math.random() < 0.5 ? 'winter' : 'summer';
    this.heli = null; // the helicopter, once the chase has three stars
    this.heliShadow = null; // its shadow, kept on the street below it
    this.heliOrbit = 0;
    this.beamAngle = 0; // where its searchlight is pointing
    this.lit = false; // the car is in the light right now
    this.litCalledAt = 0; // when the light last called a car in
    this.fare = null; // the taxi job: a passenger waiting, or one on board
    this.topSpeed = CAR_SPEED; // what the car in hand will do right now
    this.baseSpeed = CAR_SPEED; // what the chosen car will do on its own
    this.boostMult = CARS[STOCK_CAR].boost;
    this.gripBase = CARS[STOCK_CAR].grip; // smaller holds the road better
    this.carIndex = STOCK_CAR; // set from the last session below
    // The paint each of the three cars is left in. A repaint at the home garage
    // steps one of them round the colours the traffic comes in, and it is kept
    // between sessions.
    const savedPaints = loadPaints();
    this.carPaints = CARS.map((car, i) => {
      const saved = savedPaints[i];
      return Number.isInteger(saved) && saved >= 0 ? saved : car.tint;
    });
    this.carTexture = 'player'; // how the car in hand looks
    this.carTint = null;
    this.onBike = false; // a motorcycle was taken rather than a car
    this.turnRate = CAR_TURN; // how fast it swings round to face where it goes
    this.canJackNow = false; // a civilian car is within reach
    this.skids = []; // the marks left on dry road, with the time each was made
    this.prevSpeed = 0;
    this.prevAngle = null;
    this.drift = 0; // the drift meter, filled while the car is sliding
    this.driftPaid = 0; // how much of the meter has already been paid out
    this.driftOn = false; // a slide is being held right now
    this.lastWheels = null; // where the rear wheels were last frame
    this.lastPuffAt = 0;
    this.damage = 1; // 0..1, how much of the car is still in one piece
    // The night's roguelike perks, chosen from cards after each bag delivered.
    // All of them live and die with this run.
    this.perkOpen = false;
    this.perkChoices = null;
    this.perkRects = null;
    this.armourMult = 1;
    this.driftRate = DRIFT_RATE;
    this.boostDrain = BOOST_DRAIN;
    this.boostRecharge = BOOST_RECHARGE;
    this.lastDamagePuff = 0; // when the bonnet last smoked
    // What the run has done, for the card that is shown when it ends.
    this.runStats = { combo: 1, fastest: 0, fares: 0, cars: 0, rammed: 0, jobs: 0, lastAt: 0 };
    this.runs = loadRuns(); // the last few runs, for the sheet on the start screen
    this.runsOpen = false; // that sheet is up
    // The how-to-play sheet is a screen inside Ready/Paused, not a new state:
    // a flag like runsOpen, with its own page number and the screen it came from.
    this.guideOpen = false;
    this.guidePage = 0;
    this.guideFrom = null;
    this.hornHeld = false; // a finger is on the horn button
    this.hornBtnId = null;
    this.nextHonkAt = 0; // a held horn sounds again at this
    this.clearAsk = false; // the sheet is asking whether to clear the runs
    this.bookHoldAt = 0; // a finger has been on the book since this
    this.bookHoldId = null; // and it is this finger
    this.keyHoldAt = 0; // Backspace has been held since this
    this.alarm = null; // the alarm of a car just taken, while it is still ringing
    this.pit = null; // the car is spinning after a pit manoeuvre
    this.pitCooldownUntil = 0; // no second attempt before this
    this.onFoot = false; // the driver has stepped out of the car and is on foot
    this.ammo = MAG_SIZE; // rounds left in the magazine
    this.reloadUntil = 0; // the elapsed time a reload is finished at, while one is under way
    this.nextShotAt = 0; // the next round may leave the gun no sooner than this
    this.footFacing = 0; // the way the figure on foot last moved or aimed
    this.pointerAim = false; // a mouse has been over the street, so the crosshair follows it
    // On foot the bar is the figure's own: a police car that runs it down, or a
    // round that catches it, takes a bite of this, and the car's bar is left
    // alone. Knocked flat, the controls are off until it is up again.
    this.footHealth = 1; // 0..1, how much of the figure on foot is left
    this.knockedUntil = 0; // while it is flat after a hit, the controls are off
    this.knockVx = 0; // the slide it was thrown with, and how fast
    this.knockVy = 0;
    // The officers that police cars have sent out after the figure on foot.
    this.officers = [];
    this.parked = null; // the car left standing while they are out of it

    this.cameras.main.setBackgroundColor(PALETTE.ground);
    this.physics.world.setBounds(0, 0, FAR_WORLD, Math.max(WORLD, FAR_H));

    this.inFar = false; // the car is over the far side of the tunnel
    this.tunnelReadyAt = 0; // the mouth will not take it again before this

    // The sides of the blocks and the shadows they throw, drawn once into a
    // layer of their own: this is what makes the city a street seen from a
    // little above, rather than a map of one laid flat on the page. It sits over
    // the road marks so a shadow darkens them, and under every car.
    this.blockGfx = this.add.graphics().setDepth(-14);
    this.drawCity();
    this.headlamps = [-1, 1].map(() =>
      this.add
        .image(0, 0, 'headlamp')
        .setOrigin(0, 0.5)
        .setDepth(3)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setVisible(false)
    );
    // Soft additive brake/tail lights and nitro exhaust glow.
    this.tailGlows = [-1, 1].map(() =>
      this.add
        .image(0, 0, 'glow-dot')
        .setDepth(11)
        .setTint(0xff2e55)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setVisible(false)
    );
    this.boostGlow = this.add
      .image(0, 0, 'glow-dot')
      .setDepth(9)
      .setTint(0x00e5ff)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false);
    // The far side of the tunnel is not built here: it cannot be reached before
    // the car has crossed the city, so putting it up would only hold the first
    // frame back. It is built once the first frame has been drawn instead.
    // A car's shadow is drawn every frame, over the road and the blocks' shadows
    // and under the car itself, so that it follows it round every corner.
    this.carShadowGfx = this.add.graphics().setDepth(-13);
    this.windowsGfx = this.add.graphics().setDepth(2).setAlpha(0.58);
    this.drawWindows();

    // Summer is one long dusk: the windows come on at full strength and stay on.
    if (this.season === 'summer') {
      this.night = true;
      this.nightUntil = Infinity;
      this.windowsGfx.setAlpha(1);
    }
    this.skidGfx = this.add.graphics().setDepth(-8);
    this.beamGfx = this.add.graphics().setDepth(4);
    this.createCash();
    this.createSal();
    this.spawnJob();
    this.createGarages();
    this.createBank();
    this.createSprayShop();
    this.createFarBank();
    this.createFarShop();
    this.createTunnels();
    this.createHomeGarage();
    this.createPlayer();
    this.createPeds();
    this.createTraffic();
    this.createRival();
    this.createRoadblocks();
    this.spawnFare();
    this.spawnDelivery();
    this.createCourier();
    this.createSpare();

    this.policeGroup = this.physics.add.group();
    this.physics.add.collider(this.policeGroup, this.walls);
    this.physics.add.overlap(this.player, this.policeGroup, this.busted, null, this);
    this.physics.add.overlap(this.player, this.cashGroup, this.collectCash, null, this);
    this.physics.add.overlap(this.player, this.peds, this.hitPed, null, this);
    // A car left standing while its driver is out of it: solid, so the police go
    // round it and the figure on foot cannot walk through it.
    this.parkedGroup = this.physics.add.staticGroup();
    this.physics.add.collider(this.policeGroup, this.parkedGroup);
    this.physics.add.collider(this.player, this.parkedGroup);

    // The camera is moved by hand in followPlayer(): the playfield sits above
    // the touch band, so the player is centred there rather than on the panel.
    this.setDistrictBounds();

    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys('W,A,S,D');
    this.keys = this.input.keyboard.addKeys('P,R,M,N,E,H,F,Q,SPACE,ENTER,ESC,BACKSPACE,ONE,TWO,THREE');
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);

    // Every tap and every key press is a chance to wake the sound: the browser
    // only lets a stopped AudioContext run again from a real gesture, so the
    // music and the effects come back after the app has been away rather than
    // staying silent for the rest of the game. The page coming back into view
    // asks for it too, which is when a phone stops the audio of a page.
    this.input.on('pointerdown', unlockAudio);
    this.input.keyboard.on('keydown', unlockAudio);
    const wakeAudio = () => unlockAudio();
    document.addEventListener('visibilitychange', wakeAudio);

    this.buildHud();

    // The car picked last time is the one waiting on the start screen.
    const saved = loadCarChoice();
    this.chooseCar(saved >= 0 && saved < CARS.length ? saved : STOCK_CAR, false);

    // The day's one challenge: worked out from the date, ticked when a run
    // meets it, and next to it the tick kept from earlier today, if there was
    // one. A tick from any other day reads as no tick at all.
    this.dayCheckAt = 0;
    this.today = this.todayKey();
    // The first-run tutor: the hints walk a new driver to the bag, the ring
    // and the drop-off, and stand down once a bag has been taken.
    this.tutorNeeded = !loadTutor();
    this.challenge = dailyChallenge(this.today, CARS.map((car) => car.name));
    const challengeSaved = loadChallenge();
    this.challengeMet = challengeSaved.date === this.today && Boolean(challengeSaved.met);

    // RESIZE mode: the canvas follows the panel, so the layout follows it too.
    this.scale.on('resize', this.layout, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.layout, this);
      document.removeEventListener('visibilitychange', wakeAudio);
      stopTune();
      stopEngine();
    });
    this.layout(this.scale.gameSize);
    this.followPlayer(0, true);

    this.updateWanted();
    this.setOverlay(
      'Neon Streets',
      this.touchUi ? 'Tap to start' : 'Press Space to start',
      '',
      { text: this.bestLine(), isNew: false }
    );

    // A fresh device gets the how-to-play sheet once, over the start screen.
    // A run restarted from pause or the end card does not: that player has
    // already been here.
    if (!(data && data.play) && !loadGuide()) this.openGuide('start');

    // A run started over from the pause screen comes straight back in play,
    // with the car that was in hand still waiting for it.
    if (data && data.play) {
      this.physics.resume(); // the pause may have left the world stopped
      this.start();
    }

    // The far side of the tunnel is built only once the first frame with the
    // city on it has been painted, so the panel is never left blank while the
    // first frame is put together. Its walls get a collider of their own, because
    // the ones above were made before there were any: only the figure on foot
    // ever gets over there, and the police wait at the mouth.
    this.game.events.once('postrender', () => {
      this.drawFarCity();
      this.physics.add.collider(this.player, this.farWalls);
      this.drawWindows();

      // The page's own boot line has done its job: a frame with the city on it
      // has been drawn, so it goes.
      const loading = document.getElementById('loading');
      if (loading) loading.remove();
    });
  }

  update(time, delta) {
    // Long frames (a GC pause, a heavy draw) are clamped so a spike cannot
    // throw the car across the road or jitter the camera.
    delta = Math.min(delta, 34);
    this.clock += delta;
    this.checkDay();
    this.handleKeys();
    this.checkHolds();
    if (this.state === STATE.PLAYING) {
      this.updatePlay(delta);
      this.updateOfficers();
      updateTune(this.wanted);
    }
    this.followPlayer(delta / 1000, false);
    this.drawCarShadows();
    this.driveRain(delta / 1000);
    this.drawNightLights();
    this.updateRivalMarks();
    this.drawJobMarker();
    this.drawPerkOverlay();
    this.updateHud();
    this.updateAim();
    this.updateGarages();
    this.updateSprayShop();
  }

  // ---- World -------------------------------------------------------------

  drawCity() {
    const B = BLOCK;
    const R = ROAD;

    // The street is floored with a tiled asphalt texture rather than one flat
    // colour, so the road has grain and wear under the neon.
    this.add.tileSprite(WORLD / 2, WORLD / 2, WORLD, WORLD, 'asphalt').setDepth(-20);

    // Dashed centre lines, drawn only along the open road between blocks.
    const marks = this.add.graphics().setDepth(-15);
    marks.lineStyle(4, PALETTE.roadLine, 0.4);
    const dash = (x0, y0, x1, y1) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      const ux = (x1 - x0) / len;
      const uy = (y1 - y0) / len;
      for (let d = 0; d < len; d += 36) {
        const e = Math.min(d + 18, len);
        marks.lineBetween(x0 + ux * d, y0 + uy * d, x0 + ux * e, y0 + uy * e);
      }
    };
    for (let i = 0; i <= COLS; i++) {
      const c = roadCentre(i);
      dash(c, 0, c, WORLD);
      dash(0, c, WORLD, c);
    }

    this.drawJunctions();

    // The pavements every block sits on are drawn into one layer, and so is the
    // neon along every building: a hundred blocks then cost two game objects,
    // not four hundred, while each block still reads as its own corner.
    const pave = this.add.graphics().setDepth(-18);
    const spill = this.add.graphics().setDepth(-17).setBlendMode(Phaser.BlendModes.ADD);
    const edges = this.add.graphics().setDepth(1);

    // Blocks of buildings. Each block is split into one, two or four buildings,
    // and each building is a static body the cars cannot drive through.
    this.walls = [];
    this.buildings = []; // kept so the windows can be lit after dark
    const inset = 14;
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < COLS; r++) {
        const x0 = c * (B + R) + R;
        const y0 = r * (B + R) + R;
        // The railway yard takes the top-left of the city: no buildings there.
        if (r === RAIL_ROW && x0 + B <= RAIL_TO) continue;
        // The player's own garage takes the bottom corner block.
        if (c === HOME_C && r === HOME_R) continue;

        // The pavement under the block, a kerb down its edge, and a faint
        // second line where the slabs meet it.
        pave.fillStyle(PALETTE.pavement, 1);
        pave.fillRect(x0, y0, B, B);
        pave.lineStyle(3, PALETTE.kerb, 1);
        pave.strokeRect(x0 + 1.5, y0 + 1.5, B - 3, B - 3);
        pave.lineStyle(1, 0xffffff, 0.05);
        pave.strokeRect(x0 + 6, y0 + 6, B - 12, B - 12);

        const nx = Phaser.Math.Between(1, 2);
        const ny = Phaser.Math.Between(1, 2);
        const cw = B / nx;
        const ch = B / ny;
        for (let i = 0; i < nx; i++) {
          for (let j = 0; j < ny; j++) {
            const w = cw - inset * 2;
            const h = ch - inset * 2;
            const x = x0 + i * cw + inset + w / 2;
            const y = y0 + j * ch + inset + h / 2;
            const fill = Phaser.Utils.Array.GetRandom(PALETTE.buildings);
            const neon = Phaser.Utils.Array.GetRandom(PALETTE.neon);

            // The block as the box it would be seen as from above: its shadow
            // across the pavement, its two walls falling away to the eye, and
            // the roof standing on them, set back from the kerb.
            const roof = this.blockBox(x, y, w, h, fill);
            this.paintRoof(roof, fill, neon, edges, spill);

            // The body the car cannot drive through, kept as its own shape and
            // never drawn: the box above it is what the street sees. It is the
            // footprint, so the car stops inside the wall it looks as if it has
            // driven into rather than part of the way through it.
            const building = this.add.rectangle(x, y, w, h, 0x000000, 0).setVisible(false);
            this.physics.add.existing(building, true);
            this.walls.push(building);
            this.buildings.push(roof);
          }
        }

        // Coastal palms on streetlamp-free block corners (NW / SE).
        this.placeBlockPalms(x0, y0, B, c, r);
      }
    }

    this.createRailway();
  }

  placeBlockPalms(x0, y0, size, col, row) {
    const hash = Math.abs(col * 7 + row * 13);
    const corners = [
      { x: x0 + 9, y: y0 + 9, show: hash % 3 !== 0 },
      { x: x0 + size - 9, y: y0 + size - 9, show: (hash + 1) % 3 === 0 }
    ];
    corners.forEach((spot, idx) => {
      if (!spot.show) return;
      const d = 34 + ((hash + idx * 5) % 9);
      this.add
        .image(spot.x, spot.y, 'palm')
        .setDisplaySize(d, d)
        .setRotation((hash * 1.1 + idx * 2.3) % (Math.PI * 2))
        .setDepth(8);
    });
  }

  // Spread crosswalks, warm streetlamps and subtle wet-asphalt reflection
  // streaks across every interior junction so the whole city keeps the same
  // atmosphere once the player drives off the starting block.
  drawJunctions() {
    const markings = this.add.graphics().setDepth(-15);
    const fixtures = this.add.graphics().setDepth(-9);
    const warmTints = [0xffd28e, 0xffc478, 0x9de6ff];

    for (let c = 1; c < COLS; c += 1) {
      for (let r = 1; r < COLS; r += 1) {
        // Keep clear of the railway corridor in the north-west corner.
        if (r === RAIL_ROW && c <= 1) continue;

        const cx = roadCentre(c);
        const cy = roadCentre(r);
        const isStart = c === START_JUNCTION && r === START_JUNCTION;

        markings.fillStyle(0xd5dae7, isStart ? 0.36 : 0.24);
        for (const side of [-1, 1]) {
          const crossY = cy + side * (ROAD / 2 + 16);
          const crossX = cx + side * (ROAD / 2 + 16);
          for (const offset of [-44, -30, -16, 16, 30, 44]) {
            markings.fillRect(cx + offset - 4, crossY - 11, 8, 22);
            markings.fillRect(crossX - 11, cy + offset - 4, 22, 8);
          }

          const lampX = cx + side * (ROAD / 2 + 5);
          const lampY = cy - side * (ROAD / 2 + 5);
          const poolX = lampX - side * 26;
          const poolY = lampY + side * 20;
          const tint = isStart ? 0xffd28e : warmTints[(c + r * 2) % warmTints.length];

          this.add
            .image(poolX, poolY, 'street-pool')
            .setDisplaySize(isStart ? 160 : 140, isStart ? 110 : 96)
            .setTint(tint)
            .setAlpha(isStart ? 0.95 : 0.72)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(-16);

          const streaks = isStart ? 5 : 3;
          for (let i = 0; i < streaks; i += 1) {
            markings.fillStyle(tint, (isStart ? 0.17 : 0.1) - i * 0.02);
            markings.fillRect(poolX - 18 + (i % 2) * 12, poolY + side * i * 8, 36 - i * 4, 2);
          }

          fixtures.fillStyle(0x151827, 1);
          fixtures.fillCircle(lampX, lampY, 6);
          fixtures.lineStyle(3, 0x778096, 1);
          fixtures.lineBetween(lampX, lampY, lampX - side * 13, lampY);
          fixtures.fillStyle(tint, 1);
          fixtures.fillRoundedRect(lampX - side * 13 - 5, lampY - 3, 10, 6, 2);
        }
      }
    }
  }

  paintRoof(roof, fill, neon, edges, spill) {
    const index = PALETTE.buildings.indexOf(fill);
    const left = roof.x - roof.w / 2;
    const top = roof.y - roof.h / 2;
    const right = left + roof.w;
    const bottom = top + roof.h;
    this.add.image(roof.x, roof.y, 'roof-' + index).setDisplaySize(roof.w, roof.h);

    // Neon light spill onto the north and west pavements around the block.
    if (spill) {
      const fLeft = roof.left ?? left;
      const fTop = roof.top ?? top;
      const fRight = roof.right ?? right;
      const fBottom = roof.bottom ?? bottom;
      const westLen = Math.min(fBottom - fTop, Math.max(44, (fBottom - fTop) * 0.48));
      const bands = [
        { out: 18, alpha: 0.032 },
        { out: 11, alpha: 0.06 },
        { out: 5, alpha: 0.1 }
      ];
      for (const b of bands) {
        spill.fillStyle(neon, b.alpha);
        spill.fillRect(fLeft - b.out, fTop - b.out, fRight - fLeft + b.out * 1.4, b.out + 3);
        spill.fillRect(fLeft - b.out, fTop, b.out + 3, westLen + b.out * 0.5);
      }
    }

    // Layered rooftop neon parapet glow.
    edges.lineStyle(8, neon, 0.11);
    edges.lineBetween(left, top, right, top);
    edges.lineStyle(2.5, neon, 0.62);
    edges.lineBetween(left + 1, top + 1, right - 1, top + 1);
    edges.lineBetween(left + 1, top + 1, left + 1, top + Math.min(46, roof.h * 0.42));
    edges.lineStyle(1, 0xffffff, 0.35);
    edges.lineBetween(left + 3, top + 1, right - 3, top + 1);

    // Deterministic rooftop props with varied styles and quadrant placement.
    const seed = Math.abs(Math.round(left * 3 + top * 7));

    // Large single-building roofs occasionally carry a helipad.
    if (roof.w >= 170 && roof.h >= 170 && seed % 3 === 0) {
      const hx = roof.x;
      const hy = roof.y;
      const r = 34;
      edges.fillStyle(0x0b101e, 0.45);
      edges.fillCircle(hx, hy, r + 4);
      edges.lineStyle(2.5, 0xffd23f, 0.58);
      edges.strokeCircle(hx, hy, r);
      edges.lineStyle(1, neon, 0.35);
      edges.strokeCircle(hx, hy, r - 6);
      edges.lineStyle(3.5, 0xe8edf6, 0.62);
      edges.lineBetween(hx - 10, hy - 14, hx - 10, hy + 14);
      edges.lineBetween(hx + 10, hy - 14, hx + 10, hy + 14);
      edges.lineBetween(hx - 10, hy, hx + 10, hy);
      return;
    }

    const variant = seed % 5;
    if (variant === 4) return;
    const qx = (seed >> 1) % 2 === 0 ? 0.24 : 0.62;
    const qy = (seed >> 2) % 2 === 0 ? 0.24 : 0.58;
    const x = Phaser.Math.Clamp(left + roof.w * qx, left + 14, right - 42);
    const y = Phaser.Math.Clamp(top + roof.h * qy, top + 14, bottom - 34);

    if (variant === 0) {
      // Twin-fan HVAC unit
      edges.fillStyle(0x0a0e1a, 0.72);
      edges.fillRoundedRect(x - 1, y + 1, 33, 23, 3);
      edges.fillStyle(0x46536a, 1);
      edges.fillRoundedRect(x - 5, y - 3, 32, 21, 3);
      edges.lineStyle(1, 0x96b1be, 0.58);
      edges.strokeCircle(x + 4, y + 7, 5);
      edges.strokeCircle(x + 18, y + 7, 5);
    } else if (variant === 1) {
      // Glass skylight atrium with diagonal cyan reflection
      edges.fillStyle(0x0a0e1a, 0.65);
      edges.fillRoundedRect(x, y + 2, 34, 20, 2);
      edges.fillStyle(0x1f3d52, 0.95);
      edges.fillRoundedRect(x - 2, y - 1, 34, 19, 2);
      edges.lineStyle(1.2, 0x7ce8ff, 0.45);
      edges.strokeRect(x - 2, y - 1, 34, 19);
      edges.lineBetween(x + 9, y - 1, x + 9, y + 18);
      edges.lineBetween(x + 21, y - 1, x + 21, y + 18);
      edges.lineStyle(1.5, 0xd8f6ff, 0.32);
      edges.lineBetween(x + 2, y + 2, x + 12, y + 14);
    } else if (variant === 2) {
      // Rooftop circular water tank
      const tx = x + 12;
      const ty = y + 10;
      edges.fillStyle(0x080b14, 0.68);
      edges.fillCircle(tx + 4, ty + 4, 13);
      edges.fillStyle(0x3a485e, 1);
      edges.fillCircle(tx, ty, 12);
      edges.lineStyle(1.5, 0x9cb8d4, 0.52);
      edges.strokeCircle(tx, ty, 12);
      edges.lineStyle(1, 0x1a2233, 0.7);
      edges.strokeCircle(tx, ty, 6);
      edges.fillStyle(0xc8e4ff, 0.25);
      edges.fillCircle(tx - 4, ty - 4, 3);
    } else {
      // Stair bulkhead + twin vent pipes
      edges.fillStyle(0x0a0e1a, 0.72);
      edges.fillRoundedRect(x, y + 2, 26, 22, 2);
      edges.fillStyle(0x364359, 1);
      edges.fillRoundedRect(x - 3, y - 2, 25, 20, 2);
      edges.lineStyle(1, 0xa8c0d8, 0.42);
      edges.strokeRect(x - 3, y - 2, 25, 20);
      edges.fillStyle(0x7c8ea6, 0.85);
      edges.fillCircle(x + 27, y + 3, 2.6);
      edges.fillCircle(x + 27, y + 11, 2.6);
    }
  }

  // The far side of the tunnel: a smaller city across the open ground, with
  // wider streets and far fewer blocks. It is built the same way as the one at
  // home, so the car is driven round it exactly as before. It is built once the
  // first frame has been drawn, so the walls it makes get a collider of their
  // own: the ones made for this side were put together before these existed.
  drawFarCity() {
    const B = FAR_BLOCK;
    const R = FAR_ROAD;
    const inset = 20;

    this.farWalls = [];

    this.add.tileSprite(FAR_X + FAR_W / 2, FAR_H / 2, FAR_W, FAR_H, 'asphalt').setDepth(-20);

    // Dashed centre lines, on its own wider grid.
    const marks = this.add.graphics().setDepth(-15);
    marks.lineStyle(4, PALETTE.roadLine, 0.4);
    const dash = (x0, y0, x1, y1) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      const ux = (x1 - x0) / len;
      const uy = (y1 - y0) / len;
      for (let d = 0; d < len; d += 36) {
        const e = Math.min(d + 18, len);
        marks.lineBetween(x0 + ux * d, y0 + uy * d, x0 + ux * e, y0 + uy * e);
      }
    };
    for (let i = 0; i <= FAR_COLS; i += 1) {
      dash(farRoadX(i), 0, farRoadX(i), FAR_H);
      dash(FAR_X, farRoadY(i), FAR_X + FAR_W, farRoadY(i));
    }

    // Its pavements, neon sidewalk spills and roof rims, one layer each.
    const pave = this.add.graphics().setDepth(-18);
    const spill = this.add.graphics().setDepth(-17).setBlendMode(Phaser.BlendModes.ADD);
    const edges = this.add.graphics().setDepth(1);

    // Its blocks: one building each, so there is room to open the car out.
    for (let c = 0; c < FAR_COLS; c += 1) {
      for (let r = 0; r < FAR_COLS; r += 1) {
        const x0 = FAR_X + c * (B + R) + R;
        const y0 = r * (B + R) + R;
        const x = x0 + B / 2;
        const y = y0 + B / 2;
        const w = B - inset * 2;
        const h = B - inset * 2;

        pave.fillStyle(PALETTE.pavement, 1);
        pave.fillRect(x0, y0, B, B);
        pave.lineStyle(3, PALETTE.kerb, 1);
        pave.strokeRect(x0 + 1.5, y0 + 1.5, B - 3, B - 3);
        pave.lineStyle(1, 0xffffff, 0.05);
        pave.strokeRect(x0 + 6, y0 + 6, B - 12, B - 12);

        const fill = Phaser.Utils.Array.GetRandom(PALETTE.buildings);
        const neon = Phaser.Utils.Array.GetRandom(PALETTE.neon);

        // Its blocks stand as boxes too, so both sides of the tunnel are seen
        // from the same street and the two cities meet on one horizon.
        const roof = this.blockBox(x, y, w, h, fill);
        this.paintRoof(roof, fill, neon, edges, spill);

        const building = this.add.rectangle(x, y, w, h, 0x000000, 0).setVisible(false);
        this.physics.add.existing(building, true);
        this.walls.push(building);
        this.farWalls.push(building);
        this.buildings.push(roof);

        this.placeBlockPalms(x0, y0, B, c + 10, r);
      }
    }

    // Both cities are walled off from the open ground between them, so the only
    // way from one to the other is the tunnel.
    const t = 30;
    const wall = (x, y, w, h) => {
      const block = this.add.rectangle(x, y, w, h, 0x151a26).setDepth(19);
      block.setStrokeStyle(2, 0x2f3850, 1);
      this.physics.add.existing(block, true);
      this.walls.push(block);
      this.farWalls.push(block);
    };
    wall(FAR_X + FAR_W / 2, -t / 2, FAR_W + t * 2, t); // the far city's north edge
    wall(FAR_X + FAR_W / 2, FAR_H + t / 2, FAR_W + t * 2, t); // and its south edge
    wall(FAR_X + FAR_W + t / 2, FAR_H / 2, t, FAR_H + t * 2); // and its east edge
    wall(FAR_X - t / 2, FAR_H / 2, t, FAR_H + t * 2); // and its west edge
    wall(WORLD + t / 2, WORLD / 2, t, WORLD); // and the east edge of the city at home
  }

  // How a block stands on the street. The city is looked at from a little above
  // and to the south-east, so the roof is set in from the kerb on the two sides
  // that face the eye, the two walls between the two fall away to the pavement,
  // and the block throws its shadow across it. Nothing is drawn outside the
  // footprint but that shadow, which lies under every car, so a block can never
  // hide the car beside it; the body the car stops at is the footprint, so it
  // stops against the wall it looks as if it has driven into.
  blockBox(x, y, w, h, fill) {
    const g = this.blockGfx;
    const lift = STREET_LIFT;
    const edge = STREET_SLOPE;
    const drop = SHADOW_DROP;
    const left = x - w / 2;
    const top = y - h / 2;
    const right = x + w / 2;
    const bottom = y + h / 2;
    // The roof: set back from the south and east kerbs, and all but flush with
    // the two lit sides, so the block is turned a little away from the light.
    const rl = left + edge;
    const rt = top + edge;
    const rr = right - lift;
    const rb = bottom - lift;

    // The shadow it throws to the south-east, laid in two washes so its far edge
    // is soft, drawn over the road and under every car the street carries.
    g.fillStyle(0x000000, 0.12);
    g.fillRect(left + drop * 0.5, top + drop * 0.62, w, h);
    g.fillStyle(0x000000, 0.15);
    g.fillRect(left + drop * 0.24, top + drop * 0.3, w, h);

    // The two walls turned toward the eye, in the paint of the block with the
    // light off it: the east wall is the darker of the two, as the light stands
    // to the north-west and it is the further from it.
    g.fillStyle(wallTone(fill, 0.5), 1);
    g.fillPoints([
      { x: left, y: bottom },
      { x: right, y: bottom },
      { x: rr, y: rb },
      { x: rl, y: rb }
    ], true);
    g.fillStyle(wallTone(fill, 0.34), 1);
    g.fillPoints([
      { x: right, y: top },
      { x: right, y: bottom },
      { x: rr, y: rb },
      { x: rr, y: rt }
    ], true);

    // The sliver of wall along the two lit sides, where the light catches it.
    g.fillStyle(wallTone(fill, 1.6), 1);
    g.fillRect(left, top, w, edge);
    g.fillRect(left, top + edge, edge, h - edge);

    // Where the roof and sloped walls sit, for paint, neon spill and facade windows.
    return {
      x: (rl + rr) / 2,
      y: (rt + rb) / 2,
      w: rr - rl,
      h: rb - rt,
      left,
      top,
      right,
      bottom,
      rl,
      rt,
      rr,
      rb
    };
  }

  // The two mouths of the tunnel, one on each side. Driving into either one
  // takes the car through to the other.
  createTunnels() {
    this.tunnelHome = { x: WORLD - 60, y: roadCentre(3), h: ROAD };
    this.tunnelFar = { x: FAR_X + 60, y: farRoadY(1), h: FAR_ROAD };
    this.arriveHome = { x: WORLD - 340, y: roadCentre(3) };
    this.arriveFar = { x: FAR_X + 190, y: farRoadY(1) };

    this.drawTunnelMouth(this.tunnelHome);
    this.drawTunnelMouth(this.tunnelFar);
  }

  // A mouth in the ground: dark inside, with the tunnel's colour round it.
  drawTunnelMouth(mouth) {
    const g = this.add.graphics().setDepth(3);
    const w = 64;
    const h = mouth.h - 14;
    g.fillStyle(0x05070d, 1);
    g.fillRect(mouth.x - w / 2, mouth.y - h / 2, w, h);
    g.lineStyle(3, 0x00e5ff, 0.8);
    g.strokeRect(mouth.x - w / 2, mouth.y - h / 2, w, h);
    g.lineStyle(2, 0x00e5ff, 0.28);
    for (let k = 1; k <= 2; k += 1) {
      const x = mouth.x - w / 2 + k * 21;
      g.lineBetween(x, mouth.y - h / 2 + 8, x, mouth.y + h / 2 - 8);
    }
  }

  // The camera only ever shows the city the car is in: the open ground between
  // the two of them is never on screen.
  setDistrictBounds() {
    const cam = this.cameras.main;
    if (this.inFar) {
      cam.setBounds(FAR_X, 0, FAR_W, FAR_H);
    } else {
      cam.setBounds(-CAMERA_PAD, -CAMERA_PAD, WORLD + CAMERA_PAD * 2, WORLD + CAMERA_PAD * 2);
    }
  }

  // Driving into the mouth of the tunnel takes the car over to the other side.
  checkTunnel() {
    if (this.elapsed < this.tunnelReadyAt) return;
    const p = this.player;
    if (!this.inFar) {
      if (p.x > WORLD - TUNNEL_MOUTH && Math.abs(p.y - roadCentre(3)) < ROAD / 2) {
        this.crossTunnel(true);
      }
      return;
    }
    if (p.x < FAR_X + TUNNEL_MOUTH && Math.abs(p.y - farRoadY(1)) < FAR_ROAD / 2) {
      this.crossTunnel(false);
    }
  }

  // The cut through: the car is put down inside the far mouth, the camera is set
  // to the city it has come out in, and the map follows it over.
  crossTunnel(toFar) {
    this.inFar = toFar;
    const p = this.player;
    const at = toFar ? this.arriveFar : this.arriveHome;

    p.body.reset(at.x, at.y);
    p.setVelocity(0, 0);
    p.rotation = toFar ? 0 : Math.PI;
    this.stopUntil = this.elapsed + (toFar ? 1200 : 700); // held while the cut fades
    this.tunnelReadyAt = this.elapsed + 1600;

    this.setDistrictBounds();
    this.followPlayer(0, true);
    this.drawMinimapBase();
    this.showCut(toFar ? 'Eastside' : 'Neon Streets', toFar ? 'The heat stays behind' : '');
    haptic('garageIn');
  }

  // The cut itself: a black panel with the mouth of the tunnel drawn on it, and
  // the name of the side the car has come out on under that.
  showCut(title, line) {
    const size = this.scale.gameSize;
    const cx = size.width / 2;
    const cy = this.viewH / 2 - 40;
    const w = 104;
    const h = 84;
    const arch = { tl: w / 2, tr: w / 2, bl: 0, br: 0 };

    const g = this.cutGfx;
    g.clear();
    g.fillStyle(0x000000, 0.8);
    g.fillRect(0, 0, size.width, size.height);
    g.fillStyle(0x05070d, 1);
    g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, arch);
    g.lineStyle(3, 0x00e5ff, 0.95);
    g.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, arch);
    g.lineStyle(3, 0xffd23f, 0.45);
    g.lineBetween(cx - w, cy + h / 2, cx + w, cy + h / 2);

    this.cutTitle.setText(title).setPosition(cx, cy + h / 2 + 34);
    this.cutLine.setText(line).setPosition(cx, cy + h / 2 + 62);

    g.setAlpha(1).setVisible(true);
    this.cutTitle.setAlpha(1).setVisible(true);
    this.cutLine.setAlpha(1).setVisible(Boolean(line));

    this.tweens.killTweensOf([g, this.cutTitle, this.cutLine]);
    this.tweens.add({
      targets: [g, this.cutTitle, this.cutLine],
      alpha: 0,
      delay: 800,
      duration: 900,
      onComplete: () => {
        g.setVisible(false);
        this.cutTitle.setVisible(false);
        this.cutLine.setVisible(false);
      }
    });
  }

  // ---- The player's own garage -------------------------------------------

  // Whether a block is the one the player's own garage stands on.
  atHomeGarage(c, r) {
    return c === HOME_C && r === HOME_R;
  }

  // A garage of the player's own in the bottom corner block: three bays behind
  // glass with the same three cars that wait on the start screen. Driving in
  // through the mouth rolls the doors down and lets one of them be taken.
  createHomeGarage() {
    const x0 = HOME_C * (BLOCK + ROAD) + ROAD;
    const y0 = HOME_R * (BLOCK + ROAD) + ROAD;
    const cx = x0 + BLOCK / 2;
    const mouthW = 140;
    const wallT = 20;

    // The floor of it, so it reads as inside and not as another street.
    this.add.rectangle(cx, y0 + BLOCK / 2, BLOCK, BLOCK, 0x161b27).setDepth(-18);

    // Its walls, with the mouth left open onto the street.
    const wall = (x, y, w, h) => {
      const block = this.add.rectangle(x, y, w, h, 0x1b2030).setDepth(19);
      block.setStrokeStyle(2, 0x2f3850, 1);
      this.physics.add.existing(block, true);
      this.walls.push(block);
    };
    wall(cx, y0 + BLOCK - wallT / 2, BLOCK, wallT); // the back
    wall(x0 + wallT / 2, y0 + BLOCK / 2, wallT, BLOCK); // the west side
    wall(x0 + BLOCK - wallT / 2, y0 + BLOCK / 2, wallT, BLOCK); // the east side
    const side = (BLOCK - mouthW) / 2;
    wall(x0 + side / 2, y0 + wallT / 2, side, wallT); // in front, west of the mouth
    wall(x0 + BLOCK - side / 2, y0 + wallT / 2, side, wallT); // and east of it

    // The three cars, in the paints they were last left in, each with its own
    // pane of glass in front of it.
    this.homeCars = CARS.map((car, i) => {
      const x = cx + (i - 1) * 60;
      const y = y0 + BLOCK - 80;
      const image = this.add
        .image(x, y, 'player')
        .setTint(this.carPaints[i])
        .setRotation(-Math.PI / 2)
        .setDepth(9);
      const glass = this.add.rectangle(x, y - 52, 46, 16, 0xbfe9ff, 0.18).setDepth(12);
      glass.setStrokeStyle(1.5, 0x00e5ff, 0.45);
      return { image, glass, index: i };
    });

    // The shutter over the mouth, rolled up until the car is inside.
    this.homeShutter = this.add
      .rectangle(cx, y0 + 8, mouthW, 96, 0x2a3142)
      .setOrigin(0.5, 0)
      .setDepth(18)
      .setScale(1, 0);
    this.homeShutter.setStrokeStyle(2, 0x00e5ff, 0.35);

    this.add
      .text(cx, y0 - 18, 'GARAGE', {
        fontFamily: FONT,
        fontSize: '13px',
        fontStyle: '700',
        color: '#00e5ff'
      })
      .setOrigin(0.5)
      .setDepth(21);

    // Where the car has to be for the doors to come down: anywhere inside.
    this.homeBay = {
      x0: x0 + wallT,
      x1: x0 + BLOCK - wallT,
      y0: y0 + 10,
      y1: y0 + BLOCK - wallT
    };
    this.homeOpen = false;
    this.homeReadyAt = 0;
    // The repair bay: a wrench and a small bar over the bay while the car is in
    // it and its damage is being put right.
    this.bayGfx = this.add.graphics().setDepth(19).setVisible(false);
    this.bayWrench = this.add
      .image(cx, y0 + BLOCK / 2, 'icon-wrench')
      .setDisplaySize(18, 18)
      .setTint(0x00e5ff)
      .setDepth(20)
      .setVisible(false);
  }

  // In through the mouth and the doors come down; back out and they go up again.
  // While the car sits in the bay with its doors down, its damage is put right
  // over a few seconds, and the wrench and bar show the work going on.
  checkHomeGarage(delta = 0) {
    const bay = this.homeBay;
    if (!bay) return;
    const p = this.player;
    const inside = p.x > bay.x0 && p.x < bay.x1 && p.y > bay.y0 && p.y < bay.y1;
    if (inside && !this.homeOpen) this.openHomeGarage();
    else if (!inside && this.homeOpen) this.closeHomeGarage();
    this.repairInBay(inside, delta);
  }

  // The car's damage is mended at the rate that fills the whole bay in the set
  // time, and only while the car stays in the bay and is not already whole.
  repairInBay(inside, delta) {
    const g = this.bayGfx;
    const on = inside && this.damage < 1 && this.state === STATE.PLAYING && !this.hidden;
    if (!on) {
      if (this.bayWrench) this.bayWrench.setVisible(false);
      if (g) g.clear().setVisible(false);
      return;
    }
    this.damage = Math.min(1, this.damage + (delta / BAY_REPAIR_MS));
    this.drawBayRepair();
  }

  // A small bar over the bay, filling with the damage put right, and the wrench
  // beside it.
  drawBayRepair() {
    const g = this.bayGfx;
    const bay = this.homeBay;
    if (!g || !bay) return;
    const w = 56;
    const x = (bay.x0 + bay.x1) / 2 - w / 2;
    const y = bay.y0 + 4;
    g.clear().setVisible(true);
    g.fillStyle(PALETTE.road, 0.9);
    g.fillRoundedRect(x, y, w, 6, 3);
    g.fillStyle(0x00e5ff, 1);
    g.fillRoundedRect(x, y, Math.max(6, w * this.damage), 6, 3);
    this.bayWrench.setPosition(x - 12, y + 3).setVisible(true);
  }

  openHomeGarage() {
    this.homeOpen = true;
    this.tweens.killTweensOf(this.homeShutter);
    this.tweens.add({ targets: this.homeShutter, scaleY: 1, duration: 420, ease: 'Sine.inOut' });

    // The heat drops a step as the doors come down — but only once the place has
    // had time to forget the last visit, so the doors are not a free way out of
    // every chase.
    if (this.elapsed >= this.homeReadyAt) {
      this.homeReadyAt = this.elapsed + HOME_COOLDOWN_MS;
      if (this.wanted > 0) {
        this.wanted -= 1;
        this.updateWanted();
      }
    }
    haptic('garageIn');
  }

  closeHomeGarage() {
    if (!this.homeOpen) return;
    this.homeOpen = false;
    this.tweens.killTweensOf(this.homeShutter);
    this.tweens.add({ targets: this.homeShutter, scaleY: 0, duration: 420, ease: 'Sine.inOut' });
    haptic('garageOut');
  }

  // A tap on one of the three cars in the garage takes that one out. The damage
  // it is carrying is left exactly as it stands.
  tapHomeCar(pointer) {
    const cam = this.cameras.main;
    const wx = pointer.x + cam.scrollX;
    const wy = pointer.y + cam.scrollY;
    for (const park of this.homeCars) {
      if (Phaser.Math.Distance.Between(wx, wy, park.image.x, park.image.y) > 42) continue;
      this.takeHomeCar(park.index);
      return true;
    }
    return false;
  }

  takeHomeCar(i) {
    if (!CARS[i]) return;
    // The bay is where a car's paint is chosen as well as where it is taken: each
    // tap steps that car's colour round, and the car is taken out in it.
    this.cyclePaint(i);
    this.chooseCar(i, true);
    this.closeHomeGarage();
    haptic('garageOut');
  }

  // One step round the paints the city's traffic comes in. It costs nothing, it
  // is kept for that car between sessions, and nothing else about the car changes.
  cyclePaint(index) {
    const at = TRAFFIC_TINTS.indexOf(this.carPaints[index]);
    this.carPaints[index] = TRAFFIC_TINTS[(at + 1) % TRAFFIC_TINTS.length];
    savePaints(this.carPaints);

    const parked = this.homeCars[index];
    if (parked) parked.image.setTint(this.carPaints[index]);
    if (this.carIndex === index && this.player) this.player.setTint(this.carPaints[index]);
    this.paintCarRow();
  }

  createCash() {
    this.cashGroup = this.physics.add.staticGroup();
    for (let k = 0; k < CASH_COUNT; k++) {
      const p = this.randomRoadPoint();
      this.cashGroup.create(p.x, p.y, 'cash').setDepth(5);
    }
  }

  createPlayer() {
    const start = { x: roadCentre(START_JUNCTION), y: roadCentre(START_JUNCTION) };
    this.player = this.physics.add.sprite(start.x, start.y, 'player').setDepth(10);
    this.player.setCollideWorldBounds(true);
    this.player.body.setSize(36, 20, true);
    this.physics.add.collider(this.player, this.walls);
  }

  // A point on a road, away from the buildings. With `from` and `minDist`, it
  // is at least that far from `from`.
  randomRoadPoint(from, minDist = 0) {
    let p = { x: roadCentre(0), y: roadCentre(0) };
    for (let tries = 0; tries < 30; tries++) {
      const i = Phaser.Math.Between(0, COLS);
      const jitter = Phaser.Math.Between(-40, 40);
      const along = Phaser.Math.Between(0, WORLD);
      p = Math.random() < 0.5
        ? { x: roadCentre(i) + jitter, y: along }
        : { x: along, y: roadCentre(i) + jitter };
      if (!from || Phaser.Math.Distance.Between(p.x, p.y, from.x, from.y) >= minDist) break;
    }
    return p;
  }

  // Police join on an even rhythm, one at a time, and each arrives from a road
  // of its own: of several points far enough from the player, the one furthest
  // from every car already out wins, so they never come in a clump.
  spawnPolice(quiet = false) {
    let p = this.randomRoadPoint(this.player, 520);
    let best = -1;
    for (let i = 0; i < 8; i++) {
      const tryPoint = this.randomRoadPoint(this.player, 520);
      let nearest = WORLD;
      this.policeGroup.getChildren().forEach((car) => {
        nearest = Math.min(
          nearest,
          Phaser.Math.Distance.Between(tryPoint.x, tryPoint.y, car.x, car.y)
        );
      });
      if (nearest > best) {
        best = nearest;
        p = tryPoint;
      }
    }
    const car = this.policeGroup.create(p.x, p.y, 'police');
    car.setDepth(10);
    car.setCollideWorldBounds(true);
    car.body.setSize(36, 20, true);
    // Slower than the player at first; each new car adds a little speed.
    car.chaseSpeed = Math.min(190, 130 + this.wanted * 8);
    car.evade = 0;
    // A flat tyre brings the sirens up louder than usual.
    if (!quiet) playSiren(this.tyreOut(), this.wanted);
    if (this.tutorNeeded && !quiet) this.tutorSay('POLICE · DODGE, OR HIDE IN A GARAGE');
  }

  // ---- Rules -------------------------------------------------------------

  updatePlay(delta) {
    const dt = delta / 1000;
    this.elapsed += delta;

    // A reload that has run its course puts a full magazine back in.
    if (this.reloadUntil > 0 && this.elapsed >= this.reloadUntil) {
      this.reloadUntil = 0;
      this.ammo = MAG_SIZE;
    }

    // A spin lasts its moment and then the wheel has it again.
    if (this.pit && this.elapsed >= this.pit.until) this.pit = null;

    const dir = this.readDirection();
    // A car tucked in a garage is not driving, so the tank does nothing while
    // it waits and no burst can be held down.
    this.updateBoost(dt, this.hidden || this.onFoot ? { x: 0, y: 0 } : dir);

    if (this.hidden) {
      this.player.setVelocity(0, 0);
      if (this.elapsed >= this.hiddenUntil) this.leaveGarage();
    } else if (this.onFoot) {
      // On foot there is no car to drive: the figure is walked. Knocked flat it
      // slides where it was hit instead, and the controls come back where it
      // comes to rest.
      if (this.elapsed < this.knockedUntil) this.slideOnFoot(dt);
      else this.walkOnFoot(dir);
    } else if (this.elapsed < this.stopUntil) {
      // Shunted by a civilian car: held dead still until the moment passes.
      this.player.setVelocity(0, 0);
    } else {
      const spinning = Boolean(this.pit);
      const speed = this.boosting ? this.topSpeed * this.boostMult : this.topSpeed;
      let tx = dir.x * speed;
      let ty = dir.y * speed;
      if (spinning) {
        // Thrown broadside: the car goes where it was shoved and the wheel does
        // nothing at all until the spin is caught.
        const slide = this.topSpeed * PIT_SLIDE;
        tx = Math.cos(this.pit.heading) * slide;
        ty = Math.sin(this.pit.heading) * slide;
      }
      // A burst tyre drags the car hard to one side until it is changed, so the
      // wheel has to be fought the whole way. The drag goes into where the car
      // is being pushed, so it stays a pull and never becomes a slide of its own,
      // and it only bites while the car is under power.
      const drive = Math.hypot(dir.x, dir.y);
      if (this.tyreOut() && drive > 0.1) {
        const a = this.player.rotation;
        const pull = SPIKE_PULL * Math.min(1, drive);
        tx += -Math.sin(a) * pull * this.tyreSide;
        ty += Math.cos(a) * pull * this.tyreSide;
      }

      // Why the car slides: rain on a wet road, or black ice in a winter run.
      if (this.raining) {
        // Wet streets: the car answers the wheel late and settles late, so a
        // turn carries it a little wide instead of gripping at once. Black ice
        // carries the turn even wider, so the wheel must be worked gently.
        // Nitro grips harder than it slides, or speed reads as drifting.
        const icy = this.season === 'winter';
        const raw = icy ? Math.pow(this.gripBase, ICE_SLIP) : this.gripBase;
        const base = this.boosting ? Math.pow(raw, 0.7) : raw;
        const grip = 1 - Math.pow(base, dt);
        const now = this.player.body.velocity;
        this.player.setVelocity(
          Phaser.Math.Linear(now.x, tx, grip),
          Phaser.Math.Linear(now.y, ty, grip)
        );
      } else {
        this.player.setVelocity(tx, ty);
      }
      const v = this.player.body.velocity;
      if (spinning) {
        // Round it goes, however the wheel is held.
        this.player.rotation += this.pit.spin * dt;
      } else if (Math.hypot(v.x, v.y) > 20) {
        const turn = Phaser.Math.Angle.Wrap(Math.atan2(v.y, v.x) - this.player.rotation);
        // The wheel grips harder while the nitro burns: raw speed with the old
        // swing rate read as the car floating off every corner.
        const hold = this.boosting ? this.turnRate * 1.5 : this.turnRate;
        this.player.rotation += turn * Math.min(1, dt * hold);
      }
      this.checkGarages();
      this.checkSprayShop();
      this.checkTunnel();
      this.checkHomeGarage(delta);
    }

    // The engine hum follows the speed; on foot there is none to hear.
    enginePitch(
      this.hidden || this.onFoot
        ? 0
        : Math.min(1, Math.hypot(this.player.body.velocity.x, this.player.body.velocity.y) / 280)
    );

    this.updateSkids(dt);
    this.updateDrift(dt);
    this.updateNearMiss();
    this.updateSpikes();
    this.checkSpikes();
    this.updateTyre();
    this.updateSpare();
    this.updateAlarm();

    this.policeGroup.getChildren().forEach((car) => {
      this.chase(car, dt);
      const pv = car.body.velocity;
      if (Math.hypot(pv.x, pv.y) > 20) car.rotation = Math.atan2(pv.y, pv.x);
    });
    this.checkPit();

    this.updateHorn();
    this.walkPeds();
    this.driveTraffic();
    this.driveRival();

    // The swap button lights up when there is a car within reach to take.
    const canJack = this.onFoot ? Boolean(this.onFootCarTarget()) : Boolean(this.jackTarget());
    if (canJack !== this.canJackNow) {
      this.canJackNow = canJack;
      this.drawControls();
    }

    // The heat is quiet on the far side of the tunnel: no new cars are called out
    // while the car is over there.
    if (!this.inFar && this.elapsed >= this.nextWanted && this.wanted < MAX_POLICE) {
      this.wanted += 1;
      this.nextWanted += WANTED_EVERY_MS;
      this.spawnPolice();
      this.updateWanted();
      this.heatUp();
    }
    this.updateCoolOff();

    this.updateRoadblocks();
    this.updateWeather();
    this.updateNight();
    this.updateHeli(dt);
    this.updateFare();
    this.updateDelivery();
    this.updateCourier();
    this.updateJob();
    this.updateBank(dt);

    // A combo lapses when nothing is picked up for a while.
    if (this.combo > 1 && this.elapsed > this.comboUntil) this.combo = 1;

    for (let i = this.respawns.length - 1; i >= 0; i -= 1) {
      const r = this.respawns[i];
      if (this.elapsed >= r.at) {
        const p = this.randomRoadPoint(this.player, 200);
        // A static body only moves when it is refreshed, so place it first.
        r.coin.setPosition(p.x, p.y);
        r.coin.refreshBody();
        r.coin.enableBody(false, 0, 0, true, true);
        this.respawns.splice(i, 1);
      }
    }

    this.updateDamageSmoke();
    this.updateRail(dt);
    this.checkRailCrash();
  }

  // Nitro: held to burn, and it refills slowly while the car is being driven.
  // A burst needs a little in the tank to start, so an empty one cannot be
  // coaxed along on fumes — and it only burns while the car is actually moving.
  updateBoost(dt, dir) {
    const moving = Math.hypot(dir.x, dir.y) > 0.1;
    const wants = moving && !this.tyreOut() && (this.cursors.shift.isDown || this.boostHeld);

    if (this.boosting) {
      this.boost = Math.max(0, this.boost - this.boostDrain * dt);
      if (!wants || this.boost === 0) this.boosting = false;
    } else if (wants && this.boost >= BOOST_MIN) {
      this.boosting = true;
    }

    if (!this.boosting) this.boost = Math.min(1, this.boost + this.boostRecharge * dt);
    if (this.boostIcon) {
      this.boostIcon.setTint(this.boosting || this.boostHeld ? 0x7cff6b : 0x00e5ff);
    }
  }

  // Police drive straight at the player. When one is stuck on a building it
  // swings off in a random direction for a moment, then gives chase again.
  chase(car, dt) {
    // A police car hit by a round is held where it stands for a moment.
    if (this.elapsed < car.stunUntil) {
      car.setVelocity(0, 0);
      return;
    }
    // While the car is over the far side of the tunnel the police wait it out at
    // the mouth rather than following it through.
    if (this.inFar) {
      const mouth = this.tunnelHome;
      if (Phaser.Math.Distance.Between(car.x, car.y, mouth.x, mouth.y) < 80) {
        car.setVelocity(0, 0);
      } else {
        this.physics.moveTo(car, mouth.x, mouth.y, car.chaseSpeed);
      }
      return;
    }

    // A car that comes up on a figure on foot stops beside it and sends an
    // officer out after them, and then waits where it stopped: there is no one
    // at the wheel to keep coming. Getting back into a car leaves the officer
    // standing and the police come after the car again.
    if (this.onFoot && !car.sentOut && this.officers.length === 0) {
      const d = Phaser.Math.Distance.Between(car.x, car.y, this.player.x, this.player.y);
      if (d < OFFICER_FROM) this.sendOfficer(car);
    }
    if (car.sentOut) {
      car.setVelocity(0, 0);
      return;
    }

    car.evade -= dt;
    if (car.evade > 0) return;

    const b = car.body.blocked;
    if (b.up || b.down || b.left || b.right) {
      const a = Math.random() * Math.PI * 2;
      car.evade = 0.7;
      car.setVelocity(Math.cos(a) * car.chaseSpeed, Math.sin(a) * car.chaseSpeed);
      return;
    }
    // With the trail cold a car keeps driving to the car that was left standing
    // in the street, instead of to the player — unless the searchlight has the
    // stolen car in its beam, when they know exactly where it is.
    if (!this.lit && car.staleUntil && this.elapsed < car.staleUntil) {
      this.physics.moveTo(car, car.staleX, car.staleY, car.chaseSpeed);
      return;
    }

    this.physics.moveToObject(car, this.player, car.chaseSpeed);
  }

  // ---- The pit manoeuvre --------------------------------------------------

  // From four stars, one car at a time pulls alongside and swerves into the rear
  // quarter. It never comes at the car from the front, and never twice inside
  // five seconds. The hit takes no money and does no damage — it only throws the
  // car round, and leaves the rest of the chase closing in while it is spinning.
  checkPit() {
    if (this.wanted < PIT_FROM || this.hidden || this.inFar || this.onFoot) return;
    if (this.pit || this.elapsed < this.pitCooldownUntil) return;

    const v = this.player.body.velocity;
    if (Math.hypot(v.x, v.y) < PIT_MIN_SPEED) return;

    const a = this.player.rotation;
    const cos = Math.cos(a);
    const sin = Math.sin(a);

    for (const car of this.policeGroup.getChildren()) {
      const dx = car.x - this.player.x;
      const dy = car.y - this.player.y;
      if (Math.hypot(dx, dy) > PIT_RANGE) continue;

      // Where the police car sits against the player's own: out at the side and
      // level with the rear quarter, never out in front of it.
      const along = dx * cos + dy * sin;
      const side = -dx * sin + dy * cos;
      if (along > -PIT_LEVEL || along < -PIT_REACH) continue;
      if (Math.abs(side) < PIT_ALONGSIDE || Math.abs(side) > PIT_REACH) continue;

      this.startPit(side);
      return;
    }
  }

  // The hit itself: the car is shoved off its line and spun round, and the wheel
  // does nothing until the spin is caught.
  startPit(side) {
    const v = this.player.body.velocity;
    const heading = Math.atan2(v.y, v.x);
    const away = Math.sign(side) || 1;
    this.flashHurt('PIT MANOEUVRE');

    this.pit = {
      until: this.elapsed + PIT_SPIN_MS,
      heading: heading - away * PIT_SWING,
      spin: -away * PIT_SPIN_RATE
    };
    this.pitCooldownUntil = this.elapsed + PIT_COOLDOWN_MS;

    // A shove is a hit on the way, even though it costs no damage.
    if (this.fare && this.fare.stage === 'carrying') this.fare.clean = false;

    this.shakeCamera(260, 0.007);
    haptic('impact');
  }

  readDirection() {
    const left = this.cursors.left.isDown || this.wasd.A.isDown;
    const right = this.cursors.right.isDown || this.wasd.D.isDown;
    const up = this.cursors.up.isDown || this.wasd.W.isDown;
    const down = this.cursors.down.isDown || this.wasd.S.isDown;
    let x = (right ? 1 : 0) - (left ? 1 : 0) + this.joyVec.x;
    let y = (down ? 1 : 0) - (up ? 1 : 0) + this.joyVec.y;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  collectCash(player, coin) {
    coin.disableBody(true, true);
    this.respawns.push({ coin, at: this.elapsed + CASH_RESPAWN_MS });

    // Cash taken in quick succession is worth more; a gap starts the count over.
    const kept = this.elapsed <= this.comboUntil;
    this.combo = kept ? Math.min(COMBO_MAX, this.combo + 1) : 1;
    this.comboUntil = this.elapsed + COMBO_WINDOW_MS;
    if (this.combo > this.runStats.combo) this.runStats.combo = this.combo;
    // The fastest chain of pickups: the shortest gap between two of them.
    if (kept && this.runStats.lastAt > 0) {
      const gap = this.elapsed - this.runStats.lastAt;
      if (this.runStats.fastest === 0 || gap < this.runStats.fastest) {
        this.runStats.fastest = gap;
      }
    }
    this.runStats.lastAt = this.elapsed;

    // The cash goes into the takings and comes off the debt to Sal.
    this.pay(CASH_VALUE * this.combo);
    haptic('tick');
    playCash();
  }

  // ---- Pedestrians -------------------------------------------------------

  createPeds() {
    this.peds = this.physics.add.group();
    for (let i = 0; i < PED_COUNT; i++) {
      const variant = Phaser.Math.Between(0, PED_VARIANTS - 1);
      const ped = this.peds.create(0, 0, `ped${variant}a`);
      ped.setDepth(8);
      ped.body.setCircle(7, 4, 15); // the hit area sits round the feet
      ped.variant = variant;
      ped.hit = false;
      ped.respawnAt = 0;
      this.placePed(ped);
    }
  }

  // Puts a pedestrian on the sidewalk ring around a random block, part way
  // along one side and walking either way round. Kept off the player, so one
  // never appears under the car.
  placePed(ped) {
    let spot = null;
    for (let tries = 0; tries < 12; tries++) {
      const x0 = Phaser.Math.Between(0, COLS - 1) * (BLOCK + ROAD) + ROAD;
      const y0 = Phaser.Math.Between(0, COLS - 1) * (BLOCK + ROAD) + ROAD;
      const path = [
        { x: x0 - PED_PAD, y: y0 - PED_PAD },
        { x: x0 + BLOCK + PED_PAD, y: y0 - PED_PAD },
        { x: x0 + BLOCK + PED_PAD, y: y0 + BLOCK + PED_PAD },
        { x: x0 - PED_PAD, y: y0 + BLOCK + PED_PAD }
      ];
      const dir = Math.random() < 0.5 ? 1 : -1;
      const from = Phaser.Math.Between(0, 3);
      const to = (from + dir + 4) % 4;
      const a = path[from];
      const b = path[to];
      const t = Math.random();
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      spot = { path, dir, from, to, x, y };

      const clear =
        !this.player || Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) > 140;
      if (clear) break;
    }

    ped.path = spot.path;
    ped.dir = spot.dir;
    ped.from = spot.from;
    ped.to = spot.to;
    ped.hit = false;
    ped.respawnAt = 0;
    ped.phase = Phaser.Math.Between(0, 480); // offsets the walk cycle per person
    ped.scaredUntil = 0; // stepping clear of the horn until then
    ped.alpha = 1;
    ped.angle = 0;
    ped.setVisible(true).setActive(true);
    ped.body.enable = true;
    ped.body.reset(spot.x, spot.y);
  }

  // One straight side at a time, turning at each corner of the block.
  walkPeds() {
    this.peds.getChildren().forEach((ped) => {
      // A pedestrian who is shot stands where they are for a while.
      if (this.elapsed < ped.stoppedUntil) {
        ped.setVelocity(0, 0);
        return;
      }
      if (ped.hit) {
        if (this.elapsed >= ped.respawnAt) this.placePed(ped);
        return;
      }

      const target = ped.path[ped.to];
      // Someone who has just been honked at steps away from the car instead of
      // carrying on along the kerb, and takes the rest of the walk up afterwards.
      if (this.elapsed < ped.scaredUntil) {
        const away = Phaser.Math.Angle.Between(this.player.x, this.player.y, ped.x, ped.y);
        ped.setVelocity(Math.cos(away) * HORN_AWAY, Math.sin(away) * HORN_AWAY);
        if (Math.abs(Math.cos(away)) > 0.1) ped.setFlipX(Math.cos(away) < 0);
        return;
      }
      const dx = target.x - ped.x;
      const dy = target.y - ped.y;
      const d = Math.hypot(dx, dy);
      if (d < 6) {
        ped.from = ped.to;
        ped.to = (ped.to + ped.dir + 4) % 4;
        ped.setVelocity(0, 0);
        return;
      }

      ped.setVelocity((dx / d) * PED_SPEED, (dy / d) * PED_SPEED);

      // The figure is drawn in three-quarter view, so it is not spun round to
      // face where it walks: it is flipped to walk left, and two frames step
      // the legs into a walk cycle.
      if (Math.abs(dx) > 1) ped.setFlipX(dx < 0);
      const step = Math.floor((this.elapsed + ped.phase) / 240) % 2 === 0 ? 'a' : 'b';
      const frame = `ped${ped.variant}${step}`;
      if (ped.texture.key !== frame) ped.setTexture(frame);
    });
  }

  // Hitting someone on foot costs money and throws them clear of the car. A
  // car standing still is not a hit and run, so a passer-by walking into it
  // costs nothing.
  hitPed(player, ped) {
    if (ped.hit) return;
    // Someone on foot is not in a car: nothing is run down from there.
    if (this.onFoot) return;
    // Someone stepping clear of the horn is not run down.
    if (this.elapsed < ped.scaredUntil) return;
    const v = player.body.velocity;
    if (Math.hypot(v.x, v.y) < 30) return;

    ped.hit = true;
    this.endDrift(); // a hit ends the slide
    this.flashHurt(`HIT & RUN · −$${PED_COST}`);
    ped.respawnAt = this.elapsed + PED_RESPAWN_MS;
    this.cash = Math.max(0, this.cash - PED_COST);
    this.combo = 1; // running someone down breaks the streak
    this.comboUntil = 0;

    const away = Phaser.Math.Angle.Between(player.x, player.y, ped.x, ped.y);
    ped.setVelocity(Math.cos(away) * 420, Math.sin(away) * 420);
    this.tweens.add({
      targets: ped,
      alpha: 0,
      angle: ped.angle + 360,
      duration: 400,
      onComplete: () => {
        ped.setVelocity(0, 0);
        ped.body.enable = false;
        ped.setVisible(false);
      }
    });
    haptic('bump');
  }

  // ---- The horn ----------------------------------------------------------

  // Held down, the horn sounds again and again and clears the way each time:
  // anyone on foot within reach of the nose steps away from the car for a moment.
  // It costs nothing, does no damage, and leaves the police and the traffic as
  // they were.
  updateHorn() {
    const wants = this.state === STATE.PLAYING && !this.hidden && !this.onFoot && (this.hornHeld || this.keys.H.isDown);
    if (!wants) return;
    if (this.elapsed < this.nextHonkAt) return;
    this.nextHonkAt = this.elapsed + HORN_STEP_MS;
    this.honk();
  }

  honk() {
    const a = this.player.rotation;
    const nx = this.player.x + Math.cos(a) * 20;
    const ny = this.player.y + Math.sin(a) * 20;

    this.peds.getChildren().forEach((ped) => {
      if (ped.hit) return;
      if (Phaser.Math.Distance.Between(nx, ny, ped.x, ped.y) <= HORN_RANGE) {
        ped.scaredUntil = this.elapsed + HORN_SCARE_MS;
      }
    });
    playHorn();
    haptic('tick');
  }

  // ---- Traffic -----------------------------------------------------------

  // Civilian cars on the roads. Each keeps to the lane for the direction it is
  // going and turns at junctions. They never chase anyone, and nothing collides
  // with them but the player, so they never block the police.
  createTraffic() {
    this.traffic = this.physics.add.group();
    // The whole fleet goes out before the run begins, spread over the city, and
    // nothing is added or moved afterwards: a car is never seen to appear.
    for (let i = 0; i < TRAFFIC_CARS; i++) this.spawnTraffic(220, Infinity);
    this.physics.add.overlap(this.player, this.traffic, this.hitTraffic, null, this);
  }

  spawnTraffic(minDist = 240, maxDist = Infinity) {
    // One of them in six is a motorcycle instead of a car.
    const isBike = Math.random() < 1 / BIKE_CHANCE;
    const car = this.traffic.create(0, 0, isBike ? 'moto' : 'traffic');
    car.isBike = isBike;
    car.setDepth(9);
    // A bike is a smaller thing on the road than a car is.
    if (isBike) car.body.setSize(22, 14, true);
    else car.body.setSize(36, 20, true);
    car.setTint(Phaser.Utils.Array.GetRandom(TRAFFIC_TINTS));
    // A little difference in speed keeps the fleet from moving as one block, and
    // a bike runs a shade quicker than the cars around it.
    car.speed = TRAFFIC_SPEED * (0.85 + Math.random() * 0.3) * (isBike ? 1.15 : 1);
    this.placeTraffic(car, minDist, maxDist);
  }

  // Where a car going this way sits across its road: on its own side of the
  // centre line, so the two directions pass each other instead of meeting.
  laneX(road, dir) {
    return roadCentre(road) + (dir > 0 ? -TRAFFIC_LANE : TRAFFIC_LANE);
  }

  laneY(road, dir) {
    return roadCentre(road) + (dir > 0 ? TRAFFIC_LANE : -TRAFFIC_LANE);
  }

  // A car starts part way along a stretch of road, already making for the
  // junction at its end. Between minDist and maxDist from the player, so it can
  // be kept clear of the car — or brought in close enough to be met soon.
  placeTraffic(car, minDist = 240, maxDist = Infinity) {
    let spot = null;
    for (let tries = 0; tries < 16; tries++) {
      const axis = Math.random() < 0.5 ? 'x' : 'y';
      const road = Phaser.Math.Between(0, COLS);
      const node = Phaser.Math.Between(0, COLS);
      let dir = Math.random() < 0.5 ? 1 : -1;
      // The stretch it starts on needs a junction at each end.
      if (node - dir < 0 || node - dir > COLS) dir = -dir;
      if (node - dir < 0 || node - dir > COLS) continue;

      const from = roadCentre(node - dir);
      const to = roadCentre(node);
      const along = from + (to - from) * Math.random();
      const x = axis === 'x' ? along : this.laneX(road, dir);
      const y = axis === 'x' ? this.laneY(road, dir) : along;

      spot = { axis, road, dir, node, x, y };
      const away = this.player
        ? Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y)
        : Infinity;
      if (away >= minDist && away <= maxDist) break;
    }
    if (!spot) return;

    car.axis = spot.axis;
    car.road = spot.road;
    car.dir = spot.dir;
    car.node = spot.node;
    // Facing the way it is going from the start, so it does not spin up to it.
    car.rotation = spot.axis === 'x'
      ? (spot.dir > 0 ? 0 : Math.PI)
      : (spot.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    car.setVisible(true).setActive(true);
    car.body.enable = true;
    car.body.reset(spot.x, spot.y);
  }

  // The junction a car is making for, on its own lane.
  trafficTarget(car) {
    return car.axis === 'x'
      ? { x: roadCentre(car.node), y: this.laneY(car.road, car.dir) }
      : { x: this.laneX(car.road, car.dir), y: roadCentre(car.node) };
  }

  driveTraffic() {
    this.traffic.getChildren().forEach((car) => {
      // Barriers down: the traffic waits short of the rails, as it would at any
      // crossing, instead of driving through a passing train.
      if (this.rail.closed && this.heldAtCrossing(car)) {
        car.setVelocity(0, 0);
        return;
      }
      const target = this.trafficTarget(car);
      const dx = target.x - car.x;
      const dy = target.y - car.y;
      const d = Math.hypot(dx, dy);
      if (d < 6) {
        this.arriveTraffic(car);
        return;
      }
      car.setVelocity((dx / d) * car.speed, (dy / d) * car.speed);
      // Turn the sprite gradually, so a corner reads as a turn and not a snap.
      const want = Math.atan2(dy, dx);
      car.rotation += Phaser.Math.Angle.Wrap(want - car.rotation) * 0.2;
    });
  }

  // At a junction a car either carries on or turns onto the crossing road; at
  // the edge of the city there is nothing ahead, so it has to turn. A turn only
  // changes where the car is heading: it is never moved, so it swings round the
  // corner in view rather than jumping.
  arriveTraffic(car) {
    const ahead = car.node + car.dir;
    const straightOn = ahead >= 0 && ahead <= COLS;

    if (straightOn && Math.random() >= TRAFFIC_TURN) {
      car.node = ahead;
      return;
    }

    const crossing = car.node; // the road it turns onto
    const here = car.road; // the road it is on now
    let dir = Math.random() < 0.5 ? 1 : -1;
    if (here + dir < 0 || here + dir > COLS) dir = -dir;

    car.axis = car.axis === 'x' ? 'y' : 'x';
    car.road = crossing;
    car.dir = dir;
    car.node = here + dir;
  }

  // A civilian car shunts the player's car to a dead stop and takes $100.
  hitTraffic(player) {
    if (this.onFoot) return; // on foot there is no car to shunt
    if (this.elapsed < this.crashGrace) return;
    this.crashGrace = this.elapsed + TRAFFIC_GRACE_MS;
    this.stopUntil = this.elapsed + TRAFFIC_STOP_MS;
    this.cash = Math.max(0, this.cash - TRAFFIC_COST);
    player.setVelocity(0, 0);
    haptic('bump');
    this.shakeCamera(160, 0.004);
    this.damageCar(DAMAGE_TRAFFIC, `SHUNT · −$${TRAFFIC_COST}`);
  }

  // ---- The rival ---------------------------------------------------------

  // A black car after the same money as the player. It knows where every bundle
  // is and keeps to the roads to get there, but it never chases anyone: the only
  // thing it wants is the cash. Ramming it sends it off the street for a while.
  createRival() {
    // A red glow on the road it sits on and a red marker over its roof, so the
    // car can be picked out of the traffic from across the street.
    this.rivalGlow = this.add.ellipse(0, 0, 66, 42, 0xff2e4a, 0.16).setDepth(6);
    this.rivalMark = this.add.star(0, 0, 4, 5, 11, 0xff2e4a).setDepth(12);

    this.rival = this.physics.add.sprite(0, 0, 'rival').setDepth(9);
    this.rival.body.setSize(36, 20, true);
    this.rival.away = false; // off the street after being rammed
    this.rival.backAt = 0;
    this.physics.add.overlap(this.player, this.rival, this.smashRival, null, this);
    this.placeRival(this.rivalKeep());
  }

  // How far off the car has to be to be out of sight: the far corner of the
  // playfield plus a margin, so anything put down there is never seen to appear.
  rivalKeep() {
    const size = this.scale.gameSize;
    const h = this.viewH || size.height;
    return Math.hypot(size.width, h) / 2 + 60;
  }

  // The junction the rival is making for, on its own side of the road.
  rivalPoint() {
    return this.rival.axis === 'x'
      ? { x: roadCentre(this.rival.node), y: this.laneY(this.rival.road, this.rival.dir) }
      : { x: this.laneX(this.rival.road, this.rival.dir), y: roadCentre(this.rival.node) };
  }

  // Puts the rival on a stretch of road out of the player's sight, already
  // making for the junction at its end.
  placeRival(minDist = 520) {
    let spot = null;
    let farthest = -1;
    for (let tries = 0; tries < 24; tries++) {
      const axis = Math.random() < 0.5 ? 'x' : 'y';
      const road = Phaser.Math.Between(0, COLS);
      const node = Phaser.Math.Between(0, COLS);
      let dir = Math.random() < 0.5 ? 1 : -1;
      if (node - dir < 0 || node - dir > COLS) dir = -dir;
      if (node - dir < 0 || node - dir > COLS) continue;

      const from = roadCentre(node - dir);
      const to = roadCentre(node);
      const along = from + (to - from) * Math.random();
      const x = axis === 'x' ? along : this.laneX(road, dir);
      const y = axis === 'x' ? this.laneY(road, dir) : along;

      const away = this.player
        ? Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y)
        : Infinity;
      // The farthest spot tried is kept, so if none of them is far enough the
      // car still goes down out of sight rather than in front of the player.
      if (away > farthest) {
        farthest = away;
        spot = { axis, road, dir, node, x, y };
      }
      if (away >= minDist) break;
    }
    if (!spot) return;

    const rival = this.rival;
    rival.axis = spot.axis;
    rival.road = spot.road;
    rival.dir = spot.dir;
    rival.node = spot.node;
    rival.rotation = spot.axis === 'x'
      ? (spot.dir > 0 ? 0 : Math.PI)
      : (spot.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    rival.away = false;
    rival.setAlpha(1).setVisible(true).setActive(true);
    rival.body.enable = true;
    rival.body.reset(spot.x, spot.y);
  }

  driveRival() {
    const rival = this.rival;
    if (!rival) return;

    if (rival.away) {
      rival.setVelocity(0, 0);
      if (this.elapsed >= rival.backAt) this.placeRival(this.rivalKeep());
      return;
    }

    // Left far behind, it is put back on a road near the player, always past the
    // edge of the view so it is never seen to appear out of nothing. Without
    // this it trails a faster car for the whole run and is never in sight.
    const keep = this.rivalKeep();
    const away = Phaser.Math.Distance.Between(rival.x, rival.y, this.player.x, this.player.y);
    if (away > keep + RIVAL_STRAY) this.placeRival(keep);

    // The bundle it is after: the nearest one still on the street.
    const coin = this.cashTarget();
    if (!coin) {
      this.cruiseRival();
      return;
    }

    const reach = Phaser.Math.Distance.Between(coin.x, coin.y, rival.x, rival.y);
    if (reach <= RIVAL_TAKE) {
      this.takeCash(coin);
      return;
    }

    // Close in, it cuts across to the money; further off it keeps to the road.
    if (reach <= RIVAL_DIVE) {
      rival.setVelocity(((coin.x - rival.x) / reach) * RIVAL_SPEED, ((coin.y - rival.y) / reach) * RIVAL_SPEED);
      const want = Math.atan2(coin.y - rival.y, coin.x - rival.x);
      rival.rotation += Phaser.Math.Angle.Wrap(want - rival.rotation) * 0.18;
      return;
    }

    const point = this.rivalPoint();
    const dx = point.x - rival.x;
    const dy = point.y - rival.y;
    const d = Math.hypot(dx, dy);
    if (d < 8) {
      this.steerRival(coin);
      return;
    }
    rival.setVelocity((dx / d) * RIVAL_SPEED, (dy / d) * RIVAL_SPEED);
    const want = Math.atan2(dy, dx);
    rival.rotation += Phaser.Math.Angle.Wrap(want - rival.rotation) * 0.18;
  }

  // With nothing to steal it takes a leg at random and carries on round the
  // block, so it is never seen standing still.
  cruiseRival() {
    const rival = this.rival;
    const point = this.rivalPoint();
    const dx = point.x - rival.x;
    const dy = point.y - rival.y;
    const d = Math.hypot(dx, dy);
    if (d < 8) {
      this.steerRival(null);
      return;
    }
    rival.setVelocity((dx / d) * RIVAL_SPEED, (dy / d) * RIVAL_SPEED);
    const want = Math.atan2(dy, dx);
    rival.rotation += Phaser.Math.Angle.Wrap(want - rival.rotation) * 0.18;
  }

  // At a junction the rival takes the leg that leaves it nearest the bundle it
  // is after; with no bundle it picks one at random.
  steerRival(coin) {
    const rival = this.rival;
    const legs = [];

    const ahead = rival.node + rival.dir;
    if (ahead >= 0 && ahead <= COLS) {
      legs.push({ axis: rival.axis, road: rival.road, dir: rival.dir, node: ahead });
    }
    for (const turn of [-1, 1]) {
      if (rival.road + turn < 0 || rival.road + turn > COLS) continue;
      // Onto the crossing road at this junction, one way or the other.
      legs.push({
        axis: rival.axis === 'x' ? 'y' : 'x',
        road: rival.node,
        dir: turn,
        node: rival.road + turn
      });
    }
    if (!legs.length) return;

    let pick = legs[Math.floor(Math.random() * legs.length)];
    if (coin) {
      let best = Infinity;
      for (const leg of legs) {
        const p =
          leg.axis === 'x'
            ? { x: roadCentre(leg.node), y: this.laneY(leg.road, leg.dir) }
            : { x: this.laneX(leg.road, leg.dir), y: roadCentre(leg.node) };
        const d = Phaser.Math.Distance.Between(p.x, p.y, coin.x, coin.y);
        if (d < best) {
          best = d;
          pick = leg;
        }
      }
    }

    rival.axis = pick.axis;
    rival.road = pick.road;
    rival.dir = pick.dir;
    rival.node = pick.node;
  }

  // The bundle it goes for: the one nearest the player, which is the one the
  // player is most likely making for too, nudged towards the bundle it can reach
  // first. Never the player's car itself.
  cashTarget() {
    let best = null;
    let nearest = Infinity;
    const px = this.player.x;
    const py = this.player.y;
    const rx = this.rival.x;
    const ry = this.rival.y;
    this.cashGroup.getChildren().forEach((coin) => {
      if (!coin.active) return;
      const toPlayer = Phaser.Math.Distance.Between(coin.x, coin.y, px, py);
      const toRival = Phaser.Math.Distance.Between(coin.x, coin.y, rx, ry);
      const score = toPlayer + toRival * 0.35;
      if (score < nearest) {
        nearest = score;
        best = coin;
      }
    });
    return best;
  }

  // It got there first: the bundle is gone, and the street gets it back later.
  takeCash(coin) {
    if (!coin.active) return;
    coin.disableBody(true, true);
    this.respawns.push({ coin, at: this.elapsed + RIVAL_RESPAWN_MS });
    this.puffSmoke(coin.x, coin.y);
  }

  // Ramming the black car sends it away. It is the player doing the smashing, so
  // nothing is taken off the takings for it.
  smashRival(player, rival) {
    if (rival.away) return;
    if (this.onFoot) return; // a figure on foot does not ram anything
    this.endDrift(); // hitting the rival ends the slide
    // A car standing still does not smash into anything: the player has to be
    // the one doing the hitting.
    const v = player.body.velocity;
    if (Math.hypot(v.x, v.y) < 30) return;
    rival.away = true;
    rival.backAt = this.elapsed + RIVAL_AWAY_MS;
    rival.setVelocity(0, 0);
    rival.body.enable = false;
    this.tweens.add({
      targets: rival,
      alpha: 0,
      duration: 240,
      onComplete: () => rival.setVisible(false).setAlpha(1)
    });
    this.puffSmoke(rival.x, rival.y);
    this.puffSmoke(rival.x + 14, rival.y - 6);
    haptic('bump');
    this.shakeCamera(140, 0.003);
  }

  // The glow and the marker ride with the car every frame, so it is never lost
  // among the civilian traffic. Both go while it is off the street, and while
  // the game is not being played.
  updateRivalMarks() {
    const rival = this.rival;
    if (!rival || !this.rivalMark) return;
    const show = this.state === STATE.PLAYING && !rival.away;
    if (this.rivalMark.visible !== show) {
      this.rivalMark.setVisible(show);
      this.rivalGlow.setVisible(show);
    }
    if (!show) return;

    this.rivalGlow.setPosition(rival.x, rival.y);
    this.rivalMark.setPosition(rival.x, rival.y - 34 + Math.sin(this.clock / 260) * 4);
    this.rivalMark.rotation = this.clock / 900;
  }

  // ---- The railway -------------------------------------------------------

  // The line: ballast, sleepers and rails through the top row of blocks, a
  // planked deck where it crosses each of the two streets, the crossbuck signs
  // and the housings of the warning lamps, the shed it runs into at the end, and
  // the barrier bars — raised along the kerb until a train is on its way.
  createRailway() {
    const g = this.add.graphics().setDepth(-12);
    const y = RAIL_Y;
    const len = RAIL_TO - RAIL_FROM;

    // The floor of the yard: the two cleared blocks the line runs through, so
    // the space reads as railway land rather than as one very wide street.
    g.fillStyle(0x22262f, 1);
    for (let c = 0; c * (BLOCK + ROAD) + ROAD + BLOCK <= RAIL_TO; c++) {
      g.fillRect(c * (BLOCK + ROAD) + ROAD, ROAD, BLOCK, BLOCK);
    }

    // The ballast the track is laid on.
    g.fillStyle(0x252532, 1);
    g.fillRect(RAIL_FROM, y - RAIL_BED, len, RAIL_BED * 2);

    // The sleepers across it.
    g.fillStyle(0x3b3226, 1);
    for (let x = RAIL_FROM + 6; x < RAIL_TO; x += 26) {
      g.fillRect(x, y - RAIL_BED + 6, 13, RAIL_BED * 2 - 12);
    }

    // Each crossing: the street's deck laid over the track, the sign, the lamps.
    for (let i = 0; i < RAIL_CROSSINGS; i++) {
      const cx = roadCentre(i);
      g.fillStyle(0x2b3044, 1);
      g.fillRect(cx - ROAD / 2, y - RAIL_BED, ROAD, RAIL_BED * 2);
      g.fillStyle(0x3a4157, 1);
      for (let k = 0; k < 6; k++) {
        g.fillRect(cx - ROAD / 2 + 5 + k * 22, y - RAIL_BED + 4, 9, RAIL_BED * 2 - 8);
      }

      for (const side of [-1, 1]) {
        const sy = y + side * (RAIL_BED + 6);
        const sx = cx + ROAD / 2 - 16;
        g.lineStyle(3, 0xf2f4f8, 0.85);
        g.lineBetween(sx - 7, sy - 7, sx + 7, sy + 7);
        g.lineBetween(sx - 7, sy + 7, sx + 7, sy - 7);

        for (const ex of [-1, 1]) {
          g.fillStyle(0x141824, 1);
          g.fillRoundedRect(cx + ex * (RAIL_BED + 12) - 8, sy - 8, 16, 16, 4);
        }
      }
    }

    // The rails themselves, over the decks, so the line reads as one.
    g.fillStyle(0x98a3b8, 1);
    g.fillRect(RAIL_FROM, y - 16, len, 4);
    g.fillRect(RAIL_FROM, y + 12, len, 4);
    g.fillStyle(0xd5deee, 1);
    g.fillRect(RAIL_FROM, y - 16, len, 1.5);
    g.fillRect(RAIL_FROM, y + 12, len, 1.5);

    // The shed the line runs into, the mouth it disappears through, and the wall
    // that keeps the car out of it.
    const shed = this.add.rectangle(RAIL_TO - RAIL_SHED / 2, y, RAIL_SHED, BLOCK, 0x1b2030).setDepth(20);
    shed.setStrokeStyle(3, 0x2f3850, 1);
    this.physics.add.existing(shed, true);
    this.walls.push(shed);
    this.add.rectangle(RAIL_TO - RAIL_SHED + 22, y, 44, RAIL_BED * 2, 0x06080f).setDepth(21);

    // One barrier either side of each crossing, up along the kerb to begin with.
    this.railGates = [];
    for (let i = 0; i < RAIL_CROSSINGS; i++) {
      const cx = roadCentre(i);
      for (const side of [-1, 1]) {
        const gate = this.add
          .image(cx - ROAD / 2 + 6, y + side * (RAIL_BED + 2), 'barrier')
          .setOrigin(0, 0.5)
          .setDepth(14)
          .setDisplaySize(ROAD - 12, 10);
        gate.angle = side < 0 ? -90 : 90;
        this.railGates.push({ gate, side });
      }
    }

    this.trainGfx = this.add.graphics().setDepth(11);
    this.railGfx = this.add.graphics().setDepth(15);
    this.rail = {
      closed: false, // barriers down, lights flashing
      running: false, // the train is on the line
      nextAt: Phaser.Math.Between(RAIL_FIRST[0], RAIL_FIRST[1]),
      trainAt: 0, // when the train starts
      trainX: 0 // the front of it, moving east
    };
  }

  // Down across the street when a train is coming, back up along the kerb after.
  setRailGates(down) {
    if (!this.railGates) return;
    this.railGates.forEach(({ gate, side }) => {
      this.tweens.add({
        targets: gate,
        angle: down ? 0 : side < 0 ? -90 : 90,
        duration: 650,
        ease: 'Sine.inOut'
      });
    });
  }

  // The lamps flash from the moment the barriers go down until the train is
  // clear: the pair on one side of the street, then the pair on the other.
  drawRailLights() {
    const g = this.railGfx;
    if (!g) return;
    g.clear();
    if (!this.rail || !this.rail.closed) return;

    const west = Math.floor(this.clock / 420) % 2 === 0;
    for (let i = 0; i < RAIL_CROSSINGS; i++) {
      const cx = roadCentre(i);
      for (const ex of [-1, 1]) {
        const lit = ex === (west ? -1 : 1);
        for (const side of [-1, 1]) {
          const x = cx + ex * (RAIL_BED + 12);
          const y = RAIL_Y + side * (RAIL_BED + 6);
          if (!lit) {
            g.fillStyle(0x63232c, 1);
            g.fillCircle(x, y, 4);
            continue;
          }
          g.fillStyle(0xff2e2e, 0.2);
          g.fillCircle(x, y, 15);
          g.fillStyle(0xff5a5a, 1);
          g.fillCircle(x, y, 4.5);
        }
      }
    }
  }

  // The line keeps a clock of its own: the barriers come down fifteen seconds
  // before a train, the train clears the yard in about four, and the crossing
  // then stands open for a while.
  updateRail(dt) {
    const rail = this.rail;
    this.drawRailLights();

    if (!rail.closed) {
      if (this.elapsed < rail.nextAt) return;
      rail.closed = true;
      rail.trainAt = this.elapsed + RAIL_WARN_MS;
      this.setRailGates(true);
      return;
    }

    if (!rail.running) {
      if (this.elapsed < rail.trainAt) return;
      rail.running = true;
      rail.trainX = RAIL_FROM - TRAIN_LEN; // the whole train is west of the city
      return;
    }

    rail.trainX += TRAIN_SPEED * dt;
    this.drawTrain();

    // The tail has gone into the shed: the crossing opens again.
    if (rail.trainX - TRAIN_LEN > RAIL_TO - RAIL_SHED) {
      rail.running = false;
      rail.closed = false;
      rail.nextAt = this.elapsed + Phaser.Math.Between(RAIL_GAP[0], RAIL_GAP[1]);
      this.trainGfx.clear();
      this.setRailGates(false);
    }
  }

  // A locomotive leading two wagons, running east into the shed. Nothing is
  // drawn past the mouth of the shed, so it is never seen to come out the far
  // side of the yard; it slides into the dark and goes.
  drawTrain() {
    const g = this.trainGfx;
    g.clear();
    if (!this.rail || !this.rail.running) return;

    const mouth = RAIL_TO - RAIL_SHED;
    const tail = this.rail.trainX - TRAIN_LEN;

    for (let i = 0; i < TRAIN_CARS; i++) {
      const x1 = tail + i * (TRAIN_CAR + TRAIN_GAP);
      const x2 = Math.min(x1 + TRAIN_CAR, mouth);
      if (x2 <= x1 + 2) continue;
      const w = x2 - x1;
      const loco = i === TRAIN_CARS - 1; // it leads, so it goes in first

      if (loco) {
        g.fillStyle(0xd9a020, 1);
        g.fillRoundedRect(x1, RAIL_Y - TRAIN_HALF, w, TRAIN_HALF * 2, 8);
        if (w > 44) {
          g.fillStyle(0x8c6410, 1);
          g.fillRect(x1 + 8, RAIL_Y - 9, w - 20, 18); // the engine cover
          g.fillStyle(0x1a2030, 1);
          g.fillRect(x2 - 22, RAIL_Y - 20, 13, 40); // the cab
          g.fillStyle(0xfff3c4, 1);
          g.fillCircle(x2 - 6, RAIL_Y - 17, 3.2);
          g.fillCircle(x2 - 6, RAIL_Y + 17, 3.2);
        }
      } else {
        g.fillStyle(0x4a5265, 1);
        g.fillRoundedRect(x1, RAIL_Y - TRAIN_HALF + 5, w, TRAIN_HALF * 2 - 10, 6);
        if (w > 44) {
          g.fillStyle(0x5d6679, 1);
          g.fillRect(x1 + 7, RAIL_Y - 15, w - 14, 30); // the body
          g.fillStyle(0x333b4d, 1);
          g.fillRect(x1 + 7, RAIL_Y - 3, w - 14, 6); // the lid line
        }
      }

      // The coupling behind it.
      if (i > 0 && x1 - TRAIN_GAP < mouth) {
        g.fillStyle(0x1a2030, 1);
        g.fillRect(x1 - TRAIN_GAP, RAIL_Y - 4, TRAIN_GAP, 8);
      }
    }
  }

  // Driving through a closed crossing wrecks the car on the spot, and so does
  // standing on the rails when the train comes. A car waiting short of the
  // barrier is safe.
  checkRailCrash() {
    const rail = this.rail;
    if (!rail.closed || this.hidden || this.onFoot) return;
    const p = this.player;
    if (Math.abs(p.y - RAIL_Y) > RAIL_HIT) return;
    if (p.x < RAIL_FROM - 40 || p.x > RAIL_TO) return;

    const v = p.body.velocity;
    const oncoming = rail.running && p.x > rail.trainX - TRAIN_LEN - 44 && p.x < rail.trainX + 44;
    if (Math.hypot(v.x, v.y) < 40 && !oncoming) return;

    this.puffSmoke(p.x, p.y);
    this.wrecked();
  }

  // Whether a car on one of the crossing streets is held short of the rails.
  heldAtCrossing(car) {
    if (car.axis !== 'y') return false;
    for (let i = 0; i < RAIL_CROSSINGS; i++) {
      if (Math.abs(car.x - roadCentre(i)) > 44) continue;
      const gap = Math.abs(car.y - RAIL_Y);
      if (gap > RAIL_BED + 6 && gap < 150) return true;
    }
    return false;
  }

  // ---- Roadblocks --------------------------------------------------------

  createRoadblocks() {
    this.roadblockGroup = this.physics.add.group();
    this.physics.add.collider(this.player, this.roadblockGroup, this.hitRoadblock, null, this);
  }

  // At four stars and above a pair of cars is parked across the road ahead and
  // left standing there. Barriers come down again after a while, so no road
  // ever stays shut for good.
  updateRoadblocks() {
    for (let i = this.roadblocks.length - 1; i >= 0; i -= 1) {
      const block = this.roadblocks[i];
      if (this.elapsed < block.until) continue;
      block.cars.forEach((car) => car.destroy());
      this.roadblocks.splice(i, 1);
    }

    if (this.wanted < ROADBLOCK_FROM) return;
    if (this.inFar) return; // nothing is set up for a car that is not in this city
    if (this.roadblocks.length > 0) return;
    if (this.elapsed < this.nextRoadblockAt) return;

    this.nextRoadblockAt = this.elapsed + ROADBLOCK_EVERY_MS;
    this.setRoadblock();
  }

  // Two cars parked side by side across the road the player is on, far enough
  // ahead that they are set up out of sight.
  setRoadblock() {
    const v = this.player.body.velocity;
    const moving = Math.hypot(v.x, v.y) > 20;
    const alongX = moving ? Math.abs(v.x) >= Math.abs(v.y) : Math.random() < 0.5;
    const sign = moving ? Math.sign(alongX ? v.x : v.y) || 1 : 1;

    const size = this.scale.gameSize;
    const ahead = Math.max(620, Math.hypot(size.width, this.viewH) / 2 + 120);
    const hold = (value) => Phaser.Math.Clamp(value, 120, WORLD - 120);

    const cars = [];
    if (alongX) {
      const x = hold(this.player.x + sign * ahead);
      const y = roadCentre(this.nearestRoad(this.player.y));
      cars.push(this.makeBlocker(x, y - ROADBLOCK_SIDE, 90));
      cars.push(this.makeBlocker(x, y + ROADBLOCK_SIDE, 90));
    } else {
      const y = hold(this.player.y + sign * ahead);
      const x = roadCentre(this.nearestRoad(this.player.x));
      cars.push(this.makeBlocker(x - ROADBLOCK_SIDE, y, 0));
      cars.push(this.makeBlocker(x + ROADBLOCK_SIDE, y, 0));
    }

    this.roadblocks.push({ cars, until: this.elapsed + ROADBLOCK_CLEAR_MS, charged: false });
    this.scan('ROADBLOCK AHEAD');
  }

  // One parked police car. A physics body does not turn with its sprite, so it
  // is laid out to match the way the car is standing.
  makeBlocker(x, y, angle) {
    const car = this.roadblockGroup.create(x, y, 'police');
    car.setDepth(10);
    car.setAngle(angle);
    car.setImmovable(true);
    if (angle === 90) car.body.setSize(24, 46, true);
    else car.body.setSize(46, 24, true);
    return car;
  }

  // The road nearest a coordinate, so a barrier always lands on one.
  nearestRoad(value) {
    return Phaser.Math.Clamp(Math.round((value - ROAD / 2) / (BLOCK + ROAD)), 0, COLS);
  }

  // A barrier is charged once. The car is brought to a dead stop against it.
  hitRoadblock(player, car) {
    if (this.onFoot) return; // the barrier still stops a figure, but charges nothing
    const block = this.roadblocks.find((b) => b.cars.includes(car));
    if (!block || block.charged) return;

    block.charged = true;
    this.endDrift(); // the barrier ends the slide
    this.cash = Math.max(0, this.cash - ROADBLOCK_COST);
    this.stopUntil = this.elapsed + TRAFFIC_STOP_MS;
    player.setVelocity(0, 0);
    haptic('bump');
    this.shakeCamera(200, 0.006);
    this.damageCar(DAMAGE_ROADBLOCK, `BARRIER · −$${ROADBLOCK_COST}`);
    this.runStats.rammed += 1;
  }

  // ---- Spare wheel -------------------------------------------------------

  // One spare wheel lies on a street, drawn on the road until it is taken. It is
  // put down afresh on each run.
  createSpare() {
    this.spare = null;
    this.spareGfx = this.add.graphics().setDepth(5);
    this.placeSpare();
  }

  // On a street of the city, away from the car, so it is found on the road
  // rather than lying under the car at the start.
  placeSpare() {
    const p = this.randomRoadPoint(this.player, 420);
    this.spare = { x: p.x, y: p.y, taken: false };
    this.drawSpare();
  }

  // A grey tyre on the road: a dark ring with a grey hub. Nothing is drawn once
  // it has been taken.
  drawSpare() {
    const g = this.spareGfx;
    if (!g) return;
    g.clear();
    const s = this.spare;
    if (!s || s.taken) return;
    g.fillStyle(0x4a5060, 1);
    g.fillCircle(s.x, s.y, SPARE_RADIUS);
    g.fillStyle(0x0d0f16, 1);
    g.fillCircle(s.x, s.y, SPARE_RADIUS * 0.55);
    g.fillStyle(0x8a92a4, 1);
    g.fillCircle(s.x, s.y, SPARE_RADIUS * 0.25);
    g.lineStyle(2, 0x9aa0ad, 0.8);
    g.strokeCircle(s.x, s.y, SPARE_RADIUS);
  }

  // Driving over the spare while a tyre is out puts the wheel on at once. With
  // no burst tyre there is nothing to fit, so the car simply goes over it and the
  // wheel stays where it lies.
  updateSpare() {
    const s = this.spare;
    if (!s || s.taken || this.hidden || this.onFoot) return;
    if (!this.tyreOut()) return;
    const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, s.x, s.y);
    if (d > SPARE_PICK) return;

    s.taken = true;
    this.fitSpare();
  }

  // The wheel goes on: the pull to one side and the blocked nitro both end at
  // once, and the tyre is gone from the road for the rest of the run.
  fitSpare() {
    this.tyreUntil = 0;
    this.releaseBoost();
    this.drawSpare();
    haptic('garageOut');
  }

  // ---- Spike strips ------------------------------------------------------

  // From four stars the police put a strip of spikes down across a road ahead.
  // Only one is ever down, and it is lifted off again after twelve seconds.
  updateSpikes() {
    if (this.spike && this.elapsed >= this.spike.until) {
      this.clearSpikes();
      this.nextSpikeAt = this.elapsed + SPIKE_EVERY_MS;
    }
    if (this.wanted < SPIKE_FROM || this.spike) return;
    if (this.inFar) return; // nothing is laid for a car that is not in this city
    if (this.elapsed < this.nextSpikeAt) return;
    this.laySpikes();
  }

  // Laid out of sight, far enough ahead of the car that it is met rather than
  // seen to arrive. It lies across the road the car is on, across its path.
  laySpikes() {
    const v = this.player.body.velocity;
    const moving = Math.hypot(v.x, v.y) > 20;
    const alongX = moving ? Math.abs(v.x) >= Math.abs(v.y) : Math.random() < 0.5;
    const sign = moving ? Math.sign(alongX ? v.x : v.y) || 1 : 1;

    const size = this.scale.gameSize;
    const ahead = Math.max(620, Math.hypot(size.width, this.viewH) / 2 + 120);
    const hold = (value) => Phaser.Math.Clamp(value, 120, WORLD - 120);

    // A car travelling along x is stopped by a strip lying across y, and back.
    // It sits to one side of the centre line, so there is always a gap along the
    // far kerb for a driver who sees it in time.
    const off = (Math.random() < 0.5 ? -1 : 1) * SPIKE_OFFSET;
    const x = alongX
      ? hold(this.player.x + sign * ahead)
      : roadCentre(this.nearestRoad(this.player.x)) + off;
    const y = alongX
      ? roadCentre(this.nearestRoad(this.player.y)) + off
      : hold(this.player.y + sign * ahead);

    this.spike = {
      x,
      y,
      alongX,
      gfx: this.drawSpikes(x, y, alongX),
      until: this.elapsed + SPIKE_CLEAR_MS
    };
    this.scan('SPIKES ON THE ROAD');
  }

  // A dark band across the carriageway with a saw of steel teeth along it and a
  // yellow warning edge, so it reads on the road by day or by night.
  drawSpikes(x, y, alongX) {
    const g = this.add.graphics().setDepth(4);
    const half = SPIKE_THICK / 2;
    const span = SPIKE_SPAN;

    g.fillStyle(0x11151f, 0.95);
    if (alongX) g.fillRect(x - half, y - span / 2, SPIKE_THICK, span);
    else g.fillRect(x - span / 2, y - half, span, SPIKE_THICK);

    g.fillStyle(0xd7dfef, 1);
    for (let t = -span / 2 + 10; t <= span / 2 - 10; t += 18) {
      if (alongX) g.fillTriangle(x - 9, y + t - 5, x - 9, y + t + 5, x + 9, y + t);
      else g.fillTriangle(x + t - 5, y - 9, x + t + 5, y - 9, x + t, y + 9);
    }

    g.lineStyle(2, 0xffd23f, 0.7);
    if (alongX) g.strokeRect(x - half, y - span / 2, SPIKE_THICK, span);
    else g.strokeRect(x - span / 2, y - half, span, SPIKE_THICK);

    return g;
  }

  clearSpikes() {
    if (!this.spike) return;
    this.spike.gfx.destroy();
    this.spike = null;
  }

  // Nothing happens until the car is actually over the spikes, so the strip can
  // be driven round — through the gap along the kerb — as well as over.
  checkSpikes() {
    const s = this.spike;
    if (!s || this.hidden || this.onFoot) return;
    const dx = Math.abs(this.player.x - s.x);
    const dy = Math.abs(this.player.y - s.y);
    // Along the road the strip is a thin line; across it, it covers most of the
    // carriageway. The car's own size is added to both.
    const along = s.alongX ? dx : dy;
    const across = s.alongX ? dy : dx;
    if (along <= SPIKE_THICK / 2 + 18 && across <= SPIKE_SPAN / 2 + 8) this.burstTyre();
  }

  tyreOut() {
    return this.elapsed < this.tyreUntil;
  }

  // A tyre goes: the car pulls hard to one side for six seconds, the nitro will
  // not light, and the sirens come up louder than usual for the whole burst.
  burstTyre() {
    if (this.tyreOut()) return;
    this.endDrift(); // a burst tyre ends any slide
    this.flashHurt('SPIKES · TYRE OUT');
    this.tyreUntil = this.elapsed + SPIKE_BURST_MS;
    this.tyreSide = Math.random() < 0.5 ? -1 : 1;
    this.releaseBoost(); // a flat puts the burst out and it cannot be lit again
    this.nextSirenAt = this.elapsed + SPIKE_SIREN_MS;
    this.shakeCamera(200, 0.005);
    haptic('tyreBurst');
    playSiren(true, this.wanted);
    this.rearWheels().forEach((w) => this.puffSmoke(w.x, w.y));
    this.damageCar(DAMAGE_SPIKE);
  }

  // The wail keeps coming back while the car drags on its rim, louder than the
  // usual siren of a police car joining in.
  updateTyre() {
    if (!this.tyreOut()) return;
    if (this.elapsed < this.nextSirenAt) return;
    this.nextSirenAt = this.elapsed + SPIKE_SIREN_MS;
    playSiren(true, this.wanted);
  }

  // ---- On foot -----------------------------------------------------------

  // F, or the door button: out of the car onto the road beside it, or back in
  // from beside it. On foot, the same key takes any car standing close by.
  toggleOnFoot() {
    if (this.state !== STATE.PLAYING || this.hidden) return;
    if (this.onFoot) this.getInCar();
    else this.stepOut();
  }

  // Gets the figure into a car: the one it stepped out of, or any car standing
  // within reach of it on foot.
  getInCar() {
    if (this.parked && this.nearParked()) {
      this.getBackIn();
      return;
    }
    const target = this.onFootCarTarget();
    if (target) this.takeCarOnFoot(target);
  }

  nearParked() {
    const car = this.parked;
    const p = this.player;
    return Phaser.Math.Distance.Between(p.x, p.y, car.x, car.y) <= GET_IN_RANGE;
  }

  // The nearest car within a few steps of the figure that can be got into: a
  // civilian car stopped at a kerb or waiting at a light, or a police car left
  // standing with nobody at the wheel. A police car still on the chase is not.
  onFootCarTarget() {
    const p = this.player;
    let best = null;
    let nearest = ON_FOOT_CAR_RANGE;
    const consider = (car, free) => {
      if (!free) return;
      const d = Phaser.Math.Distance.Between(car.x, car.y, p.x, p.y);
      if (d < nearest) {
        nearest = d;
        best = car;
      }
    };
    this.traffic.getChildren().forEach((car) => {
      consider(car, car.body && car.body.speed < 20);
    });
    // A police car is only empty once its officer has been sent out of it: it is
    // then standing still in the street, with nobody at the wheel.
    this.policeGroup.getChildren().forEach((car) => {
      consider(car, car.sentOut === true && car.body && car.body.speed < 20);
    });
    return best;
  }

  // Into a car the figure walked up to: the car takes the figure's place at the
  // wheel, with the paint, handling and damage it comes with. The clock, the job
  // and the heat carry on as they were.
  takeCarOnFoot(victim) {
    const isBike = Boolean(victim.isBike);
    const tint = victim.tintTopLeft || 0xffffff;
    const handling = victim.speed / TRAFFIC_SPEED;
    const vx = victim.x;
    const vy = victim.y;
    const vr = victim.rotation;

    if (isBike) this.throwRider(victim);
    victim.destroy();

    // The figure's own parked car goes with it: its place is taken by the one now
    // being driven, so the car it stepped out of is not left standing twice.
    if (this.parked) {
      this.parkedGroup.clear(true, true);
      this.parked = null;
    }
    this.onFoot = false;
    this.clearOfficers();

    this.carTint = tint;
    if (isBike) {
      this.carTexture = 'moto';
      this.onBike = true;
      this.topSpeed = BIKE_SPEED;
      this.boostMult = BIKE_BOOST;
      this.gripBase = BIKE_GRIP;
      this.turnRate = BIKE_TURN;
      this.player.setTexture('moto').setTint(tint);
      this.player.body.setSize(22, 14, true);
    } else {
      this.carTexture = 'traffic';
      this.onBike = false;
      this.topSpeed = this.baseSpeed * handling;
      this.boostMult = CARS[this.carIndex].boost;
      this.gripBase = CARS[this.carIndex].grip;
      this.turnRate = CAR_TURN;
      this.player.setTexture('traffic').setTint(tint);
      this.player.body.setSize(36, 20, true);
    }
    this.player.setFlipX(false).setRotation(vr);
    this.player.body.reset(vx, vy);
    this.player.setVelocity(0, 0);
    this.drawControls();
    haptic('tick');
  }

  // The car stops where it stands and is left in the street, solid. The driver
  // steps out on its near side and is walked from here on.
  stepOut() {
    const p = this.player;
    const side = p.rotation + Math.PI / 2;
    this.parked = { x: p.x, y: p.y, rotation: p.rotation };
    const car = this.parkedGroup.create(p.x, p.y, this.carTexture);
    car.setRotation(p.rotation).setDepth(9);
    if (this.carTint) car.setTint(this.carTint);
    // A static body is only placed where it was made once it is refreshed.
    car.body.setSize(this.onBike ? 22 : 36, this.onBike ? 14 : 20, true);
    car.refreshBody();

    this.pit = null; // a spin does not come out of the car with the driver
    this.releaseBoost();
    p.setVelocity(0, 0);
    this.onFoot = true;
    this.footFacing = p.rotation;
    p.setTexture('driver-a').clearTint().setRotation(0).setFlipX(false);
    p.body.setSize(14, 14, true);
    p.body.reset(p.x + Math.cos(side) * 26, p.y + Math.sin(side) * 26);
    this.drawControls();
    haptic('tick');
    this.flashGain('ON FOOT · F GETS BACK IN');
  }

  // Back into the seat, from close enough beside the car. The car drives on from
  // the spot it was left, with the paint, handling and damage it had.
  getBackIn() {
    const car = this.parked;
    if (!car) return;
    const p = this.player;
    if (Phaser.Math.Distance.Between(p.x, p.y, car.x, car.y) > GET_IN_RANGE) return;

    this.parkedGroup.clear(true, true);
    this.parked = null;
    this.onFoot = false;
    this.flashGain('BACK IN THE CAR');
    // The officers that were after the figure are left standing, and the police
    // come after the car again.
    this.clearOfficers();
    p.setTexture(this.carTexture).setFlipX(false);
    if (this.carTint) p.setTint(this.carTint);
    else p.clearTint();
    p.setRotation(car.rotation);
    p.body.setSize(this.onBike ? 22 : 36, this.onBike ? 14 : 20, true);
    p.body.reset(car.x, car.y);
    p.setVelocity(0, 0);
    this.drawControls();
    haptic('tick');
  }

  // On foot the figure walks at a walking pace, round the buildings and past the
  // parked car, and steps through two frames as it goes.
  walkOnFoot(dir) {
    const p = this.player;
    p.setVelocity(dir.x * WALK_SPEED, dir.y * WALK_SPEED);
    if (Math.abs(dir.x) > 0.1) p.setFlipX(dir.x < 0);
    const moving = Math.hypot(dir.x, dir.y) > 0.1;
    if (moving) this.footFacing = Math.atan2(dir.y, dir.x);
    const frame = moving && Math.floor(this.elapsed / 240) % 2 === 1 ? 'driver-b' : 'driver-a';
    if (p.texture.key !== frame) p.setTexture(frame);
  }

  // The ragdoll slides where it was hit, dragging to a stop over the second it
  // is flat, so it gets up where it came to rest with the controls back.
  slideOnFoot(dt) {
    const p = this.player;
    const drag = Math.max(0, 1 - dt * KNOCK_DRAG);
    this.knockVx *= drag;
    this.knockVy *= drag;
    p.setVelocity(this.knockVx, this.knockVy);
  }

  // A hit on the figure on foot: it is knocked flat for a moment and the bar
  // loses a bite, the ragdoll sliding away from where it was hit. The car's own
  // damage bar is left alone. Enough hits in a row put the figure down for good
  // and end the run, as the police catch the car in it. A car that reaches the
  // figure this way has come up on it, so it sends its officer out as well.
  knockOnFoot(fromX, fromY, car = null) {
    if (this.state !== STATE.PLAYING || !this.onFoot || this.hidden) return false;
    if (car) this.sendOfficer(car);
    if (this.elapsed < this.knockedUntil) return false; // it is flat already

    const p = this.player;
    const a = Math.atan2(p.y - fromY, p.x - fromX);
    this.footHealth = Math.max(0, this.footHealth - FOOT_HIT);
    this.knockVx = Math.cos(a) * KNOCK_SLIDE;
    this.knockVy = Math.sin(a) * KNOCK_SLIDE;
    this.knockedUntil = this.elapsed + KNOCK_MS;
    this.puffSmoke(p.x, p.y);
    p.setVelocity(this.knockVx, this.knockVy);

    if (this.footHealth <= 0) {
      // Enough hits in a row: the figure stays down and the run ends as it does
      // when the police get the car.
      this.knockedUntil = Infinity;
      p.setVelocity(0, 0);
      this.endRun('Busted', 'Beaten down on foot');
    } else {
      this.flashHurt('OFFICER HIT');
      haptic('impact');
    }
    return true;
  }

  // ---- Officers on foot -----------------------------------------------------

  // A car that has stopped beside the figure sends an officer out of it. The
  // officer comes after the figure on foot, round the corners after it, slower
  // than the car and quicker than walking, and it never gets into a car.
  sendOfficer(car) {
    if (car.sentOut) return;
    car.sentOut = true;
    car.setVelocity(0, 0);

    // It steps out on the near side of the car rather than out of the middle
    // of it, so it is seen getting out and not blinking into the road.
    const side = car.rotation + Math.PI / 2;
    const officer = this.add
      .image(car.x + Math.cos(side) * 28, car.y + Math.sin(side) * 28, 'ped0a')
      .setTint(0x3d7bff)
      .setDepth(11);
    this.physics.add.existing(officer);
    officer.body.setSize(16, 18, true);
    this.physics.add.collider(officer, this.walls);
    this.physics.add.collider(officer, this.parkedGroup);
    this.officers.push(officer);
    haptic('garageOut');
  }

  // The officers come after the figure on foot, keeping round the corners after
  // it. One getting to it ends the run as the police get the car.
  updateOfficers() {
    if (!this.officers || this.officers.length === 0) return;
    if (this.state !== STATE.PLAYING) return;
    // Back in a car there is no figure on foot to run down.
    if (!this.onFoot) {
      this.clearOfficers();
      return;
    }

    const p = this.player;
    for (const officer of this.officers) {
      this.physics.moveToObject(officer, p, OFFICER_SPEED);
      if (Math.abs(officer.body.velocity.x) > 1) officer.setFlipX(officer.body.velocity.x < 0);
      if (Phaser.Math.Distance.Between(officer.x, officer.y, p.x, p.y) <= OFFICER_CATCH) {
        this.endRun('Busted', 'An officer caught you');
        return;
      }
    }
  }

  // Getting back into a car leaves every officer standing: they are gone from
  // the street, and the cars come after the car again.
  clearOfficers() {
    if (!this.officers) return;
    for (const officer of this.officers) officer.destroy();
    this.officers = [];
    this.policeGroup.getChildren().forEach((car) => {
      car.sentOut = false;
    });
  }

  // ---- Shooting on foot -----------------------------------------------------

  // Where the crosshair is: the pointer while it is over the street (a mouse that
  // has been moved there, or a finger held on the street), otherwise a little way
  // ahead of the figure in the direction it last moved or aimed.
  aimPoint() {
    const cam = this.cameras.main;
    const ptr = this.input.activePointer;
    const onStreet = ptr.y < this.viewH;
    if (onStreet && (this.pointerAim || (this.touchUi && ptr.isDown))) {
      return { x: ptr.x + cam.scrollX, y: ptr.y + cam.scrollY };
    }
    const p = this.player;
    return {
      x: p.x + Math.cos(this.footFacing) * AIM_AHEAD,
      y: p.y + Math.sin(this.footFacing) * AIM_AHEAD
    };
  }

  // The crosshair, and the rounds left under it, shown only on foot.
  updateAim() {
    const show = this.state === STATE.PLAYING && this.onFoot && !this.hidden;
    this.crossGfx.setVisible(show);
    this.ammoText.setVisible(show);
    if (!show) return;

    const aim = this.aimPoint();
    const g = this.crossGfx;
    g.clear();
    g.lineStyle(2, 0x00e5ff, 0.9);
    g.strokeCircle(aim.x, aim.y, 9);
    g.lineBetween(aim.x - 15, aim.y, aim.x - 6, aim.y);
    g.lineBetween(aim.x + 6, aim.y, aim.x + 15, aim.y);
    g.lineBetween(aim.x, aim.y - 15, aim.x, aim.y - 6);
    g.lineBetween(aim.x, aim.y + 6, aim.x, aim.y + 15);

    const word = this.reloadUntil > 0 ? 'RELOADING' : `${this.ammo}/${MAG_SIZE}`;
    if (this.ammoText.text !== word) this.ammoText.setText(word);
    this.ammoText.setPosition(aim.x, aim.y + 22);
  }

  // One round, through the crosshair. Costs nothing and puts no heat up.
  fireShot() {
    if (this.state !== STATE.PLAYING || !this.onFoot || this.hidden) return;
    if (this.reloadUntil > 0 || this.ammo <= 0) return;
    if (this.elapsed < this.nextShotAt) return;

    this.ammo -= 1;
    this.nextShotAt = this.elapsed + SHOT_GAP_MS;
    const p = this.player;
    const aim = this.aimPoint();
    const a = Math.atan2(aim.y - p.y, aim.x - p.x);
    this.footFacing = a;
    const mx = p.x + Math.cos(a) * 14;
    const my = p.y + Math.sin(a) * 14;
    const end = this.traceShot(mx, my, a);
    this.drawTracer(mx, my, end.x, end.y);

    if (end.kind === 'ped') {
      end.target.stoppedUntil = this.elapsed + PED_STOP_MS;
      end.target.setVelocity(0, 0);
    } else if (end.kind === 'police') {
      end.target.stunUntil = this.elapsed + POLICE_HOLD_MS;
      end.target.setVelocity(0, 0);
    }
    haptic('tick');
  }

  // Walks the line of a round. The first pedestrian or police car on it is hit;
  // a building or a parked car stops it where it is.
  traceShot(x, y, a) {
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    for (let d = 0; d <= SHOT_RANGE; d += 6) {
      const px = x + dx * d;
      const py = y + dy * d;
      const ped = this.peds
        .getChildren()
        .find((q) => !q.hit && Phaser.Math.Distance.Between(px, py, q.x, q.y) < 12);
      if (ped) return { x: px, y: py, kind: 'ped', target: ped };
      const car = this.policeGroup
        .getChildren()
        .find((q) => Phaser.Math.Distance.Between(px, py, q.x, q.y) < 22);
      if (car) return { x: px, y: py, kind: 'police', target: car };
      if (this.blocksShot(px, py)) return { x: px, y: py, kind: null };
    }
    return { x: x + dx * SHOT_RANGE, y: y + dy * SHOT_RANGE, kind: null };
  }

  // Whether a point is inside a building or on a parked car.
  blocksShot(px, py) {
    const inside = (b) =>
      Math.abs(px - b.x) <= b.displayWidth / 2 && Math.abs(py - b.y) <= b.displayHeight / 2;
    if (this.walls.some(inside)) return true;
    return this.parkedGroup
      .getChildren()
      .some((c) => Phaser.Math.Distance.Between(px, py, c.x, c.y) < 20);
  }

  // The round's line: a short tracer that fades, and a muzzle flash at the gun.
  drawTracer(x1, y1, x2, y2) {
    const line = this.add.graphics().setDepth(12);
    line.lineStyle(2, 0xffe08a, 0.95);
    line.lineBetween(x1, y1, x2, y2);
    this.tweens.add({ targets: line, alpha: 0, duration: 160, onComplete: () => line.destroy() });

    const flash = this.add.circle(x1, y1, 9, 0xfff3c4, 0.9).setDepth(12);
    this.tweens.add({
      targets: flash,
      scale: 0.2,
      alpha: 0,
      duration: 110,
      onComplete: () => flash.destroy()
    });
  }

  // Q, or the small button: the magazine takes a moment to go in, and nothing
  // fires until it is in.
  reload() {
    if (this.state !== STATE.PLAYING || !this.onFoot) return;
    if (this.reloadUntil > 0 || this.ammo === MAG_SIZE) return;
    this.reloadUntil = this.elapsed + RELOAD_MS;
    haptic('tick');
  }

  // ---- Taking a car ------------------------------------------------------

  // The nearest civilian car within reach, if there is one.
  jackTarget() {
    let best = null;
    let nearest = JACK_RANGE;
    this.traffic.getChildren().forEach((car) => {
      const d = Phaser.Math.Distance.Between(car.x, car.y, this.player.x, this.player.y);
      if (d < nearest) {
        nearest = d;
        best = car;
      }
    });
    return best;
  }

  // The swap: from the seat it takes a moving civilian car, and on foot it gets
  // the figure into any car close by, the same as the door key does.
  swapCar() {
    if (this.state !== STATE.PLAYING || this.hidden) return;
    if (this.onFoot) {
      const target = this.onFootCarTarget();
      if (target) this.takeCarOnFoot(target);
      return;
    }
    this.jackCar();
  }

  // Pulling up beside a civilian car and taking it leaves the old car standing
  // in the street. Done out of the police's sight, that is enough to throw them
  // off: for a few seconds they keep driving to the car that was left behind.
  jackCar() {
    if (this.state !== STATE.PLAYING || this.hidden || this.onFoot) return;
    const victim = this.jackTarget();
    if (!victim) return;

    const isBike = Boolean(victim.isBike);
    const tint = victim.tintTopLeft || 0xffffff;
    const handling = victim.speed / TRAFFIC_SPEED;

    const left = this.add
      .image(this.player.x, this.player.y, this.carTexture)
      .setRotation(this.player.rotation)
      .setDepth(9);
    if (this.carTint) left.setTint(this.carTint);

    // A rider comes off the bike as it is taken, thrown clear of it.
    if (isBike) this.throwRider(victim);

    // The civilian car does not vanish: it is the car now being driven.
    const vx = victim.x;
    const vy = victim.y;
    const vr = victim.rotation;
    victim.destroy();

    this.carTint = tint;
    if (isBike) {
      // The bike carries handling of its own: its top speed and its nitro are
      // its own, it turns in tighter than a car, and it is light enough to slide
      // a long way on a wet road or on ice.
      this.carTexture = 'moto';
      this.onBike = true;
      this.topSpeed = BIKE_SPEED;
      this.boostMult = BIKE_BOOST;
      this.gripBase = BIKE_GRIP;
      this.turnRate = BIKE_TURN;
      this.player.setTexture('moto').setTint(tint);
      this.player.body.setSize(22, 14, true);
    } else {
      this.carTexture = 'traffic';
      this.onBike = false;
      this.topSpeed = this.baseSpeed * handling;
      this.boostMult = CARS[this.carIndex].boost;
      this.gripBase = CARS[this.carIndex].grip;
      this.turnRate = CAR_TURN;
      this.player.setTexture('traffic').setTint(tint);
      this.player.body.setSize(36, 20, true);
    }
    this.player.setRotation(vr);
    this.player.body.reset(vx, vy);

    const seen =
      Boolean(this.heli) ||
      this.policeGroup
        .getChildren()
        .some((car) => Phaser.Math.Distance.Between(car.x, car.y, vx, vy) < JACK_SIGHT);

    if (!seen) {
      this.policeGroup.getChildren().forEach((car) => {
        car.staleX = left.x;
        car.staleY = left.y;
        car.staleUntil = this.elapsed + JACK_DECOY_MS;
      });
    }

    // A civilian car's alarm goes off as it is taken — but only if the police saw
    // it happen: a clean jack out of their sight stays quiet. A bike has none.
    if (!isBike && seen) this.startAlarm(vx, vy);

    this.runStats.cars += 1;
    haptic('tick');
  }

  // The rider of a bike that has just been taken: thrown clear of it, tumbling,
  // and gone. Nothing is charged for it — the bike was taken, not run down.
  throwRider(bike) {
    const rider = this.add
      .image(bike.x, bike.y, `ped${Phaser.Math.Between(0, PED_VARIANTS - 1)}a`)
      .setDepth(10);
    const away = Phaser.Math.Angle.Between(this.player.x, this.player.y, bike.x, bike.y);
    this.tweens.add({
      targets: rider,
      x: bike.x + Math.cos(away) * 130,
      y: bike.y + Math.sin(away) * 130,
      angle: Phaser.Math.Between(-280, 280),
      alpha: 0,
      duration: 640,
      ease: 'Quad.out',
      onComplete: () => rider.destroy()
    });
    haptic('bump');
  }

  // ---- The alarm of a car just taken -------------------------------------

  // A civilian car's alarm is loud: it whoops for four seconds at the spot it was
  // taken from, and the longer it rings the likelier a police car is to be called
  // in on it.
  startAlarm(x, y) {
    this.clearAlarm();

    const mark = this.add.circle(x, y, 15).setStrokeStyle(3, 0xff3b30, 0.9).setDepth(12);
    this.tweens.add({
      targets: mark,
      scale: 1.6,
      alpha: 0.35,
      duration: 300,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    this.alarm = {
      mark,
      until: this.elapsed + ALARM_MS,
      nextCheck: this.elapsed + ALARM_CHECK_MS,
      chance: ALARM_CHANCE
    };
    playAlarm(ALARM_MS / 1000);
  }

  clearAlarm() {
    if (!this.alarm) return;
    this.tweens.killTweensOf(this.alarm.mark);
    this.alarm.mark.destroy();
    this.alarm = null;
  }

  updateAlarm() {
    const alarm = this.alarm;
    if (!alarm) return;

    if (this.elapsed >= alarm.until) {
      this.clearAlarm(); // it rang itself out and nothing came of it
      return;
    }
    if (this.elapsed < alarm.nextCheck) return;

    if (Math.random() < alarm.chance) {
      this.alarmCallsPolice();
      this.clearAlarm();
      return;
    }
    // No car this time: the next try is likelier than this one was.
    alarm.chance = Math.min(1, alarm.chance + ALARM_CHANCE);
    alarm.nextCheck = this.elapsed + ALARM_CHECK_MS;
  }

  // A car is called in on the alarm, and a star goes up with it.
  alarmCallsPolice() {
    if (this.wanted < MAX_POLICE) {
      this.wanted += 1;
      this.updateWanted();
      this.nextWanted = this.elapsed + WANTED_EVERY_MS;
    }
    if (this.policeGroup.getChildren().length < MAX_POLICE) this.spawnPolice();
  }

  // ---- Near misses ---------------------------------------------------------

  // A civilian car that goes by close without touching pays a small bonus and
  // keeps the cash combo alive. Nothing pays while the car is boosting, and a car
  // is only paid once per pass: it has to pull clear before it can pay again.
  updateNearMiss() {
    if (this.state !== STATE.PLAYING || this.hidden || this.onFoot || this.inFar) return;
    if (this.boosting) return;
    // A pass is only a miss at speed: standing still while traffic flows by
    // earns nothing, so the corners cannot be farmed from a parking spot.
    const v = this.player.body.velocity;
    if (Math.hypot(v.x, v.y) < 140) return;
    const p = this.player;
    this.traffic.getChildren().forEach((car) => {
      const d = Phaser.Math.Distance.Between(car.x, car.y, p.x, p.y);
      if (car.nearMissReady === undefined) car.nearMissReady = true;
      if (!car.nearMissReady) {
        if (d > NEAR_MISS_CLEAR) car.nearMissReady = true;
        return;
      }
      if (d > NEAR_MISS_REACH || d < this.touchReach(car)) return;
      car.nearMissReady = false;
      this.nearMissPaid();
    });
  }

  // How close the two can be before they are touching: a near miss is just outside
  // that, so a car that was actually hit never pays the bonus as well. The bodies
  // are 36 by 20 for a car and 22 by 14 for a bike, so the centres meet at about
  // these distances when they touch.
  touchReach(car) {
    return car.isBike ? 26 : 34;
  }

  // The bonus goes into the takings and keeps the combo alive, like a pickup.
  nearMissPaid() {
    const kept = this.elapsed <= this.comboUntil;
    this.combo = kept ? Math.min(COMBO_MAX, this.combo + 1) : 1;
    this.comboUntil = this.elapsed + COMBO_WINDOW_MS;
    if (this.combo > this.runStats.combo) this.runStats.combo = this.combo;
    this.pay(NEAR_MISS_PAY * this.combo);
    playTick();
  }

  // ---- Drift bonus -------------------------------------------------------

  // The car's sideways angle: how far the nose is off the line it is travelling
  // on. A car going straight has none; a car in a slide has a good deal.
  slideAngle() {
    const v = this.player.body.velocity;
    if (Math.hypot(v.x, v.y) < 1) return 0;
    return Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(v.y, v.x) - this.player.rotation));
  }

  // A slide held above the set speed and sideways angle fills the meter, which
  // pays cash out in short steps. The slide ends the moment the car grips again,
  // stops, or hits anything: the meter is cashed in when it does.
  updateDrift(dt) {
    const v = this.player.body.velocity;
    const speed = Math.hypot(v.x, v.y);
    const sliding =
      this.state === STATE.PLAYING &&
      !this.hidden &&
      !this.onFoot &&
      !this.inFar &&
      !this.pit &&
      this.elapsed >= this.stopUntil &&
      speed > DRIFT_SPEED &&
      this.slideAngle() > DRIFT_ANGLE;

    if (!sliding) {
      this.endDrift();
      return;
    }
    this.driftOn = true;
    this.drift += this.driftRate * dt;
    while (this.drift - this.driftPaid >= DRIFT_PAY_STEP) {
      this.driftPaid += DRIFT_PAY_STEP;
      this.pay(DRIFT_PAY_STEP);
    }
  }

  // The slide is over: the part of the meter not yet paid is lost, and the tag
  // goes. A hit or a stop does the same thing through this.
  endDrift() {
    if (!this.driftOn && this.drift === 0) return;
    this.driftOn = false;
    this.drift = 0;
    this.driftPaid = 0;
  }

  // The DRIFT tag beside the takings, lit only while a slide is held.
  paintDrift() {
    if (!this.driftText) return;
    const show = this.driftOn && this.state === STATE.PLAYING;
    this.driftText.setVisible(show);
    if (show) this.driftText.setPosition(this.cashText.x + this.cashText.width + 44, HUD_TOP + 14);
  }

  // The CLEAN RIDE tag beside the takings, flashing for two seconds when a
  // spotless fare pays its bonus.
  showCleanRide() {
    if (!this.cleanText) return;
    this.tweens.killTweensOf(this.cleanText);
    this.cleanText.setVisible(true).setAlpha(1);
    this.cleanText.setPosition(this.cashText.x + this.cashText.width + 44, HUD_TOP + 14);
    this.tweens.add({
      targets: this.cleanText,
      alpha: 0,
      delay: CLEAN_RIDE_MS - 400,
      duration: 400,
      onComplete: () => this.cleanText.setVisible(false)
    });
  }

  // It stays beside the takings while it flashes, wherever their width puts it.
  paintCleanRide() {
    if (!this.cleanText || !this.cleanText.visible) return;
    this.cleanText.setPosition(this.cashText.x + this.cashText.width + 44, HUD_TOP + 14);
  }

  // ---- Skid marks --------------------------------------------------------

  // A hard turn or a hard stop at speed leaves two dark lines on dry road and a
  // puff of smoke at each rear wheel. On a wet road the marks do not take, and
  // there is less smoke.
  updateSkids(dt) {
    const g = this.skidGfx;
    if (!g) return;

    const v = this.player.body.velocity;
    const speed = Math.hypot(v.x, v.y);
    const heading = speed > 20 ? Math.atan2(v.y, v.x) : this.player.rotation;
    const turn =
      this.prevAngle === null
        ? 0
        : Math.abs(Phaser.Math.Angle.Wrap(heading - this.prevAngle));
    const brake = Math.max(0, (this.prevSpeed - speed) / Math.max(dt, 0.001));

    const sliding =
      !this.hidden && !this.onFoot && speed > SKID_SPEED && (turn / Math.max(dt, 0.001) > SKID_TURN || brake > SKID_BRAKE);

    this.prevSpeed = speed;
    this.prevAngle = heading;

    const wheels = this.rearWheels();
    if (sliding) {
      if (!this.raining && this.lastWheels) {
        for (let i = 0; i < wheels.length; i += 1) {
          const a = this.lastWheels[i];
          const b = wheels[i];
          // What is being driven can change under a slide — a bike leaves one
          // line and a car two — so a wheel with nothing behind it is skipped.
          if (!a || !b) continue;
          if (Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y) < 1) continue;
          this.skids.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, t: this.elapsed });
        }
        if (this.skids.length > SKID_MAX) this.skids.splice(0, this.skids.length - SKID_MAX);
      }

      // Less smoke when the road is already wet.
      const gap = this.raining ? 240 : 70;
      if (this.elapsed - this.lastPuffAt > gap) {
        this.lastPuffAt = this.elapsed;
        wheels.forEach((w) => this.puffSmoke(w.x, w.y));
      }
      this.lastWheels = wheels;
    } else {
      this.lastWheels = null;
    }

    g.clear();
    for (let i = this.skids.length - 1; i >= 0; i -= 1) {
      const s = this.skids[i];
      const age = this.elapsed - s.t;
      if (age > SKID_FADE_MS) {
        this.skids.splice(i, 1);
        continue;
      }
      g.lineStyle(4, 0x0a0c14, 0.55 * (1 - age / SKID_FADE_MS));
      g.lineBetween(s.x1, s.y1, s.x2, s.y2);
    }
  }

  // The two rear wheels, out where the car leaves its marks. A bike leans on one
  // tyre, so it leaves a single line.
  rearWheels() {
    const a = this.player.rotation;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    if (this.onBike) {
      return [{ x: this.player.x + cos * -14, y: this.player.y + sin * -14 }];
    }
    return [-10, 10].map((side) => ({
      x: this.player.x + cos * -16 - sin * side,
      y: this.player.y + sin * -16 + cos * side
    }));
  }

  puffSmoke(x, y) {
    const puff = this.add.image(x, y, 'smoke').setDepth(11).setAlpha(0.4).setScale(0.35);
    this.tweens.add({
      targets: puff,
      scale: 1.5,
      alpha: 0,
      duration: 620,
      onComplete: () => puff.destroy()
    });
  }

  // ---- Weather -----------------------------------------------------------

  // Showers come and go on their own clock: the streets are dry for a minute or
  // so, wet for forty seconds, then dry again.
  updateWeather() {
    if (this.raining) {
      if (this.elapsed >= this.rainUntil) this.stopRain();
      return;
    }
    if (this.elapsed < this.nextWeatherAt) return;
    // In winter the same clock turns the streets to ice instead of rain.
    this.startRain();
  }

  startRain() {
    this.raining = true;
    this.rainUntil = this.elapsed + RAIN_MS;
    if (!this.raindrops) this.makeRaindrops();
    this.paintWeather();
    this.showRainNotice();
  }

  stopRain() {
    this.raining = false;
    this.nextWeatherAt = this.elapsed + Phaser.Math.Between(RAIN_GAP[0], RAIN_GAP[1]);
    this.paintWeather();
    this.rainGfx.clear();
  }

  // Drops are kept in the space of the view rather than the city, so they fall
  // the same way on any panel shape.
  makeRaindrops() {
    const size = this.scale.gameSize;
    this.raindrops = [];
    for (let i = 0; i < RAIN_DROPS; i++) {
      this.raindrops.push({
        x: Math.random() * size.width,
        y: Math.random() * size.height,
        len: 10 + Math.random() * 16,
        speed: 520 + Math.random() * 380
      });
    }
  }

  driveRain(dt) {
    const g = this.rainGfx;
    g.clear();
    if (!this.raining || !this.raindrops) return;

    const size = this.scale.gameSize;
    // Thin blue streaks of rain, or pale flakes of ice drifting down slower.
    const ice = this.season === 'winter';
    if (ice) g.fillStyle(0xd8ecff, 0.8);
    else g.lineStyle(2, 0xa8d8ff, 0.45);

    for (const drop of this.raindrops) {
      const fall = drop.speed * (ice ? 0.32 : 1);
      drop.y += fall * dt;
      drop.x += fall * (ice ? 0.1 : 0.22) * dt;
      if (drop.y - drop.len > size.height) {
        drop.y = -drop.len;
        drop.x = Math.random() * size.width;
      }
      if (drop.x > size.width) drop.x -= size.width;
      if (ice) g.fillCircle(drop.x, drop.y, 1.8);
      else g.lineBetween(drop.x, drop.y, drop.x - drop.len * 0.22, drop.y - drop.len);
    }
  }

  // The city goes dark while it rains: a wash over the street that the HUD and
  // the touch controls are drawn above. Night is laid on first, so a wet night
  // is darker than either on its own.
  paintWeather() {
    const g = this.rainDarkGfx;
    if (!g) return;
    g.clear();
    if (!this.viewH) return;

    const size = this.scale.gameSize;
    if (this.night) {
      // A summer dusk is lighter and warmer than a winter night.
      const dusk = this.season === 'summer';
      g.fillStyle(dusk ? 0x140c26 : 0x02040a, dusk ? 0.34 : 0.5);
      g.fillRect(0, 0, size.width, this.viewH);
    }
    if (this.raining) {
      // Rain lays a dark wash over the street; ice lays a pale, cold one.
      const ice = this.season === 'winter';
      g.fillStyle(ice ? 0x9fc4e8 : 0x05080f, ice ? 0.12 : 0.3);
      g.fillRect(0, 0, size.width, this.viewH);
    }
  }

  // Night comes on half way into a run and lasts forty seconds, on the same
  // clock the weather keeps.
  updateNight() {
    // Summer is one long dusk, from the first frame to the last: there is no
    // day to come back to.
    if (this.night) {
      if (this.season === 'summer') return;
      if (this.elapsed >= this.nightUntil) this.stopNight();
      return;
    }
    // Summer dusk is already on, so there is nothing to wait for either.
    if (this.season === 'summer') return;
    if (this.elapsed < this.nextNightAt) return;
    this.startNight();
  }

  startNight() {
    this.night = true;
    this.nightUntil = this.elapsed + NIGHT_MS;
    this.paintWeather();
    this.windowsGfx.setAlpha(1);
  }

  stopNight() {
    this.night = false;
    this.nextNightAt = this.elapsed + NIGHT_FIRST;
    this.paintWeather();
    this.windowsGfx.setAlpha(0.58);
    this.nightGfx.clear();
  }

  // Architectural lit window rows along each building's 2.5D south and east
  // walls, turning the sloped trapezoids into multi-storey towers.
  drawWindows() {
    const g = this.windowsGfx;
    if (!g) return;
    g.clear();
    const tones = [0xffe39e, 0xffc97a, 0x7eeaff];

    this.buildings.forEach((b, idx) => {
      if (b.rl === undefined) return;
      const seed = Math.abs(Math.round(b.left * 3 + b.top * 5)) + idx * 11;

      // South facade: two storey rows between the roof parapet (rb) and kerb (bottom)
      for (let floor = 0; floor < 2; floor += 1) {
        const t = floor === 0 ? 0.34 : 0.72;
        const y = Phaser.Math.Linear(b.rb, b.bottom, t);
        const x0 = Phaser.Math.Linear(b.rl, b.left, t) + 10;
        const x1 = Phaser.Math.Linear(b.rr, b.right, t) - 10;
        for (let x = x0, n = 0; x <= x1 - 7; x += 14, n += 1) {
          const h = (seed + floor * 17 + n * 29) % 10;
          if (h > 5) continue;
          const color = tones[h % tones.length];
          g.fillStyle(color, h === 0 ? 0.85 : 0.58);
          g.fillRect(x, y - 1.2, 7.5, 2.4);
        }
      }

      // East facade: two vertical storey bands, slightly dimmer in the deeper shade
      for (let floor = 0; floor < 2; floor += 1) {
        const t = floor === 0 ? 0.34 : 0.72;
        const x = Phaser.Math.Linear(b.rr, b.right, t);
        const y0 = Phaser.Math.Linear(b.rt, b.top, t) + 10;
        const y1 = Phaser.Math.Linear(b.rb, b.bottom, t) - 10;
        for (let y = y0, n = 0; y <= y1 - 7; y += 14, n += 1) {
          const h = (seed + 7 + floor * 23 + n * 31) % 10;
          if (h > 4) continue;
          const color = tones[h % tones.length];
          g.fillStyle(color, h === 0 ? 0.68 : 0.44);
          g.fillRect(x - 1.2, y, 2.4, 7.5);
        }
      }
    });
  }

  // Headlamps stay lit on dark asphalt (softer in dusk/day, full power at
  // night), paired with brake-light / nitro glows and alternating police
  // siren strobes on the additive overlay layer.
  drawNightLights() {
    const g = this.nightGfx;
    g.clear();
    const beamsVisible = !this.hidden && !this.onFoot;
    for (const lamp of this.headlamps) lamp.setVisible(beamsVisible);
    for (const tail of this.tailGlows) tail.setVisible(beamsVisible);
    this.boostGlow.setVisible(beamsVisible && this.boosting);

    if (beamsVisible) this.drawHeadlights();
    if (!this.hidden) this.drawPoliceGlows(g, this.cameras.main);
    if (beamsVisible && this.boosting && !this.reduceMotion) this.drawBoostStreaks(g);
  }

  drawHeadlights() {
    const angle = this.player.rotation;
    const forwardX = Math.cos(angle);
    const forwardY = Math.sin(angle);
    const nose = this.player.displayWidth / 2 - 4;
    const rear = this.player.displayWidth / 2 - 2;
    const spacing = this.onBike ? 0 : this.player.displayHeight * 0.27;
    const beamAlpha = this.night ? 0.96 : 0.58;
    const beamScaleX = this.boosting ? 1.18 : 1;

    this.headlamps.forEach((lamp, index) => {
      const side = index === 0 ? -1 : 1;
      lamp
        .setPosition(
          this.player.x + forwardX * nose - forwardY * spacing * side,
          this.player.y + forwardY * nose + forwardX * spacing * side
        )
        .setRotation(angle + (this.onBike ? 0 : side * 0.05))
        .setScale(beamScaleX, this.onBike ? 0.72 : 1)
        .setAlpha(this.onBike && index === 1 ? 0 : beamAlpha);
    });

    const body = this.player.body;
    const speed = body ? Math.hypot(body.velocity.x, body.velocity.y) : 0;
    const braking =
      this.state === STATE.PLAYING && (this.keys.SPACE.isDown || speed < this.prevSpeed - 12);
    const tailAlpha = braking ? 0.9 : this.night ? 0.36 : 0.22;
    const tailScale = braking ? 0.56 : 0.34;
    this.tailGlows.forEach((tail, index) => {
      const side = index === 0 ? -1 : 1;
      tail
        .setPosition(
          this.player.x - forwardX * rear - forwardY * spacing * side,
          this.player.y - forwardY * rear + forwardX * spacing * side
        )
        .setScale(tailScale)
        .setAlpha(this.onBike && index === 1 ? 0 : tailAlpha);
    });

    if (this.boosting) {
      const pulse = 0.85 + 0.15 * Math.sin(this.clock * 0.04);
      this.boostGlow
        .setPosition(
          this.player.x - forwardX * (rear + 10),
          this.player.y - forwardY * (rear + 10)
        )
        .setRotation(angle)
        .setScale(0.95 * pulse, 0.48 * pulse)
        .setTint(Math.floor(this.clock / 70) % 2 ? 0x00e5ff : 0x7cff6b)
        .setAlpha(0.82);
    }
  }

  // Alternating red/blue siren halos over every pursuing police car.
  drawPoliceGlows(g, cam) {
    const strength = this.night ? 1 : 0.55;
    const phase = Math.floor(this.clock / 180);
    this.policeGroup.getChildren().forEach((car, i) => {
      const px = car.x - cam.scrollX;
      const py = car.y - cam.scrollY;
      const redActive = (phase + i) % 2 === 0;
      const mainColor = redActive ? 0xff2e44 : 0x3d8bff;
      const subColor = redActive ? 0x3d8bff : 0xff2e44;

      g.fillStyle(mainColor, 0.22 * strength);
      g.fillCircle(px, py, 44);
      g.fillStyle(mainColor, 0.3 * strength);
      g.fillCircle(px, py, 22);
      g.fillStyle(subColor, 0.14 * strength);
      g.fillCircle(px, py, 30);
      g.fillStyle(0xffffff, 0.22 * strength);
      g.fillCircle(px, py, 8);
    });
  }

  // Subtle screen-edge radial streaks while burning nitro, keeping the HUD
  // untouched (since HUD elements share cameras.main with scrollFactor 0).
  drawBoostStreaks(g) {
    const size = this.scale.gameSize;
    const cx = size.width / 2;
    const cy = this.viewH / 2;
    const rOuter = Math.hypot(cx, cy);
    const t = this.clock * 0.008;
    g.lineStyle(1.5, 0x00e5ff, 0.22);
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2 + Math.sin(t + i) * 0.04;
      const frac = ((t * 0.55 + i * 0.37) % 1);
      const r0 = rOuter * (0.58 + frac * 0.28);
      const r1 = r0 + 36 + frac * 28;
      g.lineBetween(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    }
  }

  // The shadow every vehicle throws on the street, from the same light as the
  // blocks: a car is off the road rather than painted on it, and the shadow is
  // carried round with it as it turns. Only what is on screen is drawn, and
  // nothing for a car out of sight, in a garage, or one left empty-handed.
  drawCarShadows() {
    const g = this.carShadowGfx;
    if (!g) return;
    g.clear();

    const cam = this.cameras.main;
    const x0 = cam.worldView.x - 80;
    const y0 = cam.worldView.y - 80;
    const x1 = cam.worldView.right + 80;
    const y1 = cam.worldView.bottom + 80;

    const cast = (car) => {
      if (!car || !car.scene || !car.active || !car.visible) return;
      if (!car.displayWidth || !car.displayHeight) return;
      if (car.x < x0 || car.x > x1 || car.y < y0 || car.y > y1) return;
      const w = car.displayWidth * 0.94;
      const h = car.displayHeight * 0.94;
      g.save();
      g.translateCanvas(car.x + CAR_SHADOW * 0.7, car.y + CAR_SHADOW);
      g.rotateCanvas(car.rotation);
      g.fillStyle(0x000000, 0.32);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 3);
      g.restore();
    };

    if (!this.onFoot && !this.hidden) cast(this.player);
    cast(this.parked);
    this.traffic.getChildren().forEach(cast);
    this.policeGroup.getChildren().forEach(cast);
    cast(this.rival);
    cast(this.courier);
  }

  showRainNotice() {
    // Summer brings rain down; a winter run freezes over instead.
    const ice = this.season === 'winter';
    this.rainIcon.setTexture(ice ? 'icon-snowflake' : 'icon-cloud-rain');
    this.rainIcon.setTint(ice ? 0xd8ecff : 0xa8d8ff);
    this.rainText.setText(ice ? 'ICE' : 'RAIN').setColor(ice ? '#d8ecff' : '#a8d8ff');

    this.rainIcon.setVisible(true).setAlpha(1);
    this.rainText.setVisible(true).setAlpha(1);
    this.tweens.add({
      targets: [this.rainIcon, this.rainText],
      alpha: 0,
      delay: 900,
      duration: 2200,
      onComplete: () => {
        this.rainIcon.setVisible(false);
        this.rainText.setVisible(false);
      }
    });
  }

  // ---- Helicopter --------------------------------------------------------

  // From three stars a helicopter shadows the car. It circles above instead of
  // catching, and it goes the moment the car disappears into a garage.
  updateHeli(dt) {
    // The air unit stays on this side of the tunnel with the rest of the heat.
    if (this.wanted < HELI_FROM || this.hidden || this.inFar) {
      this.dismissHeli();
      return;
    }
    if (!this.heli) this.summonHeli();

    this.heliOrbit += dt * 0.7;
    const tx = this.player.x + Math.cos(this.heliOrbit) * HELI_ORBIT;
    const ty = this.player.y + Math.sin(this.heliOrbit) * HELI_ORBIT;
    const dx = tx - this.heli.x;
    const dy = ty - this.heli.y;
    const d = Math.hypot(dx, dy);

    if (d > 4) {
      const step = Math.min(HELI_SPEED * dt, d);
      this.heli.x += (dx / d) * step;
      this.heli.y += (dy / d) * step;

      // Slow to turn: the nose follows its own flight path, not the wheel.
      const want = Math.atan2(dy, dx);
      this.heli.rotation += Phaser.Math.Angle.Wrap(want - this.heli.rotation) * Math.min(1, dt * 1.6);
    }

    this.heliShadow.setPosition(this.heli.x, this.heli.y);

    // The searchlight sweeps round the street below the aircraft, so where it
    // falls keeps moving and can be stepped out of.
    // The searchlight sweeps round the street below the aircraft, so where it
    // falls keeps moving and can be stepped out of. With motion turned down the
    // light holds its line instead: it still travels as the aircraft circles,
    // so the car can step out of it, but nothing on screen turns.
    if (!this.reduceMotion) this.beamAngle += dt * HELI_BEAM;
    const px = this.heli.x + Math.cos(this.beamAngle) * HELI_REACH;
    const py = this.heli.y + Math.sin(this.beamAngle) * HELI_REACH;
    const inLight =
      Phaser.Math.Distance.Between(this.player.x, this.player.y, px, py) <= HELI_POOL;
    const caught = inLight && !this.lit;
    this.lit = inLight;
    this.drawBeam(px, py);

    // The moment the light finds the car, the air unit calls one more car in on
    // it. While it holds the car, the last car left standing fools nobody.
    if (caught) {
      haptic('tick');
      if (this.elapsed >= this.litCalledAt + HELI_CALL_MS) {
        this.litCalledAt = this.elapsed;
        this.callSearchCar();
      }
    }
  }

  // The searchlight: a cone from the aircraft down to the pool it throws on the
  // street. It is drawn under everything that moves, so it lies on the road and
  // can be seen sweeping towards the car; it goes red-edged once it has the car.
  drawBeam(px, py) {
    const g = this.beamGfx;
    g.clear();
    if (!this.heli) return;

    const hx = this.heli.x;
    const hy = this.heli.y;
    const a = Math.atan2(py - hy, px - hx);
    const wide = HELI_POOL * 0.8;

    g.fillStyle(0xdff0ff, 0.1);
    g.fillTriangle(
      hx,
      hy,
      px + Math.cos(a + Math.PI / 2) * wide,
      py + Math.sin(a + Math.PI / 2) * wide,
      px + Math.cos(a - Math.PI / 2) * wide,
      py + Math.sin(a - Math.PI / 2) * wide
    );
    g.fillStyle(0xeaf6ff, this.lit ? 0.24 : 0.13);
    g.fillEllipse(px, py, HELI_POOL * 2, HELI_POOL * 1.6);
    g.lineStyle(2, this.lit ? 0xff3b30 : 0xa8d8ff, this.lit ? 0.75 : 0.35);
    g.strokeEllipse(px, py, HELI_POOL * 2, HELI_POOL * 1.6);
  }

  // The air unit talks one more car onto the car that is caught in its light.
  callSearchCar() {
    if (this.policeGroup.getChildren().length >= MAX_POLICE) return;
    if (this.wanted < MAX_POLICE) {
      this.wanted += 1;
      this.updateWanted();
      this.nextWanted = this.elapsed + WANTED_EVERY_MS;
    }
    this.spawnPolice();
  }

  // It arrives out of sight above the street and fades in, so it is never seen
  // to blink into existence.
  summonHeli() {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = this.player.x + side * 300;
    const y = this.player.y - 240;

    this.heli = this.add.image(x, y, 'heli').setDepth(30).setAlpha(0);
    this.heliShadow = this.add.ellipse(x, y, 62, 28, 0x000000, 0.3).setDepth(7).setAlpha(0);
    this.tweens.add({ targets: [this.heli, this.heliShadow], alpha: 1, duration: 700 });
    this.scan('AIR UNIT UP');
  }

  dismissHeli() {
    if (!this.heli) return;
    this.tweens.killTweensOf([this.heli, this.heliShadow]);
    this.heli.destroy();
    this.heliShadow.destroy();
    this.heli = null;
    this.heliShadow = null;
    this.lit = false;
    this.litCalledAt = 0;
    if (this.beamGfx) this.beamGfx.clear();
  }

  // ---- Taxi fares --------------------------------------------------------

  // A passenger waits on a sidewalk corner with a marker over their head.
  // Stopping beside them starts the run; reaching the drop-off pays, and a new
  // passenger is waiting as soon as the last job is done.
  spawnFare() {
    if (this.state === STATE.SETTLEMENT) return;
    const at = this.fareCorner();
    const variant = Phaser.Math.Between(0, PED_VARIANTS - 1);

    // The waiting spot is marked on the ground as well as above the head, so a
    // passenger stands out from the crowd of people on the same pavement.
    const ring = this.add.circle(at.x, at.y, 26).setStrokeStyle(3, 0xffd23f, 0.9).setDepth(6);
    this.tweens.add({
      targets: ring,
      scale: 1.3,
      alpha: 0.45,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    const passenger = this.add.image(at.x, at.y, `ped${variant}a`).setDepth(9);
    const marker = this.add.star(at.x, at.y - 30, 4, 6, 14, 0xffd23f).setDepth(12);
    this.tweens.add({
      targets: marker,
      y: at.y - 41,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    this.fare = {
      stage: 'waiting', // waiting | carrying
      at,
      passenger,
      marker,
      ring,
      drop: null,
      dropMarker: null,
      dueAt: 0
    };
  }

  // A corner of a block, out on the sidewalk where a car can pull up beside it.
  fareCorner() {
    let spot = { x: this.player.x, y: this.player.y };
    for (let tries = 0; tries < 20; tries++) {
      const x0 = Phaser.Math.Between(0, COLS - 1) * (BLOCK + ROAD) + ROAD;
      const y0 = Phaser.Math.Between(0, COLS - 1) * (BLOCK + ROAD) + ROAD;
      const x = Math.random() < 0.5 ? x0 - PED_PAD : x0 + BLOCK + PED_PAD;
      const y = Math.random() < 0.5 ? y0 - PED_PAD : y0 + BLOCK + PED_PAD;
      spot = { x, y };

      const away = Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y);
      if (away >= FARE_NEAR[0] && away <= FARE_NEAR[1]) break;
    }
    return spot;
  }

  // The passenger gets in, and the drop-off is marked on the map.
  takeFare() {
    const fare = this.fare;
    fare.stage = 'carrying';
    this.tweens.killTweensOf([fare.marker, fare.ring]);
    fare.passenger.destroy();
    fare.marker.destroy();
    fare.ring.destroy();
    fare.passenger = null;
    fare.marker = null;
    fare.ring = null;

    fare.drop = this.randomRoadPoint(fare.at, FARE_AWAY);
    fare.dueAt = this.elapsed + FARE_MS;
    // The fare starts clean: any hit or bite of damage on the way spoils it.
    fare.clean = true;
    fare.damageAtTake = this.damage;

    fare.dropMarker = this.add
      .circle(fare.drop.x, fare.drop.y, 34)
      .setStrokeStyle(3, 0xffd23f, 0.9)
      .setDepth(6);
    this.tweens.add({
      targets: fare.dropMarker,
      scale: 1.25,
      alpha: 0.5,
      duration: 650,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    haptic('tick');
  }

  // Full price whatever happens, plus a tip that shrinks second by second once
  // the run is late.
  deliverFare() {
    const fare = this.fare;
    const over = Math.max(0, this.elapsed - fare.dueAt);
    const tip = Math.max(0, FARE_TIP - Math.floor(over / 1000) * FARE_TIP_STEP);
    // A ride with no hit and no bite taken on the way earns a little extra.
    const bonus = fare.clean ? FARE_CLEAN_BONUS : 0;
    this.pay(FARE_PAY + tip + bonus);
    this.runStats.fares += 1;
    if (bonus) this.showCleanRide();

    this.tweens.killTweensOf(fare.dropMarker);
    fare.dropMarker.destroy();
    haptic('tick');
    playCash();

    this.spawnFare();
  }

  updateFare() {
    const fare = this.fare;
    if (!fare || this.hidden || this.onFoot) return;

    const px = this.player.x;
    const py = this.player.y;

    if (fare.stage === 'waiting') {
      const v = this.player.body.velocity;
      const slow = Math.hypot(v.x, v.y) < FARE_SLOW;
      const near = Phaser.Math.Distance.Between(px, py, fare.at.x, fare.at.y);
      if (near <= FARE_PICKUP_RANGE && slow) this.takeFare();
      return;
    }

    if (!fare.drop) return;
    if (Phaser.Math.Distance.Between(px, py, fare.drop.x, fare.drop.y) <= FARE_DROP_RANGE) {
      this.deliverFare();
    }
  }

  // ---- Sal's corner -------------------------------------------------------

  // The liquor store on the corner, at two in the morning: a warm brick face, a
  // lit window, an awning over the pavement and its name up over the door. The
  // bag for the next job waits on the pavement beside it, and nothing else in the
  // run is what the night is for.
  createSal() {
    const x0 = SAL_COL * (BLOCK + ROAD) + ROAD;
    const y0 = SAL_ROW * (BLOCK + ROAD) + ROAD;
    const faceY = y0 + BLOCK * 0.3; // where the shop front starts down the wall
    const faceH = BLOCK * 0.46;
    this.salDoor = { x: x0 - PED_PAD, y: faceY + faceH * 0.55 };

    const g = this.add.graphics().setDepth(3);
    // The front of the shop, and the light of its window on the wet concrete.
    g.fillStyle(0x8c3a2e, 1);
    g.fillRect(x0 + 2, faceY, 18, faceH);
    g.fillStyle(0xffc46b, 0.78);
    g.fillRect(x0 + 5, faceY + 10, 12, faceH - 24);
    g.fillStyle(0x2a1620, 1);
    g.fillRect(x0 + 8, faceY + faceH * 0.58, 6, faceH * 0.42 - 5); // the door
    g.fillStyle(0xffc46b, 0.1);
    g.fillEllipse(x0 - PED_PAD / 2, this.salDoor.y + 18, PED_PAD + 28, 32);

    // The awning over the pavement, striped red and white.
    g.fillStyle(0xd32638, 1);
    g.fillRect(x0 - PED_PAD - 4, faceY - 6, PED_PAD + 16, 10);
    g.fillStyle(0xf2f4f8, 1);
    for (let k = 0; k < 4; k += 1) g.fillRect(x0 - PED_PAD - 4 + k * 16, faceY - 6, 8, 10);

    // The name on a dark plate over the awning, amber letters so the corner is
    // read off from down the street.
    g.fillStyle(0x0b0d17, 0.9);
    g.fillRect(x0 + 1, faceY - 32, 56, 20);
    g.lineStyle(1.5, 0xffb43c, 0.8);
    g.strokeRect(x0 + 1, faceY - 32, 56, 20);
    this.add
      .text(x0 + 29, faceY - 22, "SAL'S", {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '700',
        color: '#ffb43c'
      })
      .setOrigin(0.5)
      .setDepth(21);
  }

  // A bag waits on the pavement beside Sal's door, with the corner marked on the
  // road, and the prompt for it along the bottom of the screen.
  spawnJob() {
    if (this.state === STATE.SETTLEMENT) return;
    const at = this.salDoor;

    const ring = this.add.circle(at.x, at.y, 34).setStrokeStyle(3, 0x2bff6b, 0.9).setDepth(6);
    this.tweens.add({
      targets: ring,
      scale: 1.3,
      alpha: 0.45,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    const bag = this.add.image(at.x, at.y - 26, 'bag').setDepth(12);
    this.tweens.add({
      targets: bag,
      y: at.y - 36,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    // The beacon: a slim column of light over the bag, seen from across the
    // city, so the job is a landmark and not a rumour.
    const beam = this.add
      .rectangle(at.x, at.y - 34, 10, 88, 0x2bff6b, 0.22)
      .setOrigin(0.5, 1)
      .setDepth(5);
    this.tweens.add({
      targets: beam,
      alpha: 0.08,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    // The job says its own name over the corner, so the target is read on the
    // street and not only in the corner prompt.
    const label = this.add
      .text(at.x, at.y - 58, "SAL'S BAG", {
        fontFamily: FONT,
        fontSize: '12px',
        fontStyle: '700',
        color: '#7cff6b'
      })
      .setOrigin(0.5)
      .setDepth(21);

    this.job = { stage: 'sal', at, bag, ring, beam, label, drop: null, dropMarker: null, pay: this.jobPay };
  }

  // The bag is in the car: the drop-off is marked across the city, and the map
  // and the chevron both point at it from here.
  takeJob() {
    const job = this.job;
    job.stage = 'run';
    this.tweens.killTweensOf([job.bag, job.ring, job.beam]);
    job.bag.destroy();
    job.ring.destroy();
    job.beam.destroy();
    job.label.destroy();
    job.bag = null;
    job.ring = null;
    job.beam = null;
    job.label = null;

    job.drop = this.randomRoadPoint(job.at, Phaser.Math.Between(SAL_AWAY[0], SAL_AWAY[1]));
    job.dropMarker = this.add
      .circle(job.drop.x, job.drop.y, 34)
      .setStrokeStyle(3, 0xb388ff, 0.9)
      .setDepth(6);
    this.tweens.add({
      targets: job.dropMarker,
      scale: 1.25,
      alpha: 0.5,
      duration: 650,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });
    // The drop carries its own beacon, violet: the colour of the hand-over.
    job.beam = this.add
      .rectangle(job.drop.x, job.drop.y - 34, 10, 88, 0xb388ff, 0.22)
      .setOrigin(0.5, 1)
      .setDepth(5);
    this.tweens.add({
      targets: job.beam,
      alpha: 0.08,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });
    job.label = this.add
      .text(job.drop.x, job.drop.y - 58, `DELIVER $${job.pay}`, {
        fontFamily: FONT,
        fontSize: '12px',
        fontStyle: '700',
        color: '#b388ff'
      })
      .setOrigin(0.5)
      .setDepth(21);

    playCash();
    this.flashGain('BAG ON BOARD');
    if (this.tutorNeeded) this.tutorSay(`BAG ON BOARD · FOLLOW THE VIOLET ARROW TO THE PAYING RING`);
    haptic('garageIn');
    // A bag delivered earns a choice: three upgrades, this night only.
    this.offerPerk();
  }

  // Handing it over pays the job off the debt, and the next bag is already on
  // the pavement at the corner. Each job pays more than the one before it.
  deliverJob() {
    const job = this.job;
    this.tweens.killTweensOf([job.dropMarker, job.beam]);
    job.dropMarker.destroy();
    if (job.beam) {
      job.beam.destroy();
      job.beam = null;
    }
    if (job.label) {
      job.label.destroy();
      job.label = null;
    }
    this.runStats.jobs += 1;
    this.jobPay = job.pay + SAL_PAY_STEP;
    // A bag delivered is the tutorial passed: the hints never come back. The
    // one closing line points at the other work, and rides this same first
    // night, so a player who has seen the tutor is never told it twice.
    const firstBag = this.tutorNeeded;
    if (firstBag) {
      this.tutorNeeded = false;
      saveTutor();
      this.tutorText.setVisible(false);
    }
    haptic('tick');
    playCash();
    this.pay(job.pay);
    this.spawnJob();
    if (firstBag) this.tutorSay('MORE WAYS · 出租车 / 外卖 / 现金包', true);
  }

  // Stopping at the corner takes the bag; reaching the drop-off hands it over.
  updateJob() {
    const job = this.job;
    if (!job || this.hidden || this.onFoot) return;
    const at = job.stage === 'run' ? job.drop : job.at;
    if (!at) return;
    const near = Phaser.Math.Distance.Between(this.player.x, this.player.y, at.x, at.y);
    if (near > SAL_RANGE) return;
    // The tutor walks the new driver the last stretch: slow, and onto the ring.
    if (this.tutorNeeded && job.stage === 'sal') {
      this.tutorSay('YOU ARE THERE · SLOW ONTO THE GREEN RING TO TAKE THE BAG');
    }
    if (job.stage === 'run') this.deliverJob();
    else this.takeJob();
  }

  // Everything the night makes is owed to Sal: it goes into the takings and comes
  // off the debt by the same amount, and the moment it is clear the run is won.
  pay(amount) {
    if (this.state !== STATE.PLAYING || amount <= 0) return;
    this.cash += amount;
    this.flashGain(`+$${amount}`);
    const owed = this.debt;
    this.debt = Math.max(0, this.debt - amount);
    if (owed > 0 && this.debt === 0) this.paidOff();
  }

  // Off the hook: Sal lets the night go and the run ends where it stands.
  paidOff() {
    this.endRun('Off the hook', 'Sal lets you go', true);
  }

  // A credit or a cost, named in green or red for a moment under the stars, so
  // the numbers moving on the left are never unexplained.
  flashGain(text) {
    if (!this.gainText) return;
    this.tweens.killTweensOf(this.gainText);
    this.gainText
      .setText(text)
      .setColor(text.startsWith('-') ? '#ff6f61' : '#7cff6b')
      .setVisible(true)
      .setAlpha(1);
    this.tweens.add({
      targets: this.gainText,
      alpha: 0,
      delay: 900,
      duration: 700,
      onComplete: () => this.gainText.setVisible(false)
    });
  }

  // What took the bite out of the health row, said beside it for a moment.
  flashHurt(text) {
    if (!this.hurtText) return;
    this.tweens.killTweensOf(this.hurtText);
    this.hurtText.setText(text).setVisible(true).setAlpha(1);
    this.tweens.add({
      targets: this.hurtText,
      alpha: 0,
      delay: 1400,
      duration: 700,
      onComplete: () => this.hurtText.setVisible(false)
    });
  }

  // The tutor's one line: cyan over the street, held four seconds, then gone.
  // Saying the same line again just holds it, so a hint that stays true does
  // not flicker. `force` is for the one closing hint that has to outlive the
  // flag being switched off as the first bag is paid.
  tutorSay(text, force = false) {
    if (!this.tutorText || (!this.tutorNeeded && !force)) return;
    this.tweens.killTweensOf(this.tutorText);
    if (this.tutorText.text === text && this.tutorText.visible) return;
    this.tutorText.setText(text).setVisible(true).setAlpha(1);
    this.tweens.add({
      targets: this.tutorText,
      alpha: 0,
      delay: 4000,
      duration: 700,
      onComplete: () => this.tutorText.setVisible(false)
    });
  }

  // ---- The night's perks --------------------------------------------------

  // After each bag delivered the street freezes and three upgrade cards come
  // up: one tap or key takes one, and it lasts exactly this night.
  offerPerk() {
    if (this.state !== STATE.PLAYING || this.perkOpen) return;
    const pool = [
      { key: 'nitro', icon: 'zap', title: 'NITRO TANK', line: 'Bigger tank, slower burn' },
      { key: 'armour', icon: 'shield', title: 'TYRE ARMOUR', line: 'Every hit bites half' },
      { key: 'drift', icon: 'gauge', title: 'WIDE DRIFT', line: 'The meter fills faster' }
    ];
    Phaser.Utils.Array.Shuffle(pool);
    this.perkChoices = pool;
    this.perkOpen = true;
    this.physics.pause();
  }

  pickPerk(index) {
    const perk = this.perkChoices && this.perkChoices[index];
    if (!perk) return;

    if (perk.key === 'nitro') {
      this.boostDrain = BOOST_DRAIN * 0.7;
      this.boostRecharge = BOOST_RECHARGE * 1.4;
    } else if (perk.key === 'armour') {
      this.armourMult = Math.max(PERK_ARMOUR_FLOOR, this.armourMult / 2);
    } else {
      this.driftRate = DRIFT_RATE * (1 + 0.9 * Math.min(2, (this.driftPicks = (this.driftPicks || 0) + 1)));
    }

    this.perkOpen = false;
    this.perkChoices = null;
    if (this.perkGfx) this.perkGfx.setVisible(false);
    this.perkIcons.forEach((o) => o.setVisible(false));
    this.perkLabels.forEach((o) => o.setVisible(false));
    this.perkLines.forEach((o) => o.setVisible(false));
    this.flashGain(perk.title + ' · THIS NIGHT');
    haptic('tick');
    this.physics.resume();
  }

  // The three cards, drawn while the choice is open over the frozen street.
  drawPerkOverlay() {
    const g = this.perkGfx;
    if (!g || !this.perkOpen || !this.perkChoices) return;
    const size = this.scale.gameSize;
    const w = size.width;
    const mid = this.viewH / 2;
    const cardW = Math.min(110, (w - 66) / 3);
    const cardH = 122;
    const gap = 14;
    const total = cardW * 3 + gap * 2;
    const x0 = (w - total) / 2;
    const y = mid - cardH / 2 - 8;

    g.clear();
    g.fillStyle(0x070a12, 0.78);
    g.fillRect(0, 0, w, this.viewH);

    this.perkTitle.setText('PICK ONE · THIS NIGHT ONLY').setPosition(w / 2, y - 30);
    this.perkRects = [];
    this.perkChoices.forEach((perk, i) => {
      const x = x0 + i * (cardW + gap);
      g.fillStyle(PALETTE.ground, 0.94);
      g.fillRoundedRect(x, y, cardW, cardH, 10);
      g.lineStyle(2, 0x00e5ff, 0.6);
      g.strokeRoundedRect(x, y, cardW, cardH, 10);
      this.perkRects.push({ x, y, w: cardW, h: cardH });
      this.perkIcons[i].setTexture('icon-' + perk.icon).setPosition(x + cardW / 2, y + 26).setVisible(true);
      this.perkLabels[i].setText(perk.title).setPosition(x + cardW / 2, y + 52).setVisible(true);
      this.perkLines[i].setText(perk.line).setPosition(x + cardW / 2, y + cardH - 28).setVisible(true);
    });
  }

  // ---- Food delivery -----------------------------------------------------

  // A restaurant on a kerb with a bag ready. Stopping beside it puts the box in
  // the boot of whatever car is being driven, and the drop-off is across the
  // city: hot food pays the delivery on top of the box fee, late food pays half
  // of the two, and cold food pays the box fee alone.
  spawnDelivery() {
    if (this.state === STATE.SETTLEMENT) return;
    const at = this.deliveryCorner();

    const ring = this.add.circle(at.x, at.y, 26).setStrokeStyle(3, 0xff8c3a, 0.9).setDepth(6);
    this.tweens.add({
      targets: ring,
      scale: 1.3,
      alpha: 0.45,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    const bag = this.add.image(at.x, at.y - 30, 'bag').setDepth(12);
    this.tweens.add({
      targets: bag,
      y: at.y - 40,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    // A beacon over the ready bag, the same landmark the Sal jobs carry.
    const beam = this.add
      .rectangle(at.x, at.y - 36, 10, 88, 0xff8c3a, 0.2)
      .setOrigin(0.5, 1)
      .setDepth(5);
    this.tweens.add({
      targets: beam,
      alpha: 0.07,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    this.delivery = {
      stage: 'waiting', // waiting | stolen (the scooter has it) | carrying
      at,
      bag,
      ring,
      beam,
      drop: null,
      dropMarker: null,
      dueAt: 0
    };
    // A new job: the scooter has not beaten the car to this door either.
    if (this.courier) this.courier.beaten = false;
  }

  // A kerbside the car can pull up beside, out where it is seen from the wheel.
  deliveryCorner() {
    let spot = { x: this.player.x, y: this.player.y };
    for (let tries = 0; tries < 20; tries += 1) {
      const x0 = Phaser.Math.Between(0, COLS - 1) * (BLOCK + ROAD) + ROAD;
      const y0 = Phaser.Math.Between(0, COLS - 1) * (BLOCK + ROAD) + ROAD;
      const x = Math.random() < 0.5 ? x0 - PED_PAD : x0 + BLOCK + PED_PAD;
      const y = Math.random() < 0.5 ? y0 - PED_PAD : y0 + BLOCK + PED_PAD;
      spot = { x, y };

      const away = Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y);
      if (away >= DELIVERY_NEAR[0] && away <= DELIVERY_NEAR[1]) break;
    }
    return spot;
  }

  // The box goes in the boot, and the drop-off is marked across the city.
  takeDelivery() {
    const job = this.delivery;
    job.stage = 'carrying';
    this.tweens.killTweensOf([job.bag, job.ring, job.beam]);
    job.bag.destroy();
    job.ring.destroy();
    job.beam.destroy();
    job.bag = null;
    job.ring = null;
    job.beam = null;

    job.drop = this.randomRoadPoint(job.at, DELIVERY_AWAY);
    job.dueAt = this.elapsed + DELIVERY_MS;

    job.dropMarker = this.add
      .circle(job.drop.x, job.drop.y, 34)
      .setStrokeStyle(3, 0xff8c3a, 0.9)
      .setDepth(6);
    this.tweens.add({
      targets: job.dropMarker,
      scale: 1.25,
      alpha: 0.5,
      duration: 650,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });
    job.beam = this.add
      .rectangle(job.drop.x, job.drop.y - 34, 10, 88, 0xff8c3a, 0.2)
      .setOrigin(0.5, 1)
      .setDepth(5);
    this.tweens.add({
      targets: job.beam,
      alpha: 0.07,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    haptic('tick');
  }

  // Hot and on time: the box fee and the delivery on top. Late: half of the two.
  // Cold: the box fee alone, which is why the route matters more than the speed.
  deliverFood() {
    const job = this.delivery;
    const lateBy = Math.max(0, this.elapsed - job.dueAt);

    let earned = DELIVERY_BOX;
    if (lateBy === 0) earned += DELIVERY_PAY;
    else if (lateBy <= DELIVERY_COLD_MS) earned = Math.round((DELIVERY_BOX + DELIVERY_PAY) / 2);
    // A little extra for getting to the door before the scooter does.
    if (this.courier && !this.courier.beaten) earned += DELIVERY_BONUS;
    this.pay(earned);

    this.tweens.killTweensOf([job.dropMarker, job.beam]);
    job.dropMarker.destroy();
    if (job.beam) {
      job.beam.destroy();
      job.beam = null;
    }
    haptic('tick');
    playCash();

    this.spawnDelivery();
  }

  updateDelivery() {
    const job = this.delivery;
    if (!job || this.hidden || this.onFoot) return;

    const px = this.player.x;
    const py = this.player.y;

    if (job.stage === 'waiting') {
      const v = this.player.body.velocity;
      const slow = Math.hypot(v.x, v.y) < DELIVERY_SLOW;
      const near = Phaser.Math.Distance.Between(px, py, job.at.x, job.at.y);
      if (near <= DELIVERY_RANGE && slow) this.takeDelivery();
      return;
    }

    if (!job.drop) return;
    if (Phaser.Math.Distance.Between(px, py, job.drop.x, job.drop.y) <= DELIVERY_DROP_RANGE) {
      this.deliverFood();
    }
  }

  // ---- The other courier -------------------------------------------------

  // A scooter after the same bags. It keeps to the roads like the traffic, taking
  // the leg that brings it closest to whatever it is after, and it never slows for
  // a junction — which is why it gets about quicker than its speed suggests.
  createCourier() {
    const road = Phaser.Math.Between(1, COLS - 1);
    const node = Phaser.Math.Between(1, COLS - 1);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const from = roadCentre(node - dir);
    const x = from + (roadCentre(node) - from) * Math.random();
    const y = this.laneY(road, dir);

    this.courier = this.physics.add.sprite(x, y, 'moto').setDepth(9).setTint(0xffb37a);
    this.courier.body.setSize(22, 14, true);
    this.courier.axis = 'x';
    this.courier.road = road;
    this.courier.dir = dir;
    this.courier.node = node;
    this.courier.bag = false; // it has one of its own, and is running off with it
    this.courier.bagUntil = 0;
    this.courier.beaten = false; // it got to a door before the car did
    this.courier.stunUntil = 0; // shoved aside, off its route for a moment
    this.courier.escape = { x, y };
    this.physics.add.overlap(this.player, this.courier, this.nudgeCourier, null, this);
  }

  // The junction the scooter is making for, on its own lane.
  courierPoint() {
    const c = this.courier;
    return c.axis === 'x'
      ? { x: roadCentre(c.node), y: this.laneY(c.road, c.dir) }
      : { x: this.laneX(c.road, c.dir), y: roadCentre(c.node) };
  }

  updateCourier() {
    const c = this.courier;
    if (!c) return;
    const job = this.delivery;

    // A bag it took is run off with for a moment, and then it is back for more.
    // If it got clean away, the bag is gone for good and a fresh one is put out.
    if (c.bag && this.elapsed >= c.bagUntil) {
      c.bag = false;
      if (job && job.stage === 'stolen') this.loseStolenBag();
    }
    if (this.elapsed < c.stunUntil) return; // gathering itself after a shove
    if (!job) return;

    if (job.stage === 'waiting') {
      // It gets to the restaurant first: the bag is gone, and that job with it.
      if (Phaser.Math.Distance.Between(c.x, c.y, job.at.x, job.at.y) < COURIER_TAKE) {
        this.courierTakesBag();
        return;
      }
    } else if (job.drop && !c.beaten) {
      // Carrying, and the scooter is on the same door: getting there first costs
      // the car its bonus, and nothing else.
      if (Phaser.Math.Distance.Between(c.x, c.y, job.drop.x, job.drop.y) < COURIER_TAKE) {
        c.beaten = true;
      }
    }

    this.driveCourier();
  }

  driveCourier() {
    const c = this.courier;
    const job = this.delivery;

    let aim = null;
    if (c.bag) aim = c.escape;
    else if (job && job.stage === 'carrying' && job.drop && !c.beaten) aim = job.drop;
    else if (job) aim = job.at;

    const point = this.courierPoint();
    const dx = point.x - c.x;
    const dy = point.y - c.y;
    const d = Math.hypot(dx, dy);
    if (d < 8) {
      this.steerCourier(aim);
      return;
    }
    c.setVelocity((dx / d) * COURIER_SPEED, (dy / d) * COURIER_SPEED);
    const want = Math.atan2(dy, dx);
    c.rotation += Phaser.Math.Angle.Wrap(want - c.rotation) * 0.18;
  }

  // At a junction it takes the leg that leaves it nearest what it is after.
  steerCourier(aim) {
    const c = this.courier;
    const legs = [];

    const ahead = c.node + c.dir;
    if (ahead >= 0 && ahead <= COLS) {
      legs.push({ axis: c.axis, road: c.road, dir: c.dir, node: ahead });
    }
    for (const turn of [-1, 1]) {
      if (c.road + turn < 0 || c.road + turn > COLS) continue;
      legs.push({
        axis: c.axis === 'x' ? 'y' : 'x',
        road: c.node,
        dir: turn,
        node: c.road + turn
      });
    }
    if (!legs.length) return;

    let pick = legs[Math.floor(Math.random() * legs.length)];
    if (aim) {
      let best = Infinity;
      for (const leg of legs) {
        const p =
          leg.axis === 'x'
            ? { x: roadCentre(leg.node), y: this.laneY(leg.road, leg.dir) }
            : { x: this.laneX(leg.road, leg.dir), y: roadCentre(leg.node) };
        const d = Phaser.Math.Distance.Between(p.x, p.y, aim.x, aim.y);
        if (d < best) {
          best = d;
          pick = leg;
        }
      }
    }

    c.axis = pick.axis;
    c.road = pick.road;
    c.dir = pick.dir;
    c.node = pick.node;
  }

  // The scooter reaches the bag before the car does: it runs off with it, the
  // corner it came from stands empty, and the job waits until the bag is back
  // or the scooter is clear away with it.
  courierTakesBag() {
    const job = this.delivery;
    const c = this.courier;

    this.tweens.killTweensOf([job.bag, job.ring, job.beam]);
    job.bag.setVisible(false);
    job.ring.setVisible(false);
    if (job.beam) job.beam.setVisible(false);

    c.bag = true;
    c.bagUntil = this.elapsed + COURIER_CARRY_MS;
    c.escape = this.randomRoadPoint(c, 700);
    job.stage = 'stolen';
    haptic('tick');
  }

  // The car rams the scooter and the bag is dropped: it is back on its
  // restaurant corner, waiting as any waiting bag does, and the scooter is
  // empty until it can steal one again.
  restoreStolenBag() {
    const job = this.delivery;

    job.stage = 'waiting';
    job.bag.setVisible(true);
    job.ring.setVisible(true);
    if (job.beam) {
      job.beam.setVisible(true);
      this.tweens.add({
        targets: job.beam,
        alpha: 0.07,
        duration: 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut'
      });
    }
    this.tweens.add({
      targets: job.ring,
      scale: 1.3,
      alpha: 0.45,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });
    this.tweens.add({
      targets: job.bag,
      y: job.at.y - 40,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });
    haptic('tick');
  }

  // The scooter got clean away with the bag: the job is gone with it, and the
  // restaurant puts another out for the next run.
  loseStolenBag() {
    const job = this.delivery;

    job.bag.destroy();
    job.ring.destroy();
    if (job.beam) {
      job.beam.destroy();
      job.beam = null;
    }
    job.bag = null;
    job.ring = null;
    this.spawnDelivery();
  }

  // Shoved out of the way: it is never anything more than an obstacle, so the car
  // is not stopped and nothing is charged for it. A bag it is carrying is
  // dropped by the ram, and goes back to its corner for anyone to pick up.
  nudgeCourier(player, courier) {
    if (this.elapsed < courier.stunUntil) return;
    const away = Phaser.Math.Angle.Between(player.x, player.y, courier.x, courier.y);
    courier.setVelocity(Math.cos(away) * 260, Math.sin(away) * 260);
    courier.stunUntil = this.elapsed + COURIER_STUN_MS;

    if (courier.bag) {
      courier.bag = false;
      const job = this.delivery;
      if (job && job.stage === 'stolen') this.restoreStolenBag();
    }
    haptic('bump');
  }

  // ---- Garages -----------------------------------------------------------

  // A few garage doors set into the faces of blocks, each opening onto the
  // street. One is on every other block side, so no two share a door.
  createGarages() {
    this.garages = [];
    const used = new Set();
    for (let i = 0; i < GARAGE_COUNT; i++) {
      for (let tries = 0; tries < 24; tries++) {
        const c = Phaser.Math.Between(0, COLS - 1);
        const r = Phaser.Math.Between(0, COLS - 1);
        const side = Phaser.Math.Between(0, 3); // 0 left, 1 right, 2 top, 3 bottom
        // The player's own garage is not one of these doors.
        if (c === HOME_C && r === HOME_R) continue;
        const key = `${c}:${r}:${side}`;
        if (used.has(key)) continue;
        used.add(key);
        this.garages.push(this.addGarage(c, r, side));
        break;
      }
    }
  }

  // One door on one side of one block, drawn against the building it belongs
  // to, with the label that says whether it can hide the car again. The door
  // sits a third of the way along the face, so it is never in the gap between
  // two buildings sharing a block.
  addGarage(c, r, side) {
    const x0 = c * (BLOCK + ROAD) + ROAD;
    const y0 = r * (BLOCK + ROAD) + ROAD;
    const across = 66; // how wide the door is along the face
    const deep = 18; // how far it sits into the building
    const along = BLOCK * 0.32; // where along the face it stands

    const vertical = side === 0 || side === 1; // on a left or right face
    let doorX = x0 + along;
    let doorY = y0 + along;
    let outX = 0;
    let outY = 0;
    if (vertical) {
      doorX = side === 0 ? x0 + 10 : x0 + BLOCK - 10;
      outX = side === 0 ? -1 : 1;
    } else {
      doorY = side === 2 ? y0 + 10 : y0 + BLOCK - 10;
      outY = side === 2 ? -1 : 1;
    }

    const door = this.add
      .rectangle(doorX, doorY, vertical ? deep : across, vertical ? across : deep, 0x3a2f52)
      .setDepth(2);
    door.setStrokeStyle(3, 0xffd23f, 0.9);

    // The slats of a roller shutter, across the door.
    const slats = this.add.graphics().setDepth(3);
    slats.lineStyle(2, 0x0b0d17, 0.75);
    for (let k = -2; k <= 2; k++) {
      if (vertical) {
        slats.lineBetween(
          doorX - deep / 2 + 3,
          doorY + k * 12,
          doorX + deep / 2 - 3,
          doorY + k * 12
        );
      } else {
        slats.lineBetween(
          doorX + k * 12,
          doorY - deep / 2 + 3,
          doorX + k * 12,
          doorY + deep / 2 - 3
        );
      }
    }

    // The label stands out in the street, in front of the door.
    const label = this.add
      .text(doorX + outX * (deep / 2 + 20), doorY + outY * (deep / 2 + 20), 'READY', {
        fontFamily: FONT,
        fontSize: '12px',
        fontStyle: '700',
        color: '#7cff6b'
      })
      .setOrigin(0.5)
      .setDepth(21);

    return {
      door,
      label,
      shown: 'READY', // the label as it is drawn right now
      open: true, // whether the door is drawn ready
      readyAt: 0, // ms of driving before the door is ready again
      trigger: {
        x: doorX + outX * (deep / 2 + 6),
        y: doorY + outY * (deep / 2 + 6),
        w: vertical ? 30 : across,
        h: vertical ? across : 30
      }
    };
  }

  // Driving into a ready door hides the car. The car's box is 36 by 20, so its
  // middle only has to be within half the zone plus half the car of the door.
  checkGarages() {
    for (const gar of this.garages) {
      if (this.elapsed < gar.readyAt) continue;
      const t = gar.trigger;
      if (
        Math.abs(this.player.x - t.x) <= t.w / 2 + 18 &&
        Math.abs(this.player.y - t.y) <= t.h / 2 + 10
      ) {
        this.enterGarage(gar);
        return;
      }
    }
  }

  // The car goes in: out of sight and out of the police's reach for a moment,
  // and that door is shut to it for a while after it opens again.
  enterGarage(gar) {
    this.hidden = true;
    this.hiddenBy = gar;
    this.hiddenUntil = this.elapsed + GARAGE_HIDE_MS;
    gar.readyAt = this.elapsed + GARAGE_HIDE_MS + GARAGE_COOLDOWN_MS;

    this.player.setVelocity(0, 0);
    this.player.setVisible(false);
    this.player.body.enable = false; // nothing can catch or hit a car in the dark
    this.resetStick();
    this.releaseBoost();
    // In the dark behind the door there is time for some of the damage to be put
    // right before the car comes back out.
    this.damage = Math.min(1, this.damage + GARAGE_REPAIR);
    // The figure on foot gets some of it back too: the bar on the screen is
    // whichever of the two is in hand.
    this.footHealth = Math.min(1, this.footHealth + GARAGE_REPAIR);
    haptic('garageIn');
  }

  // The car comes back out, the police lose a star, and any car standing on the
  // door is thrown clear rather than catching it on the spot.
  leaveGarage() {
    this.hidden = false;
    this.hiddenBy = null;
    this.player.setVisible(true);
    this.player.body.enable = true;
    this.player.body.reset(this.player.x, this.player.y);

    if (this.wanted > 0) {
      this.wanted -= 1;
      this.updateWanted();
      // Without this the next car is called out on the very next frame and the
      // star this door just took away is handed straight back.
      this.nextWanted = this.elapsed + WANTED_EVERY_MS;
    }

    this.policeGroup.getChildren().forEach((car) => {
      const d = Phaser.Math.Distance.Between(car.x, car.y, this.player.x, this.player.y);
      if (d > 130) return;
      const a = Phaser.Math.Angle.Between(this.player.x, this.player.y, car.x, car.y);
      car.setVelocity(Math.cos(a) * 280, Math.sin(a) * 280);
      car.evade = 1.4;
    });

    haptic('garageOut');
  }

  // Each door says where it stands: READY, HIDDEN while the car is inside it,
  // and otherwise the seconds left before it is ready again.
  updateGarages() {
    if (!this.garages) return;
    this.garages.forEach((gar) => {
      let text = 'READY';
      let color = '#7cff6b';
      let ready = true;

      if (this.hiddenBy === gar) {
        text = 'HIDDEN';
        color = '#00e5ff';
        ready = false;
      } else if (this.elapsed < gar.readyAt) {
        text = `${Math.ceil((gar.readyAt - this.elapsed) / 1000)}s`;
        color = '#9aa0ad';
        ready = false;
      }

      if (gar.shown !== text) {
        gar.shown = text;
        gar.label.setText(text).setColor(color);
      }
      if (gar.open !== ready) {
        gar.open = ready;
        gar.door.setStrokeStyle(3, ready ? 0xffd23f : 0x6a5f86, ready ? 0.9 : 0.7);
      }
    });
  }

  // ---- The bank ----------------------------------------------------------

  // Where a door on one face of a block sits, given the block's top-left corner.
  doorSpot(x0, y0, block, side) {
    const vertical = side === 0 || side === 1;
    let doorX = x0 + block * 0.3;
    let doorY = y0 + block * 0.3;
    let outX = 0;
    let outY = 0;
    if (vertical) {
      doorX = side === 0 ? x0 + 10 : x0 + block - 10;
      outX = side === 0 ? -1 : 1;
    } else {
      doorY = side === 2 ? y0 + 10 : y0 + block - 10;
      outY = side === 2 ? -1 : 1;
    }
    return { doorX, doorY, outX, outY, vertical };
  }

  // One block is the bank: a vault door onto the street, with a gold dial sign
  // on the wall beside it. Stopping beside that door is the whole job.
  createBank() {
    // Any block but the empty ones at the railway, and a face no garage door is
    // already standing on, so the two signs never end up on top of each other.
    let spot = null;
    for (let tries = 0; tries < 16; tries += 1) {
      const c = Phaser.Math.Between(2, COLS - 1);
      const r = Phaser.Math.Between(2, COLS - 1);
      const side = Phaser.Math.Between(0, 3); // 0 left, 1 right, 2 top, 3 bottom
      const x0 = c * (BLOCK + ROAD) + ROAD;
      const y0 = r * (BLOCK + ROAD) + ROAD;
      const door = this.doorSpot(x0, y0, BLOCK, side);
      spot = { x0, y0, side, door };

      const clash = this.garages.some(
        (gar) => Phaser.Math.Distance.Between(gar.door.x, gar.door.y, door.doorX, door.doorY) < 150
      );
      if (!clash && !this.atHomeGarage(c, r)) break;
    }

    this.bankGfx = this.add.graphics().setDepth(6);
    // One line of text the bank being worked speaks through: the seconds left
    // while it fills, or what the door is waiting for while it does not.
    this.bankHint = this.add
      .text(0, 0, '', {
        fontFamily: FONT,
        fontSize: '16px',
        fontStyle: '700',
        color: '#ffd23f'
      })
      .setOrigin(0.5)
      .setDepth(21)
      .setAlpha(0);
    this.bank = this.addBank(spot.x0, spot.y0, BLOCK, spot.side);
    this.banks = [this.bank];
  }

  // The far side has a bank of its own, on its own grid.
  createFarBank() {
    const c = Phaser.Math.Between(0, FAR_COLS - 1);
    const r = Phaser.Math.Between(0, FAR_COLS - 1);
    const x0 = FAR_X + c * (FAR_BLOCK + FAR_ROAD) + FAR_ROAD;
    const y0 = r * (FAR_BLOCK + FAR_ROAD) + FAR_ROAD;
    this.farBank = this.addBank(x0, y0, FAR_BLOCK, Phaser.Math.Between(0, 3));
    this.banks.push(this.farBank);
  }

  // The vault door, its sign and the spot the car has to stand on, on one face
  // of one block.
  addBank(x0, y0, block, side) {
    const { doorX, doorY, outX, outY, vertical } = this.doorSpot(x0, y0, block, side);
    const across = 78; // how wide the vault door is along the wall
    const deep = 18;

    // A stepped stone apron and two wall lamps give the bank a distinct
    // silhouette from any of its four street faces.
    const facade = this.add.graphics().setDepth(2);
    const spanRect = (offset, along, width, depth) => {
      const x = doorX + outX * offset + Math.abs(outY) * along;
      const y = doorY + outY * offset + Math.abs(outX) * along;
      const w = vertical ? depth : width;
      const h = vertical ? width : depth;
      facade.fillRect(x - w / 2, y - h / 2, w, h);
    };
    this.add
      .image(doorX + outX * 24, doorY + outY * 24, 'street-pool')
      .setDisplaySize(vertical ? 92 : 150, vertical ? 150 : 92)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(-10);
    facade.fillStyle(0x181923, 1);
    spanRect(9, 0, 110, 36);
    facade.fillStyle(0x6c5241, 1);
    spanRect(10, 0, 102, 27);
    facade.fillStyle(0x392e2b, 1);
    spanRect(14, 0, 96, 20);
    facade.fillStyle(0xb88654, 1);
    spanRect(22, 0, 94, 2);
    facade.fillStyle(0xffdfa9, 1);
    spanRect(2, -46, 6, 12);
    spanRect(2, 46, 6, 12);

    // The vault door: dark steel in a gold frame.
    const door = this.add
      .rectangle(doorX, doorY, vertical ? deep : across, vertical ? across : deep, 0x29263a)
      .setDepth(2);
    door.setStrokeStyle(3, 0xd8a564, 0.95);

    // The sign on the wall beside it: a vault dial with the name under it.
    const sx = vertical ? (side === 0 ? x0 + 30 : x0 + block - 30) : doorX + across / 2 + 30;
    const sy = vertical ? doorY + across / 2 + 30 : side === 2 ? y0 + 30 : y0 + block - 30;

    const sign = this.add.graphics().setDepth(20);
    sign.lineStyle(3, 0xffd23f, 0.95);
    sign.strokeCircle(sx, sy, 10);
    sign.lineStyle(2, 0xffd23f, 0.9);
    for (let k = 0; k < 3; k += 1) {
      const a = (Math.PI * 2 * k) / 3 - Math.PI / 2;
      sign.lineBetween(
        sx + Math.cos(a) * 10,
        sy + Math.sin(a) * 10,
        sx + Math.cos(a) * 15,
        sy + Math.sin(a) * 15
      );
    }
    sign.fillStyle(0xffd23f, 1);
    sign.fillCircle(sx, sy, 3.5);

    const label = this.add
      .text(sx, sy + 19, 'BANK', {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '700',
        color: '#ffd23f'
      })
      .setOrigin(0.5)
      .setDepth(21);

    // Where the car has to stand: on the street, just outside the door.
    return {
      at: { x: doorX + outX * (deep / 2 + 18), y: doorY + outY * (deep / 2 + 18) },
      door,
      sign,
      label,
      done: false, // the vault has been emptied
      holding: false,
      holdMs: 0
    };
  }

  // Each bank on the street is worked on its own: the one the car is standing at
  // is the one that fills.
  updateBank(dt) {
    const g = this.bankGfx;
    if (!this.banks || !g) return;

    g.clear();
    if (this.hidden) return;
    for (const bank of this.banks) this.updateOneBank(bank, g, dt);
  }

  // Standing still beside a door is the job: the ring on the road fills while the
  // car is there, and pulling away empties it again. The moment a hold starts the
  // alarm is up and every car in the city turns out.
  updateOneBank(bank, g, dt) {
    const at = bank.at;
    const p = this.player;
    const near = Phaser.Math.Distance.Between(p.x, p.y, at.x, at.y);

    // The mark on the road, once the car is close enough to see it.
    if (!bank.done && near <= BANK_SHOW) {
      g.lineStyle(3, 0xffd23f, 0.3);
      g.strokeCircle(at.x, at.y, BANK_RING);
    }

    if (bank.done) {
      bank.holding = false;
      bank.holdMs = 0;
      return;
    }

    // The hold only needs the car to settle by the door: anything short of
    // driving off counts as standing there, so a car easing to a stop — or one
    // creeping on a thumb that never quite leaves the stick — is still working
    // the vault. Only a car genuinely driven away loses it.
    const v = p.body.velocity;
    const speed = Math.hypot(v.x, v.y);
    if (this.onFoot || near > BANK_RANGE) {
      bank.holding = false;
      bank.holdMs = 0;
      bank.stillMs = 0;
      if (this.bankHint) this.bankHint.setAlpha(0);
      return;
    }
    if (speed >= BANK_DRIVE_OFF) {
      bank.holding = false;
      bank.holdMs = 0;
      bank.stillMs = 0;
      this.showBankHint(at, 'STOP AT THE DOOR', '#9aa0ad');
      return;
    }
    bank.stillMs = (bank.stillMs || 0) + dt * 1000;
    if (bank.stillMs < BANK_SETTLE_MS) {
      this.showBankHint(at, 'STOP AT THE DOOR', '#9aa0ad');
      return;
    }

    if (!bank.holding) {
      bank.holding = true;
      this.callPolice();
      haptic('garageIn');
    }

    bank.holdMs += dt * 1000;
    const t = Math.min(1, bank.holdMs / BANK_HOLD_MS);

    // The ring fills round the clock as the car stands there.
    g.lineStyle(3, 0xffd23f, 0.25);
    g.strokeCircle(at.x, at.y, BANK_RING);
    g.lineStyle(5, 0xffd23f, 0.95);
    g.beginPath();
    g.arc(at.x, at.y, BANK_RING, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2);
    g.strokePath();

    // The seconds left, right by the ring, so the wait is never silent.
    this.showBankHint(
      at,
      String(Math.max(1, Math.ceil((BANK_HOLD_MS - bank.holdMs) / 1000))),
      '#ffd23f'
    );

    if (bank.holdMs >= BANK_HOLD_MS) this.takeBank(bank);
  }

  // One shared line of text by the ring, telling the driver what the door wants.
  showBankHint(at, text, color) {
    const hint = this.bankHint;
    if (!hint) return;
    hint.setText(text).setPosition(at.x, at.y - BANK_RING - 18).setColor(color).setAlpha(1);
  }

  // The alarm: the stars go to the top and the cars come out to match them, with
  // one siren between the lot rather than one each.
  callPolice() {
    if (this.wanted >= MAX_POLICE) return;
    this.wanted = MAX_POLICE;
    this.updateWanted();
    for (let i = 0; i < MAX_POLICE; i += 1) {
      if (this.policeGroup.getChildren().length >= MAX_POLICE) break;
      this.spawnPolice(i > 0);
    }
  }

  // The vault is open: the take goes into the takings, and that bank stays shut
  // for the rest of the run.
  takeBank(bank) {
    bank.done = true;
    bank.holding = false;
    bank.holdMs = 0;
    this.bankGfx.clear();
    if (this.bankHint) this.bankHint.setAlpha(0);
    this.pay(BANK_PAY);

    // The take, spelt out at the door so it is seen arriving.
    const take = this.add
      .text(bank.at.x, bank.at.y - 46, '+$' + BANK_PAY, {
        fontFamily: FONT,
        fontSize: '22px',
        fontStyle: '700',
        color: '#ffd23f'
      })
      .setOrigin(0.5)
      .setDepth(22);
    this.tweens.add({
      targets: take,
      y: take.y - 46,
      alpha: 0,
      duration: 1500,
      ease: 'Cubic.out',
      onComplete: () => take.destroy()
    });

    bank.label.setText('CLEARED').setColor('#9aa0ad');
    bank.sign.setAlpha(0.35);
    bank.door.setStrokeStyle(3, 0x6b7488, 0.7);

    haptic('garageOut');
    playCash();
  }

  // ---- The spray shop ----------------------------------------------------

  // One shop on one block: a door with a paint can on the wall beside it and the
  // price painted under it. Pulling up with any heat buys a respray.
  createSprayShop() {
    // A face no garage door and not the bank door is already standing on, so no
    // two signs ever end up on top of each other.
    let spot = null;
    for (let tries = 0; tries < 16; tries += 1) {
      const c = Phaser.Math.Between(2, COLS - 1);
      const r = Phaser.Math.Between(2, COLS - 1);
      const side = Phaser.Math.Between(0, 3); // 0 left, 1 right, 2 top, 3 bottom
      const x0 = c * (BLOCK + ROAD) + ROAD;
      const y0 = r * (BLOCK + ROAD) + ROAD;
      const door = this.doorSpot(x0, y0, BLOCK, side);
      spot = { x0, y0, side };

      const nearGarage = this.garages.some(
        (gar) => Phaser.Math.Distance.Between(gar.door.x, gar.door.y, door.doorX, door.doorY) < 150
      );
      const atBank =
        this.bank &&
        Phaser.Math.Distance.Between(this.bank.door.x, this.bank.door.y, door.doorX, door.doorY) <
          150;
      if (!nearGarage && !atBank && !this.atHomeGarage(c, r)) break;
    }

    this.spray = this.addSprayShop(spot.x0, spot.y0, BLOCK, spot.side);
    this.sprays = [this.spray];
  }

  // The far side has a shop of its own, on its own grid.
  createFarShop() {
    const c = Phaser.Math.Between(0, FAR_COLS - 1);
    const r = Phaser.Math.Between(0, FAR_COLS - 1);
    const x0 = FAR_X + c * (FAR_BLOCK + FAR_ROAD) + FAR_ROAD;
    const y0 = r * (FAR_BLOCK + FAR_ROAD) + FAR_ROAD;
    this.farShop = this.addSprayShop(x0, y0, FAR_BLOCK, Phaser.Math.Between(0, 3));
    this.sprays.push(this.farShop);
  }

  // The shop door, its paint can and the price, on one face of one block.
  addSprayShop(x0, y0, block, side) {
    const { doorX, doorY, outX, outY, vertical } = this.doorSpot(x0, y0, block, side);
    const across = 78; // how wide the shop door is along the wall
    const deep = 18;

    // The shop door: dark, in a magenta frame.
    const door = this.add
      .rectangle(doorX, doorY, vertical ? deep : across, vertical ? across : deep, 0x1e1a2e)
      .setDepth(2);
    door.setStrokeStyle(3, 0xff2e88, 0.95);

    // The paint can on the wall beside it, with the price painted under it.
    const sx = vertical ? (side === 0 ? x0 + 30 : x0 + block - 30) : doorX + across / 2 + 30;
    const sy = vertical ? doorY + across / 2 + 30 : side === 2 ? y0 + 30 : y0 + block - 30;

    const sign = this.add.graphics().setDepth(20);
    sign.fillStyle(0xff2e88, 1);
    sign.fillRoundedRect(sx - 6, sy - 8, 12, 17, 3); // the can
    sign.fillStyle(0xf2f4f8, 1);
    sign.fillRect(sx - 5, sy - 13, 10, 5); // its lid
    sign.fillRect(sx - 1.5, sy - 16, 3, 3); // the nozzle
    sign.fillStyle(0xf2f4f8, 0.9);
    sign.fillRect(sx - 6, sy - 2, 12, 3); // the label round it

    const price = this.add
      .text(sx, sy + 20, `$${SPRAY_COST}`, {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '700',
        color: '#ff2e88'
      })
      .setOrigin(0.5)
      .setDepth(21);

    // The word on the door itself: OPEN, or the seconds until it is again.
    const label = this.add
      .text(doorX + outX * (deep / 2 + 20), doorY + outY * (deep / 2 + 20), 'OPEN', {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '700',
        color: '#ff2e88'
      })
      .setOrigin(0.5)
      .setDepth(21);

    return {
      at: { x: doorX + outX * (deep / 2 + 18), y: doorY + outY * (deep / 2 + 18) },
      door,
      sign,
      price,
      label,
      shown: 'OPEN',
      open: true,
      readyAt: 0 // ms of driving before it opens again
    };
  }

  // Pulling up to a shop with any heat on the car buys a whole respray: every
  // star goes at once, so nothing new is called out for a while. With nothing to
  // lose it costs nothing and does nothing, so it is never a trap.
  checkSprayShop() {
    if (!this.sprays || this.hidden || this.onFoot) return;
    for (const shop of this.sprays) this.checkOneSpray(shop);
  }

  checkOneSpray(shop) {
    if (this.wanted === 0) return;
    if (this.elapsed < shop.readyAt) return;

    const v = this.player.body.velocity;
    if (Math.hypot(v.x, v.y) >= SPRAY_SLOW) return;
    if (
      Phaser.Math.Distance.Between(this.player.x, this.player.y, shop.at.x, shop.at.y) > SPRAY_RANGE
    ) {
      return;
    }

    this.cash = Math.max(0, this.cash - SPRAY_COST);
    const before = this.wanted;
    this.wanted = 0;
    this.updateWanted();
    this.heatDown(before);
    // The heat has to stay off for a while, or the next car would be called out
    // on the very next frame and undo the respray.
    this.nextWanted = this.elapsed + WANTED_EVERY_MS;

    shop.readyAt = this.elapsed + SPRAY_SHUT_MS;
    haptic('garageOut');
  }

  // Each shop says where it stands on its door: OPEN, or the seconds until it is.
  updateSprayShop() {
    if (!this.sprays) return;
    for (const shop of this.sprays) this.updateOneSpray(shop);
  }

  updateOneSpray(shop) {
    const open = this.elapsed >= shop.readyAt;
    const text = open ? 'OPEN' : `${Math.ceil((shop.readyAt - this.elapsed) / 1000)}s`;

    if (shop.shown !== text) {
      shop.shown = text;
      shop.label.setText(text).setColor(open ? '#ff2e88' : '#9aa0ad');
    }
    if (shop.open !== open) {
      shop.open = open;
      shop.door.setStrokeStyle(3, open ? 0xff2e88 : 0x6a5f86, open ? 0.95 : 0.7);
    }
  }

  // The police car catches the car and the night ends with it. On foot it runs
  // the figure down instead, which knocks it flat rather than ending the run on
  // the spot.
  busted(player, car) {
    if (this.onFoot) {
      this.knockOnFoot(car.x, car.y, car);
      return;
    }
    this.endRun('Busted', '');
  }

  // Caught by a train on a closed crossing: the run ends where it stands.
  wrecked() {
    this.endRun('Wrecked', 'Hit by the train');
  }

  // Playing → Settlement, whether the police made the catch, the car was wrecked,
  // or the night was won: the settlement card below reads the run out.
  endRun(title, note, won = false) {
    if (this.state !== STATE.PLAYING) return;
    this.state = STATE.SETTLEMENT;
    this.refreshGuideEntries();
    this.physics.pause();
    stopEngine();
    this.resetStick();
    this.releaseBoost();
    this.tyreUntil = 0; // the wheel is not called out on the closed screen
    this.restartAt = this.clock + 800;
    // The night is won, not ended: the takings play instead of the bust, and
    // the street stays where it is rather than being thrown about.
    haptic(won ? 'tick' : 'impact');
    if (won) playCash();
    else playBust();
    stopTune();
    if (!won) this.shakeCamera(300, 0.008);
    this.tweens.killTweensOf(this.heatUpText);
    this.heatUpText.setVisible(false);
    // Nothing is left to scan for once the run is over.
    this.tweens.killTweensOf(this.scannerText);
    this.scannerText.setVisible(false);
    this.tweens.killTweensOf(this.heatText);
    this.heatText.setVisible(false);
    this.clearAlarm();

    // It goes on the sheet of past runs, newest first.
    this.runs.unshift({
      cash: this.cash,
      time: this.elapsed,
      end: note ? `${title} · ${note}` : title,
      combo: this.runStats.combo,
      fastest: this.runStats.fastest,
      fares: this.runStats.fares,
      cars: this.runStats.cars,
      rammed: this.runStats.rammed
    });
    this.runs = this.runs.slice(0, RUNS_KEPT);
    saveRuns(this.runs);

    // The run is over, so the day's challenge gets its answer.
    this.settleChallenge();

    const record = this.recordRun();
    this.setSummary(title, note, record);
    if (record.isNew) this.showRecordToast();
  }

  // The record as it stands, or a note that there is none to beat yet.
  bestLine() {
    if (this.best.cash === 0 && this.best.time === 0) return 'No record yet';
    return `ALL-TIME BEST $${this.best.cash} · ${formatTime(this.best.time)}`;
  }

  // ---- The day's challenge ------------------------------------------------

  // The date as a key, local to the device: midnight here is what turns the
  // challenge over, wherever in the world the phone is.
  todayKey() {
    const day = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
  }

  // The day turning over while the game sits open brings the next challenge,
  // checked lightly every few seconds rather than every frame.
  checkDay() {
    if (this.clock - (this.dayCheckAt || 0) < 4000) return;
    this.dayCheckAt = this.clock;
    const key = this.todayKey();
    if (key === this.today) return;
    this.today = key;
    const saved = loadChallenge();
    this.challengeMet = saved.date === key && Boolean(saved.met);
    this.challenge = dailyChallenge(key, CARS.map((car) => car.name));
    this.paintChallenge();
  }

  // The challenge, one line with its checkbox to the left of it, sitting
  // between the record line and the three car cards on the start screen.
  paintChallenge() {
    if (!this.challenge || !this.challengeText) return;
    const w = this.scale.gameSize.width;
    const y = Math.min(this.viewH / 2 + 92, this.viewH - 110);
    this.challengeText
      .setText(this.challenge.text)
      .setPosition(w / 2 + 12, y)
      .setColor(this.challengeMet ? '#ffd23f' : '#9aa0ad');

    const g = this.challengeGfx;
    g.clear();
    const box = 15;
    const bx = w / 2 + 12 - this.challengeText.width / 2 - 8 - box;
    const by = y - box / 2;
    if (this.challengeMet) {
      g.fillStyle(0xffd23f, 0.95);
      g.fillRoundedRect(bx, by, box, box, 4);
      g.lineStyle(2, 0x151a26, 1);
      g.lineBetween(bx + 3.5, by + box * 0.55, bx + box * 0.4, by + box - 4);
      g.lineBetween(bx + box * 0.4, by + box - 4, bx + box - 3.5, by + 3.5);
    } else {
      g.lineStyle(1.5, 0x9aa0ad, 0.9);
      g.strokeRoundedRect(bx, by, box, box, 4);
    }
  }

  // A run that is over gets its answer: the takings answer a cash target, and
  // a time target asks for the run to have set out in the car it names. One
  // tick a day, kept with the date, and the next challenge waits until midnight.
  settleChallenge() {
    const ch = this.challenge;
    if (!ch || this.challengeMet) return;
    const won =
      ch.kind === 'cash'
        ? this.cash >= ch.amount
        : this.elapsed >= ch.seconds * 1000 && this.runCarIndex === ch.carIndex;
    if (!won) return;
    this.challengeMet = true;
    saveChallenge({ date: this.today, met: true });
  }

  // Folds this run into the record and says whether it set one, so the end card
  // shows the best so far and marks the numbers that beat it.
  recordRun() {
    const stats = this.runStats;
    // The bests the highlights are measured against come off the sheet of past
    // runs. This run is its newest row, so it is the one left out of the reading.
    const past = this.runs.slice(1);
    const bestOf = (key) => past.reduce((most, run) => Math.max(most, run[key] || 0), 0);
    const pastFastest = bestOf('fastest');

    const beat = {
      cash: this.cash > this.best.cash,
      time: this.elapsed > this.best.time,
      combo: stats.combo > bestOf('combo'),
      fastest: stats.fastest > 0 && (pastFastest === 0 || stats.fastest < pastFastest),
      fares: stats.fares > bestOf('fares'),
      cars: stats.cars > bestOf('cars'),
      rammed: stats.rammed > bestOf('rammed')
    };

    if (beat.cash) this.best.cash = this.cash;
    if (beat.time) this.best.time = this.elapsed;
    if (beat.combo) this.best.combo = stats.combo;
    if (beat.fares) this.best.fares = stats.fares;
    if (beat.cars) this.best.cars = stats.cars;
    if (beat.rammed) this.best.rammed = stats.rammed;
    if (beat.cash || beat.time || beat.combo || beat.fares || beat.cars || beat.rammed) {
      saveBest(this.best);
    }

    let mark = '';
    if (beat.cash && beat.time) mark = 'New record! ';
    else if (beat.cash) mark = 'New best cash! ';
    else if (beat.time) mark = 'New best time! ';

    return {
      text: `${mark}ALL-TIME BEST $${this.best.cash} · ${formatTime(this.best.time)}`,
      isNew: beat.cash || beat.time,
      marks: {
        combo: beat.combo,
        fastest: beat.fastest,
        fares: beat.fares,
        cars: beat.cars,
        rammed: beat.rammed
      }
    };
  }

  // Ready → Playing: the start screen goes and the night begins.
  start() {
    this.state = STATE.PLAYING;
    this.refreshGuideEntries();
    this.clearOverlay();
    this.hideRecordToast();
    this.drawControls();
    startTune();
    startEngine();
    // The first night opens with the one thing to do.
    if (this.tutorNeeded) this.tutorSay('FOLLOW THE GREEN ARROW · STOP ON THE GREEN RING');
    // The car a run sets out in is the one a named-car challenge is judged on.
    this.runCarIndex = this.carIndex;
  }

  // Playing ⇄ Paused, and nothing else: a tap or key on the start screen or the
  // end card never pauses a run that is not being driven.
  togglePause() {
    if (this.guideOpen) return;
    if (this.state === STATE.PLAYING) {
      this.state = STATE.PAUSED;
      this.physics.pause();
      this.resetStick();
      this.releaseBoost();
      stopTune();
      stopEngine();
      this.setOverlay(
        'Paused',
        this.touchUi ? 'Tap to resume' : 'Press P or Space to resume',
        this.touchUi
          ? 'Stick drives · buttons: boost, fire on foot, horn, door, swap'
          : 'WASD drive · SPACE handbrake · SHIFT boost · E swap / get out · F get out · Q fire on foot · N radio · M mute · R restart'
      );
    } else if (this.state === STATE.PAUSED) {
      this.resume();
    }
    this.refreshGuideEntries();
  }

  // Paused → Playing.
  resume() {
    this.state = STATE.PLAYING;
    this.refreshGuideEntries();
    this.physics.resume();
    this.clearOverlay();
    this.drawControls();
    startTune();
    startEngine();
  }

  // ---- Motion -------------------------------------------------------------

  // The pause screen's one setting: turned on, the camera no longer throws the
  // street about on a hit and the searchlight is held still rather than swept.
  toggleReduceMotion() {
    this.reduceMotion = !this.reduceMotion;
    saveReduceMotion(this.reduceMotion);
    haptic('tick');
    this.paintMotion();
  }

  // A tap on the motion line itself. It is only ever read off the pause screen.
  inMotionLine(pointer) {
    const r = this.motionRect;
    if (!r || !this.motionText || !this.motionText.visible) return false;
    return (
      pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h
    );
  }

  // A tap on the restart line itself, read only while the pause screen is up.
  inRestartLine(pointer) {
    const r = this.restartRect;
    if (!r || !this.restartText || !this.restartText.visible) return false;
    return (
      pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h
    );
  }

  // Paused → Loading: the scene is built again from the top and comes back in
  // play, on the same car, where any other run would begin.
  restartRun() {
    if (this.state !== STATE.PAUSED) return;
    haptic('tick');
    this.scene.restart({ play: true });
  }

  // A hit on the camera, halved when motion is turned down: the thump still
  // says something happened without throwing the whole street about.
  shakeCamera(duration, intensity) {
    this.cameras.main.shake(duration, this.reduceMotion ? intensity * 0.5 : intensity);
  }

  // Space, Enter or a tap moves on from the start, pause and settlement screens.
  confirm() {
    if (this.guideOpen) return;
    if (this.state === STATE.READY) this.start();
    else if (this.state === STATE.PAUSED) this.resume();
    else if (this.state === STATE.SETTLEMENT) this.tryRestart();
  }

  // Settlement → Loading: the scene is built again from the top, and a run
  // confirmed from the end card goes straight back into the night.
  tryRestart() {
    if (this.clock >= this.restartAt) this.scene.restart({ play: true });
  }

  // ---- Input -------------------------------------------------------------

  handleKeys() {
    const pressed = Phaser.Input.Keyboard.JustDown;
    // The how-to-play sheet is the top screen: Escape closes it, 1/2 or the
    // arrows switch pages, and Space/Enter must not start or resume the run
    // underneath. Everything else is left unread while it is up.
    if (this.guideOpen) {
      if (pressed(this.keys.ESC)) this.closeGuide();
      else if (pressed(this.keys.ONE)) this.setGuidePage(0);
      else if (pressed(this.keys.TWO)) this.setGuidePage(1);
      else if (pressed(this.cursors.left)) this.setGuidePage(0);
      else if (pressed(this.cursors.right)) this.setGuidePage(1);
      return;
    }
    // The perk choice is its own screen: 1, 2 or 3 takes a card, and nothing
    // else is read while it is up.
    if (this.perkOpen) {
      if (pressed(this.keys.ONE)) this.pickPerk(0);
      else if (pressed(this.keys.TWO)) this.pickPerk(1);
      else if (pressed(this.keys.THREE)) this.pickPerk(2);
      return;
    }
    // The sheet of past runs is its own screen: Escape closes it, and nothing
    // else is read while it is up.
    if (this.runsOpen) {
      if (pressed(this.keys.ESC)) {
        if (this.clearAsk) this.cancelClear();
        else this.closeRuns();
      }
      return;
    }
    if (pressed(this.keys.P) || pressed(this.keys.ESC)) this.togglePause();
    // H turns motion down, on the pause screen only: in a run it is the horn.
    if (this.state === STATE.PAUSED && pressed(this.keys.H)) this.toggleReduceMotion();
    if (pressed(this.keys.M)) this.toggleMute();
    if (pressed(this.keys.N)) this.cycleStation();
    if (pressed(this.keys.E)) {
      // E takes a car beside one; with no car in reach it is the door, so a
      // driver who brakes and presses E expecting to step out steps out.
      if (this.state === STATE.PLAYING && !this.hidden && !this.onFoot && !this.jackTarget()) {
        this.toggleOnFoot();
      } else {
        this.swapCar();
      }
    }
    if (pressed(this.keys.F)) this.toggleOnFoot();
    // On foot the Space key fires and Q reloads; nothing fires from the seat.
    if (this.state === STATE.PLAYING && this.onFoot) {
      if (pressed(this.keys.SPACE)) this.fireShot();
      if (pressed(this.keys.Q)) this.reload();
    }
    if (pressed(this.keys.SPACE) || pressed(this.keys.ENTER)) this.confirm();
    if (pressed(this.keys.R) && this.state === STATE.SETTLEMENT) this.tryRestart();
    // R on the pause screen starts the run over rather than resuming it.
    if (pressed(this.keys.R) && this.state === STATE.PAUSED) this.restartRun();

    // On the start and settlement screens the arrows pick a car instead of steering.
    if (this.state === STATE.READY || this.state === STATE.SETTLEMENT) {
      if (pressed(this.cursors.left) || pressed(this.wasd.A)) this.cycleCar(-1);
      if (pressed(this.cursors.right) || pressed(this.wasd.D)) this.cycleCar(1);
    }
  }

  onDown(pointer) {
    // The how-to-play sheet is the top screen: only its own close, tab and
    // page controls are read. A tap on the blank sheet deliberately does
    // nothing; it must not fall through to the start/resume confirm below.
    if (this.guideOpen) {
      this.onGuideTap(pointer);
      return;
    }
    // The perk choice is its own screen: a tap on a card takes it, and the
    // street stays frozen until one is taken.
    if (this.perkOpen) {
      const i = this.perkRects
        ? this.perkRects.findIndex(
            (r) =>
              pointer.x >= r.x &&
              pointer.x <= r.x + r.w &&
              pointer.y >= r.y &&
              pointer.y <= r.y + r.h
          )
        : -1;
      if (i >= 0) this.pickPerk(i);
      return;
    }
    // The sheet of past runs is its own screen: any tap closes it, and nothing
    // else is read while it is up.
    if (this.runsOpen) {
      // While the sheet is asking about clearing, the tick goes through with it
      // and anything else backs out and leaves the runs where they are.
      if (this.clearAsk) {
        if (this.isClearTick(pointer)) this.clearRuns();
        else this.cancelClear();
        return;
      }
      this.closeRuns();
      return;
    }
    // The how-to-play button on the start screen opens its sheet and nothing
    // else: the tap must not reach the confirm at the bottom of this handler.
    if (this.state === STATE.READY && this.isHowButton(pointer)) {
      this.openGuide('start');
      return;
    }
    if (this.isPauseButton(pointer)) {
      this.togglePause();
      return;
    }
    if (this.isMuteButton(pointer)) {
      this.toggleMute();
      return;
    }
    if (this.isRadioButton(pointer)) {
      this.cycleStation();
      return;
    }
    if (this.homeOpen && this.tapHomeCar(pointer)) return;
    if (this.state === STATE.READY && this.isBookButton(pointer)) {
      // Held down, the book asks about clearing the sheet; let go of, it simply
      // opens it, which is settled when the finger comes off.
      this.bookHoldAt = this.clock;
      this.bookHoldId = pointer.id;
      return;
    }
    if (
      (this.state === STATE.READY || this.state === STATE.SETTLEMENT) &&
      this.onCarCard(pointer)
    ) {
      return;
    }
    // The pause screen's guide pill opens the sheet and leaves the run paused;
    // it is read before the restart, motion and resume hits underneath it.
    if (this.state === STATE.PAUSED && this.isPauseGuide(pointer)) {
      this.openGuide('pause');
      return;
    }
    // A tap on the restart line starts the run over and leaves the paused one
    // where it stands rather than carrying it on.
    if (this.state === STATE.PAUSED && this.inRestartLine(pointer)) {
      this.restartRun();
      return;
    }
    // A tap on the motion line turns it over and leaves the game paused.
    if (this.state === STATE.PAUSED && this.inMotionLine(pointer)) {
      this.toggleReduceMotion();
      return;
    }
    if (this.state !== STATE.PLAYING) {
      this.confirm();
      return;
    }
    const size = this.scale.gameSize;
    // The door is tried before the boost, so a tap on the edge of the two goes
    // to the door it is drawn on.
    if (this.touchUi && this.inDoorButton(pointer)) {
      this.toggleOnFoot();
      return;
    }
    if (this.touchUi && this.boostBtnId === null && this.inBoostButton(pointer)) {
      // On foot the round button is the fire button.
      if (this.onFoot) {
        this.fireShot();
        return;
      }
      this.boostBtnId = pointer.id;
      this.boostHeld = true;
      this.drawControls();
      return;
    }
    if (this.touchUi && this.inSwapButton(pointer)) {
      this.swapCar();
      return;
    }
    // On foot the horn button is the reload button.
    if (this.touchUi && this.onFoot && this.inHornButton(pointer)) {
      this.reload();
      return;
    }
    if (this.touchUi && this.hornBtnId === null && this.inHornButton(pointer)) {
      this.hornBtnId = pointer.id;
      this.hornHeld = true;
      this.drawControls();
      return;
    }
    if (
      this.touchUi &&
      this.joyId === null &&
      pointer.y > size.height - CONTROL_BAND &&
      pointer.x < size.width * 0.6
    ) {
      this.joyId = pointer.id;
      this.setStick(pointer);
    }
  }

  onMove(pointer) {
    if (pointer.id === this.joyId) this.setStick(pointer);
    // With a mouse, the crosshair follows it over the street.
    if (!this.touchUi && pointer.y < this.viewH) this.pointerAim = true;
    // Dragged off the book before it was a hold: nothing is opened.
    if (pointer.id === this.bookHoldId && !this.isBookButton(pointer)) this.bookHoldId = null;
  }

  onUp(pointer) {
    // A finger leaving the guide sheet is not a run start, a book hold or a
    // driving control. The close path clears any hold it could have inherited.
    if (this.guideOpen) return;
    if (pointer.id === this.joyId) this.resetStick();
    if (pointer.id === this.boostBtnId) this.releaseBoost();
    if (pointer.id === this.hornBtnId) this.releaseHorn();
    // A press on the book that was let go of before it became a hold opens it.
    if (pointer.id === this.bookHoldId) {
      this.bookHoldId = null;
      if (this.state === STATE.READY && !this.runsOpen) this.openRuns();
    }
  }

  inBoostButton(pointer) {
    return (
      Phaser.Math.Distance.Between(pointer.x, pointer.y, this.boostBtn.x, this.boostBtn.y) <=
      BUTTON_RADIUS + 8
    );
  }

  inSwapButton(pointer) {
    return (
      Phaser.Math.Distance.Between(pointer.x, pointer.y, this.swapBtn.x, this.swapBtn.y) <=
      SWAP_RADIUS + 8
    );
  }

  inDoorButton(pointer) {
    return (
      Phaser.Math.Distance.Between(pointer.x, pointer.y, this.doorBtn.x, this.doorBtn.y) <=
      DOOR_RADIUS + 6
    );
  }

  inHornButton(pointer) {
    return (
      Phaser.Math.Distance.Between(pointer.x, pointer.y, this.hornBtn.x, this.hornBtn.y) <=
      HORN_RADIUS + 10
    );
  }

  // A finger leaving the horn stops it, as letting go of H does.
  releaseHorn() {
    this.hornBtnId = null;
    this.hornHeld = false;
    this.drawControls();
  }

  // A finger leaving the button ends the burst, as letting go of Shift does.
  releaseBoost() {
    this.boostBtnId = null;
    this.boostHeld = false;
    this.boosting = false;
    this.drawControls();
  }

  // The three switches down the right edge are 46 pixels apart, so their tap
  // areas (44 across) never touch: no finger lands on the wrong one.
  isPauseButton(pointer) {
    return (
      Math.abs(pointer.x - this.pauseBtn.x) < 22 &&
      Math.abs(pointer.y - this.pauseBtn.y) < 22
    );
  }

  isMuteButton(pointer) {
    return (
      Math.abs(pointer.x - this.muteIcon.x) < 22 &&
      Math.abs(pointer.y - this.muteIcon.y) < 22
    );
  }

  isRadioButton(pointer) {
    return (
      Math.abs(pointer.x - this.radioIcon.x) < 22 &&
      Math.abs(pointer.y - this.radioIcon.y) < 22
    );
  }

  // The dial on the stereo: round to the next station, from the top of its loop,
  // with the name of it on screen for a moment so the change is seen as well as
  // heard. The station outlives the run, so the next car starts on the same one.
  cycleStation() {
    this.station = (this.station + 1) % STATION_COUNT;
    setStation(this.station);
    saveStation(this.station);
    this.showStation();
  }

  showStation() {
    this.radioText.setText(stationName(this.station)).setVisible(true).setAlpha(1);
    this.tweens.killTweensOf(this.radioText);
    this.tweens.add({
      targets: this.radioText,
      alpha: 0,
      delay: 2200,
      duration: 1200,
      onComplete: () => this.radioText.setVisible(false)
    });
  }

  // Muting is the one setting that outlives a run, so the speaker on the HUD and
  // the M key both read and write the same state the synth holds.
  toggleMute() {
    setAudioMuted(!isAudioMuted());
    this.paintMuteIcon();
  }

  paintMuteIcon() {
    const off = isAudioMuted();
    this.muteIcon.setTexture(off ? 'icon-volume-x' : 'icon-volume-2');
    this.muteIcon.setTint(off ? 0x9aa0ad : 0xf2f4f8);
  }

  setStick(pointer) {
    const dx = pointer.x - this.stickBase.x;
    const dy = pointer.y - this.stickBase.y;
    const len = Math.hypot(dx, dy);
    const k = len > STICK_RADIUS ? STICK_RADIUS / len : 1;
    this.joyKnob = { x: dx * k, y: dy * k };
    const mag = Math.min(len, STICK_RADIUS) / STICK_RADIUS;
    this.joyVec = mag < 0.15
      ? { x: 0, y: 0 }
      : { x: this.joyKnob.x / STICK_RADIUS, y: this.joyKnob.y / STICK_RADIUS };
    this.drawControls();
  }

  resetStick() {
    this.joyId = null;
    this.joyVec = { x: 0, y: 0 };
    this.joyKnob = { x: 0, y: 0 };
    this.drawControls();
  }

  // Keeps the player centred on the playfield, with smooth velocity look-ahead
  // so high-speed driving opens up the road ahead without scaling the HUD. The
  // lead itself is eased, so a sudden change of speed (a shunt, a swap) shifts
  // the view over a few frames instead of jumping it.
  followPlayer(dt, snap) {
    const cam = this.cameras.main;
    const size = this.scale.gameSize;
    const k = snap ? 1 : 1 - Math.pow(0.001, dt);
    let wantX = 0;
    let wantY = 0;
    if (!snap && !this.reduceMotion && this.player.body && !this.onFoot) {
      const lead = this.boosting ? 0.22 : 0.14;
      wantX = Phaser.Math.Clamp(this.player.body.velocity.x * lead, -84, 84);
      wantY = Phaser.Math.Clamp(this.player.body.velocity.y * lead, -64, 64);
    }
    const ease = Math.min(1, dt * 5);
    this.leadX = Phaser.Math.Linear(this.leadX || 0, wantX, ease);
    this.leadY = Phaser.Math.Linear(this.leadY || 0, wantY, ease);
    const tx = this.player.x + this.leadX - size.width / 2;
    const ty = this.player.y + this.leadY - this.viewH / 2;
    cam.scrollX = Phaser.Math.Linear(cam.scrollX, tx, k);
    cam.scrollY = Phaser.Math.Linear(cam.scrollY, ty, k);
  }

  // ---- Layout and HUD ---------------------------------------------------

  buildHud() {
    const style = { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: '#ffb43c' };

    this.bandGfx = this.add.graphics().setScrollFactor(0).setDepth(50);
    this.overlayGfx = this.add.graphics().setScrollFactor(0).setDepth(90).setVisible(false);

    // The mini-map: the city is drawn once into the base, the cars and the cash
    // onto it every frame.
    this.mapBaseGfx = this.add.graphics().setScrollFactor(0).setDepth(58);
    this.mapDotsGfx = this.add.graphics().setScrollFactor(0).setDepth(59);

    this.cashIcon = this.add
      .image(18, HUD_TOP + 16, 'icon-banknote')
      .setDisplaySize(20, 20)
      .setTint(0xffb43c)
      .setScrollFactor(0)
      .setDepth(100);
    this.cashText = this.add.text(18, HUD_TOP + 2, '$0', style).setScrollFactor(0).setDepth(100);
    // The drift tag: cyan, beside the takings, lit only while a slide is held.
    this.driftText = this.add
      .text(0, 0, 'DRIFT', { fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: '#00e5ff' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);
    // The money flash: every credit and cost is named for a moment, so the
    // numbers moving on the left are never a mystery.
    this.gainText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: '#7cff6b' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);
    // The hurt flash: what took the bite out of the health row.
    this.hurtText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#ff6f61' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);
    // The numbers on the two rows: health as a percent, heat as cars out of six.
    this.healthNum = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '10px', fontStyle: '700', color: '#f2f4f8' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100);
    this.heatNum = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '10px', fontStyle: '700', color: '#9aa0ad' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100);
    // The tutor: one line at a time over the street, for the first night only.
    this.tutorText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '17px', fontStyle: '700', color: '#00e5ff' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(101)
      .setVisible(false);
    // The perk choice: a dark wash over the street, three cards, a title line.
    this.perkGfx = this.add.graphics().setScrollFactor(0).setDepth(120).setVisible(false);
    this.perkTitle = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '17px', fontStyle: '700', color: '#00e5ff' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(121)
      .setVisible(false);
    this.perkIcons = [0, 1, 2].map(() =>
      this.add.image(0, 0, 'icon-zap').setDisplaySize(24, 24).setScrollFactor(0).setDepth(121).setVisible(false)
    );
    this.perkLabels = [0, 1, 2].map(() =>
      this.add
        .text(0, 0, '', { fontFamily: FONT, fontSize: '11px', fontStyle: '700', color: '#f2f4f8' })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(121)
        .setVisible(false)
    );
    this.perkLines = [0, 1, 2].map(() =>
      this.add
        .text(0, 0, '', { fontFamily: FONT, fontSize: '9px', color: '#9aa0ad', align: 'center', wordWrap: { width: 96 } })
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setDepth(121)
        .setVisible(false)
    );
    // The clean-ride tag: green, beside the takings, flashing for two seconds
    // when a fare with no hit on the way pays its bonus.
    this.cleanText = this.add
      .text(0, 0, 'CLEAN RIDE', { fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: '#7cff6b' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);
    // The combo sits beside the takings, wherever their width puts it.
    this.comboText = this.add
      .text(0, 0, '×1', { fontFamily: FONT, fontSize: '16px', fontStyle: '700', color: '#9aa0ad' })
      .setScrollFactor(0)
      .setDepth(100);

    // The debt to Sal under the takings: small grey caps, with the figure beside
    // them in amber, the number the whole night is about.
    this.debtLabel = this.add
      .text(18, HUD_TOP + 38, 'OWED TO SAL', {
        fontFamily: FONT,
        fontSize: '12px',
        fontStyle: '700',
        color: '#9aa0ad'
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100);
    this.debtText = this.add
      .text(0, HUD_TOP + 38, `$${SAL_DEBT}`, {
        fontFamily: FONT,
        fontSize: '13px',
        fontStyle: '700',
        color: '#ffb43c'
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100);

    // The two rows under the nitro tank, labelled the way they read at a glance:
    // the condition of the car, and the heat of the chase as one segment for
    // every car the police can put out on the street.
    this.healthLabel = this.add
      .text(18, HUD_TOP + 76, 'HEALTH', {
        fontFamily: FONT,
        fontSize: '10px',
        fontStyle: '700',
        color: '#9aa0ad'
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100);
    this.heatLabel = this.add
      .text(18, HUD_TOP + 92, 'HEAT', {
        fontFamily: FONT,
        fontSize: '10px',
        fontStyle: '700',
        color: '#9aa0ad'
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100);
    this.heatGfx = this.add.graphics().setScrollFactor(0).setDepth(100);

    // The heat coming up: an orange line over the street for a moment, so the
    // chase is seen rising as well as read off the row.
    this.heatUpText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: '#ff7a2e' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    // The scanner under the stars: one amber line, and only ever about something
    // that is actually out on the street.
    this.scannerText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: '#ffb020' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    // The line that says the chase is easing off: grey, a little under the stars
    // and the scanner, and only ever for a star that has come off.
    this.heatText = this.add
      .text(0, 0, 'HEAT DOWN', { fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: '#9aa0ad' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    // The cut through the tunnel: a black panel with the mouth of it drawn on,
    // and the name of the side the car has come out on.
    this.cutGfx = this.add.graphics().setScrollFactor(0).setDepth(104).setVisible(false);
    this.cutTitle = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: '#f2f4f8' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(105)
      .setVisible(false);
    this.cutLine = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '14px', fontStyle: '500', color: '#9aa0ad' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(105)
      .setVisible(false);

    // The mirror along the top edge: the strip is drawn once here and filled in
    // every frame with whatever is behind the car.
    this.mirrorGfx = this.add.graphics().setScrollFactor(0).setDepth(96);

    this.pauseBtn = this.add
      .image(0, 0, 'icon-pause')
      .setDisplaySize(28, 28)
      .setTint(0xf2f4f8)
      .setScrollFactor(0)
      .setDepth(100);

    // The mute switch: a speaker under the pause button, on every screen.
    this.muteIcon = this.add
      .image(0, 0, 'icon-volume-2')
      .setDisplaySize(26, 26)
      .setScrollFactor(0)
      .setDepth(100);
    this.paintMuteIcon();

    // The dial: the station the stereo is tuned to, beside the speaker, with the
    // name of it beside the icon for a moment whenever it is turned.
    this.radioIcon = this.add
      .image(0, 0, 'icon-radio')
      .setDisplaySize(26, 26)
      .setTint(0xf2f4f8)
      .setScrollFactor(0)
      .setDepth(100);
    this.radioText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: '#a8d8ff' })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    // Weather: a dark wash over the street, the rain falling over it, and the
    // word that says a shower has started.
    this.rainDarkGfx = this.add.graphics().setScrollFactor(0).setDepth(40);
    this.rainGfx = this.add.graphics().setScrollFactor(0).setDepth(42);
    this.nightGfx = this.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(41)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.rainIcon = this.add
      .image(0, 0, 'icon-cloud-rain')
      .setDisplaySize(20, 20)
      .setTint(0xa8d8ff)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);
    this.rainText = this.add
      .text(0, 0, 'RAIN', { fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: '#a8d8ff' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    this.stickGfx = this.add.graphics().setScrollFactor(0).setDepth(95);
    this.boostGfx = this.add.graphics().setScrollFactor(0).setDepth(100);
    this.damageGfx = this.add.graphics().setScrollFactor(0).setDepth(100);

    // A glyph at the head of each of the two bars, so it is clear at a glance
    // which is the nitro and which is the car's condition.
    this.nitroTag = this.add
      .image(0, 0, 'icon-zap')
      .setDisplaySize(15, 15)
      .setTint(0x00e5ff)
      .setScrollFactor(0)
      .setDepth(100);

    // The line at the bottom of the screen that says what the job is: a pale box
    // over the street, an amber kicker and the job under it.
    this.promptGfx = this.add.graphics().setScrollFactor(0).setDepth(98).setVisible(false);
    this.promptKicker = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '11px', fontStyle: '700', color: '#ffb43c' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);
    this.promptLine = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: '#f2f4f8' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    // How far the job is from the car, right under the map, in amber caps.
    this.gpsText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#ffb43c' })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    // The chevron that floats on the street ahead of the car, turned to point at
    // the job with the metres under it: the map's reading, out where the eye is.
    this.jobGfx = this.add.graphics().setDepth(6);
    this.jobMeters = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '11px', fontStyle: '700', color: '#ffe08a' })
      .setOrigin(0.5)
      .setDepth(7)
      .setVisible(false);

    // The crosshair on foot, and the rounds left in the magazine under it.
    this.crossGfx = this.add.graphics().setDepth(13).setVisible(false);
    this.ammoText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '12px', fontStyle: '700', color: '#00e5ff' })
      .setOrigin(0.5)
      .setDepth(13)
      .setVisible(false);

    this.boostIcon = this.add
      .image(0, 0, 'icon-zap')
      .setDisplaySize(30, 30)
      .setTint(0x00e5ff)
      .setScrollFactor(0)
      .setDepth(96)
      .setVisible(false);

    this.swapIcon = this.add
      .image(0, 0, 'icon-repeat')
      .setDisplaySize(26, 26)
      .setTint(0x8890a5)
      .setScrollFactor(0)
      .setDepth(96)
      .setVisible(false);

    // The horn button, a small circle in the touch band beside the swap button.
    this.hornIcon = this.add
      .image(0, 0, 'icon-megaphone')
      .setDisplaySize(22, 22)
      .setTint(0x8890a5)
      .setScrollFactor(0)
      .setDepth(96)
      .setVisible(false);

    // The door button in the touch band: out of the car, or back in from beside
    // it, with its word above it.
    this.doorIcon = this.add
      .image(0, 0, 'icon-door-open')
      .setDisplaySize(18, 18)
      .setTint(0x8890a5)
      .setScrollFactor(0)
      .setDepth(96)
      .setVisible(false);
    this.doorCaption = this.add
      .text(0, 0, 'get out', { fontFamily: FONT, fontSize: '10px', fontStyle: '700', color: '#00e5ff' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(96)
      .setVisible(false);

    // A burst tyre is called out under the nitro tank, with the seconds left.
    this.flatText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: '#ff9f2e' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    const big = { fontFamily: FONT, fontSize: '34px', fontStyle: '700', color: '#f2f4f8' };
    const hint = { fontFamily: FONT, fontSize: '18px', fontStyle: '600', color: '#00e5ff' };
    const detail = { fontFamily: FONT, fontSize: '14px', color: '#9aa0ad' };
    this.titleText = this.add.text(0, 0, '', big).setOrigin(0.5).setScrollFactor(0).setDepth(100).setVisible(false);
    this.hintText = this.add.text(0, 0, '', hint).setOrigin(0.5).setScrollFactor(0).setDepth(100).setVisible(false);
    this.detailText = this.add.text(0, 0, '', detail).setOrigin(0.5).setScrollFactor(0).setDepth(100).setVisible(false);

    // One line above the title saying what a run is for, so a player who has
    // never seen the game knows the goal before the first tap.
    this.goalText = this.add
      .text(0, 0, 'Pay Sal the $2,500 · his bag jobs pay the most · dodge the police', {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: '500',
        color: '#9aa0ad'
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    const recordStyle = { fontFamily: FONT, fontSize: '15px', fontStyle: '600', color: '#9aa0ad' };
    this.recordText = this.add.text(0, 0, '', recordStyle).setOrigin(0.5).setScrollFactor(0).setDepth(100).setVisible(false);

    // The day's challenge on the start screen: one line with its checkbox to
    // the left of it, the box filled gold with a tick once the day has been met.
    this.challengeGfx = this.add.graphics().setScrollFactor(0).setDepth(100).setVisible(false);
    this.challengeText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '14px', fontStyle: '600', color: '#9aa0ad' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    // The motion setting is written on the pause screen only, in a pill that
    // reads as a button.
    this.motionGfx = this.add.graphics().setScrollFactor(0).setDepth(99).setVisible(false);
    this.motionText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '15px', fontStyle: '600', color: '#9aa0ad' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    // The restart line belongs to the pause screen too, a step under the resume
    // hint: a tap on it, or R, starts the run over instead of carrying on.
    this.restartText = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '16px', fontStyle: '600', color: '#00e5ff' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    // The last few runs are kept for the sheet the book opens; the book itself is
    // made with that sheet, below.
    this.buildSummary();
    this.buildCarRow();
    this.buildRuns();
    this.buildGuide();

    // The toast for a run that beats the best: a short gold word at the top of
    // the screen, over the end card and under nothing else.
    this.toastGfx = this.add.graphics().setScrollFactor(0).setDepth(102).setVisible(false);
    this.toastText = this.add
      .text(0, 0, 'NEW RECORD', {
        fontFamily: FONT,
        fontSize: '15px',
        fontStyle: '700',
        color: '#ffd23f'
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(103)
      .setVisible(false);

    // The edges of the screen fall away into the dark, so the neon in the
    // middle of the picture carries and the city does not look flat at its rim.
    this.vignette = this.add
      .image(0, 0, 'vignette')
      .setScrollFactor(0)
      .setDepth(50)
      .setAlpha(0.55);

    // The plate the takings and the two bars sit on, drawn once per layout: the
    // top-left of the screen reads as an instrument rather than as numbers
    // dropped on the street.
    this.hudGfx = this.add.graphics().setScrollFactor(0).setDepth(89);
  }

  // The toast sits above the end card, under the rain notice and the stars.
  placeToast() {
    if (!this.toastText) return;
    const w = this.scale.gameSize.width;
    const mid = this.viewH / 2;
    const y = Math.max(HUD_TOP + 74, mid - 117);
    const boxW = 124;
    const boxH = 26;

    this.toastText.setPosition(w / 2, y);
    this.toastGfx.clear();
    this.toastGfx.fillStyle(PALETTE.ground, 0.9);
    this.toastGfx.fillRoundedRect(w / 2 - boxW / 2, y - boxH / 2, boxW, boxH, boxH / 2);
    this.toastGfx.lineStyle(1.5, 0xffd23f, 0.9);
    this.toastGfx.strokeRoundedRect(w / 2 - boxW / 2, y - boxH / 2, boxW, boxH, boxH / 2);
  }

  // Only a run that beats the stored best brings it up, and only when the run
  // has ended: nothing mid-run ever lights it.
  showRecordToast() {
    if (!this.toastText) return;
    this.tweens.killTweensOf([this.toastText, this.toastGfx]);
    this.toastText.setVisible(true).setAlpha(1);
    this.toastGfx.setVisible(true).setAlpha(1);
    haptic('tick');
    this.tweens.add({
      targets: [this.toastText, this.toastGfx],
      alpha: 0,
      delay: 1200,
      duration: 800,
      onComplete: () => {
        this.toastText.setVisible(false);
        this.toastGfx.setVisible(false);
      }
    });
  }

  hideRecordToast() {
    if (!this.toastText) return;
    this.tweens.killTweensOf([this.toastText, this.toastGfx]);
    this.toastText.setVisible(false).setAlpha(1);
    this.toastGfx.setVisible(false).setAlpha(1);
  }

  // ---- The end-of-run card -----------------------------------------------

  // Everything the summary card is made of, built once: it is only filled in when
  // a run ends, so nothing is assembled mid-run.
  buildSummary() {
    this.cardGfx = this.add.graphics().setScrollFactor(0).setDepth(92).setVisible(false);

    const labelStyle = { fontFamily: FONT, fontSize: '15px', fontStyle: '500', color: '#9aa0ad' };
    const valueStyle = { fontFamily: FONT, fontSize: '15px', fontStyle: '700', color: '#f2f4f8' };

    this.sumCash = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: '#7cff6b' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);
    this.sumTime = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '16px', fontStyle: '500', color: '#9aa0ad' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);
    this.sumNote = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '12px', fontStyle: '600', color: '#ff9f2e' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);
    this.sumRecord = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '16px', fontStyle: '600', color: '#9aa0ad' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);
    this.sumAgain = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '16px', fontStyle: '600', color: '#00e5ff' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);

    const rows = [
      { icon: 'flame', label: 'Best combo' },
      { icon: 'zap', label: 'Fastest combo' },
      { icon: 'user', label: 'Taxi fares' },
      { icon: 'car', label: 'Cars taken' },
      { icon: 'siren', label: 'Rammed police' }
    ];
    this.sumRows = rows.map((row) => ({
      icon: this.add
        .image(0, 0, `icon-${row.icon}`)
        .setDisplaySize(14, 14)
        .setTint(0x00e5ff)
        .setScrollFactor(0)
        .setDepth(100)
        .setVisible(false),
      label: this.add
        .text(0, 0, row.label, labelStyle)
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(100)
        .setVisible(false),
      value: this.add
        .text(0, 0, '', valueStyle)
        .setOrigin(1, 0.5)
        .setScrollFactor(0)
        .setDepth(100)
        .setVisible(false),
      beat: false // this row beat the best of the sheet of past runs
    }));
  }

  // The card for the run that has just ended: what it made, how long it lasted,
  // the four things it did, the record under them, and the cars to take next.
  setSummary(title, note, record) {
    this.overlayGfx.setVisible(true);
    this.titleText.setText(title).setVisible(true);
    this.hintText.setVisible(false);
    this.detailText.setVisible(false);
    this.recordText.setVisible(false);

    this.sumCash.setText(`$${this.cash}`).setVisible(true);
    this.sumTime.setText(`survived ${formatTime(this.elapsed)}`).setVisible(true);
    this.sumNote.setText(note).setVisible(Boolean(note));

    const stats = this.runStats;
    const values = [
      `×${stats.combo}`,
      stats.fastest > 0 ? `${(stats.fastest / 1000).toFixed(1)}s` : '—',
      `${stats.fares}`,
      `${stats.cars}`,
      `${stats.rammed}`
    ];
    const marks = [
      record.marks.combo,
      record.marks.fastest,
      record.marks.fares,
      record.marks.cars,
      record.marks.rammed
    ];
    this.sumRows.forEach((row, i) => {
      row.icon.setVisible(true);
      row.label.setVisible(true);
      row.value.setText(values[i]).setColor(marks[i] ? '#ffd23f' : '#f2f4f8').setVisible(true);
      row.beat = Boolean(marks[i]);
    });

    this.sumRecord
      .setText(record.text)
      .setColor(record.isNew ? '#7cff6b' : '#9aa0ad')
      .setVisible(true);
    this.sumAgain
      .setText(this.touchUi ? 'Tap to play again' : 'Press Space or R to play again')
      .setVisible(true);
    this.cardGfx.setVisible(true);
    this.layoutSummary();
    this.paintCarRow();
  }

  clearSummary() {
    if (!this.cardGfx) return;
    this.cardGfx.setVisible(false);
    this.sumCash.setVisible(false);
    this.sumTime.setVisible(false);
    this.sumNote.setVisible(false);
    this.sumRecord.setVisible(false);
    this.sumAgain.setVisible(false);
    this.sumRows.forEach((row) => {
      row.icon.setVisible(false);
      row.label.setVisible(false);
      row.value.setVisible(false);
    });
  }

  // The card in the space of the playfield above the touch band: a panel, the
  // title, the takings and the clock, two columns of three, the record, and the
  // three cars to take out under all of it.
  layoutSummary() {
    const w = this.scale.gameSize.width;
    const mid = this.viewH / 2;
    const cardW = Math.min(w - 28, 360);
    const cardX = (w - cardW) / 2;
    const top = mid - 104;
    const bottom = mid + 206;

    this.cardGfx.clear();
    this.cardGfx.fillStyle(PALETTE.ground, 0.85);
    this.cardGfx.fillRoundedRect(cardX, top, cardW, bottom - top, 12);
    this.cardGfx.lineStyle(2, 0x00e5ff, 0.35);
    this.cardGfx.strokeRoundedRect(cardX, top, cardW, bottom - top, 12);

    this.titleText.setPosition(w / 2, mid - 84);
    this.sumNote.setPosition(w / 2, mid - 58);
    this.sumCash.setPosition(w / 2, mid - 34);
    this.sumTime.setPosition(w / 2, mid - 14);
    this.sumRecord.setPosition(w / 2, mid + 90);
    this.sumAgain.setPosition(w / 2, mid + 188);

    const colW = cardW / 2;
    const rowsY = [mid + 12, mid + 38, mid + 64];
    this.sumRows.forEach((row, i) => {
      const col = i % 2;
      const x0 = cardX + col * colW + 14;
      const right = cardX + (col + 1) * colW - 14;
      const y = rowsY[Math.floor(i / 2)];
      row.icon.setPosition(x0 + 7, y);
      row.label.setPosition(x0 + 22, y);
      row.value.setPosition(right, y);

      // A row that beat the best of the sheet is outlined in gold.
      if (row.beat) {
        this.cardGfx.lineStyle(1.5, 0xffd23f, 0.85);
        this.cardGfx.strokeRoundedRect(x0 - 6, y - 11, right - x0 + 12, 22, 6);
      }
    });
  }

  // ---- The sheet of past runs --------------------------------------------

  // A sheet over everything, holding the last few runs: a book button beside the
  // record line on the start screen opens it, and a tap anywhere closes it.
  buildRuns() {
    this.runsGfx = this.add.graphics().setScrollFactor(0).setDepth(103).setVisible(false);
    this.runsTitle = this.add
      .text(0, 0, 'Runs', {
        fontFamily: FONT,
        fontSize: '30px',
        fontStyle: '700',
        color: '#f2f4f8'
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(104)
      .setVisible(false);
    this.runsClose = this.add
      .image(0, 0, 'icon-x')
      .setDisplaySize(24, 24)
      .setTint(0x00e5ff)
      .setScrollFactor(0)
      .setDepth(104)
      .setVisible(false);

    this.runsRows = [];
    for (let i = 0; i < RUNS_KEPT; i += 1) {
      const cash = this.add
        .text(0, 0, '', { fontFamily: FONT, fontSize: '18px', fontStyle: '700', color: '#7cff6b' })
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(104)
        .setVisible(false);
      const time = this.add
        .text(0, 0, '', { fontFamily: FONT, fontSize: '14px', fontStyle: '500', color: '#9aa0ad' })
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(104)
        .setVisible(false);
      const end = this.add
        .text(0, 0, '', { fontFamily: FONT, fontSize: '12px', fontStyle: '500', color: '#9aa0ad' })
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(104)
        .setVisible(false);
      this.runsRows.push({ cash, time, end });
    }

    // The row under the last of them: how many runs are on the sheet, what they
    // came to together, and what that averages out at.
    this.runsTotal = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '13px', fontStyle: '500', color: '#9aa0ad' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(104)
      .setVisible(false);

    // The question, when the book was held: a strip under the title, with a tick
    // to go through with it and a cross to leave the runs alone.
    this.clearText = this.add
      .text(0, 0, 'Clear runs?', { fontFamily: FONT, fontSize: '14px', fontStyle: '600', color: '#f2f4f8' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(105)
      .setVisible(false);
    this.clearTick = this.add
      .image(0, 0, 'icon-check')
      .setDisplaySize(20, 20)
      .setTint(0x7cff6b)
      .setScrollFactor(0)
      .setDepth(105)
      .setVisible(false);
    this.clearCross = this.add
      .image(0, 0, 'icon-x')
      .setDisplaySize(20, 20)
      .setTint(0x9aa0ad)
      .setScrollFactor(0)
      .setDepth(105)
      .setVisible(false);

    // The book that opens it, beside the record line on the start screen.
    this.bookIcon = this.add
      .image(0, 0, 'icon-book')
      .setDisplaySize(22, 22)
      .setTint(0x00e5ff)
      .setScrollFactor(0)
      .setDepth(100)
      .setVisible(false);
  }

  // The book sits just to the right of the record line.
  placeBook() {
    if (!this.bookIcon) return;
    const r = this.recordText;
    this.bookIcon.setPosition(r.x + r.width / 2 + 20, r.y);
  }

  // The motion line and the pill around it, drawn under the restart line on
  // the pause screen. It says which way the setting is, lit when it is on.
  paintMotion() {
    if (!this.motionText) return;
    const w = this.scale.gameSize.width;
    const x = w / 2;
    const y = this.viewH / 2 + 106;
    const boxW = 200;
    const boxH = 34;

    this.motionText
      .setText(`Reduce motion · ${this.reduceMotion ? 'on' : 'off'}`)
      .setColor(this.reduceMotion ? '#00e5ff' : '#9aa0ad')
      .setPosition(x, y);
    this.motionRect = { x: x - boxW / 2, y: y - boxH / 2, w: boxW, h: boxH };

    const g = this.motionGfx;
    g.clear();
    g.fillStyle(PALETTE.road, 0.9);
    g.fillRoundedRect(x - boxW / 2, y - boxH / 2, boxW, boxH, 10);
    g.lineStyle(1.5, this.reduceMotion ? 0x00e5ff : 0x39405a, 1);
    g.strokeRoundedRect(x - boxW / 2, y - boxH / 2, boxW, boxH, 10);
  }

  isBookButton(pointer) {
    return (
      Math.abs(pointer.x - this.bookIcon.x) < 22 &&
      Math.abs(pointer.y - this.bookIcon.y) < 22
    );
  }

  openRuns() {
    this.runsOpen = true;
    this.clearAsk = false;
    this.runsGfx.setVisible(true);
    this.runsTitle.setVisible(true);
    this.runsClose.setVisible(true);
    this.bookIcon.setVisible(false);
    this.paintRuns();
    this.refreshGuideEntries();
    haptic('tick');
  }

  closeRuns() {
    this.runsOpen = false;
    this.clearAsk = false;
    this.runsGfx.setVisible(false);
    this.runsTitle.setVisible(false);
    this.runsClose.setVisible(false);
    this.clearText.setVisible(false);
    this.clearTick.setVisible(false);
    this.clearCross.setVisible(false);
    this.runsRows.forEach((row) => {
      row.cash.setVisible(false);
      row.time.setVisible(false);
      row.end.setVisible(false);
    });
    this.runsTotal.setVisible(false);
    // The book is only ever on the start screen, and only while the sheet is shut.
    this.bookIcon.setVisible(this.state === STATE.READY);
    this.refreshGuideEntries();
  }

  // A finger kept on the book, or Backspace held down, asks about clearing the
  // sheet. A plain tap never gets here: that only opens the sheet.
  checkHolds() {
    // A sheet of any kind owns the screen: a held Backspace or book must not
    // open the runs sheet behind the guide.
    if (this.guideOpen) {
      this.keyHoldAt = 0;
      this.bookHoldId = null;
      return;
    }
    const holdingKey = this.state === STATE.READY && !this.runsOpen && this.keys.BACKSPACE.isDown;
    if (holdingKey) {
      if (!this.keyHoldAt) this.keyHoldAt = this.clock;
      if (this.clock >= this.keyHoldAt + BOOK_HOLD_MS) {
        this.keyHoldAt = 0;
        this.askClearRuns();
      }
    } else {
      this.keyHoldAt = 0;
    }

    if (this.bookHoldId !== null && this.state === STATE.READY && !this.runsOpen) {
      if (this.clock >= this.bookHoldAt + BOOK_HOLD_MS) {
        this.bookHoldId = null;
        this.askClearRuns();
      }
    }
  }

  // The question itself, under the title of the sheet. With nothing on the sheet
  // there is nothing to ask, and it simply opens.
  askClearRuns() {
    this.openRuns();
    if (this.runs.length === 0) return;
    this.clearAsk = true;
    this.paintRuns();
    haptic('tick');
  }

  isClearTick(pointer) {
    return (
      Math.abs(pointer.x - this.clearTick.x) < 20 &&
      Math.abs(pointer.y - this.clearTick.y) < 20
    );
  }

  // The tick: the stored runs go, and the sheet closes on the empty one.
  clearRuns() {
    this.runs = [];
    saveRuns(this.runs);
    this.closeRuns();
    haptic('garageOut');
  }

  // The cross, Escape or a tap anywhere else: the runs are left as they are and
  // the sheet stays up.
  cancelClear() {
    this.clearAsk = false;
    this.paintRuns();
    haptic('tick');
  }

  // The sheet itself: the title, the cross that closes it, and a row for each of
  // the last runs, newest first, with the best of them picked out in gold.
  paintRuns() {
    const g = this.runsGfx;
    const w = this.scale.gameSize.width;
    const h = this.scale.gameSize.height;
    const left = 20;
    const rowH = 40;
    // The question takes the room under the title, so the runs start lower while
    // it is up.
    const asked = Boolean(this.clearAsk);
    const top = 64 + (asked ? 40 : 0);

    g.clear();
    g.fillStyle(PALETTE.ground, 0.92);
    g.fillRect(0, 0, w, h);

    this.runsTitle.setPosition(left, 34);
    this.runsClose.setPosition(w - 28, 34);

    // The question, when the book was held: a strip under the title with a tick
    // to go through with it and a cross to leave the runs alone.
    if (asked) {
      g.fillStyle(PALETTE.road, 0.95);
      g.fillRoundedRect(left, 56, w - left * 2, 32, 6);
      g.lineStyle(1.5, 0xffd23f, 0.6);
      g.strokeRoundedRect(left, 56, w - left * 2, 32, 6);
    }
    this.clearText.setPosition(left + 14, 72).setVisible(asked);
    this.clearTick.setPosition(w - left - 58, 72).setVisible(asked);
    this.clearCross.setPosition(w - left - 22, 72).setVisible(asked);

    const runs = this.runs.slice(0, RUNS_KEPT);
    let best = -1;
    let bestCash = -1;
    runs.forEach((run, i) => {
      if (run.cash > bestCash) {
        bestCash = run.cash;
        best = i;
      }
    });

    this.runsRows.forEach((row, i) => {
      const run = runs[i];
      if (!run) {
        row.cash.setVisible(false);
        row.time.setVisible(false);
        row.end.setVisible(false);
        return;
      }
      const y = top + i * rowH;
      row.cash.setText(`$${run.cash}`).setPosition(left, y + 13).setVisible(true);
      row.time.setText(formatTime(run.time)).setPosition(left + 130, y + 13).setVisible(true);
      row.end.setText(run.end).setPosition(left, y + 28).setVisible(true);

      if (i > 0) {
        g.lineStyle(1, 0x2f3850, 0.9);
        g.lineBetween(left, y, w - left, y);
      }
      if (i === best) {
        g.lineStyle(2, 0xffd23f, 0.85);
        g.strokeRoundedRect(left - 8, y + 2, w - left * 2 + 16, rowH - 4, 6);
      }
    });

    // Under the last row: how many runs the sheet holds, what they took between
    // them, and the average of them. An empty sheet has no total to give.
    if (runs.length === 0) {
      this.runsTotal.setVisible(false);
      return;
    }
    const total = runs.reduce((sum, run) => sum + run.cash, 0);
    this.runsTotal
      .setText(`${runs.length} runs · $${total} · $${Math.round(total / runs.length)} a run`)
      .setPosition(left, top + runs.length * rowH + 22)
      .setVisible(true);
  }

  // ---- The how-to-play sheet ---------------------------------------------

  // Built once, like the runs sheet: a full-screen sheet with a header, two
  // pages, a close cross and a next-page pill. The entry buttons live on the
  // start and pause screens; the sheet itself sits over both of them.
  buildGuide() {
    this.guideGfx = this.add.graphics().setScrollFactor(0).setDepth(140).setVisible(false);
    this.guideTitle = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '26px', fontStyle: '700', color: '#f2f4f8' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(141)
      .setVisible(false);
    this.guideClose = this.add
      .image(0, 0, 'icon-x')
      .setDisplaySize(24, 24)
      .setTint(0x00e5ff)
      .setScrollFactor(0)
      .setDepth(141)
      .setVisible(false);
    this.guideCloseText = this.add
      .text(0, 0, '关闭', { fontFamily: FONT, fontSize: '13px', fontStyle: '600', color: '#9aa0ad' })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(141)
      .setVisible(false);

    // The two page tabs are buttons in their own right, each a full thumb.
    this.guideTabTexts = ['① 新手上路', '② 赚钱方式'].map((label) =>
      this.add
        .text(0, 0, label, { fontFamily: FONT, fontSize: '15px', fontStyle: '700', color: '#f2f4f8' })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(141)
        .setVisible(false)
    );

    // One pool of lines for both pages. The money page needs nineteen (an
    // intro plus a title and a body for each way to earn); the spare slots are
    // simply left hidden.
    this.guideRows = [];
    for (let i = 0; i < 24; i += 1) {
      this.guideRows.push(
        this.add
          .text(0, 0, '', { fontFamily: FONT, fontSize: '15px' })
          .setOrigin(0, 0)
          .setScrollFactor(0)
          .setDepth(142)
          .setVisible(false)
      );
    }

    this.guideFoot = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '13px', fontStyle: '500', color: '#9aa0ad' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(142)
      .setVisible(false);
    this.guideNext = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '13px', fontStyle: '700', color: '#00e5ff' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(142)
      .setVisible(false);

    // The start-screen pill: a neon outline in the empty top-left corner,
    // clear of the title, start hint, record, challenge and the three cars.
    this.howGfx = this.add.graphics().setScrollFactor(0).setDepth(110).setVisible(false);
    this.howText = this.add
      .text(0, 0, '新手引导 · HOW TO PLAY', {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '700',
        color: '#00e5ff'
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(111)
      .setVisible(false);

    // The pause-screen entry sits under restart and Reduce motion, so it can
    // never be mistaken for either of them.
    this.pauseGuideGfx = this.add.graphics().setScrollFactor(0).setDepth(110).setVisible(false);
    this.pauseGuideText = this.add
      .text(0, 0, '新手引导 · HOW TO PLAY', {
        fontFamily: FONT,
        fontSize: '14px',
        fontStyle: '700',
        color: '#00e5ff'
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(111)
      .setVisible(false);
  }

  // The two entry pills are drawn on layout, but which one is on is a fact
  // about the screen state: the start pill only in Ready with no sheet over
  // it, the pause pill only while paused. The key keeps this off the frame
  // path until one of those facts actually changes.
  guideEntryKeyFor() {
    return `${this.state}|${this.runsOpen ? 1 : 0}|${this.guideOpen ? 1 : 0}`;
  }

  refreshGuideEntries() {
    if (!this.howGfx) return;
    if (this.guideEntryKey === this.guideEntryKeyFor()) return;
    this.paintGuideEntries();
  }

  paintGuideEntries() {
    if (!this.howGfx) return;
    const w = this.scale.gameSize.width;

    // A thumb-sized pill that hugs the top-left corner. It is above the
    // overlay wash and below the sheet, and clears the title block by a wide
    // margin on both a phone and a desktop window.
    const startW = Math.min(222, w - 32);
    this.howRect = { x: 16, y: 54, w: startW, h: 44 };
    this.howText.setPosition(16 + startW / 2, 76);
    this.drawGuidePill(this.howGfx, this.howRect);

    const pauseW = Math.min(236, w - 32);
    this.pauseGuideRect = { x: (w - pauseW) / 2, y: this.viewH / 2 + 156, w: pauseW, h: 44 };
    this.pauseGuideText.setPosition(w / 2, this.pauseGuideRect.y + 22);
    this.drawGuidePill(this.pauseGuideGfx, this.pauseGuideRect);

    const onStart = this.state === STATE.READY && !this.runsOpen && !this.guideOpen;
    const onPause = this.state === STATE.PAUSED && !this.guideOpen;
    this.howGfx.setVisible(onStart);
    this.howText.setVisible(onStart);
    this.pauseGuideGfx.setVisible(onPause);
    this.pauseGuideText.setVisible(onPause);
    this.guideEntryKey = this.guideEntryKeyFor();
  }

  // A pill that reads as a button rather than a label: a dark fill, a bright
  // cyan edge and a faint wider rim so it still carries against the neon street.
  drawGuidePill(g, r) {
    g.clear();
    // Solid, so the HUD marks behind the pill never bleed through it.
    g.fillStyle(PALETTE.ground, 0.94);
    g.fillRoundedRect(r.x, r.y, r.w, r.h, 22);
    g.fillStyle(0x00e5ff, 0.1);
    g.fillRoundedRect(r.x, r.y, r.w, r.h, 22);
    g.lineStyle(3, 0x00e5ff, 0.16);
    g.strokeRoundedRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 25);
    g.lineStyle(2, 0x00e5ff, 1);
    g.strokeRoundedRect(r.x, r.y, r.w, r.h, 22);
  }

  guideTapIn(pointer, r) {
    return Boolean(r) && pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h;
  }

  isHowButton(pointer) {
    return this.howGfx.visible && this.guideTapIn(pointer, this.howRect);
  }

  isPauseGuide(pointer) {
    return this.pauseGuideGfx.visible && this.guideTapIn(pointer, this.pauseGuideRect);
  }

  isGuideClose(pointer) {
    return this.guideTapIn(pointer, this.guideCloseRect);
  }

  guideTabAt(pointer) {
    if (!this.guideTabRects) return -1;
    return this.guideTabRects.findIndex((r) => this.guideTapIn(pointer, r));
  }

  isGuideNext(pointer) {
    return this.guideTapIn(pointer, this.guideNextRect);
  }

  openGuide(from) {
    if (this.guideOpen) return;
    this.guideOpen = true;
    this.guideFrom = from;
    this.guidePage = 0;
    // A hold that was already in progress must not be armed under the sheet.
    this.bookHoldId = null;
    this.keyHoldAt = 0;
    this.guideEntryKey = '';
    this.paintGuide();
    this.paintGuideEntries();
    haptic('tick');
  }

  closeGuide() {
    if (!this.guideOpen) return;
    this.guideOpen = false;
    this.guideFrom = null;
    // Closed once is seen: a returning player gets the buttons, not the pop-up.
    saveGuide();
    this.setGuideVisible(false);
    this.guideEntryKey = '';
    this.paintGuideEntries();
    haptic('tick');
  }

  setGuidePage(page) {
    const next = page === 1 ? 1 : 0;
    if (!this.guideOpen || next === this.guidePage) return;
    this.guidePage = next;
    this.paintGuide();
    haptic('tick');
  }

  // Only the controls named here dismiss or change the sheet. A tap on the
  // blank page is swallowed by the guard in onDown and does nothing at all.
  onGuideTap(pointer) {
    if (this.isGuideClose(pointer)) {
      this.closeGuide();
      return;
    }
    const tab = this.guideTabAt(pointer);
    if (tab >= 0) {
      this.setGuidePage(tab);
      return;
    }
    if (this.isGuideNext(pointer)) this.setGuidePage(this.guidePage === 0 ? 1 : 0);
  }

  setGuideVisible(on) {
    this.guideGfx.setVisible(on);
    this.guideTitle.setVisible(on);
    this.guideClose.setVisible(on);
    this.guideCloseText.setVisible(on);
    this.guideTabTexts.forEach((text) => text.setVisible(on));
    this.guideFoot.setVisible(on);
    this.guideNext.setVisible(on);
    if (!on) this.guideRows.forEach((text) => text.setVisible(false));
  }

  paintGuide() {
    if (!this.guideGfx) return;
    const w = this.scale.gameSize.width;
    const h = this.scale.gameSize.height;
    const margin = w < 480 ? 16 : 32;
    const contentW = Math.min(w - margin * 2, 680);
    const contentX = (w - contentW) / 2;
    const right = contentX + contentW;
    const titleSize = w < 480 ? 22 : 30;
    const tabY = 66;
    const tabH = 44;
    const tabGap = 8;
    const tabW = (contentW - tabGap) / 2;
    const top = 122;
    const limit = h - 78;

    this.setGuideVisible(true);

    const g = this.guideGfx;
    g.clear();
    // The same full-screen dark sheet as the runs sheet, just a shade more
    // solid because this one has far more words on it.
    g.fillStyle(PALETTE.ground, 1);
    g.fillRect(0, 0, w, h);
    g.fillStyle(0x00e5ff, 0.04);
    g.fillRect(0, 0, w, 118);
    g.lineStyle(1, 0x00e5ff, 0.18);
    g.lineBetween(contentX, 56, right, 56);

    this.guideTitle
      .setText('新手引导 · HOW TO PLAY')
      .setStyle({
        fontFamily: FONT,
        fontSize: `${titleSize}px`,
        fontStyle: '700',
        color: '#f2f4f8'
      })
      .setPosition(contentX, 30);

    // The cross, with its word beside it, so the way out is never a guess. On
    // a very narrow phone the word gives way rather than colliding with the
    // title; the cross and its full hit area always stay.
    this.guideClose.setPosition(right - 12, 30);
    const closeWordX = right - 34;
    this.guideCloseText.setPosition(closeWordX, 30);
    this.guideCloseText.setVisible(contentX + this.guideTitle.width < closeWordX - 18);
    this.guideCloseRect = { x: right - 64, y: 8, w: 64, h: 44 };

    this.guideTabRects = [];
    const tabLabels = ['① 新手上路', '② 赚钱方式'];
    for (let i = 0; i < 2; i += 1) {
      const x = contentX + i * (tabW + tabGap);
      const active = i === this.guidePage;
      this.guideTabRects.push({ x, y: tabY, w: tabW, h: tabH });
      g.fillStyle(active ? 0x00e5ff : PALETTE.road, 0.92);
      g.fillRoundedRect(x, tabY, tabW, tabH, 12);
      g.lineStyle(active ? 2 : 1.5, active ? 0x00e5ff : 0x39405a, active ? 1 : 0.9);
      g.strokeRoundedRect(x, tabY, tabW, tabH, 12);
      this.guideTabTexts[i]
        .setText(tabLabels[i])
        .setColor(active ? '#071018' : '#f2f4f8')
        .setPosition(x + tabW / 2, tabY + tabH / 2);
    }

    // The footer: the keyboard hint on the left, the page turn on the right.
    g.lineStyle(1, 0x2f3850, 0.9);
    g.lineBetween(contentX, h - 68, right, h - 68);
    this.guideFoot.setText('点页签切换 · Esc 关闭').setPosition(contentX, h - 36);

    const nextW = 104;
    this.guideNextRect = { x: right - nextW, y: h - 60, w: nextW, h: 44 };
    g.fillStyle(PALETTE.road, 0.92);
    g.fillRoundedRect(this.guideNextRect.x, this.guideNextRect.y, nextW, 44, 12);
    g.lineStyle(1.5, 0x00e5ff, 0.9);
    g.strokeRoundedRect(this.guideNextRect.x, this.guideNextRect.y, nextW, 44, 12);
    this.guideNext
      .setText(this.guidePage === 0 ? '下一页 →' : '← 上一页')
      .setPosition(right - nextW / 2, h - 38);

    // The sheet must fit one screen. The content is already short enough at
    // the base size on a 390x844 phone and a desktop; the extra passes only
    // tighten the type for unusually short windows rather than ever scrolling.
    const twoCols = this.guidePage === 1 && contentW >= 560;
    const base = h >= 760 ? 15 : h >= 620 ? 14 : 13;
    let size = base;
    for (let pass = 0; pass < 4; pass += 1) {
      if (this.layoutGuideRows(size, contentX, contentW, top, twoCols) <= limit) break;
      size -= 1;
    }
  }

  // Reuses the one pool of text lines. Every line is measured after it wraps,
  // and the next is placed under it, so a long Chinese body never overlaps the
  // one below. On a wide window the money page splits into two columns instead
  // of growing taller than the footer.
  layoutGuideRows(size, x, width, top, twoCols) {
    let used = 0;
    this.guideRows.forEach((text) => text.setVisible(false));

    const take = (kind, text, tx, tw, ty) => {
      const line = this.guideRows[used];
      used += 1;
      const color =
        kind === 'h' ? '#00e5ff' : kind === 'i' ? '#ffd23f' : kind === 'intro' ? '#9aa0ad' : '#f2f4f8';
      const weight = kind === 'p' || kind === 'intro' ? '500' : '700';
      line
        .setStyle({
          fontFamily: FONT,
          fontSize: `${size}px`,
          fontStyle: weight,
          color,
          align: 'left',
          wordWrap: { width: tw, useAdvancedWrap: true }
        })
        .setLineSpacing(kind === 'p' || kind === 'intro' ? 2 : 0)
        .setText(text)
        .setPosition(tx, ty)
        .setVisible(true);
      return line.height;
    };

    const gap = size <= 13 ? 4 : 6;
    if (this.guidePage === 0) {
      let y = top;
      GUIDE_START_ROWS.forEach((row, index) => {
        if (row.kind === 'h' && index > 0) y += gap + 2;
        y += take(row.kind, row.text, x, width, y) + (row.kind === 'h' ? 2 : gap);
      });
      return y - gap;
    }

    let y = top;
    y += take('intro', GUIDE_MONEY_INTRO, x, width, y) + gap + 4;
    if (twoCols) {
      const colGap = 24;
      const colW = (width - colGap) / 2;
      const split = Math.ceil(GUIDE_MONEY_ITEMS.length / 2);
      const colY = [y, y];
      GUIDE_MONEY_ITEMS.forEach((item, index) => {
        const col = index < split ? 0 : 1;
        const cx = x + col * (colW + colGap);
        let cy = colY[col];
        cy += take('i', `▸ ${item.title}`, cx, colW, cy) + 1;
        cy += take('p', item.body, cx, colW, cy) + gap + 2;
        colY[col] = cy;
      });
      return Math.max(colY[0], colY[1]) - gap;
    }

    GUIDE_MONEY_ITEMS.forEach((item) => {
      y += take('i', `▸ ${item.title}`, x, width, y) + 1;
      y += take('p', item.body, x, width, y) + gap + 2;
    });
    return y - gap;
  }

  // ---- The car to take out -----------------------------------------------

  // Three cards under the record line on the start screen, one per car.
  buildCarRow() {
    this.carCards = CARS.map((car, i) => {
      const box = this.add
        .rectangle(0, 0, 86, 62, PALETTE.road, 0.92)
        .setStrokeStyle(2, 0x39405a, 1)
        .setScrollFactor(0)
        .setDepth(100)
        .setVisible(false);
      const icon = this.add
        .image(0, 0, 'player')
        .setDisplaySize(46, 27)
        .setTint(this.carPaints[i])
        .setScrollFactor(0)
        .setDepth(101)
        .setVisible(false);
      const label = this.add
        .text(0, 0, car.name, {
          fontFamily: FONT,
          fontSize: '14px',
          fontStyle: '700',
          color: '#9aa0ad'
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(101)
        .setVisible(false);
      return { box, icon, label, cx: 0, cy: 0, w: 86, h: 62 };
    });
  }

  // Takes the chosen car out: its top speed, its boost and how well it holds a
  // wet road all come from the card that was picked.
  chooseCar(index, remember) {
    const car = CARS[index];
    if (!car) return;

    this.carIndex = index;
    this.baseSpeed = car.speed;
    this.boostMult = car.boost;
    this.gripBase = car.grip;
    this.topSpeed = car.speed;
    this.carTint = this.carPaints[index];
    // Back into a car of one's own: a bike's handling goes with the bike, and the
    // car is a car again.
    this.carTexture = 'player';
    this.onBike = false;
    this.turnRate = CAR_TURN;
    if (this.player) {
      this.player.setTexture('player').setTint(this.carPaints[index]);
      this.player.body.setSize(36, 20, true);
    }
    if (remember) saveCarChoice(index);
    this.paintCarRow();
  }

  cycleCar(delta) {
    this.chooseCar((this.carIndex + delta + CARS.length) % CARS.length, true);
  }

  paintCarRow() {
    if (!this.carCards) return;
    const onScreen = this.state === STATE.READY || this.state === STATE.SETTLEMENT;
    this.carCards.forEach((card, i) => {
      const picked = i === this.carIndex;
      card.box
        .setVisible(onScreen)
        .setStrokeStyle(2, picked ? 0x00e5ff : 0x39405a, picked ? 1 : 0.8);
      card.icon.setVisible(onScreen).setTint(this.carPaints[i]);
      card.label.setVisible(onScreen).setColor(picked ? '#f2f4f8' : '#9aa0ad');
    });
    this.carRowState = this.state;
  }

  // A tap on one of the cards picks that car and does not start the run.
  onCarCard(pointer) {
    if (!this.carCards) return false;
    for (let i = 0; i < this.carCards.length; i += 1) {
      const card = this.carCards[i];
      if (
        Math.abs(pointer.x - card.cx) <= card.w / 2 &&
        Math.abs(pointer.y - card.cy) <= card.h / 2
      ) {
        this.chooseCar(i, true);
        return true;
      }
    }
    return false;
  }

  layout(gameSize) {
    const w = gameSize.width;
    const h = gameSize.height;
    const band = this.touchUi ? CONTROL_BAND : 0;
    this.viewH = Math.max(120, h - band);

    // The street fills the panel; the band is drawn over its bottom edge.
    this.cameras.resize(w, h);

    // The dark frame covers the whole panel, under the HUD and over the street.
    this.vignette.setPosition(w / 2, h / 2).setDisplaySize(w, h);
    this.stickBase = { x: 24 + STICK_RADIUS + 8, y: h - band / 2 };
    this.boostBtn = { x: w - 24 - BUTTON_RADIUS - 8, y: h - band / 2 };
    this.boostIcon.setPosition(this.boostBtn.x, this.boostBtn.y);
    this.swapBtn = { x: this.boostBtn.x - BUTTON_RADIUS - SWAP_RADIUS - 10, y: h - band / 2 };
    this.swapIcon.setPosition(this.swapBtn.x, this.swapBtn.y);
    // The horn sits just above the swap button, so it stays clear of both it and
    // the thumb that is holding the boost.
    this.hornBtn = { x: this.swapBtn.x, y: this.swapBtn.y - SWAP_RADIUS - HORN_RADIUS - 8 };
    this.hornIcon.setPosition(this.hornBtn.x, this.hornBtn.y);
    // The door button sits to the right of the horn, in the cluster by the swap
    // button, clear of the stick and of the boost, with its word inside it.
    this.doorBtn = { x: this.hornBtn.x + HORN_RADIUS + DOOR_RADIUS + 16, y: this.hornBtn.y - 4 };
    this.doorIcon.setPosition(this.doorBtn.x, this.doorBtn.y - 7);
    this.doorCaption.setPosition(this.doorBtn.x, this.doorBtn.y + 10);

    this.bandGfx.clear();
    if (band > 0) {
      this.bandGfx.fillStyle(PALETTE.ground, 1);
      this.bandGfx.fillRect(0, this.viewH, w, h - this.viewH);
      this.bandGfx.lineStyle(2, 0x00e5ff, 0.3);
      this.bandGfx.lineBetween(0, this.viewH, w, this.viewH);
    }

    this.overlayGfx.clear();
    this.overlayGfx.fillStyle(PALETTE.ground, 0.7);
    this.overlayGfx.fillRect(0, 0, w, h);

    // The mirror: a strip along the top edge of the screen, full width, with the
    // HUD starting just under it.
    this.mirrorRect = { x: 8, y: 2, w: w - 16, h: MIRROR_H };
    this.drawMirror();

    // The map sits in the corner of the playfield, clear of the touch band and
    // small enough to leave the street alone on a narrow phone.
    const mapSize = Math.min(132, Math.min(w, this.viewH) * 0.32);
    this.mapRect = { x: w - 16 - mapSize, y: this.viewH - 16 - mapSize, size: mapSize };
    this.drawMinimapBase();

    this.pauseBtn.setPosition(w - 30, HUD_TOP + 30);
    this.muteIcon.setPosition(w - 30, HUD_TOP + 76);
    this.radioIcon.setPosition(w - 30, HUD_TOP + 122);
    this.radioText.setPosition(w - 56, HUD_TOP + 122);
    this.nitroTag.setPosition(18, HUD_TOP + 58);
    this.healthLabel.setPosition(18, HUD_TOP + 76);
    this.heatLabel.setPosition(18, HUD_TOP + 92);
    this.healthBar = { x: 66, y: HUD_TOP + 72, w: 84, h: 8 };
    this.heatBar = { x: 66, y: HUD_TOP + 88, w: 84, h: 8 };
    this.healthNum.setPosition(154, HUD_TOP + 76);
    this.heatNum.setPosition(154, HUD_TOP + 92);
    this.gainText.setPosition(w / 2, HUD_TOP + 94);
    this.hurtText.setPosition(18, HUD_TOP + 132);
    this.tutorText.setPosition(w / 2, HUD_TOP + 150);
    this.goalText.setPosition(w / 2, this.viewH / 2 - 58);
    this.rainIcon.setPosition(w / 2 - 26, HUD_TOP + 56);
    this.rainText.setPosition(w / 2 - 14, HUD_TOP + 56);
    this.flatText.setPosition(18, HUD_TOP + 108);
    this.paintWeather();
    this.hudGfx.clear();
    this.hudGfx.fillStyle(PALETTE.ground, 0.55);
    this.hudGfx.fillRoundedRect(10, HUD_TOP - 2, 168, 126, 10);
    this.hudGfx.lineStyle(1, 0x00e5ff, 0.16);
    this.hudGfx.strokeRoundedRect(10, HUD_TOP - 2, 168, 126, 10);

    this.cashText.setPosition(18, HUD_TOP + 2);
    this.debtLabel.setPosition(18, HUD_TOP + 38);
    this.gpsText.setPosition(this.mapRect.x + this.mapRect.size, this.mapRect.y - 14);
    this.heatUpText.setPosition(w / 2, HUD_TOP + 64);
    this.scannerText.setPosition(w / 2, HUD_TOP + 118);
    this.heatText.setPosition(w / 2, HUD_TOP + 76);
    this.placePrompt();
    this.titleText.setPosition(w / 2, this.viewH / 2 - 26);
    this.hintText.setPosition(w / 2, this.viewH / 2 + 14);
    this.detailText.setPosition(w / 2, this.viewH / 2 + 42);
    this.recordText.setPosition(w / 2, this.viewH / 2 + 70);
    this.placeBook();
    if (this.challengeText.visible) this.paintChallenge();
    this.placeToast();
    this.paintMotion();

    // The restart line sits below the pause screen's keys line, clear of it,
    // with a box wide enough for a thumb rather than a cursor.
    this.restartText
      .setText(this.touchUi ? 'Tap restart · R restarts' : 'Press R to restart')
      .setPosition(w / 2, this.viewH / 2 + 74);
    this.restartRect = { x: w / 2 - 105, y: this.viewH / 2 + 59, w: 210, h: 30 };

    // A card that is on screen keeps its own arrangement through a resize.
    if (this.cardGfx && this.cardGfx.visible) this.layoutSummary();

    // The three cars sit under the record line, centred on the playfield.
    const rowY = this.viewH / 2 + 138;
    this.carCards.forEach((card, i) => {
      const x = w / 2 + (i - 1) * 96;
      card.cx = x;
      card.cy = rowY;
      card.box.setPosition(x, rowY);
      card.icon.setPosition(x, rowY - 8);
      card.label.setPosition(x, rowY + 18);
    });

    this.drawControls();

    // The entry pills are placed here; the sheet, if it is up, is reflowed to
    // the new panel rather than keeping the old phone or window's measurements.
    this.paintGuideEntries();
    if (this.guideOpen) this.paintGuide();
  }

  setOverlay(title, hint, detail, record = null) {
    this.clearSummary();
    this.overlayGfx.setVisible(true);
    this.titleText.setText(title).setVisible(true);
    this.hintText.setText(hint).setVisible(true);
    this.detailText.setText(detail).setVisible(detail !== '');
    this.recordText
      .setText(record ? record.text : '')
      .setColor(record && record.isNew ? '#7cff6b' : '#9aa0ad')
      .setVisible(Boolean(record));
    // What a run is for belongs to the start screen only, and so does the book
    // and the day's challenge with its checkbox.
    const startScreen = title === 'Neon Streets';
    // The start screen keeps its words down: title, start hint, best and the
    // day's challenge. The rules live on the street, and the keys live on pause.
    this.goalText.setVisible(false);
    this.bookIcon.setVisible(startScreen);
    this.challengeGfx.setVisible(startScreen);
    this.challengeText.setVisible(startScreen);
    if (startScreen) this.paintChallenge();
    this.placeBook();
    // The restart line and the motion setting belong to the pause screen alone.
    const paused = title === 'Paused';
    this.restartText.setVisible(paused);
    this.motionText.setVisible(paused);
    this.motionGfx.setVisible(paused);
    if (paused) this.paintMotion();
  }

  clearOverlay() {
    this.clearSummary();
    this.overlayGfx.setVisible(false);
    this.titleText.setVisible(false);
    this.hintText.setVisible(false);
    this.detailText.setVisible(false);
    this.recordText.setVisible(false);
    this.goalText.setVisible(false);
    this.challengeGfx.setVisible(false);
    this.challengeText.setVisible(false);
    this.restartText.setVisible(false);
    this.motionText.setVisible(false);
    this.motionGfx.setVisible(false);
  }

  updateWanted() {
    this.drawHeatBar();
  }

  // The heat has just come up a notch: what that calls out onto the street is
  // said over it for a moment, in orange, and then the row says it instead.
  heatUp() {
    this.tweens.killTweensOf(this.heatUpText);
    this.heatUpText
      .setText('WANTED +1 · MORE POLICE')
      .setPosition(this.scale.gameSize.width / 2, HUD_TOP + 64)
      .setVisible(true)
      .setAlpha(1);
    this.tweens.add({
      targets: this.heatUpText,
      alpha: 0,
      y: HUD_TOP + 46,
      delay: 700,
      duration: 700,
      onComplete: () => this.heatUpText.setVisible(false)
    });
  }

  // The heat has come off on its own, through the cool-off or at a spray shop:
  // a short grey line says so and fades. The heat going up never comes here.
  heatDown(before) {
    const off = Math.max(1, before - this.wanted);
    this.heatText.setText(off > 1 ? `HEAT DOWN ×${off}` : 'HEAT DOWN');
    this.tweens.killTweensOf(this.heatText);
    this.heatText.setVisible(true).setAlpha(1);
    this.tweens.add({
      targets: this.heatText,
      alpha: 0,
      delay: 300,
      duration: 700,
      onComplete: () => this.heatText.setVisible(false)
    });
  }

  // Nothing has the car: no police car close enough to see it, no searchlight on
  // it, and no alarm ringing. The light is what counts for the helicopter — with
  // it sweeping elsewhere the air unit is only searching, not watching.
  nothingSeesTheCar() {
    if (this.alarm) return false;
    if (this.lit) return false;
    const px = this.player.x;
    const py = this.player.y;
    return !this.policeGroup
      .getChildren()
      .some((car) => Phaser.Math.Distance.Between(car.x, car.y, px, py) < COOL_SIGHT);
  }

  // The heat comes off on its own while nothing finds the car: one star after
  // twelve seconds unseen, then one more every eight. Anything that picks the car
  // up again stops the cooling where it stands, and it starts over from twelve.
  updateCoolOff() {
    if (this.wanted === 0) {
      this.coolAt = 0;
      return;
    }
    if (!this.nothingSeesTheCar()) {
      this.coolAt = 0; // seen again: the cooling stops here
      return;
    }
    if (this.coolAt === 0) {
      this.coolAt = this.elapsed + COOL_START_MS;
      return;
    }
    if (this.elapsed < this.coolAt) return;

    this.wanted -= 1;
    this.updateWanted();
    this.heatDown(this.wanted + 1);
    // The next car would otherwise be called out on the very next frame, undoing
    // the drop before it is ever seen.
    this.nextWanted = this.elapsed + WANTED_EVERY_MS;
    this.coolAt = this.wanted > 0 ? this.elapsed + COOL_EVERY_MS : 0;
    haptic('tick');
  }

  // One line from the scanner, amber, held for three seconds and then faded out.
  // It is only ever called for something that has just come onto the street, so
  // a quiet street leaves the line empty.
  scan(text) {
    if (this.state !== STATE.PLAYING) return;
    this.scannerText.setText(text).setVisible(true).setAlpha(1);
    this.tweens.killTweensOf(this.scannerText);
    this.tweens.add({
      targets: this.scannerText,
      alpha: 0,
      delay: SCAN_HOLD_MS,
      duration: 600,
      onComplete: () => this.scannerText.setVisible(false)
    });
  }

  updateHud() {
    // The two guide pills belong to the start and pause screens, so their
    // visibility is settled here even when the rest of the HUD is off.
    this.refreshGuideEntries();
    // The numbers live only once the night has started: the start screen keeps
    // its own words and the plate behind them stays quiet until then.
    const hudOn = this.state !== STATE.READY;
    this.hudGfx.setVisible(hudOn);
    this.boostGfx.setVisible(hudOn);
    this.damageGfx.setVisible(hudOn);
    this.heatGfx.setVisible(hudOn);
    [this.cashText, this.cashIcon, this.comboText, this.debtLabel, this.debtText, this.healthLabel, this.heatLabel, this.healthNum, this.heatNum].forEach(
      (o) => o.setVisible(hudOn)
    );
    if (!hudOn) return;

    const cashLabel = `$${this.cash}`;
    if (this.cashText.text !== cashLabel) this.cashText.setText(cashLabel);
    this.cashIcon.setPosition(this.cashText.x + this.cashText.width + 9, HUD_TOP + 16);

    // The debt to Sal under the takings: whatever is picked up comes off it.
    const debtLabel = `$${this.debt}`;
    if (this.debtText.text !== debtLabel) this.debtText.setText(debtLabel);
    this.debtText.setColor(this.debt === 0 ? '#7cff6b' : '#ffb43c');
    this.debtText.setPosition(this.debtLabel.x + this.debtLabel.width + 6, HUD_TOP + 38);

    const comboLabel = `×${this.combo}`;
    if (this.comboText.text !== comboLabel) this.comboText.setText(comboLabel);
    this.comboText.setColor(this.combo > 1 ? '#7cff6b' : '#9aa0ad');
    this.comboText.setPosition(this.cashIcon.x + 20, this.cashText.y + 8);

    // The two rows say their numbers as well as their colour.
    const healthWord = `${Math.round((this.onFoot ? this.footHealth : this.damage) * 100)}`;
    if (this.healthNum.text !== healthWord) this.healthNum.setText(healthWord);
    const heatWord = `${this.wanted}/6`;
    if (this.heatNum.text !== heatWord) this.heatNum.setText(heatWord);

    // The job the night is on: how far off it is under the map, and the prompt
    // along the bottom that says what to do with it.
    const target = this.job ? (this.job.stage === 'run' ? this.job.drop : this.job.at) : null;
    let gps = '';
    if (target && this.state === STATE.PLAYING) {
      const away = Phaser.Math.Distance.Between(this.player.x, this.player.y, target.x, target.y);
      gps = `GPS ${Math.max(1, Math.round(away / 10))} M`;
    }
    if (this.gpsText.text !== gps) this.gpsText.setText(gps);
    this.gpsText.setVisible(gps !== '');
    this.paintPrompt();

    // The flat tyre, while it lasts: how much longer the wheel will drag.
    const flat = this.tyreOut();
    this.flatText.setVisible(flat);
    if (flat) {
      const left = Math.ceil((this.tyreUntil - this.elapsed) / 1000);
      const label = `FLAT TYRE ${left}s`;
      if (this.flatText.text !== label) this.flatText.setText(label);
    }

    this.drawBoostBar();
    this.drawDamageBar();
    this.paintDrift();
    this.paintCleanRide();
    this.drawHeatBar();
    this.drawMinimapDots();
    this.drawMirror();

    // The line that says what a run is for is only on the start screen.
    this.goalText.setVisible(false);

    if (this.carRowState !== this.state) this.paintCarRow();
  }

  // The rear-view mirror: a strip along the top edge of the screen that shows
  // only what is behind the car. Police read as pink, the headlights of anything
  // else as white; a mark sits where the thing is behind you — straight back is
  // the middle of the strip, out to the side is an end of it — and it grows as
  // the thing closes. Nothing behind means an empty strip.
  drawMirror() {
    const g = this.mirrorGfx;
    const m = this.mirrorRect;
    if (!g || !m) return;

    g.clear();
    g.fillStyle(0x070a12, 0.72);
    g.fillRoundedRect(m.x, m.y, m.w, m.h, 6);
    g.lineStyle(1.5, 0x39405a, 0.85);
    g.strokeRoundedRect(m.x, m.y, m.w, m.h, 6);

    if (this.state !== STATE.PLAYING || this.hidden || this.onFoot) return;

    const p = this.player;
    const midX = m.x + m.w / 2;
    const midY = m.y + m.h / 2;
    const half = m.w / 2 - 8;

    const mark = (x, y, color, range) => {
      const dist = Phaser.Math.Distance.Between(x, y, p.x, p.y);
      if (dist > range || dist < 16) return;

      // How far round behind the car it is, either side of straight back.
      const rel = Phaser.Math.Angle.Wrap(Math.atan2(y - p.y, x - p.x) - p.rotation);
      const off = Math.abs(rel);
      if (off < Math.PI / 2) return; // in front, where the mirror cannot see

      // Straight behind sits in the middle of the strip; the further round to a
      // side it is, the closer to that end of the strip it goes.
      const edge = Math.min(1, (Math.PI - off) / (Math.PI / 2));
      const mx = midX + Math.sign(rel) * edge * half;
      const r = 1.8 + (1 - dist / range) * 2.6;

      g.fillStyle(color, 0.3);
      g.fillCircle(mx, midY, r + 2.5);
      g.fillStyle(color, 0.95);
      g.fillCircle(mx, midY, r);
    };

    this.policeGroup.getChildren().forEach((car) => mark(car.x, car.y, 0xff2e8a, MIRROR_POLICE));
    this.traffic.getChildren().forEach((car) => mark(car.x, car.y, 0xfff3c4, MIRROR_TRAFFIC));
    if (this.rival && !this.rival.away) {
      mark(this.rival.x, this.rival.y, 0xfff3c4, MIRROR_TRAFFIC);
    }
  }

  // The touch controls, drawn in the game's own palette: the stick to steer
  // with on the left, the nitro button on the right. Only while driving.
  drawControls() {
    const g = this.stickGfx;
    g.clear();
    const show = this.touchUi && this.state === STATE.PLAYING && Boolean(this.stickBase);
    // On foot the round button fires and the small one beside the swap reloads.
    this.boostIcon.setVisible(show).setTexture(this.onFoot ? 'icon-crosshair' : 'icon-zap');
    this.swapIcon.setVisible(show);
    this.hornIcon.setVisible(show).setTexture(this.onFoot ? 'icon-rotate-ccw' : 'icon-megaphone');
    this.doorIcon.setVisible(show);
    this.doorCaption.setVisible(show);
    if (!show) return;

    const stick = this.stickBase;
    g.fillStyle(PALETTE.road, 0.8);
    g.fillCircle(stick.x, stick.y, STICK_RADIUS);
    g.lineStyle(3, 0x00e5ff, 0.7);
    g.strokeCircle(stick.x, stick.y, STICK_RADIUS);
    g.fillStyle(0x00e5ff, this.joyId === null ? 0.35 : 0.9);
    g.fillCircle(stick.x + this.joyKnob.x, stick.y + this.joyKnob.y, 24);

    if (show) {
      const btn = this.boostBtn;
      g.fillStyle(this.boostHeld ? 0x00e5ff : PALETTE.road, this.boostHeld ? 0.3 : 0.8);
      g.fillCircle(btn.x, btn.y, BUTTON_RADIUS);
      g.lineStyle(3, this.boostHeld ? 0x7cff6b : 0x00e5ff, 0.7);
      g.strokeCircle(btn.x, btn.y, BUTTON_RADIUS);
    }

    // The swap button, gold once there is a car close enough to take.
    const sw = this.swapBtn;
    g.fillStyle(PALETTE.road, 0.8);
    g.fillCircle(sw.x, sw.y, SWAP_RADIUS);
    g.lineStyle(3, this.canJackNow ? 0xffd23f : 0x39405a, this.canJackNow ? 0.95 : 0.8);
    g.strokeCircle(sw.x, sw.y, SWAP_RADIUS);
    this.swapIcon.setTint(this.canJackNow ? 0xffd23f : 0x8890a5);

    // The horn button, lit while it is held.
    if (show) {
      const hb = this.hornBtn;
      g.fillStyle(this.hornHeld ? 0xffd23f : PALETTE.road, this.hornHeld ? 0.3 : 0.8);
      g.fillCircle(hb.x, hb.y, HORN_RADIUS);
      g.lineStyle(3, this.hornHeld ? 0xffd23f : 0x39405a, this.hornHeld ? 0.95 : 0.8);
      g.strokeCircle(hb.x, hb.y, HORN_RADIUS);
      this.hornIcon.setTint(this.hornHeld ? 0xffd23f : 0x8890a5);
    }

    // The door button, lit while the driver is on foot, and its word above it.
    const db = this.doorBtn;
    g.fillStyle(PALETTE.road, 0.8);
    g.fillCircle(db.x, db.y, DOOR_RADIUS);
    g.lineStyle(3, this.onFoot ? 0x00e5ff : 0x39405a, this.onFoot ? 0.95 : 0.8);
    g.strokeCircle(db.x, db.y, DOOR_RADIUS);
    this.doorIcon.setTint(this.onFoot ? 0x00e5ff : 0x8890a5);
    const word = this.onFoot ? 'get in' : 'get out';
    if (this.doorCaption.text !== word) this.doorCaption.setText(word);
  }

  // The nitro tank: a small bar under the debt to Sal.
  drawBoostBar() {
    const g = this.boostGfx;
    const x = 36;
    const y = HUD_TOP + 54;
    const w = 84;
    const h = 8;
    g.clear();
    g.fillStyle(PALETTE.road, 1);
    g.fillRoundedRect(x, y, w, h, 4);
    if (this.boost > 0) {
      g.fillStyle(this.boosting ? 0x7cff6b : 0x00e5ff, 1);
      g.fillRoundedRect(x, y, Math.max(h, w * this.boost), h, 4);
    }
    g.lineStyle(1.5, 0x00e5ff, 0.45);
    g.strokeRoundedRect(x, y, w, h, 4);
  }

  // The condition of whatever is in hand: the car's, or the figure's when it is
  // on foot. The health row, under the nitro tank, starts full and runs down as
  // hits land, and the colour with it — pale, then amber, then red as it gets
  // close to giving up.
  drawDamageBar() {
    const g = this.damageGfx;
    const b = this.healthBar;
    if (!g || !b) return;
    const bar = this.onFoot ? this.footHealth : this.damage;
    g.clear();
    g.fillStyle(PALETTE.road, 1);
    g.fillRoundedRect(b.x, b.y, b.w, b.h, 4);
    if (bar > 0) {
      const colour = bar > 0.5 ? 0xf2f4f8 : bar > 0.25 ? 0xffd23f : 0xff3b30;
      g.fillStyle(colour, 1);
      g.fillRoundedRect(b.x, b.y, Math.max(b.h, b.w * bar), b.h, 4);
    }
    g.lineStyle(1.5, 0x9aa0ad, 0.45);
    g.strokeRoundedRect(b.x, b.y, b.w, b.h, 4);
  }

  // ---- What the night is for ----------------------------------------------

  // The heat, as the row of segments under the health: cold blue on the first car
  // called out, orange as the street fills with them, red once it is a hunt.
  drawHeatBar() {
    const g = this.heatGfx;
    const b = this.heatBar;
    if (!g || !b) return;
    g.clear();
    const gap = 3;
    const segW = Math.max(3, (b.w - gap * (HEAT_SEGS - 1)) / HEAT_SEGS);
    for (let i = 0; i < HEAT_SEGS; i += 1) {
      const lit = i < this.wanted;
      const t = (i + 1) / HEAT_SEGS;
      const colour = t > 0.8 ? 0xff3b30 : t > 0.55 ? 0xff8c3a : 0x3d7fd0;
      g.fillStyle(lit ? colour : PALETTE.road, 1);
      g.fillRect(b.x + i * (segW + gap), b.y, segW, b.h);
    }
    g.lineStyle(1.5, 0x9aa0ad, 0.3);
    g.strokeRoundedRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4, 3);
  }

  // The chevron that floats on the street ahead of the car, turned to point at
  // the job, with the metres under it: where to go is read where the eye already
  // is, and the map only says it a second time.
  drawJobMarker() {
    const g = this.jobGfx;
    if (!g) return;
    const job = this.job;
    const at = job ? (job.stage === 'run' ? job.drop : job.at) : null;
    const show = Boolean(at) && this.state === STATE.PLAYING && !this.hidden;
    this.jobMeters.setVisible(show);
    g.clear();
    if (!show) return;

    const p = this.player;
    const away = Phaser.Math.Distance.Between(p.x, p.y, at.x, at.y);
    if (away < 200) return; // close now: the ring and the label on the corner say it

    const a = Math.atan2(at.y - p.y, at.x - p.x);
    const reach = Math.min(SAL_MARK, away * 0.5);
    const x = p.x + Math.cos(a) * reach;
    const y = p.y + Math.sin(a) * reach;
    const s = 9;
    // The arrow wears the colour of the step it points at: green out to the
    // bag, violet back to the paying ring.
    const tint = job.stage === 'run' ? 0xb388ff : 0x7cff6b;

    g.fillStyle(tint, 0.92);
    g.fillTriangle(
      x + Math.cos(a) * s,
      y + Math.sin(a) * s,
      x + Math.cos(a + 2.4) * s,
      y + Math.sin(a + 2.4) * s,
      x + Math.cos(a - 2.4) * s,
      y + Math.sin(a - 2.4) * s
    );
    this.jobMeters
      .setText(`${Math.round(away / 10)} M`)
      .setColor(`#${tint.toString(16).padStart(6, '0')}`)
      .setPosition(x, y + 18);

    // The route itself, as pips along the streets: out along the car's road to
    // the corner where the path turns, then on to the target. A driver can
    // follow the dots junction by junction without reading the mini-map.
    const corners = [
      { x: p.x, y: p.y },
      Math.abs(at.x - p.x) > Math.abs(at.y - p.y)
        ? { x: at.x, y: p.y }
        : { x: p.x, y: at.y },
      at
    ];
    let placed = 0;
    for (let leg = 0; leg < 2 && placed < 9; leg += 1) {
      const from = corners[leg];
      const to = corners[leg + 1];
      const legLen = Math.hypot(to.x - from.x, to.y - from.y);
      if (legLen < 10) continue;
      const step = 130;
      const dots = Math.min(6, Math.floor(legLen / step));
      for (let i = 1; i <= dots && placed < 9; i += 1) {
        const t = (i * step) / legLen;
        const dx = from.x + (to.x - from.x) * t;
        const dy = from.y + (to.y - from.y) * t;
        if (Phaser.Math.Distance.Between(dx, dy, p.x, p.y) < 90) continue;
        g.fillStyle(tint, 0.55);
        g.fillCircle(dx, dy, 4);
        placed += 1;
      }
      // The corner where the route turns gets a ring to steer for.
      if (legLen > step * 1.2 && placed < 9) {
        g.lineStyle(2.5, tint, 0.85);
        g.strokeCircle(to.x, to.y, 11);
        placed += 1;
      }
    }
  }

  // Where the prompt sits: along the bottom of the playfield, clear of the map
  // and of the touch band, where a thumb holding a car does not sit on it.
  placePrompt() {
    if (!this.promptKicker) return;
    const w = this.scale.gameSize.width;
    const mapW = this.mapRect ? this.mapRect.size : 0;
    const boxW = Math.max(150, Math.min(228, w - mapW - 40));
    this.promptRect = { x: 12, y: this.viewH - 56, w: boxW, h: 44 };
    this.promptKicker.setPosition(this.promptRect.x + 12, this.promptRect.y + 13);
    this.promptLine.setPosition(this.promptRect.x + 12, this.promptRect.y + 31);
  }

  // The prompt itself: a pale box over the street with the job in it, drawn in
  // the game's own palette — an amber kicker over a light line.
  paintPrompt() {
    const g = this.promptGfx;
    const r = this.promptRect;
    if (!g || !r) return;

    const job = this.job;
    const show = Boolean(job) && this.state === STATE.PLAYING;
    g.setVisible(show);
    this.promptKicker.setVisible(show);
    this.promptLine.setVisible(show);
    if (!show) return;

    const kicker = job.stage === 'run' ? 'DELIVER' : "SAL'S BAG";
    const line =
      job.stage === 'run' ? `$${job.pay} OFF WHAT YOU OWE` : 'DRIVE ONTO THE GREEN RING';
    this.promptKicker.setColor(job.stage === 'run' ? '#b388ff' : '#7cff6b');
    if (this.promptKicker.text !== kicker) this.promptKicker.setText(kicker);
    if (this.promptLine.text !== line) this.promptLine.setText(line);

    g.clear();
    g.fillStyle(0xd9dcc4, 0.16);
    g.fillRoundedRect(r.x, r.y, r.w, r.h, 6);
    g.lineStyle(1.5, 0xe8ead2, 0.5);
    g.strokeRoundedRect(r.x, r.y, r.w, r.h, 6);
  }

  // A heavy hit takes a bite of the car, and says what took it. When there is
  // nothing left of it the car stops where it stands and the run is over.
  damageCar(amount, why = '') {
    if (this.state !== STATE.PLAYING) return;
    // Tyre armour, a perk of the night: every bite comes in half, stacking.
    amount *= this.armourMult;
    if (why) this.flashHurt(why);
    // A bite taken while a fare is in the car spoils that fare's clean ride.
    if (this.fare && this.fare.stage === 'carrying') this.fare.clean = false;
    this.damage = Math.max(0, this.damage - amount);
    if (this.damage > 0) return;

    this.puffSmoke(this.player.x, this.player.y);
    this.puffSmoke(this.player.x + 12, this.player.y - 8);
    this.endRun('Wrecked', 'The car gave up');
  }

  // Once it is badly knocked about the bonnet smokes, so the state of the car is
  // read on the street and not only on the bar.
  updateDamageSmoke() {
    if (this.state !== STATE.PLAYING || this.hidden || this.onFoot) return;
    if (this.damage > DAMAGE_SMOKE) return;
    if (this.elapsed - this.lastDamagePuff < 260) return;

    this.lastDamagePuff = this.elapsed;
    const a = this.player.rotation;
    this.puffSmoke(this.player.x + Math.cos(a) * 16, this.player.y + Math.sin(a) * 16);
  }

  // The mini-map's city, drawn once for each panel size: the whole of it in a
  // square, with every block faint on the dark ground.
  drawMinimapBase() {
    const g = this.mapBaseGfx;
    const m = this.mapRect;
    if (!m) return;

    g.clear();
    g.fillStyle(PALETTE.ground, 0.86);
    g.fillRoundedRect(m.x, m.y, m.size, m.size, 8);
    g.lineStyle(2, 0x00e5ff, 0.45);
    g.strokeRoundedRect(m.x, m.y, m.size, m.size, 8);

    // The map is of the city the car is in: the far side has its own, with its
    // wider blocks and its far fewer of them.
    if (this.inFar) {
      const kf = m.size / FAR_W;
      const farBlock = FAR_BLOCK * kf;
      g.fillStyle(0x2a3350, 1);
      for (let c = 0; c < FAR_COLS; c += 1) {
        for (let r = 0; r < FAR_COLS; r += 1) {
          const x0 = c * (FAR_BLOCK + FAR_ROAD) + FAR_ROAD;
          const y0 = r * (FAR_BLOCK + FAR_ROAD) + FAR_ROAD;
          g.fillRect(m.x + x0 * kf, m.y + y0 * kf, farBlock, farBlock);
        }
      }
      return;
    }

    const k = m.size / WORLD;
    const blockSide = BLOCK * k;
    g.fillStyle(0x2a3350, 1);
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < COLS; r++) {
        const x0 = c * (BLOCK + ROAD) + ROAD;
        const y0 = r * (BLOCK + ROAD) + ROAD;
        // The railway yard is no block: it is drawn as the line it holds.
        if (r === RAIL_ROW && x0 + BLOCK <= RAIL_TO) continue;
        g.fillRect(m.x + x0 * k, m.y + y0 * k, blockSide, blockSide);
      }
    }

    // The line across the top of the city, with the two streets it crosses.
    g.fillStyle(0x6b7488, 1);
    g.fillRect(
      m.x + RAIL_FROM * k,
      m.y + (RAIL_Y - 2) * k,
      (RAIL_TO - RAIL_FROM) * k,
      Math.max(1.5, 4 * k)
    );
  }

  // What moves over the city: cash in green, police in pink, and the car last
  // of all as a bright dot with a glow round it. Screen space, so the map sits
  // in the corner on a phone and on a computer alike.
  drawMinimapDots() {
    const g = this.mapDotsGfx;
    const m = this.mapRect;
    if (!m || !this.cashGroup || !this.policeGroup) return;

    g.clear();
    // Only what is in the same city as the car is drawn: anything on the other
    // side of the tunnel is off the edge of this map and is left out.
    const far = this.inFar;
    const ox = far ? FAR_X : 0;
    const k = m.size / (far ? FAR_W : WORLD);
    const dot = (x, y, r) => {
      const mx = m.x + (x - ox) * k;
      const my = m.y + y * k;
      if (mx < m.x || mx > m.x + m.size || my < m.y || my > m.y + m.size) return;
      g.fillCircle(mx, my, r);
    };

    g.fillStyle(0x2bff6b, 1);
    this.cashGroup.getChildren().forEach((coin) => {
      if (coin.active) dot(coin.x, coin.y, 2);
    });

    // The garages: a small amber square at each door while it is ready to hide
    // the car, dimmed while it is shuttered, and a bigger one for the home garage.
    // They belong to the home city, so they are only drawn while the car is there.
    const garageDot = (x, y, size, lit) => {
      const mx = m.x + (x - ox) * k;
      const my = m.y + y * k;
      if (mx < m.x || mx > m.x + m.size || my < m.y || my > m.y + m.size) return;
      g.fillStyle(0xffb43c, lit ? 0.95 : 0.3);
      g.fillRect(mx - size / 2, my - size / 2, size, size);
    };
    if (!far) {
      (this.garages || []).forEach((gar) => {
        garageDot(gar.trigger.x, gar.trigger.y, 3.6, gar.open);
      });
      if (this.homeBay) {
        const hb = this.homeBay;
        garageDot((hb.x0 + hb.x1) / 2, hb.y1, 5.6, true);
      }
    }

    // The key places of the run, each with its own mark, in the city the car is
    // in: Sal's corner as a green house — the one place on the map with a roof —
    // the bag's drop-off as a violet diamond, the bank as a gold square, the
    // spray shop as a magenta square and the tunnel mouth as a cyan bar.
    const place = (x, y, draw) => {
      const mx = m.x + (x - ox) * k;
      const my = m.y + y * k;
      if (mx < m.x || mx > m.x + m.size || my < m.y || my > m.y + m.size) return;
      draw(mx, my);
    };
    if (this.salDoor) {
      place(this.salDoor.x, this.salDoor.y, (mx, my) => {
        g.fillStyle(0x2bff6b, 0.95);
        g.fillRect(mx - 2.6, my - 0.6, 5.2, 3.2);
        g.fillTriangle(mx - 3.4, my - 0.4, mx, my - 3.8, mx + 3.4, my - 0.4);
      });
    }
    // The violet diamond of the bag's drop-off, while the bag is in the boot.
    if (this.job && this.job.stage === 'run' && this.job.drop) {
      place(this.job.drop.x, this.job.drop.y, (mx, my) => {
        g.fillStyle(0xb388ff, 0.95);
        g.fillTriangle(mx, my - 4.6, mx + 4.6, my, mx, my + 4.6);
        g.fillTriangle(mx, my - 4.6, mx - 4.6, my, mx, my + 4.6);
      });
    }
    (far ? (this.banks || []).slice(1) : (this.banks || []).slice(0, 1)).forEach((bank) => {
      place(bank.at.x, bank.at.y, (mx, my) => {
        g.fillStyle(0xffd23f, bank.done ? 0.35 : 0.95);
        g.fillRect(mx - 3, my - 3, 6, 6);
      });
    });
    (far ? (this.sprays || []).slice(1) : (this.sprays || []).slice(0, 1)).forEach((shop) => {
      place(shop.at.x, shop.at.y, (mx, my) => {
        g.fillStyle(0xff2e88, shop.open ? 0.95 : 0.35);
        g.fillRect(mx - 3, my - 3, 6, 6);
      });
    });
    const mouth = far ? this.tunnelFar : this.tunnelHome;
    if (mouth) {
      place(mouth.x, mouth.y, (mx, my) => {
        g.fillStyle(0x00e5ff, 0.9);
        g.fillRect(mx - 1.5, my - 6, 3, 12);
      });
    }

    // The spare wheel, as a small grey ring, for as long as it is on the street.
    if (this.spare && !this.spare.taken) {
      g.lineStyle(1.6, 0x9aa0ad, 0.95);
      const sx = m.x + (this.spare.x - ox) * k;
      const sy = m.y + this.spare.y * k;
      if (sx >= m.x && sx <= m.x + m.size && sy >= m.y && sy <= m.y + m.size) {
        g.strokeCircle(sx, sy, 3.2);
      }
    }

    g.fillStyle(0xff2e8a, 1);
    this.policeGroup.getChildren().forEach((car) => dot(car.x, car.y, 2.6));

    // The black car after the same money, in a bright red of its own, with a
    // pale ring so it can be found on the map at a glance.
    if (this.rival && !this.rival.away) {
      g.fillStyle(0xf2f4f8, 0.6);
      dot(this.rival.x, this.rival.y, 5.4);
      g.fillStyle(0xff3b5c, 1);
      dot(this.rival.x, this.rival.y, 3.6);
    }

    // A gold dot: the passenger waiting for a car, or where a fare on board has
    // to be taken. There is only ever one of the two.
    if (this.fare) {
      g.fillStyle(0xffd23f, 1);
      if (this.fare.stage === 'waiting') dot(this.fare.at.x, this.fare.at.y, 3.8);
      else if (this.fare.drop) dot(this.fare.drop.x, this.fare.drop.y, 3.8);
    }

    // An orange dot: the restaurant with a bag ready, or where the box has to
    // be taken once it is in the boot.
    if (this.delivery) {
      g.fillStyle(0xff8c3a, 1);
      if (this.delivery.stage === 'waiting' || this.delivery.stage === 'stolen') dot(this.delivery.at.x, this.delivery.at.y, 3.8);
      else if (this.delivery.drop) dot(this.delivery.drop.x, this.delivery.drop.y, 3.8);
    }

    // A gold dot: the bag waiting at Sal's corner, or where a job in the car has
    // to be handed over. It is the one dot the whole night is steered by.
    if (this.job) {
      const at = this.job.stage === 'run' ? this.job.drop : this.job.at;
      if (at) {
        g.fillStyle(0xffd23f, 1);
        dot(at.x, at.y, 4.4);
      }
    }

    // The other courier: a pale orange arrow while it is carrying a bag of its
    // own, pointing the way it is going.
    if (this.courier && this.courier.bag) {
      const cx = m.x + (this.courier.x - ox) * k;
      const cy = m.y + this.courier.y * k;
      if (cx >= m.x && cx <= m.x + m.size && cy >= m.y && cy <= m.y + m.size) {
        const a = this.courier.rotation;
        const s = 5.5;
        g.fillStyle(0xffb37a, 1);
        g.fillTriangle(
          cx + Math.cos(a) * s,
          cy + Math.sin(a) * s,
          cx + Math.cos(a + 2.5) * s,
          cy + Math.sin(a + 2.5) * s,
          cx + Math.cos(a - 2.5) * s,
          cy + Math.sin(a - 2.5) * s
        );
      }
    }

    g.fillStyle(0x00e5ff, 0.35);
    dot(this.player.x, this.player.y, 7);
    g.fillStyle(0xf2f4f8, 1);
    dot(this.player.x, this.player.y, 3.2);

    // What the radar has picked up: a light blue flake when the streets are
    // going to freeze, a pale dash of heat when a summer dusk is sitting on the
    // city. The flake blinks from a few seconds before the ice arrives, so the
    // change is seen before the car feels it.
    const rx = m.x + 12;
    const ry = m.y + 12;
    if (this.season === 'winter') {
      const catching = this.raining || (!this.raining && this.elapsed >= this.nextWeatherAt - ICE_SOON_MS);
      const glow = catching ? 0.45 + 0.55 * Math.abs(Math.sin(this.clock / 220)) : 0.55;
      g.lineStyle(1.6, 0xa8d8ff, glow);
      for (let k = 0; k < 3; k += 1) {
        const a = (Math.PI / 3) * k;
        g.lineBetween(
          rx - Math.cos(a) * 6,
          ry - Math.sin(a) * 6,
          rx + Math.cos(a) * 6,
          ry + Math.sin(a) * 6
        );
      }
    } else {
      g.fillStyle(0xffe6a0, 0.5 + 0.25 * Math.sin(this.clock / 700));
      g.fillRect(rx - 7, ry - 1, 14, 2);
    }
  }
}
