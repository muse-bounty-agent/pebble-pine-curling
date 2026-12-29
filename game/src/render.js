// Rendering: a warm lodge rink seen from above — cream pebbled ice, pine
// boards, terracotta against pine-green stones — with a scoreboard HUD
// big enough to read in a thumbnail: end, hammer, score, stones left.

import { VIEW, SHEET, TEAMS, weightLabel } from './config.js';
import { distToButton, inHouse } from './physics.js';

const INK = '#2c2118';
const PAPER = '#f7ecd7';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// Deterministic pebble speckle so the ice texture never flickers.
function pebbles(ctx) {
  ctx.fillStyle = 'rgba(120,150,160,0.20)';
  let seed = 1234567;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 900; i++) {
    const x = SHEET.left + rand() * (SHEET.right - SHEET.left);
    const y = SHEET.top + rand() * (SHEET.bottom - SHEET.top);
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawSheet(ctx, state) {
  // Lodge surround and pine boards.
  ctx.fillStyle = '#3d2b1d';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#5a4030';
  for (let x = 0; x < VIEW.w; x += 86) ctx.fillRect(x, 96, 3, VIEW.h - 96);
  // Ice.
  const grad = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  grad.addColorStop(0, '#eef3ec');
  grad.addColorStop(0.55, '#f6f1e2');
  grad.addColorStop(1, '#edf2ea');
  ctx.fillStyle = grad;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 18);
  ctx.fill();
  ctx.save();
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 18);
  ctx.clip();
  pebbles(ctx);
  // Thaw and frost patches, labelled where a skip would read them.
  for (const p of state.patches) {
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = p.kind === 'thaw' ? 'rgba(232,150,60,0.34)' : 'rgba(110,205,190,0.36)';
    ctx.fill();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = p.kind === 'thaw' ? 'rgba(170,95,25,0.75)' : 'rgba(30,130,115,0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, p.label, p.x, p.y, 17, p.kind === 'thaw' ? '#8a4d10' : '#0f5a4d', 'center', 800);
  }
  // Centre line and tee line.
  ctx.strokeStyle = 'rgba(90,110,120,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(SHEET.left, SHEET.centreY);
  ctx.lineTo(SHEET.right, SHEET.centreY);
  ctx.moveTo(SHEET.teeX, SHEET.top);
  ctx.lineTo(SHEET.teeX, SHEET.bottom);
  ctx.stroke();
  // Hog line and back line.
  ctx.fillStyle = 'rgba(201,79,48,0.85)';
  ctx.fillRect(SHEET.hogX - 3, SHEET.top, 6, SHEET.bottom - SHEET.top);
  ctx.fillRect(SHEET.backX - 3, SHEET.top, 6, SHEET.bottom - SHEET.top);
  text(ctx, 'HOG LINE', SHEET.hogX, SHEET.top + 18, 15, '#9c3a20', 'center', 800);
  text(ctx, 'BACK LINE', SHEET.backX - 4, SHEET.bottom - 16, 14, '#9c3a20', 'right', 800);
  text(ctx, 'FREE GUARD ZONE', (SHEET.hogX + SHEET.teeX - SHEET.houseR) / 2, SHEET.bottom - 16, 15, 'rgba(70,90,95,0.85)', 'center', 800);
  // The house: terracotta, cream, pine, cream, button.
  const rings = [
    [SHEET.houseR, '#c94f30'],
    [118, '#fbf6e9'],
    [76, '#1f7a6d'],
    [38, '#fbf6e9'],
    [15, '#c94f30'],
  ];
  for (const [r, color] of rings) {
    ctx.beginPath();
    ctx.arc(SHEET.teeX, SHEET.centreY, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,45,35,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  text(ctx, 'HOUSE', SHEET.teeX, SHEET.centreY - SHEET.houseR - 16, 16, '#7c4a2d', 'center', 800);
  // Hack.
  ctx.fillStyle = '#2c2118';
  roundRect(ctx, SHEET.hackX - 26, SHEET.centreY - 22, 12, 44, 4);
  ctx.fill();
  text(ctx, 'HACK', SHEET.hackX - 20, SHEET.centreY + 44, 14, 'rgba(70,90,95,0.9)', 'center', 800);
  ctx.restore();
  ctx.strokeStyle = '#8a6a4a';
  ctx.lineWidth = 4;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 18);
  ctx.stroke();
}

function drawStone(ctx, s, highlight) {
  const team = TEAMS[s.team];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.fillStyle = 'rgba(40,50,55,0.28)';
  ctx.beginPath();
  ctx.ellipse(3, 5, SHEET.stoneR, SHEET.stoneR * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(-6, -7, 3, 0, 0, SHEET.stoneR + 2);
  body.addColorStop(0, '#fdfdf8');
  body.addColorStop(0.55, '#cfd4cd');
  body.addColorStop(1, '#8d968f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, SHEET.stoneR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(50,60,60,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Coloured top and handle, turned by the stone's spin.
  ctx.rotate(s.angle);
  ctx.fillStyle = team.stone;
  ctx.beginPath();
  ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.stoneLight;
  ctx.beginPath();
  ctx.arc(-3.5, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.stoneDark;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.lineTo(7, 0);
  ctx.stroke();
  ctx.restore();
  if (highlight) {
    ctx.strokeStyle = '#e9a13b';
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(s.x, s.y, SHEET.stoneR + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawBrushTrail(ctx, state) {
  for (const t of state.trail) {
    const a = Math.max(0, t.life);
    ctx.fillStyle = `rgba(255,255,255,${0.38 * a})`;
    ctx.beginPath();
    ctx.ellipse(t.x, t.y, 17, 7, t.rot, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(150,180,188,${0.5 * a})`;
    ctx.lineWidth = 1.6;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(t.x - 13, t.y + i * 3.4);
      ctx.lineTo(t.x + 13, t.y + i * 3.4 + t.sway * 2.4);
      ctx.stroke();
    }
  }
  if (state.sweeping && state.activeStone) {
    const s = state.activeStone;
    ctx.save();
    ctx.translate(s.x + 34, s.y + state.brushSway * 26);
    ctx.rotate(state.brushSway * 0.5);
    ctx.fillStyle = '#7a4a26';
    roundRect(ctx, -6, -34, 12, 44, 5);
    ctx.fill();
    ctx.fillStyle = '#e9a13b';
    roundRect(ctx, -24, 8, 48, 13, 5);
    ctx.fill();
    ctx.restore();
    text(ctx, 'SWEEPING!', s.x + 40, s.y - 52, 24, '#b35c12', 'center', 900);
  }
}

function drawPrediction(ctx, state) {
  if (!state.prediction || state.phase !== 'aim') return;
  const path = state.prediction.path;
  ctx.fillStyle = 'rgba(44,33,24,0.85)';
  path.forEach((p, i) => {
    if (i === 0) return;
    ctx.beginPath();
    ctx.arc(p.x, p.y, i % 3 === 0 ? 4.5 : 3, 0, Math.PI * 2);
    ctx.fill();
  });
  const end = path[path.length - 1];
  if (end) {
    ctx.strokeStyle = TEAMS[state.turn].stone;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(end.x, end.y, SHEET.stoneR, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, 'PREDICTED REST', end.x, end.y - 34, 15, INK, 'center', 800);
  }
}

function stonePips(ctx, x, y, left, team) {
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.arc(x + i * 20, y, 8, 0, Math.PI * 2);
    ctx.fillStyle = i < left ? TEAMS[team].stone : 'rgba(247,236,215,0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(247,236,215,0.65)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawHud(ctx, state) {
  ctx.fillStyle = '#2c2118';
  ctx.fillRect(0, 0, VIEW.w, 104);
  ctx.fillStyle = '#c94f30';
  ctx.fillRect(0, 100, VIEW.w, 4);
  text(ctx, 'PEBBLE & PINE', 28, 34, 34, PAPER, 'left', 900);
  text(ctx, 'CURLING CLUB · THAW & FROST ICE', 30, 72, 16, '#d8c39a', 'left', 700);
  // End and hammer, centre stage.
  roundRect(ctx, 452, 12, 376, 80, 12);
  ctx.fillStyle = '#f7ecd7';
  ctx.fill();
  text(ctx, `END ${state.end} / ${state.totalEnds}`, 640, 34, 30, INK, 'center', 900);
  const hammerTeam = TEAMS[state.hammer];
  text(ctx, `🔨 HAMMER: ${hammerTeam.name}`, 640, 70, 22, hammerTeam.ink, 'center', 900);
  // Score, right.
  text(ctx, `${state.score[0]} — ${state.score[1]}`, 1010, 36, 44, PAPER, 'center', 900);
  text(ctx, 'YOU        PINE RIVALS', 1010, 76, 16, '#d8c39a', 'center', 800);
  stonePips(ctx, 1106, 34, state.stonesLeft[0], 0);
  stonePips(ctx, 1106, 72, state.stonesLeft[1], 1);
  text(ctx, 'STONES', 1176, 53, 13, '#d8c39a', 'center', 800);
}

function drawFooter(ctx, state) {
  ctx.fillStyle = '#2c2118';
  ctx.fillRect(0, 652, VIEW.w, 68);
  if (state.phase === 'aim' && state.turn === 0) {
    text(ctx, `AIM with mouse · ←/→ curl ${state.curl > 0 ? '↷' : state.curl < 0 ? '↶' : '·'} ${Math.abs(state.curl).toFixed(1)} · ↑/↓ weight · HOLD SPACE, release to throw`,
      28, 678, 21, PAPER, 'left', 800);
    // Weight bar.
    roundRect(ctx, 28, 696, 340, 14, 7);
    ctx.fillStyle = 'rgba(247,236,215,0.25)';
    ctx.fill();
    roundRect(ctx, 28, 696, 340 * (state.weight / 100), 14, 7);
    ctx.fillStyle = state.charging ? '#e9a13b' : '#55b3a2';
    ctx.fill();
    text(ctx, `${weightLabel(state.weight)} ${Math.round(state.weight)}`, 384, 703, 18, '#e9c98a', 'left', 900);
  } else if (state.phase === 'sliding') {
    text(ctx, state.turn === 0
      ? 'SWEEP! Hold SPACE / mouse and wiggle — sweeping straightens the line and stretches the run'
      : 'Pine Rivals are sweeping their stone home…',
    28, 686, 22, PAPER, 'left', 800);
  } else {
    text(ctx, state.message || '', 28, 686, 22, PAPER, 'left', 800);
  }
  text(ctx, 'H help · M mute · R restart', 1252, 686, 17, '#d8c39a', 'right', 700);
}

function drawShotStoneTag(ctx, state) {
  const live = state.stones.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  if (!live.length) return;
  const s = live[0];
  text(ctx, `SHOT STONE · ${TEAMS[s.team].short}`, s.x, s.y - 40, 16, TEAMS[s.team].ink, 'center', 900);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(28,19,12,0.55)';
  ctx.fillRect(0, 104, VIEW.w, 548);
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.strokeStyle = '#c94f30';
  ctx.lineWidth = 4;
  ctx.stroke();
}

function drawMenu(ctx, state) {
  panel(ctx, 300, 150, 680, 420);
  text(ctx, 'PEBBLE & PINE', 640, 205, 52, INK, 'center', 900);
  text(ctx, 'C U R L I N G   C L U B', 640, 248, 24, '#7c4a2d', 'center', 800);
  text(ctx, 'Read the ice: amber THAW lanes grab your stone,', 640, 300, 22, INK, 'center', 700);
  text(ctx, 'mint FROST lanes let it run and bend late.', 640, 330, 22, INK, 'center', 700);
  text(ctx, 'The dotted line is simulated through every patch —', 640, 366, 22, INK, 'center', 700);
  text(ctx, 'then sweeping can still bend the truth.', 640, 396, 22, INK, 'center', 700);
  const opts = [`${state.totalEnds} ENDS`, `RIVALS: ${['CLUB', 'SHARP', 'SKIP'][state.difficulty - 1]}`];
  opts.forEach((label, i) => {
    const x = 430 + i * 230;
    roundRect(ctx, x, 432, 200, 52, 10);
    ctx.fillStyle = i === 0 ? '#c94f30' : '#1f7a6d';
    ctx.fill();
    text(ctx, label, x + 100, 458, 21, '#fff8ea', 'center', 900);
  });
  text(ctx, 'Click a choice · ENTER to step onto the ice', 640, 528, 20, '#7c4a2d', 'center', 800);
}

function drawEndPanel(ctx, state) {
  // Panel sits left so the house, both teams and the brush trail stay
  // visible beside the scorecard.
  panel(ctx, 120, 168, 600, 392);
  const cx = 420;
  const r = state.lastEndResult;
  text(ctx, state.phase === 'gameOver' ? 'FULL TIME AT THE CLUB' : `END ${state.end} COMPLETE`, cx, 214, 36, INK, 'center', 900);
  if (r) {
    const line = r.points === 0
      ? 'Blank end — hammer stays where it is.'
      : `${TEAMS[r.team].name} score ${r.points}.`;
    text(ctx, line, cx, 262, 26, r.team >= 0 ? TEAMS[r.team].ink : INK, 'center', 900);
  }
  // End-by-end scorecard, in the sport's own spirit.
  const x0 = 252;
  text(ctx, 'END', x0, 312, 17, '#7c4a2d', 'center', 900);
  for (let e = 1; e <= state.totalEnds; e++) {
    text(ctx, String(e), x0 + e * 44, 312, 17, '#7c4a2d', 'center', 900);
  }
  text(ctx, 'TOTAL', x0 + (state.totalEnds + 1) * 44 + 18, 312, 17, '#7c4a2d', 'center', 900);
  [0, 1].forEach((team) => {
    const y = 350 + team * 42;
    text(ctx, team === 0 ? 'YOU' : 'PINE', x0 - 58, y, 18, TEAMS[team].ink, 'left', 900);
    for (let e = 1; e <= state.totalEnds; e++) {
      const v = state.endScores[e - 1];
      text(ctx, v ? String(v[team]) : '·', x0 + e * 44, y, 20, INK, 'center', 800);
    }
    text(ctx, String(state.score[team]), x0 + (state.totalEnds + 1) * 44 + 18, y, 24, TEAMS[team].ink, 'center', 900);
  });
  if (state.phase === 'gameOver') {
    const winner = state.score[0] === state.score[1] ? 'An honourable draw.' :
      state.score[0] > state.score[1] ? 'You take the club trophy! 🏆' : 'The Pine Rivals take it this time.';
    text(ctx, winner, cx, 462, 26, INK, 'center', 900);
    text(ctx, 'ENTER / click for a fresh match', cx, 508, 20, '#7c4a2d', 'center', 800);
  } else {
    text(ctx, `Hammer next end: ${TEAMS[state.nextHammer].name}`, cx, 462, 24, TEAMS[state.nextHammer].ink, 'center', 900);
    text(ctx, 'ENTER / click for the next end', cx, 508, 20, '#7c4a2d', 'center', 800);
  }
}

function drawHelp(ctx) {
  panel(ctx, 260, 140, 760, 452);
  text(ctx, 'HOW TO PLAY', 640, 186, 36, INK, 'center', 900);
  const lines = [
    'Mouse aims — the dotted line is the true simulated path,',
    'through thaw and frost patches, to the predicted rest.',
    '← / → set curl (in-turn / out-turn).  ↑ / ↓ set weight.',
    'Hold SPACE or mouse to charge, release to deliver.',
    'While your stone slides, hold and wiggle to SWEEP:',
    'sweeping cuts friction, straightens curl, adds length.',
    'Closest stone to the button scores; count every stone',
    'nearer than the rivals’ best. Blank end keeps hammer;',
    'scoring hands the hammer over. Guards in the free guard',
    'zone cannot be removed by the first four stones.',
    'H closes this card.',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 238 + i * 32, 21, INK, 'center', 700));
}

export function draw(ctx, state) {
  drawSheet(ctx, state);
  drawBrushTrail(ctx, state);
  drawPrediction(ctx, state);
  const live = state.stones.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  const shotId = live.length ? live[0].id : null;
  for (const s of state.stones) {
    if (!s.out) drawStone(ctx, s, s.id === shotId && state.phase !== 'menu');
  }
  if (state.phase === 'aim') {
    const ghost = { team: state.turn, x: SHEET.hackX, y: SHEET.centreY, angle: 0 };
    drawStone(ctx, ghost, false);
    text(ctx, state.turn === 0 ? 'YOUR STONE' : 'RIVALS’ STONE', SHEET.hackX, SHEET.centreY - 46, 17, TEAMS[state.turn].ink, 'center', 900);
  }
  drawShotStoneTag(ctx, state);
  if (state.callout) {
    roundRect(ctx, 290, 556, 700, 52, 12);
    ctx.fillStyle = 'rgba(44,33,24,0.92)';
    ctx.fill();
    text(ctx, state.callout, 640, 582, 22, '#f7ecd7', 'center', 900);
  }
  drawHud(ctx, state);
  drawFooter(ctx, state);
  if (state.phase === 'menu') drawMenu(ctx, state);
  if (state.phase === 'endScore' || state.phase === 'gameOver') drawEndPanel(ctx, state);
  if (state.showHelp) drawHelp(ctx);
}
