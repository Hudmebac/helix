// HUD, panels, toasts, modals.

import { clockText, money, WEEKDAYS, clamp } from './util.js';
import { renderMinimap, renderFullMap } from './render.js';

export class UI {
  constructor(game) {
    this.game = game;
    this.panelName = null;
    this.currentBuilding = null;
    this.toastTimer = null;
    this.last = {};
    this.lastFeed = -1;
    this.modalEl = document.getElementById('modal');

    this.el = {
      name: document.getElementById('hud-name'),
      cash: document.getElementById('hud-money'),
      loc: document.getElementById('hud-loc'),
      district: document.getElementById('hud-district'),
      time: document.getElementById('hud-time'),
      day: document.getElementById('hud-day'),
      prompt: document.getElementById('prompt'),
      promptText: document.getElementById('prompt-text'),
      minimap: document.getElementById('minimap'),
      feed: document.getElementById('feed'),
      gigcard: document.getElementById('gigcard'),
      gigBody: document.getElementById('gig-body'),
      toast: document.getElementById('toast'),
      panelTitle: document.getElementById('panel-title'),
      panelBody: document.getElementById('panel-body'),
      panel: document.getElementById('panel'),
      bars: {
        civic: document.getElementById('bar-civic'),
        noto: document.getElementById('bar-noto'),
        heat: document.getElementById('bar-heat'),
        energy: document.getElementById('bar-energy'),
        hunger: document.getElementById('bar-hunger'),
        hygiene: document.getElementById('bar-hygiene'),
      },
      vals: {
        civic: document.getElementById('val-civic'),
        noto: document.getElementById('val-noto'),
        heat: document.getElementById('val-heat'),
      },
    };

    document.getElementById('panel-close').addEventListener('click', () => this.closePanel());
    document.getElementById('open-map').addEventListener('click', () => this.openPanel('map'));
    const saveBtn = document.getElementById('save-game');
    if (saveBtn) saveBtn.addEventListener('click', () => this.game.saveNow(true));
    for (const btn of document.querySelectorAll('#tabs button')) {
      btn.addEventListener('click', () => this.openPanel(btn.dataset.panel));
    }
    for (const btn of document.querySelectorAll('#speed-modes button')) {
      btn.addEventListener('click', () => game.setSpeed(Number(btn.dataset.speed)));
    }
    document.body.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      game.action(btn.dataset.act, btn.dataset.arg);
    });
  }

  // ---------- frame ----------
  update() {
    const g = this.game;
    const p = g.player;
    const set = (key, el, value) => {
      if (this.last[key] === value) return;
      this.last[key] = value;
      el.textContent = value;
    };

    set('cash', this.el.cash, money(p.money));
    set('name', this.el.name, p.name);
    set('time', this.el.time, clockText(g.clockMinutes));
    set('day', this.el.day, `DAY ${g.day} · ${WEEKDAYS[(g.day - 1) % 7]}`);
    set('loc', this.el.loc, g.districtName());
    set('district', this.el.district, g.districtName());

    const bar = (key, el, value) => {
      const v = Math.round(value);
      if (this.last[key] === v) return;
      this.last[key] = v;
      el.style.width = `${clamp(v, 0, 100)}%`;
    };
    bar('bcivic', this.el.bars.civic, p.civic);
    bar('bnoto', this.el.bars.noto, p.notoriety);
    bar('bheat', this.el.bars.heat, p.heat);
    bar('benergy', this.el.bars.energy, p.needs.energy);
    bar('bhunger', this.el.bars.hunger, p.needs.hunger);
    bar('bhygiene', this.el.bars.hygiene, p.needs.hygiene);

    set('vcivic', this.el.vals.civic, String(Math.round(p.civic)));
    set('vnoto', this.el.vals.noto, String(Math.round(p.notoriety)));
    set('vheat', this.el.vals.heat, String(Math.round(p.heat)));

    const label = g.focus ? g.focus.label : '';
    if (this.last.prompt !== label) {
      this.last.prompt = label;
      if (label) {
        this.el.promptText.textContent = label;
        this.el.prompt.classList.remove('hidden');
      } else {
        this.el.prompt.classList.add('hidden');
      }
    }

    if (this.lastFeed !== g.feedVersion) {
      this.lastFeed = g.feedVersion;
      this.el.feed.innerHTML = g.feed.slice(0, 6).map((f) =>
        `<div class="item ${f.tone}"><span class="t">${f.time}</span><span>${f.text}</span></div>`,
      ).join('');
    }

    this.el.gigcard.classList.toggle('hidden', !g.gig);
    if (g.gig) {
      const step = g.gig.stage === 0 ? g.gig.from : g.gig.to;
      const html = `<div class="step"><span class="n">${g.gig.stage === 0 ? '1' : '2'}</span><span>${step.action}</span></div>
        <div class="step"><span class="n">$</span><span>Pays <b>${money(g.gig.pay)}</b></span></div>`;
      if (this.last.gig !== html) {
        this.last.gig = html;
        this.el.gigBody.innerHTML = html;
      }
    }

    renderMinimap(this.el.minimap, g);

    if (this.panelName === 'map') {
      const canvas = document.getElementById('bigmap');
      if (canvas) renderFullMap(canvas, g);
    }
  }

  // ---------- toast / modal ----------
  toast(text, tone = '') {
    const el = this.el.toast;
    el.textContent = text;
    el.className = `toast ${tone}`.trim();
    el.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.add('hidden'), 3800);
  }

  showModal(title, text, actions) {
    this.modalOpen = true;
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-text').innerHTML = text;
    document.getElementById('modal-actions').innerHTML = (actions || [{ label: 'OK', act: 'closeModal' }])
      .map((a) => `<button class="btn ${a.tone || 'primary'}" data-act="${a.act}" data-arg="${a.arg || ''}">${a.label}</button>`)
      .join('');
    this.modalEl.classList.remove('hidden');
  }

  closeModal() {
    this.modalOpen = false;
    this.modalEl.classList.add('hidden');
  }

  // ---------- panels ----------
  openPanel(name) {
    this.panelName = name;
    this.el.panelTitle.textContent = this.titleFor(name);
    this.el.panelBody.innerHTML = this.bodyFor(name);
    this.el.panel.classList.remove('hidden');
    if (name === 'map') {
      requestAnimationFrame(() => {
        const canvas = document.getElementById('bigmap');
        if (canvas) renderFullMap(canvas, this.game);
      });
    }
  }

  closePanel() {
    this.panelName = null;
    this.el.panel.classList.add('hidden');
  }

  refresh() {
    if (!this.panelName) return;
    this.el.panelTitle.textContent = this.titleFor(this.panelName);
    this.el.panelBody.innerHTML = this.bodyFor(this.panelName);
    if (this.panelName === 'map') {
      requestAnimationFrame(() => {
        const canvas = document.getElementById('bigmap');
        if (canvas) renderFullMap(canvas, this.game);
      });
    }
  }

  openInterior(building) {
    this.currentBuilding = building;
    this.panelName = 'interior';
    this.el.panelTitle.textContent = building.label.toUpperCase();
    this.el.panelBody.innerHTML = this.interiorBody(building);
    this.el.panel.classList.remove('hidden');
  }

  titleFor(name) {
    const g = this.game;
    switch (name) {
      case 'market': return 'PROPERTY & BUSINESS';
      case 'cases': return 'CASE BOARD';
      case 'jobs': return 'CONTRACTS';
      case 'map': return 'CITY MAP';
      case 'help': return 'HOW THE CITY WORKS';
      case 'interior': return this.currentBuilding ? this.currentBuilding.label.toUpperCase() : 'INTERIOR';
      default: return name.toUpperCase();
    }
  }

  bodyFor(name) {
    switch (name) {
      case 'market': return this.marketBody();
      case 'cases': return this.casesBody();
      case 'jobs': return this.jobsBody();
      case 'map': return this.mapBody();
      case 'help': return this.helpBody();
      case 'interior': return this.interiorBody(this.currentBuilding);
      default: return '';
    }
  }

  marketBody() {
    const g = this.game;
    const offers = g.economy.offers();
    const cash = g.player.money;

    const rows = offers.map((o) => {
      const b = o.building;
      const income = o.kind === 'business'
        ? ` · <span>${money(o.income)}/day gross · ${o.staff} staff</span>`
        : '';
      const cls = cash >= o.price ? 'primary' : '';
      return `<div class="row-item">
        <div class="grow">
          <div class="title">${b.label}</div>
          <div class="meta">${b.spec.label} · ${g.economy.districtName(b.district)} · ${o.kind}${income}</div>
        </div>
        <div class="price">${money(o.price)}</div>
        <button class="btn ${cls}" data-act="buyOffer" data-arg="${b.id}" ${cash >= o.price ? '' : 'disabled'}>BUY</button>
      </div>`;
    }).join('') || '<div class="empty">Everything on the market is owned. Come back after the next cycle.</div>';

    const ownedProps = g.player.properties.map((o) =>
      `<div class="row-item"><div class="grow"><div class="title">${o.building.label}</div>
        <div class="meta">${g.economy.districtName(o.building.district)} · property</div></div>
        <div class="price">${money(o.value)}</div></div>`).join('');

    const ownedBiz = g.player.businesses.map((o) =>
      `<div class="row-item"><div class="grow"><div class="title">${o.building.label}</div>
        <div class="meta">Tier ${o.level} · <span>${money(o.income)}/day gross</span></div></div>
        <button class="btn" data-act="upgrade" data-arg="${o.building.id}" ${o.level >= 4 ? 'disabled' : ''}>
          ${o.level >= 4 ? 'MAXED' : `UPGRADE ${money(Math.round(o.price * 0.28 * o.level))}`}</button></div>`).join('');

    return `
      <div class="section">ON THE MARKET</div>
      ${rows}
      ${ownedProps || ownedBiz ? '<div class="section">YOUR HOLDINGS</div>' : ''}
      ${ownedProps}${ownedBiz}
      <div class="empty" style="margin-top:14px">Businesses pay out every morning at 09:00. Properties can be lived in, and raise your standing.</div>
    `;
  }

  casesBody() {
    const g = this.game;
    const cases = g.crime.cases.slice(0, 12);
    if (!cases.length) {
      return `<div class="empty">No open cases. The precinct has nothing on you.<br><br>
        Crimes are only investigated when somebody sees them. Keep your head down and stay out of sight lines.</div>`;
    }
    const steps = ['reported', 'dispatched', 'investigating', 'suspect', 'warrant'];
    return cases.map((c) => {
      const idx = steps.indexOf(c.state);
      const stepHtml = steps.map((s, i) => {
        const label = ['REPORTED', 'DISPATCHED', 'CANVASSING', 'SUSPECT ID', 'WARRANT'][i];
        let cls = '';
        if (c.state === 'closed') cls = i <= 3 ? 'done' : '';
        else if (c.state === 'cold') cls = i === 0 ? 'done' : '';
        else if (i < idx) cls = 'done';
        else if (i === idx) cls = s === 'warrant' ? 'alert' : 'active';
        return `<span class="s ${cls}">${label}</span>`;
      }).join('');
      const witnesses = c.witnesses.length
        ? `Witnesses: <b>${c.witnesses.slice(0, 4).join(', ')}</b>`
        : 'No witnesses on record';
      const evidence = c.evidence.length ? ` · Evidence: ${c.evidence.length}` : '';
      const note = c.notes.length ? `<div class="memlist">${c.notes.slice(-3).map((n) => `<div class="m">${n}</div>`).join('')}</div>` : '';
      return `<div class="row-item" style="display:block">
        <div class="casehead">
          <span class="caseid">#${c.id}</span>
          <span class="title" style="flex:1">${c.label}</span>
          <span class="pill ${c.state}">${c.state.toUpperCase()}</span>
        </div>
        <div class="meta" style="margin-top:6px">${witnesses}${evidence}</div>
        <div class="steps">${stepHtml}</div>
        ${note}
      </div>`;
    }).join('');
  }

  jobsBody() {
    const g = this.game;
    const p = g.player;
    if (g.gig) {
      const step = g.gig.stage === 0 ? g.gig.from : g.gig.to;
      return `<div class="section">ACTIVE CONTRACT</div>
        <div class="row-item" style="display:block">
          <div class="title">${g.gig.title}</div>
          <div class="meta">${step.action}</div>
          <div class="meta">Pays <span>${money(g.gig.pay)}</span> · deadline ${clockText(g.gig.deadline % 1440)}</div>
        </div>
        <div class="empty" style="margin-top:12px">Follow the amber marker. Press E at the destination.</div>`;
    }

    const canWork = !!p.vehicle;
    const card = (kind, title, pay, desc) => `<div class="row-item">
      <div class="grow"><div class="title">${title}</div><div class="meta">${desc}</div></div>
      <div class="price">${money(pay)}+</div>
      <button class="btn primary" data-act="acceptGig" data-arg="${kind}" ${canWork ? '' : 'disabled'}>ACCEPT</button>
    </div>`;

    return `
      <div class="section">HONEST WORK</div>
      ${card('courier', 'Courier run', 110, 'Collect a parcel from the freight depot and deliver it across town.')}
      ${card('taxi', 'Ride service', 90, 'Pick up a fare and drive them to their destination. Tips for speed.')}
      <div class="section">OFF THE BOOKS</div>
      ${card('smuggle', 'Smuggling run', 1400, 'Move a crate from the industrial estate to the port. No paperwork, real risk.')}
      ${canWork ? '' : '<div class="empty">You need a vehicle for contract work. Check the dealership or a kerb near you.</div>'}
      <div class="empty" style="margin-top:14px">Every contract starts at the pickup marker. Cash is paid on delivery — late deliveries pay half.</div>
    `;
  }

  mapBody() {
    const g = this.game;
    return `
      <canvas id="bigmap" width="760" height="760" style="width:100%;max-width:760px;display:block;margin:0 auto;border-radius:8px"></canvas>
      <div class="empty" style="margin-top:12px">
        ${g.districtName()} · ${g.streetAt(g.player.x, g.player.y)}<br>
        Amber blocks are businesses, green blocks are property for sale, coloured dots are landmarks
        (precinct, dealership, salvage yard, freight depot, garage).
      </div>`;
  }

  helpBody() {
    return `
      <div class="section">CONTROLS</div>
      <div class="row-item" style="display:block"><div class="meta">
        <b>WASD</b> walk / drive · <b>Shift</b> sprint · <b>E</b> interact · <b>V</b> vandalise ·
        <b>M</b> map · <b>B</b> market · <b>C</b> case board · <b>J</b> contracts · <b>Esc</b> pause
      </div></div>
      <div class="section">THE THREE PILLARS</div>
      <div class="row-item" style="display:block"><div class="meta">
        <b>Standing</b> — how the city sees you. Rises with work, ownership and good deeds; falls with crime.<br>
        <b>Notoriety</b> — how much the city talks about you. Crime raises it; it decays slowly.<br>
        <b>Heat</b> — active police attention. Reports, witnesses and warrants push it up.
      </div></div>
      <div class="section">THE CHAIN OF CONSEQUENCE</div>
      <div class="row-item" style="display:block"><div class="meta">
        A crime is committed → someone sees it → a report is filed → a patrol is dispatched →
        the scene is canvassed → a suspect is identified → a warrant is issued → they come for you.<br><br>
        Nobody sees it, nothing happens. Break line of sight, change vehicles, stay indoors, or settle the
        warrant at the precinct before it becomes an arrest.
      </div></div>
      <div class="section">A LIVING CITY</div>
      <div class="row-item" style="display:block"><div class="meta">
        Every citizen has a home, a job, a routine and a memory. They walk to work, run errands and drink
        in the evening. They remember what you did, and their opinion feeds the standing of the district
        they live and work in.
      </div></div>
      <div class="section">SESSION</div>
      <div class="row-item">
        <div class="grow"><div class="title">Save now</div>
          <div class="meta">The city also autosaves every 12 seconds and whenever you leave the tab.</div></div>
        <button class="btn primary" data-act="save">SAVE</button>
      </div>
      <div class="row-item">
        <div class="grow"><div class="title">Start a new game</div>
          <div class="meta">Deletes your save and regenerates the city from its seed.</div></div>
        <button class="btn danger" data-act="newGame">NEW GAME</button>
      </div>
    `;
  }

  interiorBody(b) {
    if (!b) return '';
    const g = this.game;
    const acts = g.interiorActions(b);
    const rows = acts.map((a) => `<div class="row-item">
      <div class="grow"><div class="title">${a.label}</div>${a.note ? `<div class="meta">${a.note}</div>` : ''}</div>
      ${a.price ? `<div class="price">${money(a.price)}</div>` : ''}
      <button class="btn ${a.tone || ''}" data-act="${a.act}" data-arg="${a.arg || ''}" ${a.disabled ? 'disabled' : ''}>${a.button || 'DO IT'}</button>
    </div>`).join('');

    let extra = '';
    if (b === g.world.dealership) {
      extra = `<div class="section">SHOWROOM</div>` + g.economy.dealer.map((d, i) => `<div class="row-item">
        <div class="grow"><div class="title">${d.label}</div>
          <div class="meta">Top speed ${Math.round(d.spec.max * 0.32)} km/h · ${
            d.spec.max > 350 ? 'very fast' : d.spec.max > 300 ? 'quick' : 'steady'}</div></div>
        <div class="price">${money(d.price)}</div>
        <button class="btn ${g.player.money >= d.price ? 'primary' : ''}" data-act="buyVehicle" data-arg="${i}"
          ${g.player.money >= d.price ? '' : 'disabled'}>BUY</button>
      </div>`).join('');
    }

    if (b === g.player.home) {
      extra += `<div class="section">YOUR HOME</div>
        <div class="empty">Sleeping restores energy and moves the clock to 07:00. Your home is also a place
        the police will look for you when a warrant is active.</div>`;
    }

    const standing = g.economy.districtStanding(b.district);
    return `<div class="section">${b.spec.label} · ${g.economy.districtName(b.district)}</div>
      <div class="row-item" style="display:block"><div class="meta">
        ${b.address || ''} · district standing <b>${Math.round(standing)}</b>/100
      </div></div>
      <div class="section">ACTIONS</div>
      ${rows || '<div class="empty">Nothing to do here.</div>'}
      ${extra}
      <div class="empty" style="margin-top:12px">Press Esc to leave.</div>`;
  }
}
