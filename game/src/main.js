// Pebble & Pine Curling — match flow and input.
// Eight stones a side per end, alternating throws, hammer throws last.
// The player aims with a simulated prediction line, charges the delivery,
// then sweeps; the Pine Rivals' skip searches real throws (see ai.js).

import { VIEW, SHEET, TEAMS, iceMapForEnd } from './config.js';
import {
  makeStone, stepStones, anyMoving, simulateThrow, countEnd,
  inGuardZone, cloneStones,
} from './physics.js';
import { chooseShot } from './ai.js';
import { draw } from './render.js';
import * as sound from './audio.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.w;
canvas.height = VIEW.h;

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const state = {
  phase: 'menu', // menu | aim | sliding | endScore | gameOver
  end: 1,
  totalEnds: 8,
  difficulty: 2,
  score: [0, 0],
  endScores: [],
  hammer: 0,
  nextHammer: 0,
  turn: 0,
  stones: [],
  stonesLeft: [8, 8],
  thrownThisEnd: 0,
  patches: iceMapForEnd(1),
  aimY: SHEET.centreY,
  curl: 1.2,
  weight: 46,
  charging: false,
  charge: 0,
  chargeDir: 1,
  prediction: null,
  activeStone: null,
  sweeping: false,
  brushSway: 0,
  trail: [],
  message: '',
  callout: '',
  lastEndResult: null,
  showHelp: false,
  aiTimer: 0,
  settleTimer: 0,
  snapshot: null,
  guardSnapshot: [],
};

const mouse = { x: 900, y: SHEET.centreY, down: false, lastX: 900 };
const keys = new Set();
let sweepEnergy = 0;
let lastBrushAt = 0;

function speedForWeight(weight, charge) {
  // Weight 46 is a draw to the button on clean ice; the charge adds a
  // player's touch on top, so release timing still matters.
  return 92 + weight * 2.7 + charge * 30;
}

function aimAngle() {
  return Math.atan2(state.aimY - SHEET.centreY, SHEET.teeX - SHEET.hackX);
}

function refreshPrediction() {
  if (state.phase !== 'aim' || state.turn !== 0) { state.prediction = null; return; }
  state.prediction = simulateThrow(
    state.stones, state.patches, 0, aimAngle(),
    speedForWeight(state.weight, 0), state.curl,
  );
}

function startMatch() {
  state.score = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.hammer = Math.random() < 0.5 ? 0 : 1;
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.stonesLeft = [8, 8];
  state.thrownThisEnd = 0;
  state.patches = iceMapForEnd(state.end);
  state.trail = [];
  state.turn = 1 - state.hammer; // hammer throws last
  state.phase = 'aim';
  state.callout = `END ${state.end} — ${TEAMS[state.hammer].name} HOLD THE HAMMER`;
  state.message = state.turn === 0 ? 'Your stone. Read the thaw and frost, then deliver.' : 'Pine Rivals to throw first.';
  state.aiTimer = 1.1;
  refreshPrediction();
}

function deliver(team, angle, speed, spin, label) {
  state.snapshot = cloneStones(state.stones);
  state.guardSnapshot = state.stones
    .filter((s) => s.team !== team && inGuardZone(s))
    .map((s) => ({ ...s }));
  const stone = makeStone(team, SHEET.hackX, SHEET.centreY);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  state.stones.push(stone);
  state.activeStone = stone;
  state.stonesLeft[team] -= 1;
  state.thrownThisEnd += 1;
  state.phase = 'sliding';
  state.prediction = null;
  state.callout = label ? `${TEAMS[team].name}: ${label.toUpperCase()}` : '';
  sound.release();
}

function finishStone() {
  const stone = state.activeStone;
  state.sweeping = false;
  // Hog-line violation: a stone that stops short without touching
  // another is removed.
  if (stone && !stone.out && !stone.touched && stone.x < SHEET.hogX) {
    stone.out = true;
    state.callout = 'HOG-LINE VIOLATION — STONE REMOVED';
  }
  // Free guard zone: among the first four stones, a guard removed by
  // the opponents is restored and the delivered stone is taken out.
  if (state.thrownThisEnd <= 4 && stone) {
    const removed = state.guardSnapshot.filter(
      (g) => !state.stones.some((s) => s.id === g.id && !s.out && inGuardZone(s)),
    );
    if (removed.length) {
      for (const g of removed) {
        const live = state.stones.find((s) => s.id === g.id);
        if (live) { live.x = g.x; live.y = g.y; live.vx = 0; live.vy = 0; live.out = false; }
      }
      stone.out = true;
      state.callout = 'FREE GUARD ZONE — GUARD RESTORED';
    }
  }
  state.activeStone = null;
  if (state.stonesLeft[0] === 0 && state.stonesLeft[1] === 0) {
    finishEnd();
    return;
  }
  state.turn = 1 - state.turn;
  state.phase = 'aim';
  state.aiTimer = 1.0;
  state.message = state.turn === 0
    ? 'Your stone. The dotted line already knows the ice.'
    : 'Pine Rivals are reading the ice…';
  refreshPrediction();
}

function finishEnd() {
  const result = countEnd(state.stones);
  state.lastEndResult = result;
  const row = [0, 0];
  if (result.points > 0) {
    row[result.team] = result.points;
    state.score[result.team] += result.points;
    state.nextHammer = 1 - result.team;
  } else {
    state.nextHammer = state.hammer; // blank end: hammer stays
  }
  state.endScores[state.end - 1] = row;
  sound.chime(result.team === 0);
  const tied = state.score[0] === state.score[1];
  if (state.end >= state.totalEnds && !tied) {
    state.phase = 'gameOver';
    state.callout = '';
  } else {
    if (state.end >= state.totalEnds && tied) state.totalEnds += 1; // extra end
    state.phase = 'endScore';
    state.callout = '';
  }
}

function nextEnd() {
  state.end += 1;
  state.hammer = state.nextHammer;
  startEnd();
}

function update(dt) {
  for (const t of state.trail) t.life -= dt * 0.55;
  state.trail = state.trail.filter((t) => t.life > 0);

  if (state.phase === 'aim' && state.turn === 1 && !shotMode) {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) {
      const shot = chooseShot(state.stones, state.patches, 1, state.stonesLeft[1], state.difficulty);
      deliver(1, shot.angle, shot.speed, shot.spin, shot.label);
    }
  }

  if (state.phase === 'aim' && state.turn === 0) {
    if (keys.has('arrowleft') || keys.has('a')) state.curl = Math.max(-2.4, state.curl - dt * 2.2);
    if (keys.has('arrowright') || keys.has('d')) state.curl = Math.min(2.4, state.curl + dt * 2.2);
    if (keys.has('arrowup') || keys.has('w')) state.weight = Math.min(100, state.weight + dt * 42);
    if (keys.has('arrowdown') || keys.has('s')) state.weight = Math.max(8, state.weight - dt * 42);
    if (state.charging) {
      state.charge += state.chargeDir * dt * 1.15;
      if (state.charge > 1) { state.charge = 1; state.chargeDir = -1; }
      if (state.charge < 0) { state.charge = 0; state.chargeDir = 1; }
      state.weight = Math.min(100, state.weight + dt * 6);
    }
    refreshPrediction();
  }

  if (state.phase === 'sliding') {
    const stone = state.activeStone;
    const wantSweep = stone && stone.team === 0 &&
      (mouse.down || keys.has(' ') || keys.has('s')) && sweepEnergy > 0.12;
    const aiSweep = stone && stone.team === 1 && stone.x > 620 && stone.x < 980 &&
      Math.sin(performance.now() / 260) > 0.1;
    state.sweeping = Boolean(wantSweep || aiSweep);
    if (state.sweeping && stone && !stone.out) {
      state.brushSway = Math.sin(performance.now() / 70);
      state.trail.push({
        x: stone.x + 30, y: stone.y + state.brushSway * 22,
        rot: state.brushSway * 0.4, sway: state.brushSway, life: 1,
      });
      if (state.trail.length > 90) state.trail.shift();
      if (performance.now() - lastBrushAt > 190) {
        sound.brushScrub();
        lastBrushAt = performance.now();
      }
    }
    sweepEnergy = Math.max(0, sweepEnergy - dt * 0.55);
    const events = stepStones(state.stones, state.patches, dt,
      state.sweeping && stone ? stone.id : null);
    for (const e of events) sound.clack(e.power);
    if (!anyMoving(state.stones)) {
      state.settleTimer += dt;
      if (state.settleTimer > 0.45) {
        state.settleTimer = 0;
        finishStone();
      }
    } else {
      state.settleTimer = 0;
    }
  }
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW.w / rect.width),
    y: (event.clientY - rect.top) * (VIEW.h / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  const p = canvasPos(event);
  sweepEnergy = Math.min(1, sweepEnergy + Math.abs(p.x - mouse.lastX) / 90);
  mouse.lastX = p.x;
  mouse.x = p.x;
  mouse.y = p.y;
  if (state.phase === 'aim' && state.turn === 0) {
    state.aimY = Math.max(SHEET.top + 30, Math.min(SHEET.bottom - 30, p.y));
  }
});

canvas.addEventListener('mousedown', (event) => {
  const p = canvasPos(event);
  mouse.down = true;
  if (state.phase === 'menu') {
    if (p.y > 432 && p.y < 484 && p.x > 430 && p.x < 630) {
      state.totalEnds = state.totalEnds === 8 ? 4 : state.totalEnds === 4 ? 10 : 8;
    } else if (p.y > 432 && p.y < 484 && p.x > 660 && p.x < 860) {
      state.difficulty = state.difficulty % 3 + 1;
    } else {
      startMatch();
    }
    return;
  }
  if (state.phase === 'endScore') { nextEnd(); return; }
  if (state.phase === 'gameOver') { state.phase = 'menu'; return; }
  if (state.phase === 'aim' && state.turn === 0) {
    state.charging = true;
    state.charge = 0;
    state.chargeDir = 1;
  }
});

window.addEventListener('mouseup', () => {
  mouse.down = false;
  if (state.charging && state.phase === 'aim' && state.turn === 0) {
    state.charging = false;
    deliver(0, aimAngle(), speedForWeight(state.weight, state.charge), state.curl, '');
  }
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  keys.add(key);
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
  if (key === 'h') state.showHelp = !state.showHelp;
  if (key === 'm') sound.setMuted(!sound.isMuted());
  if (key === 'r') { state.phase = 'menu'; }
  if (key === 'enter') {
    if (state.phase === 'menu') startMatch();
    else if (state.phase === 'endScore') nextEnd();
    else if (state.phase === 'gameOver') state.phase = 'menu';
  }
  if (key === ' ' && state.phase === 'aim' && state.turn === 0 && !state.charging) {
    state.charging = true;
    state.charge = 0;
    state.chargeDir = 1;
  }
});

window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  keys.delete(key);
  if (key === ' ' && state.charging && state.phase === 'aim' && state.turn === 0) {
    state.charging = false;
    deliver(0, aimAngle(), speedForWeight(state.weight, state.charge), state.curl, '');
  }
});

canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  state.weight = Math.max(8, Math.min(100, state.weight - Math.sign(event.deltaY) * 3));
}, { passive: false });

// Screenshot staging: ?shot=start|play|end builds a real mid-match
// position through the game's own stone placement, then holds still.
// These are the exact frames shipped under screenshots/.
function stageShot(kind) {
  state.totalEnds = 8;
  state.end = kind === 'end' ? 5 : 3;
  state.score = kind === 'end' ? [5, 4] : [3, 2];
  state.endScores = [[1, 0], [0, 2], [2, 0], [0, 1]];
  if (kind === 'end') state.endScores.push([2, 1]);
  state.hammer = 0;
  state.nextHammer = 1;
  state.patches = iceMapForEnd(state.end);
  const put = (team, x, y, angle = 0.4) => {
    const s = makeStone(team, x, y);
    s.angle = angle;
    state.stones.push(s);
    return s;
  };
  put(1, SHEET.teeX - 18, SHEET.centreY - 30, 0.9);   // rivals shot stone
  put(0, SHEET.teeX + 44, SHEET.centreY + 38, 2.1);   // terracotta counting
  put(0, SHEET.teeX - 92, SHEET.centreY + 66, 1.2);
  put(1, SHEET.teeX + 96, SHEET.centreY - 74, 2.8);
  put(0, SHEET.teeX - SHEET.houseR - 86, SHEET.centreY - 8, 0.2); // guard
  put(1, SHEET.teeX - SHEET.houseR - 150, SHEET.centreY + 92, 1.7);
  state.stonesLeft = [4, 4];
  state.thrownThisEnd = 8;
  // A fading brush trail in front of the house, as sweeping leaves it.
  for (let i = 0; i < 16; i++) {
    state.trail.push({
      x: 700 + i * 17, y: SHEET.centreY - 44 + Math.sin(i * 1.4) * 20,
      rot: Math.sin(i) * 0.4, sway: Math.sin(i * 1.4), life: 0.35 + i / 26,
    });
  }
  if (kind === 'start') {
    state.phase = 'aim';
    state.turn = 0;
    state.aimY = SHEET.centreY - 72;
    state.curl = 1.5;
    state.weight = 59;
    state.callout = 'DRAW AROUND THE GUARD — MIND THE THAW LANE';
    refreshPrediction();
  } else if (kind === 'play') {
    state.phase = 'sliding';
    state.turn = 0;
    const s = put(0, 742, SHEET.centreY - 52, 0.7);
    s.vx = 150; s.vy = 18; s.spin = 1.5; s.moving = true;
    state.activeStone = s;
    state.sweeping = true;
    state.brushSway = 0.7;
    state.stonesLeft = [3, 4];
    state.callout = 'SWEEPING BENDS THE LINE PAST THE THAW';
  } else {
    state.phase = 'endScore';
    state.turn = 0;
    state.lastEndResult = { team: 0, points: 2, counting: [] };
    state.stonesLeft = [0, 0];
  }
}

if (shotMode) stageShot(shotMode);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!shotMode) update(dt);
  draw(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
