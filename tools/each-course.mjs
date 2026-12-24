// A check that imports this runs once for every circuit, one after the other,
// or only for the one named:  node tools/check-track.mjs straight
import { spawnSync } from 'node:child_process';
import { COURSES } from '../src/ride-courses.js';
import { Track } from '../src/ride-physics.js';

const [, script, only] = process.argv;
if (!only) {
  let bad = 0;
  for (const id of Object.keys(COURSES)) {
    console.log(`==== ${id}`);
    bad += spawnSync(process.execPath, [script, id], { stdio: 'inherit' }).status ? 1 : 0;
  }
  process.exit(bad ? 1 : 0);
}
export const course = COURSES[only];
if (!course) throw new Error(`no circuit called ${only}`);
export const track = new Track(course);
