const market = (() => {
  const listed = asset => /^[A-Z0-9][A-Z0-9.-]{0,40}$/.test(asset.symbol);
  const day = 86400;
  const firstYear = () => Math.min(new Date().getFullYear(), Number(library.data.orders.at(-1)?.date.slice(0, 4) || Infinity));
  const historyStart = (year = firstYear()) => Date.UTC(year, 0, 1) / 1000;
  const tomorrow = () => (Math.floor(Date.now() / 1000 / day) + 1) * day;

  function url(asset, site = 'query1', begin = historyStart(), end = tomorrow()) {
    if (!listed(asset) && !['^NDX', '^GSPC'].includes(asset.symbol)) return '';
    return 'https://' + site + '.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(asset.symbol) +
      '?interval=1d&period1=' + begin + '&period2=' + end;
  }

  function quotes(asset, result, after = '', year = firstYear()) {
    const {meta, timestamp = [], indicators} = result;
    if (meta.symbol.toUpperCase() !== asset.symbol || meta.currency !== asset.currency ||
        (meta.instrumentType === 'OPTION') !== (asset.group === 'Options')) return null;
    const format = new Intl.DateTimeFormat('sv-SE', {timeZone: meta.exchangeTimezoneName});
    const now = Date.now(), today = format.format(now);
    const closed = (meta.currentTradingPeriod?.regular?.end + 900) * 1000 < now;
    const bars = indicators?.quote?.[0];
    if (!bars || !Array.isArray(timestamp)) return null;
    const prices = {}, vol = {}, ohlc = {};
    const round = n => Number.isFinite(n) && n > 0 ? Number(n.toFixed(n < 100 ? 5 : 4)) : null;
    for (const [i, stamp] of timestamp.entries()) {
      const close = round(bars.close[i]);
      if (!close || !Number.isFinite(stamp)) continue;
      const date = format.format(stamp * 1000);
      if (date <= after || Number(date.slice(0, 4)) < year || date > today || (date === today && !closed) ||
          (asset.expiry && date > asset.expiry)) continue;
      prices[date] = close;
      const open = round(bars.open?.[i]), high = round(bars.high?.[i]), low = round(bars.low?.[i]);
      if (low && open && high && low <= Math.min(open, close) && Math.max(open, close) <= high) {
        ohlc[date] = [open, high, low, close];
      }
      const volume = bars.volume?.[i];
      if (Number.isFinite(volume) && volume >= 0) vol[date] = Math.trunc(volume);
    }
    return {prices, vol, ohlc};
  }

  async function fetchQuotes(asset, fullHistory, year = firstYear()) {
    const after = fullHistory ? '' : Object.keys(asset.prices).sort().at(-1) || '';
    const begin = after ? Math.max(historyStart(year), Date.parse(after) / 1000 + day) : historyStart(year);
    const end = after && asset.expiry ? Math.min(tomorrow(), Date.parse(asset.expiry) / 1000 + day) : tomorrow();
    if (begin >= end) return {prices: {}, vol: {}, ohlc: {}};
    for (const site of ['query1','query2']) {
      try {
        const chartUrl = url(asset, site, begin, end);
        const response = await fetch('https://proxy.cors.dev/' + chartUrl, {
          signal: AbortSignal.timeout(14000), credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error'
        });
        if (!response.ok || Number(response.headers.get('Content-Length')) > 10000000) continue;
        const data = await response.json();
        const series = quotes(asset, data.chart.result[0], after, year);
        if (series && (after || Object.keys(series.prices).length)) return series;
      } catch {
        // Try the second Yahoo host, then retain existing prices.
      }
    }
    return null;
  }

  // Keep benchmark history separate from imported instruments and trade backups.
  const benchmarks = new Map();
  async function benchmark(symbol, retry = false, year = firstYear()) {
    const key = 'tradelens.index.v1.' + symbol + '.' + year;
    if (!retry && benchmarks.has(key)) return benchmarks.get(key);
    const request = (async () => {
      let cached;
      try { cached = JSON.parse(localStorage.getItem(key)); } catch {}
      const prices = cached?.prices && Object.entries(cached.prices).every(([d,p]) =>
        broker.validDate(d) && Number.isFinite(p) && p > 0) ? cached.prices : {};
      if (!retry && Object.keys(prices).length && Date.now() - cached.checked < 6 * 3600000) {
        return {prices};
      }
      const result = await fetchQuotes({symbol, currency: 'USD'}, true, year);
      if (!result || !Object.keys(result.prices).length) return {prices, stale: true};
      const next = {...prices, ...result.prices};
      try { localStorage.setItem(key, JSON.stringify({prices: next, checked: Date.now()})); } catch {}
      return {prices: next};
    })();
    benchmarks.set(key, request);
    return request;
  }

  async function save(results, {fillGaps = false, checked} = {}) {
    const entries = Object.entries(results);
    const failed = entries.filter(([, series]) => !series).map(([s]) => s);
    const updates = entries.filter(([, series]) => series && Object.keys(series.prices).length);
    const updated = updates.length;
    const unchanged = entries.length - failed.length - updated;
    if (updated || unchanged) await library.change(db => {
      for (const [s, series] of updates) {
        for (const [field, values] of Object.entries(series)) {
          const current = db.assets[s][field];
          const merged = fillGaps ? {...values, ...current} : {...current, ...values};
          db.assets[s][field] = Object.fromEntries(Object.entries(merged).sort());
        }
      }
      if (!fillGaps) db.checked = new Date().toISOString();
      else if (checked && (!db.checked || Date.parse(checked) > Date.parse(db.checked))) db.checked = checked;
      return true;
    });
    return {updated, unchanged, failed};
  }

  async function loadSavedPrices(file) {
    const backup = JSON.parse(await file.text());
    library.checkBackup(backup);
    const results = {};
    for (const [s, asset] of Object.entries(library.data.assets)) {
      const saved = backup.assets[s];
      if (!saved || !listed(asset) || saved.symbol !== asset.symbol || saved.currency !== asset.currency ||
          (asset.isin && saved.isin && asset.isin !== saved.isin) || !Object.keys(saved.prices).length) continue;
      results[s] = {prices: saved.prices, vol: saved.vol, ohlc: saved.ohlc || {}};
    }
    if (!Object.keys(results).length) throw Error('This library has no prices for your current listings.');
    return save(results, {fillGaps: true, checked: backup.checked});
  }

  async function refresh({fullHistory = false} = {}) {
    const queue = Object.entries(library.data.assets).filter(([, asset]) => listed(asset));
    const results = {};
    async function worker() {
      while (queue.length) {
        const [s, asset] = queue.shift();
        results[s] = await fetchQuotes(asset, fullHistory);
      }
    }
    await Promise.all(Array.from({length: 4}, worker));
    return save(results);
  }

  async function loadFiles(files) {
    const results = {}, issues = [];
    for (const file of files) {
      try {
        if (file.size > 10000000) throw Error();
        const result = JSON.parse(await file.text()).chart.result[0];
        const [s, asset] = Object.entries(library.data.assets).find(([, a]) => listed(a) && a.symbol === result.meta.symbol.toUpperCase());
        const series = quotes(asset, result);
        if (!series || !Object.keys(series.prices).length) throw Error();
        results[s] = series;
      } catch {
        issues.push(file.name);
      }
    }
    const {updated} = await save(results);
    return {updated, issues};
  }
  return {url, refresh, loadFiles, loadSavedPrices, benchmark};
})();
