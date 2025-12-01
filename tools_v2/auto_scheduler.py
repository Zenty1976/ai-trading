"""
Auto-Scheduler for AI Trading
Handles automatic AI recommendation execution with countdown timers and market hours awareness
"""

import json
import threading
import time
from datetime import datetime, timedelta
from pathlib import Path
import pytz

class AutoScheduler:
    def __init__(self):
        self.state_file = Path("data_v2_v2/real_trading/auto_mode_state.json")
        self.state_file.parent.mkdir(parents=True, exist_ok=True)
        
        # Initialize state
        self.state = self._load_state()
        
        # Scheduler thread
        self.scheduler_thread = None
        self.stop_event = threading.Event()
        
    def _load_state(self):
        """Load auto-mode state from disk"""
        if self.state_file.exists():
            with open(self.state_file, 'r') as f:
                return json.load(f)
        
        # Default state
        return {
            "enabled": False,
            "agent": "",
            "frequency": "daily",  # daily, hourly, 15min, 1min
            "time": "16:00",  # For daily schedule (Danish time)
            "next_execution": None,
            "last_execution": None,
            "last_result": None,
            "is_running": False,
            "execution_progress": {
                "steps": [],
                "current_step": -1
            }
        }
    
    def _save_state(self):
        """Save auto-mode state to disk"""
        with open(self.state_file, 'w') as f:
            json.dump(self.state, f, indent=2)
    
    def _is_market_open(self):
        """Check if US stock market is currently open (NYSE/NASDAQ hours)"""
        eastern = pytz.timezone('US/Eastern')
        now = datetime.now(eastern)
        
        # Market hours: Monday-Friday, 9:30 AM - 4:00 PM ET
        if now.weekday() >= 5:  # Saturday=5, Sunday=6
            return False
        
        market_open = now.replace(hour=9, minute=30, second=0, microsecond=0)
        market_close = now.replace(hour=16, minute=0, second=0, microsecond=0)
        
        return market_open <= now <= market_close
    
    def _get_next_market_open(self):
        """Get the next time the market will open"""
        eastern = pytz.timezone('US/Eastern')
        now = datetime.now(eastern)
        
        # Check if market opens later today (9:30 AM ET)
        today_open = now.replace(hour=9, minute=30, second=0, microsecond=0)
        
        # If it's before market open today and it's a weekday, return today's open
        if now < today_open and now.weekday() < 5:
            return today_open
        
        # Otherwise, find next business day's market open
        next_day = now + timedelta(days=1)
        next_day = next_day.replace(hour=9, minute=30, second=0, microsecond=0)
        
        # Skip weekends
        while next_day.weekday() >= 5:  # Saturday or Sunday
            next_day += timedelta(days=1)
        
        return next_day
    
    def _calculate_next_execution(self):
        """Calculate next execution time based on frequency and market hours"""
        frequency = self.state['frequency']
        override_market_check = self.state.get('override_market_check', False)
        danish = pytz.timezone('Europe/Copenhagen')
        eastern = pytz.timezone('US/Eastern')
        now_danish = datetime.now(danish)
        now_eastern = datetime.now(eastern)
        
        if frequency == 'daily':
            # Execute at specific time (Danish time) but only if market is open
            target_time = self.state.get('time', '16:00')
            hour, minute = map(int, target_time.split(':'))
            
            # Create target datetime in Danish timezone
            next_exec = now_danish.replace(hour=hour, minute=minute, second=0, microsecond=0)
            
            # If time has passed today, schedule for tomorrow
            if next_exec <= now_danish:
                next_exec += timedelta(days=1)
            
            # Convert to Eastern time to check market hours
            next_exec_eastern = next_exec.astimezone(eastern)
            
            # If not market hours and override is not enabled, move to next market open
            if not override_market_check and not self._is_market_open_at_time(next_exec_eastern):
                next_exec_eastern = self._get_next_market_open()
                next_exec = next_exec_eastern.astimezone(danish)
            
            return next_exec.isoformat()
        
        elif frequency == 'hourly':
            # Execute every hour during market hours (or anytime if override enabled)
            next_exec = now_danish + timedelta(hours=1)
            next_exec = next_exec.replace(minute=0, second=0, microsecond=0)
            
            # Convert to Eastern and check market hours
            next_exec_eastern = next_exec.astimezone(eastern)
            if not override_market_check and not self._is_market_open_at_time(next_exec_eastern):
                next_exec_eastern = self._get_next_market_open()
                next_exec = next_exec_eastern.astimezone(danish)
            
            return next_exec.isoformat()
        
        elif frequency == '15min':
            # Execute every 15 minutes (during market hours or anytime if override enabled)
            next_exec = now_danish + timedelta(minutes=15)
            
            # Round to nearest 15-minute mark
            minute = (next_exec.minute // 15 + 1) * 15
            next_exec = next_exec.replace(minute=minute % 60, second=0, microsecond=0)
            if minute >= 60:
                next_exec += timedelta(hours=1)
            
            # Check market hours
            next_exec_eastern = next_exec.astimezone(eastern)
            if not override_market_check and not self._is_market_open_at_time(next_exec_eastern):
                next_exec_eastern = self._get_next_market_open()
                next_exec = next_exec_eastern.astimezone(danish)
            
            return next_exec.isoformat()
        
        elif frequency == '1min':
            # Execute every minute (during market hours or anytime if override enabled)
            next_exec = now_danish + timedelta(minutes=1)
            next_exec = next_exec.replace(second=0, microsecond=0)
            
            # Check market hours only if override is not enabled
            if not override_market_check:
                next_exec_eastern = next_exec.astimezone(eastern)
                if not self._is_market_open_at_time(next_exec_eastern):
                    next_exec_eastern = self._get_next_market_open()
                    next_exec = next_exec_eastern.astimezone(danish)
            
            return next_exec.isoformat()
        
        elif frequency == '3xdaily':
            # Execute 3 times per day based on market hours:
            # 1. 1 hour after market opens (10:30 ET)
            # 2. Midday (12:45 ET - midway between 9:30 and 16:00)
            # 3. 30 minutes after market closes (16:30 ET)
            
            # Get the 3 execution times for today (in Eastern time)
            def get_3x_times_for_date(date_eastern):
                """Return the 3 execution times for a given date in Eastern time"""
                # Time 1: 1 hour after market open (9:30 + 1h = 10:30 ET)
                time1 = date_eastern.replace(hour=10, minute=30, second=0, microsecond=0)
                # Time 2: Midday (midpoint of 9:30-16:00 = 12:45 ET)
                time2 = date_eastern.replace(hour=12, minute=45, second=0, microsecond=0)
                # Time 3: 30 min after market close (16:00 + 30min = 16:30 ET)
                time3 = date_eastern.replace(hour=16, minute=30, second=0, microsecond=0)
                return [time1, time2, time3]
            
            # Find next execution time
            today_times = get_3x_times_for_date(now_eastern)
            
            # Check if any time today is still upcoming
            for exec_time in today_times:
                if exec_time > now_eastern:
                    # Skip weekends
                    if exec_time.weekday() < 5:
                        return exec_time.astimezone(danish).isoformat()
            
            # All times today have passed, get tomorrow's first time
            tomorrow = now_eastern + timedelta(days=1)
            tomorrow = tomorrow.replace(hour=10, minute=30, second=0, microsecond=0)
            
            # Skip to next weekday if weekend
            while tomorrow.weekday() >= 5:
                tomorrow += timedelta(days=1)
            
            return tomorrow.astimezone(danish).isoformat()
        
        return None
    
    def _is_market_open_at_time(self, dt):
        """Check if market is open at a specific datetime (must be in ET timezone)"""
        if dt.weekday() >= 5:  # Saturday or Sunday
            return False
        
        market_open = dt.replace(hour=9, minute=30, second=0, microsecond=0)
        market_close = dt.replace(hour=16, minute=0, second=0, microsecond=0)
        
        return market_open <= dt <= market_close
    
    def get_status(self):
        """Get current auto-mode status including countdown"""
        if not self.state['enabled']:
            return {
                "enabled": False,
                "message": "Auto mode is disabled"
            }
        
        now = datetime.now(pytz.timezone('Europe/Copenhagen'))
        
        if not self.state.get('next_execution'):
            # Calculate initial next execution
            self.state['next_execution'] = self._calculate_next_execution()
            self._save_state()
        
        next_exec_iso = self.state['next_execution']
        next_exec = datetime.fromisoformat(next_exec_iso)
        
        # Calculate time remaining
        time_remaining = (next_exec - now).total_seconds()
        
        # Format countdown
        if time_remaining < 0:
            countdown_text = "Executing now..."
        elif time_remaining < 60:
            countdown_text = f"{int(time_remaining)} seconds"
        elif time_remaining < 3600:
            minutes = int(time_remaining // 60)
            seconds = int(time_remaining % 60)
            countdown_text = f"{minutes}m {seconds}s"
        elif time_remaining < 86400:
            hours = int(time_remaining // 3600)
            minutes = int((time_remaining % 3600) // 60)
            countdown_text = f"{hours}h {minutes}m"
        else:
            days = int(time_remaining // 86400)
            hours = int((time_remaining % 86400) // 3600)
            countdown_text = f"{days}d {hours}h"
        
        return {
            "enabled": True,
            "agent": self.state['agent'],
            "frequency": self.state['frequency'],
            "time": self.state.get('time'),
            "next_execution": next_exec_iso,
            "countdown_seconds": max(0, int(time_remaining)),
            "countdown_text": countdown_text,
            "last_execution": self.state.get('last_execution'),
            "last_result": self.state.get('last_result'),
            "is_running": self.state.get('is_running', False),
            "execution_progress": self.state.get('execution_progress', {}),
            "market_open": self._is_market_open()
        }
    
    def enable(self, agent, frequency='daily', time='16:00', override_market_check=False, dry_run=False):
        """Enable auto-mode with specified settings"""
        self.state['enabled'] = True
        self.state['agent'] = agent
        self.state['frequency'] = frequency
        self.state['time'] = time
        self.state['override_market_check'] = override_market_check
        self.state['dry_run'] = dry_run
        
        # Determine initial execution time based on market hours setting
        danish = pytz.timezone('Europe/Copenhagen')
        now_danish = datetime.now(danish)
        
        if override_market_check:
            # If "ignore market hours" is ON, execute immediately
            self.state['next_execution'] = now_danish.isoformat()
            print("🚀 Auto mode starting immediately (ignore market hours enabled)")
        else:
            # If "ignore market hours" is OFF, check if market is open
            if self._is_market_open():
                # Market is open, execute immediately
                self.state['next_execution'] = now_danish.isoformat()
                print("🚀 Auto mode starting immediately (market is open)")
            else:
                # Market is closed, wait until market opens
                eastern = pytz.timezone('US/Eastern')
                next_market_open_et = self._get_next_market_open()
                next_market_open_danish = next_market_open_et.astimezone(danish)
                self.state['next_execution'] = next_market_open_danish.isoformat()
                print(f"⏸️  Auto mode will start when market opens: {next_market_open_danish.strftime('%Y-%m-%d %H:%M %Z')}")
        
        self._save_state()
        
        # Start scheduler thread if not running
        if not self.scheduler_thread or not self.scheduler_thread.is_alive():
            self._start_scheduler()
        
        return self.get_status()
    
    def disable(self):
        """Disable auto-mode"""
        self.state['enabled'] = False
        self._save_state()
        
        # Stop scheduler thread
        self.stop_event.set()
        if self.scheduler_thread:
            self.scheduler_thread.join(timeout=5)
        
        return {"enabled": False, "message": "Auto mode disabled"}
    
    def _start_scheduler(self):
        """Start background scheduler thread"""
        self.stop_event.clear()
        self.scheduler_thread = threading.Thread(target=self._scheduler_loop, daemon=True)
        self.scheduler_thread.start()
        print("🤖 Auto-scheduler thread started")
    
    def _scheduler_loop(self):
        """Background loop that checks if it's time to execute"""
        while not self.stop_event.is_set():
            try:
                if self.state['enabled']:
                    now = datetime.now(pytz.timezone('Europe/Copenhagen'))
                    
                    if self.state.get('next_execution'):
                        next_exec = datetime.fromisoformat(self.state['next_execution'])
                        
                        # Check if it's time to execute (allow override for testing)
                        override_enabled = self.state.get('override_market_check', False)
                        dry_run_enabled = self.state.get('dry_run', False)
                        if now >= next_exec and not self.state.get('is_running'):
                            if override_enabled or self._is_market_open():
                                print(f"⏰ Auto-execution triggered at {now.isoformat()}")
                                if override_enabled and not self._is_market_open():
                                    print("⚠️  Override enabled: Running in test mode (no Alpaca orders)")
                                if dry_run_enabled:
                                    print("🧪 Dry-run mode: Will generate recommendations without executing trades")
                                self._execute_auto_trading()
                            else:
                                print(f"⏸️  Execution skipped - market is closed")
                    
                # Sleep for 10 seconds before next check
                time.sleep(10)
                
            except Exception as e:
                print(f"❌ Scheduler error: {e}")
                time.sleep(10)
    
    def _update_progress(self, step_index):
        """Update execution progress"""
        self.state['execution_progress']['current_step'] = step_index
        self._save_state()
    
    def _execute_auto_trading(self):
        """Execute automatic trading (fetch prices, call AI, execute trades, sync Alpaca)"""
        print("🤖 Auto-trading execution started...")
        
        # Initialize progress tracking
        self.state['is_running'] = True
        self.state['last_execution'] = datetime.now(pytz.timezone('Europe/Copenhagen')).isoformat()
        self.state['execution_progress'] = {
            "steps": [
                {"name": "Fetching stock data", "status": "pending"},
                {"name": "Syncing with Alpaca", "status": "pending"},
                {"name": "Asking AI agent", "status": "pending"},
                {"name": "Executing trades", "status": "pending"}
            ],
            "current_step": -1
        }
        self._save_state()
        
        try:
            # Import modules locally to avoid circular dependencies
            import sys
            import subprocess
            import openai
            sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
            
            from tools.price_tools import fetch_latest_stock_prices, get_open_prices, get_latest_available_date, get_ohlcv_last_n_days
            from tools.real_trading_ledger import RealTradingLedger
            from tools.reasoning_storage import get_real_trading_reasoning, save_real_trading_reasoning
            from tools.alpaca_sync import alpaca_sync
            from data.merge_jsonl import all_nasdaq_100_symbols
            
            eastern = pytz.timezone('US/Eastern')
            danish = pytz.timezone('Europe/Copenhagen')
            now_danish = datetime.now(danish)
            
            agent = self.state['agent']
            
            # CRITICAL: Use latest available trading day, not today's calendar date
            # When market is closed, merged.jsonl only has last trading day's data
            today_str = now_danish.strftime("%Y-%m-%d")
            date = get_latest_available_date(today_str)
            
            if date != today_str:
                print(f"📅 Auto-execution for {agent} - using last trading day: {date} (today: {today_str})")
            else:
                print(f"📅 Auto-execution for {agent} on {date}")
            
            # Step 1: Fetch latest stock prices (including QQQ benchmark)
            print("📈 Fetching latest stock prices...")
            self.state['execution_progress']['steps'][0]['status'] = 'in_progress'
            self._update_progress(0)
            
            price_fetch_result = fetch_latest_stock_prices(all_nasdaq_100_symbols + ['QQQ'])
            
            if price_fetch_result.get('market_open'):
                print("   📈 Market is currently open")
            else:
                print("   🔒 Market is closed")
            
            # Step 2: Merge fresh data into merged.jsonl
            print("📝 Merging fresh data into merged.jsonl...")
            base_dir = Path(__file__).resolve().parent.parent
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
            
            # Step 3: Get price data
            # Use the date we already calculated above (2025-11-18 when market is closed)
            latest_date = date  # Already set to get_latest_available_date(today_str) above
            
            prices = get_open_prices(latest_date, all_nasdaq_100_symbols)
            if not prices:
                raise Exception(f"Failed to load prices for {latest_date}")
            
            actual_date = latest_date
            print(f"   ✅ Using price data from: {actual_date}")
            
            # Mark step 0 complete
            self.state['execution_progress']['steps'][0]['status'] = 'completed'
            self._update_progress(0)
            
            # Step 1: Sync with Alpaca FIRST (before AI analysis)
            # IMPORTANT: Always sync with Alpaca to get latest portfolio data, regardless of market hours
            print("🔄 Syncing with Alpaca Paper Trading...")
            self.state['execution_progress']['steps'][1]['status'] = 'in_progress'
            self._update_progress(1)
            
            market_actually_open = self._is_market_open()
            
            # Always sync to get latest portfolio data (cash, positions, portfolio_value)
            try:
                sync_result = alpaca_sync.sync_from_alpaca()
                if sync_result.get('success'):
                    portfolio_value = sync_result['account'].get('portfolio_value', 0)
                    print(f"   ✅ Alpaca sync completed - Portfolio: ${portfolio_value:,.2f}")
                    if not market_actually_open:
                        print(f"   ℹ️  Market is closed - Portfolio data synced but trading disabled")
                else:
                    print(f"   ⚠️ Alpaca sync failed: {sync_result.get('error', 'Unknown error')}")
            except Exception as sync_error:
                print(f"   ⚠️ Alpaca sync failed: {str(sync_error)}")
            
            # Mark step 1 complete
            self.state['execution_progress']['steps'][1]['status'] = 'completed'
            self._update_progress(1)
            
            # Step 2: Get portfolio and positions (now reflects Alpaca sync)
            real_trading_ledger = RealTradingLedger()
            portfolio = real_trading_ledger.get_portfolio()
            trades = real_trading_ledger.get_trades()
            trades_sorted = sorted(trades, key=lambda t: t['timestamp'])
            
            # Build position details
            position_details = {}
            for symbol, current_quantity in portfolio['positions'].items():
                symbol_trades = [t for t in trades_sorted if t['symbol'] == symbol]
                
                if symbol_trades:
                    lots = []
                    for trade in symbol_trades:
                        if trade['action'] == 'buy':
                            lots.append({
                                'quantity': trade['quantity'],
                                'price': trade['price'],
                                'date': trade['date'],
                                'timestamp': trade['timestamp']
                            })
                        elif trade['action'] == 'sell':
                            remaining_to_sell = trade['quantity']
                            while remaining_to_sell > 0 and lots:
                                if lots[0]['quantity'] <= remaining_to_sell:
                                    remaining_to_sell -= lots[0]['quantity']
                                    lots.pop(0)
                                else:
                                    lots[0]['quantity'] -= remaining_to_sell
                                    remaining_to_sell = 0
                    
                    if lots:
                        total_cost = sum(lot['quantity'] * lot['price'] for lot in lots)
                        total_quantity = sum(lot['quantity'] for lot in lots)
                        avg_price = total_cost / total_quantity if total_quantity > 0 else 0
                        earliest_held_timestamp = min(lot['timestamp'] for lot in lots)
                        
                        position_details[symbol] = {
                            'quantity': current_quantity,
                            'avg_price': avg_price,
                            'purchase_timestamp': earliest_held_timestamp
                        }
            
            # Step 5: Get reasoning history
            real_trading_history = get_real_trading_reasoning(agent.lower().replace(' ', '-'))
            reasoning_data = [r for r in real_trading_history if r['date'] <= date]
            
            # Format reasoning context - compact summary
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
            
            # Step 6: Get OHLCV data
            print("📊 Fetching 20-day OHLCV data...")
            ohlcv_data = get_ohlcv_last_n_days(all_nasdaq_100_symbols, n_days=20)
            
            # Helper functions for trend indicators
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
            
            cash_available = portfolio['cash']
            
            # Step 7: Build AI request
            request_message = f"""You are an AI market analyst specializing in short-term NASDAQ-100 trading (1–5 days).
Analyze the market and return JSON recommendations (BUY, SELL, HOLD) with reasoning and confidence.

{reasoning_context}

**Market Snapshot (Top 20 NASDAQ-100 Stocks)**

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
            
            # Step 2: Call AI (with fresh Alpaca data)
            print(f"🤖 Calling AI agent: {agent}...")
            self.state['execution_progress']['steps'][2]['status'] = 'in_progress'
            self._update_progress(2)
            
            openai_client = openai.OpenAI()
            response_text = openai_client.chat.completions.create(
                model=agent,
                messages=[{
                    "role": "user", 
                    "content": request_message
                }],
                temperature=0.7,
                response_format={"type": "json_object"}
            )
            
            recommendation_json = json.loads(response_text.choices[0].message.content)
            
            # Generate markdown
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
            
            # Save reasoning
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
            
            # Save to history
            history_entry = {
                "timestamp": now_danish.isoformat(),
                "type": "Auto",
                "agent": agent,
                "date": date,
                "request": request_message,
                "response": recommendation,
                "structured_data": recommendation_json
            }
            
            # Count recommendations
            buy_count = sum(1 for r in recommendation_json.get('recommendations', []) if r.get('action', '').upper() == 'BUY')
            sell_count = sum(1 for r in recommendation_json.get('recommendations', []) if r.get('action', '').upper() == 'SELL')
            hold_count = sum(1 for r in recommendation_json.get('recommendations', []) if r.get('action', '').upper() == 'HOLD')
            
            history_entry['buy_count'] = buy_count
            history_entry['sell_count'] = sell_count
            history_entry['hold_count'] = hold_count
            
            # Save to history file
            history_file = Path("data_v2_v2/real_trading/ai_recommendation_history.jsonl")
            history_file.parent.mkdir(parents=True, exist_ok=True)
            with open(history_file, 'a') as f:
                f.write(json.dumps(history_entry) + '\n')
            
            print(f"✅ AI recommendation generated: {buy_count} BUY, {hold_count} HOLD, {sell_count} SELL")
            
            # Mark step 2 complete
            self.state['execution_progress']['steps'][2]['status'] = 'completed'
            self._update_progress(2)
            
            # Step 3: Execute ALL trades automatically (only if market is open)
            dry_run_enabled = self.state.get('dry_run', False)
            
            if dry_run_enabled:
                print("🧪 DRY-RUN MODE: Recommendations generated (no trades will be executed)")
            else:
                print("💼 Executing trades...")
            
            self.state['execution_progress']['steps'][3]['status'] = 'in_progress'
            self._update_progress(3)
            
            executed_trades = 0
            failed_trades = 0
            
            # Check if market is actually open before executing trades
            market_actually_open = self._is_market_open()
            
            # SKIP execution if dry_run is enabled
            if market_actually_open and not dry_run_enabled:
                for rec in recommendation_json.get('recommendations', []):
                    action = rec.get('action', '').upper()
                    symbol = rec.get('symbol', '')
                    quantity = int(rec.get('quantity', 0))
                    price = float(rec.get('price', 0))
                    
                    if action in ['BUY', 'SELL'] and symbol and quantity > 0 and price > 0:
                        try:
                            # Validate trade
                            is_valid, validation_error = real_trading_ledger.validate_trade(action.lower(), symbol, quantity, price)
                            
                            if is_valid:
                                # Execute trade LOCALLY first
                                trade_result = real_trading_ledger.execute_trade(
                                    action.lower(),
                                    symbol,
                                    quantity,
                                    price,
                                    date,
                                    agent="auto_" + agent.lower().replace(' ', '-')
                                )
                                
                                # Submit order to Alpaca Paper Trading
                                alpaca_order_success = False
                                if action == 'BUY':
                                    alpaca_result = alpaca_sync.submit_buy_order(symbol, quantity, price)
                                    alpaca_order_success = alpaca_result.get('success', False)
                                    if alpaca_order_success:
                                        print(f"   📤 Alpaca BUY order submitted: {symbol} x{quantity}")
                                    else:
                                        print(f"   ⚠️  Alpaca BUY order failed: {alpaca_result.get('message', 'Unknown error')}")
                                elif action == 'SELL':
                                    alpaca_result = alpaca_sync.submit_sell_order(symbol, quantity, price)
                                    alpaca_order_success = alpaca_result.get('success', False)
                                    if alpaca_order_success:
                                        print(f"   📤 Alpaca SELL order submitted: {symbol} x{quantity}")
                                    else:
                                        print(f"   ⚠️  Alpaca SELL order failed: {alpaca_result.get('message', 'Unknown error')}")
                                
                                executed_trades += 1
                                print(f"   ✅ Executed {action}: {quantity} x {symbol} @ ${price:.2f}")
                            else:
                                failed_trades += 1
                                print(f"   ❌ Invalid trade {action} {symbol}: {validation_error}")
                        
                        except Exception as trade_error:
                            failed_trades += 1
                            print(f"   ❌ Failed to execute {action} {symbol}: {str(trade_error)}")
                
                print(f"📊 Auto-execution complete: {executed_trades} executed, {failed_trades} failed")
            elif dry_run_enabled:
                print("   🧪 Dry-run mode: Skipping local trades and Alpaca orders (recommendations displayed only)")
            elif not market_actually_open:
                print("   ⏸️  Trade execution disabled - market is closed")
                print("   💡 AI recommendations generated but not executed (no trades or Alpaca orders)")
            
            # Mark step 3 complete
            self.state['execution_progress']['steps'][3]['status'] = 'completed'
            self._update_progress(3)
            
            # Prepare result
            result = {
                "success": True,
                "timestamp": now_danish.isoformat(),
                "agent": agent,
                "buy_count": buy_count,
                "hold_count": hold_count,
                "sell_count": sell_count,
                "executed_trades": executed_trades,
                "failed_trades": failed_trades,
                "message": f"Executed {executed_trades} trades ({buy_count} BUY, {sell_count} SELL, {hold_count} HOLD)"
            }
            
            self.state['last_result'] = result
            print(f"✅ Auto-trading execution completed successfully!")
            
        except Exception as e:
            print(f"❌ Auto-trading execution failed: {e}")
            import traceback
            traceback.print_exc()
            
            self.state['last_result'] = {
                "success": False,
                "error": str(e),
                "timestamp": datetime.now(pytz.timezone('Europe/Copenhagen')).isoformat()
            }
        
        finally:
            self.state['is_running'] = False
            # Calculate next execution
            self.state['next_execution'] = self._calculate_next_execution()
            self._save_state()
            print("🏁 Auto-trading execution cycle finished")

# Global instance
_scheduler_instance = None

def get_scheduler():
    """Get singleton scheduler instance"""
    global _scheduler_instance
    if _scheduler_instance is None:
        _scheduler_instance = AutoScheduler()
    return _scheduler_instance
