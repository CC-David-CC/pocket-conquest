# Pocket Conquest — core rules

Audience: teen and adult. This is the full Risk-style tabletop game: armies,
attacks, captures, elimination, and a single-player win. Tile Islands is the
separate kid-friendly variant.

## Canonical state

```
session = {
  version, seed, rngState, phase: "reinforce" | "attack" | "fortify" | "over",
  map: {territories: [{id, owner, armies, region}], edges: [[a,b], ...]},
  players: [{id, kind: "human" | "ai", difficulty}],
  turn, winner, attackLog
}
```

The map is a fixed authored graph with 24 territories in 4–5 regions. The
graph owns legality; presentation later draws from the same edges.

## Turn order

1. Reinforce: awarded armies equal to `max(3, territories/3)` plus complete
   region bonuses. AI difficulty changes aggression, never awarded armies or
   dice.
2. Attack: choose an owned source with at least 2 armies and an adjacent enemy.
   The attacker rolls up to 3 dice and must leave 1 army behind; the defender
   rolls up to 2 dice. Highest dice pair off in descending order; the defender
   wins ties. Losses are removed one-to-one. Capturing moves armies and may end
   the game.
3. Fortify: one move from an owned territory along a path of owned
   territories; source must keep 1 army.

## AI

The AI has no hidden information. It evaluates legal moves with a one-ply
heuristic and picks:

- reinforcement on the most threatened border territory;
- the attack with the highest positive expected value within its dice budget;
- fortification toward the frontier with the weakest ratio.

Difficulty changes aggression and allocation policy. The AI can never exceed
its budget, teleport armies, or roll dice the player could not roll.

## Win and loss

Owning all territories wins. A player eliminated by another AI remains
eliminated. A turn is not decided by elapsed time.

## Seeded behavior

One RNG stream resolves dice. Replaying the same seed and same legal commands
reproduces every battle, including AI choices.

## Snapshot

Store version, seed, RNG state, full territory ownership and army counts,
player order and AI settings, phase, turn, winner, and attack log. Validation
rejects disconnected claimed paths, negative armies, missing owners, and
illegal adjacency moves.

## Pure tests before a view

- Legal move generation for every phase.
- 3v2, 2v1, and 1v1 dice outcomes and tie-breaking.
- Armies are conserved and a source always retains at least one army.
- Region bonuses and reinforcement minimums.
- Greedy AI never issues an illegal command and never exceeds budget.
- Elimination and sole-owner victory.
- Exact snapshot round-trip for a battle sequence.
