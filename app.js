'use strict';

const {Cache, decode, parseTrace} = window.CacheLoom;
const byId = (id) => document.getElementById(id);
const hex = (value) => '0x' + value.toString(16).toUpperCase();
const examples = {
  local: '0x00 0x01 0x04 0x10 0x00 0x20 0x10 0x05 0x06 0x14',
  stride: '0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15',
  conflict: '0x00 0x10 0x20 0x00 0x10 0x20 0x00 0x10 0x20',
  rows: Array.from({length: 64}, (_, i) => i).join(' '),
  columns: Array.from({length: 64}, (_, i) => (i % 8) * 8 + Math.floor(i / 8)).join(' ')
};

let cache;
let addresses = [];
let timer = null;
let study = null;

function element(type, value, className) {
  const node = document.createElement(type);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function stopPlaying() {
  window.clearInterval(timer);
  timer = null;
  byId('play').textContent = 'Play';
}

function renderCache(last) {
  const head = element('tr');
  head.append(element('th', 'Set'));
  for (let way = 0; way < cache.config.ways; way++) head.append(element('th', 'Way ' + way));
  byId('cols').replaceChildren(head);
  const rows = cache.lines.map((lines, set) => {
    const row = element('tr');
    if (set === last?.set) row.className = 'selected';
    const label = element('th', String(set).padStart(2, '0'));
    label.scope = 'row';
    row.append(label);
    lines.forEach((line, way) => {
      const active = last?.set === set && last?.way === way;
      const cell = element('td', line ? 'Tag ' + hex(line.tag) : 'Empty', active ? 'active' : line ? '' : 'blank');
      row.append(cell);
    });
    return row;
  });
  byId('lines').replaceChildren(...rows);
}

function renderBits(last) {
  const address = last?.address ?? addresses[0];
  const fields = byId('bits');
  fields.replaceChildren();
  if (address === undefined) {
    byId('current').textContent = 'Awaiting a valid trace';
    return;
  }
  const {tag, set, offset} = decode(address, cache.config);
  const indexBits = Math.log2(cache.config.sets);
  const offsetBits = Math.log2(cache.config.bytes);
  byId('current').textContent = (last ? 'Last access' : 'First access preview') + ' · ' + hex(address);
  [
    ['Tag', tag, 16 - indexBits - offsetBits, '#daf18e'],
    ['Set', set, indexBits, '#abdcca'],
    ['Offset', offset, offsetBits, '#f3bca2']
  ].forEach(([label, value, width, color]) => {
    const part = element('div', undefined, 'field');
    part.style.setProperty('--field', color);
    part.append(element('strong', value.toString(2).padStart(width, '0')), element('span', label + ' · ' + width + (width === 1 ? ' bit' : ' bits')));
    fields.append(part);
  });
}

function render() {
  const count = cache.history.length;
  const last = cache.history[count - 1];
  byId('capacity').textContent = (cache.config.sets * cache.config.ways * cache.config.bytes) + ' B cache capacity · 16-bit addresses';
  byId('position').textContent = count + ' / ' + addresses.length;
  byId('progress').max = addresses.length || 1;
  byId('progress').value = count;
  byId('hits').textContent = cache.hits;
  byId('misses').textContent = count - cache.hits;
  byId('rate').textContent = count ? Math.round(100 * cache.hits / count) + '%' : '—';
  byId('step').disabled = count >= addresses.length || timer !== null;
  byId('play').disabled = count >= addresses.length;
  const verdict = byId('verdict');
  verdict.textContent = last ? (last.hit ? 'Hit' : 'Miss') : 'Ready';
  verdict.className = last ? (last.hit ? 'hit' : 'miss') : '';
  byId('explain').textContent = last
    ? 'Set ' + last.set + ', way ' + last.way + '. ' + (last.hit ? 'Tag ' + hex(last.tag) + ' was already resident.' : last.evicted !== null ? 'Replaced least recently used tag ' + hex(last.evicted) + ' with ' + hex(last.tag) + '.' : 'Loaded tag ' + hex(last.tag) + ' into an empty line.')
    : addresses.length ? 'Step once to look up ' + hex(addresses[0]) + ' in the empty cache.' : 'Enter a valid address trace to begin.';
  renderCache(last);
  renderBits(last);
  byId('log').hidden = !count;
  byId('empty').hidden = Boolean(count);
}

function reset() {
  stopPlaying();
  cache = new Cache({sets: Number(byId('sets').value), ways: Number(byId('ways').value), bytes: Number(byId('bytes').value)});
  let message = '';
  try {
    addresses = parseTrace(byId('trace').value);
  } catch (error) {
    addresses = [];
    message = error.message;
  }
  const errorNode = byId('error');
  errorNode.textContent = message;
  errorNode.hidden = !message;
  byId('trace').setAttribute('aria-invalid', String(Boolean(message)));
  byId('records').replaceChildren();
  study = addresses.length ? window.CacheStudy.analyzeTrace(addresses, cache.config) : null;
  renderStudy();
  configureMove();
  render();
}

function renderStudy() {
  byId('export').disabled = !study;
  byId('study-tables').hidden = !study;
  if (!study) {
    byId('classification').textContent = 'Enter a valid trace to compare organizations.';
    return;
  }
  const {counts, readCount} = study;
  byId('classification').textContent = readCount + ' reads · ' + counts.hit + ' hits · ' +
    counts.compulsory + ' compulsory misses · ' + counts.conflict + ' conflict misses · ' +
    counts.capacity + ' capacity misses';
  function row(label, misses, selected) {
    const tr = element('tr');
    if (selected) tr.className = 'current-config';
    const cell = element('th', label);
    cell.scope = 'row';
    const rate = misses / readCount;
    const bar = element('td', (rate * 100).toFixed(1) + '%', 'rate');
    bar.style.setProperty('--share', (rate * 100) + '%');
    tr.append(cell, element('td', misses), bar);
    return tr;
  }
  byId('organizations').replaceChildren(...study.organizations.map(o =>
    row(o.sets + ' × ' + o.ways, o.misses, o.ways === study.config.ways)));
  byId('curve').replaceChildren(...study.curve.map(c =>
    row(c.lines, c.misses, c.lines === study.config.sets * study.config.ways)));
}

function configureMove() {
  const source = byId('move-block'), target = byId('move-set');
  const previous = source.value, previousTarget = target.value;
  const blocks = study ? [...new Set(study.operations.map(op => op.block))] : [];
  source.replaceChildren(...blocks.map(block =>
    new Option(hex(block * cache.config.bytes) + ' · set ' + (block % cache.config.sets), String(block))));
  target.replaceChildren(...Array.from({length: cache.config.sets}, (_, set) => new Option(String(set), String(set))));
  source.disabled = target.disabled = !study;
  if (previous && blocks.includes(Number(previous))) source.value = previous;
  if (study) {
    target.value = previousTarget && Number(previousTarget) < cache.config.sets
      ? previousTarget : String((Number(source.value) + 1) % cache.config.sets);
  }
  renderMove();
}

function renderMove() {
  const summary = byId('move-summary'), changes = byId('move-flips');
  changes.textContent = '';
  if (!study) {
    summary.textContent = 'Enter a valid trace to move a block.';
    return;
  }
  const source = Number(byId('move-block').value);
  const replay = window.CacheStudy.relocateBlock(study, source, Number(byId('move-set').value));
  if (!replay) {
    summary.textContent = 'The trace uses every block in this set. Choose another destination.';
    return;
  }
  summary.textContent = 'Block base ' + hex(source * cache.config.bytes) + ' → ' +
    hex(replay.destination * cache.config.bytes) + ' · misses ' + replay.beforeMisses + ' → ' + replay.afterMisses + '.';
  const rescued = replay.flips.filter(f => f.after);
  const lost = replay.flips.filter(f => !f.after);
  const steps = list => list.map(f => f.step).join(', ') || 'none';
  changes.textContent = 'Miss → hit at steps: ' + steps(rescued) + '. Hit → miss at steps: ' + steps(lost) + '.';
}

for (const id of ['move-block', 'move-set']) byId(id).addEventListener('change', renderMove);

function advance() {
  if (cache.history.length >= addresses.length) return;
  const event = cache.read(addresses[cache.history.length]);
  const row = element('tr');
  const result = element('td');
  const analyzed = study.operations[event.step - 1];
  result.append(element('span', analyzed.outcome, event.hit ? 'tag hit' : 'tag miss'));
  row.append(...[event.step, hex(event.address), event.set, event.way].map(x => element('td', x)),
    result, element('td', event.evicted === null ? '—' : hex(event.evicted)),
    element('td', analyzed.reuseDistance ?? 'First access'));
  byId('records').prepend(row);
  if (cache.history.length === addresses.length) stopPlaying();
  render();
}

byId('step').addEventListener('click', advance);
byId('reset').addEventListener('click', reset);
byId('export').addEventListener('click', () => {
  if (!study) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(study, null, 2)], {type: 'application/json'}));
  const link = element('a');
  link.href = url;
  link.download = 'cache-loom-report.json';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
});
byId('play').addEventListener('click', () => {
  if (timer !== null) {
    stopPlaying();
    render();
  } else {
    timer = window.setInterval(advance, 800);
    byId('play').textContent = 'Pause';
    advance();
  }
});
byId('preset').addEventListener('change', () => {
  const sample = examples[byId('preset').value];
  if (sample) byId('trace').value = sample;
  else byId('trace').focus();
  reset();
});
byId('trace').addEventListener('input', () => {
  byId('preset').value = 'custom';
  reset();
});
for (const id of ['sets', 'ways', 'bytes']) byId(id).addEventListener('change', reset);
byId('trace').value = examples.local;
reset();
