// Pebble & Pine Curling — sheet geometry, teams and the thaw/frost ice map.
// The sheet runs left to right so a 1280x720 desktop window shows the whole
// end at once: hack, hog line, guard zone, house and back line in one frame.

export const VIEW = { w: 1280, h: 720 };

export const SHEET = {
  left: 46,
  right: 1234,
  top: 118,
  bottom: 642,
  hackX: 150,
  hogX: 430,
  teeX: 1046,
  backX: 1212,
  centreY: 380,
  houseR: 158,
  stoneR: 17,
};

export const TEAMS = [
  {
    id: 0,
    name: 'YOU',
    short: 'TERRACOTTA',
    stone: '#c94f30',
    stoneDark: '#8f2f1a',
    stoneLight: '#f08a63',
    ink: '#7c2812',
  },
  {
    id: 1,
    name: 'PINE RIVALS',
    short: 'PINE',
    stone: '#1f7a6d',
    stoneDark: '#0f4a42',
    stoneLight: '#55b3a2',
    ink: '#0d463e',
  },
];

// Friction patches are the game's signature read: a warm thaw lane grabs a
// stone and kills its curl, a frost lane lets it run long and bend late.
// Positions rotate by end so no two ends ask for quite the same line, and
// the dotted prediction line is simulated through them, patch by patch.
const ICE_MAPS = [
  [
    { kind: 'thaw', x: 620, y: 332, rx: 150, ry: 70, label: 'THAW · SLOW' },
    { kind: 'frost', x: 800, y: 448, rx: 140, ry: 64, label: 'FROST · FAST' },
    { kind: 'thaw', x: 905, y: 255, rx: 105, ry: 46, label: 'THAW' },
  ],
  [
    { kind: 'frost', x: 590, y: 432, rx: 145, ry: 66, label: 'FROST · FAST' },
    { kind: 'thaw', x: 790, y: 330, rx: 155, ry: 70, label: 'THAW · SLOW' },
    { kind: 'frost', x: 930, y: 500, rx: 100, ry: 44, label: 'FROST' },
  ],
  [
    { kind: 'thaw', x: 560, y: 380, rx: 130, ry: 78, label: 'THAW · SLOW' },
    { kind: 'frost', x: 760, y: 250, rx: 120, ry: 50, label: 'FROST · FAST' },
    { kind: 'frost', x: 880, y: 485, rx: 125, ry: 52, label: 'FROST' },
  ],
  [
    { kind: 'frost', x: 640, y: 322, rx: 150, ry: 64, label: 'FROST · FAST' },
    { kind: 'thaw', x: 825, y: 440, rx: 150, ry: 66, label: 'THAW · SLOW' },
    { kind: 'thaw', x: 700, y: 520, rx: 95, ry: 40, label: 'THAW' },
  ],
];

export function iceMapForEnd(end) {
  return ICE_MAPS[(end - 1) % ICE_MAPS.length].map((p) => ({ ...p }));
}

export const SHOT_NAMES = [
  'Draw', 'Guard', 'Takeout', 'Freeze', 'Hit & Roll', 'Raise', 'Tick', 'Clearing',
];

export function weightLabel(weight) {
  if (weight < 34) return 'GUARD WEIGHT';
  if (weight < 52) return 'DRAW WEIGHT';
  if (weight < 68) return 'FIRM DRAW';
  if (weight < 84) return 'TAKEOUT WEIGHT';
  return 'PEEL WEIGHT';
}
