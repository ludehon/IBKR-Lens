// Default English IBKR Activity Statements. Account amounts are integer cents.
const activityStatement = (() => {
  const cashSections = ['Deposits & Withdrawals', 'Interest', 'Dividends', 'Withholding Tax'];
  const currencyCode = /^[A-Z]{3}$/;
  const number = '-?[\\d,]+(?:\\.\\d+)?';
  const heading = /^(Stocks|Equity and Index Options|Equity Options|Index Options|Stock Options)$/;
  const cents = value => Math.round(Number(broker.amount(value)) * 100);

  // The statement prints NAV changes next to balances and cash ledgers
  // side by side. Split those cells before joining runs on the same baseline.
  function collect(tables, rows, width, rowText) {
    const middle = width / 2;
    let left, right, navX;
    function append(section, row) {
      if (!section || !row.length) return;
      const line = rowText(row);
      if (/^(Activity Statement - |Generated: |Page: )/.test(line)) return;
      if (!tables.has(section)) tables.set(section, []);
      tables.get(section).push(line);
    }
    for (const row of rows) {
      const first = row[0];
      // Section titles use a larger font than the column headings and values.
      if (first.height >= 9 && first.x < middle) {
        left = first.str.trim();
        if (!cashSections.includes(left)) right = null;
      }
      const title = row.find(run => run.x >= middle && run.height >= 9);
      if (title) right = title.str.trim();
      if (left === 'Net Asset Value') {
        const label = row.find(run => run.str.trim() === 'Change in NAV');
        if (label) navX = label.x - 1;
        if (navX && !label) append('NAV', row.filter(run => run.x >= navX));
      } else if (cashSections.includes(left) || cashSections.includes(right)) {
        append(left, row.filter(run => run.x < middle && run.height < 9));
        append(right, row.filter(run => run.x >= middle && run.height < 9));
      } else if (first.height < 9) {
        append(left, row);
      }
    }
  }

  function period(lines) {
    const date = '([A-Za-z]+ \\d{1,2}, \\d{4})';
    const match = lines.slice(0, 8).join('\n').match(new RegExp('^' + date + '(?: - ' + date + ')?$', 'm'));
    if (!match) throw Error('Missing Activity Statement dates.');
    const months = 'January February March April May June July August September October November December'.split(' ');
    function iso(value) {
      const [month, day, year] = value.replace(',', '').split(' ');
      const mm = String(months.indexOf(month) + 1).padStart(2, '0');
      return year + '-' + mm + '-' + day.padStart(2, '0');
    }
    return {from: iso(match[1]), to: iso(match[2] || match[1])};
  }

  function forexDetails(tables) {
    for (const [section, lines] of tables) {
      if (!/^Realized (?:&|and) Unrealized Performance Summary(?: in Base)?$/.test(section)) continue;
      const row = lines.find(line => line.startsWith('Total Forex '));
      if (!row) continue;
      // Optional cost adjustment, then two sets of four PnL columns and a subtotal, then overall total.
      const fields = row.split(/\s+/).slice(2);
      if (![11, 12].includes(fields.length)) continue;
      const data = fields.slice(-11);
      if (!data.every(v => /^-?[\d,]+(?:\.\d+)?$/.test(v))) continue;
      const values = data.map(cents);
      const realized = values[4], latent = values[9];
      const reconciles = i => Math.abs(values.slice(i, i+4).reduce((a,b) => a+b, 0) - values[i+4]) <= 2;
      if (values.every(Number.isSafeInteger) && reconciles(0) && reconciles(5) &&
          Math.abs(realized + latent - values[10]) <= 1) return {realized, latent};
    }
    return null;
  }

  function accountTotals(tables) {
    const nav = {};
    for (const line of tables.get('NAV') || []) {
      const match = /^(.+?) (-?[\d,]+\.\d\d)$/.exec(line);
      if (!match || Object.hasOwn(nav, match[1])) throw Error('Unrecognized Change in NAV row.');
      nav[match[1]] = cents(match[2]);
      if (match[1] === 'Ending Value') break;
    }
    const balance = Object.entries(nav).reduce((sum, [label, value]) =>
      label === 'Ending Value' ? sum : sum + value, 0);
    if (!Number.isSafeInteger(nav['Starting Value']) || !Number.isSafeInteger(nav['Ending Value']) ||
        Math.abs(balance - nav['Ending Value']) > Object.keys(nav).length / 2) {
      throw Error('Could not reconcile Change in NAV. Choose a full Activity Statement.');
    }

    // The cash report lists gross deposits and withdrawals in the base
    // currency, followed by separate sections for each trading currency.
    const cash = tables.get('Cash Report') || [];
    const start = cash.indexOf('Base Currency Summary');
    let deposits = 0, withdrawals = 0;
    for (const line of cash.slice(start + 1)) {
      if (currencyCode.test(line) || line.startsWith('Ending Cash')) break;
      if (line.startsWith('Deposits ')) deposits = cents(line.split(' ')[1]);
      if (line.startsWith('Withdrawals ')) withdrawals = cents(line.split(' ')[1]);
    }
    if (start < 0 || Math.abs(deposits + withdrawals - (nav['Deposits & Withdrawals'] || 0)) > 1) {
      throw Error('Could not reconcile deposits and withdrawals. Include the Cash Report.');
    }
    const performance = tables.get('Mark-to-Market Performance Summary') || [];
    const forex = performance.find(line => line.startsWith('Total Forex '));
    return {nav, deposits, withdrawals, forexDetails: forexDetails(tables), forex: forex ? cents(forex.split(' ').at(-1)) : null};
  }

  function cashEntries(tables) {
    const entries = [];
    for (const type of cashSections) {
      let currency, symbol, sum = 0, count = 0;
      for (const line of tables.get(type) || []) {
        if (currencyCode.test(line)) {
          currency = line;
          sum = count = 0;
          continue;
        }
        // A dividend description can wrap above and below its date and amount.
        const ticker = /(?:^| )([A-Z0-9.-]+) *\([A-Z]{2}[A-Z0-9]{10}\)/.exec(line);
        if (ticker) symbol = ticker[1];
        const total = /^Total (-?[\d,]+\.\d\d)$/.exec(line);
        if (total) {
          if (Math.abs(sum - cents(total[1])) > count / 2) throw Error(type + ' entries do not match IBKR totals.');
          continue;
        }
        if (!/^\d{4}-\d\d-\d\d\b/.test(line)) continue;
        const row = /^(\S+) (?:.* )?(-?[\d,]+\.\d\d)(?: [A-Za-z;]+)?$/.exec(line);
        if (!row || !currency) throw Error('Incomplete ' + type + ' transaction.');
        const value = cents(row[2]);
        entries.push({type, date: row[1], currency, cents: value, symbol: symbol || ''});
        sum += value;
        count++;
        symbol = '';
      }
    }
    return entries;
  }

  function readTrades(lines, statement, info) {
    const orders = [];
    let section, currency, pending, quantity = '0';
    const trade = new RegExp('^(.+?) (\\d{4}-\\d\\d-\\d\\d),? (\\d\\d:\\d\\d:\\d\\d) (.+)$');
    const subtotal = new RegExp('^Total (.+?) (' + number + ')(?: ' + number + '){5}$');
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      if (line.startsWith('Symbol Date/Time ')) {
        section = null;
        continue;
      }
      if (heading.test(line)) {
        section = line;
        currency = null;
        continue;
      }
      if (!section) continue;
      if (currencyCode.test(line)) {
        currency = line;
        continue;
      }
      if (line.startsWith('Total ')) {
        if (!pending) continue;
        const total = subtotal.exec(line);
        if (!total || total[1] !== pending || Number(broker.amount(total[2])) !== Number(quantity)) {
          throw Error('Trade quantities do not match IBKR totals for ' + pending + '.');
        }
        pending = null;
        quantity = '0';
        continue;
      }
      // Date and time often straddle the baseline containing the other cells.
      if (/^\d{4}-\d\d-\d\d,$/.test(line)) {
        const cells = lines[++i], time = lines[++i];
        const split = section === 'Stocks' ? 1 : 4;
        const fields = cells?.split(' ') || [];
        line = [fields.slice(0, split).join(' '), line, time, ...fields.slice(split)].join(' ');
      }
      const row = trade.exec(line);
      if (!row || !currency) throw Error('Unrecognized Activity Statement trade. Include detailed Trades.');
      const [, description, date, time, tail] = row;
      const fields = tail.split(' ');
      const [qty, p, close, gross, commission] = fields.slice(0, 5).map(broker.amount);
      if (fields.length < 8 || !broker.validDate(date) || date < statement.from || date > statement.to ||
          !broker.timePattern.test(time) || !Number(qty) || p <= 0 || commission > 0 ||
          Number(qty) * Number(gross) > 0 || (pending && pending !== description)) {
        throw Error('Check trade amounts and dates in the Activity Statement.');
      }
      pending = description;
      quantity = broker.addAmounts(quantity, qty);
      let s = description;
      if (section !== 'Stocks') {
        const option = broker.contract(description);
        s = option.key;
        info[s] = option.meta;
      } else if (!broker.stockSymbol.test(s)) throw Error('Unsupported stock symbol.');
      const codes = fields.at(-1).split(';');
      orders.push({s, acct: statement.acct, currency, date, time, side: qty > 0 ? 'BUY' : 'SELL',
        q: qty.replace(/^-/, ''), p, value: gross.replace(/^-/, ''), fee: commission.replace(/^-/, ''),
        kind: 'OTHER', effect: codes.includes('O') ? 'Open' : codes.includes('C') ? 'Close' : ''});
      if (close > 0) (statement.closes[s] ??= {})[date] = Number(close);
    }
    if (pending) throw Error('Missing trade subtotal for ' + pending + '.');
    return orders;
  }

  function closingPrices(lines, statement) {
    const position = new RegExp('^(.+?)(?: ' + number + '){4} (' + number + ')(?: ' + number + '){2}(?: [A-Za-z;]+)?$');
    let section;
    for (const line of lines) {
      if (line.startsWith('Symbol ')) section = null;
      if (heading.test(line)) section = line;
      if (!section || line.startsWith('Total ')) continue;
      const row = position.exec(line);
      if (!row || Number(broker.amount(row[2])) <= 0) continue;
      const s = section === 'Stocks' ? row[1] : broker.contract(row[1]).key;
      if (broker.stockSymbol.test(s) || section !== 'Stocks') {
        (statement.closes[s] ??= {})[statement.to] = Number(broker.amount(row[2]));
      }
    }
  }

  async function parse(lines, tables, salt) {
    const account = lines.find(line => /^Account [A-Za-z0-9.-]+$/.test(line))?.split(' ')[1];
    const currency = lines.find(line => /^Base Currency [A-Z]{3}$/.test(line))?.split(' ')[2];
    if (!account || !currency) throw Error('Choose a single-account statement with Account Information.');
    const statement = {acct: await broker.accountId(salt, account), currency, ...period(lines),
      ...accountTotals(tables), entries: cashEntries(tables), closes: {}};
    const info = {};
    const orders = readTrades(tables.get('Trades') || [], statement, info);
    for (const line of tables.get('Financial Instrument Information') || []) broker.instrumentInfo(line, info);
    closingPrices(tables.get('Open Positions') || [], statement);
    if (!valid(statement)) throw Error('Incomplete activity data. Include detailed cash and interest sections.');
    return {orders, info, statement};
  }

  function valid(statement) {
    if (!statement || typeof statement !== 'object') return false;
    const {acct, currency, from, to, deposits, withdrawals, forex, nav, entries, closes} = statement;
    return typeof acct === 'string' && /^[a-f0-9]{24}$/.test(acct) &&
      typeof currency === 'string' && currencyCode.test(currency) &&
      typeof from === 'string' && typeof to === 'string' && broker.validDate(from) && broker.validDate(to) && from <= to &&
      (statement.forexDetails == null || (Number.isSafeInteger(statement.forexDetails.realized) &&
        Number.isSafeInteger(statement.forexDetails.latent))) &&
      (forex === null || Number.isSafeInteger(forex)) &&
      Number.isSafeInteger(deposits) && Number.isSafeInteger(withdrawals) &&
      nav && Number.isSafeInteger(nav['Starting Value']) && Number.isSafeInteger(nav['Ending Value']) &&
      Object.values(nav).every(Number.isSafeInteger) && Array.isArray(entries) &&
      entries.every(e => e && cashSections.includes(e.type) && typeof e.currency === 'string' && currencyCode.test(e.currency) &&
        typeof e.date === 'string' && broker.validDate(e.date) && from <= e.date && e.date <= to && Number.isSafeInteger(e.cents) &&
        typeof e.symbol === 'string' && /^[A-Z0-9.-]*$/.test(e.symbol)) &&
      cashSections.every(type => !nav[type] || entries.some(e => e.type === type)) &&
      closes && typeof closes === 'object' && Object.entries(closes).every(([s, series]) =>
        /^[A-Z0-9][A-Z0-9 .-]*$/.test(s) && series && typeof series === 'object' &&
        Object.entries(series).every(([date, price]) => broker.validDate(date) && date >= from && date <= to &&
          Number.isFinite(price) && price > 0));
  }

  function periods(reports = {}) {
    const statements = Object.entries(reports).filter(([, report]) => report.statement)
      .map(([id, report]) => ({...report.statement, id}))
      .sort((a, b) => b.to.localeCompare(a.to) || a.from.localeCompare(b.from));
    const periods = [];
    // Work backwards from each endpoint. Overlapping statements are alternatives,
    // never additive, and a gap in coverage starts a separate period.
    const used = new Set();
    for (const last of statements) {
      if (used.has(last.id)) continue;
      const chain = [last];
      let first = last;
      while (true) {
        const previous = statements.find(s => s.acct === first.acct && s.currency === first.currency &&
          Date.parse(first.from) - Date.parse(s.to) === 86400000 &&
          s.nav['Ending Value'] === first.nav['Starting Value']);
        if (!previous) break;
        chain.unshift(previous);
        used.add(previous.id);
        first = previous;
      }
      if (chain.length > 1) periods.push(chain);
    }
    return periods.concat(statements.map(s => [s])).sort((a,b) =>
      b.at(-1).to.localeCompare(a.at(-1).to) || a[0].from.localeCompare(b[0].from));
  }

  function summarize(chain) {
    const first = chain[0], last = chain.at(-1);
    const nav = new Map(), paid = new Map(), received = new Map();
    let deposits = 0, withdrawals = 0;
    const entries = chain.flatMap(s => s.entries).sort((a,b) => b.date.localeCompare(a.date));
    for (const statement of chain) {
      deposits += statement.deposits;
      withdrawals += statement.withdrawals;
      for (const [label, value] of Object.entries(statement.nav)) {
        if (label === 'Starting Value' || label === 'Ending Value') continue;
        nav.set(label, (nav.get(label) || 0) + value);
      }
    }
    for (const entry of entries) {
      if (entry.type !== 'Interest') continue;
      const totals = entry.cents < 0 ? paid : received;
      totals.set(entry.currency, (totals.get(entry.currency) || 0) + entry.cents);
    }
    const opening = first.nav['Starting Value'], ending = last.nav['Ending Value'];
    const gain = ending - opening - (nav.get('Deposits & Withdrawals') || 0);
    const forex = chain.every(s => s.forex !== null) ? chain.reduce((sum, s) => sum + s.forex, 0) : null;
    // Realized amounts cover each period. Unrealized PnL is a closing snapshot.
    const realized = chain.every(s => s.forexDetails) ? chain.reduce((sum,s) => sum + s.forexDetails.realized, 0) : null;
    const latent = last.forexDetails?.latent ?? null;
    return {realized, latent, currency: first.currency, opening, ending, gain, deposits, withdrawals, forex, nav, paid, received, entries};
  }

  return {collect, parse, valid, periods, summarize};
})();
