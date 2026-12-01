# Cache Loom

An interactive, offline cache simulator. Follow a 16-bit byte address from its tag, set and offset bits into a cache line, then see which earlier access caused a hit or eviction.

[Live demo](https://lishuaidong333.github.io/cache-loom/)

![Cache Loom showing a cache miss on the sixth read, with two hits and four misses.](preview.png)

## Try a trace

Open `index.html` in a browser. The simulator uses plain HTML, CSS and JavaScript and works directly from disk.

1. Choose **One busy set** with the default 4 sets, 2 ways and 4-byte lines.
2. Step through `0x00 0x10 0x20`. All three addresses map to set 0. The third access replaces tag 0 because the set only holds two lines.
3. Switch to 4 ways and press **Play**. All three tags now fit. Compare the hit rate after the full trace.

Paste your own decimal or hex addresses, separated by spaces or commas. Changing the trace or cache configuration starts with an empty cache. **Reset** returns to the beginning and keeps your settings.

## Model

Every access is a single-byte read. Each set fills empty ways in order, then evicts the least recently used line. A hit refreshes the line's recency. The upper limit is 256 reads per trace.

| Field | Calculation |
| --- | --- |
| Block | Integer part of address divided by bytes per line |
| Offset | Address modulo bytes per line |
| Set | Block modulo number of sets |
| Tag | Integer part of block divided by number of sets |

## Verify

Run `node --test model.test.js` with Node.js 18 or newer to check parsing, bit partitioning, spatial locality and replacement.
