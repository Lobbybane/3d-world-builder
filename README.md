# 3d-world-builder

A cozy low-poly 3D city builder for the browser. A pure sandbox: no levels, no missions, no unlocks, no game over.

```bash
npm install
npm run dev
```

Then open the address it prints. The menu offers a new city, your saved cities and a short page on how to play.

**A first street:** draw a road (1), paint homes, shops and industry beside it (2), put a power station and a water tower
on the same road (4), and watch it grow. Shape hills, lakes and woods with Land (0). Every rule (money, demand, power and
water, pollution, crime, fire, weather, time of day) can be switched in Settings at any time.

| Keys | |
|---|---|
| Drag, wheel, right-drag | Move, zoom to the pointer, turn and tilt |
| W A S D, Q E | Move, turn |
| 1 to 9, 0, X | Tool groups, bulldoze |
| R, V | Turn a building, new paint |
| Space, O, P, F3 | Pause, maps, photo mode, debug panel |
| Ctrl Z, Esc | Undo, put the tool down |

The city saves itself in the browser every minute. There are three slots, and a city can be downloaded as a file.
Every model can be seen up close at `/gallery/`.

See `PLAN.md` for the roadmap, `CLAUDE.md` for how the code is organised and `CREDITS.md` for the art.
