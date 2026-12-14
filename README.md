# lentera-banner-tactics-akun4

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/bayipanda85-ux/lentera-banner-tactics-akun4/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/bayipanda85-ux/lentera-banner-tactics-akun4/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Lentera Banner — Emberfall Tactics**: a complete, original turn-based
tactics game. Five heroes hold a lantern-lit river road against the Ash
raiders across **five hand-built maps** — bridge, pinewood ambush, the
Ember Gate, Lanternfall Keep, and Dawn of the First Lantern — with three
bosses, a two-turn weather cycle, an enemy-threat overlay, telegraphed
enemy intent, status effects, reinforcements, promotions, save/load and
three difficulties.

## How to play

- **Select a hero** (click, keys **1–5**, or **Tab**): blue tiles are movement
  (the number is the terrain cost), the red zone is attack range, white dots
  preview the path. Move, then attack, use an ability, or Wait (**W**).
  **Esc** undoes a move. **E** ends your turn.
- **Forecast before you commit**: hover an enemy to see exact damage, hit %,
  crit %, whether they counter, and *why* — forest cover, hill defence,
  Shield Wall. Misses explain themselves in the battle log.
- **Terrain changes the plan**: Pinewood +1 DEF and −20% to be hit, Ember
  Hill +2 DEF and +1 range for ranged units, Lantern Fort +3 DEF and heals
  4 HP/turn, river is impassable except the bridge, ash sand slows you.
- **Five distinct heroes, five signature abilities** that combo:
  Bram the Lantern Knight (Shield Wall guards adjacent allies), Sinta the
  Kite Archer (Sky Volley 3×3, range 2–3, cannot counter up close), Laras
  the Ember Mage (Ember Nova cross, magic halves cover), Tio the Dawn
  Cleric (Mend heals 14), Dimas the River Lancer (move 7, Piercing Charge
  through a line of 3).
- **Enemy intent is telegraphed**: red ⚠ arrows (☠ = lethal) show exactly
  who each raider plans to strike next phase, computed by the same AI that
  will move them — reposition the target and the plan collapses. The AI
  scores every reachable attack: it focuses your wounded and fragile
  heroes, takes flanks, spreads burn, prefers defensive terrain, and avoids
  shielded heroes and bad counters.
- **Flanking, high ground, status**: an ally beside your target grants
  +2 damage/+10% hit; attacking downhill from a hill adds +1/+5%. Fire
  **burns** 🔥 (2 dmg/turn), Sky Volley **roots** 🌿 (movement halved),
  Mend cleanses and **shields** 🛡 (−4 damage, visible bubble).
- **Banner Surge combo**: hits, crits, kills, abilities and heals charge
  the meter; at 100, press **B** to heal every hero, shield and cleanse
  them, and refresh all ability cooldowns.
- **Weather turns every two turns** and the forecast prices it in:
  ☀ Dawn Clear (heroes +5% hit), 🌫 Lantern Mist (ranged −12% hit),
  🌋 Ember Rain (magic +2 damage, burn ticks 3), 🌬 Ash Wind (arrows
  −15% hit, lancer charges +2). Mist drifts, embers fall, ash streaks
  across the board — and the panel counts down to the next change.
- **Threat overlay [T] + bonds**: press **T** to paint every tile any
  raider can strike next phase purple — outside it you are guaranteed
  safe, inside it you read the intent arrows. Heroes fighting beside an
  ally **bond** (+5% hit, +3% crit, named in the forecast), so keeping
  the banner line together beats lone-wolf charges. **Ember Vents** 🌋
  erupt for 3 damage under anyone who camps on one.
- **Campaign**: Bridge of Lanterns → Pinewood Ambush → The Ember Gate →
  Lanternfall Keep → Dawn of the First Lantern. Timed **reinforcements**
  are announced by turn before they arrive. Heroes gain XP, level up,
  **promote 👑 at level 3** (Banner Paladin, Storm Kite, Ember Archmage,
  Dawn Hierophant, River Champion), and keep levels between maps.
  Bosses: the Ash Warden (46 HP), Ash Keeper (58 HP) and the Cinder
  Sovereign (72 HP), guarded by Pyre Acolytes. Three difficulties
  (**G**: Story/Normal/Ashen); **V** saves the whole campaign (map, turn,
  weather, every unit) and **L** loads it back; victory rates your
  campaign (stars + title); defeat lets you retry.
- Turn-order bar (by speed), unit cards with full stats, battle log,
  synthesized WebAudio music + combat sounds (**M** mute), help (**H**),
  restart (**R**), threat overlay (**T**), save/load (**V**/**L**),
  full keyboard play (arrows + Enter).

## Run it

```sh
cd game && python3 -m http.server 8080   # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in build (dossier)
```

Static files only, no network, no assets — all art is canvas paths and all
sound is WebAudio synthesis. Source is split by job: `game/src/data.js`
(terrain, classes, maps), `game/src/engine.js` (pathfinding, ranges,
forecast, damage, enemy AI), `game/src/art.js` (terrain + unit silhouettes),
`game/src/systems.js` (intent, status, surge, promotions, difficulties,
reinforcements, rating), `game/src/audio.js` (synthesized music/SFX),
`game/src/main.js` (state,
input, phases, HUD, screenshots staging).

---
Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards
