// combat.js — the turn engine: energy, drawing, intents, statuses, damage.
// It mutates the combat state and reports events; render.js shows them and
// main.js decides what a victory or a defeat means for the run.

import { ENEMIES, cardStats, makeCard } from "./cards.js";
import { randInt, shuffle } from "./map.js";

export function spawnEnemy(rng, id) {
  const def = ENEMIES[id];
  const hp = randInt(rng, def.hp[0], def.hp[1]);
  return {
    id, name: def.name, icon: def.icon, hue: def.hue,
    elite: !!def.elite, boss: !!def.boss,
    hp, maxHp: hp, block: 0, strength: 0,
    burn: 0, vuln: 0, weak: 0,
    moves: def.moves, moveIdx: randInt(rng, 0, def.moves.length - 1),
    intent: null, flash: 0,
  };
}

export function intentOf(enemy) {
  return enemy.moves[enemy.moveIdx % enemy.moves.length];
}

// The pill above an enemy: what it will do when you end your turn.
export function intentLabel(enemy) {
  const m = intentOf(enemy);
  if (m.kind === "attack") return { icon: "⚔", text: `Attack ${attackDamage(enemy, m.amt)}`, danger: true };
  if (m.kind === "multi") return { icon: "⚔", text: `Attack ${attackDamage(enemy, m.amt)} × ${m.hits}`, danger: true };
  if (m.kind === "defend") return { icon: "🛡", text: `Defend ${m.amt}`, danger: false };
  if (m.kind === "buff") return { icon: "⬆", text: `Strength +${m.amt}`, danger: false };
  if (m.kind === "hex") return { icon: "✦", text: `Hex: +${m.amt} Dazed`, danger: false };
  return { icon: "?", text: "…", danger: false };
}

export function attackDamage(enemy, base) {
  let dmg = base + enemy.strength;
  if (enemy.weak > 0) dmg = Math.floor(dmg * 0.75);
  return Math.max(0, dmg);
}

export function createCombat(rng, deck, enemyIds, relics) {
  const combat = {
    rng, turn: 0, energy: 3, maxEnergy: 3,
    drawPile: shuffle(deck.map((c) => ({ ...c })), rng),
    hand: [], discardPile: [], exhaustPile: [],
    enemies: enemyIds.map((id) => spawnEnemy(rng, id)),
    playerBlock: relics.includes("ashen-crown") ? 8 : 0,
    playerStrength: relics.includes("iron-quill") ? 1 : 0,
    regen: 0, firstAttackDone: false, over: false,
    log: [],
  };
  for (const e of combat.enemies) e.intent = intentOf(e);
  return combat;
}

export function drawCards(combat, n) {
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    if (combat.drawPile.length === 0) {
      if (combat.discardPile.length === 0) break;
      combat.drawPile = shuffle(combat.discardPile, combat.rng);
      combat.discardPile = [];
      combat.log.push("Discard pile shuffled into the deck.");
    }
    if (combat.hand.length >= 10) break;
    combat.hand.push(combat.drawPile.pop());
    drawn++;
  }
  return drawn;
}

// Start of the player's turn: block falls away, energy refills, draw five
// (plus relic and power bonuses). Returns events for floating text.
export function startPlayerTurn(combat, run) {
  const events = [];
  combat.turn += 1;
  combat.playerBlock = combat.turn === 1 ? combat.playerBlock : 0;
  combat.energy = combat.maxEnergy + (combat.turn === 1 && run.relics.includes("moth-lantern") ? 1 : 0);
  if (combat.regen > 0 && run.hp > 0) {
    const healed = Math.min(combat.regen, run.maxHp - run.hp);
    run.hp += healed;
    if (healed > 0) events.push({ kind: "heal", target: "player", amount: healed });
  }
  const drawN = 5 + (combat.turn === 1 && run.relics.includes("inkwell") ? 1 : 0);
  drawCards(combat, drawN);
  combat.log.push(`— Turn ${combat.turn}: draw ${drawN}, energy ${combat.energy}.`);
  return events;
}

function damageEnemy(combat, run, enemy, raw, events) {
  let dmg = raw;
  if (enemy.vuln > 0) dmg = Math.floor(dmg * 1.5);
  const blocked = Math.min(enemy.block, dmg);
  enemy.block -= blocked;
  const dealt = dmg - blocked;
  enemy.hp -= dealt;
  enemy.flash = Date.now();
  events.push({ kind: "hit", target: enemy, amount: dealt, blocked });
  if (enemy.hp <= 0) {
    enemy.hp = 0;
    combat.log.push(`${enemy.name} is unbound!`);
    events.push({ kind: "death", target: enemy });
  }
  return dealt;
}

export function livingEnemies(combat) {
  return combat.enemies.filter((e) => e.hp > 0);
}

// Play one card from hand. target is an enemy object for single-target
// attacks, or null. Returns {ok, events, reason}.
export function playCard(combat, run, card, target) {
  const s = cardStats(card);
  if (s.unplayable) return { ok: false, reason: "That card cannot be played." };
  if (s.cost > combat.energy) return { ok: false, reason: "Not enough energy." };
  const needsTarget = s.dmg && !s.aoe;
  if (needsTarget && (!target || target.hp <= 0)) return { ok: false, reason: "Choose a target." };

  combat.energy -= s.cost;
  combat.hand = combat.hand.filter((c) => c.uid !== card.uid);
  const events = [];
  const targets = s.aoe ? livingEnemies(combat) : needsTarget ? [target] : [];

  if (s.dmg) {
    let bonus = combat.playerStrength;
    if (!combat.firstAttackDone && run.relics.includes("ember-bookmark")) bonus += 4;
    combat.firstAttackDone = true;
    for (const enemy of targets) {
      if (s.stripBlock) enemy.block = 0;
      for (let h = 0; h < s.hits; h++) {
        if (enemy.hp > 0) damageEnemy(combat, run, enemy, s.dmg + bonus, events);
      }
      if (enemy.hp > 0) {
        if (s.burn) enemy.burn += s.burn;
        if (s.vuln) enemy.vuln += s.vuln + (run.relics.includes("glass-lens") ? 1 : 0);
        if (s.weak) enemy.weak += s.weak;
      }
    }
    combat.log.push(`${s.name} hits for ${s.dmg + bonus}${s.hits > 1 ? ` × ${s.hits}` : ""}.`);
  }
  if (s.block) {
    combat.playerBlock += s.block;
    events.push({ kind: "block", target: "player", amount: s.block });
    combat.log.push(`${s.name}: +${s.block} Block.`);
  }
  if (s.draw) drawCards(combat, s.draw);
  if (s.energy) combat.energy += s.energy;
  if (s.heal) {
    const healed = Math.min(s.heal, run.maxHp - run.hp);
    run.hp += healed;
    events.push({ kind: "heal", target: "player", amount: healed });
  }
  if (s.strength) {
    combat.playerStrength += s.strength;
    combat.log.push(`${s.name}: +${s.strength} Strength for this combat.`);
  }
  if (s.regen) combat.regen += s.regen;

  if (s.type === "Power" || s.exhaust) combat.exhaustPile.push(card);
  else combat.discardPile.push(card);

  if (livingEnemies(combat).length === 0) combat.over = "won";
  return { ok: true, events };
}

// End the player's turn: hand is discarded (Dazed exhausts), then each
// living enemy performs the intent it showed. Burn ticks first.
export function enemyPhase(combat, run) {
  const events = [];
  for (const card of combat.hand) {
    if (cardStats(card).exhaust && cardStats(card).unplayable) combat.exhaustPile.push(card);
    else combat.discardPile.push(card);
  }
  combat.hand = [];

  for (const enemy of livingEnemies(combat)) {
    if (enemy.burn > 0) {
      enemy.hp -= enemy.burn;
      events.push({ kind: "burn", target: enemy, amount: enemy.burn });
      combat.log.push(`${enemy.name} burns for ${enemy.burn}.`);
      enemy.burn = Math.max(0, enemy.burn - 1);
      if (enemy.hp <= 0) {
        enemy.hp = 0;
        events.push({ kind: "death", target: enemy });
        continue;
      }
    }
    const move = intentOf(enemy);
    enemy.block = 0;
    if (move.kind === "attack" || move.kind === "multi") {
      const hits = move.hits || 1;
      for (let h = 0; h < hits; h++) {
        const dmg = attackDamage(enemy, move.amt);
        const blocked = Math.min(combat.playerBlock, dmg);
        combat.playerBlock -= blocked;
        const dealt = dmg - blocked;
        run.hp -= dealt;
        events.push({ kind: "playerHit", target: "player", amount: dealt, blocked, from: enemy });
      }
      combat.log.push(`${enemy.name} attacks${hits > 1 ? ` ${hits} times` : ""}.`);
    } else if (move.kind === "defend") {
      enemy.block += move.amt;
      events.push({ kind: "block", target: enemy, amount: move.amt });
      combat.log.push(`${enemy.name} braces behind ${move.amt} Block.`);
    } else if (move.kind === "buff") {
      enemy.strength += move.amt;
      combat.log.push(`${enemy.name} grows stronger (+${move.amt} Strength).`);
    } else if (move.kind === "hex") {
      for (let i = 0; i < move.amt; i++) combat.discardPile.push(makeCard("dazed"));
      combat.log.push(`${enemy.name} hexes you: ${move.amt} Dazed into your discard.`);
      events.push({ kind: "hex", target: "player", amount: move.amt });
    }
    if (enemy.vuln > 0) enemy.vuln -= 1;
    if (enemy.weak > 0) enemy.weak -= 1;
    enemy.moveIdx += 1;
    enemy.intent = intentOf(enemy);
    if (run.hp <= 0) break;
  }
  if (livingEnemies(combat).length === 0) combat.over = "won";
  if (run.hp <= 0) combat.over = "lost";
  return events;
}
