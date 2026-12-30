import {
  SeededRng,
  clone,
  decodeSave,
  encodeSave,
  exactKeys,
  integer,
  oneOf,
  plainObject,
} from "@webos/learning-game-core/core";
import {makeLearningReport} from "@webos/learning-game-core/experience";
import {battleOdds} from "@webos/learning-game-core/odds";

import {linksFor, voyageState, winnerFor, validateVoyage, record, MISSIONS, goalOf, starsFor, REGIONS} from './archipelago.mjs';
import {distribution} from './gunnery.mjs';
import {baseFor, firePlan, pickMove, regroup} from './admiral.mjs';
export {battleOdds};

export const POCKET_CONQUEST_APP_ID = "pocket-conquest";
export const POCKET_CONQUEST_CONTENT_VERSION = "pocket-conquest-core-1";
export const MAP_VERSION = "grid-6x4-v1";
const COLUMNS = 6;
const ROWS = 4;
const TERRITORY_COUNT = COLUMNS * ROWS;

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
      const border = linksFor({})[id].length < 4 || col === 2 || col === 3;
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

  static sail({seed="fair-winds",mission=-1,players=3,difficulty=2,humans=1,layout=0,rule="dominion"}={}) {
    if(typeof seed!=="string"||!seed||seed.length>160)throw Error("Invalid chart seed.");
    const m=MISSIONS[mission];
    const count=m?m.rivals+1:players;
    const original=new PocketConquestSession(seed,count,difficulty);
    const state=voyageState(original.state,{mission,layout,humans,rule});
    state.reinforcements=reinforcementsFor(state,0);
    return new PocketConquestSession(state);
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
      audience: "teen-adult",
      phase: this.#state.phase,
      stars: starsFor(this.#state),
      score: humanTerritories * 100,
      firstTry: this.#state.result === "human-win" ? 1 : 0,
      attempts: this.#state.turn,
      hintsUsed: 0,
      remaining: TERRITORY_COUNT - humanTerritories,
      objectives: [goalOf(this.#state)],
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
    if(this.#state.voyage?.moved)return [];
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
    if(target.armies+count>100000)throw Error("Port capacity exceeded.");
    target.armies += count;
    record(this.#state,'reinforce',territoryId,territoryId,count);
    this.#state.reinforcements -= count;
  }

  finishReinforcement() {
    if (this.#state.phase !== "reinforce") throw Error("Reinforcements are not active.");
    if (this.#state.reinforcements !== 0) throw Error("Place all reinforcements first.");
    this.#state.phase = "attack";
  }

  supply(id) {
    const s=this.#state, p=s.territories[id];
    if(s.voyage?.order!=="ready"||!oneOf(s.phase,["reinforce","attack"])||
      !integer(id,0,23)||!p||p.owner!==s.currentPlayer||p.armies>99998)throw Error("Reserves unavailable.");
    p.armies+=2;
    s.voyage.order="supply";
    record(s,"supply",id,id,2);
  }

  barrage(from,to) {
    const s=this.#state;
    if(s.phase!=="attack"||s.voyage?.order!=="ready"||!this.legalAttacks().some(m=>m.from===from&&m.to===to)||
      s.territories[to].armies<2)throw Error("Choose a defended port in range.");
    const target=s.territories[to];
    const lost=Math.min(2,target.armies-1);
    target.armies-=lost;
    if(target.owner===0)s.voyage.lost+=lost;
    s.voyage.order="barrage";
    record(s,"barrage",from,to,lost);
    return lost;
  }

  attack(from, to, dice, advance = "guard") {
    if (this.#state.phase !== "attack") throw Error("Attacks are not active.");
    const legal = this.legalAttacks().find(move => move.from === from && move.to === to);
    if (!legal) throw Error("Attack is not legal.");
    if (!integer(dice, 1, legal.max)) throw Error("Invalid attack dice count.");
    const source = this.#state.territories[from], target = this.#state.territories[to];
    const defendDice = Math.min(2, target.armies);
    const before = {fromArmies: source.armies, toArmies: target.armies, toOwner: target.owner};
    if(!oneOf(advance,["guard","all"]))throw Error("Invalid advance.");
    const {attackerWins,defenderWins,total}=distribution(dice,defendDice);
    const odds={attackerWins,defenderWins,total};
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
        const move = advance==="all"?source.armies-1:Math.max(1, Math.min(dice, source.armies - 1));
        target.owner = source.owner;
        target.armies = move;
        source.armies -= move;
      }
    }
    const v=this.#state.voyage;
    if(v){
      v.battles++;
      if(source.owner===0){v.lost+=attackerLosses;if(captured)v.captures++}
      if(before.toOwner===0)v.lost+=defenderLosses;
      record(this.#state,captured?"take":"fire",from,to,10*attackerLosses+defenderLosses);
    }
    this.#state.attackLog.push({turn: this.#state.turn, from, to, dice, attackerRolls:[...attackerRolls], defenderRolls:[...defenderRolls], captured});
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
    if(this.#state.territories[to].armies+count>100000)throw Error("Port capacity exceeded.");
    if(this.#state.voyage)this.#state.voyage.moved=true;
    record(this.#state,'move',from,to,count);
    this.#state.territories[from].armies -= count;
    this.#state.territories[to].armies += count;
  }

  endTurn() {
    if (!oneOf(this.#state.phase, ["attack", "fortify"])) throw Error("The turn cannot end in this phase.");
    if (this.#state.phase === "attack") this.finishAttack();
    this.#advancePlayer();
  }

  // The browser can present one decision at a time. A quick turn and an
  // animated turn both go through these exact same legal actions.
  aiStep() {
    const s=this.#state,player=s.players[s.currentPlayer],tier=player.difficulty;
    if (s.phase==="over"||player.kind!=="ai")throw Error("An AI turn is not active.");
    const id=player.id;
    if(s.phase==="reinforce"){
      if(!s.reinforcements){
        this.finishReinforcement();
        return {action:"finish-reinforcement"};
      }
      const t=s.voyage?baseFor(s,id,tier):aiReinforcementTarget(s,id);
      const count=s.reinforcements;
      this.placeReinforcement(t.id,count);
      return {action:"reinforce",territory:t.id,count};
    }
    if(s.phase==="attack"){
      if(s.voyage?.order==="ready"&&tier!==1){
        const plan=firePlan(s,this.legalAttacks(),tier);
        const siege=plan.find(a=>s.territories[a.to].armies>=3&&a.odds<.8&&a.odds>.28);
        if(tier===3&&siege&&siege.pressure>=5){
          const count=this.barrage(siege.from,siege.to);
          return {action:"barrage",from:siege.from,to:siege.to,count};
        }
        const t=plan[0]?.from??baseFor(s,id,tier).id;
        this.supply(t);
        return {action:"supply",territory:t,count:2};
      }
      const m=s.voyage?pickMove(s,this.legalAttacks(),tier):aiAttackTarget(s,id,tier);
      if(!m){
        this.finishAttack();
        return {action:"finish-attack"};
      }
      const advance=s.voyage&&tier>1&&(neighboringEnemies(s,s.territories[m.from]).length===1||tier===3&&s.territories[m.from].armies>5&&m.pressure>=3)?"all":"guard";
      const result=this.attack(m.from,m.to,m.max,advance);
      return {action:"attack",from:m.from,to:m.to,dice:m.max,result};
    }
    const m=s.voyage?regroup(s,this.legalFortifies(),tier):aiFortifyTarget(s,id);
    if(m){
      this.fortify(m.from,m.to,m.max);
      if(!s.voyage)this.endTurn();
      return {action:"fortify",from:m.from,to:m.to,count:m.max};
    }
    this.endTurn();
    return {action:"end-turn"};
  }

  runAiTurn(maxActions=200){
    if(!integer(maxActions,1,100000))throw Error("AI action budget must be positive.");
    const log=[],turn=this.#state.turn;
    do{
      log.push(this.aiStep());
      if(this.#state.phase==="over"||turn!==this.#state.turn)return log;
    }while(log.length<maxActions);
    throw Error("AI turn exceeded its action budget.");
  }

  encodeSave() {
    this.#state.rngState = this.#rng.state;
    return encodeSave(POCKET_CONQUEST_APP_ID, clone(this.#state), POCKET_CONQUEST_CONTENT_VERSION);
  }

  explanation() {
    if (this.#state.phase === "over" && this.#state.voyage) return `Player ${this.#state.winner+1} wins.`;
    if (this.#state.phase === "over") return this.#state.result === "human-win" ? "Player 1 wins." : "Player 1 was eliminated.";
    return `Player ${this.#state.currentPlayer + 1}, ${this.#state.phase}.`;
  }

  #finishIfEliminated() {
    if(this.#state.voyage){
      const result=winnerFor(this.#state);
      if(result)Object.assign(this.#state,{winner:result.winner,result:result.end,phase:"over",reinforcements:0});
      return;
    }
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
        const v=this.#state.voyage;
        if(v){
          if(candidate<=this.#state.currentPlayer)v.round++;
          v.order="ready";v.moved=false;
        }
        this.#state.currentPlayer = candidate;
        this.#state.turn++;
        this.#state.phase = "reinforce";
        this.#state.reinforcements = reinforcementsFor(this.#state, candidate);
        if(v)this.#finishIfEliminated();
        return;
      }
    }
    this.#finishIfEliminated();
  }
}

function regionFor(id) {
  const row = Math.floor(id / COLUMNS);
  return row < 2 ? (id % COLUMNS < 3 ? REGIONS[0] : REGIONS[1]) : (id % COLUMNS < 3 ? REGIONS[2] : REGIONS[3]);
}

function neighboringEnemies(state, territory) {
  return linksFor(state)[territory.id].map(id => state.territories[id]).filter(other => other.owner !== territory.owner);
}

function regionControlled(state, player, region) {
  return state.territories.filter(territory => territory.region === region).every(territory => territory.owner === player);
}

function reinforcementsFor(state, player) {
  const territories = state.territories.filter(territory => territory.owner === player).length;
  const bonuses = REGIONS.filter(region => regionControlled(state, player, region)).length * 2;
  return Math.max(3, Math.floor(territories / 3)) + bonuses;
}


function legalAttacks(state, player) {
  return state.territories
    .filter(territory => territory.owner === player && territory.armies > 1)
    .flatMap(source => linksFor(state)[source.id]
      .map(id => state.territories[id])
      .filter(target => target.owner !== player)
      .map(target => ({from: source.id, to: target.id, max: Math.min(3, source.armies - 1)})));
}

function pathWithinOwnership(state, from, to, player) {
  if (from === to) return true;
  const queue = [from], seen = new Set(queue);
  while (queue.length) {
    const current = queue.shift();
    for (const next of linksFor(state)[current]) {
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
  const voyage=plainObject(state)&&Object.hasOwn(state,"voyage");
  if (!exactKeys(state, [...(voyage?["voyage"]:[]),"version", "mapVersion", "seed", "rngState", "players", "currentPlayer", "phase",
    "reinforcements", "winner", "result", "turn", "territories", "attackLog"]) ||
    state.version !== POCKET_CONQUEST_CONTENT_VERSION || state.mapVersion !== MAP_VERSION ||
    typeof state.seed !== "string" || !integer(state.rngState, 0, 0xffffffff) ||
    !Array.isArray(state.players) || ![2, 3].includes(state.players.length) ||
    !integer(state.currentPlayer, 0, state.players.length - 1) ||
    !["reinforce", "attack", "fortify", "over"].includes(state.phase) ||
    !integer(state.reinforcements, 0, 1000) || !(state.winner === null || integer(state.winner, 0, state.players.length - 1)) ||
    !(state.result === null || ["human-win", "human-eliminated",...(voyage?["fleet-win","beacon-lost","tide-out"]:[])].includes(state.result)) ||
    !integer(state.turn, 1, 100000) || !Array.isArray(state.territories) || state.territories.length !== TERRITORY_COUNT ||
    !Array.isArray(state.attackLog) || state.attackLog.length > 200) throw Error("Invalid Pocket Conquest snapshot.");
  state.players.forEach((player, id) => {
    if (!exactKeys(player, ["id", "kind", "difficulty"]) || player.id !== id ||
        (id === 0 || voyage && player.kind === "human" ? player.kind !== "human" || player.difficulty !== null :
          player.kind !== "ai" || !integer(player.difficulty, 1, 3))) throw Error("Invalid conquest player.");
  });
  const owners = new Set();
  state.territories.forEach((territory, id) => {
    if (!exactKeys(territory, ["id", "owner", "armies", "region"]) || territory.id !== id ||
        !integer(territory.owner, 0, state.players.length - 1) || !integer(territory.armies, 1, 100000) ||
        territory.region !== regionFor(id)) throw Error("Invalid conquest territory.");
    owners.add(territory.owner);
  });
  if(voyage){
    validateVoyage(state);
    const finish=winnerFor(state);
    if(finish?state.phase!=="over"||state.winner!==finish.winner||state.result!==finish.end:state.phase==="over")
      throw Error("Invalid voyage result.");
  }
  if (state.phase === "over") {
    if (state.winner === null || !state.result) throw Error("Invalid conquest outcome.");
  } else if (state.result !== null || state.winner !== null || !owners.has(state.currentPlayer)) {
    throw Error("Invalid active conquest turn.");
  }
  // Placing the last piece and advancing the turn are separate player actions.
  // A save between them must retain the board and the enabled advance button.
  const available = state.phase === "reinforce" ? reinforcementsFor(state, state.currentPlayer) : 0;
  if (state.reinforcements > available) throw Error("Invalid remaining reinforcements.");
  for (const entry of state.attackLog) {
    if (!exactKeys(entry, ["turn", "from", "to", "dice", "attackerRolls", "defenderRolls", "captured"]) ||
        !integer(entry.turn, 1, state.turn) || !integer(entry.from, 0, TERRITORY_COUNT - 1) ||
        !integer(entry.to, 0, TERRITORY_COUNT - 1) || !linksFor(state)[entry.from].includes(entry.to) ||
        !integer(entry.dice, 1, 3) || !Array.isArray(entry.attackerRolls) || entry.attackerRolls.length !== entry.dice ||
        !Array.isArray(entry.defenderRolls) || ![1, 2].includes(entry.defenderRolls.length) ||
        ![...entry.attackerRolls, ...entry.defenderRolls].every(value => integer(value, 1, 6)) ||
        typeof entry.captured !== "boolean") throw Error("Invalid conquest attack log.");
  }
}
