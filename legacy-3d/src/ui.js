// HUD, panels, shop, inventory, sat-nav.

import { clockText, money, WEEKDAYS, clamp, formatDistance } from './util.js';
import { ITEMS, SHOP_CATEGORIES, WEAPON_ORDER, TECH_NODES, QUALITY, STATION } from './config.js';
import { BUILD_KINDS } from './station.js';

export class UI {
  constructor(game) {
    this.game = game;
    this.panelName = null;
    this.currentBuilding = null;
    this.modalOpen = false;
    this.last = {};
    this.lastFeed = -1;
    this.toastTimer = null;
    this.mapBase = null;

    const $ = (id) => document.getElementById(id);
    this.el = {
      name: $('hud-name'), cash: $('hud-money'), time: $('hud-time'), day: $('hud-day'),
      district: $('hud-district'), feed: $('feed'), prompt: $('prompt'), promptText: $('prompt-text'),
      minimap: $('minimap'),       toast: $('toast'), panel: $('panel'), panelTitle: $('panel-title'),
      panelBody: $('panel-body'), modal: $('modal'), weapon: $('weapon-name'), ammo: $('weapon-ammo'),
      pop: $('hud-pop'), popCap: $('hud-pop-cap'), mat: $('hud-mat'), cred: $('hud-cred'), builds: $('hud-builds'),
      navBanner: $('nav-banner'), navText: $('nav-text'), navDist: $('nav-dist'),
      goals: $('goals'),
    };
    this.bars = {
      civic: $('bar-civic'), noto: $('bar-noto'), heat: $('bar-heat'), hp: $('bar-hp'),
      energy: $('bar-energy'), hunger: $('bar-hunger'), hygiene: $('bar-hygiene'),
    };
    this.vals = { civic: $('val-civic'), noto: $('val-noto'), heat: $('val-heat') };

    $('panel-close').addEventListener('click', () => this.closePanel());
    for (const btn of document.querySelectorAll('#speed-modes button')) {
      btn.addEventListener('click', () => game.setSpeed(Number(btn.dataset.speed)));
    }
    for (const btn of document.querySelectorAll('[data-panel]')) {
      btn.addEventListener('click', () => this.openPanel(btn.dataset.panel));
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
      if (this.last[key] === value || !el) return;
      this.last[key] = value;
      el.textContent = value;
    };
    set('cash', this.el.cash, money(p.money));
    set('time', this.el.time, clockText(g.clockMinutes));
    set('day', this.el.day, `DAY ${g.day} · ${WEEKDAYS[(g.day - 1) % 7]}`);
    set('district', this.el.district, g.districtName());

    const st = g.station;
    if (st) {
      set('pop', this.el.pop, String(Math.round(st.population)));
      set('popcap', this.el.popCap, `/${Math.round(st.popCap)}`);
      set('mat', this.el.mat, String(Math.round(st.materials)));
      set('cred', this.el.cred, String(Math.round(st.credits)));
      set('builds', this.el.builds, String(st.builds.length));
      if (this.panelName === 'station') {
        const now = performance.now();
        if (!this.lastStationPaint || now - this.lastStationPaint > 700) {
          this.lastStationPaint = now;
          this.refresh();
        }
      }
    }

    const bar = (key, el, v) => {
      if (!el) return;
      const x = Math.round(clamp(v, 0, 100));
      if (this.last[key] === x) return;
      this.last[key] = x;
      el.style.width = `${x}%`;
    };
    bar('b-civic', this.bars.civic, p.civic);
    bar('b-noto', this.bars.noto, p.notoriety);
    bar('b-heat', this.bars.heat, p.heat);
    bar('b-hp', this.bars.hp, p.hp);
    bar('b-energy', this.bars.energy, p.needs.energy);
    bar('b-hunger', this.bars.hunger, p.needs.hunger);
    bar('b-hygiene', this.bars.hygiene, p.needs.hygiene);
    set('v-civic', this.vals.civic, String(Math.round(p.civic)));
    set('v-noto', this.vals.noto, String(Math.round(p.notoriety)));
    set('v-heat', this.vals.heat, String(Math.round(p.heat)));

    const car = g.player.vehicle;
    const weapon = g.equipped ? ITEMS[g.equipped] : null;
    if (this.el.goals) {
      const now = performance.now();
      if (!this.lastGoalsAt || now - this.lastGoalsAt > 900) {
        this.lastGoalsAt = now;
        this.el.goals.innerHTML = g.nextSteps().map((s) => `<div class="goalrow">
          <div class="grow"><div class="gt">${s.text}</div><div class="gm">${s.sub}</div></div>
          <button class="btn ${s.hot ? 'danger' : 'primary'}" data-act="${s.act}" data-arg="${s.arg ?? ''}">GO</button>
        </div>`).join('');
      }
    }

    if (car) {
      set('weapon', this.el.weapon, car.label);
      set('ammo', this.el.ammo, `HULL ${Math.round((1 - car.damage) * 100)}% · ${Math.round(Math.abs(car.speed) * 3.6)} km/h`);
    } else {
      set('weapon', this.el.weapon, weapon ? weapon.name : 'Fists');
      const ammoText = weapon && weapon.ranged ? `${g.inventory.rounds[weapon.ammo] || 0} rds` : '';
      set('ammo', this.el.ammo, ammoText);
    }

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
      this.el.feed.innerHTML = g.feed.slice(0, 6)
        .map((f) => `<div class="item ${f.tone}"><span class="t">${f.time}</span><span>${f.text}</span></div>`)
        .join('');
    }

    const nav = g.nav;
    if (nav) {
      this.el.navBanner.classList.remove('hidden');
      const hint = g.navHint();
      set('navText', this.el.navText, hint ? hint.text : nav.label);
      set('navDist', this.el.navDist, `${formatDistance(nav.distance || 0)} · ${nav.label}`);
    } else {
      this.el.navBanner.classList.add('hidden');
    }

    this.drawMinimap();
  }

  drawMinimap() {
    const g = this.game;
    const canvas = this.el.minimap;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    if (!this.mapBase) this.mapBase = this.buildMapBase(480);

    const extent = g.net.extent + 30;
    const scale = size / (extent * 2);
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0b0f12';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(this.mapBase, 0, 0, size, size);

    const toMap = (x, z) => [size / 2 + x * scale, size / 2 + z * scale];

    if (g.nav && g.nav.route) {
      ctx.strokeStyle = 'rgba(57,216,239,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      g.nav.route.forEach((p, i) => {
        const [mx, my] = toMap(p.x, p.z);
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.stroke();
    }

    for (const u of g.crime.units) {
      const [mx, my] = toMap(u.vehicle.x, u.vehicle.z);
      ctx.fillStyle = '#e2543f';
      ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
    }
    if (!g.player.vehicle && g.homeCar) {
      const [cx, cy] = toMap(g.homeCar.x, g.homeCar.z);
      ctx.strokeStyle = '#39d8ef';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 2.5, cy - 2.5, 5, 5);
    }

    const [px, py] = toMap(g.player.x, g.player.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-g.player.heading + Math.PI);
    ctx.fillStyle = '#39d8ef';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(4, 4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  buildMapBase(size) {
    const g = this.game;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const extent = g.net.extent + 30;
    const scale = size / (extent * 2);
    ctx.fillStyle = '#12171c';
    ctx.fillRect(0, 0, size, size);

    for (const b of g.city.buildings) {
      if (b.kind === 'house' || b.kind === 'block') continue;
      ctx.fillStyle = b.shop ? 'rgba(232,176,75,0.30)' : 'rgba(120,140,160,0.16)';
      const w = Math.max(2, b.w * scale);
      const d = Math.max(2, b.d * scale);
      ctx.fillRect(size / 2 + b.x * scale - w / 2, size / 2 + b.z * scale - d / 2, w, d);
    }
    for (const e of g.net.edges) {
      ctx.strokeStyle = e.type === 'motorway' ? '#4a5560' : '#39434d';
      ctx.lineWidth = e.type === 'motorway' ? 3.4 : e.type === 'dual' ? 2.4 : 1.4;
      ctx.beginPath();
      e.pts.forEach((p, i) => {
        const x = size / 2 + p.x * scale;
        const y = size / 2 + p.z * scale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    return canvas;
  }

  // ---------- toast / modal / panel ----------
  toast(text, tone = '') {
    const el = this.el.toast;
    el.textContent = text;
    el.className = `toast ${tone}`.trim();
    el.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.add('hidden'), 3600);
  }

  showModal(title, text, actions) {
    this.modalOpen = true;
    document.exitPointerLock?.();
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-text').innerHTML = text;
    document.getElementById('modal-actions').innerHTML = (actions || [{ label: 'OK', act: 'closeModal' }])
      .map((a) => `<button class="btn ${a.tone || 'primary'}" data-act="${a.act}" data-arg="${a.arg ?? ''}">${a.label}</button>`)
      .join('');
    this.el.modal.classList.remove('hidden');
  }

  closeModal() {
    this.modalOpen = false;
    this.el.modal.classList.add('hidden');
  }

  openPanel(name) {
    this.panelName = name;
    this.el.panelTitle.textContent = this.titleFor(name);
    this.el.panelBody.innerHTML = this.bodyFor(name);
    this.el.panel.classList.remove('hidden');
    document.exitPointerLock?.();
    if (name === 'nav') requestAnimationFrame(() => this.drawNavMap());
  }

  openInterior(building) {
    this.currentBuilding = building;
    this.panelName = 'interior';
    this.el.panelTitle.textContent = building.label.toUpperCase();
    this.el.panelBody.innerHTML = this.interiorBody(building);
    this.el.panel.classList.remove('hidden');
    document.exitPointerLock?.();
  }

  openShop(building) {
    this.currentBuilding = building;
    this.panelName = 'shop';
    this.el.panelTitle.textContent = (building.shop ? building.shop.name : building.label).toUpperCase();
    this.el.panelBody.innerHTML = this.shopBody(building);
    this.el.panel.classList.remove('hidden');
    document.exitPointerLock?.();
  }

  closePanel() {
    this.panelName = null;
    this.el.panel.classList.add('hidden');
  }

  refresh() {
    if (!this.panelName) return;
    this.el.panelTitle.textContent = this.titleFor(this.panelName);
    this.el.panelBody.innerHTML = this.bodyFor(this.panelName);
    if (this.panelName === 'nav') requestAnimationFrame(() => this.drawNavMap());
  }

  titleFor(name) {
    switch (name) {
      case 'inventory': return 'INVENTORY';
      case 'nav': return 'SAT NAV';
      case 'market': return 'PROPERTY & BUSINESS';
      case 'jobs': return 'CONTRACTS';
      case 'station': return 'STATION CONTROL';
      case 'help': return 'HOW THE STATION WORKS';
      case 'shop': return this.currentBuilding && this.currentBuilding.shop ? this.currentBuilding.shop.name.toUpperCase() : 'SHOP';
      case 'interior': return this.currentBuilding ? this.currentBuilding.label.toUpperCase() : 'INTERIOR';
      default: return String(name).toUpperCase();
    }
  }

  bodyFor(name) {
    switch (name) {
      case 'inventory': return this.inventoryBody();
      case 'nav': return this.navBody();
      case 'market': return this.marketBody();
      case 'jobs': return this.jobsBody();
      case 'station': return this.stationBody();
      case 'help': return this.helpBody();
      case 'shop': return this.shopBody(this.currentBuilding);
      case 'interior': return this.interiorBody(this.currentBuilding);
      default: return '';
    }
  }

  inventoryBody() {
    const g = this.game;
    const inv = g.inventory;
    const list = inv.list();
    const equipped = inv.equipped;
    const rows = list.map((entry) => {
      const item = entry.item;
      const canUse = ['food', 'medical', 'clothing', 'weapon'].includes(item.kind);
      return `<div class="row-item">
        <div class="grow">
          <div class="title">${item.name}${entry.isRounds ? ' <span class="muted">· rounds</span>' : ''}
            ${equipped === entry.id ? '<span class="tag-eq">EQUIPPED</span>' : ''}</div>
          <div class="meta">${item.kind}${item.damage ? ` · ${item.damage} dmg` : ''}${item.desc ? ` · ${item.desc}` : ''}</div>
        </div>
        <div class="price">x${entry.qty}</div>
        ${canUse && !entry.isRounds ? `<button class="btn" data-act="useItem" data-arg="${entry.id}">${item.kind === 'weapon' ? 'EQUIP' : 'USE'}</button>` : ''}
      </div>`;
    }).join('') || '<div class="empty">Your bag is empty. Shops are marked in amber on the map.</div>';

    const rounds = Object.entries(inv.rounds).filter(([, v]) => v > 0)
      .map(([id, v]) => `<div class="row-item"><div class="grow"><div class="title">${ITEMS[id].name}</div>
        <div class="meta">${v} rounds</div></div><div class="price">x${v}</div></div>`).join('');

    return `
      <div class="section">CARRIED · ${inv.weight().toFixed(1)} / ${inv.capacity} kg</div>
      ${rows}
      ${rounds ? `<div class="section">AMMUNITION</div>${rounds}` : ''}
      <div class="empty" style="margin-top:12px">Weapons must be bought before they can be equipped. Ammo is bought by the box.</div>`;
  }

  shopBody(building) {
    const g = this.game;
    if (!building || !building.shop) return '<div class="empty">This shop is closed.</div>';
    const cat = SHOP_CATEGORIES[building.shop.category];
    const stock = cat.stock.filter((id) => ITEMS[id]);
    const rows = stock.map((id) => {
      const item = ITEMS[id];
      const price = Math.round(item.price * building.shop.markup);
      const owned = item.kind === 'weapon' && g.inventory.slots.has(id);
      const afford = g.player.money >= price;
      return `<div class="row-item">
        <div class="grow">
          <div class="title">${item.name}</div>
          <div class="meta">${item.desc || `${item.kind}${item.damage ? ` · ${item.damage} dmg` : ''}${item.hunger ? ` · +${item.hunger} food` : ''}${item.heal ? ` · +${item.heal} hp` : ''}${item.stack ? ` · ${item.stack} rounds` : ''}`}</div>
        </div>
        <div class="price">${money(price)}</div>
        <button class="btn ${afford ? 'primary' : ''}" data-act="buyItem" data-arg="${id}|${price}"
          ${afford && !owned ? '' : 'disabled'}>${owned ? 'OWNED' : 'BUY'}</button>
      </div>`;
    }).join('');

    return `<div class="section">${cat.label.toUpperCase()} · ${building.label}</div>${rows}
      <div class="empty" style="margin-top:12px">Press Esc to leave the shop.</div>`;
  }

  navBody() {
    const g = this.game;
    const dests = g.destinations();
    const rows = dests.map((d, i) => `<div class="row-item">
        <div class="grow"><div class="title">${d.label}</div><div class="meta">${d.sub}</div></div>
        <button class="btn primary" data-act="navTo" data-arg="${i}">ROUTE</button>
      </div>`).join('') || '<div class="empty">No destinations found.</div>';
    const active = g.nav
      ? `<div class="section">ACTIVE ROUTE</div>
         <div class="row-item"><div class="grow"><div class="title">${g.nav.label}</div>
         <div class="meta">${formatDistance(g.nav.distance || 0)} remaining</div></div>
         <button class="btn danger" data-act="clearNav">CANCEL</button></div>`
      : '';
    return `<canvas id="navmap" width="720" height="720" style="width:100%;max-width:720px;display:block;margin:0 auto 14px;border-radius:8px"></canvas>
      ${active}
      <div class="section">DESTINATIONS</div>
      ${rows}`;
  }

  drawNavMap() {
    const g = this.game;
    const canvas = document.getElementById('navmap');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const base = this.buildMapBase(720);
    ctx.drawImage(base, 0, 0, size, size);
    const extent = g.net.extent + 30;
    const scale = size / (extent * 2);
    const toMap = (x, z) => [size / 2 + x * scale, size / 2 + z * scale];

    if (g.nav) {
      ctx.strokeStyle = '#39d8ef';
      ctx.lineWidth = 4;
      ctx.beginPath();
      g.nav.route.forEach((p, i) => {
        const [mx, my] = toMap(p.x, p.z);
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.stroke();
      const [dx, dy] = toMap(g.nav.x, g.nav.z);
      ctx.fillStyle = '#39d8ef';
      ctx.beginPath();
      ctx.arc(dx, dy, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const b of g.city.buildings) {
      if (!b.shop) continue;
      const [mx, my] = toMap(b.door.x, b.door.z);
      ctx.fillStyle = '#e8b04b';
      ctx.fillRect(mx - 2, my - 2, 4, 4);
    }
    const [px, py] = toMap(g.player.x, g.player.z);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  marketBody() {
    const g = this.game;
    const offers = g.economy.offers();
    const cash = g.player.money;
    const rows = offers.map((o) => {
      const b = o.building;
      const income = o.kind === 'business' ? ` · <span>${money(o.income)}/day</span>` : '';
      return `<div class="row-item">
        <div class="grow"><div class="title">${b.label}</div>
        <div class="meta">${g.economy.districtName(b.district)} · ${o.kind}${income}</div></div>
        <div class="price">${money(o.price)}</div>
        <button class="btn ${cash >= o.price ? 'primary' : ''}" data-act="buyOffer" data-arg="${b.id}" ${cash >= o.price ? '' : 'disabled'}>BUY</button>
      </div>`;
    }).join('') || '<div class="empty">Everything on the market is owned.</div>';

    const owned = g.player.businesses.map((o) => `<div class="row-item">
      <div class="grow"><div class="title">${o.building.label}</div>
      <div class="meta">Tier ${o.level} · <span>${money(o.income)}/day</span></div></div></div>`).join('');

    return `<div class="section">ON THE MARKET</div>${rows}
      ${owned ? `<div class="section">YOUR BUSINESSES</div>${owned}` : ''}
      <div class="empty" style="margin-top:12px">Businesses pay out every morning at 09:00.</div>`;
  }

  jobsBody() {
    const g = this.game;
    if (g.gig) {
      const step = g.gig.stage === 0 ? g.gig.from : g.gig.to;
      return `<div class="section">ACTIVE CONTRACT</div>
        <div class="row-item" style="display:block"><div class="title">${g.gig.title}</div>
        <div class="meta">${step.action}</div>
        <div class="meta">Pays <span>${money(g.gig.pay)}</span></div></div>`;
    }
    const can = !!g.player.vehicle;
    const card = (kind, title, pay, desc) => `<div class="row-item">
      <div class="grow"><div class="title">${title}</div><div class="meta">${desc}</div></div>
      <div class="price">${money(pay)}</div>
      <button class="btn primary" data-act="acceptGig" data-arg="${kind}" ${can ? '' : 'disabled'}>ACCEPT</button>
    </div>`;
    return `<div class="section">HONEST WORK</div>
      ${card('courier', 'Courier run', 140, 'Depot to a shop across town.')}
      <div class="section">OFF THE BOOKS</div>
      ${card('smuggle', 'Smuggling run', 1500, 'Depot to the salvage yard. No paperwork.')}
      ${can ? '' : '<div class="empty">You need a vehicle for contract work.</div>'}`;
  }

  stationBody() {
    const g = this.game;
    const st = g.station;
    const agg = st.aggregate();
    const techCount = st.tech.size;
    const emptyPlots = g.city.plots.filter((p) => p.state === 'empty').length;

    const builds = st.builds.length
      ? st.builds.map((b) => {
        const pct = Math.round(Math.min(1, b.progress) * 100);
        const left = Math.max(1, Math.round(b.minutes * (1 - b.progress) / st.buildSpeed));
        return `<div class="row-item" style="display:block">
          <div class="casehead"><span class="title" style="flex:1">${BUILD_KINDS[b.kind].label} · ${b.lotId}</span>
          <span class="pill investigating">${pct}%</span></div>
          <div class="track" style="margin-top:8px;height:5px"><i style="width:${pct}%;background:linear-gradient(90deg,#2a6f8a,#4fd6e8)"></i></div>
          <div class="meta" style="margin-top:6px">${QUALITY[b.quality].label} · about ${left} game minutes left</div>
        </div>`;
      }).join('')
      : '<div class="empty">No modules under construction. The yard can run three builds at once.</div>';

    const tech = TECH_NODES.map((n) => {
      const state = st.techState(n.id);
      const owned = state === 'owned';
      const locked = state === 'locked';
      const btn = owned
        ? '<span class="pill closed">ONLINE</span>'
        : locked
          ? '<span class="pill cold">LOCKED</span>'
          : `<button class="btn ${state === 'available' ? 'primary' : ''}" data-act="tech" data-arg="${n.id}" ${state === 'available' ? '' : 'disabled'}>UNLOCK</button>`;
      const cost = owned ? '' : `<div class="meta">${n.cost.materials} mat · ${money(n.cost.credits)} credits${n.requires.length ? ` · needs ${n.requires.map((r) => st.node(r).name).join(' + ')}` : ''}</div>`;
      return `<div class="row-item">
        <div class="grow"><div class="title">${n.icon} ${n.name}</div>
        <div class="meta">${n.desc}</div>${cost}</div>
        ${btn}</div>`;
    }).join('');

    const kinds = st.availableKinds().map((kind) => {
      const k = BUILD_KINDS[kind];
      const cost = st.costFor(kind);
      const q = st.qualityFor(kind);
      const reason = st.canBuildKind(kind);
      return `<div class="row-item">
        <div class="grow"><div class="title">${k.label}</div>
        <div class="meta">${QUALITY[q].label} · ${cost} materials · ${Math.round(st.minutesFor(kind, q) / st.buildSpeed)} min${reason ? ` · <span class="warn">${reason}</span>` : ''}</div></div>
        <button class="btn ${reason ? '' : 'primary'}" data-act="buildNearest" data-arg="${kind}" ${reason ? 'disabled' : ''}>BUILD</button>
      </div>`;
    }).join('');

    const flow = st.materialFlow;
    return `
      <div class="section">STATION STATUS</div>
      <div class="grid4">
        <div class="statbox"><label>POPULATION</label><b>${Math.round(st.population)}</b><span>cap ${Math.round(st.popCap)}</span></div>
        <div class="statbox"><label>MATERIALS</label><b>${Math.round(st.materials)}</b><span>${flow > 0 ? `+${flow.toFixed(1)}/min fabricated` : 'shipped from Earth'}</span></div>
        <div class="statbox"><label>CREDITS</label><b>${money(st.credits)}</b><span>levy + your businesses</span></div>
        <div class="statbox"><label>MODULES</label><b>${st.completed}</b><span>${techCount} techs · ${emptyPlots} plots free</span></div>
      </div>

      <div class="section">UNDER CONSTRUCTION</div>
      ${builds}

      <div class="section">TECH TREE</div>
      ${tech}

      <div class="section">BUILD A MODULE</div>
      ${kinds}
      <div class="empty" style="margin-top:10px">Every module needs materials and time. Until the Matter Fabricator is online, all material arrives by Earth resupply every four hours. Population growth raises the credit levy, which pays for the next tech node.</div>`;
  }

  helpBody() {
    return `
      <div class="section">CONTROLS</div>
      <div class="row-item" style="display:block"><div class="meta">
        <b>Click</b> the deck to capture the mouse · <b>WASD</b> move / drive · <b>Shift</b> sprint ·
        <b>E</b> enter / interact · <b>F</b> or <b>left click</b> attack · <b>I</b> bag · <b>N</b> sat nav ·
        <b>T</b> station control · <b>B</b> market · <b>J</b> contracts · <b>H</b> help · <b>Esc</b> release mouse / pause
      </div></div>
      <div class="section">DECKS</div>
      <div class="row-item" style="display:block"><div class="meta">
        Helix Station is a ring of prefab decks. The transit spine carries a maglev guideway;
        trunk decks and service lanes fill the ring. Every lane has a raised pavement, kerbs and
        zebra crossings wired to the signals — colonists wait for the walk light and cross there.
      </div></div>
      <div class="section">THE STATION</div>
      <div class="row-item" style="display:block"><div class="meta">
        Press <b>T</b>. Materials arrive by Earth resupply every four hours until the Matter Fabricator
        is online. Spend them on modules, wait for construction, and the ring grows. Population raises
        the credit levy; credits unlock the tech tree. Better tech unlocks better prefab grades —
        walls, roofs, windows and capacity all change with the tier.
      </div></div>
      <div class="section">PARKING</div>
      <div class="row-item" style="display:block"><div class="meta">
        Cars and bikes live in the surface car parks and multi-storey garages, not on the deck.
        Rare machines only arrive once the Orbital Shipyard is built. Walks are solid: you cannot
        pass through a parked vehicle.
      </div></div>
      <div class="section">FIGHTING & SECURITY</div>
      <div class="row-item" style="display:block"><div class="meta">
        Unarmed you punch and kick. Buy batons, chains, axes and blades at a weapons shop, or firearms
        and ammunition — then equip them from the bag. Every crime you commit raises <b>heat</b> when
        colonists see it. Past <b>55</b> a security cruiser comes for you; being caught means a fine and
        six hours in holding. Settle the file at <b>Station Security</b> to make it go away.
      </div></div>
      <div class="section">SAT NAV</div>
      <div class="row-item" style="display:block"><div class="meta">
        Press <b>N</b> and pick a destination: any shop, car park, garage, security, the showroom,
        the cargo dock, the med bay, your home or your businesses. The route draws on the deck and the minimap.
      </div></div>
      <div class="section">SESSION</div>
      <div class="row-item"><div class="grow"><div class="title">Save now</div>
        <div class="meta">Also autosaves every 15 seconds and when you leave.</div></div>
        <button class="btn primary" data-act="save">SAVE</button></div>
      <div class="row-item"><div class="grow"><div class="title">Start a new game</div>
        <div class="meta">Deletes your save and rebuilds the city.</div></div>
        <button class="btn danger" data-act="newGame">NEW GAME</button></div>`;
  }

  interiorBody(b) {
    if (!b) return '';
    const g = this.game;
    const acts = g.interiorActions(b);
    const rows = acts.map((a) => `<div class="row-item">
      <div class="grow"><div class="title">${a.label}</div>${a.note ? `<div class="meta">${a.note}</div>` : ''}</div>
      ${a.price ? `<div class="price">${money(a.price)}</div>` : ''}
      <button class="btn ${a.tone || ''}" data-act="${a.act}" data-arg="${a.arg ?? ''}" ${a.disabled ? 'disabled' : ''}>${a.button || 'DO IT'}</button>
    </div>`).join('');

    let extra = '';
    if (b.landmark === 'dealership') {
      extra = `<div class="section">SHOWROOM</div>` + g.economy.dealer.map((d, i) => `<div class="row-item">
        <div class="grow"><div class="title">${d.label}</div>
        <div class="meta">Top speed ${Math.round(d.spec.max * 3.6)} km/h</div></div>
        <div class="price">${money(d.price)}</div>
        <button class="btn ${g.player.money >= d.price ? 'primary' : ''}" data-act="buyVehicle" data-arg="${i}"
          ${g.player.money >= d.price ? '' : 'disabled'}>BUY</button></div>`).join('');
    }

    return `<div class="section">${b.label}</div>${rows}${extra}
      <div class="empty" style="margin-top:12px">Esc to leave.</div>`;
  }
}
