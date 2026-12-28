# Learning Mode

A player picks something to learn, and one to three flash cards appear between levels, where other
free games show an ad. It is off until the player turns it on, on the home page.

## Adding it to a game

It is built like an ad SDK. A game renders nothing and knows nothing about cards:

```ts
import { learning } from '../_shared/learning'

learning.attemptEnded()                    // won or lost
learning.breakThen(() => startLevel(next)) // next level, retry, restart, level select
```

`breakThen` runs its callback at once when no break is due, and otherwise from the player's tap on
the last card, so the callback may unlock sound either way. Wrap the one function that starts a level.

- Never call it from undo, or when an unfinished level is resumed.
- A game that opens straight into play also calls `learning.attemptStarted()`, so that restarting
  its first round counts.
- A game can offer a boost: `breakThen((boosted) => …, t('1 extra ball'))`. The label is the offer,
  and `boosted` says whether the player bought it.
- `mountPersistedGame` loads the player's settings. A game that mounts itself has to do the same.

Tower Throwback, Tower 2 and Bingo have no levels to put a break between, and Mandarin Quest is the
lesson itself.

## When a break is due

An attempt has ended (won, lost, or given up after 20 seconds), and the player's chosen time has
passed since the last break. That time is kept across games in the browser. The cards load ahead of
time. If they are missing, play goes on.

## Cards

**A card never needs sound.** The player may not be somewhere quiet, so nothing asks them to speak or
listen. A button to hear the word appears after the answer, where the device has a voice for it.

A subject is a list of `DeckItem`s and has no code of its own. `mandarinDeck.ts` takes the words from
the Mandarin Quest course, and nothing else, so the lessons can change. **Keep word ids stable**: a
player's memory of a card is stored under its id. The words' meanings are in English only, as in the
course.

`schedule.ts` puts each card in a box. A right answer moves it up, to come back after 1, 3, 7, 16, 35
and then 90 days. A miss or "I don't know" moves it back to the start. A break takes the cards that
are due, then something new (at most six are being learned at a time), then extra practice with what
was seen longest ago. It never runs out, because the repetition helps. A right answer in extra
practice does not move a card up.

## Rewards

| | Points |
|---|---|
| Right answer | 2 |
| Wrong answer, "I don't know", new word | 1 |

Six points buy a boost for the next attempt, the same price in every game. Points are shared between
games.

| Game | Boost |
|---|---|
| Block Blaster | 1 extra ball. Stars still count the shots taken |
| 2048 | 1 extra undo |
| Marble Sort | 1 extra Magnet. Using it costs a star, as always |
| Math Horde | 3 extra soldiers |
| Tower Defense | 40 extra gold, which adds nothing to the score. Not in the daily challenge |
| Parking Pickup | 50 extra coins |

Chick's Challenge, Plate Escape, Marble Works, Hover and Klondike have no boost. Their hints and undo
are already free, or a boost would break the puzzle. Their cards still earn points.

## Storage

The adapter in `persistence.md` treats it as a game called `learning`. Guests keep it in the browser.

- `profile/inventory` holds the settings and the points. The last write wins, so points spent on two
  devices at the same moment can miscount by one break.
- `profile/cards-1` to `cards-8` hold `[box, reviewed, seen]` for each card, with times in minutes. Cards
  are spread by id, which leaves room for about 1,500 within the size limit of a row.

None of these is `profile/default`, so progress made as a guest moves to an account that has none, and
never replaces what an account already holds.

## Extra subjects

World capitals, English vocabulary and mental math each have 24 cards. The deck IDs
keep their review schedules separate. Points are shared across subjects, and Game
Select shows how many boosts the balance covers. Math always asks for the result.
A game can return false from the start callback to decline a boost when it cannot
start a new run. The points are charged only when the game accepts.
