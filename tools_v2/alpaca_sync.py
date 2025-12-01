import os
import json
from datetime import datetime
from alpaca.trading.client import TradingClient
from alpaca.trading.requests import MarketOrderRequest, GetOrdersRequest
from alpaca.trading.enums import OrderSide, TimeInForce, QueryOrderStatus


class AlpacaPaperTradingSync:
    def __init__(self):
        self.api_key = os.getenv('ALPACA_API_KEY')
        self.secret_key = os.getenv('ALPACA_SECRET_KEY')
        self.log_prefix = "🔄 [Alpaca Sync]"
        self.is_paper_trading = True
        
        if not self.api_key or not self.secret_key:
            self.enabled = False
            self.trading_client = None
            print(f"{self.log_prefix} ⚠️  Disabled - ALPACA_API_KEY and ALPACA_SECRET_KEY not configured")
            print(f"{self.log_prefix}    App will continue to work, but trades won't sync to Alpaca")
            return
        
        try:
            self.trading_client = TradingClient(
                api_key=self.api_key,
                secret_key=self.secret_key,
                paper=True
            )
            self.enabled = True
            self.is_paper_trading = True
            print(f"{self.log_prefix} ✅ Enabled - Connected to Alpaca Paper Trading")
        except Exception as e:
            self.enabled = False
            self.trading_client = None
            print(f"{self.log_prefix} ⚠️  Failed to initialize: {str(e)}")
            print(f"{self.log_prefix}    App will continue to work, but trades won't sync to Alpaca")
    
    def submit_buy_order(self, symbol: str, quantity: float, price: float = None) -> dict:
        if not self.enabled:
            return {"success": False, "message": "Alpaca sync disabled"}
        
        try:
            print(f"{self.log_prefix} Submitting BUY order: {quantity} shares of {symbol}")
            
            market_order_data = MarketOrderRequest(
                symbol=symbol,
                qty=quantity,
                side=OrderSide.BUY,
                time_in_force=TimeInForce.DAY
            )
            
            order = self.trading_client.submit_order(order_data=market_order_data)
            
            print(f"{self.log_prefix} ✅ BUY order successful - Order ID: {order.id}")
            print(f"{self.log_prefix}    Symbol: {order.symbol}, Qty: {order.qty}, Status: {order.status}")
            
            return {
                "success": True,
                "order_id": str(order.id),
                "symbol": order.symbol,
                "qty": str(order.qty),
                "side": order.side.value,
                "status": order.status.value,
                "submitted_at": str(order.submitted_at)
            }
            
        except Exception as e:
            error_msg = f"Failed to submit BUY order to Alpaca: {str(e)}"
            print(f"{self.log_prefix} ❌ {error_msg}")
            return {
                "success": False,
                "error": error_msg,
                "symbol": symbol,
                "qty": quantity
            }
    
    def submit_sell_order(self, symbol: str, quantity: float, price: float = None) -> dict:
        if not self.enabled:
            return {"success": False, "message": "Alpaca sync disabled"}
        
        try:
            print(f"{self.log_prefix} Submitting SELL order: {quantity} shares of {symbol}")
            
            market_order_data = MarketOrderRequest(
                symbol=symbol,
                qty=quantity,
                side=OrderSide.SELL,
                time_in_force=TimeInForce.DAY
            )
            
            order = self.trading_client.submit_order(order_data=market_order_data)
            
            print(f"{self.log_prefix} ✅ SELL order successful - Order ID: {order.id}")
            print(f"{self.log_prefix}    Symbol: {order.symbol}, Qty: {order.qty}, Status: {order.status}")
            
            return {
                "success": True,
                "order_id": str(order.id),
                "symbol": order.symbol,
                "qty": str(order.qty),
                "side": order.side.value,
                "status": order.status.value,
                "submitted_at": str(order.submitted_at)
            }
            
        except Exception as e:
            error_msg = f"Failed to submit SELL order to Alpaca: {str(e)}"
            print(f"{self.log_prefix} ❌ {error_msg}")
            return {
                "success": False,
                "error": error_msg,
                "symbol": symbol,
                "qty": quantity
            }
    
    def get_yesterday_portfolio_value(self) -> float:
        """Get yesterday's portfolio value from portfolio_history.jsonl"""
        try:
            from pathlib import Path
            from datetime import datetime, timedelta
            
            history_file = Path(__file__).resolve().parents[1] / "data" / "real_trading" / "portfolio_history.jsonl"
            if not history_file.exists():
                return None
            
            today = datetime.now().strftime('%Y-%m-%d')
            yesterday = (datetime.now() - timedelta(days=1)).strftime('%Y-%m-%d')
            
            with open(history_file, 'r', encoding='utf-8') as f:
                for line in f:
                    if not line.strip():
                        continue
                    entry = json.loads(line)
                    if entry.get('date') == yesterday:
                        return entry.get('portfolio_value')
            
            return None
        except Exception as e:
            print(f"{self.log_prefix} ⚠️  Could not get yesterday's portfolio value: {e}")
            return None
    
    def get_account_info(self) -> dict:
        try:
            account = self.trading_client.get_account()
            return {
                "success": True,
                "account_number": account.account_number,
                "cash": float(account.cash),
                "portfolio_value": float(account.portfolio_value),
                "buying_power": float(account.buying_power),
                "equity": float(account.equity)
            }
        except Exception as e:
            error_msg = f"Failed to get account info: {str(e)}"
            print(f"{self.log_prefix} ❌ {error_msg}")
            return {"success": False, "error": error_msg}
    
    def get_positions(self) -> dict:
        try:
            positions = self.trading_client.get_all_positions()
            position_list = []
            for pos in positions:
                position_list.append({
                    "symbol": pos.symbol,
                    "qty": float(pos.qty),
                    "avg_entry_price": float(pos.avg_entry_price),
                    "current_price": float(pos.current_price),
                    "market_value": float(pos.market_value),
                    "unrealized_pl": float(pos.unrealized_pl)
                })
            
            return {"success": True, "positions": position_list}
        except Exception as e:
            error_msg = f"Failed to get positions: {str(e)}"
            print(f"{self.log_prefix} ❌ {error_msg}")
            return {"success": False, "error": error_msg}
    
    def get_order_history(self, limit=500) -> dict:
        if not self.enabled:
            return {"success": False, "message": "Alpaca sync disabled"}
        
        try:
            get_orders_data = GetOrdersRequest(
                status=QueryOrderStatus.CLOSED,
                limit=limit,
                nested=True
            )
            
            orders = self.trading_client.get_orders(filter=get_orders_data)
            
            order_list = []
            for order in orders:
                try:
                    filled_qty = float(order.filled_qty) if order.filled_qty else 0.0
                    if filled_qty > 0:
                        order_list.append({
                            "order_id": str(order.id),
                            "symbol": order.symbol,
                            "side": order.side.value if order.side else "unknown",
                            "qty": filled_qty,
                            "filled_avg_price": float(order.filled_avg_price) if order.filled_avg_price else 0.0,
                            "status": order.status.value if order.status else "unknown",
                            "filled_at": str(order.filled_at) if order.filled_at else str(order.created_at),
                            "created_at": str(order.created_at)
                        })
                except (ValueError, TypeError, AttributeError) as e:
                    print(f"{self.log_prefix} ⚠️  Skipping malformed order: {e}")
                    continue
            
            return {"success": True, "orders": order_list}
        except Exception as e:
            error_msg = f"Failed to get order history: {str(e)}"
            print(f"{self.log_prefix} ❌ {error_msg}")
            return {"success": False, "error": error_msg}
    
    def sync_from_alpaca(self) -> dict:
        if not self.enabled:
            return {"success": False, "message": "Alpaca sync disabled"}
        
        print(f"{self.log_prefix} 📥 Starting sync from Alpaca Paper Trading...")
        
        try:
            account_info = self.get_account_info()
            if not account_info.get("success"):
                return account_info
            
            positions_info = self.get_positions()
            if not positions_info.get("success"):
                return positions_info
            
            orders_info = self.get_order_history(limit=500)
            if not orders_info.get("success"):
                return orders_info
            
            positions_dict = {}
            for pos in positions_info.get("positions", []):
                positions_dict[pos["symbol"]] = int(pos["qty"])
            
            trades = []
            for order in orders_info.get("orders", []):
                filled_at = order.get("filled_at", "")
                try:
                    if 'T' in filled_at:
                        date_part = filled_at.split('T')[0]
                    else:
                        date_part = filled_at.split(' ')[0]
                except:
                    date_part = datetime.now().strftime('%Y-%m-%d')
                
                action = order["side"].lower()
                symbol = order["symbol"]
                quantity = int(order["qty"])
                price = order["filled_avg_price"]
                total = quantity * price
                
                trades.append({
                    "timestamp": filled_at,
                    "date": date_part,
                    "agent": "alpaca_sync",
                    "action": action,
                    "symbol": symbol,
                    "quantity": quantity,
                    "price": price,
                    "total": total,
                    "alpaca_order_id": order["order_id"]
                })
            
            trades.sort(key=lambda x: x["timestamp"])
            
            # Calculate daily change percentage
            current_value = account_info["portfolio_value"]
            yesterday_value = self.get_yesterday_portfolio_value()
            pct_change = None
            
            if yesterday_value and yesterday_value > 0:
                pct_change = ((current_value - yesterday_value) / yesterday_value) * 100
            
            portfolio_data = {
                "cash": account_info["cash"],
                "positions": positions_dict,
                "portfolio_value": account_info["portfolio_value"],
                "equity": account_info["equity"],
                "buying_power": account_info["buying_power"],
                "pct_change": pct_change,
                "yesterday_value": yesterday_value,
                "last_sync": datetime.now().strftime('%Y-%m-%d %H:%M:%S')
            }
            
            # Save portfolio data to file
            from pathlib import Path
            portfolio_file = Path(__file__).resolve().parents[1] / "data" / "real_trading" / "portfolio.json"
            portfolio_file.parent.mkdir(parents=True, exist_ok=True)
            
            try:
                with open(portfolio_file, 'w', encoding='utf-8') as f:
                    json.dump(portfolio_data, f, indent=2)
                print(f"{self.log_prefix} 💾 Portfolio data saved to portfolio.json")
            except Exception as save_err:
                print(f"{self.log_prefix} ⚠️  Failed to save portfolio.json: {save_err}")
            
            # Save daily portfolio value to history (one per day)
            try:
                today = datetime.now().strftime('%Y-%m-%d')
                history_file = Path(__file__).resolve().parents[1] / "data" / "real_trading" / "portfolio_history.jsonl"
                
                # Read existing history
                history_entries = {}
                if history_file.exists():
                    with open(history_file, 'r', encoding='utf-8') as f:
                        for line in f:
                            if line.strip():
                                entry = json.loads(line)
                                history_entries[entry['date']] = entry
                
                # Update today's entry (only keep latest sync for today)
                history_entries[today] = {
                    'date': today,
                    'portfolio_value': account_info['portfolio_value'],
                    'cash': account_info['cash'],
                    'equity': account_info['equity'],
                    'buying_power': account_info['buying_power'],
                    'timestamp': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
                }
                
                # Write all entries back
                with open(history_file, 'w', encoding='utf-8') as f:
                    for date in sorted(history_entries.keys()):
                        f.write(json.dumps(history_entries[date]) + '\n')
                
                print(f"{self.log_prefix} 📊 Portfolio history updated for {today}")
            except Exception as history_err:
                print(f"{self.log_prefix} ⚠️  Failed to save portfolio history: {history_err}")
            
            print(f"{self.log_prefix} ✅ Sync complete:")
            print(f"{self.log_prefix}    Account: ${account_info['portfolio_value']:.2f} total, ${account_info['cash']:.2f} cash")
            print(f"{self.log_prefix}    Positions: {len(positions_dict)} open positions")
            print(f"{self.log_prefix}    Orders: {len(trades)} filled orders")
            
            return {
                "success": True,
                "account": account_info,
                "positions": positions_dict,
                "trades": trades,
                "portfolio": portfolio_data
            }
            
        except Exception as e:
            error_msg = f"Failed to sync from Alpaca: {str(e)}"
            print(f"{self.log_prefix} ❌ {error_msg}")
            return {"success": False, "error": error_msg}
    
    def get_account_type(self) -> dict:
        """Returns whether this is Paper Trading or Live Trading"""
        if not self.enabled:
            return {
                "success": False,
                "is_paper": True,
                "message": "Alpaca sync disabled"
            }
        
        return {
            "success": True,
            "is_paper": self.is_paper_trading,
            "account_type": "Paper Trading" if self.is_paper_trading else "Live Trading"
        }


alpaca_sync = AlpacaPaperTradingSync()
