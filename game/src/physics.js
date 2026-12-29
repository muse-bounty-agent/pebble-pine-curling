// Stone physics: sliding friction, curl that grows as a stone slows,
// elastic stone-on-stone collisions, and the thaw/frost friction map.
// Everything is plain numbers so the same step() drives the live game,
// the dotted prediction line and the rival skip's shot search.

import { SHEET } from './config.js';

const BASE_FRICTION = 26; // px/s^2 on clean pebbled ice
const STOP_SPEED = 4;

export function patchAt(patches, x, y) {
  for (const p of patches) {
    const dx = (x - p.x) / p.rx;
    const dy = (y - p.y) / p.ry;
    if (dx * dx + dy * dy <= 1) return p;
  }
  return null;
}

export function frictionAt(patches, x, y, sweeping) {
  const patch = patchAt(patches, x, y);
  let f = BASE_FRICTION;
  if (patch && patch.kind === 'thaw') f *= 1.68;
  if (patch && patch.kind === 'frost') f *= 0.62;
  if (sweeping) f *= 0.58;
  return f;
}

export function makeStone(team, x, y) {
  return {
    team, x, y, vx: 0, vy: 0, spin: 0, angle: 0,
    moving: false, out: false, touched: false, id: Math.random().toString(36).slice(2, 8),
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

// Advance every stone by dt seconds. Returns collision events for sound.
export function stepStones(stones, patches, dt, sweepStoneId) {
  const events = [];
  for (const s of stones) {
    if (s.out) continue;
    const speed = Math.hypot(s.vx, s.vy);
    if (speed <= 0) { s.moving = false; continue; }
    s.moving = true;
    const sweeping = sweepStoneId === s.id;
    const patch = patchAt(patches, s.x, s.y);
    // Curl: lateral bend grows as the stone slows, dies in a thaw patch,
    // and sweeping straightens the line while it stretches the run.
    let curl = s.spin * 4.3 * Math.max(0, 1.25 - speed / 260);
    if (patch && patch.kind === 'thaw') curl *= 0.25;
    if (patch && patch.kind === 'frost') curl *= 1.45;
    if (sweeping) curl *= 0.35;
    const px = -s.vy / speed;
    const py = s.vx / speed;
    s.vx += px * curl * dt;
    s.vy += py * curl * dt;
    // Friction opposes travel; a stone that would reverse simply stops.
    const f = frictionAt(patches, s.x, s.y, sweeping);
    const ns = Math.max(0, speed - f * dt);
    if (ns <= STOP_SPEED && speed < 26) {
      s.vx = 0; s.vy = 0; s.moving = false;
    } else {
      const scale = ns / speed;
      s.vx *= scale; s.vy *= scale;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * 1.6;
    if (s.x - SHEET.stoneR > SHEET.backX + 26 ||
        s.y - SHEET.stoneR < SHEET.top - 6 ||
        s.y + SHEET.stoneR > SHEET.bottom + 6) {
      s.out = true; s.vx = 0; s.vy = 0; s.moving = false;
    }
  }
  // Stone-on-stone: equal masses, near-elastic, with a whisper of spin
  // transferred so a struck stone rolls off the line a touch.
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = SHEET.stoneR * 2;
      if (dist === 0 || dist >= min) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (min - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      const impulse = rel * 0.94;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.touched = true; b.touched = true;
      b.spin += a.spin * 0.35;
      a.spin *= 0.55;
      events.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: rel });
    }
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => !s.out && (Math.abs(s.vx) > 0.1 || Math.abs(s.vy) > 0.1));
}

// Simulate a throw on a clone and return the path plus where it settles.
// The prediction line the player aims with is this exact simulation, so
// what the dots promise is what the ice delivers (before sweeping).
export function simulateThrow(stones, patches, team, angle, speed, spin) {
  const sim = cloneStones(stones);
  const stone = makeStone(team, SHEET.hackX, SHEET.centreY);
  stone.id = 'sim';
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  sim.push(stone);
  const path = [{ x: stone.x, y: stone.y }];
  let t = 0;
  while (anyMoving(sim) && t < 30) {
    stepStones(sim, patches, 1 / 60, null);
    t += 1 / 60;
    if (path.length === 0 || Math.hypot(stone.x - path[path.length - 1].x, stone.y - path[path.length - 1].y) > 26) {
      path.push({ x: stone.x, y: stone.y });
    }
    if (stone.out) break;
  }
  return { path, stones: sim, stone };
}

export function distToButton(s) {
  return Math.hypot(s.x - SHEET.teeX, s.y - SHEET.centreY);
}

export function inHouse(s) {
  return !s.out && distToButton(s) - SHEET.stoneR <= SHEET.houseR;
}

export function inGuardZone(s) {
  return !s.out && s.x > SHEET.hogX && s.x < SHEET.teeX - SHEET.houseR &&
    Math.abs(s.y - SHEET.centreY) < 190;
}

// Official counting: the team with the closest stone scores one for each
// of its stones nearer the button than the opponent's best.
export function countEnd(stones) {
  const live = stones.filter(inHouse)
    .map((s) => ({ team: s.team, d: distToButton(s) }))
    .sort((a, b) => a.d - b.d);
  if (!live.length) return { team: -1, points: 0, counting: [] };
  const winner = live[0].team;
  const bestOther = live.find((s) => s.team !== winner);
  const counting = live.filter((s) => s.team === winner && (!bestOther || s.d < bestOther.d));
  return { team: winner, points: counting.length, counting };
}

// A position score for the rival skip: counting stones are king, shot
// stone and guards in front of the house are worth real fractions.
export function evaluatePosition(stones, team) {
  const count = countEnd(stones);
  let score = 0;
  if (count.team === team) score += count.points * 10;
  if (count.team === 1 - team) score -= count.points * 10;
  for (const s of stones) {
    if (s.out) continue;
    const d = distToButton(s);
    const sign = s.team === team ? 1 : -1;
    if (inHouse(s)) score += sign * Math.max(0, 3.2 - d / 60);
    else if (inGuardZone(s) && Math.abs(s.y - SHEET.centreY) < 90) score += sign * 1.1;
  }
  return score;
}
