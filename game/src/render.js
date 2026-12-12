// render.js — all DOM drawing for Ember & Ink: cards, fighters, the room
// map, reward choices and overlays. It reads state; main.js owns the rules
// of the run and passes callbacks in.

import { CARDS, RELICS, cardStats, cardText } from "./cards.js";
import { NODE_META, nodeById, reachableIds } from "./map.js";
import { intentLabel } from "./combat.js";

export const $ = (sel) => document.querySelector(sel);

export function el(tag, cls, html) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

export function cardElement(card, size = "") {
  const s = cardStats(card);
  const node = el("div", `card rarity-${s.rarity} ${size}`.trim());
  node.dataset.uid = card.uid;
  const art = `background: radial-gradient(circle at 50% 32%, hsl(${s.hue} 72% 52%), hsl(${s.hue} 68% 24%) 78%)`;
  node.innerHTML = `
    <div class="cost">${s.unplayable ? "—" : s.cost}</div>
    <div class="card-name">${s.name}${card.up ? "+" : ""}</div>
    <div class="card-art" style="${art}">${s.icon}</div>
    <div class="card-type">${s.type} · ${s.rarity}</div>
    <div class="card-text">${cardText(card)}</div>`;
  node.title = `${s.name}${card.up ? "+" : ""} — ${cardText(card)}`;
  return node;
}

export function renderTopbar(run) {
  $("#stat-hp").textContent = `♥ ${Math.max(0, run.hp)}/${run.maxHp}`;
  $("#stat-gold").textContent = `◈ ${run.gold} gold`;
  $("#stat-floor").textContent = `⌂ Room ${run.roomsCleared}/8`;
  $("#deck-count").textContent = run.deck.length;
  $("#stat-seed").textContent = `Seed ${run.seed}`;
  const row = $("#relic-row");
  row.innerHTML = "";
  for (const id of run.relics) {
    const chip = el("div", "relic-chip", RELICS[id].icon);
    chip.title = `${RELICS[id].name} — ${RELICS[id].text}`;
    row.appendChild(chip);
  }
}

function statusChips(fighter, isPlayer) {
  const chips = [];
  if (fighter.block > 0) chips.push(`<span class="chip block">🛡 Block ${fighter.block}</span>`);
  if (fighter.strength > 0) chips.push(`<span class="chip strength">⬆ Strength ${fighter.strength}</span>`);
  if (!isPlayer && fighter.burn > 0) chips.push(`<span class="chip burn">🔥 Burn ${fighter.burn}</span>`);
  if (!isPlayer && fighter.vuln > 0) chips.push(`<span class="chip vuln">◎ Vulnerable ${fighter.vuln}</span>`);
  if (!isPlayer && fighter.weak > 0) chips.push(`<span class="chip weak">◐ Weak ${fighter.weak}</span>`);
  if (isPlayer && fighter.regen > 0) chips.push(`<span class="chip strength">♥ Regen ${fighter.regen}</span>`);
  return chips.join("") || `<span class="chip" style="opacity:.45">no effects</span>`;
}

function hpBar(hp, maxHp) {
  const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
  return `<div class="hpbar"><div class="fill" style="width:${pct}%"></div>
    <div class="hptext">♥ ${Math.max(0, hp)} / ${maxHp}</div></div>`;
}

export function fighterElement(enemy, targetable) {
  const intent = intentLabel(enemy);
  const node = el("div", `fighter enemy${enemy.hp <= 0 ? " dead" : ""}${targetable && enemy.hp > 0 ? " targetable" : ""}`);
  node.dataset.enemyId = enemy.id + "-" + enemy.name;
  const bg = `background: radial-gradient(circle at 38% 28%, hsl(${enemy.hue} 55% 42%), hsl(${enemy.hue} 60% 16%) 75%)`;
  node.innerHTML = `
    <div class="intent${intent.danger ? " danger" : ""}">
      <span class="intent-label">INTENT</span>${intent.icon} ${intent.text}</div>
    <div class="portrait" style="${bg}">${enemy.hp <= 0 ? "✕" : enemy.icon}</div>
    <div class="fname">${enemy.name}${enemy.elite ? " ♛" : ""}${enemy.boss ? " ☠" : ""}</div>
    ${hpBar(enemy.hp, enemy.maxHp)}
    <div class="chips">${statusChips(enemy, false)}</div>`;
  return node;
}

export function heroElement(run, combat) {
  const node = el("div", "fighter hero");
  node.id = "hero";
  node.innerHTML = `
    <div class="intent"><span class="intent-label">YOU · THE SCRIBE</span>✦ Energy ${combat.energy}</div>
    <div class="portrait">🧙</div>
    <div class="fname">The Scribe</div>
    ${hpBar(run.hp, run.maxHp)}
    <div class="chips">${statusChips({ block: combat.playerBlock, strength: combat.playerStrength, regen: combat.regen }, true)}</div>`;
  return node;
}

// The whole combat screen: log, arena (hero vs enemies with intents),
// then piles, the fanned hand and the energy orb with End Turn.
export function renderCombat(run, combat, selectedUid, handlers) {
  const screen = $("#screen");
  const needsTarget = selectedUid !== null;
  screen.innerHTML = `
  <div id="combat">
    <div id="arena">
      <div id="combat-log"><b>Battle log</b><br>${combat.log.slice(-5).join("<br>")}</div>
      <div id="turn-banner">Turn ${combat.turn}${needsTarget ? " · choose a target" : ""}</div>
      <div id="hero-slot"></div>
      <div id="enemies"></div>
    </div>
    <div id="hand-row">
      <div class="pile"><div class="pile-stack">🂠</div>Draw pile<br><b>${combat.drawPile.length}</b> cards</div>
      <div id="hand"></div>
      <div id="energy-wrap">
        <div id="energy-orb"><div>${combat.energy}<small>ENERGY</small></div></div>
        <button class="btn" id="btn-end-turn">End Turn ⏎</button>
      </div>
      <div class="pile"><div class="pile-stack">♻</div>Discard<br><b>${combat.discardPile.length}</b> · Exhaust <b>${combat.exhaustPile.length}</b></div>
    </div>
  </div>`;
  $("#hero-slot").appendChild(heroElement(run, combat));
  const enemiesBox = $("#enemies");
  combat.enemies.forEach((enemy, i) => {
    const node = fighterElement(enemy, needsTarget);
    node.addEventListener("click", () => handlers.onEnemy(i));
    enemiesBox.appendChild(node);
  });
  const hand = $("#hand");
  const n = combat.hand.length;
  combat.hand.forEach((card, i) => {
    const node = cardElement(card);
    const s = cardStats(card);
    if (s.cost > combat.energy || s.unplayable) node.classList.add("unaffordable");
    if (card.uid === selectedUid) node.classList.add("selected");
    const tilt = n > 1 ? (i - (n - 1) / 2) * 4.5 : 0;
    const lift = n > 1 ? Math.abs(i - (n - 1) / 2) * 7 : 0;
    node.style.transform = `rotate(${tilt}deg) translateY(${lift}px)`;
    node.style.zIndex = String(i + 1);
    node.addEventListener("click", () => handlers.onCard(card));
    hand.appendChild(node);
  });
  if (n === 0) hand.innerHTML = `<div class="subtitle">Hand empty — end your turn.</div>`;
  $("#btn-end-turn").addEventListener("click", handlers.onEndTurn);
  renderTopbar(run);
}

// Branching room map: SVG paths under circular room nodes, boss on top.
export function renderMap(run, handlers) {
  const screen = $("#screen");
  const reach = reachableIds(run.map, run.currentNodeId);
  screen.innerHTML = `
  <div id="map-wrap">
    <div id="map-head"><h2>🗺 The Reliquary Map</h2>
      <span class="hint">${run.currentNodeId ? "Choose the next room — every road ends at the Tome." : "Choose your first room."}</span></div>
    <div id="map-board"></div>
    <div id="map-legend">${Object.values(NODE_META).map((m) => `<span style="color:${m.color}">${m.icon}</span> ${m.label}`).join(" &nbsp;·&nbsp; ")}</div>
  </div>`;
  const board = $("#map-board");
  const pos = (node) => ({ x: node.x * 100, y: 89 - (node.y / 7) * 81 });
  let paths = "";
  for (const node of run.map.nodes) {
    for (const edgeId of node.edges) {
      const target = nodeById(run.map, edgeId);
      const a = pos(node), b = pos(target);
      const walked = node.cleared && target.visited;
      const open = reach.includes(edgeId) && (run.currentNodeId === node.id || !run.currentNodeId);
      paths += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"
        stroke="${walked ? "#5fc98a" : open ? "#ffd98a" : "rgba(160,175,220,.4)"}"
        stroke-width="${walked || open ? 0.55 : 0.32}" stroke-dasharray="${walked ? "none" : "1.4 1.1"}" />`;
    }
  }
  board.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${paths}</svg>`;
  for (const node of run.map.nodes) {
    const meta = NODE_META[node.type];
    const p = pos(node);
    const cls = ["map-node",
      node.type === "boss" ? "boss-node" : "",
      reach.includes(node.id) ? "reachable" : "",
      node.cleared ? "cleared" : "",
      run.currentNodeId === node.id ? "current" : ""].join(" ");
    const nodeEl = el("div", cls, `${node.cleared && run.currentNodeId !== node.id ? "✓" : meta.icon}<span class="node-label">${meta.label}</span>`);
    nodeEl.style.left = `${p.x}%`;
    nodeEl.style.top = `${p.y}%`;
    nodeEl.style.borderColor = reach.includes(node.id) ? "#ffd98a" : meta.color;
    nodeEl.title = meta.label;
    if (reach.includes(node.id)) nodeEl.addEventListener("click", () => handlers.onNode(node));
    board.appendChild(nodeEl);
  }
  renderTopbar(run);
}

export function rewardChoicesHtml(title, goldText) {
  return `<div class="screen-pad">
    <h2 class="screen-title">${title}</h2>
    <div class="reward-gold">${goldText}</div>
    <div class="subtitle">Add one card to your deck — this is how the deck is built.</div>
    <div class="choice-row" id="reward-row"></div>
    <button class="btn btn-ghost" id="btn-skip-reward">Skip — keep the deck lean</button>
  </div>`;
}

export function showDeckOverlay(run, title, onPick) {
  const overlay = $("#overlay");
  overlay.classList.remove("hidden");
  overlay.innerHTML = `<h2>${title} (${run.deck.length} cards)</h2><div class="deck-grid"></div>
    <div style="margin-top:22px"><button class="btn btn-ghost" id="btn-close-overlay">Close ✕</button></div>`;
  const grid = overlay.querySelector(".deck-grid");
  const sorted = [...run.deck].sort((a, b) => CARDS[a.id].name.localeCompare(CARDS[b.id].name));
  for (const card of sorted) {
    const node = cardElement(card, "mini");
    if (onPick) node.addEventListener("click", () => onPick(card));
    grid.appendChild(node);
  }
  overlay.querySelector("#btn-close-overlay").addEventListener("click", hideOverlay);
}

export function hideOverlay() {
  $("#overlay").classList.add("hidden");
  $("#overlay").innerHTML = "";
}

let toastTimer = null;
export function toast(message) {
  const box = $("#toast");
  box.textContent = message;
  box.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.add("hidden"), 2100);
}

// Floating combat numbers over a fighter (or the hero).
export function floatText(anchorEl, text, cls) {
  if (!anchorEl) return;
  const rect = anchorEl.getBoundingClientRect();
  const node = el("div", `floater ${cls}`, text);
  node.style.left = `${rect.left + rect.width / 2 + (Math.random() * 44 - 22)}px`;
  node.style.top = `${rect.top + rect.height * 0.32}px`;
  $("#floaters").appendChild(node);
  setTimeout(() => node.remove(), 1200);
}

export function shake(anchorEl) {
  if (!anchorEl) return;
  anchorEl.classList.remove("shake");
  void anchorEl.offsetWidth;
  anchorEl.classList.add("shake");
}
