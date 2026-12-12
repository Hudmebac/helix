// Boot.

import { Game } from './game.js';
import { readSave, clearSave } from './save.js';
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
  const openCases = (save.cases || []).filter((c) => c.state !== 'closed' && c.state !== 'cold').length;
  const businesses = (save.holdings && save.holdings.businesses ? save.holdings.businesses.length : 0);
  savelineEl.textContent =
    `SAVED SESSION · DAY ${save.day} · ${money(save.player.money)} · ` +
    `${businesses} ${businesses === 1 ? 'business' : 'businesses'} · ${openCases} open ${openCases === 1 ? 'case' : 'cases'}`;
  savelineEl.classList.remove('hidden');
}

function dismissIntro() {
  introEl.style.transition = 'opacity 0.35s ease';
  introEl.style.opacity = '0';
  setTimeout(() => introEl.remove(), 360);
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
  clearSave();
  window.location.reload();
});

window.__reputation = game;
