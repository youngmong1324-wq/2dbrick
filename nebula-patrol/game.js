'use strict';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const { width, height } = canvas;
const ui = Object.fromEntries(
  ['score', 'best', 'wave', 'lives', 'panel', 'title', 'message', 'start', 'pause']
    .map(id => [id, document.getElementById(id)])
);
const keys = new Set();
const pointers = new Map();
const palette = ['#ff79a2', '#ffd166', '#65dcff'];
const enemySprites = [
  ['1.......1', '11.....11', '.112.211.', '..11111..', '.1211121.', '11.111.11', '...1.1...'],
  ['...111...', '.1111111.', '112111211', '111111111', '.11.1.11.', '11.....11', '1.......1'],
  ['..1...1..', '.1111111.', '111121111', '.1222221.', '..11111..', '.11...11.', '11.....11']
];
const shipSprite = [
  '....1....', '....1....', '...121...', '...121...', '1..111..1',
  '11.111.11', '111111111', '11.111.11', '1..1.1..1'
];
const entryDuration = 1.15;
const entryDelay = .085;
const stars = Array.from({ length: 140 }, () => ({
  x: Math.random() * width,
  y: Math.random() * height,
  depth: Math.random()
}));
const ship = { x: width / 2, y: height - 46, shield: 0 };
let mode = 'ready';
let score = 0;
let best = 0;
let wave = 1;
let lives = 3;
let clock = 0;
let scenery = 0;
let cooldown = 0;
let nextDive = 0;
let nextShot = 0;
let transition = 0;
let enemies = [];
let lasers = [];
let plasma = [];
let sparks = [];

try { best = Number(localStorage.getItem('nebula-best')) || 0; } catch {}

function updateHud() {
  ui.score.textContent = String(score).padStart(6, '0');
  ui.best.textContent = String(best).padStart(6, '0');
  ui.wave.textContent = String(wave).padStart(2, '0');
  ui.lives.textContent = lives;
}

function setMode(next, title, message, action) {
  mode = next;
  ui.panel.hidden = mode === 'playing';
  ui.pause.disabled = mode === 'ready' || mode === 'over';
  ui.pause.textContent = mode === 'paused' ? '계속하기' : '일시정지';
  if (title) {
    ui.title.textContent = title;
    ui.message.textContent = message;
    ui.start.textContent = action;
  }
}

function spawnWave() {
  clock = 0;
  transition = 0;
  nextDive = 3.3;
  nextShot = 3.6;
  lasers = [];
  plasma = [];
  enemies = Array.from({ length: 24 }, (_, index) => {
    const row = Math.floor(index / 8);
    const x = 112 + (index % 8) * 48;
    const y = 102 + row * 45;
    const side = index % 2 === 0 ? -1 : 1;
    return {
      x: side < 0 ? -24 : width + 24, y: -24, homeX: x, homeY: y,
      row, hp: row === 0 ? 2 : 1, dive: null, side, entryAt: index * entryDelay,
      entering: true
    };
  });
  updateHud();
}

function start() {
  if (mode === 'playing') return;
  if (mode !== 'paused') {
    score = 0;
    wave = 1;
    lives = 3;
    cooldown = 0;
    sparks = [];
    ship.x = width / 2;
    ship.shield = 0;
    spawnWave();
  }
  setMode('playing');
}

function togglePause() {
  if (mode === 'paused') start();
  else if (mode === 'playing') setMode('paused', '일시정지', '준비되면 비행을 이어가세요.', '계속하기');
}

function award(points) {
  score += points;
  if (score > best) {
    best = score;
    try { localStorage.setItem('nebula-best', String(best)); } catch {}
  }
  updateHud();
}

function burst(x, y, color, count) {
  for (let index = 0; index < count; index++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 25 + Math.random() * 160;
    sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .35 + Math.random() * .35, color });
  }
}

function fireEnemy(enemy) {
  const angle = Math.atan2(ship.y - enemy.y, ship.x - enemy.x);
  const speed = Math.min(285, 125 + wave * 12);
  plasma.push({ x: enemy.x, y: enemy.y + 10, vx: speed * Math.cos(angle), vy: speed * Math.sin(angle) });
}

function updateEnemies(dt) {
  const sway = Math.sin(clock * 1.9) * 41;
  const bob = Math.sin(clock * 2.3) * 8;
  if (clock >= nextDive && enemies.length) {
    const available = enemies.filter(enemy => !enemy.entering && enemy.dive === null);
    if (available.length) available[Math.floor(Math.random() * available.length)].dive = 0;
    nextDive = clock + Math.max(.62, 2.4 - wave * .19);
  }
  for (const enemy of enemies) {
    enemy.x = enemy.homeX + sway;
    enemy.y = enemy.homeY + bob;
    const entry = Math.min(1, (clock - enemy.entryAt) / entryDuration);
    enemy.entering = entry < 1;
    if (entry <= 0) {
      enemy.y = -24;
      continue;
    }
    if (enemy.entering) {
      const startX = enemy.side < 0 ? -24 : width + 24;
      const curve = Math.sin(entry * Math.PI);
      enemy.x = startX + (enemy.x - startX) * entry - enemy.side * 90 * curve;
      enemy.y = -24 + (enemy.y + 24) * entry + 150 * curve;
      continue;
    }
    if (enemy.dive === null) continue;
    enemy.dive += dt * Math.min(.66, .32 + wave * .025);
    if (enemy.dive >= 1) {
      enemy.dive = null;
      continue;
    }
    enemy.x += Math.sin(enemy.dive * Math.PI * 2) * 86;
    enemy.y += Math.sin(enemy.dive * Math.PI) * (height - enemy.homeY - 29);
  }
  if (clock >= nextShot && enemies.length) {
    const shooters = enemies.filter(enemy => !enemy.entering && enemy.y < ship.y - 30);
    if (shooters.length) fireEnemy(shooters[Math.floor(Math.random() * shooters.length)]);
    nextShot = clock + Math.max(.34, 1.5 - wave * .12);
  }
}

function pressed(...codes) {
  return codes.some(code => keys.has(code) || [...pointers.values()].includes(code));
}

function near(first, second, radius) {
  return Math.hypot(first.x - second.x, first.y - second.y) < radius;
}

function update(dt) {
  clock += dt;
  cooldown -= dt;
  ship.shield = Math.max(0, ship.shield - dt);
  const direction = Number(pressed('ArrowRight', 'KeyD')) - Number(pressed('ArrowLeft', 'KeyA'));
  ship.x = Math.max(19, Math.min(width - 19, ship.x + direction * 340 * dt));
  if (pressed('Space') && cooldown <= 0) {
    lasers.push({ x: ship.x, y: ship.y - 19 });
    cooldown = .165;
  }
  updateEnemies(dt);
  for (const laser of lasers) {
    laser.y -= 575 * dt;
    const target = enemies.find(enemy => near(laser, enemy, 17));
    if (!target) continue;
    laser.y = -30;
    target.hp--;
    burst(target.x, target.y, palette[target.row], target.hp ? 4 : 15);
    if (!target.hp) {
      enemies.splice(enemies.indexOf(target), 1);
      award((3 - target.row) * 100 + (target.dive === null ? 0 : 100));
    }
  }
  lasers = lasers.filter(laser => laser.y > -15);
  for (const shot of plasma) {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
  }
  plasma = plasma.filter(shot => shot.y < height + 10 && shot.x > -10 && shot.x < width + 10);
  const collision = plasma.find(shot => near(shot, ship, 14));
  const ram = enemies.find(enemy => near(enemy, ship, 24));
  if (!ship.shield && (collision || ram)) {
    if (collision) plasma.splice(plasma.indexOf(collision), 1);
    if (ram) enemies.splice(enemies.indexOf(ram), 1);
    burst(ship.x, ship.y, '#88f9ef', 28);
    ship.shield = 1.7;
    lives--;
    updateHud();
    if (!lives) {
      setMode('over', '임무 종료', `점수 ${score.toLocaleString('ko-KR')} · 웨이브 ${wave}`, '다시 출격');
      return;
    }
  }
  if (!enemies.length) {
    transition += dt;
    if (transition > 1.4) {
      award(wave * 250);
      wave++;
      spawnWave();
    }
  }
}

function drawSprite(sprite, x, y, color, accent) {
  const pixel = 4;
  const left = Math.round(x / pixel - sprite[0].length / 2) * pixel;
  const top = Math.round(y / pixel - sprite.length / 2) * pixel;
  sprite.forEach((row, rowIndex) => {
    for (let column = 0; column < row.length; column++) {
      if (row[column] === '.') continue;
      ctx.fillStyle = row[column] === '1' ? color : accent;
      ctx.fillRect(left + column * pixel, top + rowIndex * pixel, pixel, pixel);
    }
  });
}

function drawEnemy(enemy) {
  drawSprite(enemySprites[enemy.row], enemy.x, enemy.y, palette[enemy.row],
    enemy.hp > 1 ? '#fff3fb' : '#17162b');
}

function drawShip() {
  if (ship.shield && Math.floor(ship.shield * 12) % 2) return;
  ctx.fillStyle = '#ffb35c';
  ctx.fillRect(Math.round(ship.x / 4) * 4 - 2, ship.y + 16, 4, 4 + 4 * (Math.floor(scenery * 16) % 2));
  drawSprite(shipSprite, ship.x, ship.y, '#9affc2', '#2b6a78');
}

function draw(dt) {
  ctx.fillStyle = '#080b18';
  ctx.fillRect(0, 0, width, height);
  for (const star of stars) {
    ctx.globalAlpha = .25 + star.depth * .65;
    ctx.fillStyle = star.depth > .7 ? '#b7adff' : '#a0b6e1';
    const y = (star.y + scenery * (16 + star.depth * 55)) % height;
    const size = star.depth > .7 ? 3 : 2;
    ctx.fillRect(Math.round(star.x), Math.round(y), size, size);
  }
  ctx.globalAlpha = 1;
  if (mode === 'ready') {
    for (let i = 0; i < 9; i++) {
      drawEnemy({ x: 80 + i * 50, y: 105 + Math.abs(i - 4) * 9, row: i % 3, hp: 1, dive: null });
    }
  }
  enemies.forEach(drawEnemy);
  if (lives) drawShip();
  ctx.fillStyle = '#adfff5';
  for (const laser of lasers) ctx.fillRect(laser.x - 2, laser.y - 8, 4, 15);
  ctx.fillStyle = '#ff87b2';
  for (const shot of plasma) ctx.fillRect(Math.round(shot.x) - 3, Math.round(shot.y) - 4, 6, 8);
  for (const spark of sparks) {
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.life -= dt;
    ctx.globalAlpha = Math.min(1, Math.max(0, spark.life * 3));
    ctx.fillStyle = spark.color;
    ctx.fillRect(spark.x, spark.y, 3, 3);
  }
  ctx.globalAlpha = 1;
  sparks = sparks.filter(spark => spark.life > 0);
  if (transition && mode === 'playing') {
    ctx.fillStyle = '#b7fff5';
    ctx.font = 'bold 25px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('웨이브 클리어', width / 2, height / 2);
  }
}

const gameKeys = ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space', 'KeyP'];
window.addEventListener('keydown', event => {
  if (event.code === 'Enter' && !event.repeat && !(event.target instanceof HTMLButtonElement)) start();
  if (!gameKeys.includes(event.code)) return;
  if (event.code === 'Space' && event.target instanceof HTMLButtonElement && mode !== 'playing') return;
  event.preventDefault();
  if (event.code === 'KeyP' && !event.repeat) togglePause();
  keys.add(event.code);
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => {
  keys.clear();
  pointers.clear();
  if (mode === 'playing') togglePause();
});
ui.start.addEventListener('click', start);
ui.pause.addEventListener('click', togglePause);
for (const button of document.querySelectorAll('[data-key]')) {
  button.addEventListener('pointerdown', event => {
    button.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, button.dataset.key);
  });
  for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(eventName, event => pointers.delete(event.pointerId));
  }
}

updateHud();
let last = 0;
function frame(timestamp) {
  const dt = last ? Math.min((timestamp - last) / 1000, .04) : 0;
  last = timestamp;
  if (mode !== 'paused') scenery += dt;
  if (mode === 'playing') update(dt);
  draw(mode === 'paused' ? 0 : dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
