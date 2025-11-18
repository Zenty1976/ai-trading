import os
from datetime import datetime
from alpaca.trading.client import TradingClient
from alpaca.trading.requests import MarketOrderRequest
from alpaca.trading.enums import OrderSide, TimeInForce


class AlpacaPaperTradingSync:
    def __init__(self):
        self.api_key = os.getenv('ALPACA_API_KEY')
        self.secret_key = os.getenv('ALPACA_SECRET_KEY')
        self.log_prefix = "🔄 [Alpaca Sync]"
        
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


alpaca_sync = AlpacaPaperTradingSync()
