const market = (() => {
  const extension = ['chrome-extension:', 'moz-extension:'].includes(location.protocol);
  const listed = asset => /^[A-Z0-9][A-Z0-9.-]{0,40}$/.test(asset.symbol);
  const firstYear = () => Math.min(new Date().getFullYear(), Number(library.data.orders.at(-1)?.date.slice(0, 4) || Infinity));

  function url(asset, site = 'query1') {
    if (!listed(asset)) return '';
    const begin = Date.UTC(firstYear(), 0, 1) / 1000;
    const end = (Math.floor(Date.now() / 86400000) + 1) * 86400;
    return 'https://' + site + '.finance.yahoo.com/v8/finance/chart/' + asset.symbol +
      '?interval=1d&period1=' + begin + '&period2=' + end;
  }

  function quotes(asset, result) {
    const {meta, timestamp, indicators} = result;
    if (meta.symbol.toUpperCase() !== asset.symbol || meta.currency !== asset.currency ||
        (meta.instrumentType === 'OPTION') !== (asset.group === 'Options')) return null;
    const format = new Intl.DateTimeFormat('sv-SE', {timeZone: meta.exchangeTimezoneName});
    const now = Date.now(), today = format.format(now);
    const closed = (meta.currentTradingPeriod?.regular?.end + 900) * 1000 < now;
    const bars = indicators.quote[0], prices = {}, vol = {}, ohlc = {};
    const round = n => Number.isFinite(n) && n > 0 ? Number(n.toFixed(n < 100 ? 5 : 4)) : null;
    const year = firstYear();
    for (const [i, stamp] of timestamp.entries()) {
      const close = round(bars.close[i]);
      if (!close || !Number.isFinite(stamp)) continue;
      const date = format.format(stamp * 1000);
      if (Number(date.slice(0, 4)) < year || date > today || (date === today && !closed) ||
          (asset.expiry && date > asset.expiry)) continue;
      prices[date] = close;
      const open = round(bars.open?.[i]), high = round(bars.high?.[i]), low = round(bars.low?.[i]);
      if (low && open && high && low <= Math.min(open, close) && Math.max(open, close) <= high) {
        ohlc[date] = [open, high, low, close];
      }
      const volume = bars.volume?.[i];
      if (Number.isFinite(volume) && volume >= 0) vol[date] = Math.trunc(volume);
    }
    return Object.keys(prices).length ? {prices, vol, ohlc} : null;
  }

  async function fetchQuotes(asset) {
    if (!listed(asset)) return null;
    for (const site of ['query1','query2']) {
      try {
        const chartUrl = url(asset, site);
        const response = await fetch(extension ? chartUrl : 'https://proxy.cors.dev/' + chartUrl, {
          signal: AbortSignal.timeout(14000), credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error'
        });
        if (!response.ok || Number(response.headers.get('Content-Length')) > 10000000) continue;
        const data = await response.json();
        const series = quotes(asset, data.chart.result[0]);
        if (series) return series;
      } catch {
        // Try the second Yahoo host, then retain existing prices.
      }
    }
    return null;
  }

  async function save(results, {fillGaps = false, checked} = {}) {
    const failed = Object.keys(results).filter(s => !results[s]);
    const updated = Object.keys(results).length - failed.length;
    if (updated) await library.change(db => {
      for (const [s, series] of Object.entries(results)) {
        if (!series) continue;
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
    return {updated, failed};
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

  async function refresh() {
    const queue = Object.entries(library.data.assets);
    const results = {};
    async function worker() {
      while (queue.length) {
        const [s, asset] = queue.shift();
        results[s] = await fetchQuotes(asset);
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
        if (!series) throw Error();
        results[s] = series;
      } catch {
        issues.push(file.name);
      }
    }
    const {updated} = await save(results);
    return {updated, issues};
  }
  return {extension, url, refresh, loadFiles, loadSavedPrices};
})();
