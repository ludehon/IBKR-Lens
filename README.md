# IBKR Lens

IBKR Lens runs in the browser. Open `app/index.html` or double-click `Start TradeLens.command` on macOS. The `app/` folder also works on a static HTTPS host. Keep the private library files and the old HTML snapshot outside the published folder.

## Screenshots

### Charts

![AAPL price chart with buy, sell, and option markers in light mode](docs/screenshots/charts.jpg)

### Account summary

![Account balances, trading PnL, and a Nasdaq-100 benchmark comparison in dark mode](docs/screenshots/account-summary.jpg)

## Getting started

On first use, drag your existing `TradeLens/library.json` onto the page or select **Browse files** to open it. For a new library, drop one or more English IBKR Activity Statements or Trade Confirmation PDFs onto the page. IBKR Lens accepts selectable text, up to 35 MB and 600 pages per file. You can also drop files directly onto the dashboard. Open a library separately from PDF reports.

Use the full, single-account **Activity Statement** for deposits, dividends, interest and the NAV breakdown in **Account summary**. The account period selector combines consecutive statements when the account, base currency and boundary balances match. Overlapping periods can be viewed individually. Cash transactions and the gross interest tooltip show the original amounts. The trading views use all imported orders, with statement closes filling gaps in market prices.

The top-bar **Account currency** selector sets the display currency for the **IBKR account** and **All imported trades** totals. The choice is saved in this browser. IBKR account totals and the NAV breakdown are converted from the statement’s base currency at the rate at the end of the selected period. For imported trades, PnL and fees use the latest exchange rates, volume uses trade-date rates, and currency impact uses the selected statement’s ending rate. Hover over **Currency impact** to see realized currency transactions and estimated investment impact. The estimate subtracts realized forex PnL from IBKR’s mark-to-market forex total and can include other currency effects. Imported orders retain their original currencies.

### Gain after net deposits

In **Account summary**, the graph above **PnL by instrument** uses the selected Activity Statement period and its base currency. Dots show cumulative gain at statement boundaries, calculated as NAV less opening NAV and net deposits. Between statements, IBKR Lens estimates gains from imported positions, trades, fees, available closes and cash income. It assumes trade cash and income convert at transaction-date rates. Missing history, currency balances and statement adjustments can affect estimates. Each statement close resets the line to the reported result.

Choose **Nasdaq-100** (default), **S&P 500** or **MSCI World (URTH ETF)** to compare gains. Both lines start at 0% on the first available benchmark close in the selected range. IBKR Lens estimates the account baseline from the latest available valuation when the account has no mark on that date. The benchmark shows the percentage change in closing price in its quoted currency and excludes dividends. **Refresh prices** retries unavailable index data. The account line remains visible without an index.

The table below the chart compares the account with the selected benchmark over matching valuation dates. Changing the index can change the account sample. The table shows the shared period and daily return count. If no intervals match, it shows account metrics alone. Each account return divides the gain since the prior valuation by the prior NAV adjusted for transfers. Deposits count at the start of the day and withdrawals at the end. Foreign transfers use transaction-date rates. These estimates can differ from the chart, which divides gains by opening NAV plus net deposits for the whole statement period.

Daily volatility is the sample standard deviation of daily returns. Annualized volatility multiplies it by √252. Both need at least two observations. Volatility and best and worst days skip missing weekdays, including market holidays, and allow weekends before Monday. Max drawdown measures the largest peak-to-trough decline in compounded returns across available valuations, including longer intervals. Sparse data can hide declines between observations.

Sharpe and Sortino use a 0% risk-free rate and a 0% target return, respectively. Both multiply the mean daily return by √252. Sharpe divides that result by daily volatility. Sortino divides it by downside deviation, the root mean square of daily losses across all observed days, with gains counted as zero. A dash indicates fewer than two observations or a zero denominator.

## Manage imported PDFs

Choose **Import PDF** to see the reports in use. The badge counts distinct PDFs. Each entry shows its filename, import time, trade dates and order count. Importing the same file under another name keeps the original entry. Overlapping reports share matching orders, which count only once in the dashboard.

Choose **Remove** to preview how many orders will disappear, then confirm. Orders shared with another report stay in the library. IBKR Lens leaves the original file on disk. Backups include report filenames and order links. Older libraries lack those links, so their orders stay separate from PDF removal even if you import a matching report.

## Automatic daily prices

Drop your PDFs into IBKR Lens. After importing the reports, IBKR Lens automatically requests daily prices, candles and market volume for the library. **Refresh prices** requests dates after each instrument's latest saved close. Instruments without saved prices get their full history for the library's date range. Requests go through the [cors.dev relay](https://cors.dev/guides/yahoo-finance-api-cors) to Yahoo Finance. The relay sees your IP address, ticker symbols and requested date range. PDFs, accounts and order details stay in the browser.

If price lookups fail, IBKR Lens keeps previously saved prices and plots executions. To fill gaps from a backup, choose **Data sources → Import price files → Load saved prices** and select `TradeLens/library.json` or a backup. You can also import individual Yahoo price files in the same dialog.

## Free service limits

| Service | Free allowance | How IBKR Lens uses it |
| --- | --- | --- |
| [cors.dev](https://cors.dev/pricing) | 600 requests per minute per public IP, unlimited monthly requests | A refresh normally sends one request per listed instrument. If the first Yahoo Finance endpoint fails, IBKR Lens tries a second one. |
| [LogoAPI.sh](https://logoapi.sh/docs) | 2 million requests per month per site | The browser requests company logos by ticker and some fund logos by issuer domain. |

Refreshing 16 instruments that need a price lookup uses 16 requests when all succeed on the first attempt, or up to 32 with retries. Users sharing a public IP share the cors.dev allowance. Yahoo Finance can also limit requests independently.

LogoAPI.sh exempts [ticker lookups](https://logoapi.sh/docs/logo-by-stock-ticker) from its per-IP rate limit. Domain lookups for IB1T and SPYL follow its fair-use limits. XEON and XNAS use the Xtrackers logo directly from Deutsche Asset Management. If a logo fails to load, IBKR Lens shows ticker initials.

## Local data

PDFs are parsed locally with bundled PDF.js. Browser storage (IndexedDB) holds orders, salted account identifiers and cached prices. The local page and hosted site use separate storage. Use **Data sources → Download backup** and **Open library** to transfer a library or save it before clearing browser data. The original library file is a snapshot and the app only writes to browser storage.

The app can import reports, plot cached data and export trades offline.
