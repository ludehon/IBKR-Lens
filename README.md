# IBKR Lens

[Open IBKR Lens](https://ludehon.github.io/IBKR-Lens/)

IBKR Lens turns Interactive Brokers statements into trade charts, a filterable trade log, and an account dashboard in your browser.

## Screenshots

### Charts

![MSFT price chart with buy, sell, and option markers in light mode](docs/screenshots/charts-msft.jpg)

### Account summary

![Account balances and trading PnL in USD with a Nasdaq-100 benchmark comparison](docs/screenshots/account-summary.jpg)

### Trade history

![AAPL stock and options trade history with prices, fees, and realized and latent PnL](docs/screenshots/trade-history.jpg)

## Get started

1. In the IBKR Client Portal, go to **Performance & Reports → Statements → Activity Statement**. Download a full, single-account statement as an English PDF with selectable text to see balances and cash activity.
2. Drop the PDF into IBKR Lens or choose **Browse files**. Trade Confirmation PDFs also work for trade history. If you have a saved library, open its `library.json` instead.

To run locally, open `app/index.html` or double-click `Start TradeLens.command` on macOS.

## Features

- **Charts.** See your buys and sells on daily price charts for stocks, ETFs, and options.
- **Trade log.** Filter orders by instrument, asset type, or side and export them as CSV.
- **Account summary.** Select a statement period to review account value, deposits, withdrawals, dividends, and interest. See profit and loss and fees by instrument across all imported trades. Use **Account currency** to change the display currency for totals.
- **Performance.** Track gains after net deposits and compare returns and risk metrics with the Nasdaq-100, S&P 500, or MSCI World (URTH ETF). IBKR Lens uses reported account values at statement boundaries and estimates gains between them.
- **Report management.** Use **Import PDF** to add or remove reports. Overlapping reports count shared orders once.

## How it works

**Your PDFs, account data, and trade details are never uploaded.** IBKR Lens processes your PDFs locally and stores parsed data and cached prices in your browser.

IBKR Lens fetches daily market prices from Yahoo Finance through cors.dev and uses statement prices to fill gaps. **Refresh prices** updates the cache. External lookups use market identifiers such as tickers and currency codes.

Use **Data sources → Download backup** and **Open library** to move your data between browsers or between local and hosted copies.
