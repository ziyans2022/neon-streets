// Entry point: the Phaser game configuration and nothing else. Gameplay lives
// in scenes under src/scenes/.

import { GameScene } from './scenes/GameScene.js';
import { themeValue } from './theme.js';

// Phaser is a deferred classic script and this is a deferred module, so both run
// after the page has been parsed, in the order they appear: the engine is here
// by the time this runs. If it is not, it never loaded, and the page says so
// rather than leaving a load that has failed looking merely slow.
if (!window.Phaser) {
  const loading = document.getElementById('loading');
  if (loading) loading.textContent = 'COULD NOT START · RELOAD THE PAGE';
  throw new Error('Phaser did not load');
}

// Two frames are let through before the engine is built, so the loading line
// is painted on the page first: the engine and the icons take a moment to set
// up, and a page with nothing drawn on it reads as one that failed to load.
await new Promise((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(resolve));
});

// On window so the running game can be inspected from outside the module graph.
window.game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'stage',
  backgroundColor: themeValue('--bg'),

  scale: {
    // The panel can be any shape, a phone's or a wide window's, and can change
    // size, so the game fills whatever it is given rather than assuming a
    // fixed resolution.
    // Scenes read this.scale.gameSize instead of hardcoding width and height.
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },

  // Arcade physics is set up but idle: gravity is zero until a scene asks for
  // it, so a game that does not need physics pays nothing for it being here.
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: 0 },
      debug: false
    }
  },

  input: {
    // Phaser tracks one pointer by default, which silently breaks on-screen
    // controls: holding a direction pad and tapping jump is two fingers down
    // at once, and the second tap would never register.
    activePointers: 3
  },

  scene: [GameScene]
});
