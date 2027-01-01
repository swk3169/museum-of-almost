// Registry of procedural sculptors. `exhibits.json → sculpture.builder` picks one.
// When a Meshy .glb is dropped into the slot, the builder's `placeholder` group is
// hidden and the GLB takes its place; its `fx` group (the last piece) still applies.
import { createCrane } from './crane.js';
import { createBridge } from './bridge.js';
import { createCandle } from './candle.js';
import { createVase } from './vase.js';
import { createLetter } from './letter.js';
import { createMountain } from './mountain.js';
import { createEmptyPlinth } from './plinthYours.js';

export const BUILDERS = {
  crane: createCrane,
  bridge: createBridge,
  candle: createCandle,
  vase: createVase,
  letter: createLetter,
  mountain: createMountain,
  empty: createEmptyPlinth,
};
