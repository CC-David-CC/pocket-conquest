# Pocket Conquest

Tactical turn-based tabletop territory conquest featuring dice combat, army reinforcements, and strategic fortification across a 24-sector regional map.

![Gameplay in a desktop WebOS window](docs/desktop.png)

[Phone view](docs/phone.png) · [Game rules](docs/CORE-RULES.md)

The earlier release candidate opened from Games → Learning & Strategy. The browser check played a turn and closed the window on phone, 1080p and 4K layouts. These screenshots show synthetic gameplay.

Run the native suite in the WebOS npm workspace with `node --test tests/*.test.mjs` from this directory.

Use **Game files → Save** to keep a round as `.pocket-conquest.json`. Open that file from WebOS Files to continue playing. Anon files last for this browser tab. Register before leaving to keep them in your account.

## Saving a turn

Select a blue sector marked **You** to place a reinforcement. When the count reaches zero, **Advance to Attack** becomes available.
You can save and reopen the board at this point, including older files saved
between placing the last piece and advancing.

**New Campaign** starts a separate untitled game. Choose Cancel to keep unsaved
progress, or Discard to start over. Your earlier file stays in Files. Use a
new name when saving the next board, and save its progress before transferring
your workspace.

Node tests cover saved positions, malformed counters, turn summaries and
file handling with an in-memory host. They do not require a graphics device.
See the browser results below.

## WebOS compatibility review · 15 December 2026

The sampled production build (`823a51db`) could save a board after the final reinforcement and then reject it on reopen. The preview (`e517f454`) accepts that checkpoint before **Advance to Attack**. **New Campaign** detaches the previous filename when you start over.

All 15 Node tests passed with learning-game-core `d7a77e4a`. They covered board recovery, invalid counters and victory and loss summaries.

The guest preview passed six automated Chromium runs on NVIDIA hardware and SwiftShader software rendering at 390, 820 and 1366 pixels wide. The tests recovered the final reinforcement, played a round and finished from a late save. The first task appeared in 0.79–1.16 seconds after launch on the test host. The two smaller layouts used touch emulation. A separate signed-in run saved progress on NVIDIA hardware. A fresh SwiftShader session recovered the same visible progress and downloaded identical file bytes through Files. Physical mobile devices, agent commands and this build on the public site still need separate checks.

The tested tasks worked with software rendering. The browser tests checked the graphics adapter independently with WebGL pixel readbacks. They do not establish a hardware GPU requirement.

**Agent and transfer behavior.** Use the visible controls in a shared session. The offline checks found that calling the model directly can change the save without updating the screen. No standalone agent command interface is certified.

Save a new round under a free filename before transferring it. In an in-memory Files test, saving and the workspace transfer callback produced identical bytes for the same progress. The test also confirmed that a stale revision or changed account blocks an update. A live transfer between devices remains unverified.
