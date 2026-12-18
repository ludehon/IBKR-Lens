const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const code = ['broker', 'hold'].map(name =>
  readFileSync(join(__dirname, '../app', name + '.js'), 'utf8')).join('\n');
const simulateHold = runInNewContext(code + '\nsimulateHold');
const day = n => '2025-01-0' + n;
const stock = (price, currency = 'USD') => ({currency, prices: {[day(6)]: price}});
function order(n, s, q, p, fee = 0, acct = 'a', currency = 'USD') {
  return {date: day(n), s, acct, currency, side: q < 0 ? 'SELL' : 'BUY',
    q: String(Math.abs(q)), p: String(p), fee: String(fee), value: String(Math.abs(q) * p)};
}

const index = {[day(2)]: 100, [day(3)]: 150, [day(4)]: 200, [day(6)]: 250};
const run = (orders, assets, prices = index, rate = () => 1) =>
  simulateHold(orders, assets, prices, day(6), rate);

test('the index gets the same cash once even when proceeds fund another instrument', () => {
  const result = run([
    order(4, 'BBB', 2, 50, 1),
    order(3, 'AAA', -10, 12, 1),
    order(2, 'AAA', 10, 10, 1)
  ], {AAA: stock(15), BBB: stock(60)});
  assert.equal(result.capital, 101);
  assert.equal(result.purchases.length, 1);
  assert.equal(result.units, 1.01);
  assert.equal(result.points.at(-1).holding, 151.5);
  assert.equal(result.points.at(-1).trading, 37); // $18 cash plus $120 in BBB, less $101.
});

test('a partly funded rebuy invests only the shortfall at the new index close', () => {
  const orders = [order(4,'A',10,10,2), order(3,'A',-5,10.4,1), order(2,'A',10,10,2)];
  const result = run(orders, {A: stock(20)});
  assert.equal(result.capital, 153);
  assert.equal(result.purchases[1].amount, 51);
  assert.equal(result.purchases[1].price, 200);
  assert.equal(result.points.at(-1).holding.toFixed(2), '165.75');
  assert.equal(result.points.at(-1).trading, 147);
});

test('separate account balances and convert contributions and valuations at daily rates', () => {
  const orders = [order(5,'C',1,5,0,'a','EUR'), order(4,'B',1,10,0,'b'),
    order(3,'A',-1,50), order(2,'A',1,20)];
  const assets = {A:stock(25), B:stock(10), C:stock(7,'EUR')};
  const result = run(orders, assets, index, (c,d) => c==='USD' ? 1 : d===day(5) ? 1.2 : 1.1);
  assert.equal(result.capital, 36);
  assert.equal(result.purchases[2].date, day(6)); // Index closed on day 5.
  assert.equal(result.purchases[2].amount, 6);
  assert.equal(result.points.at(-1).trading.toFixed(2), '31.70');
  assert.match(run(orders, assets, index, c=>c==='USD' ? 1 : null).error, /Missing USD rate for EUR/);
});

test('exclude short and unpriced open positions before allocating proceeds, keep closed positions', () => {
  const orders = [order(4,'A',1,20), order(3,'B',-1,30), order(3,'C',-1,12),
    order(2,'B',1,10), order(2,'D',1,6), order(2,'E',1,2)];
  const assets = {A: stock(23), B: {currency:'USD', prices:{}},
    C:stock(11), D:{...stock(9), group:'Options'}, E:{currency:'USD',prices:{[day(7)]:10}}};
  const result = run(orders, assets);
  assert.deepEqual([...result.excluded.keys()].sort(), ['C','D','E']);
  assert.equal(result.capital, 10);
  assert.equal(result.points.at(-1).trading, 23);
});

test('fractional shares reconcile, price gaps use executions, late trades and future closes stay out', () => {
  const orders = [order(7,'A',1,10), order(4,'A',-.3,20), order(3,'A',.2,10), order(2,'A',.1,10)];
  const assets = {A:{currency:'USD', prices:{[day(1)]:100, [day(3)]:15, [day(6)]:30, [day(7)]:40}}};
  const result = run(orders, assets, {...index, [day(7)]:500});
  assert.equal(result.later, 1);
  assert.equal(result.capital, 3);
  assert.deepEqual(Array.from(result.points, p=>p.trading), [0,1.5,3,3]);
  assert.equal(result.points.at(-1).holding.toFixed(2), '2.83');
});

test('contract prices apply the multiplier and same-day purchases combine', () => {
  const orders = [order(2,'A',1,50), {...order(2,'OPT',2,3,2),value:'600'}];
  const assets = {A:stock(50), OPT:{...stock(5),group:'Options',multiplier:100,expiry:day(8)}};
  const result = run(orders, assets);
  assert.equal(result.purchases.length, 1);
  assert.equal(result.capital, 652);
  assert.equal(result.points.at(-1).trading, 398);
  assert.match(run(orders, assets, {}).error, /No index prices/);
});

test('stop both series at the last available open-position valuation', () => {
  const result = run([order(2,'A',1,20)], {A:{currency:'USD',prices:{[day(4)]:25}}});
  assert.equal(result.end, day(4));
  assert.equal(result.points.at(-1).holding, 20);
  assert.equal(result.points.at(-1).trading, 5);
});
