# Turing Machine: Introduction and Model

Presentation website for Automata Theory (21AI54), Module 4. Plain HTML, CSS and JavaScript, with Three.js for the 3D machine. Three.js is bundled in `public/vendor`, so only the fonts need internet.

## Deploy to Cloudflare

Open a terminal in this folder (the one with `wrangler.jsonc`), then:

```
npx wrangler login
npx wrangler deploy
```

Wrangler prints the live link, something like `https://turing-machine.<your-subdomain>.workers.dev`. To use a different name in the link, change `"name"` in `wrangler.jsonc` before deploying.

## Run it on your laptop (backup if the Wi-Fi fails)

Double-clicking `index.html` will NOT work, because browsers block JavaScript modules opened from a file. Use one of these instead, from this folder:

```
npx wrangler dev
```

or

```
cd public
python -m http.server 8000
```

Then open `http://localhost:8000` (or the link wrangler dev prints). Without internet, the fonts fall back to Segoe UI and Consolas. Everything else, including the 3D, still works.

## Presenting

| Key | What it does |
| --- | --- |
| → / Page Down / Space | Next (works with a presentation clicker) |
| ← / Page Up | Previous |
| F | Full screen |
| N | Speaker notes (don't press this while it's on the projector) |
| Home / End | First / last scene |

- On scene 3 (the PDA) and scene 10 (the simulator), the first press of Next plays the demo. The next press moves on.
- Scenes 7, 8 and 10 have things you can click or type into. After clicking, the clicker keeps working.
- You can jump to any scene with `#number` at the end of the link, for example `…/#6`.

## Before class

1. Open the live link on the classroom laptop, press F, and go through all 12 scenes once.
2. If the 3D scenes (1 and 6) are blank, turn on "Use graphics acceleration when available" in the browser settings.
3. Keep the local copy ready as a backup.

## Files

- `public/index.html`: all 12 scenes
- `public/styles.css`: light, high-contrast theme
- `public/app.js`: navigation and the interactive demos
- `public/tm3d.js`: the 3D Turing machine
- `public/vendor/three.module.min.js`: Three.js r170 (MIT licence in `three-LICENSE.txt`)
