const tradeFx = (() => {
  const day = 86400000;
  const storagePrefix = 'tradelens.fx.v1.';
  const periods = new Map(), queue = [];
  const decimal = new Intl.NumberFormat('en-US', {useGrouping: false, maximumSignificantDigits: 17});
  let workers = 0;

  function period(currency, year) {
    const key = storagePrefix + currency + '.' + year;
    if (!periods.has(key)) {
      let cached;
      try { cached = JSON.parse(localStorage.getItem(key)); } catch {}
      const rates = Array.isArray(cached?.rates) ? cached.rates.filter(row =>
        Array.isArray(row) && broker.validDate(row[0]) && typeof row[1] === 'string' &&
        /^\d+(?:\.\d+)?$/.test(row[1]) && Number(row[1]) > 0) : [];
      periods.set(key, {key, currency, year, rates, checked: Number(cached?.checked) || 0});
    }
    return periods.get(key);
  }

  async function fetchRates(entry, today) {
    // Include the previous week so early January trades can use the prior published rate.
    const from = (Number(entry.year) - 1) + '-12-25';
    const yearEnd = entry.year + '-12-31';
    const to = yearEnd < today ? yearEnd : today;
    const query = new URLSearchParams({base: entry.currency, quotes: 'USD', from, to});
    try {
      const response = await fetch('https://api.frankfurter.dev/v2/rates?' + query, {
        signal: AbortSignal.timeout(10000), credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error'
      });
      if (!response.ok) return;
      const rows = await response.json();
      const rates = new Map(entry.rates);
      for (const {date, base, quote, rate} of rows) {
        if (base === entry.currency && quote === 'USD' && broker.validDate(date) && date >= from && date <= to &&
            Number.isFinite(rate) && rate > 0) rates.set(date, decimal.format(rate));
      }
      entry.rates = Array.from(rates).sort(([a], [b]) => a.localeCompare(b));
      entry.checked = Date.now();
      try { localStorage.setItem(entry.key, JSON.stringify({rates: entry.rates, checked: entry.checked})); } catch {}
    } catch {
      // Keep any previously saved rates when the service is unreachable.
    }
  }

  async function runQueue() {
    workers++;
    while (queue.length) {
      const {entry, today, resolve} = queue.shift();
      await fetchRates(entry, today);
      entry.pending = false;
      resolve();
    }
    workers--;
  }

  function load(orders, retry = false) {
    const now = Date.now(), today = new Date(now).toISOString().slice(0, 10);
    const requests = [];
    for (const {currency, date} of orders) {
      if (currency === 'USD' || date > today) continue;
      const entry = period(currency, date.slice(0, 4));
      const maxAge = entry.year === today.slice(0, 4) ? day / 4 : 30 * day;
      if (entry.pending || (!retry && (now - entry.checked < maxAge || now - entry.attempted < 60000))) continue;
      if (retry && now - entry.checked < maxAge && rateFor(entry, date)) continue;
      entry.pending = true;
      entry.attempted = now;
      requests.push(new Promise(resolve => queue.push({entry, today, resolve})));
    }
    while (workers < 4 && queue.length) runQueue();
    if (requests.length) return Promise.all(requests);
  }

  function rateFor(entry, date) {
    // Find the latest observation on or before the order date.
    let lo = 0, hi = entry.rates.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (entry.rates[mid][0] <= date) lo = mid + 1;
      else hi = mid;
    }
    const rate = entry.rates[lo - 1];
    if (rate && Date.parse(date) - Date.parse(rate[0]) <= 7 * day) return rate[1];
  }

  function usdRate(currency, date) {
    if (currency === 'USD') return '1';
    if (date > new Date().toISOString().slice(0, 10)) return null;
    return rateFor(period(currency, date.slice(0, 4)), date) ?? null;
  }

  function rateBetween(from, to, date) {
    if (from === to) return 1;
    const source = usdRate(from, date), target = usdRate(to, date);
    return source && target ? Number(source) / Number(target) : null;
  }

  function usdValue({currency, date, value}) {
    if (currency === 'USD' || Number(value) === 0) return value;
    const rate = usdRate(currency, date);
    if (!rate) return null;
    const places = (value.split('.')[1]?.length ?? 0) + (rate.split('.')[1]?.length ?? 0);
    const product = BigInt(value.replace('.', '')) * BigInt(rate.replace('.', ''));
    const digits = String(product).padStart(places + 1, '0');
    return places ? digits.slice(0, -places) + '.' + digits.slice(-places) : digits;
  }

  return {load, usdRate, usdValue, rateBetween, get loading() { return workers > 0; }};
})();
