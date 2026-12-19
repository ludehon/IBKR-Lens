const library = (() => {
  let connection, current;
  const empty = () => ({salt: crypto.randomUUID().replaceAll('-', ''), assets: {}, orders: []});

  // Re-read and commit in one transaction so concurrent tabs cannot lose imports.
  function change(edit) {
    if (!connection) {
      const copy = structuredClone(current);
      const result = edit(copy);
      current = copy;
      return Promise.resolve(result);
    }
    return new Promise((resolve, reject) => {
      const tx = connection.transaction('state', 'readwrite');
      const store = tx.objectStore('state');
      const request = store.get('library');
      let db, result;
      request.onsuccess = () => {
        try {
          db = request.result || empty();
          result = edit(db);
          if (!request.result || result) store.put(db, 'library');
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
      tx.oncomplete = () => {
        current = db;
        resolve(result);
      };
      tx.onabort = () => reject(Error('Could not save your library. Check available browser storage and retry.'));
    });
  }

  async function open() {
    try {
      connection = await new Promise((resolve, reject) => {
        const request = indexedDB.open('TradeLens', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('state');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await change(() => null);
    } catch {
      connection?.close();
      connection = null;
      current = empty();
    }
  }

  async function importPDF(file) {
    const salt = current.salt;
    const report = await broker.readPDF(file, salt);
    return change(db => {
      if (db.salt !== salt) throw Error('Library changed in another tab. Reload and retry.');
      db.reports ??= {};
      const {id, orders, statement} = report;
      if (db.reports[id]) {
        const saved = db.reports[id].statement;
        if (saved && !saved.forexDetails && statement?.forexDetails) saved.forexDetails = statement.forexDetails;
        return {added: 0, duplicates: orders.length, symbols: [], name: db.reports[id].name, activity: !!statement};
      }
      for (const order of orders) order.sources = [id];
      db.reports[id] = {name: file.name, imported: Date.now()};
      if (statement) db.reports[id].statement = statement;
      return {...broker.merge(db, report), activity: !!statement};
    });
  }

  function removePDF(id, expectedRemoved) {
    const salt = current.salt;
    return change(db => {
      if (db.salt !== salt || !Object.hasOwn(db.reports || {}, id)) {
        throw Error('Library changed in another tab. Reload and retry.');
      }
      const total = db.orders.length, affected = new Set();
      db.orders = db.orders.filter(order => {
        if (!order.sources?.includes(id)) return true;
        order.sources = order.sources.filter(source => source !== id);
        if (order.sources.length) return true;
        affected.add(order.s);
        return false;
      });
      const removed = total - db.orders.length;
      if (removed !== expectedRemoved) throw Error('Order counts changed. Reload and retry.');
      for (const order of db.orders) affected.delete(order.s);
      for (const symbol of affected) delete db.assets[symbol];
      delete db.reports[id];
      if (!db.orders.length) delete db.checked;
      return {removed};
    });
  }

  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  const valid = (value, pattern) => typeof value === 'string' && pattern.test(value);
  const positive = n => Number.isFinite(n) && n > 0;
  function validSeries(series, check) {
    return record(series) && Object.entries(series).every(([day, value]) => broker.validDate(day) && check(value));
  }

  function validAsset(symbol, asset) {
    if (!record(asset) || !valid(asset.currency, /^[A-Z]{3}$/) ||
        !valid(asset.symbol, /^(?:[A-Z0-9][A-Z0-9.-]{0,40})?$/) ||
        !validSeries(asset.prices, positive) || !validSeries(asset.vol, n => Number.isFinite(n) && n >= 0) ||
        !validSeries(asset.ohlc ?? {}, bar => Array.isArray(bar) && bar.length === 4 && bar.every(positive))) return false;
    if (asset.group === 'Options') {
      const {key, meta} = broker.contract(symbol);
      return key === symbol && Object.keys(meta).every(field => asset[field] === meta[field]) &&
        (asset.multiplier === undefined || positive(asset.multiplier));
    }
    return broker.stockSymbol.test(symbol) && [undefined, 'Stocks', 'ETFs'].includes(asset.group) &&
      (asset.name === undefined || typeof asset.name === 'string');
  }

  function validOrder(t, assets) {
    return record(t) && valid(t.acct, /^[a-f0-9]{24}$/) && typeof t.s === 'string' &&
      Object.hasOwn(assets, t.s) && assets[t.s].currency === t.currency &&
      typeof t.date === 'string' && broker.validDate(t.date) && valid(t.time, broker.timePattern) &&
      ['BUY','SELL'].includes(t.side) && ['','Open','Close'].includes(t.effect) &&
      valid(t.kind, /^[A-Z0-9]+$/) && ['q','p','value','fee'].every(k =>
        valid(t[k], /^\d+(?:\.\d+)?$/) && Number.isFinite(Number(t[k]))) && t.q > 0 && t.p > 0;
  }

  function validReports({reports = {}, orders}) {
    if (!record(reports) || !Object.entries(reports).every(([id, report]) =>
      /^[a-f0-9]{64}$/.test(id) && record(report) && typeof report.name === 'string' &&
      Number.isFinite(report.imported) &&
      (report.statement === undefined || activityStatement.valid(report.statement)))) return false;
    // A cash-only activity statement can legitimately have no linked orders.
    const unused = new Set(Object.keys(reports).filter(id => !reports[id].statement));
    for (const {sources} of orders) {
      if (sources === undefined) continue;
      if (!Array.isArray(sources) || !sources.length || new Set(sources).size !== sources.length) return false;
      for (const id of sources) {
        if (id === 'legacy') continue;
        if (typeof id !== 'string' || !Object.hasOwn(reports, id)) return false;
        unused.delete(id);
      }
    }
    return !unused.size;
  }

  function checkBackup(backup) {
    if (!valid(backup?.salt, /^[a-f0-9]{32,64}$/) || !record(backup.assets) ||
        !Object.entries(backup.assets).every(([s, asset]) => validAsset(s, asset)) ||
        !Array.isArray(backup.orders) || !backup.orders.every(t => validOrder(t, backup.assets)) ||
        !validReports(backup) || (backup.checked && !Number.isFinite(Date.parse(backup.checked)))) {
      throw Error('Choose a valid TradeLens library.json or backup.');
    }
  }

  async function restore(file) {
    const backup = JSON.parse(await file.text());
    checkBackup(backup);
    return change(db => {
      if ((db.orders.length || Object.keys(db.reports || {}).length) && db.salt !== backup.salt) {
        throw Error('This backup uses different account identifiers. Open it in an empty browser profile to avoid duplicate trades.');
      }
      db.salt = backup.salt;
      db.reports = {...backup.reports, ...db.reports};
      const result = broker.merge(db, {orders: backup.orders, info: backup.assets});
      for (const [s, asset] of Object.entries(backup.assets)) {
        const existing = db.assets[s];
        for (const field of ['prices', 'vol', 'ohlc']) {
          asset[field] = Object.fromEntries(Object.entries({...asset[field], ...existing?.[field]}).sort());
        }
        db.assets[s] = asset;
      }
      if (!db.checked || Date.parse(backup.checked) > Date.parse(db.checked)) db.checked = backup.checked || '';
      return result;
    });
  }

  async function download() {
    await change(() => null);
    const link = document.createElement('a');
    link.download = 'TradeLens-library.json';
    link.href = URL.createObjectURL(new Blob([JSON.stringify(current)], {type:'application/json'}));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return {open, change, importPDF, removePDF, restore, checkBackup, download, get data() { return current; }, get persistent() { return !!connection; }};
})();
