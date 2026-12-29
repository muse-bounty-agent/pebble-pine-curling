// The Pine Rivals' skip. It does not cheat: it searches real throws with
// the same physics the player aims with — draws to spots in the house,
// guards in front of it, takeouts on the shot stone — and plays the line
// whose settled position scores best, with a human-sized error added.

import { SHEET } from './config.js';
import { simulateThrow, evaluatePosition, distToButton, inHouse } from './physics.js';

function aimAt(x, y) {
  return Math.atan2(y - SHEET.centreY, x - SHEET.hackX);
}

// Speed that carries a clean-ice stone roughly to x. The search then
// tries neighbours, so this only needs to be in the right parish.
function speedTo(x) {
  const dist = Math.max(60, x - SHEET.hackX);
  return Math.sqrt(2 * 26 * dist) * 1.02;
}

export function chooseShot(stones, patches, team, stonesLeft, difficulty) {
  const mine = stones.filter((s) => s.team === team && !s.out);
  const theirs = stones.filter((s) => s.team !== team && !s.out)
    .sort((a, b) => distToButton(a) - distToButton(b));
  const shotStone = theirs.find(inHouse);
  const candidates = [];

  const add = (label, angle, speed, spin) => candidates.push({ label, angle, speed, spin });

  // Draws: button, both sides of the four-foot, and behind a guard.
  for (const [x, y] of [
    [SHEET.teeX, SHEET.centreY],
    [SHEET.teeX - 46, SHEET.centreY - 42],
    [SHEET.teeX - 46, SHEET.centreY + 42],
    [SHEET.teeX + 58, SHEET.centreY],
    [SHEET.teeX - 96, SHEET.centreY],
  ]) {
    for (const spin of [-1.4, 1.4]) {
      add('Draw', aimAt(x, y + (spin > 0 ? -34 : 34)), speedTo(x), spin);
    }
  }
  // Guards on the centre line and the wings, early in the end.
  if (stonesLeft >= 5) {
    for (const y of [SHEET.centreY, SHEET.centreY - 78, SHEET.centreY + 78]) {
      add('Guard', aimAt(SHEET.teeX - SHEET.houseR - 90, y), speedTo(SHEET.teeX - SHEET.houseR - 90), y < SHEET.centreY ? 1 : -1);
    }
  }
  // Takeouts and hit-and-rolls on their shot stone.
  if (shotStone) {
    for (const extra of [1.12, 1.28, 1.45]) {
      for (const spin of [-1.2, 1.2]) {
        add(extra > 1.3 ? 'Peel' : 'Takeout',
          aimAt(shotStone.x, shotStone.y + (spin > 0 ? -20 : 20)),
          speedTo(shotStone.x) * extra, spin);
      }
    }
    // Freeze onto it when it sits deep.
    if (distToButton(shotStone) < 70) {
      add('Freeze', aimAt(shotStone.x - 40, shotStone.y), speedTo(shotStone.x - 40), 0.8);
    }
  }
  // Clearing a guard that is protecting their shot stone.
  const guard = theirs.find((s) => s.x > SHEET.hogX && s.x < SHEET.teeX - SHEET.houseR);
  if (guard && shotStone && stonesLeft <= 4) {
    add('Clearing', aimAt(guard.x, guard.y), speedTo(guard.x) * 1.35, 0.6);
  }
  void mine;

  let best = null;
  for (const c of candidates) {
    for (const ds of [-14, 0, 14]) {
      const sim = simulateThrow(stones, patches, team, c.angle, c.speed + ds, c.spin);
      let score = evaluatePosition(sim.stones, team);
      if (sim.stone.out) score -= 6;
      if (!best || score > best.score) best = { ...c, speed: c.speed + ds, score };
    }
  }
  // Human error, smaller as the difficulty rises.
  const err = (1.15 - difficulty * 0.18);
  best.angle += (Math.random() - 0.5) * 0.012 * err;
  best.speed *= 1 + (Math.random() - 0.5) * 0.045 * err;
  best.spin += (Math.random() - 0.5) * 0.3 * err;
  return best;
}
