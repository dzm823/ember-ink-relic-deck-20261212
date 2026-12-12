// main.js — Ember & Ink run flow: title, map, rooms (battle / elite / rest /
// shop / treasure / mystery / boss), rewards, victory and defeat.
// A run is eight rooms up a branching map; your deck is what you draft.

import {
  CARDS, RELICS, REWARD_POOL, BATTLE_GROUPS, ELITE_GROUPS,
  makeCard, starterDeck, cardStats,
} from "./cards.js";
import { generateMap, nodeById, seededRng, pick, randInt, shuffle } from "./map.js";
import { createCombat, startPlayerTurn, playCard, enemyPhase, livingEnemies } from "./combat.js";
import {
  $, el, cardElement, renderTopbar, renderCombat, renderMap,
  rewardChoicesHtml, showDeckOverlay, hideOverlay, toast, floatText, shake,
} from "./render.js";
import { sfx, setMuted, isMuted } from "./audio.js";

const params = new URLSearchParams(location.search);
const SHOT = params.get("shot");

let run = null;
let combat = null;
let selectedUid = null;
let busy = false;

function newRun(seed) {
  const rng = seededRng(seed);
  return {
    seed, rng,
    hp: 72, maxHp: 72, gold: 60,
    deck: starterDeck(),
    relics: ["ember-bookmark"],
    map: generateMap(rng),
    currentNodeId: null, roomsCleared: 0,
    cardsPlayed: 0, damageDealt: 0, featherUsed: false,
    screen: "title",
  };
}

function randomRelic() {
  const pool = Object.keys(RELICS).filter((id) => !run.relics.includes(id));
  return pool.length ? pick(run.rng, pool) : null;
}

function gainRelic(id) {
  if (!id || run.relics.includes(id)) return;
  run.relics.push(id);
  if (id === "wax-heart") { run.maxHp += 12; run.hp += 12; }
  if (id === "coin-purse") run.gold += 90;
  toast(`Relic gained: ${RELICS[id].icon} ${RELICS[id].name}`);
  sfx.coin();
}

// ---------- title ----------
function showTitle() {
  run.screen = "title";
  $("#screen").innerHTML = `
  <div class="screen-pad">
    <h1 class="game-title">EMBER &amp; INK</h1>
    <div class="subtitle">A roguelike deckbuilder in a burning library. Climb eight rooms of
      branching paths, read every enemy's intent, draft a deck card by card —
      and unbind the Tome at the top.</div>
    <div class="howto">
      <div class="panel"><b>⚔ Read the intent</b>Every enemy shows its next move above its head.
        Block the big hits, burn the armored, hex-proof your draw.</div>
      <div class="panel"><b>🂠 Build the deck</b>Win a room, draft 1 of 3 cards. Elites drop relics,
        rests upgrade, shops sell — a lean deck beats a fat one.</div>
      <div class="panel"><b>🗺 Choose the road</b>The map branches: safe battles, greedy elites,
        a rest before the boss. Every road ends at the Unbound Tome.</div>
    </div>
    <button class="btn" id="btn-start">▶ Begin the Run</button>
    <div class="subtitle" style="font-size:15px">Click a card, then a target · Keys 1–9 play cards · Enter ends turn · Seed ${run.seed} (?seed= to replay)</div>
  </div>`;
  $("#btn-start").addEventListener("click", () => { sfx.pick(); showMap(); });
  renderTopbar(run);
}

function showMap() {
  run.screen = "map";
  combat = null;
  selectedUid = null;
  renderMap(run, { onNode: enterNode });
}

// ---------- rooms ----------
function enterNode(node) {
  run.currentNodeId = node.id;
  node.visited = true;
  sfx.pick();
  if (node.type === "battle") startBattle(pick(run.rng, BATTLE_GROUPS), "battle");
  else if (node.type === "elite") startBattle(pick(run.rng, ELITE_GROUPS), "elite");
  else if (node.type === "boss") startBattle(["unbound-tome"], "boss");
  else if (node.type === "rest") showRest();
  else if (node.type === "shop") showShop();
  else if (node.type === "treasure") showTreasure();
  else if (node.type === "event") showEvent();
}

function clearRoom() {
  const node = nodeById(run.map, run.currentNodeId);
  if (node && !node.cleared) { node.cleared = true; run.roomsCleared += 1; }
}

// ---------- combat ----------
function startBattle(enemyIds, kind) {
  run.screen = "combat";
  run.battleKind = kind;
  combat = createCombat(run.rng, run.deck, enemyIds, run.relics);
  selectedUid = null;
  startPlayerTurn(combat, run);
  drawCombat();
}

function drawCombat() {
  renderCombat(run, combat, selectedUid, {
    onCard: clickCard,
    onEnemy: clickEnemy,
    onEndTurn: endTurn,
  });
}

function clickCard(card) {
  if (busy || !combat || combat.over) return;
  const s = cardStats(card);
  if (s.unplayable) { toast("Dazed cannot be played — it exhausts at end of turn."); return; }
  if (s.cost > combat.energy) { toast("Not enough energy for that card."); return; }
  if (s.dmg && !s.aoe) {
    selectedUid = selectedUid === card.uid ? null : card.uid;
    if (selectedUid) toast(`${s.name}: choose a target (Esc to cancel).`);
    drawCombat();
    return;
  }
  resolvePlay(card, null);
}

function clickEnemy(index) {
  if (busy || !combat || selectedUid === null) return;
  const card = combat.hand.find((c) => c.uid === selectedUid);
  const enemy = combat.enemies[index];
  if (!card || enemy.hp <= 0) return;
  selectedUid = null;
  resolvePlay(card, enemy);
}

function resolvePlay(card, target) {
  const before = combat.enemies.map((e) => e.hp);
  const result = playCard(combat, run, card, target);
  if (!result.ok) { toast(result.reason); drawCombat(); return; }
  run.cardsPlayed += 1;
  combat.enemies.forEach((e, i) => { run.damageDealt += Math.max(0, before[i] - e.hp); });
  sfx.play();
  drawCombat();
  showEvents(result.events);
  if (combat.over === "won") setTimeout(battleWon, 750);
}

function showEvents(events) {
  const enemyEls = document.querySelectorAll("#enemies .enemy");
  for (const ev of events) {
    if (ev.target === "player") {
      const hero = $("#hero");
      if (ev.kind === "playerHit" && ev.amount > 0) { floatText(hero, `-${ev.amount}`, "dmg"); shake(hero); sfx.hurt(); }
      if (ev.kind === "playerHit" && ev.amount === 0 && ev.blocked > 0) floatText(hero, "Blocked!", "block");
      if (ev.kind === "block") { floatText(hero, `🛡 +${ev.amount}`, "block"); sfx.block(); }
      if (ev.kind === "heal" && ev.amount > 0) floatText(hero, `+${ev.amount} ♥`, "heal");
      if (ev.kind === "hex") floatText(hero, `✦ +${ev.amount} Dazed`, "burn");
    } else {
      const idx = combat.enemies.indexOf(ev.target);
      const node = enemyEls[idx];
      if (ev.kind === "hit") { floatText(node, ev.amount > 0 ? `-${ev.amount}` : "Blocked!", ev.amount > 0 ? "dmg" : "block"); shake(node); sfx.hit(); }
      if (ev.kind === "burn") floatText(node, `🔥 -${ev.amount}`, "burn");
      if (ev.kind === "block") floatText(node, `🛡 +${ev.amount}`, "block");
    }
  }
}

function endTurn() {
  if (busy || !combat || combat.over) return;
  busy = true;
  selectedUid = null;
  const events = enemyPhase(combat, run);
  drawCombat();
  showEvents(events);
  setTimeout(() => {
    busy = false;
    if (combat.over === "won") return battleWon();
    if (run.hp <= 0) return playerDied();
    const turnEvents = startPlayerTurn(combat, run);
    sfx.draw();
    drawCombat();
    showEvents(turnEvents);
  }, SHOT ? 60 : 820);
}

function playerDied() {
  if (run.relics.includes("phoenix-feather") && !run.featherUsed) {
    run.featherUsed = true;
    run.hp = Math.ceil(run.maxHp * 0.3);
    combat.over = null;
    toast("🔥 The Phoenix Feather revives you!");
    sfx.win();
    const events = startPlayerTurn(combat, run);
    drawCombat();
    showEvents(events);
    return;
  }
  run.hp = 0;
  sfx.lose();
  showEnd(false);
}

function battleWon() {
  clearRoom();
  sfx.win();
  if (run.battleKind === "boss") return showEnd(true);
  const base = run.battleKind === "elite" ? randInt(run.rng, 38, 55) : randInt(run.rng, 16, 28);
  const gold = Math.round(base * (run.relics.includes("brass-compass") ? 1.4 : 1));
  run.gold += gold;
  const relic = run.battleKind === "elite" ? randomRelic() : null;
  showReward(gold, relic);
}

// ---------- rewards & rooms between fights ----------
function draftChoices(count = 3, rareBoost = false) {
  const choices = [];
  const guard = new Set();
  while (choices.length < count) {
    const roll = run.rng();
    const rarity = roll < (rareBoost ? 0.34 : 0.12) ? "rare" : roll < 0.48 ? "uncommon" : "common";
    const pool = REWARD_POOL.filter((id) => CARDS[id].rarity === rarity && !guard.has(id));
    if (!pool.length) continue;
    const id = pick(run.rng, pool);
    guard.add(id);
    choices.push(makeCard(id));
  }
  return choices;
}

function showReward(gold, relicId) {
  run.screen = "reward";
  const title = run.battleKind === "elite" ? "♛ Elite Unbound!" : "⚔ Victory!";
  const relicText = relicId ? ` · Relic: ${RELICS[relicId].icon} ${RELICS[relicId].name}` : "";
  $("#screen").innerHTML = rewardChoicesHtml(title, `◈ +${gold} gold${relicText} · ♥ ${run.hp}/${run.maxHp}`);
  if (relicId) gainRelic(relicId);
  const row = $("#reward-row");
  for (const card of draftChoices(3, run.battleKind === "elite")) {
    const node = cardElement(card, "big");
    node.classList.add("reward-card");
    node.addEventListener("click", () => {
      run.deck.push(card);
      toast(`${CARDS[card.id].name} added to your deck (${run.deck.length} cards).`);
      sfx.pick();
      showMap();
    });
    row.appendChild(node);
  }
  $("#btn-skip-reward").addEventListener("click", showMap);
  renderTopbar(run);
}

function showRest() {
  run.screen = "rest";
  const heal = Math.round(run.maxHp * 0.3);
  $("#screen").innerHTML = `
  <div class="screen-pad">
    <h2 class="screen-title">♨ A Quiet Alcove</h2>
    <div class="subtitle">Candlelight, a dry page, a moment to breathe before the shelves close in again.</div>
    <div class="choice-row">
      <button class="panel choice-card" id="rest-heal"><b>♥ Rest</b>Heal ${heal} HP (30% of max).<br>Now ♥ ${run.hp}/${run.maxHp}.</button>
      <button class="panel choice-card" id="rest-upgrade"><b>✎ Annotate</b>Upgrade one card in your deck permanently: more damage, more Block, stronger effects.</button>
    </div>
  </div>`;
  $("#rest-heal").addEventListener("click", () => {
    run.hp = Math.min(run.maxHp, run.hp + heal);
    clearRoom(); sfx.pick(); showMap();
  });
  $("#rest-upgrade").addEventListener("click", () => {
    showDeckOverlay(run, "✎ Choose a card to upgrade", (card) => {
      if (card.up) { toast("That card is already upgraded."); return; }
      card.up = true;
      hideOverlay();
      toast(`${CARDS[card.id].name}+ — upgraded for the rest of the run.`);
      clearRoom(); sfx.win(); showMap();
    });
  });
  renderTopbar(run);
}

function showShop() {
  run.screen = "shop";
  const stock = draftChoices(3, true).map((card) => ({
    card, price: CARDS[card.id].rarity === "rare" ? 145 : CARDS[card.id].rarity === "uncommon" ? 95 : 55,
  }));
  const relicId = randomRelic();
  const draw = () => {
    $("#screen").innerHTML = `
    <div class="screen-pad">
      <h2 class="screen-title">◈ The Margin Merchant</h2>
      <div class="reward-gold">You have ◈ ${run.gold} gold</div>
      <div class="choice-row" id="shop-row"></div>
      <div style="display:flex;gap:16px">
        ${relicId && !run.relics.includes(relicId) ? `<button class="btn btn-ghost" id="shop-relic">${RELICS[relicId].icon} ${RELICS[relicId].name} — ◈ 150</button>` : ""}
        <button class="btn btn-ghost" id="shop-remove">⌫ Remove a card — ◈ 75</button>
        <button class="btn" id="shop-leave">Leave →</button>
      </div>
    </div>`;
    const row = $("#shop-row");
    for (const item of stock) {
      const wrap = el("div");
      const node = cardElement(item.card, "big");
      node.classList.add("reward-card");
      if (item.sold) node.style.opacity = ".3";
      wrap.appendChild(node);
      wrap.appendChild(el("div", "price-tag", item.sold ? "SOLD" : `◈ ${item.price} gold`));
      node.addEventListener("click", () => {
        if (item.sold) return;
        if (run.gold < item.price) { toast("Not enough gold."); return; }
        run.gold -= item.price;
        item.sold = true;
        run.deck.push(item.card);
        sfx.coin();
        draw();
      });
      row.appendChild(wrap);
    }
    const relicBtn = $("#shop-relic");
    if (relicBtn) relicBtn.addEventListener("click", () => {
      if (run.gold < 150) { toast("Not enough gold."); return; }
      run.gold -= 150;
      gainRelic(relicId);
      draw();
    });
    $("#shop-remove").addEventListener("click", () => {
      if (run.gold < 75) { toast("Not enough gold."); return; }
      showDeckOverlay(run, "⌫ Choose a card to remove", (card) => {
        run.gold -= 75;
        run.deck = run.deck.filter((c) => c.uid !== card.uid);
        hideOverlay();
        toast(`${CARDS[card.id].name} removed. Deck: ${run.deck.length} cards.`);
        draw();
      });
    });
    $("#shop-leave").addEventListener("click", () => { clearRoom(); showMap(); });
    renderTopbar(run);
  };
  draw();
}

function showTreasure() {
  run.screen = "treasure";
  const relicId = randomRelic();
  const gold = randInt(run.rng, 30, 60);
  $("#screen").innerHTML = `
  <div class="screen-pad">
    <h2 class="screen-title">✦ A Sealed Reliquary</h2>
    <div style="font-size:110px">🧰</div>
    <div class="subtitle">${relicId ? `${RELICS[relicId].icon} <b style="color:#ffd98a">${RELICS[relicId].name}</b> — ${RELICS[relicId].text}` : "The reliquary is empty, but the gold is real."}</div>
    <div class="reward-gold">◈ +${gold} gold</div>
    <button class="btn" id="treasure-take">Take it and climb →</button>
  </div>`;
  $("#treasure-take").addEventListener("click", () => {
    run.gold += gold;
    gainRelic(relicId);
    clearRoom();
    showMap();
  });
  renderTopbar(run);
}

const EVENTS = [
  { title: "? The Whispering Margin", body: "Notes in your own handwriting fill a margin you never wrote. They describe tomorrow's battle — and a price.",
    choices: [
      { label: "✎ Read them: upgrade a random card, lose 6 HP", apply() {
        const pool = run.deck.filter((c) => !c.up);
        if (pool.length) pick(run.rng, pool).up = true;
        run.hp = Math.max(1, run.hp - 6);
      } },
      { label: "◈ Tear out the page: gain 70 gold", apply() { run.gold += 70; } },
    ] },
  { title: "? A Fountain of Ink", body: "Black water, perfectly still. Something glints at the bottom — a coin, or an eye.",
    choices: [
      { label: "♥ Drink: heal 18 HP", apply() { run.hp = Math.min(run.maxHp, run.hp + 18); } },
      { label: "🂠 Reach in: add a rare card, take 8 damage", apply() {
        run.deck.push(makeCard(pick(run.rng, REWARD_POOL.filter((id) => CARDS[id].rarity === "rare"))));
        run.hp = Math.max(1, run.hp - 8);
      } },
    ] },
  { title: "? The Moth Parliament", body: "A hundred moths debate around a candle. The Speaker offers you a seat — and a boon.",
    choices: [
      { label: "🏮 Accept: gain a relic, lose 40 gold", apply() { run.gold = Math.max(0, run.gold - 40); gainRelic(randomRelic()); } },
      { label: "♨ Decline politely: heal 10 HP", apply() { run.hp = Math.min(run.maxHp, run.hp + 10); } },
    ] },
];

function showEvent() {
  run.screen = "event";
  const ev = pick(run.rng, EVENTS);
  $("#screen").innerHTML = `
  <div class="screen-pad">
    <h2 class="screen-title">${ev.title}</h2>
    <div class="subtitle">${ev.body}</div>
    <div class="choice-row" id="event-row"></div>
  </div>`;
  const row = $("#event-row");
  for (const choice of ev.choices) {
    const btn = el("button", "panel choice-card", `<b>${choice.label.split(":")[0]}</b>${choice.label.split(":").slice(1).join(":")}`);
    btn.addEventListener("click", () => { choice.apply(); clearRoom(); sfx.pick(); showMap(); });
    row.appendChild(btn);
  }
  renderTopbar(run);
}

function showEnd(won) {
  run.screen = "end";
  if (won) clearRoom();
  $("#screen").innerHTML = `
  <div class="screen-pad">
    <div style="font-size:96px">${won ? "🏆" : "🕯"}</div>
    <h2 class="screen-title">${won ? "The Tome Is Bound Again" : "The Ink Claims Another Scribe"}</h2>
    <div class="subtitle">${won
      ? "You close the Unbound Tome on your own final page. The library dims its candles in respect."
      : "Your cards scatter like startled moths. The map, patient as ever, offers another road."}</div>
    <div class="run-stats">
      <div><b>${run.roomsCleared}/8</b>rooms cleared</div>
      <div><b>${run.deck.length}</b>cards in deck</div>
      <div><b>${run.relics.length}</b>relics held</div>
      <div><b>${run.cardsPlayed}</b>cards played</div>
      <div><b>${run.damageDealt}</b>damage dealt</div>
    </div>
    <button class="btn" id="btn-again">↺ New Run (new seed)</button>
  </div>`;
  $("#btn-again").addEventListener("click", () => {
    run = newRun(Math.floor(Math.random() * 900000) + 1000);
    showTitle();
  });
  renderTopbar(run);
}

// ---------- staged scenes for screenshots (?shot=…) ----------
// Real game states built through the same functions a player reaches:
// a mid-battle hand, the map mid-run, a draft reward, and the boss.
function stageShot(kind) {
  document.body.classList.add("shot");
  run.deck.push(makeCard("twin-fangs"), makeCard("soot-bomb"), makeCard("glass-dagger", true),
    makeCard("iron-bookmark"), makeCard("flame-margin"), makeCard("ink-flood"));
  run.relics.push("moth-lantern", "iron-quill", "glass-lens");
  run.gold = 148;
  run.hp = 54;
  if (kind === "map") {
    const first = run.map.rows[0][1];
    first.visited = first.cleared = true;
    const second = nodeById(run.map, first.edges[0]);
    second.visited = second.cleared = true;
    run.currentNodeId = second.id;
    run.roomsCleared = 2;
    showMap();
  } else if (kind === "reward") {
    run.battleKind = "elite";
    run.roomsCleared = 3;
    showReward(47, "ashen-crown");
  } else if (kind === "boss") {
    run.roomsCleared = 7;
    startBattle(["unbound-tome", "bookmark-bat"], "boss");
    combat.turn = 4;
    combat.hand = [makeCard("starfall-index"), makeCard("grand-binding"), makeCard("glass-dagger", true),
      makeCard("echo-page"), makeCard("ink-flood")];
    combat.enemies[0].hp = 118;
    combat.enemies[0].burn = 4;
    combat.enemies[0].vuln = 2;
    combat.enemies[0].moveIdx = 4;
    combat.enemies[0].intent = combat.enemies[0].moves[4];
    combat.playerBlock = 9;
    combat.playerStrength = 3;
    combat.log = ["— Turn 4: draw 5, energy 4.", "Phoenix Folio heals you each turn.",
      "The Unbound Tome is winding up a huge attack — block or finish it."];
    drawCombat();
  } else {
    run.roomsCleared = 2;
    startBattle(["candle-knight", "paper-wraith", "soot-imp"], "battle");
    combat.turn = 3;
    combat.hand = [makeCard("twin-fangs"), makeCard("soot-bomb"), makeCard("glass-dagger", true),
      makeCard("iron-bookmark"), makeCard("flame-margin")];
    combat.enemies[0].hp = 31;
    combat.enemies[0].block = 10;
    combat.enemies[1].burn = 3;
    combat.enemies[1].vuln = 2;
    combat.enemies[2].hp = 17;
    combat.enemies[2].moveIdx = 0;
    combat.enemies[2].intent = combat.enemies[2].moves[0];
    combat.playerBlock = 7;
    combat.log = ["— Turn 3: draw 5, energy 4.", "Flame Marginalia: +2 Strength for this combat.",
      "Soot Bomb hits for 4 to ALL enemies. Paper Wraith is Vulnerable."];
    drawCombat();
  }
}

// ---------- boot & input ----------
function seedEmbers() {
  const box = $("#embers");
  for (let i = 0; i < 26; i++) {
    const dot = el("div", "ember-dot");
    const size = 2 + Math.random() * 4;
    dot.style.width = dot.style.height = `${size}px`;
    dot.style.left = `${Math.random() * 100}%`;
    dot.style.bottom = `${Math.random() * 30}%`;
    dot.style.animationDuration = `${7 + Math.random() * 9}s`;
    dot.style.animationDelay = `${-Math.random() * 10}s`;
    box.appendChild(dot);
  }
}

function boot() {
  const seed = Number(params.get("seed")) || 20261212;
  run = newRun(seed);
  seedEmbers();
  $("#btn-deck").addEventListener("click", () => showDeckOverlay(run, "🂠 Your Deck"));
  $("#btn-sound").addEventListener("click", (e) => {
    setMuted(!isMuted());
    e.target.textContent = isMuted() ? "♪ Off" : "♪ On";
  });
  document.addEventListener("keydown", (e) => {
    if (!combat || run.screen !== "combat") return;
    if (e.key === "Escape") { selectedUid = null; drawCombat(); }
    if (e.key === "Enter" || e.key.toLowerCase() === "e") endTurn();
    const idx = Number(e.key) - 1;
    if (idx >= 0 && idx < combat.hand.length) clickCard(combat.hand[idx]);
  });
  if (SHOT) stageShot(SHOT);
  else showTitle();
}

boot();
