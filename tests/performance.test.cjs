const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const code = ['broker', 'activity', 'performance'].map(name =>
  readFileSync(join(__dirname, '../app', name + '.js'), 'utf8')).join('\n');
const {account, withBenchmark, comparisonRange} = runInNewContext(code + '\naccountPerformance');
const date = n => '2025-01-' + String(n).padStart(2, '0');
const usd = () => 1;
const flow = (n, cents, currency = 'USD', type = 'Deposits & Withdrawals') =>
  ({date: date(n), type, cents, currency});
function statement(from, to, start, end, deposits = 0, withdrawals = 0, entries = []) {
  return {acct:'a', currency:'USD', from:date(from), to:date(to), deposits, withdrawals, entries,
    nav:{'Starting Value':start, 'Ending Value':end, 'Deposits & Withdrawals':deposits + withdrawals}};
}
function order(n, acct = 'a') {
  return {s:'A', acct, currency:'USD', date:date(n), side:'BUY', q:'2', p:'50', value:'100', fee:'1'};
}
const assets = {A:{currency:'USD', prices:{[date(1)]:50, [date(2)]:51, [date(3)]:53, [date(4)]:55, [date(5)]:56}}};

test('daily estimates exclude transfers and other accounts and reset to exact statement gains', () => {
  const chain = [
    statement(2, 3, 0, 10550, 10000, 0, [flow(2,10000)]),
    statement(4, 5, 10550, 9600, 0, -2000, [flow(4,-2000), flow(4,200,'USD','Dividends')])
  ];
  chain[0].id = 'jan';
  const orders = [order(6),order(3,'b'),{...order(2),sources:['overlap']},
    {...order(2),sources:['jan','confirmation']},order(1)];
  const points = account(chain, orders, assets, usd);
  assert.deepEqual(Array.from(points, p=>p.trading), [0,1,5.5,11.5,16]);
  assert.deepEqual(Array.from(points.filter(p=>p.reported), p=>p.date), [date(1),date(3),date(5)]);
});

test('open holdings start at the prior close and missing prices leave statement totals intact', () => {
  const chain = [statement(3,5,12000,12900)];
  const points = account(chain,[order(1)],assets,usd);
  assert.deepEqual(Array.from(points,p=>p.trading),[0,4,8,9]);
  const sparse = account(chain,[order(1)],{A:{currency:'USD',prices:{[date(3)]:51}}},usd);
  assert.deepEqual(Array.from(sparse,p=>p.trading),[0,9]);
});

test('benchmark closes stay in their quoted currency and use only the statement dates', () => {
  const chain = [{...statement(2,5,10000,17000,10000,-5000,[flow(3,10000),flow(5,-5000)]),currency:'EUR'}];
  const points = account(chain,[],{},usd);
  const prices = {[date(1)]:100,[date(2)]:125,[date(4)]:112.5,[date(5)]:100,[date(6)]:150};
  const merged = withBenchmark(points,prices);
  assert.deepEqual(Array.from(merged,p=>[p.date,p.trading,p.benchmarkPrice]),[
    [date(1),0,undefined],[date(2),undefined,125],[date(4),undefined,112.5],[date(5),20,100]
  ]);
  assert.deepEqual(Array.from(points,p=>p.benchmarkPrice),[undefined,undefined]);
  assert.deepEqual(withBenchmark(points,{}),points);
});

test('missing October account marks do not change the Nasdaq-100 baseline', () => {
  const opening = {date:'2025-10-15', trading:0, reported:true};
  const points = [opening,
    {date:'2025-10-16', benchmarkPrice:24657.24},
    {date:'2025-10-31', trading:4, benchmarkPrice:25858.13},
    {date:'2026-12-18', trading:12, benchmarkPrice:27826.76}
  ];
  const wide = comparisonRange(points,'2025-10-15','2026-12-18',true);
  assert.equal(wide.start,'2025-10-16');
  assert.equal(wide.accountAsOf,'2025-10-15');
  assert.equal(wide.points[0].trading,0);
  assert.equal(wide.points[0].reported,false);
  assert.equal((100*(wide.points.at(-1).benchmarkPrice/wide.points[0].benchmarkPrice-1)).toFixed(2),'12.85');
  assert.equal(points[1].trading,undefined);
  const narrow = comparisonRange(points,'2025-10-31','2026-12-18',true);
  assert.equal(narrow.start,'2025-10-31');
  assert.equal(narrow.accountAsOf,null);
  assert.equal(narrow.points[0].trading,4);
  assert.equal((100*(narrow.points.at(-1).benchmarkPrice/narrow.points[0].benchmarkPrice-1)).toFixed(2),'7.61');
});

test('benchmark keeps its range when there is no usable account baseline', () => {
  const points = [
    {date:date(1), benchmarkPrice:100},
    {date:date(2), trading:0},
    {date:date(3), trading:12, benchmarkPrice:110}
  ];
  const result = comparisonRange(points,date(1),date(3),true);
  assert.equal(result.account,undefined);
  assert.equal(result.benchmark,true);
  assert.equal(result.start,date(1));
  assert.deepEqual(Array.from(result.points),[points[0],points[2]]);
});
