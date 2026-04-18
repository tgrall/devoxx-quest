# Devoxx Quest

![screenshot](doc/screenshot-1200x630.png)

A top-down, Pokémon-like 2D quest game set at **Devoxx France 2026**. Play a developer visiting the conference: walk the venue, talk to sponsor NPCs to answer mini-quizzes and earn badges, and enter talk rooms to "capture" Skill Cards. Level up by gaining experience and collecting skills.

> ⚠️ **Unofficial fan game.** Not affiliated with or endorsed by Devoxx France. Sponsor and talk data are used for editorial/fan purposes only.

## Quick demo / screenshot

The image above is a placeholder screenshot. Replace `public/screenshot.svg` with a real screenshot of the running game to show gameplay and UI.

## Quick start

```bash
npm install
npm run fetch-data   # pulls sponsors + talks into src/data/ (falls back to snapshot)
npm run dev          # http://localhost:5173
```

### Build

```bash
npm run build
npm run preview
```

The build output is static and can be deployed to any static host (GitHub Pages, Netlify, Cloudflare Pages, …).

## Controls

| Action            | Key              |
| ----------------- | ---------------- |
| Move              | Arrow keys / WASD |
| Interact          | SPACE / ENTER     |
| Inventory         | I                 |
| Badges            | B                 |
| Mute / unmute SFX | M                 |
| Menu / back       | ESC               |

## Stack

- Phaser 3 game framework
- TypeScript + Vite
- CC0 tileset art by Kenney.nl

## Project layout

See `plan.md` for the full architecture plan. Main pieces:

- `src/scenes/*` — Phaser scenes
- `src/systems/*` — PlayerState, SaveSystem, Achievements
- `src/data/*` — generated JSON (sponsors, talks) + quizzes
- `public/assets/*` — tilesets, sprites

## Credits

- Tiles & sprites: Kenney.nl — CC0 1.0
- Talk data: Devoxx CFP

