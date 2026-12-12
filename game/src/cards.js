// cards.js — every card, enemy and relic in Ember & Ink, plus deck helpers.
// A card definition is plain data; combat.js interprets the effect fields:
// dmg/hits, block, draw, energy, burn, vuln, weak, heal, strength, aoe, exhaust.

export const CARDS = {
  "ember-slash":   { name: "Ember Slash",    cost: 1, type: "Attack", rarity: "starter",  icon: "⚔", hue: 18,  dmg: 6 },
  "ink-guard":     { name: "Ink Guard",      cost: 1, type: "Skill",  rarity: "starter",  icon: "🛡", hue: 222, block: 5 },
  "spark-dart":    { name: "Spark Dart",     cost: 0, type: "Attack", rarity: "starter",  icon: "✦", hue: 42,  dmg: 3 },
  "cinder-jab":    { name: "Cinder Jab",     cost: 0, type: "Attack", rarity: "common",   icon: "•", hue: 24,  dmg: 4 },
  "twin-fangs":    { name: "Twin Fangs",     cost: 1, type: "Attack", rarity: "common",   icon: "⋈", hue: 350, dmg: 4, hits: 2 },
  "paper-shield":  { name: "Paper Shield",   cost: 1, type: "Skill",  rarity: "common",   icon: "▭", hue: 210, block: 8 },
  "quick-sketch":  { name: "Quick Sketch",   cost: 1, type: "Skill",  rarity: "common",   icon: "✎", hue: 160, draw: 2 },
  "kindling":      { name: "Kindling",       cost: 0, type: "Skill",  rarity: "common",   icon: "♨", hue: 32,  energy: 1, exhaust: true },
  "soot-bomb":     { name: "Soot Bomb",      cost: 1, type: "Attack", rarity: "common",   icon: "✸", hue: 280, dmg: 4, aoe: true, burn: 2 },
  "wax-seal":      { name: "Wax Seal",       cost: 2, type: "Skill",  rarity: "common",   icon: "⬢", hue: 46,  block: 13 },
  "glass-dagger":  { name: "Glass Dagger",   cost: 1, type: "Attack", rarity: "uncommon", icon: "†", hue: 190, dmg: 11 },
  "ink-flood":     { name: "Ink Flood",      cost: 2, type: "Attack", rarity: "uncommon", icon: "≈", hue: 230, dmg: 7, aoe: true, weak: 1 },
  "rune-eraser":   { name: "Rune Eraser",    cost: 1, type: "Attack", rarity: "uncommon", icon: "⌫", hue: 265, dmg: 5, vuln: 2, stripBlock: true },
  "second-draft":  { name: "Second Draft",   cost: 1, type: "Skill",  rarity: "uncommon", icon: "↺", hue: 150, draw: 3, exhaust: true },
  "ember-heart":   { name: "Ember Heart",    cost: 1, type: "Skill",  rarity: "uncommon", icon: "♥", hue: 345, heal: 7, exhaust: true },
  "flame-margin":  { name: "Flame Marginalia", cost: 1, type: "Power", rarity: "uncommon", icon: "❦", hue: 14, strength: 2 },
  "echo-page":     { name: "Echo Page",      cost: 0, type: "Skill",  rarity: "uncommon", icon: "♫", hue: 175, energy: 1, draw: 1, exhaust: true },
  "iron-bookmark": { name: "Iron Bookmark",  cost: 1, type: "Skill",  rarity: "uncommon", icon: "⚑", hue: 200, block: 7, draw: 1 },
  "inferno-appendix": { name: "Inferno Appendix", cost: 3, type: "Attack", rarity: "rare", icon: "☄", hue: 8, dmg: 13, aoe: true, burn: 3 },
  "starfall-index":   { name: "Starfall Index",   cost: 3, type: "Attack", rarity: "rare", icon: "★", hue: 255, dmg: 8, hits: 3 },
  "grand-binding":    { name: "Grand Binding",    cost: 2, type: "Skill",  rarity: "rare", icon: "▦", hue: 215, block: 20 },
  "phoenix-folio":    { name: "Phoenix Folio",    cost: 2, type: "Power",  rarity: "rare", icon: "🕊", hue: 36, strength: 1, regen: 3 },
  "time-margin":      { name: "Time Margin",      cost: 1, type: "Skill",  rarity: "rare", icon: "◷", hue: 185, energy: 2, draw: 2, exhaust: true },
  "dazed":         { name: "Dazed",          cost: 0, type: "Status", rarity: "status",   icon: "?", hue: 0, unplayable: true, exhaust: true },
};

export const REWARD_POOL = Object.keys(CARDS).filter(
  (id) => ["common", "uncommon", "rare"].includes(CARDS[id].rarity),
);

export function starterDeck() {
  const ids = [
    "ember-slash", "ember-slash", "ember-slash", "ember-slash",
    "ink-guard", "ink-guard", "ink-guard", "ink-guard",
    "spark-dart", "quick-sketch",
  ];
  return ids.map((id) => makeCard(id));
}

let uidCounter = 1;
export function makeCard(id, upgraded = false) {
  return { uid: uidCounter++, id, up: upgraded };
}

// Effective numbers for a card instance (upgrades add a flat, readable bump).
export function cardStats(card) {
  const base = CARDS[card.id];
  const s = { ...base, hits: base.hits || 1 };
  if (card.up) {
    if (s.dmg) s.dmg += s.hits > 1 ? 2 : 3;
    if (s.block) s.block += 4;
    if (s.heal) s.heal += 4;
    if (s.draw && !s.dmg && !s.block) s.draw += 1;
    if (s.strength) s.strength += 1;
    if (s.burn) s.burn += 1;
  }
  return s;
}

export function cardText(card) {
  const s = cardStats(card);
  const parts = [];
  if (s.unplayable) return "Unplayable. Exhausts at end of turn.";
  if (s.dmg) parts.push(`Deal ${s.dmg}${s.hits > 1 ? ` × ${s.hits}` : ""} damage${s.aoe ? " to ALL enemies" : ""}.`);
  if (s.stripBlock) parts.push("Remove the target's Block.");
  if (s.burn) parts.push(`Apply ${s.burn} Burn.`);
  if (s.vuln) parts.push(`Apply ${s.vuln} Vulnerable.`);
  if (s.weak) parts.push(`Apply ${s.weak} Weak.`);
  if (s.block) parts.push(`Gain ${s.block} Block.`);
  if (s.draw) parts.push(`Draw ${s.draw} card${s.draw > 1 ? "s" : ""}.`);
  if (s.energy) parts.push(`Gain ${s.energy} Energy.`);
  if (s.heal) parts.push(`Heal ${s.heal} HP.`);
  if (s.strength) parts.push(`Gain ${s.strength} Strength.`);
  if (s.regen) parts.push(`Heal ${s.regen} HP each turn.`);
  if (s.exhaust) parts.push("Exhaust.");
  return parts.join(" ");
}

export const RELICS = {
  "ember-bookmark": { name: "Ember Bookmark", icon: "🔖", text: "Your first Attack each combat deals +4 damage." },
  "moth-lantern":   { name: "Moth Lantern",   icon: "🏮", text: "Gain +1 Energy on your first turn of each combat." },
  "inkwell":        { name: "Bottomless Inkwell", icon: "🖋", text: "Draw +1 card on your first turn of each combat." },
  "wax-heart":      { name: "Wax Heart",      icon: "🕯", text: "+12 Max HP. Heal 12 now." },
  "iron-quill":     { name: "Iron Quill",     icon: "🪶", text: "Start each combat with 1 Strength." },
  "glass-lens":     { name: "Glass Lens",     icon: "🔍", text: "Vulnerable you apply lasts +1 turn." },
  "brass-compass":  { name: "Brass Compass",  icon: "🧭", text: "Gain 40% more gold from battles." },
  "phoenix-feather": { name: "Phoenix Feather", icon: "🔥", text: "The first time you would die, revive at 30% HP." },
  "coin-purse":     { name: "Coin Purse",     icon: "👛", text: "Gain 90 gold now." },
  "ashen-crown":    { name: "Ashen Crown",    icon: "👑", text: "Start each combat with 8 Block." },
};

export const ENEMIES = {
  "soot-imp":      { name: "Soot Imp",       icon: "👺", hp: [22, 28], hue: 16,
    moves: [{ kind: "attack", amt: 6 }, { kind: "attack", amt: 8 }, { kind: "defend", amt: 6 }] },
  "paper-wraith":  { name: "Paper Wraith",   icon: "👻", hp: [26, 34], hue: 220,
    moves: [{ kind: "attack", amt: 7 }, { kind: "hex", amt: 1 }, { kind: "attack", amt: 10 }] },
  "candle-knight": { name: "Candle Knight",  icon: "♞", hp: [38, 46], hue: 42,
    moves: [{ kind: "attack", amt: 9 }, { kind: "defend", amt: 10 }, { kind: "multi", amt: 4, hits: 2 }] },
  "ink-hound":     { name: "Ink Hound",      icon: "🐺", hp: [30, 38], hue: 250,
    moves: [{ kind: "multi", amt: 3, hits: 3 }, { kind: "attack", amt: 8 }, { kind: "buff", amt: 2 }] },
  "wax-golem":     { name: "Wax Golem",      icon: "🗿", hp: [52, 64], hue: 36,
    moves: [{ kind: "attack", amt: 12 }, { kind: "defend", amt: 14 }, { kind: "attack", amt: 9 }] },
  "bookmark-bat":  { name: "Bookmark Bat",   icon: "🦇", hp: [20, 26], hue: 285,
    moves: [{ kind: "attack", amt: 5 }, { kind: "attack", amt: 7 }, { kind: "hex", amt: 1 }] },
  "gilded-archivist": { name: "Gilded Archivist", icon: "🦉", hp: [86, 96], hue: 48, elite: true,
    moves: [{ kind: "attack", amt: 13 }, { kind: "buff", amt: 3 }, { kind: "multi", amt: 6, hits: 2 }, { kind: "defend", amt: 16 }] },
  "furnace-saint": { name: "Furnace Saint",  icon: "😇", hp: [92, 104], hue: 10, elite: true,
    moves: [{ kind: "multi", amt: 5, hits: 3 }, { kind: "attack", amt: 16 }, { kind: "defend", amt: 12 }, { kind: "hex", amt: 2 }] },
  "unbound-tome":  { name: "The Unbound Tome", icon: "📖", hp: [150, 150], hue: 265, boss: true,
    moves: [{ kind: "attack", amt: 15 }, { kind: "hex", amt: 2 }, { kind: "multi", amt: 7, hits: 2 }, { kind: "buff", amt: 3 }, { kind: "attack", amt: 19 }] },
};

export const BATTLE_GROUPS = [
  ["soot-imp", "bookmark-bat"],
  ["paper-wraith", "soot-imp"],
  ["ink-hound", "bookmark-bat", "soot-imp"],
  ["candle-knight", "paper-wraith"],
  ["wax-golem"],
  ["ink-hound", "candle-knight"],
  ["paper-wraith", "paper-wraith", "bookmark-bat"],
];
export const ELITE_GROUPS = [["gilded-archivist"], ["furnace-saint"], ["gilded-archivist", "bookmark-bat"]];
