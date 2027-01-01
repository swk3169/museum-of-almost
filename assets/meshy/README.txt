MESHY 6 LITE .glb SLOTS — drop the six hero sculptures here.

 01-crane.glb   02-bridge.glb   03-candle.glb   04-vase.glb   05-letter.glb   06-mountain.glb

Then in data/exhibits.json set the "glb" field of that exhibit to its path (one line per exhibit), e.g.

  "sculpture": { "builder": "crane", "slot": "assets/meshy/01-crane.glb",
                 "glb": "assets/meshy/01-crane.glb", "glbScale": 1.0, "glbYawDeg": 0 }

The loader (src/exhibitLoader.js → loadGlbSlot) will:
  - scale the model so its largest dimension = builder.glbTargetSize * glbScale,
  - centre it on the plinth (bottom rests on the plinth top), rotate by glbYawDeg,
  - override its materials with a matte plaster study material (set "glbKeepMaterials": true to keep the GLB's own),
  - hide the procedural stand-in and keep the "last piece" completion animation on top.
A missing file falls back to the procedural study with a console warning.

Suggested Meshy setting: Image to 3D · Meshy 6 Lite · untextured GLB download (free plan: 10 downloads / month).
If the final entry uses free-plan output, show the credit: "Sculptures generated with Meshy - CC BY 4.0 License".
