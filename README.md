# Moonvine Expedition

A cooperative jungle game for 1 to 4 players, each on their own phone or computer. Find all 8 treasures
in the caves and temples, survive 10 dangers with 5 remedies, and get everyone still standing back to camp.

This branch (`3D`) has the isometric edition; `main` has the flat map. The rules and networking are the same.
It is published at https://johnscoleman.github.io/moonvine-expedition/3d/ by the "Publish site" workflow on `main`,
and keeps its own saved game.

## Run it

There is no build step and no server code. Put the folder on any HTTPS host, such as GitHub Pages, and open
`index.html`. HTTPS is needed for scanning codes with the camera. Opened straight from disk, the game
works solo, and with others by pasting the text codes.

## Moving

Explorers enter the map from camp by any way in. After that they stay on it: rooms are reached only by open
trails across the map, never round the outside, until all 8 treasures are found and everyone can go home.
Walking through another room on the way is allowed. Every generated map starts with all four rooms joined.

## Health and traps

Each explorer starts with 10 health points alone, 6 in a team of 2, 5 in a team of 3 and 4 in a team of 4. That
keeps the chance of being knocked out about the same, because smaller teams visit more rooms each. Every room starts with three traps: Poison Darts (1), Spiked Pit (2) and
Falling Boulder (3) in temples; Snake Pit (1), Poisonous Vine (2) and Flaming Funnel (3) in caves. Stopping in
a room gives one 25% roll; if it hits, one of the traps left there goes off at random and is used up. Walking
through is safe. An explorer with no health left stays where they fell and their turns are skipped. The rest of
the team can still win; if nobody is standing, the game is lost.

## The sneaky thief

At the end of each round in which somebody moved, there is a 5% chance per treasure held that one is stolen
and put at the bottom of a cave's pile. It is never announced. The cave is the one with most dangers at its
entrances, then one with nobody inside, then the one with more cards, then either. The thief never steals
once all 8 treasures are held. It may use a cave that is sealed for good: not every game can be won.

## Files

| File | What it does |
|---|---|
| `map.js` | Map generator: 4x4 tiles, every room entrance joined to a way out |
| `engine.js` | Rules; runs only on the host |
| `net.js`, `qr/` | WebRTC connections and QR pairing, unchanged from Hot Off The Press! (`p2p` branch) |
| `iso.js` | Isometric renderer: solid shapes to one-ink, dithered pixels with a depth buffer |
| `models.js` | Explorers, dangers, remedies, treasures, rooms and the map, as solid models |
| `game.js`, `index.html`, `style.css` | Lobby, pairing, board, turns |

The host holds the full game, saves it after every move, and sends each phone a view in which face-down
cards are only counted. Google's STUN server helps phones find each other and sees their public IP
addresses; no game data passes through it. The optional relay works as in Hot Off The Press!, and when both games are on the same site,
a relay login saved there on the host's phone is used here too. No login is stored in this repository.

## Tests

    node tests/engine.js              # or one part: maps | rules | bot | random
    node tests/net.js game 4          # needs Playwright; also: rejoin | solo
