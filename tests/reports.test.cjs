const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

async function openLibrary() {
  const code = ['broker', 'activity', 'library'].map(name =>
    readFileSync(join(__dirname, '../app', name + '.js'), 'utf8')).join('\n');
  const {library, broker, activityStatement} = runInNewContext(code + '\n({library, broker, activityStatement})',
    {crypto, structuredClone, TextEncoder});
  broker.readPDF = async file => structuredClone(file);
  await library.open();
  return {library, activityStatement};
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
  const {library} = await openLibrary();
  const first = report('a', 'AAA', 'BBB', 'BBB'), second = report('b', 'BBB');
  await library.importPDF(first);
  await library.importPDF(second);
  await library.importPDF({...second, name: 'copy.pdf'});
  assert.equal(Object.keys(library.data.reports).length, 2);
  assert.equal(library.data.orders.length, 3);

  const {library: restored} = await openLibrary();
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
  const {library} = await openLibrary();
  const file = report('a', 'AAA');
  await library.importPDF(file);
  const backup = structuredClone(library.data);
  delete backup.reports;
  assert.throws(() => library.checkBackup(backup), /valid library\.json/);
  delete backup.orders[0].sources;
  await library.restore({text: () => JSON.stringify(backup)});
  await library.removePDF(file.id, 0);
  assert.equal(library.data.orders.length, 1);
});

test('activity imports wrapped trades and cash, sharing orders with confirmations', async () => {
  const {library, activityStatement} = await openLibrary();
  const lines = ['Activity Statement', 'January 1, 2025 - January 31, 2025', 'Account U123', 'Base Currency EUR'];
  const tables = new Map([
    ['NAV', ['Starting Value 0.00', 'Deposits & Withdrawals 100.00', 'Dividends 2.00', 'Interest -1.30',
      'Commissions -1.00', 'Ending Value 99.70']],
    ['Cash Report', ['Base Currency Summary', 'Deposits 100.00 100.00 0.00', 'Ending Cash 49.70']],
    ['Deposits & Withdrawals', ['EUR', '2025-01-02 Electronic Fund Transfer 100.00', 'Total 100.00']],
    ['Interest', ['USD', '2025-01-03 USD Debit Interest -2.00', '2025-01-03 USD Credit Interest 0.50', 'Total -1.50']],
    ['Dividends', ['USD', 'AAA(US1234567890) Cash Dividend', '2025-01-06 2.30', '(Ordinary Dividend)', 'Total 2.30']],
    ['Trades', ['Stocks', 'USD', '2025-01-02,', 'AAA 1 50.0000 50.0000 -50.00 -1.00 51.00 0.00 0.00 O',
      '10:00:00', 'Total AAA 1 -50.00 -1.00 51.00 0.00 0.00', 'Symbol Date/Time Quantity', 'Forex', 'USD']],
    ['Open Positions', ['Stocks', 'USD', 'AAA 1 1 51.00 51.00 52.00 52.00 1.00']]
  ]);
  const parsed = await activityStatement.parse(lines, tables, library.data.salt);
  const confirmation = report('a', 'AAA');
  confirmation.orders[0].acct = parsed.statement.acct;
  await library.importPDF(confirmation);
  const activity = {...report('b'), ...parsed};
  await library.importPDF(activity);
  assert.equal(library.data.orders.length, 1);
  assert.equal(parsed.statement.closes.AAA['2025-01-31'], 52);
  const summary = activityStatement.summarize([parsed.statement]);
  assert.equal(summary.gain, -30);
  assert.equal(summary.paid.get('USD'), -200);
  assert.equal(summary.received.get('USD'), 50);
  assert.equal(summary.nav.get('Interest'), -130);
  assert.equal(summary.entries[0].symbol, 'AAA');
  const {library: restored} = await openLibrary();
  await restored.restore({text: () => JSON.stringify(library.data)});
  await restored.removePDF(activity.id, 0);
  assert.equal(restored.data.orders.length, 1);
  assert.equal(activityStatement.periods(restored.data.reports).length, 0);
  tables.get('Trades')[5] = 'Total AAA 2 -50.00 -1.00 51.00 0.00 0.00';
  await assert.rejects(activityStatement.parse(lines, tables, library.data.salt), /quantities/);
});

test('only consecutive statements for the same account with matching balances combine', async () => {
  const {activityStatement} = await openLibrary();
  const entry = (from, to, start, end, acct = 'a') => ({statement: {
    acct, from, to, currency: 'EUR', entries: [], deposits: 100, withdrawals: 0, forex: null,
    nav: {'Starting Value': start, 'Ending Value': end, 'Deposits & Withdrawals': 100}
  }});
  const periods = activityStatement.periods({
    jan: entry('2025-01-01', '2025-01-31', 0, 110),
    feb: entry('2025-02-01', '2025-02-28', 110, 240),
    overlap: entry('2025-02-10', '2025-02-28', 150, 240),
    other: entry('2025-03-01', '2025-03-31', 240, 340, 'b'),
    mismatch: entry('2025-03-01', '2025-03-31', 250, 350),
    gap: entry('2025-04-02', '2025-04-30', 350, 450)
  });
  const combined = periods.filter(chain => chain.length > 1);
  assert.equal(combined.length, 1);
  assert.equal(activityStatement.summarize(combined[0]).gain, 40);
});

test('forex details backfill on duplicate import and only the final latent balance carries forward', async () => {
  const {library, activityStatement} = await openLibrary();
  const lines = ['Activity Statement', 'January 1, 2025 - January 31, 2025', 'Account U123', 'Base Currency EUR'];
  const tables = new Map([
    ['NAV', ['Starting Value 0.00', 'Ending Value 0.00']],
    ['Cash Report', ['Base Currency Summary']],
    ['Mark-to-Market Performance Summary', ['Total Forex 12.34']]
  ]);
  const parse = () => activityStatement.parse(lines, tables, library.data.salt);
  const old = {...report('a'), ...await parse()};
  await library.importPDF(old);
  assert.equal(activityStatement.summarize([old.statement]).realized, null);
  tables.set('Realized & Unrealized Performance Summary', [
    'Total Forex 0.00 10.00 -1.00 0.00 0.00 9.00 0.00 -2.50 0.00 0.00 -2.50 6.50'
  ]);
  await library.importPDF({...old, ...await parse()});
  const saved = library.data.reports[old.id].statement;
  const summary = activityStatement.summarize([saved, {...saved, forexDetails: {realized: 100, latent: 300}}]);
  assert.equal(summary.realized, 1000);
  assert.equal(summary.latent, 300);
  assert.equal(summary.forex, 2468);
  assert.equal(saved.forexDetails.latent, -250);
});
