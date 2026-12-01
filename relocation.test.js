const test = require('node:test');
const assert = require('node:assert/strict');
const {analyzeTrace, relocateBlock} = require('./analysis.js');

test('relocating one block eliminates the busy-set thrash and preserves the baseline', () => {
  const study = analyzeTrace([0,16,32,1,17,33,2,18,34], {sets:4, ways:2, bytes:4});
  const result = relocateBlock(study,0,1);
  assert.deepEqual([result.destination,result.beforeMisses,result.afterMisses],[1,9,3]);
  assert.deepEqual(result.flips.map(f=>f.step),[4,5,6,7,8,9]);
  assert.equal(study.counts.hit,0);
  assert.deepEqual(relocateBlock(study,0,0).flips,[]);
});

test('destination never aliases an existing block, and can increase misses', () => {
  const study = analyzeTrace([0,4,0,4],{sets:2,ways:1,bytes:4});
  const result = relocateBlock(study,0,1);
  assert.equal(result.destination,3);
  assert.deepEqual([result.beforeMisses,result.afterMisses],[2,4]);
  assert.ok(result.flips.every(f=>!f.after));
  const full = analyzeTrace([0,32768],{sets:2,ways:1,bytes:32768});
  assert.equal(relocateBlock(full,0,1),null);
});
