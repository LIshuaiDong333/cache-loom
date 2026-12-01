(function (root) {
  'use strict';

  function parseTrace(input) {
    const tokens = input.trim().split(/[\s,]+/).filter(Boolean);
    if (!tokens.length) throw new Error('Enter at least one address.');
    if (tokens.length > 256) throw new Error('Use up to 256 addresses per trace.');
    return tokens.map((token) => {
      if (!/^(?:0x[\da-f]+|\d+)$/i.test(token)) {
        throw new Error('Invalid address “' + token + '”. Use decimal or 0x-prefixed hexadecimal.');
      }
      const address = Number(token);
      if (address > 65535) throw new Error('Address “' + token + '” exceeds 16 bits (0xFFFF).');
      return address;
    });
  }

  function decode(address, config) {
    const block = Math.floor(address / config.bytes);
    return {block, tag: Math.floor(block / config.sets), set: block % config.sets, offset: address % config.bytes};
  }

  class Cache {
    constructor(config) {
      this.config = {...config};
      this.lines = Array.from({length: config.sets}, () => Array(config.ways).fill(null));
      this.history = [];
      this.hits = 0;
    }

    read(address) {
      const fields = decode(address, this.config);
      const lines = this.lines[fields.set];
      let way = lines.findIndex((line) => line && line.tag === fields.tag);
      const hit = way >= 0;
      const step = this.history.length + 1;
      let evicted = null;
      if (hit) {
        this.hits += 1;
      } else {
        way = lines.indexOf(null);
        if (way === -1) {
          way = lines.reduce((oldest, line, index) => line.used < lines[oldest].used ? index : oldest, 0);
          evicted = lines[way].tag;
        }
      }
      lines[way] = {tag: fields.tag, used: step};
      const event = {step, address, ...fields, way, hit, evicted};
      this.history.push(event);
      return event;
    }
  }

  const api = {Cache, decode, parseTrace};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CacheLoom = api;
})(globalThis);
