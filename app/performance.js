// Account gains use the statement currency. Benchmark closes use the quoted currency.
const accountPerformance = (() => {
  const transfers = 'Deposits & Withdrawals';
  const day = 86400000;
  const before = date => new Date(Date.parse(date) - day).toISOString().slice(0, 10);

  function account(chain, orders, assets, rate) {
    const {acct, currency, from, nav} = chain[0];
    const end = chain.at(-1).to;
    const points = [{date: before(from), trading: 0, reported: true}];
    const positions = new Map(), events = new Map();
    function event(date) {
      if (!events.has(date)) events.set(date, {trades: [], income: []});
      return events.get(date);
    }
    function execute(t) {
      const position = positions.get(t.s) || {quantity: '0'};
      position.quantity = broker.addAmounts(position.quantity, t.side === 'BUY' ? t.q : '-' + t.q);
      position.mark = Number(t.p);
      positions.set(t.s, position);
    }
    const symbols = new Set(), reports = new Set(chain.map(s => s.id));
    for (let i = orders.length - 1; i >= 0; i--) {
      const t = orders[i];
      if (t.acct !== acct || t.date > end) continue;
      if (t.date < from) {
        if (nav['Starting Value']) execute(t);
      } else if (!t.sources || t.sources.some(id => reports.has(id))) {
        event(t.date).trades.push(t);
        symbols.add(t.s);
      }
    }
    for (const [s, position] of positions) {
      if (!Number(position.quantity) || assets[s].expiry < from) positions.delete(s);
      else symbols.add(s);
    }
    for (const s of symbols) {
      const dates = Object.keys(assets[s].prices).sort();
      if (positions.has(s)) {
        const previous = dates.findLast(d => d < from);
        positions.get(s).mark = assets[s].prices[previous];
      }
      for (const date of dates) if (date >= from && date <= end) event(date);
    }
    for (const statement of chain) {
      for (const entry of statement.entries) {
        if (entry.type !== transfers) event(entry.date).income.push(entry);
      }
      event(statement.to).statement = statement;
    }

    function convert(value, unit, date) {
      return value * (rate(unit, currency, date) ?? NaN);
    }
    function holdings(date) {
      let total = 0, quoted = false;
      for (const [s, position] of positions) {
        const asset = assets[s];
        position.mark = asset.prices[date] ?? position.mark;
        if (!Number(position.quantity) || asset.expiry < date) continue;
        if (asset.prices[date]) quoted = true;
        const multiplier = asset.group === 'Options' ? asset.multiplier : 1;
        total += convert(Number(position.quantity) * position.mark * multiplier, asset.currency, date);
      }
      return {total, quoted};
    }

    // Treat trade proceeds and cash income as converted on the transaction date.
    // Rebase at every actual NAV so estimation errors never compound across reports.
    let gain = 0, cash = -holdings(before(from)).total;
    for (const date of Array.from(events.keys()).sort()) {
      const {trades, income, statement} = events.get(date);
      for (const t of trades) {
        execute(t);
        cash += convert((t.side === 'BUY' ? -t.value : +t.value) - t.fee, t.currency, date);
      }
      for (const entry of income) cash += convert(entry.cents / 100, entry.currency, date);
      const {total, quoted} = holdings(date);
      if (statement) {
        gain += activityStatement.summarize([statement]).gain;
        points.push({date, trading: gain / 100, reported: true});
        cash = gain / 100 - total;
      } else if (Number.isFinite(cash + total) && (trades.length || income.length || quoted)) {
        points.push({date, trading: cash + total});
      }
    }
    return points;
  }

  function withBenchmark(points, prices) {
    const opening = points[0].date, end = points.at(-1).date;
    const timeline = new Map(points.map(point => [point.date, point]));
    for (const [date, benchmarkPrice] of Object.entries(prices)) {
      if (date <= opening || date > end) continue;
      timeline.set(date, {...timeline.get(date), date, benchmarkPrice});
    }
    return Array.from(timeline.values()).sort((a,b) => a.date.localeCompare(b.date));
  }

  function comparisonRange(points, from, to, includeAccount) {
    const visible = points.filter(point => point.date >= from && point.date <= to);
    const firstClose = visible.findIndex(point => point.benchmarkPrice != null);
    if (firstClose < 0) {
      return {points: includeAccount ? visible.filter(point => point.trading != null) : [], account: includeAccount};
    }

    const aligned = visible.slice(firstClose);
    const start = aligned[0].date;
    const accountBaseline = includeAccount ? points.findLast(point => point.date <= start && point.trading != null) : null;
    if (!accountBaseline || !aligned.some(point => point.date > start && point.trading != null)) {
      return {points: aligned.filter(point => point.benchmarkPrice != null), benchmark: true, start};
    }

    // Keep the index return independent of account data gaps. An older account
    // valuation can estimate the baseline without looking ahead.
    const accountAsOf = accountBaseline.date < start ? accountBaseline.date : null;
    if (accountAsOf) {
      aligned[0] = {...aligned[0], trading: accountBaseline.trading, reported: false};
    }
    return {points: aligned, account: true, benchmark: true, start, accountAsOf};
  }

  function cashFlowVolume(entries, from, to, currency, rate) {
    const totals = new Map();
    for (const entry of entries) {
      const {date, cents} = entry;
      if (entry.type !== transfers || cents === 0 || date < from || date > to) continue;
      const exchange = rate(entry.currency, currency, date);
      if (!totals.has(date)) totals.set(date, {});
      const daily = totals.get(date);
      const key = cents > 0 ? 'deposits' : 'withdrawals';
      // An unavailable rate leaves only this side of the daily total incomplete.
      const total = daily[key];
      daily[key] = exchange == null || total === null ? null : (total ?? 0) + Math.abs(cents) / 100 * exchange;
    }
    return totals;
  }

  function groupCashFlows(flows, x, spacing) {
    const groups = [];
    for (const [date, daily] of flows) {
      const px = x(date);
      let group = groups.at(-1);
      // Measure from the first date so a long run of nearby transfers stays bounded.
      if (!group || px - group.px >= spacing) {
        group = {from: date, to: date, px, days: 0, totals: {}, incomplete: new Set()};
        groups.push(group);
      }
      group.to = date;
      group.days++;
      for (const [key, amount] of Object.entries(daily)) {
        if (amount === null) {
          group.incomplete.add(key);
          group.totals[key] ??= null;
        } else {
          group.totals[key] = (group.totals[key] ?? 0) + amount;
        }
      }
    }

    // Center each bar over its dates as far as the next bar allows.
    let next = Infinity;
    for (let i = groups.length - 1; i >= 0; i--) {
      const group = groups[i];
      group.px = Math.min((group.px + x(group.to)) / 2, next - spacing);
      next = group.px;
    }
    return groups;
  }

  function accountReturns(points, chain, rate) {
    const flows = chain.flatMap(s => s.entries).filter(e => e.type === transfers)
      .sort((a,b) => a.date.localeCompare(b.date));
    const closes = new Map(chain.map(s => [s.to, s.nav['Ending Value'] / 100]));
    let balance = chain[0].nav['Starting Value'] / 100, next = 0;
    return points.slice(1).map(({date, trading}, i) => {
      const start = points[i].date;
      // Deposits are available for the day. Same-day withdrawals leave at close.
      let withdrawal = 0;
      while (next < flows.length && flows[next].date <= date) {
        const e = flows[next++];
        const amount = e.cents / 100 * (rate(e.currency, chain[0].currency, e.date) ?? NaN);
        if (e.date === date && amount < 0) withdrawal += amount;
        else balance += amount;
      }
      const gain = trading - points[i].trading;
      const value = balance > 0 ? gain / balance : null;
      balance = closes.get(date) ?? (balance + gain + withdrawal);
      return {start, date, value};
    });
  }

  function riskStats(returns, from, to) {
    let count = 0, mean = 0, squares = 0, downsideSquares = 0, best = null, worst = null;
    let wealth = 1, peak = 1, drawdown = null, incomplete = false;
    for (const r of returns) {
      if (r.start < from || r.date > to) continue;
      if (!Number.isFinite(r.value) || r.value < -1) {
        if (drawdown !== null) incomplete = true;
        continue;
      }
      wealth *= 1 + r.value;
      peak = Math.max(peak, wealth);
      drawdown = Math.min(drawdown ?? 0, wealth / peak - 1);
      // Only count consecutive weekdays, including Friday to Monday.
      const weekday = new Date(r.date).getUTCDay();
      const days = (Date.parse(r.date) - Date.parse(r.start)) / day;
      if (!weekday || weekday === 6 || (days !== 1 && !(weekday === 1 && days <= 3))) continue;
      const delta = r.value - mean;
      mean += delta / ++count;
      squares += delta * (r.value - mean);
      if (r.value < 0) downsideSquares += r.value ** 2;
      if (!best || r.value > best.value) best = r;
      if (!worst || r.value < worst.value) worst = r;
    }
    const volatility = count > 1 ? Math.sqrt(squares / (count - 1)) : null;
    // Zero risk-free rate and target. Positive days contribute zero downside.
    const downside = count > 1 ? Math.sqrt(downsideSquares / count) : null;
    const sharpe = volatility > 0 ? Math.sqrt(252) * mean / volatility : null;
    const sortino = downside > 0 ? Math.sqrt(252) * mean / downside : null;
    return {count, volatility, sharpe, sortino, drawdown: incomplete ? null : drawdown, best, worst};
  }

  function compareRisk(returns, points, from, to) {
    const prices = new Map();
    for (const {date, benchmarkPrice} of points) {
      if (Number.isFinite(benchmarkPrice) && benchmarkPrice > 0) prices.set(date, benchmarkPrice);
    }
    const accountIntervals = [], benchmarkIntervals = [];
    let start = null, growth = 1;
    for (const r of returns) {
      if (r.start < from || r.date > to) continue;
      if (!Number.isFinite(r.value) || r.value < -1) {
        start = null;
        growth = 1;
        continue;
      }
      if (!start && prices.has(r.start)) start = r.start;
      if (!start) continue;
      // Compound across unmatched marks for drawdown. Never invent daily closes.
      if (!prices.has(r.date)) {
        growth *= 1 + r.value;
        continue;
      }
      const value = start === r.start ? r.value : growth * (1 + r.value) - 1;
      accountIntervals.push({start, date:r.date, value});
      benchmarkIntervals.push({start, date:r.date, value:prices.get(r.date) / prices.get(start) - 1});
      start = null;
      growth = 1;
    }
    if (!accountIntervals.length) return {account:riskStats(returns, from, to), benchmark:null};
    const account = riskStats(accountIntervals, from, to);
    const benchmark = riskStats(benchmarkIntervals, from, to);
    if (accountIntervals.some((r,i) => i && r.start !== accountIntervals[i-1].date)) {
      account.drawdown = benchmark.drawdown = null;
    }
    return {account, benchmark, start:accountIntervals[0].start, end:accountIntervals.at(-1).date};
  }

  return {account, withBenchmark, comparisonRange, cashFlowVolume, groupCashFlows, before, accountReturns, riskStats, compareRisk};
})();
