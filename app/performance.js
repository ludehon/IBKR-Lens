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

  return {account, withBenchmark, comparisonRange, before};
})();
