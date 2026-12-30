# The Lantern Straits

## Chart

All 24 islands retain their original numeric IDs. The four regions each contain six islands. Open Water uses horizontal and vertical routes. Crosswinds adds diagonal passages. Narrows closes selected passages and opens new crossings. The renderer reads the same adjacency list as the rules. Rotating the display changes only the chart orientation.

## Turn

1. Receive the greater of three ships or one per three owned islands rounded down. Add two per complete region. Reinforce before attacking.
2. Attack adjacent enemy ports from a fleet with at least two ships. Roll up to three dice while keeping one guard. Defense rolls up to two dice. Compare sorted pairs, highest first. In each pair the lower side loses one ship, with ties favoring defense. On capture, move one ship per attack die or all but one. Newly captured ports can attack on the same turn.
3. Once per turn, before fortifying, use either reserves (+2 friendly ships) or barrage (sink up to two ships in range, leaving at least one defender). An unused order lapses.
4. Optionally transfer any number of spare ships through an unbroken friendly route, once. End the turn to pass to the next surviving fleet.

The combat preview enumerates every ordered dice outcome for a single volley. For sustained attack, it weights the remaining positions recursively, using maximum dice after the initial volley. The row labels show attacker losses first. For unusually large files with either stack over 120 ships only the single-volley forecast is shown. AI difficulty changes decisions, with the same income and dice for everyone. Fast-forward invokes the same step function as animation.

## Objectives and medals

The six voyages each have a different objective. Mission clocks count rounds, including all opponents. In The Long Watch, losing either beacon immediately ends the defense. Protect both for four enemy rounds or defeat all opponents earlier. Earn three stars with at most 20 ships lost and two with at most 28. In the other voyages, the briefing gives the three-star, two-star and final round. Each difficulty records its own best rating.

In a skirmish or pass-and-play match, choose 16 islands, three capitals or every island. An eliminated local player is skipped. In a solo game, loss of the human fleet ends the match.

## Compatibility

`model.mjs` validates the existing `pocket-conquest-core-1` save envelope, `grid-6x4-v1` map IDs, stored RNG, player roster, territorial ownership and bounded battle log. The optional `voyage` record holds route and mission choices, round, order and move flags, totals and the latest 48 orders. Legacy saves omit that record, including after a round trip. The older HTML board remains available for a host without a 2D context.

A snapshot taken between the last reinforcement and the attack phase is valid. Undo restores a local pre-decision snapshot. Rolling dice, ending a turn, loading a board or closing the app discards that undo history.
