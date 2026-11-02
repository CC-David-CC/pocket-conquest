import {
  SeededRng,
  clone,
  decodeSave,
  encodeSave,
  exactKeys,
  integer,
  oneOf,
  plainObject,
} from "../shared/core.mjs";
import {makeLearningReport} from "../shared/experience.mjs";

export const POCKET_CONQUEST_APP_ID = "pocket-conquest";
export const POCKET_CONQUEST_CONTENT_VERSION = "pocket-conquest-core-1";
export const MAP_VERSION = "grid-6x4-v1";
const COLUMNS = 6;
const ROWS = 4;
const TERRITORY_COUNT = COLUMNS * ROWS;
const REGIONS = ["north-west", "north-east", "south-west", "south-east"];
const EDGES = buildEdges();

export class PocketConquestSession {
  #state;
  #rng;

  constructor(seed, playerCount = 3, aiDifficulty = 2) {
    if (plainObject(seed) && Array.isArray(seed.territories)) {
      validatePayload(seed);
      this.#state = clone(seed);
      this.#rng = SeededRng.fromState(seed.rngState);
      return;
    }
    if (!oneOf(playerCount, [2, 3]) || !integer(aiDifficulty, 1, 3)) throw Error("Invalid conquest options.");
    const rng = new SeededRng(seed);
    const players = Array.from({length: playerCount}, (_, id) => ({
      id,
      kind: id === 0 ? "human" : "ai",
      difficulty: id === 0 ? null : aiDifficulty,
    }));
    const territories = Array.from({length: TERRITORY_COUNT}, (_, id) => {
      const col = id % COLUMNS, row = Math.floor(id / COLUMNS);
      const owner = playerCount === 2 ? (col < 3 ? 0 : 1) : col < 2 ? 0 : col < 4 ? 1 : 2;
      const border = EDGES[id].length < 4 || col === 2 || col === 3;
      return {id, owner, armies: border ? 4 : 3, region: regionFor(id)};
    });
    const state = {
      version: POCKET_CONQUEST_CONTENT_VERSION,
      mapVersion: MAP_VERSION,
      seed: String(seed),
      rngState: rng.state,
      players,
      currentPlayer: 0,
      phase: "reinforce",
      reinforcements: 0,
      winner: null,
      result: null,
      turn: 1,
      territories,
      attackLog: [],
    };
    state.reinforcements = reinforcementsFor(state, 0);
    this.#state = state;
    this.#rng = rng;
  }

  static fromSave(text) {
    return new PocketConquestSession(decodeSave(text, POCKET_CONQUEST_APP_ID, POCKET_CONQUEST_CONTENT_VERSION, validatePayload));
  }

  get phase() {
    return this.#state.phase;
  }

  get currentPlayer() {
    return this.#state.currentPlayer;
  }

  get reinforcements() {
    return this.#state.reinforcements;
  }

  get winner() {
    return this.#state.winner;
  }

  get result() {
    return this.#state.result;
  }

  get territories() {
    return clone(this.#state.territories);
  }

  get players() {
    return clone(this.#state.players);
  }

  get state() {
    return clone(this.#state);
  }

  get report() {
    const humanTerritories = this.#state.territories.filter(territory => territory.owner === 0).length;
    return makeLearningReport({
      appId: POCKET_CONQUEST_APP_ID,
      audience: "grade-4-5-plus",
      phase: this.#state.phase,
      stars: this.#state.result === "human-win" ? 3 : 0,
      score: humanTerritories * 100,
      firstTry: this.#state.result === "human-win" ? 1 : 0,
      attempts: this.#state.turn,
      hintsUsed: 0,
      remaining: TERRITORY_COUNT - humanTerritories,
      objectives: ["Take turns reinforcing, attacking, and fortifying until one player owns the map."],
      details: {
        territoriesOwned: humanTerritories,
        attackLog: this.#state.attackLog.length,
        winner: this.#state.winner,
        result: this.#state.result,
      },
    });
  }

  legalAttacks(player = this.#state.currentPlayer) {
    return legalAttacks(this.#state, player);
  }

  legalFortifies(player = this.#state.currentPlayer) {
    const result = [];
    const owned = this.#state.territories.filter(territory => territory.owner === player && territory.armies > 1);
    for (const source of owned) {
      for (const destination of this.#state.territories.filter(territory => territory.owner === player && territory.id !== source.id)) {
        if (pathWithinOwnership(this.#state, source.id, destination.id, player)) {
          result.push({from: source.id, to: destination.id, max: source.armies - 1});
        }
      }
    }
    return result;
  }

  placeReinforcement(territoryId, count = 1) {
    if (this.#state.phase !== "reinforce") throw Error("Reinforcements are not active.");
    if (!integer(territoryId, 0, TERRITORY_COUNT - 1) || !integer(count, 1, this.#state.reinforcements)) {
      throw Error("Invalid reinforcement.");
    }
    const target = this.#state.territories[territoryId];
    if (target.owner !== this.#state.currentPlayer) throw Error("Cannot reinforce another player.");
    target.armies += count;
    this.#state.reinforcements -= count;
  }

  finishReinforcement() {
    if (this.#state.phase !== "reinforce") throw Error("Reinforcements are not active.");
    if (this.#state.reinforcements !== 0) throw Error("Place all reinforcements first.");
    this.#state.phase = "attack";
  }

  attack(from, to, dice) {
    if (this.#state.phase !== "attack") throw Error("Attacks are not active.");
    const legal = this.legalAttacks().find(move => move.from === from && move.to === to);
    if (!legal) throw Error("Attack is not legal.");
    if (!integer(dice, 1, legal.max)) throw Error("Invalid attack dice count.");
    const source = this.#state.territories[from], target = this.#state.territories[to];
    const defendDice = Math.min(2, target.armies);
    const before = {fromArmies: source.armies, toArmies: target.armies, toOwner: target.owner};
    const odds = battleOdds(dice, defendDice);
    const attackerRolls = Array.from({length: dice}, () => this.#rng.int(1, 6)).sort((left, right) => right - left);
    const defenderRolls = Array.from({length: defendDice}, () => this.#rng.int(1, 6)).sort((left, right) => right - left);
    let attackerLosses = 0, defenderLosses = 0;
    for (let index = 0; index < Math.min(attackerRolls.length, defenderRolls.length); index++) {
      if (attackerRolls[index] > defenderRolls[index]) defenderLosses++;
      else attackerLosses++;
    }
    source.armies -= attackerLosses;
    target.armies -= defenderLosses;
    let captured = false;
    if (target.armies === 0) {
      if (source.armies <= 1) {
        target.armies = 1;
      } else {
        captured = true;
        const move = Math.max(1, Math.min(dice, source.armies - 1));
        target.owner = source.owner;
        target.armies = move;
        source.armies -= move;
      }
    }
    this.#state.attackLog.push({turn: this.#state.turn, from, to, dice, attackerRolls, defenderRolls, captured});
    if (this.#state.attackLog.length > 200) this.#state.attackLog.shift();
    this.#finishIfEliminated();
    this.#state.rngState = this.#rng.state;
    return {
      attackerRolls, defenderRolls, attackerLosses, defenderLosses, captured, odds,
      before, after: {fromArmies: source.armies, toArmies: target.armies, toOwner: target.owner},
      result: this.explanation(),
    };
  }

  finishAttack() {
    if (this.#state.phase !== "attack") throw Error("Attacks are not active.");
    this.#state.phase = "fortify";
  }

  fortify(from, to, count) {
    if (this.#state.phase !== "fortify") throw Error("Fortify is not active.");
    const legal = this.legalFortifies().find(move => move.from === from && move.to === to);
    if (!legal || !integer(count, 1, legal.max)) throw Error("Invalid fortify move.");
    this.#state.territories[from].armies -= count;
    this.#state.territories[to].armies += count;
  }

  endTurn() {
    if (!oneOf(this.#state.phase, ["attack", "fortify"])) throw Error("The turn cannot end in this phase.");
    if (this.#state.phase === "attack") this.finishAttack();
    this.#advancePlayer();
  }

  runAiTurn(maxActions = 200) {
    const player = this.#state.players[this.#state.currentPlayer];
    if (this.#state.phase === "over" || player.kind !== "ai") throw Error("An AI turn is not active.");
    const log = [];
    for (let actions = 0; actions < maxActions && this.#state.phase !== "over"; actions++) {
      if (this.#state.phase === "reinforce") {
        if (this.#state.reinforcements === 0) {
          this.finishReinforcement();
          log.push({action: "finish-reinforcement"});
          continue;
        }
        const target = aiReinforcementTarget(this.#state, player.id);
        const count = this.#state.reinforcements;
        this.placeReinforcement(target.id, count);
        log.push({action: "reinforce", territory: target.id, count});
        continue;
      }
      if (this.#state.phase === "attack") {
        const move = aiAttackTarget(this.#state, player.id, player.difficulty);
        if (move) {
          log.push({action: "attack", from: move.from, to: move.to, dice: move.max});
          this.attack(move.from, move.to, move.max);
        } else {
          this.finishAttack();
          log.push({action: "finish-attack"});
        }
        continue;
      }
      if (this.#state.phase === "fortify") {
        const move = aiFortifyTarget(this.#state, player.id);
        if (move) {
          const count = move.max;
          log.push({action: "fortify", from: move.from, to: move.to, count});
          this.fortify(move.from, move.to, count);
        }
        this.endTurn();
        log.push({action: "end-turn"});
        return log;
      }
    }
    if (maxActions <= 0) throw Error("AI action budget must be positive.");
    if (this.#state.phase !== "over") throw Error("AI turn exceeded its action budget.");
    return log;
  }

  encodeSave() {
    this.#state.rngState = this.#rng.state;
    return encodeSave(POCKET_CONQUEST_APP_ID, clone(this.#state), POCKET_CONQUEST_CONTENT_VERSION);
  }

  explanation() {
    if (this.#state.phase === "over") return this.#state.result === "human-win" ? "Player 1 wins." : "Player 1 was eliminated.";
    return `Player ${this.#state.currentPlayer + 1}, ${this.#state.phase}.`;
  }

  #finishIfEliminated() {
    const humanOwns = this.#state.territories.some(territory => territory.owner === 0);
    const owners = new Set(this.#state.territories.map(territory => territory.owner));
    if (!humanOwns) {
      this.#state.phase = "over";
      this.#state.winner = [...owners][0] ?? null;
      this.#state.result = "human-eliminated";
    } else if (owners.size === 1 && owners.has(0)) {
      this.#state.phase = "over";
      this.#state.winner = 0;
      this.#state.result = "human-win";
    }
  }

  #advancePlayer() {
    for (let offset = 1; offset <= this.#state.players.length; offset++) {
      const candidate = (this.#state.currentPlayer + offset) % this.#state.players.length;
      if (this.#state.territories.some(territory => territory.owner === candidate)) {
        this.#state.currentPlayer = candidate;
        this.#state.turn++;
        this.#state.phase = "reinforce";
        this.#state.reinforcements = reinforcementsFor(this.#state, candidate);
        return;
      }
    }
    this.#finishIfEliminated();
  }
}

function buildEdges() {
  const edges = Array.from({length: TERRITORY_COUNT}, () => []);
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLUMNS; col++) {
      const id = row * COLUMNS + col;
      if (col + 1 < COLUMNS) connect(id, id + 1);
      if (row + 1 < ROWS) connect(id, id + COLUMNS);
    }
  }
  return edges;
  function connect(left, right) {
    edges[left].push(right);
    edges[right].push(left);
  }
}

function regionFor(id) {
  const row = Math.floor(id / COLUMNS);
  return row < 2 ? (id % COLUMNS < 3 ? REGIONS[0] : REGIONS[1]) : (id % COLUMNS < 3 ? REGIONS[2] : REGIONS[3]);
}

function neighboringEnemies(state, territory) {
  return EDGES[territory.id].map(id => state.territories[id]).filter(other => other.owner !== territory.owner);
}

function regionControlled(state, player, region) {
  return state.territories.filter(territory => territory.region === region).every(territory => territory.owner === player);
}

function reinforcementsFor(state, player) {
  const territories = state.territories.filter(territory => territory.owner === player).length;
  const bonuses = REGIONS.filter(region => regionControlled(state, player, region)).length * 2;
  return Math.max(3, Math.floor(territories / 3)) + bonuses;
}

export function battleOdds(attackDice, defendDice) {
  if (!integer(attackDice, 1, 3) || !integer(defendDice, 1, 2)) throw Error("Invalid dice odds.");
  let attackerWins = 0, total = 0;
  for (const attacker of diceRolls(attackDice)) {
    for (const defender of diceRolls(defendDice)) {
      total++;
      const attack = [...attacker].sort((left, right) => right - left);
      const defend = [...defender].sort((left, right) => right - left);
      let defenderLosses = 0;
      for (let index = 0; index < Math.min(attack.length, defend.length); index++) {
        if (attack[index] > defend[index]) defenderLosses++;
      }
      if (defenderLosses > 0) attackerWins++;
    }
  }
  return {attackerWins, defenderWins: total - attackerWins, total};
}

function diceRolls(count) {
  const rolls = [[]];
  for (let die = 0; die < count; die++) {
    const next = [];
    for (const roll of rolls) for (let value = 1; value <= 6; value++) next.push([...roll, value]);
    rolls.length = 0;
    rolls.push(...next);
  }
  return rolls;
}

function legalAttacks(state, player) {
  return state.territories
    .filter(territory => territory.owner === player && territory.armies > 1)
    .flatMap(source => EDGES[source.id]
      .map(id => state.territories[id])
      .filter(target => target.owner !== player)
      .map(target => ({from: source.id, to: target.id, max: Math.min(3, source.armies - 1)})));
}

function pathWithinOwnership(state, from, to, player) {
  if (from === to) return true;
  const queue = [from], seen = new Set(queue);
  while (queue.length) {
    const current = queue.shift();
    for (const next of EDGES[current]) {
      if (state.territories[next].owner !== player || seen.has(next)) continue;
      if (next === to) return true;
      seen.add(next);
      queue.push(next);
    }
  }
  return false;
}

function aiReinforcementTarget(state, player) {
  const owned = state.territories.filter(territory => territory.owner === player);
  return [...owned].sort((left, right) => {
    const threat = territory => neighboringEnemies(state, territory).reduce((sum, enemy) => sum + enemy.armies, 0) / territory.armies;
    return threat(right) - threat(left) || left.id - right.id;
  })[0];
}

function aiAttackTarget(state, player, difficulty) {
  const options = legalAttacks(state, player).map(move => {
    const source = state.territories[move.from], target = state.territories[move.to];
    const targetRegion = REGIONS.includes(target.region) ? target.region : null;
    const bonus = targetRegion && state.territories.filter(territory => territory.region === targetRegion && territory.owner === player).length >= 4 ? 2 : 0;
    return {...move, score: source.armies * 2 - target.armies * 3 + bonus};
  }).sort((left, right) => right.score - left.score || left.from - right.from || left.to - right.to);
  const threshold = difficulty === 1 ? 1 : difficulty === 2 ? 0 : -1;
  return options.find(option => option.score > threshold) ?? null;
}

function aiFortifyTarget(state, player) {
  return state.territories
    .filter(territory => territory.owner === player && territory.armies > 1 && neighboringEnemies(state, territory).length === 0)
    .flatMap(source => state.territories
      .filter(target => target.owner === player && target.id !== source.id && neighboringEnemies(state, target).length > 0 &&
        pathWithinOwnership(state, source.id, target.id, player))
      .map(target => ({from: source.id, to: target.id, max: source.armies - 1})))
    .sort((left, right) => right.max - left.max || left.from - right.from || left.to - right.to)[0] ?? null;
}

function validatePayload(state) {
  if (!exactKeys(state, ["version", "mapVersion", "seed", "rngState", "players", "currentPlayer", "phase",
    "reinforcements", "winner", "result", "turn", "territories", "attackLog"]) ||
    state.version !== POCKET_CONQUEST_CONTENT_VERSION || state.mapVersion !== MAP_VERSION ||
    typeof state.seed !== "string" || !integer(state.rngState, 0, 0xffffffff) ||
    !Array.isArray(state.players) || ![2, 3].includes(state.players.length) ||
    !integer(state.currentPlayer, 0, state.players.length - 1) ||
    !["reinforce", "attack", "fortify", "over"].includes(state.phase) ||
    !integer(state.reinforcements, 0, 1000) || !(state.winner === null || integer(state.winner, 0, state.players.length - 1)) ||
    !(state.result === null || ["human-win", "human-eliminated"].includes(state.result)) ||
    !integer(state.turn, 1, 100000) || !Array.isArray(state.territories) || state.territories.length !== TERRITORY_COUNT ||
    !Array.isArray(state.attackLog) || state.attackLog.length > 200) throw Error("Invalid Pocket Conquest snapshot.");
  state.players.forEach((player, id) => {
    if (!exactKeys(player, ["id", "kind", "difficulty"]) || player.id !== id ||
        (id === 0 ? player.kind !== "human" || player.difficulty !== null :
          player.kind !== "ai" || !integer(player.difficulty, 1, 3))) throw Error("Invalid conquest player.");
  });
  const owners = new Set();
  state.territories.forEach((territory, id) => {
    if (!exactKeys(territory, ["id", "owner", "armies", "region"]) || territory.id !== id ||
        !integer(territory.owner, 0, state.players.length - 1) || !integer(territory.armies, 1, 100000) ||
        territory.region !== regionFor(id)) throw Error("Invalid conquest territory.");
    owners.add(territory.owner);
  });
  if (state.phase === "over") {
    if (state.winner === null || !["human-win", "human-eliminated"].includes(state.result)) throw Error("Invalid conquest outcome.");
  } else if (state.result !== null || state.winner !== null || !owners.has(state.currentPlayer)) {
    throw Error("Invalid active conquest turn.");
  }
  if (state.phase === "reinforce" && state.reinforcements < 1) throw Error("Active reinforcement must have armies.");
  if ((state.phase === "attack" || state.phase === "fortify") && state.reinforcements !== 0) throw Error("Attack phase left reinforcements.");
  for (const entry of state.attackLog) {
    if (!exactKeys(entry, ["turn", "from", "to", "dice", "attackerRolls", "defenderRolls", "captured"]) ||
        !integer(entry.turn, 1, state.turn) || !integer(entry.from, 0, TERRITORY_COUNT - 1) ||
        !integer(entry.to, 0, TERRITORY_COUNT - 1) || !EDGES[entry.from].includes(entry.to) ||
        !integer(entry.dice, 1, 3) || !Array.isArray(entry.attackerRolls) || entry.attackerRolls.length !== entry.dice ||
        !Array.isArray(entry.defenderRolls) || ![1, 2].includes(entry.defenderRolls.length) ||
        ![...entry.attackerRolls, ...entry.defenderRolls].every(value => integer(value, 1, 6)) ||
        typeof entry.captured !== "boolean") throw Error("Invalid conquest attack log.");
  }
}
