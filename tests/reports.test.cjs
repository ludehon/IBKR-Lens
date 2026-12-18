const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

async function openLibrary() {
  const code = ['broker', 'library'].map(name =>
    readFileSync(join(__dirname, '../app', name + '.js'), 'utf8')).join('\n');
  const {library, broker} = runInNewContext(code + '\n({library, broker})', {crypto, structuredClone});
  broker.readPDF = async file => structuredClone(file);
  await library.open();
  return library;
}

function report(letter, ...symbols) {
  return {
    id: letter.repeat(64), name: letter + '.pdf', info: {},
    orders: symbols.map(s => ({
      s, acct: 'a'.repeat(24), currency: 'USD', date: '2025-01-02', time: '10:00:00',
      side: 'BUY', effect: 'Open', kind: 'MKT', q: '1', p: '50', value: '50', fee: '1'
    }))
  };
}

test('repeated executions and overlapping reports survive a backup round trip', async () => {
  const library = await openLibrary();
  const first = report('a', 'AAA', 'BBB', 'BBB'), second = report('b', 'BBB');
  await library.importPDF(first);
  await library.importPDF(second);
  await library.importPDF({...second, name: 'copy.pdf'});
  assert.equal(Object.keys(library.data.reports).length, 2);
  assert.equal(library.data.orders.length, 3);

  const restored = await openLibrary();
  await restored.restore({text: () => JSON.stringify(library.data)});
  assert.throws(() => restored.removePDF(first.id, 3), /counts changed/);
  assert.equal(restored.data.orders.length, 3);
  await restored.removePDF(first.id, 2);
  assert.deepEqual(Object.keys(restored.data.assets), ['BBB']);
  assert.equal(restored.data.orders.length, 1);
  await restored.removePDF(second.id, 1);
  assert.equal(restored.data.orders.length, 0);
  assert.equal(Object.keys(restored.data.reports).length, 0);
});

test('legacy orders survive removal and invalid report links are rejected', async () => {
  const library = await openLibrary();
  const file = report('a', 'AAA');
  await library.importPDF(file);
  const backup = structuredClone(library.data);
  delete backup.reports;
  assert.throws(() => library.checkBackup(backup), /valid TradeLens/);
  delete backup.orders[0].sources;
  await library.restore({text: () => JSON.stringify(backup)});
  await library.removePDF(file.id, 0);
  assert.equal(library.data.orders.length, 1);
});
