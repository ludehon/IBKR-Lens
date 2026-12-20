const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const code = ['broker', 'activity', 'performance'].map(name =>
  readFileSync(join(__dirname, '../app', name + '.js'), 'utf8')).join('\n');
const {account, withBenchmark, comparisonRange, cashFlowVolume, groupCashFlows, accountReturns, riskStats, compareRisk} = runInNewContext(code + '\naccountPerformance');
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

test('cash flow volume tallies gross daily deposits and withdrawals separately in the selected currency', () => {
  const entries = [
    flow(1,10000), flow(2,5000,'EUR'), flow(2,2000), flow(2,-1000), flow(2,-500,'EUR'),
    flow(3,1000,'USD','Dividends'), flow(4,-4000,'EUR'), flow(5,10000)
  ];
  const rate = (from,to,d) => from === to ? 1 : d === date(2) ? 2 : 3;
  const totals = cashFlowVolume(entries,date(2),date(4),'USD',rate);
  assert.deepEqual(Array.from(totals, ([date, daily]) => [date,{...daily}]), [
    [date(2),{deposits:120,withdrawals:20}], [date(4),{withdrawals:120}]
  ]);
});

test('an unavailable exchange rate only hides the affected side of a day’s cash flow', () => {
  const entries = [flow(2,1000),flow(2,-5000,'EUR'),flow(2,-2000),flow(3,-2000)];
  const rate = (from,to) => from === to ? 1 : null;
  const totals = cashFlowVolume(entries,date(2),date(3),'USD',rate);
  assert.deepEqual({...totals.get(date(2))},{deposits:10,withdrawals:null});
  assert.deepEqual({...totals.get(date(3))},{withdrawals:20});
});

test('cash transfer bars group nearby dates and separate as the date scale expands', () => {
  const flows = [
    [date(2),{deposits:50}],
    [date(3),{withdrawals:20}],
    [date(4),{deposits:100}],
    [date(5),{deposits:15}],
    [date(6),{withdrawals:30}]
  ];
  const x = pitch => day => (Number(day.slice(-2)) - 2) * pitch;
  const overview = groupCashFlows(flows,x(4),11);
  assert.deepEqual(Array.from(overview, ({from,to,days,totals}) => [from,to,days,{...totals}]), [
    [date(2),date(4),3,{deposits:150,withdrawals:20}],
    [date(5),date(6),2,{deposits:15,withdrawals:30}]
  ]);
  assert.ok(overview[1].px - overview[0].px >= 11);

  const zoomed = groupCashFlows(flows,x(15),15);
  assert.deepEqual(Array.from(zoomed, ({from,to,totals}) => [from,to,{...totals}]),
    flows.map(([day,totals]) => [day,day,totals]));
  assert.deepEqual(Array.from(zoomed, group => group.px), [0,15,30,45,60]);
});

test('grouped transfers retain available totals and identify amounts with missing exchange rates', () => {
  const entries = [flow(2,1000),flow(2,-5000,'EUR'),flow(3,2000,'EUR'),flow(4,3000)];
  const flows = cashFlowVolume(entries,date(2),date(4),'USD',(from,to)=>from===to?1:null);
  const [group] = groupCashFlows(flows, day=>Number(day.slice(-2)), 11);
  assert.deepEqual({...group.totals},{deposits:40,withdrawals:null});
  assert.deepEqual(Array.from(group.incomplete).sort(), ['deposits','withdrawals']);
});

test('risk returns adjust for dated transfers and use actual closing NAV at boundaries', () => {
  const chain = [
    statement(2,3,0,9900,10000,-2000,[flow(2,5000,'EUR'),flow(3,-2000)]),
    statement(4,6,9900,10890)
  ];
  const points = [1,2,3,6].map((n,i)=>({date:date(n),trading:[0,10,19,28.9][i]}));
  const returns = accountReturns(points,chain,c=>c==='EUR'?2:1);
  assert.equal(returns[0].value,0.1);
  assert.equal(returns[1].value,9/110);
  assert.ok(Math.abs(returns[2].value-0.1)<1e-12);
  const missing = accountReturns(points,chain,c=>c==='EUR'?null:1);
  assert.equal(missing[0].value,null);
  assert.equal(missing[2].value,returns[2].value);
});

test('risk stats include weekends before Monday, skip gaps and reset peaks for the range', () => {
  const returns = [[2,3,0.1],[3,6,-0.1],[6,8,-0.2]].map(([a,b,value])=>
    ({start:date(a),date:date(b),value}));
  const stats = riskStats(returns,date(2),date(8));
  assert.equal(stats.count,2);
  assert.ok(Math.abs(stats.volatility-Math.sqrt(0.02))<1e-12);
  assert.ok(Math.abs(stats.drawdown+0.28)<1e-12);
  assert.equal(stats.best.date,date(3));
  assert.equal(stats.worst.date,date(6));
  const sparse = riskStats(returns,date(6),date(8));
  assert.equal(sparse.count,0);
  assert.equal(sparse.best,null);
  assert.ok(Math.abs(sparse.drawdown+0.2)<1e-12);
  assert.equal(riskStats(returns,date(2),date(3)).volatility,null);
});

test('annualized ratios use sample volatility and downside across all observed days', () => {
  const returns = [0.03,-0.01,0.01].map((value,i)=>({start:date(6+i),date:date(7+i),value}));
  const stats = riskStats(returns,date(6),date(9));
  assert.ok(Math.abs(stats.sharpe-Math.sqrt(252)/2)<1e-12);
  assert.ok(Math.abs(stats.sortino-Math.sqrt(252*3))<1e-12);
  const single = riskStats(returns,date(7),date(8));
  assert.equal(single.sharpe,null);
  assert.equal(single.sortino,null);
  const steady = riskStats(returns.map(r=>({...r,value:0.01})),date(6),date(9));
  assert.equal(steady.sharpe,null);
  assert.equal(steady.sortino,null);
});

test('benchmark risk uses the same dates, range and annualization as account risk', () => {
  const returns = [0.4,0.02,-0.01,0.3].map((value,i)=>({start:date(6+i),date:date(7+i),value}));
  const points = [100,102,100.98,130].map((benchmarkPrice,i)=>({date:date(7+i),benchmarkPrice}));
  const result = compareRisk(returns,points,date(6),date(9));
  assert.equal(result.start,date(7));
  assert.equal(result.end,date(9));
  assert.equal(result.account.count,2);
  assert.equal(result.benchmark.count,2);
  for (const key of ['volatility','sharpe','sortino','drawdown']) {
    assert.ok(Math.abs(result.account[key]-result.benchmark[key])<1e-10,key);
  }
  assert.equal(result.benchmark.best.date,date(8));
  assert.equal(result.benchmark.worst.date,date(9));
  const fallback = compareRisk(returns,points,date(6),date(7));
  assert.equal(fallback.benchmark,null);
  assert.equal(fallback.account.best.value,0.4);
});

test('missing index closes preserve compounded drawdown without fabricating daily returns', () => {
  const returns = [-0.1,-0.2,0.04].map((value,i)=>({start:date(6+i),date:date(7+i),value}));
  const points = [100,null,80,81].map((benchmarkPrice,i)=>({date:date(6+i),benchmarkPrice}));
  const {account,benchmark} = compareRisk(returns,points,date(6),date(9));
  assert.equal(account.count,1);
  assert.equal(benchmark.count,1);
  assert.equal(benchmark.volatility,null);
  assert.ok(Math.abs(account.drawdown+0.28)<1e-12);
  assert.ok(Math.abs(benchmark.drawdown+0.2)<1e-12);
});
