# Pocket Conquest

Lead a blue-sailed fleet across the Lantern Straits. Play the six connected voyages, set up a custom skirmish or pass the helm between two or three local players. Open **APPs → Games → Learning & Strategy → Pocket Conquest** on [ksu.codes](https://ksu.codes/).

![The Lantern Straits](assets/cover.webp)

## Your first voyage

1. Pick **Play campaign** and **Set sail**. Tap **Place all** and choose Skerry, the blue fleet beside the first lighthouse.
2. Choose **Attack**. Pick a lit rival island to see the odds. Roll once with **Fire once**, or keep firing with **Press attack**. You can stop after any exchange.
3. Take West Light and East Light to guide the fleet home. Later voyages introduce a blockade, region control, defense, capitals and majority control.
4. On longer voyages, finish your attacks, **Fortify** along a friendly route and end the turn. Watch the rivals or fast-forward through the same decisions.

The **Captain’s log** lists current income, objectives and the last 48 orders. Tap an objective to open it. Pinch to zoom and drag the chart to pan. With a keyboard, use arrows or WASD, Enter or Space, Ctrl+Z for undo, + or − for zoom, M for sound and Esc for the menu. A recorded dice roll cannot be undone.

Music and effects are adjustable separately. Options include high contrast and reduced motion. Rival moves and sustained fire pause when the window loses focus.

## Save and continue

Quick resume keeps the latest unfinished game separately from named files. Guests use temporary tab storage. Signed-in records belong to the same browser and workspace owner. A browser that blocks storage keeps progress in memory.

Use **Game files → Save** for a named `.pocket-conquest.json` file. On a phone, open the game menu first. Use **Save as** for a separate copy. Opening a file checks its revision. Starting a different voyage detaches the previous filename after the host’s unsaved-change check. Save an untitled board before transferring a workspace. Boards from the previous edition keep their original turn rules and map.

## Build and verify

Run from this directory with Node 24 and npm.

```sh
npm ci --workspaces=false --prefix "$PWD"
node --test tests/*.test.mjs
node build.mjs
```

The dependency lock pins the learning core by commit and integrity. The production bundle is self-contained in `dist`. Run `node build.mjs --demo` and serve that directory over HTTP for standalone play without the WebOS file picker.

See [rules and save compatibility](docs/CORE-RULES.md) and [art and music credits](ASSETS.md).
