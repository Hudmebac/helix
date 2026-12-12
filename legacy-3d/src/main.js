// Boot.

import { Game } from './game.js';
import { readSave } from './save.js';
import { money } from './util.js';

const canvas = document.getElementById('stage');
const game = new Game(canvas);

const beginEl = document.getElementById('begin');
const newGameEl = document.getElementById('newgame');
const savelineEl = document.getElementById('saveline');
const introEl = document.getElementById('intro');
const save = readSave();

if (save) {
  beginEl.textContent = 'CONTINUE';
  newGameEl.classList.remove('hidden');
  const bags = (save.inventory && save.inventory.slots ? save.inventory.slots.length : 0);
  savelineEl.textContent = `SAVED SESSION · DAY ${save.day} · ${money(save.player.money)} · ${bags} item${bags === 1 ? '' : 's'}`;
  savelineEl.classList.remove('hidden');
}

function dismissIntro() {
  introEl.style.transition = 'opacity 0.4s ease';
  introEl.style.opacity = '0';
  setTimeout(() => introEl.remove(), 420);
  document.getElementById('hud').classList.remove('hidden');
}

beginEl.addEventListener('click', () => {
  dismissIntro();
  if (save) {
    game.loadSave();
    game.start(true);
  } else {
    game.start();
  }
});

newGameEl.addEventListener('click', () => {
  game.wipeSave();
});

window.__reputation = game;
