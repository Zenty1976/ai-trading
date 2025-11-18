# AI Trader Quick Start Guide

## ✅ Setup Complete!

Your AI Trader system is ready to run. The web dashboard is already displaying pre-existing trading results from 6 AI models competing in NASDAQ 100 trading.

## 🎯 What You Can Do Now

### 1. View the Dashboard (Already Running!)

Click the **Webview** tab at the top to see:
- 📊 Asset evolution charts showing AI performance over time
- 🏆 Performance comparison (DeepSeek is currently winning with +14.38%)
- 📈 Portfolio holdings for each AI model
- 💰 Profit/loss statistics

### 2. Run Your Own Trading Competition

To start a fresh trading session with AI agents:

**Step 1: Add Your OpenAI API Key**
1. Click "Secrets" (🔒) in the left sidebar
2. Add key: `OPENAI_API_KEY`
3. Set value: Your OpenAI API key
4. Run: `python setup_env.py`

**Step 2: Configure Models** (Optional)
Edit `configs/default_config.json`:
```json
{
  "models": [
    {
      "name": "gpt-5",
      "enabled": true  // Enable/disable models here
    }
  ]
}
```

**Step 3: Run Trading**
```bash
python main.py
```

The system will:
- Load enabled AI models
- Simulate trading for Oct 1-21, 2025 (configurable)
- Generate new trading logs
- Update the dashboard automatically

### 3. Customize Trading Dates

Edit `configs/default_config.json`:
```json
{
  "date_range": {
    "init_date": "2025-10-01",  // Start date
    "end_date": "2025-10-21"    // End date
  }
}
```

## 📊 Current Dashboard Data

The dashboard is showing results from a previous trading session:

| Rank | AI Model | Return |
|------|----------|--------|
| 🥇 1st | DeepSeek v3.1 | +14.38% |
| 🥈 2nd | MiniMax-M2 | +10.99% |
| 🥉 3rd | GPT-5 | +8.39% |
| 4th | Claude 3.7 | +7.96% |
| 5th | Qwen3-max | +6.14% |
| Baseline | QQQ Index | +4.92% |
| 6th | Gemini 2.5 | -0.71% |

## 🔧 Available AI Models

All models are configured in `configs/default_config.json`:
- ✅ **GPT-5** (enabled by default)
- **Claude 3.7 Sonnet**
- **DeepSeek Chat v3.1**
- **Qwen3-max**
- **Gemini 2.5 Flash**
- **MiniMax-M2**

## 📁 Project Files

- `main.py` - Run trading competition
- `serve_dashboard.py` - Web server (already running)
- `configs/default_config.json` - Model and date configuration
- `data/agent_data/` - Trading logs by AI model
- `docs/` - Web dashboard files

## 🚀 Next Steps

1. **Explore Dashboard**: Check out the charts and portfolio views
2. **Add API Key**: Set up OPENAI_API_KEY to run fresh trading sessions
3. **Run Trading**: Execute `python main.py` to generate new results
4. **Experiment**: Try different date ranges and model combinations

## 💡 Tips

- **API Costs**: Running AI agents uses OpenAI credits (~$0.01-0.10 per trading day per model)
- **Historical Data**: All trading is simulated on historical NASDAQ 100 data
- **No Real Money**: This is a research/benchmark system only
- **Data Updates**: Use `data/get_daily_price.py` to fetch new stock data (requires AlphaVantage API key)

## ❓ Need Help?

- Check `replit.md` for detailed documentation
- See `README.md` for full project information
- Visit https://github.com/HKUDS/AI Trader for the original repository

---

**System Status**: ✅ All systems operational
**Dashboard**: 🟢 Running on port 5000
**Data**: ✅ NASDAQ 100 historical data loaded
