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
GPU and software rendering still need separate browser checks for this revision.
