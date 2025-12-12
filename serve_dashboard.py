#!/usr/bin/env python3
"""
Simple HTTP server to serve the AI Trader web dashboard
"""
import http.server
import socketserver
import os
import json
import subprocess
import threading
import glob
import sys
import shutil
from pathlib import Path
from datetime import datetime

# Add project root to path for imports
sys.path.insert(0, os.getcwd())
from tools.reasoning_storage import get_all_reasoning_for_agent
from tools.price_tools import get_open_prices, fetch_latest_stock_prices, get_latest_available_date, get_ohlcv_last_n_days
from data.get_daily_price import all_nasdaq_100_symbols
from tools.real_trading_ledger import RealTradingLedger
from tools.saxo_sync import saxo_sync
from tools.auto_scheduler import get_scheduler

# Configuration
PORT = 5000
DIRECTORY = "docs"
CONFIG_PATH = "configs/default_config.json"

# Global state for async processes
stock_update_state = {
    'status': 'idle',  # idle, running, completed, error
    'progress': 0,
    'total': 0,
    'current': 0,
    'current_symbol': '',
    'message': '',
    'error': None
}

analysis_state = {
    'status': 'idle',  # idle, running, completed, error
    'process': None,
    'logs': [],
    'error': None,
    'progress': 0,
    'total_steps': 0,
    'current_step': 0,
    'current_model': '',
    'current_day': ''
}

# Initialize Real Trading Ledger (global, shared by all agents)
real_trading_ledger = RealTradingLedger()

class MyHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)
    
    def end_headers(self):
        # Add CORS headers for development
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()
    
    def validate_config(self, config):
        """Validate configuration structure and values"""
        try:
            # Check required top-level keys
            required_keys = ['stock_data_provider', 'date_range', 'models']
            for key in required_keys:
                if key not in config:
                    return f"Missing required field: {key}"
            
            # Validate stock_data_provider
            valid_providers = ['saxobank', 'yfinance', 'finnhub', 'alphavantage']
            if config['stock_data_provider'] not in valid_providers:
                return f"Invalid stock_data_provider. Must be one of: {', '.join(valid_providers)}"
            
            # Validate date_range
            date_range = config.get('date_range', {})
            if not isinstance(date_range, dict):
                return "date_range must be an object"
            
            if 'init_date' not in date_range or 'end_date' not in date_range:
                return "date_range must contain init_date and end_date"
            
            # Validate date format (YYYY-MM-DD)
            import re
            date_pattern = r'^\d{4}-\d{2}-\d{2}$'
            if not re.match(date_pattern, date_range['init_date']):
                return "init_date must be in YYYY-MM-DD format"
            if not re.match(date_pattern, date_range['end_date']):
                return "end_date must be in YYYY-MM-DD format"
            
            # Validate models array
            if not isinstance(config.get('models'), list):
                return "models must be an array"
            
            if len(config['models']) == 0:
                return "models array cannot be empty"
            
            # Validate each model object
            for idx, model in enumerate(config['models']):
                if not isinstance(model, dict):
                    return f"Model at index {idx} must be an object"
                if 'name' not in model:
                    return f"Model at index {idx} is missing 'name' field"
                if 'enabled' not in model:
                    return f"Model at index {idx} is missing 'enabled' field"
                if not isinstance(model['enabled'], bool):
                    return f"Model at index {idx} 'enabled' must be true or false"
            
            return None  # No errors
        except Exception as e:
            return f"Validation error: {str(e)}"
    
    def generate_ai_recommendations(self, stocks, agent):
        """Generate AI recommendations using EXACT automode format (no portfolio data)"""
        import openai
        import sys
        import json
        from pathlib import Path
        from datetime import datetime
        import pytz
        from collections import defaultdict
        
        # Import required tools
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from tools.price_tools import fetch_latest_stock_prices, get_ohlcv_last_n_days, get_latest_available_date
        
        try:
            # Step 1: Get latest available date  
            from tools.price_tools import get_latest_available_date, get_open_prices
            latest_date = get_latest_available_date()
            if not latest_date:
                return {"success": False, "error": "No market data available"}
            
            # Step 2: Fetch latest stock prices for selected stocks
            print(f"📊 Fetching market data for: {', '.join(stocks)}")
            fetch_result = fetch_latest_stock_prices(symbols=stocks, include_today=True)
            
            # Step 3: Get prices from merged.jsonl (same as automode)
            prices = get_open_prices(latest_date, stocks)
            
            # Check if we have at least some valid prices
            valid_prices = {k: v for k, v in prices.items() if v is not None}
            if not valid_prices:
                return {"success": False, "error": f"No price data available for selected stocks on {latest_date}. Please verify ticker symbols are correct (e.g., AAPL not APPL)."}
            
            print(f"   ✅ Using price data from: {latest_date}")
            if len(valid_prices) < len(stocks):
                invalid_symbols = [s for s in stocks if f"{s}_price" not in valid_prices]
                print(f"   ⚠️  No data available for: {', '.join(invalid_symbols)}")
            
            # Step 4: Get OHLCV data for last 20 days (for technical indicators)
            ohlcv_data = get_ohlcv_last_n_days(symbols=stocks, n_days=20)
            
            # Step 4: Load Prompt's own recommendation history
            history_file = Path("data/prompt/recommendation_history.jsonl")
            history_file.parent.mkdir(parents=True, exist_ok=True)
            
            # Read existing history
            history_entries = []
            if history_file.exists():
                with open(history_file, 'r') as f:
                    for line in f:
                        if line.strip():
                            history_entries.append(json.loads(line))
            
            # Build reasoning context from Prompt's own history
            if history_entries:
                # Group by date and get latest entry per date
                entries_by_date = defaultdict(list)
                for entry in history_entries:
                    entry_date = entry.get('date', '')
                    if entry_date:
                        entries_by_date[entry_date].append(entry)
                
                # Get latest entry for each date
                latest_per_date = {}
                for date_key, entries in entries_by_date.items():
                    latest_per_date[date_key] = max(entries, key=lambda x: x.get('timestamp', ''))
                
                # Sort dates descending and get last 3 days for context
                sorted_dates = sorted(latest_per_date.keys(), reverse=True)[:3]
                
                # Build Recent Market Context (last 3 days)
                market_context_lines = []
                for date_key in reversed(sorted_dates):  # Show oldest to newest
                    entry = latest_per_date[date_key]
                    structured = entry.get('structured_data', {})
                    market_overview = structured.get('market_overview', 'No context')
                    market_context_lines.append(f"{date_key}: {market_overview}")
                
                # Build summary of previous decisions - ONLY for currently selected stocks
                previous_summaries = []
                # Normalize to uppercase for comparison
                selected_symbols = set(s.upper() for s in stocks)
                
                for date_key in sorted(latest_per_date.keys())[-4:]:  # Last 4 days
                    entry = latest_per_date[date_key]
                    structured = entry.get('structured_data', {})
                    recommendations = structured.get('recommendations', [])
                    
                    if recommendations:
                        # Filter to only show recommendations for currently selected stocks
                        # Normalize symbol to uppercase for comparison
                        relevant_recs = [rec for rec in recommendations 
                                       if rec.get('symbol', '').upper() in selected_symbols]
                        
                        if relevant_recs:  # Only add if there are relevant recommendations
                            stock_lines = []
                            for rec in relevant_recs[:3]:  # Top 3
                                symbol = rec.get('symbol', '?')
                                action = rec.get('action', '?')
                                reasoning = rec.get('reasoning', 'No reasoning')
                                # Shorten reasoning to max 80 chars
                                reasoning_short = reasoning[:80] + ('...' if len(reasoning) > 80 else '')
                                stock_lines.append(f"  - {symbol} ({action}): {reasoning_short}")
                            
                            previous_summaries.append(f"• {date_key}:\n" + "\n".join(stock_lines))
                
                # Build complete context
                context_parts = []
                if market_context_lines:
                    context_parts.append(f"**Recent Market Context:**\n" + "\n".join(market_context_lines))
                if previous_summaries:
                    context_parts.append(f"\n**Summary of Previous Decisions:**\n" + "\n".join(previous_summaries))
                
                reasoning_context = "\n".join(context_parts) if context_parts else ""
            else:
                reasoning_context = ""
            
            # Step 5: Helper functions (same as automode)
            def calculate_ma(prices, period):
                """Calculate Moving Average for given period"""
                if len(prices) < period:
                    return None
                return sum(prices[-period:]) / period
            
            def calculate_rsi(prices, period=14):
                """Calculate Relative Strength Index"""
                if len(prices) < period + 1:
                    return None
                
                # Calculate price changes
                deltas = [prices[i] - prices[i-1] for i in range(1, len(prices))]
                
                # Separate gains and losses
                gains = [d if d > 0 else 0 for d in deltas[-period:]]
                losses = [-d if d < 0 else 0 for d in deltas[-period:]]
                
                avg_gain = sum(gains) / period
                avg_loss = sum(losses) / period
                
                if avg_loss == 0:
                    return 100
                
                rs = avg_gain / avg_loss
                rsi = 100 - (100 / (1 + rs))
                return rsi
            
            def calculate_percent_change(prices, days=5):
                """Calculate percent change over last N days"""
                if len(prices) < days + 1:
                    return None
                old_price = prices[-days-1]
                new_price = prices[-1]
                if old_price == 0:
                    return None
                return ((new_price - old_price) / old_price) * 100
            
            def determine_trend(price, ma5, ma20, rsi, delta_5d):
                """Determine market trend based on multiple indicators"""
                if price is None or ma5 is None or ma20 is None or rsi is None or delta_5d is None:
                    return "unknown"
                
                if price > ma5 > ma20 and rsi > 60 and delta_5d > 0:
                    return "uptrend"
                elif price < ma5 < ma20 and rsi < 40 and delta_5d < 0:
                    return "downtrend"
                elif abs(ma5 - ma20) / ma20 < 0.01:
                    return "sideways"
                else:
                    # Nuance classification
                    if rsi > 70:
                        return "overbought"
                    elif rsi < 30:
                        return "oversold"
                    elif delta_5d > 2:
                        return "mild uptrend"
                    elif delta_5d < -2:
                        return "mild downtrend"
                    else:
                        return "neutral"
            
            # Step 6: Format market data as compact table (same as automode)
            stock_info_lines = ["Format: SYMBOL | Price | MA5 | MA20 | RSI | Δ5d | Vol(M) | Trend"]
            
            for symbol in stocks:
                # Get price from merged.jsonl
                price_key = f"{symbol}_price"
                price = prices.get(price_key)
                
                if price is None:
                    # Fallback - no price data available
                    stock_info_lines.append(f"{symbol} | N/A | N/A | N/A | N/A | N/A | N/A | unknown")
                    continue
                
                # Get OHLCV history for technical indicators
                ohlcv_history = ohlcv_data.get(symbol, [])
                
                if ohlcv_history:
                    # Calculate trend indicators from close prices
                    close_prices = [bar['close'] for bar in ohlcv_history]
                    latest_bar = ohlcv_history[-1]
                    
                    ma5 = calculate_ma(close_prices, 5)
                    ma20 = calculate_ma(close_prices, 20)
                    rsi = calculate_rsi(close_prices, 14)
                    pct_change_5d = calculate_percent_change(close_prices, 5)
                    
                    # Volume in millions
                    vol_millions = latest_bar['volume'] / 1_000_000
                    
                    # Determine trend
                    trend = determine_trend(price, ma5, ma20, rsi, pct_change_5d)
                    
                    # Format compact line
                    ma5_str = f"{ma5:.1f}" if ma5 is not None else "N/A"
                    ma20_str = f"{ma20:.1f}" if ma20 is not None else "N/A"
                    rsi_str = f"{rsi:.1f}" if rsi is not None else "N/A"
                    delta_str = f"{pct_change_5d:+.1f}%" if pct_change_5d is not None else "N/A"
                    
                    stock_info_lines.append(
                        f"{symbol} | {price:.2f} | {ma5_str} | {ma20_str} | {rsi_str} | {delta_str} | {vol_millions:.1f} | {trend}"
                    )
                else:
                    # Have price but no OHLCV history - show price only
                    stock_info_lines.append(f"{symbol} | {price:.2f} | N/A | N/A | N/A | N/A | N/A | unknown")
            
            stock_info = "\n".join(stock_info_lines)
            
            # Step 7: Build AI request (EXACT automode format, NO portfolio)
            request_message = f"""You are an AI market analyst specializing in short-term trading (1–5 days).
Analyze the market and return JSON recommendations (BUY, SELL, HOLD) with reasoning and confidence.

{reasoning_context}

**Market Snapshot**

{stock_info}

**Analysis Guidelines:**
- ONLY provide recommendations for these stocks: {', '.join(stocks)}
- Compare current price vs MA5/MA20 for trend (up = above MA20, down = below).
- RSI <30 = oversold (potential rebound), RSI >70 = overbought (potential pullback).
- Δ5d = short-term momentum (% change last 5 days).
- Favor setups with increasing volume confirming trend direction.
- Only SELL or HOLD existing positions.

IMPORTANT: All your outputs must be concise for machine re-use.
- Limit "market_overview" to max 15 words (e.g., "Tech steady, semis up, energy weak").
- Limit each "reasoning" to 1 sentence (max 20 words).
- Avoid redundant language. Use numeric indicators where possible.

**Return JSON in this format:**
{{
  "market_overview": "Provide a compact, data-efficient market overview (max 15 words). Mention only key sectors and direction (e.g., 'Tech steady, semis up, energy weak').",
  "recommendations": [
    {{
      "company": "Company Name",
      "symbol": "SYMBOL",
      "action": "BUY/SELL/HOLD",
      "quantity": 15,
      "price": 229.52,
      "total_cost": 3442.80,
      "reasoning": "Brief explanation including recent price action/trends"
    }}
  ]
}}"""
            
            # Step 8: Call AI agent
            print(f"🤖 Calling {agent} for recommendations...")
            
            # Support multiple AI providers
            if agent.startswith('gpt'):
                client = openai.OpenAI()
                response = client.chat.completions.create(
                    model=agent,
                    messages=[
                        {"role": "user", "content": request_message}
                    ],
                    temperature=0.7,
                    response_format={"type": "json_object"}
                )
                ai_response = response.choices[0].message.content
            elif agent.startswith('claude'):
                # Anthropic Claude
                import anthropic
                client = anthropic.Anthropic()
                response = client.messages.create(
                    model=agent,
                    max_tokens=2000,
                    temperature=0.7,
                    messages=[
                        {"role": "user", "content": request_message}
                    ]
                )
                ai_response = response.content[0].text
            elif agent.startswith('deepseek'):
                # DeepSeek API (OpenAI-compatible)
                client = openai.OpenAI(
                    api_key=os.environ.get("DEEPSEEK_API_KEY"),
                    base_url="https://api.deepseek.com"
                )
                response = client.chat.completions.create(
                    model="deepseek-chat",
                    messages=[
                        {"role": "user", "content": request_message}
                    ],
                    temperature=0.7,
                    response_format={"type": "json_object"}
                )
                ai_response = response.choices[0].message.content
            else:
                # Default to GPT-4o
                client = openai.OpenAI()
                response = client.chat.completions.create(
                    model='gpt-4o',
                    messages=[
                        {"role": "user", "content": request_message}
                    ],
                    temperature=0.7,
                    response_format={"type": "json_object"}
                )
                ai_response = response.choices[0].message.content
            
            # Step 9: Parse JSON response
            recommendation_json = json.loads(ai_response)
            
            # Step 10: Save to Prompt's own history (separate from Real Trading)
            now_danish = datetime.now(pytz.timezone('Europe/Copenhagen'))
            
            history_entry = {
                "timestamp": now_danish.isoformat(),
                "date": latest_date,
                "agent": agent,
                "request": request_message,
                "response": ai_response,
                "structured_data": recommendation_json
            }
            
            # Save to Prompt's history file (NOT Real Trading history)
            with open(history_file, 'a') as f:
                f.write(json.dumps(history_entry) + '\n')
            
            print(f"✅ Recommendations generated and saved to Prompt history")
            
            # Step 11: Return structured response for frontend
            return {
                "success": True,
                "recommendations": recommendation_json.get('recommendations', []),
                "market_overview": recommendation_json.get('market_overview', ''),
                "request": request_message,
                "agent": agent,
                "timestamp": now_danish.isoformat(),
                "date": latest_date
            }
            
        except Exception as e:
            import traceback
            traceback.print_exc()
            return {"success": False, "error": str(e)}
    
    def do_GET(self):
        # Redirect root URL to Real Trading by default (but allow direct access to index.html)
        if self.path == '/':
            self.send_response(301)
            self.send_header('Location', '/real-trading.html')
            self.end_headers()
            return
        
        if self.path == '/api/config':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            
            try:
                with open(CONFIG_PATH, 'r', encoding='utf-8') as f:
                    config = json.load(f)
                self.wfile.write(json.dumps(config).encode())
            except Exception as e:
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
        
        elif self.path == '/api/stock-data-info':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            
            try:
                # Check for merged.jsonl file
                data_dir = Path('data')
                merged_file = data_dir / 'merged.jsonl'
                
                last_updated = 'Never'
                if merged_file.exists():
                    mtime = os.path.getmtime(merged_file)
                    last_updated = datetime.fromtimestamp(mtime).strftime('%Y-%m-%d %H:%M:%S')
                
                # Get config info
                with open(CONFIG_PATH, 'r', encoding='utf-8') as f:
                    config = json.load(f)
                
                provider = config.get('stock_data_provider', 'Unknown')
                date_range = config.get('date_range', {})
                trading_period = f"{date_range.get('init_date', 'N/A')} to {date_range.get('end_date', 'N/A')}"
                
                response = {
                    'last_updated': last_updated,
                    'provider': provider.capitalize(),
                    'trading_period': trading_period
                }
                self.wfile.write(json.dumps(response).encode())
            except Exception as e:
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
        
        elif self.path == '/api/stock-data-progress':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(stock_update_state).encode())
        
        elif self.path == '/api/analysis-logs':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            
            # Get new logs since last check
            logs = analysis_state['logs'].copy()
            analysis_state['logs'] = []  # Clear logs after sending
            
            response = {
                'status': analysis_state['status'],
                'logs': logs,
                'error': analysis_state['error'],
                'progress': analysis_state['progress'],
                'total_steps': analysis_state['total_steps'],
                'current_step': analysis_state['current_step'],
                'current_model': analysis_state['current_model'],
                'current_day': analysis_state['current_day']
            }
            self.wfile.write(json.dumps(response).encode())
        
        elif self.path == '/api/agents':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            
            try:
                with open(CONFIG_PATH, 'r', encoding='utf-8') as f:
                    config = json.load(f)
                
                agents = [model['name'] for model in config.get('models', []) if model.get('enabled', False)]
                self.wfile.write(json.dumps(agents).encode())
            except Exception as e:
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
        
        elif self.path == '/api/real-trading/portfolio':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            try:
                # Read portfolio.json directly - it's synced from Alpaca with correct values
                portfolio_file = Path("data/real_trading/portfolio.json")
                if portfolio_file.exists():
                    with open(portfolio_file, 'r', encoding='utf-8') as f:
                        portfolio = json.load(f)
                else:
                    # Fallback if file doesn't exist
                    portfolio = real_trading_ledger.get_portfolio()
                self.wfile.write(json.dumps(portfolio).encode())
            except Exception as e:
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
        
        elif self.path == '/api/real-trading/trades':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            try:
                trades = real_trading_ledger.get_trades()
                self.wfile.write(json.dumps(trades).encode())
            except Exception as e:
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
        
        elif self.path == '/api/real-trading/account-type':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            try:
                account_type_info = saxo_sync.get_account_type()
                self.wfile.write(json.dumps(account_type_info).encode())
            except Exception as e:
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
        
        elif self.path == '/api/auth/saxo/login':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            try:
                import random
                import string
                state = ''.join(random.choices(string.ascii_letters + string.digits, k=16))
                auth_url = saxo_sync.get_auth_url(state)
                self.wfile.write(json.dumps({"authUrl": auth_url, "state": state}).encode())
            except Exception as e:
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
        
        elif self.path.startswith('/api/auth/callback'):
            from urllib.parse import urlparse, parse_qs
            parsed = urlparse(self.path)
            params = parse_qs(parsed.query)
            code = params.get('code', [None])[0]
            
            if code:
                result = saxo_sync.exchange_code_for_tokens(code)
                if result.get('success'):
                    self.send_response(302)
                    self.send_header('Location', '/real-trading.html?auth=success')
                    self.end_headers()
                else:
                    self.send_response(302)
                    self.send_header('Location', f'/real-trading.html?auth=error&message={result.get("error", "Unknown error")}')
                    self.end_headers()
            else:
                self.send_response(302)
                self.send_header('Location', '/real-trading.html?auth=error&message=No_code_received')
                self.end_headers()
        
        elif self.path == '/api/auth/saxo/status':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            try:
                is_authenticated = saxo_sync.is_authenticated()
                self.wfile.write(json.dumps({
                    "authenticated": is_authenticated,
                    "broker": "SaxoBank",
                    "is_demo": saxo_sync.is_demo if hasattr(saxo_sync, 'is_demo') else True
                }).encode())
            except Exception as e:
                error_response = {"authenticated": False, "error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
        
        elif self.path == '/api/real-trading/ai-recommendation-history':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            try:
                history_file = Path("data/real_trading/ai_recommendation_history.jsonl")
                history = []
                
                if history_file.exists():
                    with open(history_file, 'r') as f:
                        for line in f:
                            line = line.strip()
                            if line:
                                history.append(json.loads(line))
                
                # Sort by timestamp (newest first)
                history.sort(key=lambda x: x.get('timestamp', ''), reverse=True)
                
                self.wfile.write(json.dumps(history).encode())
            except Exception as e:
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error fetching AI recommendation history: {e}")
        
        elif self.path == '/api/auto-mode/status':
            try:
                scheduler = get_scheduler()
                status = scheduler.get_status()
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps(status).encode())
                
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error getting auto-mode status: {e}")
        
        elif self.path == '/api/prompt/config':
            # GET prompt configuration
            try:
                config_file = Path("data/prompt/recommendation_config.json")
                config_file.parent.mkdir(parents=True, exist_ok=True)
                
                if config_file.exists():
                    with open(config_file, 'r') as f:
                        config_data = json.load(f)
                else:
                    # Default configuration
                    config_data = {
                        "stocks": [],
                        "config": {"agent": "gpt-4o"}
                    }
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps(config_data).encode())
                
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error loading prompt config: {e}")
        
        else:
            super().do_GET()
    
    def do_POST(self):
        if self.path == '/api/save-config':
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            
            try:
                new_config = json.loads(post_data.decode('utf-8'))
                
                validation_error = self.validate_config(new_config)
                if validation_error:
                    self.send_response(400)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    error_response = {"success": False, "error": validation_error}
                    self.wfile.write(json.dumps(error_response).encode())
                    print(f"❌ Validation error: {validation_error}")
                    return
                
                with open(CONFIG_PATH, 'w', encoding='utf-8') as f:
                    json.dump(new_config, f, indent=2, ensure_ascii=False)
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {"success": True, "message": "Configuration saved successfully"}
                self.wfile.write(json.dumps(response).encode())
                print(f"✅ Configuration updated successfully")
            except json.JSONDecodeError as e:
                self.send_response(400)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"success": False, "error": f"Invalid JSON: {str(e)}"}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Invalid JSON: {e}")
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"success": False, "error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error saving configuration: {e}")
        
        elif self.path == '/api/update-stock-data':
            try:
                if stock_update_state['status'] == 'running':
                    self.send_response(400)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    error_response = {"success": False, "error": "Update already in progress"}
                    self.wfile.write(json.dumps(error_response).encode())
                    return
                
                # Start update in background thread
                thread = threading.Thread(target=update_stock_data_task)
                thread.daemon = True
                thread.start()
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {"success": True, "message": "Stock data update started"}
                self.wfile.write(json.dumps(response).encode())
                print(f"🔄 Stock data update started")
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"success": False, "error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error starting stock data update: {e}")
        
        elif self.path == '/api/run-analysis':
            try:
                if analysis_state['status'] == 'running':
                    self.send_response(400)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    error_response = {"success": False, "error": "Analysis already in progress"}
                    self.wfile.write(json.dumps(error_response).encode())
                    return
                
                # Start analysis in background thread
                thread = threading.Thread(target=run_analysis_task)
                thread.daemon = True
                thread.start()
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {"success": True, "message": "Analysis started"}
                self.wfile.write(json.dumps(response).encode())
                print(f"▶️  Trading training started")
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"success": False, "error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error starting training: {e}")
        
        elif self.path == '/api/stop-analysis':
            try:
                if analysis_state['process']:
                    analysis_state['process'].terminate()
                    print(f"⏸️  Training stopped by user")
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {"success": True, "message": "Analysis stopped"}
                self.wfile.write(json.dumps(response).encode())
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"success": False, "error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error stopping training: {e}")
        
        elif self.path == '/api/clear-all-data':
            try:
                # Check if analysis or stock update is running
                if analysis_state['status'] == 'running':
                    self.send_response(400)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    error_response = {
                        "success": False,
                        "error": "Cannot clear data while training is running. Please stop training first."
                    }
                    self.wfile.write(json.dumps(error_response).encode())
                    print(f"❌ Data clear blocked: training is running")
                    return
                
                if stock_update_state['status'] == 'running':
                    self.send_response(400)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    error_response = {
                        "success": False,
                        "error": "Cannot clear data while stock update is running. Please wait for it to complete."
                    }
                    self.wfile.write(json.dumps(error_response).encode())
                    print(f"❌ Data clear blocked: stock update is running")
                    return
                
                print(f"🗑️  Starting data cleanup...")
                
                # Load config to get initial cash value and all configured agents
                with open(CONFIG_PATH, 'r', encoding='utf-8') as f:
                    config = json.load(f)
                initial_cash = config.get('agent_config', {}).get('initial_cash', 10000)
                init_date = config.get('date_range', {}).get('init_date', '2024-10-01')
                configured_models = config.get('models', [])
                
                data_dir = Path('data')
                agent_data_dir = data_dir / 'agent_data'
                
                deleted_items = {
                    'agent_folders': 0,
                    'stock_files': 0,
                    'summary_files': 0
                }
                
                # 1. Clear all existing agent data folders
                if agent_data_dir.exists():
                    for agent_folder in agent_data_dir.iterdir():
                        if agent_folder.is_dir():
                            agent_name = agent_folder.name
                            print(f"  🧹 Clearing data for {agent_name}...")
                            shutil.rmtree(agent_folder)
                            deleted_items['agent_folders'] += 1
                
                # 2. Recreate fresh folders for ALL configured agents in config
                agent_data_dir.mkdir(parents=True, exist_ok=True)
                for model in configured_models:
                    agent_name = model.get('name', '').lower().replace(' ', '-')
                    if not agent_name:
                        continue
                    
                    print(f"  📁 Creating fresh folder for {agent_name}...")
                    agent_folder = agent_data_dir / agent_name
                    agent_folder.mkdir(parents=True, exist_ok=True)
                    
                    # Create position subfolder and initial position.jsonl
                    position_dir = agent_folder / 'position'
                    position_dir.mkdir(exist_ok=True)
                    position_file = position_dir / 'position.jsonl'
                    
                    # Create initial position with correct format matching existing structure
                    initial_position = {
                        'date': init_date,
                        'id': 0,
                        'this_action': {
                            'action': 'no_trade',
                            'symbol': '',
                            'amount': 0
                        },
                        'positions': {
                            'CASH': initial_cash
                        }
                    }
                    
                    with open(position_file, 'w', encoding='utf-8') as f:
                        f.write(json.dumps(initial_position) + '\n')
                    
                    print(f"    ✅ Created {agent_name} with ${initial_cash} initial cash")
                
                # 2. Delete all stock price files
                stock_patterns = ['daily_prices_*.json', 'Adaily_prices_*.json']
                for pattern in stock_patterns:
                    for stock_file in data_dir.glob(pattern):
                        stock_file.unlink()
                        deleted_items['stock_files'] += 1
                
                # 3. Delete merged data
                merged_file = data_dir / 'merged.jsonl'
                if merged_file.exists():
                    merged_file.unlink()
                    deleted_items['summary_files'] += 1
                
                print(f"✅ Data cleanup completed:")
                print(f"  - Agent folders reset: {deleted_items['agent_folders']}")
                print(f"  - Stock files deleted: {deleted_items['stock_files']}")
                print(f"  - Summary files deleted: {deleted_items['summary_files']}")
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {
                    "success": True,
                    "message": "All data cleared successfully",
                    "deleted": deleted_items
                }
                self.wfile.write(json.dumps(response).encode())
                
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"success": False, "error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error clearing data: {e}")
        
        elif self.path.startswith('/api/agent-reasoning/'):
            agent_name = self.path.split('/')[-1]
            try:
                reasoning_data = get_all_reasoning_for_agent(agent_name)
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {
                    "success": True,
                    "agent": agent_name,
                    "reasoning": reasoning_data
                }
                self.wfile.write(json.dumps(response).encode())
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"success": False, "error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error fetching reasoning for {agent_name}: {e}")
        
        elif self.path == '/api/recommendation':
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            
            try:
                request_data = json.loads(post_data.decode('utf-8'))
                agent = request_data.get('agent')
                date = request_data.get('date')
                
                if not agent or not date:
                    self.send_response(400)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    error_response = {"error": "Missing agent or date"}
                    self.wfile.write(json.dumps(error_response).encode())
                    return
                
                print(f"🤖 Getting recommendation for {agent} on {date}...")
                
                # Fetch latest stock prices before generating recommendation
                print("📊 Fetching latest stock prices...")
                price_fetch_result = fetch_latest_stock_prices(all_nasdaq_100_symbols)
                print(f"   {price_fetch_result['message']}")
                if price_fetch_result.get('market_open'):
                    print("   📈 Market is currently open")
                else:
                    print("   🔒 Market is closed")
                
                # Merge fresh data into merged.jsonl so get_open_prices() can read it
                print("📝 Merging fresh data into merged.jsonl...")
                import subprocess
                base_dir = Path(__file__).resolve().parent
                merge_script = base_dir / "data" / "merge_jsonl.py"
                try:
                    subprocess.run(
                        ["python3", str(merge_script)],
                        cwd=str(base_dir / "data"),
                        check=True,
                        capture_output=True,
                        timeout=60
                    )
                    print("   ✅ Data merged successfully")
                except Exception as e:
                    print(f"   ⚠️ Warning: Could not merge data - {str(e)}")
                
                # Determine which date to use for data
                # After fetch+merge, check what's actually in merged.jsonl now
                actual_date = None
                prices = None
                
                # Try to use the most recent available data (which may include fresh today's data)
                latest_date = get_latest_available_date(from_date=None, max_lookback_days=1)
                
                if latest_date:
                    prices = get_open_prices(latest_date, all_nasdaq_100_symbols)
                    if prices:
                        actual_date = latest_date
                        print(f"   ✅ Using most recent available data: {latest_date}")
                
                # If that failed, try requested date specifically
                if not prices:
                    prices = get_open_prices(date, all_nasdaq_100_symbols)
                    if prices:
                        actual_date = date
                        print(f"   ✅ Using data from requested date: {date}")
                
                # If still no data, expand search window
                if not prices:
                    print(f"⚠️  No price data available for {date}, searching for older data...")
                    latest_date = get_latest_available_date(from_date=date, max_lookback_days=10)
                    
                    if not latest_date:
                        self.send_response(400)
                        self.send_header('Content-type', 'application/json')
                        self.end_headers()
                        error_response = {"error": f"No price data available for {date} or the past 10 trading days. Please download stock data first."}
                        self.wfile.write(json.dumps(error_response).encode())
                        return
                    
                    actual_date = latest_date
                    prices = get_open_prices(latest_date, all_nasdaq_100_symbols)
                    print(f"   ✅ Using data from fallback date: {latest_date}")
                
                # Get Real Trading portfolio (NOT Training positions)
                portfolio = real_trading_ledger.get_portfolio()
                current_positions = {'CASH': portfolio['cash']}
                
                # Get all Real Trading trades to find purchase history
                trades = real_trading_ledger.get_trades()
                
                # Sort trades by timestamp to process chronologically
                trades_sorted = sorted(trades, key=lambda t: t['timestamp'])
                
                # Build position info with purchase details using FIFO cost basis
                position_details = {}
                for symbol, current_quantity in portfolio['positions'].items():
                    # Get all trades for this symbol in chronological order
                    symbol_trades = [t for t in trades_sorted if t['symbol'] == symbol]
                    
                    if symbol_trades:
                        # Calculate cost basis using FIFO (First In, First Out)
                        lots = []  # List of (quantity, price, date) tuples for remaining shares
                        
                        for trade in symbol_trades:
                            if trade['action'] == 'buy':
                                # Add new lot
                                lots.append({
                                    'quantity': trade['quantity'],
                                    'price': trade['price'],
                                    'date': trade['date'],
                                    'timestamp': trade['timestamp']
                                })
                            elif trade['action'] == 'sell':
                                # Remove shares using FIFO
                                remaining_to_sell = trade['quantity']
                                while remaining_to_sell > 0 and lots:
                                    if lots[0]['quantity'] <= remaining_to_sell:
                                        # Remove entire first lot
                                        remaining_to_sell -= lots[0]['quantity']
                                        lots.pop(0)
                                    else:
                                        # Partially reduce first lot
                                        lots[0]['quantity'] -= remaining_to_sell
                                        remaining_to_sell = 0
                        
                        # Calculate weighted average cost basis from remaining lots
                        if lots:
                            total_cost = sum(lot['quantity'] * lot['price'] for lot in lots)
                            total_quantity = sum(lot['quantity'] for lot in lots)
                            avg_price = total_cost / total_quantity if total_quantity > 0 else 0
                            earliest_held_date = min(lot['date'] for lot in lots)
                            earliest_held_timestamp = min(lot['timestamp'] for lot in lots)
                            
                            position_details[symbol] = {
                                'quantity': current_quantity,
                                'avg_price': avg_price,
                                'purchase_date': earliest_held_date,
                                'purchase_timestamp': earliest_held_timestamp
                            }
                        else:
                            # No lots remaining (shouldn't happen if portfolio has this position)
                            position_details[symbol] = {
                                'quantity': current_quantity,
                                'avg_price': 0,
                                'purchase_date': 'Unknown'
                            }
                        
                        current_positions[symbol] = current_quantity
                    else:
                        # Fallback if no trade history found
                        position_details[symbol] = {
                            'quantity': current_quantity,
                            'avg_price': 0,
                            'purchase_date': 'Unknown'
                        }
                        current_positions[symbol] = current_quantity
                
                # Get ONLY Real Trading reasoning (NOT Training - they have separate portfolios)
                from tools.reasoning_storage import get_real_trading_reasoning, save_real_trading_reasoning
                real_trading_history = get_real_trading_reasoning(agent.lower().replace(' ', '-'))
                
                # Filter to include dates up to and including current date
                reasoning_data = [r for r in real_trading_history if r['date'] <= date]
                
                import openai
                openai_client = openai.OpenAI()
                
                # Format reasoning context (Real Trading decisions only) - compact summary
                if reasoning_data:
                    # Group by date and get latest entry per date (based on created_at)
                    from collections import defaultdict
                    entries_by_date = defaultdict(list)
                    for entry in reasoning_data:
                        entries_by_date[entry['date']].append(entry)
                    
                    # Get latest entry for each date
                    latest_per_date = {}
                    for date_key, entries in entries_by_date.items():
                        latest_per_date[date_key] = max(entries, key=lambda x: x.get('created_at', ''))
                    
                    # Sort dates descending and get last 3 days
                    sorted_dates = sorted(latest_per_date.keys(), reverse=True)[:3]
                    
                    # Build Recent Market Context (last 3 days)
                    market_context_lines = []
                    for date_key in reversed(sorted_dates):  # Show oldest to newest
                        entry = latest_per_date[date_key]
                        summary = entry.get('reasoning_summary', 'No context')
                        market_context_lines.append(f"{date_key}: {summary}")
                    
                    # Build summary of previous decisions - show stock recommendations
                    previous_summaries = []
                    for date_key in sorted(latest_per_date.keys())[-5:-1]:  # Last 4 days (excluding most recent)
                        entry = latest_per_date[date_key]
                        stock_recs = entry.get('stock_recommendations', [])
                        
                        if stock_recs:
                            # Show stock recommendations with reasoning
                            stock_lines = []
                            for stock in stock_recs[:3]:  # Top 3 stocks
                                symbol = stock.get('symbol', '?')
                                action = stock.get('action', '?')
                                reasoning = stock.get('reasoning', 'No reasoning')
                                # Shorten reasoning to max 80 chars
                                reasoning_short = reasoning[:80] + ('...' if len(reasoning) > 80 else '')
                                stock_lines.append(f"  - {symbol} ({action}): {reasoning_short}")
                            
                            previous_summaries.append(f"• {date_key}:\n" + "\n".join(stock_lines))
                    
                    # Build complete context
                    context_parts = [f"**Recent Market Context:**\n" + "\n".join(market_context_lines)]
                    if previous_summaries:
                        context_parts.append(f"\n**Summary of Previous Real Trading Decisions:**\n" + "\n".join(previous_summaries))
                    
                    reasoning_context = "\n".join(context_parts)
                else:
                    reasoning_context = "No previous real trading decisions yet."
                
                # ============================================
                # Helper functions for trend indicators
                # ============================================
                def calculate_ma(prices, period):
                    """Calculate Moving Average for given period"""
                    if len(prices) < period:
                        return None
                    return sum(prices[-period:]) / period
                
                def calculate_rsi(prices, period=14):
                    """Calculate Relative Strength Index"""
                    if len(prices) < period + 1:
                        return None
                    
                    # Calculate price changes
                    deltas = [prices[i] - prices[i-1] for i in range(1, len(prices))]
                    
                    # Separate gains and losses
                    gains = [d if d > 0 else 0 for d in deltas[-period:]]
                    losses = [-d if d < 0 else 0 for d in deltas[-period:]]
                    
                    avg_gain = sum(gains) / period
                    avg_loss = sum(losses) / period
                    
                    if avg_loss == 0:
                        return 100
                    
                    rs = avg_gain / avg_loss
                    rsi = 100 - (100 / (1 + rs))
                    return rsi
                
                def calculate_percent_change(prices, days=5):
                    """Calculate percent change over last N days"""
                    if len(prices) < days + 1:
                        return None
                    old_price = prices[-days-1]
                    new_price = prices[-1]
                    if old_price == 0:
                        return None
                    return ((new_price - old_price) / old_price) * 100
                
                # Format current time and price data timestamp
                from datetime import datetime as dt
                import pytz
                eastern = pytz.timezone('US/Eastern')
                now_eastern = dt.now(eastern)
                
                # Determine timestamp to show based on actual_date
                if actual_date == now_eastern.strftime("%Y-%m-%d"):
                    # Today's data - show current ET time
                    price_timestamp = now_eastern.strftime("%Y-%m-%d %H:%M ET")
                    price_date_info = f"(Market prices as of: {price_timestamp})"
                else:
                    # Historical data - show market close time (4:00 PM ET)
                    price_timestamp = f"{actual_date} 16:00 ET"
                    price_date_info = f"(Market prices as of: {price_timestamp})"
                
                # Get OHLCV data for last 20 days for better market analysis
                print("📊 Fetching 20-day OHLCV data for market analysis...")
                ohlcv_data = get_ohlcv_last_n_days(all_nasdaq_100_symbols, n_days=20)
                
                # Helper function to determine trend
                def determine_trend(price, ma5, ma20, rsi, delta_5d):
                    """Determine market trend based on multiple indicators"""
                    if price is None or ma5 is None or ma20 is None or rsi is None or delta_5d is None:
                        return "unknown"
                    
                    if price > ma5 > ma20 and rsi > 60 and delta_5d > 0:
                        return "uptrend"
                    elif price < ma5 < ma20 and rsi < 40 and delta_5d < 0:
                        return "downtrend"
                    elif abs(ma5 - ma20) / ma20 < 0.01:
                        return "sideways"
                    else:
                        # Nuance classification
                        if rsi > 70:
                            return "overbought"
                        elif rsi < 30:
                            return "oversold"
                        elif delta_5d > 2:
                            return "mild uptrend"
                        elif delta_5d < -2:
                            return "mild downtrend"
                        else:
                            return "neutral"
                
                # Format market data as compact table
                stock_info_lines = ["Format: SYMBOL | Price | MA5 | MA20 | RSI | Δ5d | Vol(M) | Trend"]
                
                for symbol, price in list(prices.items())[:20]:
                    if price is None:
                        continue
                    
                    symbol_clean = symbol.replace('_price', '')
                    ohlcv_history = ohlcv_data.get(symbol_clean, [])
                    
                    if ohlcv_history:
                        # Calculate trend indicators from close prices
                        close_prices = [bar['close'] for bar in ohlcv_history]
                        latest_bar = ohlcv_history[-1]
                        
                        ma5 = calculate_ma(close_prices, 5)
                        ma20 = calculate_ma(close_prices, 20)
                        rsi = calculate_rsi(close_prices, 14)
                        pct_change_5d = calculate_percent_change(close_prices, 5)
                        
                        # Volume in millions
                        vol_millions = latest_bar['volume'] / 1_000_000
                        
                        # Determine trend
                        trend = determine_trend(price, ma5, ma20, rsi, pct_change_5d)
                        
                        # Format compact line
                        ma5_str = f"{ma5:.1f}" if ma5 is not None else "N/A"
                        ma20_str = f"{ma20:.1f}" if ma20 is not None else "N/A"
                        rsi_str = f"{rsi:.1f}" if rsi is not None else "N/A"
                        delta_str = f"{pct_change_5d:+.1f}%" if pct_change_5d is not None else "N/A"
                        
                        stock_info_lines.append(
                            f"{symbol_clean} | {price:.2f} | {ma5_str} | {ma20_str} | {rsi_str} | {delta_str} | {vol_millions:.1f} | {trend}"
                        )
                    else:
                        # Fallback if no OHLCV data available
                        stock_info_lines.append(f"{symbol_clean} | {price:.2f} | N/A | N/A | N/A | N/A | N/A | unknown")
                
                stock_info = "\n".join(stock_info_lines)
                
                # Build compact position info
                position_info_lines = [f"Cash: ${portfolio['cash']:.2f}"]
                if position_details:
                    position_info_lines.append("Holdings:")
                    for symbol, details in position_details.items():
                        position_info_lines.append(
                            f"- {symbol}: {details['quantity']} @ ${details['avg_price']:.2f}"
                        )
                position_info = "\n".join(position_info_lines)
                
                cash_available = current_positions.get('CASH', 10000)
                
                # Build the actual request message to send to OpenAI
                request_message = f"""You are an AI market analyst specializing in short-term NASDAQ-100 trading (1–5 days).
Analyze the market and return JSON recommendations (BUY, SELL, HOLD) with reasoning and confidence.

{reasoning_context}

**Market Snapshot (Top 20 NASDAQ-100 Stocks)**
{price_date_info}

{stock_info}

**Current Portfolio:**
{position_info}

**Analysis Guidelines:**
- Compare current price vs MA5/MA20 for trend (up = above MA20, down = below).
- RSI <30 = oversold (potential rebound), RSI >70 = overbought (potential pullback).
- Δ5d = short-term momentum (% change last 5 days).
- Favor setups with increasing volume confirming trend direction.
- Only SELL or HOLD existing positions.
- Limit: ≤25% of cash per new buy, keep ≥10% cash.

IMPORTANT: All your outputs must be concise for machine re-use.
- Limit "market_overview" to max 15 words (e.g., "Tech steady, semis up, energy weak").
- Limit each "reasoning" to 1 sentence (max 20 words).
- Avoid redundant language. Use numeric indicators where possible.

**Return JSON in this format:**
{{
  "market_overview": "Provide a compact, data-efficient market overview (max 15 words). Mention only key sectors and direction (e.g., 'Tech steady, semis up, energy weak').",
  "recommendations": [
    {{
      "company": "Company Name",
      "symbol": "SYMBOL",
      "action": "BUY/SELL/HOLD",
      "quantity": 15,
      "price": 229.52,
      "total_cost": 3442.80,
      "reasoning": "Brief explanation including recent price action/trends"
    }}
  ]
}}"""
                
                # Use structured output for reliable parsing
                response_text = openai_client.chat.completions.create(
                    model=agent,
                    messages=[{
                        "role": "user", 
                        "content": request_message
                    }],
                    temperature=0.7,
                    response_format={"type": "json_object"}
                )
                
                # Parse JSON response
                recommendation_json = json.loads(response_text.choices[0].message.content)
                
                # Generate human-readable markdown for display
                markdown_parts = []
                markdown_parts.append(recommendation_json.get('market_overview', 'Market analysis not available.'))
                markdown_parts.append('\n')
                
                for idx, rec in enumerate(recommendation_json.get('recommendations', []), 1):
                    markdown_parts.append(f"\n{idx}. **{rec.get('company', 'Unknown')} ({rec.get('symbol', 'N/A')})**: ")
                    markdown_parts.append(f"\n   - **Current Price**: ${rec.get('price', 0):.2f}")
                    markdown_parts.append(f"\n   - **Reasoning**: {rec.get('reasoning', 'No reasoning provided')}")
                    markdown_parts.append(f"\n   - **Action**: {rec.get('action', 'N/A')}")
                    markdown_parts.append(f"\n   - **Quantity**: {rec.get('quantity', 0)} shares")
                    markdown_parts.append(f"\n   - **Total Cost**: ${rec.get('total_cost', 0):.2f}")
                
                recommendation = ''.join(markdown_parts)
                
                # Save reasoning for future Real Trading recommendations
                if recommendation:
                    # Extract just market_overview for compact summary
                    market_overview = recommendation_json.get('market_overview', recommendation[:200])
                    # Save JSON (for parsing stock recs) instead of markdown
                    save_real_trading_reasoning(
                        agent.lower().replace(' ', '-'),
                        date,
                        json.dumps(recommendation_json),  # Save JSON, not markdown
                        reasoning_summary=market_overview  # Save only market overview as summary
                    )
                
                # Save to AI recommendation history
                history_entry = {
                    "timestamp": dt.now(eastern).isoformat(),
                    "type": "Manual",  # Manual request from user (vs Auto in the future)
                    "agent": agent,
                    "date": date,
                    "request": request_message,
                    "response": recommendation,
                    "structured_data": recommendation_json
                }
                
                # Count buy/hold/sell recommendations
                buy_count = sum(1 for r in recommendation_json.get('recommendations', []) if r.get('action', '').upper() == 'BUY')
                sell_count = sum(1 for r in recommendation_json.get('recommendations', []) if r.get('action', '').upper() == 'SELL')
                hold_count = sum(1 for r in recommendation_json.get('recommendations', []) if r.get('action', '').upper() == 'HOLD')
                
                history_entry['buy_count'] = buy_count
                history_entry['sell_count'] = sell_count
                history_entry['hold_count'] = hold_count
                
                # Save to history file (JSONL format)
                history_file = Path("data/real_trading/ai_recommendation_history.jsonl")
                history_file.parent.mkdir(parents=True, exist_ok=True)
                with open(history_file, 'a') as f:
                    f.write(json.dumps(history_entry) + '\n')
                
                print(f"✅ Generated recommendation for {agent}")
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {
                    "success": True,
                    "recommendation": recommendation,  # Human-readable markdown
                    "structured_data": recommendation_json,  # Structured JSON for parsing
                    "request_message": request_message,  # The prompt sent to GPT-4o for debugging
                    "agent": agent,
                    "date": date
                }
                self.wfile.write(json.dumps(response).encode())
                
            except json.JSONDecodeError as e:
                self.send_response(400)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"error": f"Invalid JSON: {str(e)}"}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Invalid JSON: {e}")
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error generating recommendation: {e}")
        
        elif self.path == '/api/real-trading/execute':
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            try:
                request_data = json.loads(post_data.decode('utf-8'))
                required_fields = ['agent', 'action', 'symbol', 'quantity', 'price', 'date']
                missing_fields = [field for field in required_fields if not request_data.get(field)]
                if missing_fields:
                    self.send_response(400)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    error_response = {"error": f"Missing required fields: {', '.join(missing_fields)}"}
                    self.wfile.write(json.dumps(error_response).encode())
                    return
                
                # Extract trade parameters
                agent = request_data['agent']
                action = request_data['action']
                symbol = request_data['symbol']
                quantity = int(request_data['quantity'])
                price = float(request_data['price'])
                date = request_data['date']
                
                # Validate trade
                is_valid, validation_error = real_trading_ledger.validate_trade(action, symbol, quantity, price)
                if not is_valid:
                    self.send_response(400)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    error_response = {"error": validation_error}
                    self.wfile.write(json.dumps(error_response).encode())
                    return
                
                # Execute trade
                trade_record = real_trading_ledger.execute_trade(action, symbol, quantity, price, date, agent)
                
                print(f"✅ Executed real trade: {action} {quantity} {symbol} @ ${price}")
                
                # Sync to SaxoBank
                saxo_order_successful = False
                try:
                    if action.lower() == 'buy':
                        saxo_result = saxo_sync.submit_buy_order(symbol, quantity, price)
                    elif action.lower() == 'sell':
                        saxo_result = saxo_sync.submit_sell_order(symbol, quantity, price)
                    else:
                        saxo_result = {"success": False, "error": f"Unknown action: {action}"}
                    
                    if saxo_result.get('success'):
                        print(f"   🔄 Synced to SaxoBank - Order placed successfully")
                        trade_record['saxo_order_id'] = saxo_result.get('data', {}).get('OrderId')
                        saxo_order_successful = True
                    else:
                        print(f"   ⚠️  SaxoBank sync failed: {saxo_result.get('error', 'Unknown error')}")
                        trade_record['saxo_sync_error'] = saxo_result.get('error')
                except Exception as e:
                    print(f"   ⚠️  SaxoBank sync exception: {str(e)}")
                    trade_record['saxo_sync_error'] = str(e)
                
                # Auto-sync back from SaxoBank to ensure data consistency
                if saxo_order_successful:
                    try:
                        import time
                        print(f"   ⏳ Waiting 2 seconds for SaxoBank to process order...")
                        time.sleep(2)
                        print(f"   📥 Auto-syncing data from SaxoBank...")
                        sync_result = saxo_sync.sync_from_saxo()
                        if sync_result.get("success"):
                            real_trading_ledger.import_saxo_data(
                                portfolio=sync_result["portfolio"]
                            )
                            print(f"   ✅ Data synced with SaxoBank - portfolio now matches SaxoBank exactly")
                        else:
                            print(f"   ⚠️  Auto-sync from SaxoBank failed: {sync_result.get('error')}")
                    except Exception as e:
                        print(f"   ⚠️  Auto-sync exception: {str(e)}")
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {"success": True, "trade": trade_record}
                self.wfile.write(json.dumps(response).encode())
                
            except json.JSONDecodeError as e:
                self.send_response(400)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"error": f"Invalid JSON: {str(e)}"}
                self.wfile.write(json.dumps(error_response).encode())
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error executing real trade: {e}")
        
        elif self.path == '/api/real-trading/reset':
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            try:
                request_data = json.loads(post_data.decode('utf-8'))
                starting_cash = float(request_data.get('starting_cash', 10000.0))
                
                if starting_cash <= 0:
                    self.send_response(400)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    error_response = {"error": "Starting cash must be positive"}
                    self.wfile.write(json.dumps(error_response).encode())
                    return
                
                # Reset portfolio
                new_portfolio = real_trading_ledger.reset_portfolio(starting_cash)
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {
                    "success": True,
                    "message": "Real Trading data has been reset",
                    "portfolio": new_portfolio
                }
                self.wfile.write(json.dumps(response).encode())
                
            except json.JSONDecodeError as e:
                self.send_response(400)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"error": f"Invalid JSON: {str(e)}"}
                self.wfile.write(json.dumps(error_response).encode())
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error resetting Real Trading data: {e}")
        
        elif self.path == '/api/auto-mode/enable':
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            try:
                request_data = json.loads(post_data.decode('utf-8'))
                agent = request_data.get('agent')
                frequency = request_data.get('frequency', 'daily')
                time = request_data.get('time', '16:00')
                override_market_check = request_data.get('override_market_check', False)
                dry_run = request_data.get('dry_run', False)
                
                print(f"📋 Auto-mode enable request: agent={agent}, frequency={frequency}, time={time}, override_market_check={override_market_check}, dry_run={dry_run}")
                
                if not agent:
                    self.send_response(400)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    error_response = {"error": "Agent is required"}
                    self.wfile.write(json.dumps(error_response).encode())
                    return
                
                scheduler = get_scheduler()
                status = scheduler.enable(agent, frequency, time, override_market_check, dry_run)
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps(status).encode())
                print(f"✅ Auto-mode enabled: {agent}, {frequency}, override={override_market_check}, dry_run={dry_run}")
                
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error enabling auto-mode: {e}")
        
        elif self.path == '/api/auto-mode/disable':
            try:
                scheduler = get_scheduler()
                status = scheduler.disable()
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps(status).encode())
                print(f"✅ Auto-mode disabled")
                
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error disabling auto-mode: {e}")
        
        elif self.path == '/api/real-trading/sync-saxo':
            try:
                print("🔄 Starting SaxoBank sync...")
                sync_result = saxo_sync.sync_from_saxo()
                
                if not sync_result.get("success"):
                    error_msg = sync_result.get("error", "Unknown error")
                    needs_auth = sync_result.get("needs_auth", False)
                    print(f"❌ SaxoBank sync failed: {error_msg}")
                    self.send_response(400)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    error_response = {"error": error_msg, "needs_auth": needs_auth}
                    self.wfile.write(json.dumps(error_response).encode())
                    return
                
                updated_portfolio = real_trading_ledger.import_saxo_data(
                    portfolio=sync_result["portfolio"]
                )
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {
                    "success": True,
                    "message": "Successfully synced with SaxoBank",
                    "portfolio": updated_portfolio,
                    "positions_count": len(sync_result.get("positions", {}))
                }
                self.wfile.write(json.dumps(response).encode())
                
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error syncing with SaxoBank: {e}")
        
        elif self.path == '/api/prompt/config':
            # POST/save prompt configuration
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            
            try:
                config_data = json.loads(post_data.decode('utf-8'))
                config_file = Path("data/prompt/recommendation_config.json")
                config_file.parent.mkdir(parents=True, exist_ok=True)
                
                with open(config_file, 'w') as f:
                    json.dump(config_data, f, indent=2)
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {"success": True, "message": "Configuration saved"}
                self.wfile.write(json.dumps(response).encode())
                
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error saving prompt config: {e}")
        
        elif self.path == '/api/prompt/generate':
            # Generate AI recommendations
            content_length = int(self.headers['Content-Length'])
            post_data = self.rfile.read(content_length)
            
            try:
                request_data = json.loads(post_data.decode('utf-8'))
                stocks = request_data.get('stocks', [])
                agent = request_data.get('agent', 'gpt-4o')
                
                if not stocks:
                    self.send_response(400)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    error_response = {"success": False, "error": "No stocks provided"}
                    self.wfile.write(json.dumps(error_response).encode())
                    return
                
                # Generate recommendations using AI
                result = self.generate_ai_recommendations(stocks, agent)
                
                # Check if result has error
                if not result.get('success', False):
                    self.send_response(500)
                    self.send_header('Content-type', 'application/json')
                    self.end_headers()
                    self.wfile.write(json.dumps(result).encode())
                    print(f"❌ Error: {result.get('error')}")
                    return
                
                # Success - return result directly (already formatted correctly)
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps(result).encode())
                
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"success": False, "error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error generating recommendations: {e}")
        
        else:
            self.send_response(404)
            self.end_headers()
    
def update_stock_data_task():
    """Background task to update stock data"""
    global stock_update_state
    
    try:
        stock_update_state['status'] = 'running'
        stock_update_state['progress'] = 0
        stock_update_state['message'] = 'Cleaning old stock data...'
        
        # Clean old data files
        data_dir = Path('data')
        old_files = list(data_dir.glob('daily_prices_*.json')) + list(data_dir.glob('Adaily_prices_*.json'))
        merged_file = data_dir / 'merged.jsonl'
        
        for f in old_files:
            try:
                f.unlink()
            except:
                pass
        
        if merged_file.exists():
            try:
                merged_file.unlink()
            except:
                pass
        
        print(f"🧹 Cleaned {len(old_files)} old stock data files")
        
        # Count total symbols (100+ NASDAQ symbols + QQQ)
        stock_update_state['total'] = 101
        stock_update_state['current'] = 0
        stock_update_state['message'] = 'Starting stock data download...'
        
        # Run get_daily_price.py and capture progress (in data/ folder)
        # Use unbuffered Python output for real-time progress
        data_dir = Path('data').absolute()
        process = subprocess.Popen(
            ['python', '-u', 'get_daily_price.py'],  # -u for unbuffered output
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
            cwd=str(data_dir)
        )
        
        if process.stdout:
            for line in process.stdout:
                line = line.strip()
                if line:
                    print(line)
                    
                    # Parse progress from output - only count "Successfully fetched" to avoid double counting
                    if 'Successfully fetched' in line:
                        # Extract symbol from line like "Successfully fetched AAPL data"
                        parts = line.split()
                        if len(parts) >= 3:
                            symbol = parts[2]  # "Successfully" "fetched" "AAPL" "data"
                            stock_update_state['current_symbol'] = symbol
                            stock_update_state['current'] += 1
                            stock_update_state['progress'] = (stock_update_state['current'] / stock_update_state['total']) * 100
                            stock_update_state['message'] = f'Downloaded {symbol} ({stock_update_state["current"]}/{stock_update_state["total"]})'
                    elif 'Fetching' in line:
                        # Show which symbol we're currently fetching
                        parts = line.split()
                        if len(parts) >= 2:
                            symbol = parts[1]  # "Fetching" "AAPL" "data..."
                            stock_update_state['current_symbol'] = symbol
                            stock_update_state['message'] = f'Fetching {symbol}...'
        
        process.wait()
        
        if process.returncode != 0:
            raise Exception(f"Stock data download failed with exit code {process.returncode}")
        
        # Run merge_jsonl.py (in data/ folder)
        stock_update_state['message'] = 'Merging stock data files...'
        stock_update_state['progress'] = 95
        
        merge_process = subprocess.run(
            ['python', 'merge_jsonl.py'],
            capture_output=True,
            text=True,
            cwd=str(data_dir)
        )
        
        if merge_process.returncode != 0:
            raise Exception(f"Data merge failed: {merge_process.stderr}")
        
        print(f"✅ Stock data merged successfully")
        
        stock_update_state['status'] = 'completed'
        stock_update_state['progress'] = 100
        stock_update_state['message'] = 'Stock data update completed successfully!'
        print(f"✅ Stock data update completed successfully")
        
    except Exception as e:
        stock_update_state['status'] = 'error'
        stock_update_state['error'] = str(e)
        stock_update_state['message'] = f'Error: {str(e)}'
        print(f"❌ Stock data update failed: {e}")

def run_analysis_task():
    """Background task to run trading analysis"""
    global analysis_state
    
    try:
        analysis_state['status'] = 'running'
        analysis_state['logs'] = []
        analysis_state['error'] = None
        analysis_state['progress'] = 0
        analysis_state['total_steps'] = 0
        analysis_state['current_step'] = 0
        
        analysis_state['logs'].append({'message': 'Initializing trading training...', 'type': 'info'})
        
        # Run main.py with unbuffered output
        process = subprocess.Popen(
            ['python', '-u', 'main.py'],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1
        )
        
        analysis_state['process'] = process
        
        import re
        
        if process.stdout:
            for line in process.stdout:
                line = line.strip()
                if line:
                    print(line)
                    
                    # Parse progress from main.py output
                    # Format: "📊 PROGRESS: 7.7% (1/13) - Model 1/1, Day 1/13 (2024-10-01)"
                    if 'PROGRESS:' in line:
                        try:
                            # Extract progress percentage
                            progress_match = re.search(r'PROGRESS:\s+([\d.]+)%', line)
                            if progress_match:
                                analysis_state['progress'] = float(progress_match.group(1))
                            
                            # Extract current/total steps
                            steps_match = re.search(r'\((\d+)/(\d+)\)', line)
                            if steps_match:
                                analysis_state['current_step'] = int(steps_match.group(1))
                                analysis_state['total_steps'] = int(steps_match.group(2))
                            
                            # Extract model and day info
                            model_match = re.search(r'Model\s+\d+/\d+', line)
                            day_match = re.search(r'Day\s+\d+/\d+', line)
                            date_match = re.search(r'\((\d{4}-\d{2}-\d{2})\)', line)
                            
                            if model_match:
                                analysis_state['current_model'] = model_match.group(0)
                            if day_match:
                                analysis_state['current_day'] = day_match.group(0)
                            if date_match:
                                analysis_state['current_day'] += f" ({date_match.group(1)})"
                        except Exception as parse_error:
                            print(f"Error parsing progress: {parse_error}")
                    
                    # Parse total training steps info
                    if 'Total training steps:' in line:
                        try:
                            steps_match = re.search(r'Total training steps:\s+(\d+)', line)
                            if steps_match:
                                analysis_state['total_steps'] = int(steps_match.group(1))
                        except Exception as parse_error:
                            print(f"Error parsing total steps: {parse_error}")
                    
                    # Determine log type based on content
                    log_type = 'info'
                    if 'error' in line.lower() or 'fail' in line.lower() or '❌' in line:
                        log_type = 'error'
                    elif 'success' in line.lower() or 'complete' in line.lower() or '✅' in line:
                        log_type = 'success'
                    elif 'PROGRESS:' in line or '📊' in line:
                        log_type = 'success'  # Progress lines in green
                    
                    analysis_state['logs'].append({'message': line, 'type': log_type})
        
        process.wait()
        
        if process.returncode != 0:
            raise Exception(f"Training failed with exit code {process.returncode}")
        
        analysis_state['status'] = 'completed'
        analysis_state['progress'] = 100
        analysis_state['logs'].append({'message': '✅ Training completed successfully!', 'type': 'success'})
        print(f"✅ Trading training completed successfully")
        
    except Exception as e:
        analysis_state['status'] = 'error'
        analysis_state['error'] = str(e)
        analysis_state['logs'].append({'message': f'❌ Error: {str(e)}', 'type': 'error'})
        print(f"❌ Trading training failed: {e}")
    finally:
        analysis_state['process'] = None

def main():
    # Change to the docs directory
    web_dir = Path(__file__).parent / DIRECTORY
    if not web_dir.exists():
        print(f"Error: Directory '{DIRECTORY}' not found!")
        return
    
    print(f"🌐 Starting AI Trader Dashboard Server")
    print(f"📂 Serving directory: {DIRECTORY}/")
    print(f"🔗 Server running at: http://0.0.0.0:{PORT}")
    print(f"📊 Real Trading: http://0.0.0.0:{PORT}/real-trading.html")
    print("Press Ctrl+C to stop the server\n")
    
    # Allow port reuse to avoid "Address already in use" errors
    socketserver.TCPServer.allow_reuse_address = True
    
    with socketserver.TCPServer(("0.0.0.0", PORT), MyHTTPRequestHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n\n👋 Server stopped.")

if __name__ == "__main__":
    main()
