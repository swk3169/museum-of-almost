# THE MUSEUM OF ALMOST

**A finished, walkable museum about unfinished things.**
*Walk in, lean close — and decide: finish it, or let it stay almost.*

Z-Axis Awards 2027 · **XR track** · built by WooKyu Son (손우규)

▶ Live: <https://swk3169.github.io/museum-of-almost/>

---

## What it is

One round brutalist hall at dusk. **Seven plinths**: six hold sculptures that
stopped exactly one decision short (a crane with its last wing still a flat
sheet, a bridge one keystone short of meeting, a candle three centimetres from
a flame, a vase with a hairline crack and a droplet that never fell, a letter
whose paper plane is frozen at 90 % of its fold, a mountain whose last metre is
unmade stone), and the seventh is empty — reserved for **the thing you almost
did**.

Walk up to any plinth, lean in, and read its plaque. Every exhibit can be

* **completed** — pick its missing piece (13 completion variants across the six:
  gold leaf / rice paper, bronze / marble / glass, amber / blue flame, kintsugi /
  still water, paper plane / wax seal, summit snow / polished marble);
* **left almost** — a dashed mark, and the plaque reads *LEFT ALMOST — by you*.

Finish all six and you get **Ending A — "The last chord resolves."**
Leave one almost and you get **Ending B — "Some things are lovelier almost."**

The seventh plinth takes one sentence (≤ 90 characters), engraved on its plate
and added to the **Wall of Almosts**. It stays on your device only
(`localStorage`).

A **48-second Auto-Tour** plays the whole museum as a guided film if you would
rather watch than walk. There is also an optional ambient score and chimes,
synthesised live in the browser (no audio files).

## Run it

Zero build step: plain ES modules + a locally vendored **Three.js r188**.
WebGL 2 needs HTTP, not `file://`:

```bash
cd museum-of-almost
python3 -m http.server 4173
# open http://localhost:4173/  (desktop Chrome / Edge / Firefox / Safari)
```

`?fx=low` switches off post-processing (bloom) and pins pixel ratio to 1 for
weak laptops. No network requests are made at runtime apart from the files of
this folder.

### Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrows (hold `Shift` to hurry) | walk (soft collision with the plinths) |
| drag | look around; in a close-up, **orbit** the exhibit |
| scroll wheel (in close-up) | dolly in / out |
| click a plinth, or `1`–`7` | lean in — the camera glides to that exhibit and opens its plaque |
| `E` | lean into the exhibit whose proximity card is showing |
| `Esc` | step back / skip the Auto-Tour / leave the ending card |
| `T` or **▶ Auto-Tour** | 48-second cinematic tour |
| `M` | mute / unmute |

Nothing tells you which variant to pick, and nothing is final:
*Try a different last piece* and *Return to almost* stay available until you
leave.

## How the Meshy 6 Lite sculptures are used

The six hero sculptures are **Meshy 6 Lite** models (Image to 3D, untextured,
**Free plan**, generated 2027-01-01 from six reference sketches) and they are
the **conceptual core** of the work: the Free plan only delivers untextured
geometry, so the museum treats every sculpture as a **plaster study of a thing
that is not finished yet** — and the missing piece is completed on top in
hand-written code: a cloned wing folded in gold leaf, a wedge keystone cut to
the real arch gap, a flame shader on the real wick, a kintsugi seam raycast onto
the real vase wall, a wax seal stamped on the real envelope, a snow crown
cloned from the real summit.

**Sculptures generated with Meshy — CC BY 4.0 License.**
Details, original Meshy filenames, triangle counts and the changes made after
download: [`ATTRIBUTION.md`](ATTRIBUTION.md).

## What is in the box

```
index.html              markup: intro / HUD / plaque / tour bar / endings
styles.css              interface (system serif, canvas grain)
data/exhibits.json      single source of content: 7 exhibits, variants, credits, GLB slots
src/main.js             boot, renderer + composer (MSAA HDR + UnrealBloom), modes, input, tour, endings
src/hall.js             rotunda: walls, fins, oculus sky, light shaft, dust, reflective floor, Wall of Almosts, plinths
src/exhibitLoader.js    plinths + spotlights + sculptures, almost ↔ complete state machine, GLB slot loader
src/controls.js         first-person walker + focus orbit camera
src/ui.js               intro, HUD, proximity card, plaque & variant chooser, tour captions, ending card
src/audio.js            synthesised drone / reverb / chimes (WebAudio, no files)
src/state.js            localStorage persistence (key museum-of-almost/v1)
src/utils.js            easing, tweens, canvas textures, small helpers
src/sculptures/         crane · bridge · candle · vase · letter · mountain · plinthYours (last-piece FX)
vendor/three/           Three.js r188 (MIT) + GLTFLoader, EffectComposer, UnrealBloomPass, Reflector, …
assets/meshy/           the six Meshy 6 Lite .glb sculpts (CC BY 4.0, ≈8.66 MB)
```

The window also exposes `window.__museum` (state, camera, `focus(id)`,
`complete(id, variant)`, `engrave(text)`, `advance(seconds)`, `renderNow()`, …)
— that is how the screenshots and the demo film were captured.

## Credits & licences

* Concept, English copy, code, shaders, geometry, textures and synthesised sound
  written for this entry by **WooKyu Son** — with AI coding assistance
  (declared).
* Hero sculptures: **Meshy** — Meshy 6 Lite, Image to 3D, Free plan, untextured,
  CC BY 4.0. *Sculptures generated with Meshy — CC BY 4.0 License.*
* Engine: **Three.js r188** (MIT).
* Code licence: **MIT** (`LICENSE`); third-party assets as listed in
  `ATTRIBUTION.md`.
