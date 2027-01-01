# Attribution & licences — THE MUSEUM OF ALMOST

*Z-Axis Awards 2027, XR track · built and written by WooKyu Son (손우규).*
Code licence: MIT — see `LICENSE`.

## Meshy — the six hero sculptures (CC BY 4.0)

**Sculptures generated with Meshy — CC BY 4.0 License**

The six hero sculptures in `assets/meshy/` were generated with **Meshy 6 Lite**
(Image to 3D, untextured, **Free plan**) on 2027-01-01 from six reference
sketches. Meshy licenses Free-plan output under the **Creative Commons
Attribution 4.0 International License (CC BY 4.0)**
<https://creativecommons.org/licenses/by/4.0/>; the Terms of Service that
applies is <https://www.meshy.ai/terms-of-use>.

The credit line is also shown inside the work: on the intro screen, in the
bottom dock, on the ending card, and in every exhibit plaque's AI line
("Hero sculpt — Meshy 6 Lite, free plan · CC BY 4.0 (slot 0N) · last-piece FX,
shaders & code: AI-assisted").

| File | Exhibit | Meshy download (original filename) | Bytes | Triangles | Vertices | Changes made after download |
| --- | --- | --- | ---: | ---: | ---: | --- |
| `01-crane.glb` | 01 The Crane That Almost Flew | `Meshy_AI_Origami_Crane_on_Gray_Background_20270101_generate.glb` | 1,242,628 | 68,990 | 34,497 | normalised to the plinth, rotated −36° about Y, smooth vertex normals computed, matte plaster material |
| `02-bridge.glb` | 02 The Bridge That Almost Met | `Meshy_AI_Minimalist_Stone_Arch_Doorway_on_a_Base_20270101_generate.glb` | 509,448 | 28,258 | 14,131 | normalised to the plinth, smooth vertex normals computed, matte plaster material |
| `03-candle.glb` | 03 The Candle That Almost Lit | `Meshy_AI_Candlestick_with_Dripping_White_Candle_20270101_generate.glb` | 1,375,828 | 76,390 | 38,197 | scaled ×0.84, normalised to the plinth, smooth vertex normals computed, matte plaster material |
| `04-vase.glb` | 04 The Vase That Almost Held Water | `Meshy_AI_Porcelain_Vase_with_Suspended_Water_Drop_20270101_generate.glb` | 1,425,600 | 79,166 | 39,569 | scaled ×0.90, normalised to the plinth, smooth vertex normals computed, matte plaster material |
| `05-letter.glb` | 05 The Letter That Almost Left | `Meshy_AI_Closed_Mail_Envelope_and_Paper_Plane_on_20270101_generate.glb` | 1,719,124 | 95,462 | 47,733 | normalised to the plinth, smooth vertex normals computed, matte plaster material |
| `06-mountain.glb` | 06 The Mountain That Almost Reached the Sky | `Meshy_AI_Abstract_Kneeling_Figure_Sculpture_20270101_generate.glb` (Meshy's auto-title; it is the mountain) | 2,386,200 | 132,522 | 66,263 | normalised to the plinth, smooth vertex normals computed, matte plaster material |

Totals: **8,658,828 bytes (≈ 8.66 MB)**, **480,788 triangles**. All six files
are one mesh with **no materials and no textures** — the untextured geometry
the Free plan downloads. *(Meshy's own auto-title for slot 06 is a leftover
model title; the sculpt is the mountain peak shown in the museum.)*

Everything else in the work — the rotunda, plinths, lights, shaders, the
"last piece" animations, the Wall of Almosts, the interface and the synthesised
sound — is original code written for this entry (AI-assisted, declared).

## Reference sketches used as Image to 3D inputs

Six text-to-image sketches (2027-01-01, AI image generation via Pickle
`images`) were uploaded to Meshy Image to 3D. They are not shipped with the
site; originals and prompts: `z-axis-awards-2027/assets/references/`
(`PROMPTS.md`) and the submission evidence pack.

## Three.js

**Three.js r188** — MIT licence (<https://threejs.org>). Vendored locally in
`vendor/three/` (`build/three.module.js`, `build/three.core.js`, and the
MIT-licensed addons `GLTFLoader`, `EffectComposer`, `RenderPass`,
`UnrealBloomPass`, `OutputPass`, `Reflector`, `RoomEnvironment`,
`BufferGeometryUtils`). SPDX headers are kept in the files.

## Everything else

* No web fonts, images, audio files or third-party models are loaded at
  runtime. Textures are drawn on a canvas at boot; sound is synthesised with
  WebAudio (`src/audio.js`).
* The visitor's own sentence (7th plinth) is stored only in the browser's
  `localStorage` under `museum-of-almost/v1` and is never sent anywhere.
