import assert from "node:assert/strict";
import test from "node:test";
import {battleOdds, PocketConquestSession} from "../model.mjs";

test("initial reinforcements, borders, and legal attacks are bounded", () => {
  const session = new PocketConquestSession("start", 3, 2);
  assert.equal(session.phase, "reinforce");
  assert.ok(session.reinforcements >= 3);
  assert.equal(session.territories.length, 24);
  assert.throws(() => session.attack(0, 1, 1));
  session.placeReinforcement(0, session.reinforcements);
  session.finishReinforcement();
  assert.ok(session.legalAttacks().length > 0);
  assert.ok(session.legalAttacks().every(move => move.max >= 1 && move.max <= 3));
});

test("attacks preserve armies, leave one behind, and resolve deterministic dice", () => {
  const one = new PocketConquestSession("battle", 2, 2);
  const two = new PocketConquestSession("battle", 2, 2);
  for (const session of [one, two]) {
    session.placeReinforcement(2, session.reinforcements);
    session.finishReinforcement();
  }
  const move = one.legalAttacks().find(candidate => candidate.from === 2);
  const beforeTotal = one.territories.reduce((sum, territory) => sum + territory.armies, 0);
  const result = one.attack(move.from, move.to, move.max);
  assert.equal(Number.isInteger(result.odds.total), true);
  assert.ok(result.before.fromArmies >= 1 && result.after.fromArmies >= 1);
  assert.equal(one.territories[move.from].armies >= 1, true);
  assert.equal(one.state.attackLog.length, 1);
  assert.deepEqual(result.attackerRolls, two.attack(move.from, move.to, move.max).attackerRolls);
  const afterTotal = one.territories.reduce((sum, territory) => sum + territory.armies, 0);
  assert.ok(afterTotal <= beforeTotal);
});

test("battle odds enumerate all bounded dice outcomes", () => {
  for (const attack of [1, 2, 3]) {
    for (const defend of [1, 2]) {
      const odds = battleOdds(attack, defend);
      assert.equal(odds.total, Math.pow(6, attack + defend));
      assert.equal(odds.attackerWins + odds.defenderWins, odds.total);
      assert.ok(odds.attackerWins >= 0 && odds.defenderWins >= 0);
    }
  }
  assert.throws(() => battleOdds(0, 1));
  assert.throws(() => battleOdds(3, 3));
});

test("a capture cannot leave an occupied territory with zero armies", () => {
  const base = new PocketConquestSession("capture-edge", 2, 1);
  const snapshot = JSON.parse(base.encodeSave());
  snapshot.payload.players = snapshot.payload.players.slice(0, 2);
  snapshot.payload.territories.forEach(territory => {
    territory.owner = 0;
    territory.armies = 1;
  });
  snapshot.payload.territories[0].armies = 2;
  snapshot.payload.territories[1].armies = 1;
  snapshot.payload.territories[0].owner = 0;
  snapshot.payload.territories[1].owner = 1;
  snapshot.payload.phase = "attack";
  snapshot.payload.reinforcements = 0;
  const session = PocketConquestSession.fromSave(JSON.stringify(snapshot));
  session.attack(0, 1, 1);
  assert.ok(session.territories.every(territory => territory.armies >= 1));
});

test("fortify requires an owned path and leaves one army", () => {
  const session = new PocketConquestSession("fortify", 2, 1);
  session.placeReinforcement(0, session.reinforcements);
  session.finishReinforcement();
  session.finishAttack();
  const move = session.legalFortifies().find(candidate => candidate.from === 0);
  assert.ok(move);
  session.fortify(move.from, move.to, 1);
  assert.ok(session.territories[move.from].armies >= 1);
  assert.throws(() => session.fortify(move.from, move.to, 999));
});

test("greedy AI only uses legal actions and advances the turn", () => {
  const session = new PocketConquestSession("ai-turn", 3, 3);
  session.placeReinforcement(0, session.reinforcements);
  session.finishReinforcement();
  session.finishAttack();
  session.endTurn();
  assert.equal(session.players[session.currentPlayer].kind, "ai");
  const log = session.runAiTurn();
  assert.ok(log.length > 0);
  assert.notEqual(session.currentPlayer, 1);
  assert.ok(session.territories.every(territory => territory.armies >= 1));
});

test("last adjacent enemy capture completes a human win", () => {
  const base = new PocketConquestSession("last-enemy", 2, 1);
  const snapshot = JSON.parse(base.encodeSave());
  snapshot.payload.players = snapshot.payload.players.slice(0, 2);
  snapshot.payload.players[1].kind = "ai";
  snapshot.payload.players[1].difficulty = 1;
  snapshot.payload.territories.forEach(territory => {
    territory.owner = 0;
    territory.armies = 5;
  });
  snapshot.payload.territories[1].owner = 1;
  snapshot.payload.territories[1].armies = 1;
  snapshot.payload.territories[0].armies = 100;
  snapshot.payload.phase = "attack";
  snapshot.payload.reinforcements = 0;
  const session = PocketConquestSession.fromSave(JSON.stringify(snapshot));
  let finished = false;
  for (let count = 0; count < 100 && !finished; count++) {
    const move = session.legalAttacks().find(candidate => candidate.from === 0 && candidate.to === 1);
    if (move) {
      const result = session.attack(move.from, move.to, 1);
      finished = result.captured;
    }
  }
  assert.equal(finished, true);
  assert.equal(session.phase, "over");
  assert.equal(session.result, "human-win");
  assert.equal(session.winner, 0);
});

test("snapshot restores the exact board, turn, RNG, and malformed states fail", () => {
  const session = new PocketConquestSession("conquest-snapshot", 3, 2);
  session.placeReinforcement(0, session.reinforcements);
  session.finishReinforcement();
  const move = session.legalAttacks()[0];
  session.attack(move.from, move.to, move.max);
  const restored = PocketConquestSession.fromSave(session.encodeSave());
  assert.deepEqual(restored.state, session.state);
  const next = session.legalAttacks()[0];
  assert.deepEqual(restored.attack(next.from, next.to, next.max), session.attack(next.from, next.to, next.max));
  const valid = JSON.parse(session.encodeSave());
  for (const mutate of [
    value => { value.payload.territories[0].owner = -1; },
    value => { value.payload.territories[0].armies = 0; },
    value => { value.payload.currentPlayer = 9; },
    value => { value.payload.attackLog[0].to = 23; },
  ]) {
    const broken = structuredClone(valid);
    mutate(broken);
    assert.throws(() => PocketConquestSession.fromSave(JSON.stringify(broken)));
  }
});
