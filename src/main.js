// Boot: the Job Centre chooses a role, then the career day begins.

import { Game } from './game.js';
import { DEPARTMENTS, DAY_SECONDS, ROLES, ROLE_BY_ID, ROLES_BY_DEPARTMENT, defaultRole, DUTY_BY_ID } from './career.js';

const canvas = document.getElementById('stage');
const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : Date.now();
const missionId = params.get('mission') || 'coldstart';
const game = new Game(canvas, seed, missionId);
window.__helix = game;

const intro = document.getElementById('intro');
const begin = document.getElementById('begin');
const resumeBtn = document.getElementById('resume');
const introNote = document.getElementById('intro-note');
const hud = document.getElementById('hud');
const $ = (id) => document.getElementById(id);
// The briefing states the shift length, so it is read from the clock, not typed.
const SHIFT_MINUTES = Math.max(1, Math.round(DAY_SECONDS / 60));

// A saved day waits on the briefing. The first button resumes it; starting a
// new career is still one click away and says that it replaces the save.
const savedDay = game.savedCareerSummary();

let selectedRole = game.selectRole(defaultRole().id);
let activeDept = selectedRole.dept;

function fillBriefing() {
  const role = selectedRole;
  const dept = DEPARTMENTS.find((d) => d.id === role.dept);
  if ($('intro-theme')) $('intro-theme').textContent = game.plan.theme.name;
  if ($('intro-code')) $('intro-code').textContent = 'DAY 01';
  if ($('intro-name')) $('intro-name').textContent = role.title.toUpperCase();
  if ($('intro-shift')) $('intro-shift').textContent = `${dept ? dept.label : role.dept.toUpperCase()} · ONBOARDING`;
  const brief = $('intro-brief');
  if (brief) {
    brief.textContent = `The post above carries three duties a day. ` +
      `Pay is ${role.pay} credits a day, pro-rated by the duties you close. Complete duties and emergencies to earn a promotion; miss them and the station will issue a warning, demote you or end your contract.`;
  }
  if (begin) {
    begin.textContent = savedDay
      ? `NEW CAREER · ${role.title.toUpperCase()}`
      : `START DAY 1 · ${role.title.toUpperCase()}`;
  }
  // The shift length belongs here, in the pinned line under the start button: it
  // is the one piece of the briefing the short-window layout keeps (#intro-brief
  // is dropped under 700 px), and the player needs it before the clock runs.
  if (introNote) {
    introNote.textContent = savedDay
      ? `Day ${savedDay.day} is saved for ${savedDay.role} with ${savedDay.done}/${savedDay.total} duties closed. ` +
        `Resume it, or start a new career to replace it. Shifts run ${SHIFT_MINUTES} minutes; only emergencies carry a countdown.`
      : `Shifts run ${SHIFT_MINUTES} minutes and end at the day review · only emergencies interrupt the clock · M mutes audio`;
  }
}

function renderResume() {
  if (!resumeBtn) return;
  if (!savedDay) {
    resumeBtn.classList.add('hidden');
    return;
  }
  resumeBtn.classList.remove('hidden');
  resumeBtn.textContent = `RESUME DAY ${savedDay.day} · ${savedDay.role.toUpperCase()}${savedDay.review ? ' · REVIEW WAITING' : ''}`;
  resumeBtn.title = savedDay.review ? 'The day review is waiting.' : 'Continue the saved day.';
}

function renderJobCentre() {
  const deptEl = $('jc-depts');
  const rolesEl = $('jc-roles');
  const detailEl = $('jc-detail');
  if (!deptEl || !rolesEl || !detailEl) return;
  deptEl.innerHTML = DEPARTMENTS.map((d) => {
    const live = (ROLES_BY_DEPARTMENT[d.id] || []).length;
    return `<button type="button" class="jc-dept ${d.id === activeDept ? 'active' : ''}" data-dept="${d.id}" role="tab" aria-selected="${d.id === activeDept}">
      <b>${d.icon}</b><span>${d.label}</span><i>${live}</i>
    </button>`;
  }).join('');
  const roles = ROLES_BY_DEPARTMENT[activeDept] || [];
  rolesEl.innerHTML = roles.map((r) => `
    <button type="button" class="jc-role ${r.id === selectedRole.id ? 'selected' : ''}" data-role="${r.id}">
      <span>${r.title}</span>
      <b>${r.pay} CR / DAY</b>
      <i>${r.tier === 3 ? 'LEAD' : r.tier === 2 ? 'SENIOR' : 'ENTRY'} · 2 CORE + STATION ROTATION</i>
    </button>`).join('');
  if ($('jc-count')) $('jc-count').textContent = `${ROLES.length} ROLES · ${roles.length} IN ${activeDept.toUpperCase()}`;
  const dutyNames = selectedRole.tasks.map((id) => DUTY_BY_ID[id]?.title).filter(Boolean);
  detailEl.innerHTML = `
    <div><span>SELECTED POST</span><b>${selectedRole.title}</b></div>
    <p>${selectedRole.summary}</p>
    <div class="jc-duties">${dutyNames.map((name) => `<em>${name}</em>`).join('')}</div>`;
}

function selectRole(id) {
  const role = ROLE_BY_ID[id];
  if (!role) return;
  selectedRole = role;
  activeDept = role.dept;
  game.selectRole(role.id);
  renderJobCentre();
  fillBriefing();
}

document.getElementById('jc-depts')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-dept]');
  if (!btn) return;
  activeDept = btn.dataset.dept;
  const first = (ROLES_BY_DEPARTMENT[activeDept] || [])[0];
  if (first) selectRole(first.id);
  else { renderJobCentre(); fillBriefing(); }
});
document.getElementById('jc-roles')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-role]');
  if (btn) selectRole(btn.dataset.role);
});

renderJobCentre();
fillBriefing();
renderResume();
// The installed Windows app has no need to download itself again.
if (window.__TAURI_INTERNALS__) {
  $('download-win')?.classList.add('hidden');
  $('download-note')?.classList.add('hidden');
}
// The goals card belongs to a player who has not run a day yet; a returning
// player gets the resume button instead.
if (savedDay) document.getElementById('firstshift')?.classList.add('hidden');

// The briefing is the only surface that scrolls before a shift, and its keys are
// not routed to the panel here, so they move it themselves. A focused control
// keeps its own keys, and the wheel stays the browser's business.
const introScroll = document.getElementById('intro-scroll');
if (introScroll) {
  window.addEventListener('keydown', (e) => {
    if (game.started || e.target?.closest?.('button, a, input, select, textarea')) return;
    const page = introScroll.clientHeight * 0.9;
    const step = {
      arrowdown: 44, arrowup: -44, pagedown: page, pageup: -page, ' ': page,
    }[e.key.toLowerCase()];
    if (step === undefined) return;
    introScroll.scrollTop += step;
    e.preventDefault();
  });
}

function startShift(resume = false) {
  if (game.started) return;
  intro.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
  intro.style.opacity = '0';
  intro.style.transform = 'scale(1.015)';
  setTimeout(() => intro.remove(), 520);
  hud.classList.remove('hidden');
  game.start(resume);
  // A resumed day can reopen at its day review; the pointer stays free for it.
  if (!game.ui.dayReviewOpen) game.requestLock();
}

begin.addEventListener('click', () => startShift(false));
begin.addEventListener('pointerdown', () => begin.blur());
resumeBtn?.addEventListener('click', () => startShift(true));
resumeBtn?.addEventListener('pointerdown', () => resumeBtn.blur());
window.addEventListener('keydown', (e) => {
  // Enter continues the saved day when there is one; starting fresh is the
  // explicit click on the Job Centre button.
  if (e.key === 'Enter' && !game.started && !e.target?.closest?.('button')) startShift(!!savedDay);
});
