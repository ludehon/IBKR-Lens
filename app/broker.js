// English IBKR reports. Keep order amounts as decimals.
const broker = (() => {
  function amount(value) {
    if (!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(value) ||
        value.length > 80 || !Number.isFinite(Number(value.replaceAll(',', '')))) {
      throw Error('Unrecognized number format. Use a standard English IBKR report.');
    }
    return value.replaceAll(',', '').replace(/^\+/, '').replace(/^(-?)0+(?=\d)/, '$1');
  }

  const absolute = value => value.replace(/^-/, '');
  const normalized = value => value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value;

  // Align decimal places before addition so fractional shares reconcile exactly.
  function add(left, right) {
    const places = Math.max(...[left, right].map(v => v.split('.')[1]?.length || 0));
    function units(value) {
      const [whole, fraction = ''] = value.split('.');
      return BigInt(whole + fraction.padEnd(places, '0'));
    }
    const sum = units(left) + units(right);
    if (!places) return String(sum);
    const digits = absolute(String(sum)).padStart(places + 1, '0');
    return (sum < 0 ? '-' : '') + digits.slice(0, -places) + '.' + digits.slice(-places);
  }

  function validDate(date) {
    return /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0, 10) === date;
  }

  function contract(description) {
    const match = /^([A-Z0-9.-]{1,12}) (\d{1,2})([A-Z]{3})(\d\d) (\d+(?:\.\d+)?) ([CP])$/.exec(description);
    if (!match) throw Error('Unsupported option description.');
    const [, root, d, month, year, price, right] = match;
    const day = d.padStart(2, '0');
    const monthIndex = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ').indexOf(month);
    const mm = String(monthIndex + 1).padStart(2, '0');
    const expiry = '20' + year + '-' + mm + '-' + day;
    if (!validDate(expiry)) throw Error('Invalid option expiration date.');
    const strike = normalized(amount(price));
    const [whole, fraction = ''] = strike.split('.');
    if (fraction.length > 3 || whole.length > 5) throw Error('Unsupported strike precision.');
    const code = year + mm + day + right + whole.padStart(5, '0') + fraction.padEnd(3, '0');
    return {
      key: [root, day + month + year, strike, right].join(' '),
      alias: root + ' ' + code,
      meta: {group: 'Options', root, expiry, strike: Number(strike), right, code: root + code}
    };
  }

  function instrumentInfo(line, info) {
    const option = /^([A-Z0-9.-]+) (\d{6}[CP]\d{8}) .+? \d+ \S+ (\S+) (\d+(?:\.\d+)?) (\d{4}-\d{2}-\d{2}) /.exec(line);
    if (option) {
      const [, root, code, exchange, multiplier, expiry] = option;
      for (const item of Object.values(info)) {
        if (item.code !== root + code) continue;
        if (item.expiry !== expiry) throw Error('Inconsistent option expiration dates.');
        Object.assign(item, {multiplier: Number(multiplier), exchange});
      }
      return;
    }
    const stock = /^([A-Z0-9][A-Z0-9. -]{0,14}?) (.+?) \d{3,} ([A-Z]{2}[A-Z0-9]{10}) \S+ (\S+) 1 (\S+)/.exec(line);
    if (stock) {
      const [, symbol, name, isin, exchange, kind] = stock;
      info[symbol] = {name: name.slice(0, 85), isin, exchange, group: ['ETF','ETP','ETN'].includes(kind) ? 'ETFs' : 'Stocks'};
    }
  }

  async function accountId(salt, account) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + account));
    return Array.from(new Uint8Array(hash, 0, 12), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  const stockSymbol = /^[A-Z0-9][A-Z0-9. -]{0,18}$/;
  const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
  async function parse(lines, salt) {
    if (!lines.slice(0, 30).some(line => line.includes('Trade Confirmation Report'))) {
      throw Error('Choose an English IBKR Activity Statement or Trade Confirmation Report with selectable text.');
    }
    const orders = [], info = {}, totals = new Map(), summed = new Map(), accounts = new Map();
    let table = false, section = '', currency;
    for (const line of lines) {
      if (line === 'Financial Instrument Information') section = 'info';
      if (section === 'info') {
        instrumentInfo(line, info);
        continue;
      }
      if (line === 'Trades') {
        table = true;
        continue;
      }
      if (!table) continue;
      if (['Stocks','Equity and Index Options','Equity Options','Index Options','Stock Options'].includes(line)) {
        section = line === 'Stocks' ? 'stocks' : 'options';
        currency = null;
        continue;
      }
      if (['Forex','Bonds','Futures','Mutual Funds','Warrants','CFDs','Metals','Cryptocurrencies','Rights'].includes(line) || line.endsWith('Options')) {
        section = '';
        continue;
      }
      if (!section) continue;
      if (/^[A-Z]{3}$/.test(line)) {
        currency = line;
        continue;
      }
      const total = /^Total (.+?) \((Bought|Sold)\) (\S+)/.exec(line);
      if (total) {
        const [, symbol, direction, qty] = total;
        totals.set([symbol, currency, direction === 'Bought' ? 'BUY' : 'SELL'].join('|'), absolute(amount(qty)));
        continue;
      }
      if (!/\b(BUY|SELL)\b/.test(line) || line.startsWith('Total ')) continue;
      const row = /^([A-Za-z0-9.-]+) (.+?) (\d{4}-\d\d-\d\d),? (\d\d:\d\d:\d\d) (?:\d{4}-\d\d-\d\d|-) (\S+) (BUY|SELL) (.+)$/.exec(line);
      if (!row || !currency) throw Error('Unrecognized order row. The report was skipped to avoid incomplete trades.');
      const [, account, description, date, time, venue, side, tail] = row;
      if (venue !== '-') continue; // Fills are included in the parent order.
      let s = description, alias = description;
      if (section === 'options') {
        const option = contract(description);
        s = option.key;
        alias = option.alias;
        info[s] = option.meta;
      } else if (!stockSymbol.test(s)) throw Error('Unsupported stock symbol.');
      const parts = tail.split(' ');
      if (parts.length < 5) throw Error('Incomplete trade amounts.');
      const [qty, p, gross, cost, fee] = parts.slice(0, 5).map(amount);
      const year = Number(date.slice(0, 4));
      if (!validDate(date) || !timePattern.test(time) || year < 1980 || year > new Date().getFullYear() + 1 ||
          Number(qty) === 0 || p <= 0 || (side === 'BUY') !== (qty > 0)) {
        throw Error('Check trade dates, order sides and prices in this report.');
      }
      if (!accounts.has(account)) accounts.set(account, await accountId(salt, account));
      const q = absolute(qty);
      const codes = parts.at(-1).split(';');
      const kind = /^[A-Z0-9]+$/.test(parts[5] || '') ? parts[5] : 'OTHER';
      orders.push({acct: accounts.get(account), s, date, time, side, q, p, value: absolute(gross),
        fee: absolute(add(cost, fee)), kind, currency, effect: codes.includes('O') ? 'Open' : codes.includes('C') ? 'Close' : ''});
      const key = [alias, currency, side].join('|');
      summed.set(key, add(summed.get(key) || '0', q));
    }
    if (!orders.length) throw Error('No stock, ETF or option order summaries found. Include Trades with order totals.');
    if (totals.size && (totals.size !== summed.size || [...totals].some(([key, qty]) =>
      !summed.has(key) || normalized(summed.get(key)) !== normalized(qty)))) {
      throw Error('Share quantities did not match IBKR totals. This report was skipped.');
    }
    return {orders, info};
  }

  const suffix = {IBIS2:'.DE', IBIS:'.DE', GETTEX2:'.DE', XETRA:'.DE', AEB:'.AS', SBF:'.PA',
    'BVME.ETF':'.MI', BVME:'.MI', EBS:'.SW', LSEETF:'.L', LSE:'.L', TSE:'.TO', SEHK:'.HK',
    ASX:'.AX', TSEJ:'.T', BM:'.MC', FWB:'.F', EBR:'.BR'};
  function instrument(s, currency, meta) {
    let root = s.replace(/[ .]/g, '-');
    const post = Object.hasOwn(suffix, meta.exchange) ? suffix[meta.exchange] : currency === 'USD' ? '' : null;
    if (post === '.HK') root = root.padStart(4, '0');
    let symbol = post === null ? '' : root + post;
    if (meta.group === 'Options') symbol = currency === 'USD' ? meta.code : '';
    return {...meta, currency, symbol, prices: {}, vol: {}};
  }

  function key(t) {
    return [t.acct, t.s, t.currency, t.date, t.time, t.side, normalized(t.q), normalized(t.p)].join('|');
  }

  function merge(db, {orders, info}) {
    const existing = new Map();
    // Match repeated identical executions one-to-one, in their original order.
    for (let i = db.orders.length - 1; i >= 0; i--) {
      const trade = db.orders[i], id = key(trade);
      if (!existing.has(id)) existing.set(id, []);
      existing.get(id).push(trade);
    }
    const adds = [], fresh = {};
    for (const t of orders) {
      const meta = info[t.s] || {};
      const asset = db.assets[t.s] || fresh[t.s];
      if (!asset) fresh[t.s] = instrument(t.s, t.currency, meta);
      else if (asset.currency !== t.currency || (asset.isin && meta.isin && asset.isin !== meta.isin)) {
        throw Error('Conflicting listing for ' + t.s + '. Report skipped.');
      }
      const match = existing.get(key(t))?.pop();
      if (!match) adds.push(t);
      else if (match.sources || t.sources) {
        match.sources = [...new Set([...(match.sources || ['legacy']), ...(t.sources || ['legacy'])])];
      }
    }
    Object.assign(db.assets, fresh);
    db.orders = db.orders.concat(adds).sort((a,b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
    return {added: adds.length, duplicates: orders.length - adds.length, symbols: [...new Set(adds.map(t => t.s))]};
  }

  function instrumentPositions(orders) {
    const positions = new Map();
    // Keep cash flows per instrument and replay each account in execution order.
    for (let i = orders.length - 1; i >= 0; i--) {
      const {s, acct, side, q, p, value, fee, date} = orders[i];
      if (!positions.has(s)) positions.set(s, {accounts: new Map(), grossCash: '0', fees: '0', realized: null, entryValue: 0});
      const instrument = positions.get(s);
      const {accounts} = instrument;
      const buy = side === 'BUY';
      instrument.grossCash = add(instrument.grossCash, buy ? '-' + value : value);
      instrument.fees = add(instrument.fees, fee);
      instrument.lastTrade = date;

      const position = accounts.get(acct) || {quantity: '0', price: 0, basis: 0};
      const before = Number(position.quantity);
      const delta = buy ? q : '-' + q;
      const units = Number(q);
      const quantity = add(position.quantity, delta);
      const after = Number(quantity);
      // Include the fee per unit so a reversal splits it between the closing and opening portions.
      const executionBasis = Number(add(value, buy ? fee : '-' + fee)) / units;
      const closed = (buy ? before < 0 : before > 0) ? Math.min(Math.abs(before), units) : 0;
      instrument.entryValue += Number(value) * ((units - closed) / units);
      if (closed) {
        instrument.realized = (instrument.realized ?? 0) + closed * (executionBasis - position.basis) * Math.sign(before);
      }
      if (!after) {
        accounts.delete(acct);
        continue;
      }
      let {price, basis} = position;
      if (Math.sign(before) !== Math.sign(after)) {
        price = Number(p);
        basis = executionBasis;
      } else if (Math.sign(after) === Math.sign(Number(delta))) {
        price = (Math.abs(before) * price + units * Number(p)) / Math.abs(after);
        basis = (Math.abs(before) * basis + units * executionBasis) / Math.abs(after);
      }
      accounts.set(acct, {quantity, price, basis});
    }
    return positions;
  }

  function averageEntries(positions) {
    const entries = new Map();
    for (const [s, {accounts}] of positions) {
      const totals = new Map();
      for (const {quantity, price} of accounts.values()) {
        const qty = Number(quantity);
        const side = qty > 0 ? 'Long' : 'Short';
        if (!totals.has(side)) totals.set(side, {quantity: 0, value: 0});
        const total = totals.get(side);
        total.quantity += Math.abs(qty);
        total.value += Math.abs(qty) * price;
      }
      entries.set(s, Array.from(totals, ([side, total]) => ({
        side, price: total.value / total.quantity
      })));
    }
    return entries;
  }

  function rowText(row) {
    let line = '', end = 0;
    for (const run of row) {
      if (line && run.x - end > run.height * 0.12) line += ' ';
      line += run.str;
      end = run.x + run.width;
    }
    return line.replaceAll('−', '-').trim().replace(/\s+/g, ' ');
  }

  // IBKR landscape reports can store pages rotated by 90 degrees. Group text
  // in displayed coordinates so the baseline always runs from left to right.
  function pageLines(items, viewport, tables) {
    const rows = [];
    const runs = items.filter(item => item.str?.trim()).map(({str, transform, width, height}) => {
      const [x, y] = viewport.convertToViewportPoint(transform[4], transform[5]);
      return {str, x, y, width, height};
    }).sort((a,b) => a.y - b.y);
    for (const run of runs) {
      if (!rows.length || run.y - rows.at(-1)[0].y > Math.max(1, run.height * 0.3)) rows.push([]);
      rows.at(-1).push(run);
    }
    for (const row of rows) row.sort((a,b) => a.x - b.x);
    // A two-line description straddles the baseline of the symbol and Conid.
    // Fold only the fragments occupying that empty cell into the instrument row.
    for (let i = 1; i < rows.length - 1; i++) {
      const [symbol, conid, isin] = rows[i];
      if (!/^\d{3,}$/.test(conid?.str) || !/^[A-Z]{2}[A-Z0-9]{10}$/.test(isin?.str)) continue;
      const above = rows[i-1], below = rows[i+1];
      const inDescription = run => run.x >= symbol.x + symbol.width && run.x < conid.x &&
        Math.abs(run.y - symbol.y) <= symbol.height * 0.6;
      if (above.length && below.length && above.every(inDescription) && below.every(inDescription)) {
        const description = rowText(above) + ' ' + rowText(below);
        rows[i].splice(1, 0, {...above[0], str: description, width: 0});
        rows[i-1] = rows[i+1] = [];
      }
    }
    const populated = rows.filter(row => row.length);
    if (tables) activityStatement.collect(tables, populated, viewport.width, rowText);
    return populated.map(rowText);
  }

  async function readPDF(file, salt) {
    const data = new Uint8Array(await file.arrayBuffer());
    if (String.fromCharCode(...data.slice(0,5)) !== '%PDF-') throw Error('This file is not a PDF.');
    const digest = await crypto.subtle.digest('SHA-256', data);
    const id = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    const task = pdfjsLib.getDocument({data, isEvalSupported: false, useWorkerFetch: false, verbosity: 0});
    const lines = [];
    let tables;
    try {
      const pdf = await task.promise;
      if (pdf.numPages > 600) throw Error('Choose a shorter report of up to 600 pages.');
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const text = await page.getTextContent();
        if (i === 1 && text.items.some(item => item.str?.trim() === 'Activity Statement')) tables = new Map();
        for (const line of pageLines(text.items, page.getViewport({scale: 1}), tables)) lines.push(line);
        page.cleanup();
      }
    } catch (error) {
      if (error.name === 'PasswordException') throw Error('Export an unlocked copy of the report first.');
      throw error;
    } finally {
      await task.destroy();
    }
    const report = tables ? await activityStatement.parse(lines, tables, salt) : await parse(lines, salt);
    return {id, ...report};
  }
  return {readPDF, merge, instrumentPositions, averageEntries, validDate, stockSymbol, timePattern, contract,
    accountId, instrumentInfo, amount, addAmounts: add};
})();
