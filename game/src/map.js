// map.js — the branching room map of a run: 7 rows of rooms, then the boss.
// Every row links forward to the next, so any path you walk ends at the Tome.

export const NODE_META = {
  battle:   { icon: "⚔", label: "Battle",   color: "#e0653a" },
  elite:    { icon: "♛", label: "Elite",    color: "#e8b13c" },
  rest:     { icon: "♨", label: "Rest",     color: "#5fc98a" },
  shop:     { icon: "◈", label: "Shop",     color: "#4fb8d8" },
  treasure: { icon: "✦", label: "Treasure", color: "#ffd75e" },
  event:    { icon: "?", label: "Mystery",  color: "#b78ce8" },
  boss:     { icon: "📖", label: "The Unbound Tome", color: "#e84a6a" },
};

const ROW_TYPES = [
  ["battle", "battle", "battle"],
  ["battle", "event", "battle", "shop"],
  ["battle", "elite", "battle", "treasure"],
  ["event", "battle", "rest", "battle"],
  ["shop", "battle", "elite", "event"],
  ["battle", "treasure", "battle", "rest"],
  ["rest", "rest", "rest"],
];

// Build one run's map. rng() returns [0,1); jitter keeps maps from looking
// like a spreadsheet while edges stay readable.
export function generateMap(rng) {
  const nodes = [];
  const rows = [];
  ROW_TYPES.forEach((types, row) => {
    const shuffled = shuffle([...types], rng);
    const rowNodes = shuffled.map((type, col) => {
      const node = {
        id: `r${row}c${col}`,
        row, col, type,
        x: (col + 0.5) / shuffled.length + (rng() - 0.5) * 0.05,
        y: row,
        edges: [], visited: false, cleared: false,
      };
      nodes.push(node);
      return node;
    });
    rows.push(rowNodes);
  });
  const boss = {
    id: "boss", row: 7, col: 0, type: "boss", x: 0.5, y: 7,
    edges: [], visited: false, cleared: false,
  };
  nodes.push(boss);
  rows.push([boss]);

  for (let r = 0; r < rows.length - 1; r++) {
    const next = rows[r + 1];
    for (const node of rows[r]) {
      const sorted = [...next].sort((a, b) => Math.abs(a.x - node.x) - Math.abs(b.x - node.x));
      node.edges.push(sorted[0].id);
      // A second, crossing choice about half the time — the heart of the map.
      if (sorted[1] && rng() < 0.55) node.edges.push(sorted[1].id);
    }
    // Guarantee every room above is reachable from somewhere below.
    for (const target of next) {
      if (!rows[r].some((n) => n.edges.includes(target.id))) {
        const nearest = [...rows[r]].sort((a, b) => Math.abs(a.x - target.x) - Math.abs(b.x - target.x))[0];
        nearest.edges.push(target.id);
      }
    }
  }
  return { nodes, rows, bossId: "boss" };
}

export function nodeById(map, id) {
  return map.nodes.find((n) => n.id === id);
}

// Rooms the player may enter next: row 0 at the start, then the current
// room's outgoing edges.
export function reachableIds(map, currentId) {
  if (!currentId) return map.rows[0].map((n) => n.id);
  const cur = nodeById(map, currentId);
  return cur ? cur.edges : [];
}

export function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Small deterministic RNG so a seed in the URL replays the same run.
export function seededRng(seed) {
  let a = seed >>> 0 || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

export function randInt(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}
