'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {analyzeTrace} = require('./analysis.js');
const {Cache} = require('./model.js');

test('a block shares reuse history across its byte offsets', () => {
  const r = analyzeTrace([0, 1, 4, 3], {sets: 2, ways: 1, bytes: 4});
  assert.deepEqual(r.operations.map(x => x.reuseDistance), [null, 0, null, 1]);
  assert.deepEqual(r.counts, {hit: 2, compulsory: 2, capacity: 0, conflict: 0});
});
test('a direct-map collision and working-set overflow give distinct causes', () => {
  const config = {sets: 2, ways: 1, bytes: 1};
  assert.equal(analyzeTrace([0, 2, 0], config).operations.at(-1).outcome, 'conflict');
  assert.equal(analyzeTrace([0, 1, 2, 0], config).operations.at(-1).outcome, 'capacity');
  assert.equal(analyzeTrace([0, 1, 3, 0], config).operations.at(-1).outcome, 'hit');
});
test('distance, miss-ratio curve and mapping sweeps agree with independent LRU oracles', () => {
  let seed = 17;
  const trace = Array.from({length: 150}, () => (seed = (seed * 16807) % 2147483647) % 96);
  const study = analyzeTrace(trace, {sets: 4, ways: 2, bytes: 4});
  const stack = [];
  for (const event of study.operations) {
    const rank = stack.indexOf(event.block);
    assert.equal(event.reuseDistance, rank < 0 ? null : rank);
    if (rank >= 0) stack.splice(rank, 1);
    stack.unshift(event.block);
  }
  for (const {lines, misses} of study.curve) {
    const cache = new Cache({sets: 1, ways: lines, bytes: 4});
    trace.forEach(a => cache.read(a));
    assert.equal(misses, trace.length - cache.hits);
  }
  for (const row of study.organizations) assert.equal(row.sets * row.ways, 8);
  assert.equal(study.organizations.find(row => row.ways === 2).misses, trace.length - study.counts.hit);
});
test('input validation and first-touch compulsory misses', () => {
  const config = {sets: 4, ways: 2, bytes: 4};
  assert.throws(() => analyzeTrace([], config));
  assert.throws(() => analyzeTrace([65536], config));
  assert.throws(() => analyzeTrace([8], {...config, ways: 3}));
  assert.deepEqual(analyzeTrace([8], config).curve.map(r => r.misses), [1, 1, 1, 1]);
});
