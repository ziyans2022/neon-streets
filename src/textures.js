// Every sprite and colour the game uses. Sprites are drawn in code once, at
// start, and kept as textures. Nothing here is taken from any other game.

export const PALETTE = {
  ground: 0x0b0d17,
  road: 0x1a1e2d,
  pavement: 0x1f2434,
  kerb: 0x323a52,
  roadLine: 0xf5d90a,
  buildings: [0x303c54, 0x3d314c, 0x28464a, 0x343047],
  neon: [0x00e5ff, 0xff2e88, 0xffd23f, 0x7cff6b]
};

// The coats the people on foot wear: one set of colours each, drawn into its
// own pair of walking frames.
const COATS = [
  { coat: 0xd8a33c, sleeve: 0xb5852c, hair: 0x2b1d14, skin: 0xf0c39a },
  { coat: 0x4fb3a6, sleeve: 0x39897f, hair: 0x1b1f38, skin: 0xa9714a },
  { coat: 0xb3528a, sleeve: 0x8c3a6b, hair: 0x6b4a2a, skin: 0xf0c39a }
];

export const PED_VARIANTS = COATS.length;

// The paint the civilian cars come in: the car itself is drawn pale, so a tint
// gives each one its own colour.
export const TRAFFIC_TINTS = [0xffb020, 0x9d7bff, 0x6bd0ff, 0xff6f61, 0x7cff9b];

/// Draws the textures the game needs: 'player', 'police', 'cash' and two
/// walking frames for each of the PED_VARIANTS coats on foot. Safe to call
/// again; it does nothing once the textures exist.
export function makeTextures(scene) {
  if (scene.textures.exists('player')) return;

  const g = scene.make.graphics({ x: 0, y: 0, add: false });

  // ---- The materials the city is made of -----------------------------------

  // The street, as a tile the whole city is floored with: dark asphalt, fine
  // grain and the faint streaks of wear a lane gets. It is drawn at 128 and
  // tiled, so a phone draws it as often as it needs rather than holding one
  // picture of the whole city.
  g.fillStyle(PALETTE.road, 1);
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i += 1) {
    const x = Math.floor(Math.random() * 128);
    const y = Math.floor(Math.random() * 128);
    const light = Math.random() < 0.5;
    g.fillStyle(light ? 0x2b3146 : 0x0d1018, 0.05 + Math.random() * 0.11);
    g.fillRect(x, y, Math.random() < 0.3 ? 2 : 1, 1);
  }
  for (let i = 0; i < 14; i += 1) {
    g.fillStyle(0x000000, 0.05 + Math.random() * 0.05);
    g.fillRect(Math.floor(Math.random() * 110), Math.floor(Math.random() * 128), 8 + Math.floor(Math.random() * 20), 1);
  }
  g.generateTexture('asphalt', 128, 128);
  g.clear();

  // Bake the paint into the roof textures so Canvas and WebGL draw the same
  // colours. The parapet catches light from the north-west.
  PALETTE.buildings.forEach((color, index) => {
    g.fillStyle(color, 1);
    g.fillRect(0, 0, 128, 128);
    g.lineStyle(1, 0xc7ddff, 0.09);
    for (let offset = 16; offset < 128; offset += 32) {
      g.lineBetween(offset, 5, offset, 123);
      g.lineBetween(5, offset, 123, offset);
    }
    g.lineStyle(5, 0x080b16, 0.46);
    g.lineBetween(125, 4, 125, 125);
    g.lineBetween(4, 125, 125, 125);
    g.lineStyle(2, 0xc7ddff, 0.22);
    g.lineBetween(4, 3, 124, 3);
    g.lineBetween(3, 4, 3, 124);
    g.generateTexture('roof-' + index, 128, 128);
    g.clear();
  });

  // Reusable pools of amber streetlight and a soft, tapered headlamp.
  const pool = document.createElement('canvas');
  pool.width = pool.height = 96;
  const poolCtx = pool.getContext('2d');
  const amber = poolCtx.createRadialGradient(48, 48, 2, 48, 48, 48);
  amber.addColorStop(0, 'rgba(255, 195, 113, 0.3)');
  amber.addColorStop(0.46, 'rgba(255, 170, 93, 0.12)');
  amber.addColorStop(1, 'rgba(255, 170, 93, 0)');
  poolCtx.fillStyle = amber;
  poolCtx.fillRect(0, 0, 96, 96);
  scene.textures.addCanvas('street-pool', pool);

  const beam = document.createElement('canvas');
  beam.width = 216;
  beam.height = 88;
  const beamCtx = beam.getContext('2d');
  const pixels = beamCtx.createImageData(beam.width, beam.height);
  for (let x = 0; x < beam.width; x += 1) {
    const distance = x / (beam.width - 1);
    const halfWidth = 5 + 37 * distance;
    const core = Math.max(0, 1 - distance * 2.4) ** 2;
    const brightness = 128 * (1 - distance) ** 1.85 + 70 * core;
    for (let y = 0; y < beam.height; y += 1) {
      const falloff = Math.max(0, 1 - Math.abs(y + 0.5 - beam.height / 2) / halfWidth);
      const offset = (y * beam.width + x) * 4;
      pixels.data[offset] = 255;
      pixels.data[offset + 1] = 238;
      pixels.data[offset + 2] = 198;
      pixels.data[offset + 3] = Math.min(255, brightness * falloff ** 0.78);
    }
  }
  beamCtx.putImageData(pixels, 0, 0);
  scene.textures.addCanvas('headlamp', beam);

  // Reusable white radial glow dot: tint + ADD blend for brake lights, nitro
  // exhaust and siren halos without heavy shaders.
  const dot = document.createElement('canvas');
  dot.width = dot.height = 64;
  const dotCtx = dot.getContext('2d');
  const glow = dotCtx.createRadialGradient(32, 32, 1, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  glow.addColorStop(0.32, 'rgba(255, 255, 255, 0.42)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  dotCtx.fillStyle = glow;
  dotCtx.fillRect(0, 0, 64, 64);
  scene.textures.addCanvas('glow-dot', dot);

  // Top-down coastal palm tree with SE ground shadow and NW-lit fronds.
  const palm = document.createElement('canvas');
  palm.width = palm.height = 64;
  const pctx = palm.getContext('2d');
  pctx.save();
  // Soft shadow cast south-east onto the pavement
  pctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  pctx.beginPath();
  pctx.ellipse(36, 37, 21, 19, 0.35, 0, Math.PI * 2);
  pctx.fill();

  const cx = 30;
  const cy = 30;
  const fronds = 8;
  // Back shadow fronds
  for (let i = 0; i < fronds; i += 1) {
    const a = (i / fronds) * Math.PI * 2 + 0.22;
    const len = i % 2 === 0 ? 24 : 20;
    pctx.save();
    pctx.translate(cx, cy);
    pctx.rotate(a);
    pctx.fillStyle = '#0f4c3b';
    pctx.beginPath();
    pctx.moveTo(0, 0);
    pctx.quadraticCurveTo(len * 0.55, -5.5, len, -0.5);
    pctx.quadraticCurveTo(len * 0.55, 5.5, 0, 0);
    pctx.fill();
    pctx.restore();
  }
  // Main fronds + NW sunlit highlight rib
  for (let i = 0; i < fronds; i += 1) {
    const a = (i / fronds) * Math.PI * 2;
    const len = i % 2 === 0 ? 25 : 21;
    const lit = Math.cos(a + Math.PI * 0.75) > -0.15;
    pctx.save();
    pctx.translate(cx, cy);
    pctx.rotate(a);
    pctx.fillStyle = lit ? '#25a874' : '#187554';
    pctx.beginPath();
    pctx.moveTo(0, 0);
    pctx.quadraticCurveTo(len * 0.52, -4.8, len, 0);
    pctx.quadraticCurveTo(len * 0.52, 4.8, 0, 0);
    pctx.fill();
    pctx.strokeStyle = lit ? 'rgba(130, 255, 196, 0.55)' : 'rgba(60, 190, 140, 0.28)';
    pctx.lineWidth = 1.2;
    pctx.beginPath();
    pctx.moveTo(2, 0);
    pctx.lineTo(len * 0.86, 0);
    pctx.stroke();
    pctx.restore();
  }
  // Crown centre
  pctx.fillStyle = '#5c4028';
  pctx.beginPath();
  pctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
  pctx.fill();
  pctx.fillStyle = '#7dffb3';
  pctx.globalAlpha = 0.4;
  pctx.beginPath();
  pctx.arc(cx - 1, cy - 1, 1.8, 0, Math.PI * 2);
  pctx.fill();
  pctx.restore();
  scene.textures.addCanvas('palm', palm);

  // The edges of the screen: a soft dark frame, drawn with the canvas gradient
  // the graphics tools do not have, so the neon in the middle of the picture
  // carries instead of the screen fading out flat at its corners.
  const vignette = document.createElement('canvas');
  vignette.width = 256;
  vignette.height = 256;
  const vctx = vignette.getContext('2d');
  const shade = vctx.createRadialGradient(128, 128, 54, 128, 128, 160);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(0.62, 'rgba(0, 0, 0, 0.16)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
  vctx.fillStyle = shade;
  vctx.fillRect(0, 0, 256, 256);
  scene.textures.addCanvas('vignette', vignette);

  // Shared sheen/detail pass so every 48x28 car catches the same NW light,
  // with hood creases, glass glint, rear window and wing mirrors.
  const carPolish = (mirrorColor, glassAlpha = 0.28) => {
    // Wing mirrors
    g.fillStyle(mirrorColor, 0.95);
    g.fillRoundedRect(29, 0, 3, 2.5, 1);
    g.fillRoundedRect(29, 25.5, 3, 2.5, 1);
    // NW metallic top-edge highlight & SE underside shade
    g.fillStyle(0xffffff, 0.22);
    g.fillRoundedRect(4, 2, 39, 3, 1.5);
    g.fillStyle(0x090c16, 0.34);
    g.fillRoundedRect(4, 23, 39, 3, 1.5);
    // Hood contour lines
    g.lineStyle(1, 0xffffff, 0.16);
    g.lineBetween(38, 7, 44, 8);
    g.lineBetween(38, 21, 44, 20);
    // Rear window
    g.fillStyle(0x0b1020, 0.92);
    g.fillRoundedRect(7, 6, 5, 16, 2);
    // Windshield diagonal glass glints
    g.lineStyle(1.5, 0xd8f3ff, glassAlpha);
    g.lineBetween(32, 7, 38, 13);
    g.lineStyle(1, 0xd8f3ff, glassAlpha * 0.65);
    g.lineBetween(31, 13, 36, 18);
  };

  // The car taken out on a run, facing right so its rotation is its direction of
  // travel. It is drawn pale so the colour of the chosen car can be tinted over
  // it, with a stripe and dark glass that stay dark whatever the paint.
  g.fillStyle(0xe8edf6, 1);
  g.fillRoundedRect(0, 1, 48, 26, 8);
  g.fillStyle(0x1a2136, 1);
  g.fillRect(6, 12, 22, 4); // the stripe along the roof
  g.fillStyle(0xa9b3c6, 1);
  g.fillRoundedRect(14, 6, 14, 16, 3);
  g.fillStyle(0xffffff, 0.16);
  g.fillRoundedRect(15, 7, 12, 4, 2); // roof sheen
  g.fillStyle(0x0b1020, 1);
  g.fillRoundedRect(30, 5, 11, 18, 3);
  carPolish(0xdbe3f0);
  g.fillStyle(0xfff6d1, 1);
  g.fillRoundedRect(43, 3, 3.5, 6, 1.5);
  g.fillRoundedRect(43, 19, 3.5, 6, 1.5);
  g.fillStyle(0xff2e63, 1);
  g.fillRoundedRect(1.5, 3, 3.5, 6, 1.5);
  g.fillRoundedRect(1.5, 19, 3.5, 6, 1.5);
  g.lineStyle(2, 0x0b0d17, 1);
  g.strokeRoundedRect(1, 1.5, 46, 25, 7);
  g.generateTexture('player', 48, 28);
  g.clear();

  // The police car: white with a blue stripe and a red and blue light bar.
  g.fillStyle(0xf2f4f8, 1);
  g.fillRoundedRect(0, 1, 48, 26, 8);
  g.fillStyle(0x1f4fd8, 1);
  g.fillRect(0, 12, 48, 4);
  g.fillStyle(0x0b1020, 1);
  g.fillRoundedRect(30, 5, 11, 18, 3);
  g.fillStyle(0xd8dee9, 1);
  g.fillRoundedRect(14, 6, 14, 16, 3);
  carPolish(0xe2e8f2);
  g.fillStyle(0xff2e2e, 1);
  g.fillRoundedRect(17, 8, 5, 6, 1.5);
  g.fillStyle(0x3d7bff, 1);
  g.fillRoundedRect(17, 14, 5, 6, 1.5);
  g.fillStyle(0xffffff, 0.7);
  g.fillRect(19, 12, 2, 4);
  g.fillStyle(0xfff6d1, 1);
  g.fillRoundedRect(43, 3, 3.5, 6, 1.5);
  g.fillRoundedRect(43, 19, 3.5, 6, 1.5);
  g.fillStyle(0xff2e44, 1);
  g.fillRoundedRect(1.5, 3, 3.5, 6, 1.5);
  g.fillRoundedRect(1.5, 19, 3.5, 6, 1.5);
  g.lineStyle(2, 0x0b0d17, 1);
  g.strokeRoundedRect(1, 1.5, 46, 25, 7);
  g.generateTexture('police', 48, 28);
  g.clear();

  // A civilian car, drawn pale so a tint can paint it any colour.
  g.fillStyle(0xe4e9f2, 1);
  g.fillRoundedRect(0, 1, 48, 26, 8);
  g.fillStyle(0x0b1020, 1);
  g.fillRoundedRect(28, 5, 12, 18, 3);
  g.fillStyle(0xa9b3c6, 1);
  g.fillRoundedRect(13, 6, 13, 16, 3);
  g.fillStyle(0xffffff, 0.14);
  g.fillRoundedRect(14, 7, 11, 4, 2);
  carPolish(0xd5dce8, 0.22);
  g.fillStyle(0xfff3c4, 1);
  g.fillRoundedRect(43, 3, 3.5, 6, 1.5);
  g.fillRoundedRect(43, 19, 3.5, 6, 1.5);
  g.fillStyle(0xd8465c, 1);
  g.fillRoundedRect(1.5, 3, 3.5, 6, 1.5);
  g.fillRoundedRect(1.5, 19, 3.5, 6, 1.5);
  g.lineStyle(2, 0x0b0d17, 1);
  g.strokeRoundedRect(1, 1.5, 46, 25, 7);
  g.generateTexture('traffic', 48, 28);
  g.clear();

  // A motorcycle with its rider on it, seen from above and facing right, with
  // the wheels down the centre line and the rider straddling the bike. Drawn
  // pale like the cars, so a tint paints it.
  g.fillStyle(0x14161f, 1);
  g.fillRoundedRect(32, 8, 14, 7, 3); // the front wheel
  g.fillRoundedRect(1, 8, 13, 7, 3); // the rear wheel
  g.fillStyle(0xe4e9f2, 1);
  g.fillRoundedRect(8, 7, 30, 9, 4); // the frame, tank and tail
  g.fillStyle(0x8d97ab, 1);
  g.fillRoundedRect(12, 6, 12, 11, 4); // the seat under the rider
  g.fillStyle(0xb9c1d2, 1);
  g.fillRoundedRect(24, 4, 5, 15, 2); // the handlebars
  g.fillStyle(0xd9e0ec, 1);
  g.fillRoundedRect(16, 3, 12, 17, 5); // the rider's shoulders and arms
  g.fillStyle(0xf2f5fa, 1);
  g.fillCircle(23, 11, 4.6); // the helmet
  g.fillStyle(0x1a2030, 0.85);
  g.fillRoundedRect(25, 8, 4, 6, 2); // the visor, looking forward
  g.fillStyle(0xfff3c4, 1);
  g.fillRect(44, 9, 2, 5); // the headlight
  g.fillStyle(0xff3b30, 1);
  g.fillRect(0, 9, 2, 5); // the tail light
  g.lineStyle(1.6, 0x0b0d17, 0.9);
  g.strokeRoundedRect(8, 7, 30, 9, 4);
  g.generateTexture('moto', 47, 23);
  g.clear();

  // The black car that goes after the same money. A near-black car sinks into
  // the dark street and cannot be found, so the body is a charcoal that sits
  // well clear of the tarmac, with a bold red stripe right across it, red tail
  // lights and a red outline: it can be picked out from a way off.
  g.fillStyle(0x39404f, 1);
  g.fillRoundedRect(0, 0, 48, 28, 8);
  g.fillStyle(0x0e1320, 1);
  g.fillRoundedRect(28, 5, 13, 18, 3); // the glass
  g.fillStyle(0x4b5468, 1);
  g.fillRoundedRect(12, 6, 14, 16, 3); // the roof
  g.fillStyle(0xd32638, 1);
  g.fillRect(1, 12, 46, 4); // the stripe, across the whole car
  g.fillStyle(0xfff3c4, 1);
  g.fillRect(43, 3, 3, 6);
  g.fillRect(43, 19, 3, 6);
  g.fillStyle(0xff5548, 1);
  g.fillRect(1, 3, 3, 6);
  g.fillRect(1, 19, 3, 6);
  g.lineStyle(2, 0xff2e4a, 1);
  g.strokeRoundedRect(1, 1, 46, 26, 7);
  g.generateTexture('rival', 48, 28);
  g.clear();

  // A level-crossing barrier: red and white stripes on a slim bar, drawn with
  // its pivot at the left end so it can swing down across a street.
  g.fillStyle(0xf2f4f8, 1);
  g.fillRect(0, 0, 128, 10);
  g.fillStyle(0xd32638, 1);
  for (let x = 0; x < 128; x += 32) g.fillRect(x, 0, 16, 10);
  g.lineStyle(1.5, 0x0b0d17, 0.85);
  g.strokeRect(0.75, 0.75, 126.5, 8.5);
  g.generateTexture('barrier', 128, 10);
  g.clear();

  // A police helicopter seen from above, facing right: the blur of the rotor
  // first, then the tail boom and the body over it.
  g.fillStyle(0xa8d8ff, 0.16);
  g.fillCircle(32, 14, 20);
  g.lineStyle(2, 0xa8d8ff, 0.4);
  g.strokeCircle(32, 14, 20);
  g.lineBetween(4, 8, 60, 20);
  g.lineBetween(4, 20, 60, 8);

  g.fillStyle(0x1f2a44, 1);
  g.fillRect(1, 11, 22, 6); // the tail boom
  g.fillStyle(0xf2f4f8, 1);
  g.fillRoundedRect(18, 5, 26, 18, 8); // the body
  g.fillStyle(0x3d7bff, 1);
  g.fillRect(20, 9, 6, 10); // police livery
  g.fillStyle(0x0b1020, 1);
  g.fillRoundedRect(32, 8, 11, 12, 4); // the canopy
  g.lineStyle(2, 0x0b1020, 1);
  g.strokeRoundedRect(18, 5, 26, 18, 8);
  g.generateTexture('heli', 62, 28);
  g.clear();

  // A soft grey puff of tyre smoke.
  g.fillStyle(0xcfd6e2, 0.4);
  g.fillCircle(16, 16, 15);
  g.fillStyle(0xcfd6e2, 0.5);
  g.fillCircle(16, 16, 9);
  g.generateTexture('smoke', 32, 32);
  g.clear();

  // A bundle of cash.
  g.fillStyle(0x2bb34a, 1);
  g.fillRoundedRect(0, 0, 24, 14, 3);
  g.lineStyle(1.5, 0xb6ffc4, 1);
  g.strokeRoundedRect(2, 2, 20, 10, 2);
  g.fillStyle(0xb6ffc4, 1);
  g.fillCircle(12, 7, 3);
  g.generateTexture('cash', 24, 14);
  g.clear();

  // A take-away bag waiting to be loaded: a paper bag with a folded top and a
  // handle, so a food pick-up reads differently from a passenger's star.
  g.fillStyle(0xf6a04a, 1);
  g.fillRoundedRect(2, 7, 20, 17, 3);
  g.fillStyle(0xffd9a8, 1);
  g.fillRect(2, 7, 20, 4);
  g.lineStyle(2, 0x7a3f0c, 0.95);
  g.strokeRoundedRect(2, 7, 20, 17, 3);
  g.lineBetween(8, 7, 8, 3);
  g.lineBetween(16, 7, 16, 3);
  g.lineBetween(8, 3, 16, 3);
  g.generateTexture('bag', 24, 26);
  g.clear();

  // Someone on foot, drawn in three-quarter view from above so the shape reads
  // as a person and not as an insect: hair and a face, a coat with sleeves and
  // hands, trousers and shoes, and a shadow underfoot. Two frames step the legs
  // and a walk cycle alternates them; the sprite is flipped to walk into a turn.
  const person = (name, lead, c) => {
    // The shadow under the feet, so they stand on the street.
    g.fillStyle(0x000000, 0.3);
    g.fillRoundedRect(2.5, 26, 17, 5, 2.5);

    // Trousers: one leg carries the step, the other is lifted a little.
    const leftH = lead > 0 ? 9 : 7;
    const rightH = lead > 0 ? 7 : 9;
    g.fillStyle(0x232a3d, 1);
    g.fillRoundedRect(6, 19, 5, leftH, 2.5);
    g.fillRoundedRect(12, 19, 5, rightH, 2.5);
    // Shoes at the end of each leg.
    g.fillStyle(0x10141f, 1);
    g.fillRoundedRect(5.5, 16.5 + leftH, 6, 3, 1.5);
    g.fillRoundedRect(11.5, 16.5 + rightH, 6, 3, 1.5);

    // Sleeves hanging at the sides, with hands below them.
    g.fillStyle(c.sleeve, 1);
    g.fillRoundedRect(1, 12, 4.5, 8, 2);
    g.fillRoundedRect(16.5, 12, 4.5, 8, 2);
    g.fillStyle(c.skin, 1);
    g.fillCircle(3.5, 21, 2);
    g.fillCircle(18.5, 21, 2);

    // The coat across the shoulders.
    g.fillStyle(c.coat, 1);
    g.fillRoundedRect(3, 10, 16, 11, 5);
    // An open collar, so the front of the body is clear.
    g.fillStyle(c.sleeve, 1);
    g.fillRoundedRect(9, 11, 4, 8, 2);

    // The neck and head: hair over the crown, the face beneath it, two eyes.
    g.fillStyle(c.skin, 1);
    g.fillRect(9.5, 8, 3, 3);
    g.fillStyle(c.hair, 1);
    g.fillCircle(11, 6.5, 4.9);
    g.fillStyle(c.skin, 1);
    g.fillCircle(11, 9, 3.3);
    g.fillStyle(0x1a1420, 1);
    g.fillCircle(9.6, 9.4, 0.9);
    g.fillCircle(12.4, 9.4, 0.9);

    // A soft rim, to hold the shape together against the street.
    g.lineStyle(1.2, 0x0b0d17, 0.35);
    g.strokeRoundedRect(3, 10, 16, 11, 5);
    g.generateTexture(name, 22, 30);
    g.clear();
  };

  // A few coats, so the pavements look like a crowd rather than one person
  // copied over and over.
  COATS.forEach((c, v) => {
    person(`ped${v}a`, 1, c);
    person(`ped${v}b`, -1, c);
  });

  // The driver on foot, drawn apart from the crowd: a rust-red jacket with a cyan
  // collar, a dark cap, and a cyan ring under the feet, so the figure is the
  // player's wherever it walks. Same size and walk cycle as the pedestrians.
  const driver = (name, lead) => {
    g.lineStyle(1.5, 0x00e5ff, 0.9);
    g.strokeRoundedRect(1.5, 23.5, 19, 7, 3.5);
    g.fillStyle(0x000000, 0.3);
    g.fillRoundedRect(3, 26, 16, 4, 2);

    // Long dark trousers and boots, stepping as the pedestrians do.
    const leftH = lead > 0 ? 9 : 7;
    const rightH = lead > 0 ? 7 : 9;
    g.fillStyle(0x1d2230, 1);
    g.fillRoundedRect(6, 19, 5, leftH, 2);
    g.fillRoundedRect(12, 19, 5, rightH, 2);
    g.fillStyle(0x07080d, 1);
    g.fillRoundedRect(5.5, 16.5 + leftH, 6, 3.5, 1.5);
    g.fillRoundedRect(11.5, 16.5 + rightH, 6, 3.5, 1.5);

    // Leather sleeves, with bare hands below them.
    g.fillStyle(0xb8351c, 1);
    g.fillRoundedRect(0.5, 11, 4.5, 9, 2);
    g.fillRoundedRect(17, 11, 4.5, 9, 2);
    g.fillStyle(0xe9b58c, 1);
    g.fillCircle(2.7, 21, 2);
    g.fillCircle(19.3, 21, 2);

    // A broad jacket with a cyan collar and a white stripe across the chest.
    g.fillStyle(0xff5a36, 1);
    g.fillRoundedRect(2, 9, 18, 13, 5);
    g.fillStyle(0x00e5ff, 1);
    g.fillRoundedRect(8, 9, 6, 6, 2);
    g.fillStyle(0xf2f4f8, 1);
    g.fillRect(4, 17, 14, 1.5);

    // The head: a face under a dark cap with its peak out in front.
    g.fillStyle(0xe9b58c, 1);
    g.fillCircle(11, 8.5, 3.4);
    g.fillStyle(0x161a26, 1);
    g.fillRoundedRect(7, 3.5, 9, 5, 2.5);
    g.fillRect(6, 6.5, 10, 1.6);
    g.fillStyle(0x1a1420, 1);
    g.fillCircle(9.8, 9, 0.8);
    g.fillCircle(12.2, 9, 0.8);

    g.lineStyle(1.2, 0x0b0d17, 0.4);
    g.strokeRoundedRect(2, 9, 18, 13, 5);
    g.generateTexture(name, 22, 30);
    g.clear();
  };
  driver('driver-a', 1);
  driver('driver-b', -1);

  g.destroy();
}
