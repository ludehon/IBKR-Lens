# TradeLens

TradeLens runs in the browser. Open `app/index.html` or double-click `Start TradeLens.command` on macOS. The `app/` folder also works on a static HTTPS host. Keep the private library files and the old HTML snapshot outside the published folder.

On first use, drag your existing `TradeLens/library.json` onto the page or select **Browse files** to open it. For a new library, drop one or more English IBKR Trade Confirmation PDFs onto the page. TradeLens accepts selectable text, up to 35 MB and 600 pages per file. You can also drop files directly onto the dashboard. Open a library separately from PDF reports.

## Automatic daily prices

Drop your PDFs into TradeLens. After importing the reports, TradeLens automatically requests daily prices, candles and market volume for the library. **Refresh prices** repeats the update at any time. In a regular tab, requests go through the [cors.dev relay](https://cors.dev/guides/yahoo-finance-api-cors) to Yahoo Finance. The relay sees your IP address, ticker symbols and requested date range. PDFs, accounts and order details stay in the browser.

If price lookups fail, TradeLens keeps previously saved prices and plots executions. To fill gaps from a backup, choose **Data sources → Import price files → Load saved prices** and select `TradeLens/library.json` or a backup. You can also import individual Yahoo price files in the same dialog.

## Optional browser extension

The extension connects directly to Yahoo Finance with permission for its two chart hosts.

- In Chrome or Chromium, open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select the `app` folder. Click the TradeLens extension icon to reopen it.
- In Firefox, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and choose `app/manifest.json`. This installation lasts until Firefox restarts. Download a backup before closing Firefox.

## Local data

PDFs are parsed locally with bundled PDF.js. Browser storage (IndexedDB) holds orders, salted account identifiers and cached prices. The extension, local page and hosted site each have separate storage. Use **Data sources → Download backup** and **Open library** to transfer a library or save it before clearing browser data. The original library file is a snapshot and the app only writes to browser storage.

Quote requests send public symbols and a date range to Yahoo Finance. Logo requests use public symbols or issuer domains. The app can import reports, plot cached data and export trades offline.
