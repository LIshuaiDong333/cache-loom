(function (root) {
  'use strict';
  const {Cache} = typeof module === 'object' ? require('./model.js') : root.CacheLoom;

  // One live marker per distinct block, at the position of its most recent access.
  // A Fenwick prefix sum gives the number of markers at or before an old access.
  function reuseDistances(addresses, lineBytes) {
    const sums = new Uint32Array(addresses.length + 1);
    const last = new Map();
    function mark(position, delta) {
      for (let i = position; i < sums.length; i += i & -i) sums[i] += delta;
    }
    function prefix(position) {
      let count = 0;
      for (let i = position; i > 0; i -= i & -i) count += sums[i];
      return count;
    }
    return addresses.map((address, index) => {
      const block = Math.floor(address / lineBytes);
      const previous = last.get(block);
      const distance = previous === undefined ? null : last.size - prefix(previous);
      if (previous !== undefined) mark(previous, -1);
      mark(index + 1, 1);
      last.set(block, index + 1);
      return distance;
    });
  }

  function analyzeTrace(addresses, config) {
    const {sets, ways, bytes} = config;
    for (const size of [sets, ways, bytes]) {
      if (!Number.isSafeInteger(size) || size < 1 || size > 65536 || (size & (size - 1)) !== 0) {
        throw new RangeError('Sets, ways and line size must be positive powers of two.');
      }
    }
    const lines = sets * ways;
    if (lines * bytes > 65536) throw new RangeError('Capacity exceeds the 16-bit address space.');
    if (!Array.isArray(addresses) || !addresses.length || addresses.length > 65536 ||
        !addresses.every(a => Number.isInteger(a) && a >= 0 && a <= 65535)) {
      throw new RangeError('Use between 1 and 65,536 unsigned 16-bit addresses.');
    }
    const cache = new Cache(config);
    const distances = reuseDistances(addresses, bytes);
    const counts = {hit: 0, compulsory: 0, capacity: 0, conflict: 0};
    const operations = addresses.map((address, index) => {
      const access = cache.read(address);
      const reuseDistance = distances[index];
      let outcome = 'hit';
      if (!access.hit) {
        if (reuseDistance === null) outcome = 'compulsory';
        else outcome = reuseDistance < lines ? 'conflict' : 'capacity';
      }
      counts[outcome]++;
      return {...access, reuseDistance, outcome};
    });
    const sorted = distances.filter(d => d !== null).sort((a, b) => a - b);
    const curve = [];
    let hits = 0;
    const limit = Math.max(lines, new Set(addresses.map(a => Math.floor(a / bytes))).size);
    for (let capacity = 1; capacity < limit * 2; capacity *= 2) {
      while (hits < sorted.length && sorted[hits] < capacity) hits++;
      curve.push({lines: capacity, misses: addresses.length - hits});
      if (capacity >= limit) break;
    }
    const organizations = [];
    for (let associativity = 1; associativity <= lines; associativity *= 2) {
      const candidate = new Cache({sets: lines / associativity, ways: associativity, bytes});
      addresses.forEach(a => candidate.read(a));
      organizations.push({sets: lines / associativity, ways: associativity, misses: addresses.length - candidate.hits});
    }
    return {config: {...config}, readCount: addresses.length, counts, organizations, curve, operations};
  }
  function relocateBlock(study, block, targetSet) {
    const {config, operations} = study;
    if (!Number.isInteger(targetSet) || targetSet < 0 || targetSet >= config.sets) {
      throw new RangeError('Choose a valid destination set.');
    }
    const occupied = new Set(operations.map(op => op.block));
    if (!occupied.has(block)) throw new RangeError('Choose a block from the trace.');
    let destination = block;
    if (block % config.sets !== targetSet) {
      destination = targetSet;
      while (occupied.has(destination)) destination += config.sets;
      if (destination * config.bytes >= 65536) return null;
    }
    const replay = new Cache(config);
    const flips = [];
    for (const op of operations) {
      const address = op.block === block ? destination * config.bytes + op.offset : op.address;
      const after = replay.read(address);
      if (after.hit !== op.hit) flips.push({step: op.step, before: op.hit, after: after.hit});
    }
    return {destination, beforeMisses: operations.length - study.counts.hit,
      afterMisses: operations.length - replay.hits, flips};
  }

  const api = {analyzeTrace, relocateBlock};
  if (typeof module === 'object') module.exports = api;
  else root.CacheStudy = api;
})(globalThis);
