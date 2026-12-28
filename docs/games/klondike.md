# Klondike Solitaire

`/klondike`, in `resources/js/games/klondike/`. The first card game on the site.

## Rules

Standard Klondike: 28 cards in seven columns, columns build down in alternating colors, only a king
starts an empty column, foundations build up by suit. Draw 1 or draw 3, with no limit on trips
through the stock, and unlimited undo. A foundation's top card can be moved back.

`engine/table.ts` holds the rules as pure functions over an immutable `Table`. Every change goes
through `applyMove`: play, resuming a save, the Finish button and the solver's proof.

## Guarantee winnable

With the switch on, `engine/findDeal.ts` shuffles until `engine/solver.ts` has won the deal, then
deals it. The solver sees every card, so "winnable" means a winning line exists, not that every
line wins.

- It is a depth-first search that skips positions it has seen, treats draws as part of playing a
  stock card, and plays a card to its foundation at once when nothing could still need it.
- A win is replayed through `applyMove` for the chosen draw count before the deal is used. A deal
  proven for draw 1 says nothing about draw 3, so the options only apply to the next deal.
- It gives up after `DEFAULT_POSITION_LIMIT` positions and tries another shuffle. About 70% of
  random draw 1 deals and 55% of draw 3 deals are solved within it, so some winnable but very
  hard deals are never dealt with the guarantee on. A higher limit narrows that gap and takes longer.
- It runs on the page in short slices rather than in a worker: a deal takes around a tenth of a
  second on a desktop, and there is no separate worker file to keep available offline.

With the switch off, the first shuffle is dealt whatever it is.

## Playing

Tap to play a card to the best place (`bestMove`), or drag it. From the keyboard the table is one
Tab stop: arrows move around it, Enter plays, 1–7 pick a column, 0 the foundation, D draws and Z or
U takes a move back. Finish appears once every card is face up and the rest plays itself.

Each card keeps one element for the whole deal and moves by CSS transform (`board/layout.ts`).

On a phone held sideways (the `phone-landscape` variant in `app.css`) height is what runs out, so the
stock and drawn cards go down the left, the foundations down the right and the columns get the full
height. The title, readouts and toolbar share a column at the right edge. Cards come out about 30%
wider than upright, and `RotateHint.tsx` suggests turning the phone until the player closes it or
has done so once.

## Cards

The jack, queen and king pictures come from `@letele/playing-cards` (CC0, from Adrian Kennard's
designs at https://www.me.uk/cards/), cropped to the picture. The rest of the face is ours, with a
rank and suit large enough to read in a column on a phone. The package has only an ES module entry and
doesn't declare React, hence the entries in `jest.config.cjs` and `pnpm-workspace.yaml`.

## Saving

- `profile/default`: games played, games won, best time and fewest moves for each draw count.
  A game counts as played from its first move. Restarting a deal is still the same game and its
  clock keeps running.
- `save/autosave`: the shuffled pack and the moves played. Loading replays them and drops a save
  with an illegal move.
- The last draw count and guarantee setting, and mute, stay on the device.
