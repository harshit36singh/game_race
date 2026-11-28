import { Game } from './game';
import { Input } from './input';
import { Sfx } from './audio';
import { LEVELS, starTimes } from './levels';
import { drawBackground, bikePreview } from './render';
import {
  getRecord, isUnlocked, submitRun, totalStars, addCoins, getProfile, spend, ownBike, equipBike, addPowerup,
} from './storage';
import { BIKES, POWERUPS, bikeStats } from './catalog';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const ctx = canvas.getContext('2d')!;
const input = new Input();
const sfx = new Sfx();

let game: Game | null = null;
let W = 0, H = 0, DPR = 1;
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
document.body.classList.toggle('touch', isTouch);
let rotateDismissed = false;

function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth;
  H = innerHeight;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  checkRotate();
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 200));

function checkRotate() {
  const portrait = isTouch && H > W && !rotateDismissed;
  $('rotate').classList.toggle('hidden', !portrait);
  if (portrait && game && !game.paused && !game.finished) togglePause();
}

/** Mobile: go fullscreen and try to lock landscape on the first tap. */
function goImmersive() {
  if (!isTouch) return;
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  try {
    if (!document.fullscreenElement) {
      const p = el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.();
      Promise.resolve(p)
        .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
        .catch(() => {});
    }
  } catch {
    /* not supported */
  }
}

// ---------- screens ----------

const screens = ['menu', 'levels', 'garage', 'pause', 'result'] as const;
type Screen = (typeof screens)[number] | null;

function show(s: Screen) {
  for (const id of screens) $(id).classList.toggle('hidden', id !== s);
  const racing = !!game && (s === null || s === 'pause' || s === 'result');
  $('hud').classList.toggle('hidden', !racing);
  $('touch').classList.toggle('hidden', s !== null || !isTouch || !game);
  $('pu-bar').classList.toggle('hidden', s !== null || !game);
  $('wallet').classList.toggle('hidden', !(s === 'menu' || s === 'levels' || s === 'garage' || s === 'result'));
  updateWallet();
}

function updateWallet() {
  $('wallet-n').textContent = String(getProfile().coins);
}

function fmt(t: number) {
  return t.toFixed(2);
}

const trackLengths = LEVELS.map((l) => l.build().length);

function starsFor(level: number, time: number) {
  const [three, two] = starTimes(trackLengths[level]);
  return time <= three ? 3 : time <= two ? 2 : 1;
}

function starHtml(n: number) {
  return [0, 1, 2].map((i) => (i < n ? '★' : '<span class="off">★</span>')).join('');
}

function renderLevelGrid() {
  const grid = $('level-grid');
  grid.innerHTML = '';
  LEVELS.forEach((lv, i) => {
    const rec = getRecord(i);
    const unlocked = isUnlocked(i);
    const b = document.createElement('button');
    b.className = `lr-card lr-level${unlocked ? '' : ' is-locked'}`;
    b.innerHTML = `
      <div class="lr-level-art ${lv.theme}"><span class="lr-level-num">${i + 1}</span></div>
      <div class="lr-level-body">
        <span class="lr-level-name">${lv.name}</span>
        <span class="lr-stars">${starHtml(rec?.stars ?? 0)}</span>
        <span class="lr-level-meta">${rec ? 'Best ' + fmt(rec.best) + 's' : unlocked ? 'Not raced' : 'Locked'}</span>
      </div>`;
    if (unlocked) b.onclick = () => startLevel(i);
    grid.appendChild(b);
  });
  $('stars-total').innerHTML = `<span class="lr-stars">★</span> ${totalStars()} / ${LEVELS.length * 3}`;
}

// ---------- garage ----------

let garageTab: 'bikes' | 'power' = 'bikes';

function flashWallet() {
  const w = $('wallet');
  w.classList.remove('flash');
  void w.offsetWidth;
  w.classList.add('flash');
}

function buy(price: number, then: () => void) {
  if (!spend(price)) {
    flashWallet();
    popup('Not enough coins', 'crash');
    return;
  }
  sfx.unlock();
  sfx.checkpoint();
  then();
  renderGarage();
  updateWallet();
}

function statRow(label: string, v: number) {
  return `<div class="lr-stat">${label}<span class="lr-stat-bar"><i style="width:${Math.round(Math.max(0.08, Math.min(1, v)) * 100)}%"></i></span></div>`;
}

function renderGarage() {
  document.querySelectorAll<HTMLElement>('.tab').forEach((t) => t.classList.toggle('is-on', t.dataset.tab === garageTab));
  const grid = $('shop-grid');
  grid.innerHTML = '';
  const prof = getProfile();
  if (garageTab === 'bikes') {
    for (const b of BIKES) {
      const owned = prof.bikes.includes(b.id);
      const equipped = prof.bike === b.id;
      const st = bikeStats(b);
      const card = document.createElement('div');
      card.className = `lr-card lr-shop${equipped ? ' is-equipped' : ''}`;
      card.innerHTML = `
        <div class="lr-shop-art"><canvas></canvas></div>
        <span class="lr-shop-name">${b.name}</span>
        <p class="lr-shop-desc">${b.desc}</p>
        ${statRow('Speed', st.speed)}${statRow('Power', st.power)}${statRow('Grip', st.grip)}${statRow('Air', st.air)}
        <div class="shop-foot"></div>`;
      const foot = card.querySelector('.shop-foot')!;
      if (equipped) foot.innerHTML = `<span class="lr-tag">Equipped</span>`;
      else if (owned) {
        foot.innerHTML = `<span class="owned">Owned</span>`;
        const btn = document.createElement('button');
        btn.className = 'lr-btn';
        btn.textContent = 'Ride';
        btn.onclick = () => {
          equipBike(b.id);
          renderGarage();
        };
        foot.appendChild(btn);
      } else {
        foot.innerHTML = `<span class="lr-price"><i class="lr-coin-dot"></i>${b.price}</span>`;
        const btn = document.createElement('button');
        btn.className = 'lr-btn lr-btn-primary';
        btn.textContent = 'BUY';
        btn.disabled = prof.coins < b.price;
        btn.onclick = () => buy(b.price, () => {
          ownBike(b.id);
          equipBike(b.id);
        });
        foot.appendChild(btn);
      }
      grid.appendChild(card);
      requestAnimationFrame(() => bikePreview(card.querySelector('canvas')!, b));
    }
  } else {
    for (const p of POWERUPS) {
      const card = document.createElement('div');
      card.className = 'lr-card lr-shop';
      card.innerHTML = `
        <div class="lr-shop-art"><span class="lr-pu lr-pu-${p.id}">${p.glyph}</span></div>
        <span class="lr-shop-name">${p.name}${p.pack > 1 ? ' ×' + p.pack : ''}</span>
        <p class="lr-shop-desc">${p.desc}</p>
        <span class="owned">You have ${prof.pu[p.id] ?? 0} · ${p.key === 'auto' ? 'Works automatically' : 'Key ' + p.key}</span>
        <div class="shop-foot"><span class="lr-price"><i class="lr-coin-dot"></i>${p.price}</span></div>`;
      const btn = document.createElement('button');
      btn.className = 'lr-btn lr-btn-primary';
      btn.textContent = 'BUY';
      btn.disabled = prof.coins < p.price;
      btn.onclick = () => buy(p.price, () => addPowerup(p.id, p.pack));
      card.querySelector('.shop-foot')!.appendChild(btn);
      grid.appendChild(card);
    }
  }
}

function openGarage() {
  game = null;
  renderGarage();
  show('garage');
}

// ---------- race flow ----------

function popup(text: string, kind = '') {
  const el = document.createElement('div');
  el.className = `popup ${kind}`;
  el.textContent = text;
  const box = $('popups');
  box.innerHTML = '';
  box.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}

function startLevel(i: number) {
  sfx.unlock();
  goImmersive();
  game = new Game(i, input, sfx);
  game.onPopup = popup;
  game.onFinish = (info) => finish(i, info);
  $('hud-level').textContent = `${i + 1}. ${LEVELS[i].name}`;
  show(null);
}

function finish(level: number, info: { time: number; flips: number; coins: number; ghost: number[][] }) {
  const stars = starsFor(level, info.time);
  const prev = getRecord(level)?.best;
  const firstClear = prev === undefined ? 25 : 0;
  const finishBonus = 10 + stars * 10;
  const earned = info.coins + finishBonus + firstClear;
  addCoins(earned);
  const isBest = submitRun(level, info.time, stars, info.ghost, game!.spec.id);
  const [three, two] = starTimes(trackLengths[level]);
  $('result-title').textContent = isBest && prev !== undefined ? 'New Record!' : 'Finished!';
  $('result-stars').innerHTML = `<span class="lr-stars">${starHtml(stars)}</span>`;
  $('result-time').textContent = `${fmt(info.time)}s`;
  const row = (a: string, b: string, cls = '') => `<div class="${cls}"><span>${a}</span><span>${b}</span></div>`;
  $('result-rows').innerHTML =
    row('Coins collected', `+${info.coins}`) +
    row(`Finish bonus (${stars}★)`, `+${finishBonus}`) +
    (firstClear ? row('First clear', `+${firstClear}`) : '') +
    row('Flips', `${info.flips}  (−${info.flips}s)`) +
    row('Best', prev !== undefined ? `${fmt(Math.min(prev, info.time))}s` : '—') +
    row('Next star', stars === 3 ? 'All stars!' : `★★★ ${fmt(three)}s · ★★ ${fmt(two)}s`) +
    row('Total earned', `+${earned}`, 'total');
  $('btn-next').classList.toggle('hidden', level + 1 >= LEVELS.length);
  show('result');
}

function togglePause() {
  if (!game || game.finished) return;
  game.paused = !game.paused;
  show(game.paused ? 'pause' : null);
}

input.onAction = (a) => {
  if (!game) return;
  if (a === 'pause') return togglePause();
  if (game.paused) return;
  if (a === 'nitro') game.useNitro();
  else if (a === 'jump') game.useJump();
  else if (a === 'restart' && !game.finished) {
    game.restartFromStart();
    show(null);
  }
};

const toTracks = () => {
  game = null;
  renderLevelGrid();
  show('levels');
};

$('btn-play').onclick = () => {
  sfx.unlock();
  goImmersive();
  toTracks();
};
$('btn-garage').onclick = openGarage;
$('btn-garage-back').onclick = () => show('menu');
$('btn-levels-back').onclick = () => show('menu');
$('btn-pause').onclick = togglePause;
$('btn-resume').onclick = togglePause;
$('btn-restart').onclick = () => game && startLevel(game.levelIndex);
$('btn-retry').onclick = () => game && startLevel(game.levelIndex);
$('btn-next').onclick = () => game && startLevel(game.levelIndex + 1);
$('btn-quit').onclick = toTracks;
$('btn-result-levels').onclick = toTracks;
$('btn-result-garage').onclick = openGarage;
$('btn-rotate-ok').onclick = () => {
  rotateDismissed = true;
  checkRotate();
};
document.querySelectorAll<HTMLElement>('.tab').forEach((t) => {
  t.onclick = () => {
    garageTab = t.dataset.tab as 'bikes' | 'power';
    renderGarage();
  };
});
const muteBtn = $('btn-mute');
const setMuteIcon = () => (muteBtn.style.opacity = sfx.muted ? '0.45' : '1');
setMuteIcon();
muteBtn.onclick = () => {
  sfx.toggleMute();
  setMuteIcon();
};
addEventListener('visibilitychange', () => {
  if (document.hidden && game && !game.paused && !game.finished) togglePause();
});

// ---------- HUD power-ups ----------

const puNitro = document.querySelector<HTMLElement>('[data-act="nitro"]')!;
const puJump = document.querySelector<HTMLElement>('[data-act="jump"]')!;
let lastPassive = '';

function updateHud(g: Game) {
  const prof = getProfile();
  $('hud-time').textContent = fmt(g.displayTime());
  $('hud-progress').style.width = `${g.progress() * 100}%`;
  $('hud-coins').textContent = String(g.runCoins);
  $('pu-nitro').textContent = String(prof.pu.nitro);
  $('pu-jump').textContent = String(prof.pu.jump);
  const boosting = g.bike.nitro > 0;
  puNitro.classList.toggle('is-active', boosting);
  puNitro.classList.toggle('is-empty', prof.pu.nitro <= 0 && !boosting);
  puJump.classList.toggle('is-empty', prof.pu.jump <= 0);
  puJump.classList.toggle('is-ready', g.canJump());
  const passive =
    (g.shieldArmed ? `<span class="chip" style="--c:var(--shield)">◈ Shield ${prof.pu.shield}</span>` : '') +
    (g.magnet ? `<span class="chip" style="--c:var(--magnet)">U Magnet</span>` : '');
  if (passive !== lastPassive) {
    $('hud-passive').innerHTML = passive;
    lastPassive = passive;
  }
}

// ---------- main loop ----------

let last = performance.now();
let menuX = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game) {
    game.update(dt);
    game.render(ctx, W, H, DPR);
    updateHud(game);
  } else {
    sfx.engine(false, false, 0);
    menuX += dt * 6;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawBackground(ctx, W, H, 'desert', menuX, 0, Math.min(H / 15, W / 22), now / 1000);
  }
  requestAnimationFrame(frame);
}

resize();
requestAnimationFrame(frame);
show('menu');

// Dev-only hooks for automated testing in the browser.
if (import.meta.env.DEV) (window as unknown as { __lr: unknown }).__lr = { startLevel, finish, get game() { return game; } };
