# AI Trader: Autonomous AI Trading Competition

## Overview

This project is a complete setup of the **AI Trader** system from HKUDS (HKU Data Intelligence Lab). It's an autonomous trading benchmark where multiple AI models compete to trade NASDAQ 100 stocks using only AI decision-making - no human intervention.

### What It Does

- 🤖 **AI Models Trade Autonomously**: Multiple AI models (GPT, Claude, DeepSeek, Qwen, Gemini) compete by making independent trading decisions
- 💰 **Simulated Trading**: Each AI starts with $10,000 and trades NASDAQ 100 stocks based on market data
- 📊 **Live Dashboard**: Real-time web interface showing performance, portfolio positions, and profit/loss
- 🏆 **Performance Tracking**: Compare which AI model performs best over time

## Current Setup

### Installation Status
- ✅ Repository cloned from GitHub
- ✅ Python 3.11 installed
- ✅ All dependencies installed (langchain, fastmcp, pandas, numpy, etc.)
- ✅ Web dashboard server configured and running
- ✅ Historical market data included (NASDAQ 100 stocks)

### Files Structure
```
/
├── agent/              # AI trading agent implementations
├── agent_tools/        # MCP toolchain (trade, price, search, math)
├── configs/            # Configuration files
│   └── default_config.json  # Default agent configuration
├── data/               # Stock price data and trading logs
│   ├── daily_prices_*.json  # Historical NASDAQ 100 data
│   └── agent_data/     # Trading records by AI model
├── docs/               # Web dashboard (HTML/CSS/JS)
│   ├── index.html      # Asset evolution charts
│   └── portfolio.html  # Portfolio analysis
├── prompts/            # AI agent prompts
├── tools/              # Helper utilities
├── main.py             # Main trading system entry point
├── serve_dashboard.py  # Web dashboard server (port 5000)
└── setup_env.py        # Environment setup helper
```

## How to Use

### 1. Configure API Keys

The system requires an **OpenAI API key** to run the AI trading agents. Add it through Replit Secrets:

1. Click on "Secrets" in the left sidebar (🔒 icon)
2. Add: `OPENAI_API_KEY` with your OpenAI API key

**Required APIs**:
- `ALPACA_API_KEY` - Your Alpaca Markets API Key ID
- `ALPACA_SECRET_KEY` - Your Alpaca Markets Secret Key

**Optional APIs**:
- `ALPHAADVANTAGE_API_KEY` - For AlphaVantage stock data (alternative provider)
- `FINNHUB_API_KEY` - For Finnhub data (limited free tier)
- `JINA_API_KEY` - For market news and research

**Stock Data Provider Configuration**:
The system uses **Alpaca Markets** for stock data (IEX feed, free tier).

**Provider Options** (configure in `configs/default_config.json`):
- `"alpaca"` - **Default** Free IEX data, 5 years history, all 101 NASDAQ symbols ✅
- `"alphavantage"` - 500 calls/day free, requires separate API key
- `"finnhub"` - Limited free tier (paid plan needed for US candles)

**Note:** Alpaca free tier requires 15+ days old data. System configured for October 1-18, 2024.

After adding secrets, run:
```bash
python setup_env.py
```

### Data Cleanup (Fresh Start)

**Rens stock data og logs (behold agent data):**
```bash
python cleanup_data.py --confirm
```

**Fuld reset (slet ALT inkl. alle agent træningsdata):**
```bash
python cleanup_data.py --confirm --all
```

**Manuel sletning af enkelte agents:**
```bash
# Slet kun bestemte agents (f.eks. GPT-5, Claude)
cd data/agent_data
rm -rf gpt-5 claude-3.7-sonnet gemini-2.5-flash
# Behold deepseek-chat-v3.1
```

Efter cleanup skal du evt. hente stock data igen:
```bash
cd data && python -c "from get_daily_price import all_nasdaq_100_symbols, get_daily_price; [get_daily_price(s) for s in all_nasdaq_100_symbols]"
```

### 2. View the Dashboard

The web dashboard is already running! Click the "Webview" tab or visit the URL shown in the console. The dashboard shows:
- Asset evolution over time for each AI model
- Performance comparison charts
- Portfolio holdings and positions
- Trading statistics

### 3. Run the Trading System

To start AI trading competition:

```bash
# Run with default configuration (config/default_config.json)
python main.py

# Or specify a custom config
python main.py --config path/to/config.json
```

The system will:
1. Load enabled AI models from configuration
2. Simulate trading for the specified date range
3. Generate trading logs in `data/agent_data/`
4. Update the dashboard with results

### 4. Configure Trading Models

Edit `configs/default_config.json` to:
- Enable/disable specific AI models (set `"enabled": true/false`)
- Change trading date range (`init_date`, `end_date`)
- Adjust agent parameters (max steps, initial cash, etc.)

**Available AI Models:**
- GPT-5 (OpenAI)
- Claude 3.7 (Anthropic)
- DeepSeek Chat v3.1
- Qwen3-max
- Gemini 2.5 Flash
- MiniMax-M2

## Recent Changes

### Latest Update: November 18, 2025 (Session 3)
- 🔄 **ALPACA BI-DIRECTIONAL SYNC**: Real Trading now fully syncs with Alpaca Paper Trading in both directions
  - **What it does**: Real Trading becomes a frontend to Alpaca Paper Trading with complete data synchronization
  - **Two-way sync**:
    1. **Outbound**: All buy/sell trades submitted to Alpaca Paper Trading API
    2. **Inbound**: Portfolio positions, account balance, and order history synced back from Alpaca to app
  - **Manual sync**: New "Sync with Alpaca" button in Settings tab (Real Trading > Settings)
    - Fetches account info, positions, and closed orders from Alpaca
    - Overwrites local portfolio.json and trades.jsonl with exact Alpaca data
    - Shows import stats: trades imported, positions count, portfolio value
  - **Auto-sync**: After every buy/sell trade, app automatically syncs latest data from Alpaca
    - Ensures local data always matches Alpaca's state
    - Prevents data drift between systems
  - **Implementation**:
    - Extended `tools/alpaca_sync.py` with `sync_from_alpaca()` function
    - Added `import_alpaca_data()` in `tools/real_trading_ledger.py` for atomic file writes
    - Created `/api/real-trading/sync-alpaca` POST endpoint
    - Added sync button UI in `docs/real-trading-settings.html`
    - Auto-sync integrated after trade execution in `serve_dashboard.py`
  - **Data flow**: Submit order to Alpaca → Auto-sync from Alpaca → Update local files
  - **Paper Trading**: $100,000 virtual capital in Alpaca's sandbox environment
  - **Error handling**: Graceful degradation - app continues working even if Alpaca API unavailable
  - **Files affected**: `tools/alpaca_sync.py`, `tools/real_trading_ledger.py`, `serve_dashboard.py`, `docs/real-trading-settings.html`, `docs/assets/js/real-trading-settings.js`
  - **Result**: Real Trading portfolio and trades always match Alpaca Paper Trading exactly! 🎯

### Earlier Update: November 18, 2025 (Session 2)
- 📊 **REAL TRADING GRAPH FIXES**: Complete Real Trading performance chart overhaul
  - **Problem 1 - Training data mixed with Real Trading**: Removed accidental training trade from Real Trading ledger
  - **Problem 2 - Portfolio value not showing on graph**: Fixed getPrice() to look backwards through price history when today's data unavailable
  - **Problem 3 - QQQ benchmark not visible**: QQQ now starts same day as portfolio (day before first trade) with same baseline value
  - **Problem 4 - Hardcoded values**: Removed ALL hardcoded dates ('2025-01-01') and values (10000)
  - **Solutions**:
    - QQQ starts from `portfolio.history[0].date` (day before first trade) normalized to same starting capital
    - Portfolio value uses most recent market close price when today's data unavailable
    - No-trade baseline uses current year dynamically: `new Date().getFullYear() + '-01-01'`
    - Starting capital derived from portfolio/trades, never hardcoded
  - **Files affected**: `docs/assets/js/real-trading-chart.js`, `data/real_trading/trades.jsonl`
  - **Result**: Graph correctly shows portfolio decline from $10,000 → $9,908.57 with QQQ benchmark comparison
- 🎨 **BRANDING UPDATE**: Removed all hyphens from "AI-Trader" → "AI Trader" throughout project
  - **Updated files**: README.md, replit.md, serve_dashboard.py, QUICK_START.md, all HTML files, and more
  - **Result**: Cleaner, more professional branding across entire application
- 🤖 **AI RECOMMENDATION IMPROVEMENTS**: Simplified date display and fixed stale data issue
  - **Problem 1 - Confusing dual dates**: UI showed both "Requested: 2025-11-18" AND "Using data from: 2025-11-17"
    - **Solution**: Display only ONE timestamp - the actual date/time of price data
    - **Format**: "Market prices as of: 2025-11-18 14:30 ET" (today) or "2025-11-17 16:00 ET" (historical)
  - **Problem 2 - Stale data**: System fetched fresh data but didn't use it
    - **Root cause**: `fetch_latest_stock_prices` wrote to `daily_prices_*.json` files, but `get_open_prices()` reads from `merged.jsonl` which wasn't updated
    - **Solution**: Added automatic merge step - after fetching, call `merge_jsonl.py` to merge fresh data into `merged.jsonl`
    - **Data priority**: Today's fresh data > requested date > most recent available (10-day fallback)
  - **Files affected**:
    - `serve_dashboard.py` - Added merge step, simplified timestamp display, improved data prioritization
  - **Result**: AI recommendations now use today's prices when available and show clear, simple timestamp
  - **Why it matters**: Users get the most current market data for trading decisions with no confusion about which date is being used!

### Earlier Update: November 18, 2025 (Session 1)
- 📊 **QQQ BENCHMARK FULLY FIXED**: Real Trading Performance Overview chart now displays market benchmark
  - **Problem 1 - Data Coverage**: QQQ data was 2025-03-10 to 2025-11-17, but portfolio baseline is 2024-10-01 (no overlap!)
    - **Solution**: Updated `data/get_daily_price.py` to download QQQ with fixed start date (2024-01-01)
    - **Data source**: Yahoo Finance (yfinance) - free historical data, bypassing Alpaca restrictions
    - **Coverage**: QQQ now spans 2024-01-02 to 2025-11-17 (472 days)
  - **Problem 2 - Frontend Parsing**: JavaScript failed to read QQQ data structure correctly
    - **Root cause**: Code iterated over Object.keys(rawData) returning ["Meta Data", "Time Series (Daily)"] instead of dates
    - **Result**: prices[date].open was undefined → startPrice became NaN → entire dataset NaN → Chart.js silently omitted line
    - **Solution**: Extract timeSeries from rawData['Time Series (Daily)'] before iterating, add parseFloat() and NaN validation
  - **Files affected**:
    - `data/get_daily_price.py` - Fixed date range logic for QQQ symbol
    - `data/Adaily_prices_QQQ.json` - Downloaded fresh data (2024-01-02 to 2025-11-17)
    - `docs/assets/js/real-trading-chart.js` - Fixed loadQQQData() to parse Alpha Vantage format correctly
  - **Result**: QQQ benchmark (gray dashed line) now displays correctly on chart for performance comparison
  - **Why it matters**: Investors can now compare portfolio performance (+9.59%) against NASDAQ 100 benchmark (+~20%) to evaluate AI trading strategy effectiveness!

### Previous Update: November 7, 2025
- 🧠 **GPT-4o MEMORY SYSTEM**: AI can now learn from previous trading days!
  - **JSONL file-based storage**: All GPT-4o reasoning, observations, and decisions stored in `data/agent_data/{agent}/reasoning/reasoning.jsonl`
  - **Persistent learning**: GPT-4o receives last 15 days of its own reasoning in system prompt for context
  - **Dashboard visualization**: Complete reasoning history visible in "Agent Portfolio" tab with:
    - Trading decision summary for each day
    - Key observations extracted from GPT-4o's analysis
    - Full reasoning text (collapsible) showing complete thought process
  - **Security hardening**:
    - Agent name sanitization prevents directory traversal attacks
    - Atomic file writes prevent data corruption (uses tempfile)
    - Robust error handling skips malformed JSONL lines
    - XSS-safe rendering using textContent (all GPT output treated as plain text)
  - **Verbose logging**: System prints reasoning history sent to GPT-4o for debugging
  - **Incremental training**: System automatically continues from last processed date without retraining
  - **Files affected**:
    - `tools/reasoning_storage.py` - JSONL file utilities for storing/retrieving reasoning (with security hardening)
    - `agent/base_agent/base_agent.py` - Extracts and saves reasoning after each trading day
    - `prompts/agent_prompt.py` - Includes reasoning history in system prompt (with verbose logging)
    - `serve_dashboard.py` - API endpoint `/api/agent-reasoning/{agent_name}` (reads from JSONL files)
    - `docs/portfolio.html`, `docs/assets/js/portfolio.js`, `docs/assets/css/styles.css` - Dashboard UI
  - **Why it matters**: GPT-4o can now identify patterns, remember market trends, and build on previous learnings instead of starting fresh each day!
  - **Design choice**: JSONL format for consistency with existing system (position.jsonl, trade_history.jsonl)

### Previous Update: November 4, 2025
- ✅ **SYSTEM FULLY OPERATIONAL**: GPT-4o trading successfully with correct dates
  - **Active model**: GPT-4o (OpenAI credits working)
  - **Trading period**: October 1-18, 2024 (13 trading days)
  - **First trades executed**: NVDA, AAPL, TSLA positions opened
  - **Performance tracking**: Dashboard updating in real-time
- 🔧 **CENTRALIZED DATE CONFIGURATION**: All hardcoded dates removed
  - **All scripts now read from `configs/default_config.json`**:
    - `data/get_daily_price.py` - Uses config date_range for Alpaca requests
    - `data/get_interdaily_price.py` - Uses config date_range for intraday data
    - `agent/base_agent/base_agent.py` - Requires init_date from config (no default)
    - `main.py` - Reads dates from config and passes to agents
  - **Single source of truth**: Change dates once in config, everything updates
  - **Validation**: BaseAgent will error if init_date not provided from config
- 🐛 **CRITICAL FIX**: Fixed hardcoded 2025 date bug causing $0.00 prices
  - **Root cause**: Hardcoded dates in multiple files instead of using config
  - **Impact**: Agents looked for 2025 stock prices, but data was from 2024
  - **Fixed**: All dates now centralized in `default_config.json`
- ✅ **Alpaca Markets Integration**: Now using Alpaca Markets for stock data (IEX feed)
  - **Free tier**: 5 years historical data from IEX exchange
  - **Supports all 101 NASDAQ symbols**: Bulk requests work perfectly
- ⚠️ **OpenRouter Models**: DeepSeek/Qwen require OpenRouter API key (not configured)
  - Use GPT-4o instead (works with existing OpenAI credits)
- ✅ **Verified Pricing**: All trades now use correct stock prices from Alpaca
- 📅 **Trading Period**: October 1-18, 2024 (configured in `default_config.json`)

## User Preferences

- **Language**: Danish (responds in Danish)
- **Development Approach**: Quick setup and deployment
- **Focus**: Get both trading system and web interface running
- **Stack**: Python 3.11, MCP toolchain, static web dashboard
- **AI Model**: Wants GPT-5 (waiting for API access/credits)
- **Trading Period**: October 2-22, 2025

## Project Architecture

### Core Components

1. **Base Agent** (`agent/base_agent/`)
   - Autonomous AI trading logic
   - Tool-based decision making using MCP
   - No hardcoded strategies - pure AI reasoning
   - Reasoning extraction and storage to database

2. **MCP Toolchain** (`agent_tools/`)
   - `tool_trade.py` - Buy/sell execution
   - `tool_get_price_local.py` - Price queries from local data
   - `tool_jina_search.py` - Market intelligence search
   - `tool_math.py` - Financial calculations

3. **Data System** (`data/`)
   - Historical NASDAQ 100 price data (JSON format)
   - Agent trading logs organized by model name (JSONL format)
   - All data stored in files for consistency and easy inspection
   - Merged dataset for analysis

4. **Memory System** (`tools/reasoning_storage.py`)
   - Stores GPT-4o's reasoning, observations, and decisions in JSONL files
   - File location: `data/agent_data/{agent}/reasoning/reasoning.jsonl`
   - Provides context to GPT-4o from previous trading days
   - Enables learning and pattern recognition across sessions
   - Secure implementation:
     - Agent name sanitization (alphanumeric + hyphens only)
     - Atomic file writes prevent corruption
     - Robust error handling for malformed data
     - XSS-safe dashboard rendering

5. **Web Dashboard** (`docs/`)
   - Static HTML/CSS/JS interface
   - Chart.js for visualizations
   - Real-time data loading from agent logs
   - Reasoning history timeline in Agent Portfolio tab

### Configuration System

**Environment Variables** (via Replit Secrets):
- `OPENAI_API_KEY` - Required for AI agents
- `ALPHAADVANTAGE_API_KEY` - Optional for data updates
- `JINA_API_KEY` - Optional for market research

**Agent Configuration** (`configs/default_config.json`):
- Model selection and parameters
- Trading date ranges
- Initial capital and risk limits

## Next Steps

1. ✅ **Setup Complete** - System is ready to run
2. 🔑 **Add API Keys** - Configure OPENAI_API_KEY in Secrets
3. ▶️ **Run Trading** - Execute `python main.py` to start competition
4. 📊 **View Results** - Watch the dashboard update with trading activity
5. 🔧 **Customize** - Adjust configs to test different scenarios

## Important Notes

- **Demo Data Included**: The repository includes pre-run trading data, so the dashboard shows results immediately
- **API Costs**: Running AI agents will consume API credits (OpenAI charges per request)
- **Historical Replay**: The system simulates trading on historical data (2025-10-01 to 2025-10-21 by default)
- **No Real Money**: This is a research/benchmark system - no actual trading occurs
- **Data Updates**: Stock price data can be updated using `data/get_daily_price.py` (requires AlphaVantage API key)

## Troubleshooting

**Dashboard not loading?**
- Check if the workflow is running (should see "Dashboard: running")
- Restart workflow: `python serve_dashboard.py`

**MCP Services not working?**
- Services must be running before AI agents can function
- Check workflow: "MCP Services" should be running
- Services run on ports 8000-8003 (Math, Search, Trade, Price)

**AI agents not working?**
- Ensure OPENAI_API_KEY is set in Replit Secrets
- Run `python setup_env.py` to regenerate .env file
- Check main.py for error messages

**"Error code: 429 - exceeded quota"?**
- Your OpenAI account needs API credits
- Visit https://platform.openai.com/settings/organization/billing
- Add payment method and purchase credits
- For GPT-5: Verify model access on your account tier

**No trading data showing?**
- Pre-existing data is in `data/agent_data/`
- Run main.py to generate new trading sessions
- Refresh browser to reload dashboard data

## Resources

- **Original Repository**: https://github.com/HKUDS/AI Trader
- **Live Demo**: https://hkuds.github.io/AI Trader/
- **Documentation**: See README.md for detailed information

---

*Last Updated: October 29, 2025*
*Project Status: Setup Complete - Ready to Run*
