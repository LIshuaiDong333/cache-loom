'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Cache, decode, parseTrace} = require('./model.js');

test('decimal and hex input agree across delimiters', () => {
  assert.deepEqual(parseTrace('15, 0xF\n0000\t0Xffff'), [15, 15, 0, 65535]);
});

test('rejects malformed, empty, oversized or out-of-range traces', () => {
  for (const trace of ['  ', ', ,', '0x', '-1', '0x10000', '65536', '1e2', '1.4', 'ff', '0 '.repeat(257)]) {
    assert.throws(() => parseTrace(trace));
  }
  assert.equal(parseTrace('0 '.repeat(256)).length, 256);
});

test('decomposes an address into block, tag, set and byte offset', () => {
  assert.deepEqual(decode(0x2B, {sets: 4, bytes: 4}), {block: 10, tag: 2, set: 2, offset: 3});
});

test('the most recently touched line survives eviction, including tag zero', () => {
  const cache = new Cache({sets: 4, ways: 2, bytes: 4});
  const events = [0x00, 0x10, 0x01, 0x20, 0x10, 0x11].map(x => cache.read(x));
  assert.deepEqual(events.map(x => x.hit), [false, false, true, false, false, true]);
  assert.deepEqual(events.map(x => x.evicted), [null, null, null, 1, 0, null]);
  assert.equal(cache.hits, 2);
});

test('direct-mapped sets are independent', () => {
  const cache = new Cache({sets: 2, ways: 1, bytes: 8});
  const events = [0, 8, 16, 9].map(x => cache.read(x));
  assert.deepEqual(events.map(x => x.set), [0, 1, 0, 1]);
  assert.equal(events[2].evicted, 0);
  assert.equal(events[3].hit, true);
});

test('sequential reads fill one line at a time', () => {
  const cache = new Cache({sets: 4, ways: 4, bytes: 16});
  for (let i = 0; i < 32; i++) cache.read(i);
  assert.equal(cache.hits, 30);
  assert.equal(cache.history.length, 32);
});
