// Orders are newest first, as in broker.instrumentPositions. The index is quoted in USD.
function simulateHold(orders, assets, prices, today, usdRate) {
  const add = broker.addAmounts;
  const dates = Object.keys(prices).filter(d => d <= today).sort();
  const excluded = new Map(), positions = new Map(), days = new Map();
  let end = dates.at(-1), later = 0;
  if (!end) return {error: 'No index prices available. Try Refresh prices.'};

  // Check eligibility before replay so excluded sales cannot fund other buys.
  for (let i = orders.length - 1; i >= 0; i--) {
    const t = orders[i], {s, acct, date, side, q, value, fee} = t;
    if (date > end) { later++; continue; }
    if (excluded.has(s)) continue;
    if (!positions.has(s)) {
      const asset = assets[s], multiplier = asset.group === 'Options' ? asset.multiplier : 1;
      if (!multiplier) {
        excluded.set(s, 'Missing contract multiplier');
        continue;
      }
      positions.set(s, {asset, multiplier, accounts: new Map(), quantity: '0'});
    }
    const position = positions.get(s);
    position.last = date;
    const quantity = add(position.accounts.get(acct) || '0', side === 'BUY' ? q : '-' + q);
    position.accounts.set(acct, quantity);
    if (Number(quantity) < 0) excluded.set(s, 'Short position or missing buys');
    if (side === 'SELL' && Number(fee) > Number(value)) excluded.set(s, 'Sale fees exceed proceeds');
    if (!days.has(date)) days.set(date, []);
    days.get(date).push(t);
  }
  let lastTrade = '', lastMark = end;
  for (const [s, {accounts, last, asset}] of positions) {
    if (!excluded.has(s) && Array.from(accounts.values()).some(Number)) {
      const close = Object.keys(asset.prices).filter(d => d >= last && d <= end).sort().at(-1);
      if (!close || asset.expiry < end) excluded.set(s, 'Missing closing trade or price');
      else if (close < lastMark) lastMark = close;
    }
    if (excluded.has(s)) positions.delete(s);
    else if (last > lastTrade) lastTrade = last;
  }
  // Avoid extending a portfolio with stale marks through newer index history.
  // Keep the last trade in scope even when different exchanges close on different days.
  const common = dates.findLast(d => d <= lastMark);
  if (common >= lastTrade) end = common;
  const notes = {excluded, later, end, lastMark, limited: end < dates.at(-1)};
  if (!positions.size) return {...notes, error: 'No eligible trades to compare through the latest index close.'};

  // Replay trade days and valuation days in order. A holiday contribution
  // waits in cash until the next index close, without looking ahead.
  const balances = new Map(), points = [], purchases = [];
  let capital = 0, units = 0, pending = 0, pendingSince;
  const first = days.keys().next().value;
  const timeline = new Set([...dates.filter(d => d >= first && d <= end), ...days.keys()]);
  for (const position of positions.values()) {
    for (const d of Object.keys(position.asset.prices)) if (d >= first && d <= end) timeline.add(d);
  }
  for (const date of Array.from(timeline).sort()) {
    if (date > end) break;
    for (const {s, acct, currency, side, q, p, value, fee} of days.get(date) || []) {
      const position = positions.get(s);
      if (!position) continue;
      const buy = side === 'BUY';
      position.quantity = add(position.quantity, buy ? q : '-' + q);
      position.mark = Number(p);
      const key = acct + ':' + currency;
      if (!balances.has(key)) balances.set(key, {currency, cash: '0'});
      const account = balances.get(key);
      account.cash = add(account.cash, add(buy ? '-' + value : value, '-' + fee));
      if (Number(account.cash) < 0) {
        const rate = usdRate(currency, date);
        if (!rate) return {...notes, error: 'Missing USD rate for ' + currency + ' on ' + date + '.'};
        if (!pending) pendingSince = date;
        pending += -Number(account.cash) * rate;
        account.cash = '0';
      }
    }
    const values = new Map();
    for (const position of positions.values()) {
      const {asset, multiplier, quantity} = position;
      position.mark = asset.prices[date] ?? position.mark;
      if (!Number(quantity)) continue;
      const value = Number(quantity) * position.mark * multiplier;
      values.set(asset.currency, (values.get(asset.currency) || 0) + value);
    }
    if (!prices[date] || (!pending && !capital)) continue;
    if (pending) {
      if (Date.parse(date) - Date.parse(pendingSince) > 7 * 86400000) {
        return {...notes, error: 'Missing index prices near the contribution on ' + pendingSince + '.'};
      }
      const bought = pending / prices[date];
      purchases.push({date, amount: pending, price: prices[date], units: bought});
      units += bought;
      capital += pending;
      pending = 0;
    }
    for (const {currency, cash} of balances.values()) {
      values.set(currency, (values.get(currency) || 0) + Number(cash));
    }
    let value = 0;
    for (const [currency, amount] of values) {
      if (!amount) continue;
      const rate = usdRate(currency, date);
      if (!rate) return {...notes, error: 'Missing USD rate for ' + currency + ' on ' + date + '.'};
      value += amount * rate;
    }
    points.push({date, trading: value - capital, holding: units * prices[date] - capital});
  }
  if (!capital) return {...notes, error: 'No cash contributions to compare.'};
  return {...notes, points, capital, purchases, units};
}
