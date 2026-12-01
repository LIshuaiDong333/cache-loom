# Cache Loom

An interactive, offline cache simulator. Follow a 16-bit byte address from its tag, set and offset bits into a cache line, then see which earlier access caused a hit or eviction.

[Live demo](https://lishuaidong333.github.io/cache-loom/) · [Project index](https://github.com/LIshuaiDong333)

![Cache Loom showing a cache miss on the sixth read, with two hits and four misses.](preview.png)

## Try a trace

Open `index.html` in a browser. The simulator uses plain HTML, CSS and JavaScript and works directly from disk.

1. Choose **One busy set** with the default 4 sets, 2 ways and 4-byte lines.
2. Step through `0x00 0x10 0x20`. All three addresses map to set 0. The third access replaces tag 0 because the set only holds two lines.
3. Switch to 4 ways and press **Play**. All three tags now fit. Compare the hit rate after the full trace.

Paste your own decimal or hex addresses, separated by spaces or commas. Changing the trace or cache configuration starts with an empty cache. **Reset** returns to the beginning and keeps your settings.

## Model

### Diagnose misses and compare designs

Choose **One busy set** and keep the default 32-byte cache. The nine reads produce three first-touch misses and six conflict misses. In the whole-trace comparison, the 4-way and fully associative arrangements keep all three blocks at the same total capacity. Switch between the row and column scans to compare the access orders of the same 8 × 8 byte matrix.

![At 32 bytes the conflict trace incurs nine misses with two ways and three misses with four ways.](analysis-preview.png)

The access log reports the number of distinct intervening blocks since the last access to that block. The first access has no reuse distance. For fully associative LRU, a distance below the line count is a hit. The engine maintains the latest position of each block in a Fenwick tree and computes the distance sequence in O(n log n) time. It uses the resulting histogram-equivalent sorted distances to compute the miss-ratio curve. The fixed-capacity mapping sweep simulates each legal set/way combination separately.

The three miss categories apply to observed misses in the selected cache. An unseen block gives a compulsory miss. A previously seen block that would still hit in a fully associative LRU cache of equal size gives a conflict miss. The remaining misses are capacity misses. The JSON download contains the configuration, input addresses, per-access classifications and both sweeps. All reported costs are counts of accesses. [Cornell cache model notes](https://www.csl.cornell.edu/courses/ece4750fa22/handouts/ece4750-T03-mem-concepts.pdf)

### Address mapping

Every access is a single-byte read. Each set fills empty ways in order, then evicts the least recently used line. A hit refreshes the line's recency. The upper limit is 256 reads per trace.

| Field | Calculation |
| --- | --- |
| Block | Integer part of address divided by bytes per line |
| Offset | Address modulo bytes per line |
| Set | Block modulo number of sets |
| Tag | Integer part of block divided by number of sets |

## Block relocation experiment

Choose **One busy set**, then move the block starting at 0x00 from set 0 to set 1 with the default 4 sets, 2 ways and 4-byte lines. Nine reads originally produce nine misses. The new layout produces three misses; all six reuses become hits. Try the original set to recover the baseline, or edit the trace to find a relocation that hurts. [Try block relocation](https://lishuaidong333.github.io/cache-loom/#block-relocation)

This project extension replays both layouts through the same LRU model. It assigns the lowest unused 16-bit block in the chosen set, preserving the byte offset on every reference. The read count, block identities and reuse distances are preserved under this one-to-one renaming. The panel reports every changed hit/miss decision in trace order.

## Verify

Run `node --test` with Node.js 18 or newer. Tests cover parsing, replacement, independent sets, reuse-distance classification and agreement of the miss-ratio curve with explicit fully associative simulations.
