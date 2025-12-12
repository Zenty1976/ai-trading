"""
Real Trading Ledger - Manages real trading portfolio and trade execution
Separate from training environment with its own $10,000 starting capital per agent
"""

import json
import os
import tempfile
from pathlib import Path
from datetime import datetime
from typing import Dict, List, Optional, Tuple


class RealTradingLedger:
    """
    Manages Real Trading portfolio with $10,000 starting capital (shared across all agents).
    Stores portfolio state in portfolio.json and trade history in trades.jsonl
    """
    
    def __init__(self):
        """
        Initialize Real Trading Ledger (global, shared by all agents)
        """
        # Setup data directories
        base_dir = Path(__file__).resolve().parents[1]
        self.real_trading_dir = base_dir / "data" / "real_trading"
        self.real_trading_dir.mkdir(parents=True, exist_ok=True)
        
        self.portfolio_file = self.real_trading_dir / "portfolio.json"
        self.trades_file = self.real_trading_dir / "trades.jsonl"
        
        # Initialize portfolio if needed
        self._initialize_portfolio()
    
    def _initialize_portfolio(self, starting_cash: float = 10000.0):
        """Initialize portfolio with starting capital if not exists"""
        if not self.portfolio_file.exists():
            initial_portfolio = {
                "cash": starting_cash,
                "positions": {},
                "last_updated": datetime.now().strftime('%Y-%m-%d %H:%M:%S')
            }
            self._write_portfolio(initial_portfolio)
            print(f"✅ Initialized Real Trading portfolio with ${starting_cash:,.2f}")
    
    def _write_portfolio(self, portfolio: Dict):
        """Atomically write portfolio to JSON file"""
        temp_path = None
        try:
            with tempfile.NamedTemporaryFile(
                mode='w',
                dir=self.real_trading_dir,
                delete=False,
                suffix='.tmp'
            ) as temp_file:
                json.dump(portfolio, temp_file, indent=2)
                temp_path = temp_file.name
            
            os.replace(temp_path, self.portfolio_file)
        except Exception as e:
            print(f"❌ Error writing portfolio: {e}")
            if temp_path and os.path.exists(temp_path):
                try:
                    os.unlink(temp_path)
                except:
                    pass
            raise
    
    def _append_trade(self, trade: Dict):
        """Append trade to trades.jsonl file"""
        try:
            with open(self.trades_file, 'a', encoding='utf-8') as f:
                f.write(json.dumps(trade) + '\n')
        except Exception as e:
            print(f"❌ Error appending trade: {e}")
            raise
    
    def get_portfolio(self) -> Dict:
        """Get current portfolio state"""
        try:
            with open(self.portfolio_file, 'r', encoding='utf-8') as f:
                return json.load(f)
        except FileNotFoundError:
            self._initialize_portfolio()
            return self.get_portfolio()
        except Exception as e:
            print(f"❌ Error reading portfolio: {e}")
            raise
    
    def reset_portfolio(self, starting_cash: float = 10000.0) -> Dict:
        """
        Reset portfolio and delete all trade history
        
        Args:
            starting_cash: Starting cash balance (default $10,000)
        
        Returns:
            New portfolio state
        """
        try:
            # Get current portfolio to preserve Alpaca data if it exists
            try:
                current = self.get_portfolio()
                preserve_alpaca = {
                    'portfolio_value': current.get('portfolio_value'),
                    'equity': current.get('equity'),
                    'buying_power': current.get('buying_power'),
                    'last_sync': current.get('last_sync')
                }
            except:
                preserve_alpaca = {}
            
            # Create new portfolio
            new_portfolio = {
                "cash": starting_cash,
                "positions": {},
                "last_updated": datetime.now().strftime('%Y-%m-%d %H:%M:%S')
            }
            
            # Add Alpaca fields if they existed
            for key, value in preserve_alpaca.items():
                if value is not None:
                    new_portfolio[key] = value
            
            # Write new portfolio
            self._write_portfolio(new_portfolio)
            
            # Clear trade history by deleting and recreating empty file
            if self.trades_file.exists():
                self.trades_file.unlink()
            
            # Create empty trades file so append operations work
            self.trades_file.touch()
            
            print(f"✅ Reset Real Trading portfolio to ${starting_cash:,.2f}")
            print(f"✅ Cleared all trade history")
            
            return new_portfolio
            
        except Exception as e:
            print(f"❌ Error resetting portfolio: {e}")
            raise
    
    def import_alpaca_data(self, trades: List[Dict], portfolio: Dict) -> Dict:
        """
        Import data from Alpaca Paper Trading (replaces all local data)
        
        Args:
            trades: List of trade records from Alpaca
            portfolio: Portfolio data from Alpaca
        
        Returns:
            Updated portfolio state
        """
        try:
            # Update portfolio with ALL Alpaca data
            updated_portfolio = {
                "cash": portfolio.get("cash", 0.0),
                "positions": portfolio.get("positions", {}),
                "portfolio_value": portfolio.get("portfolio_value", 0.0),
                "equity": portfolio.get("equity", 0.0),
                "buying_power": portfolio.get("buying_power", 0.0),
                "last_sync": portfolio.get("last_sync", datetime.now().strftime('%Y-%m-%d %H:%M:%S')),
                "last_updated": datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
                "synced_from_alpaca": True
            }
            self._write_portfolio(updated_portfolio)
            
            # Clear and rewrite trades
            if self.trades_file.exists():
                self.trades_file.unlink()
            self.trades_file.touch()
            
            # Write all trades from Alpaca
            for trade in trades:
                self._append_trade(trade)
            
            print(f"✅ Imported {len(trades)} trades from Alpaca")
            print(f"✅ Portfolio synced: ${updated_portfolio['cash']:,.2f} cash, {len(updated_portfolio['positions'])} positions")
            
            return updated_portfolio
            
        except Exception as e:
            print(f"❌ Error importing Alpaca data: {e}")
            raise
    
    def import_saxo_data(self, portfolio: Dict) -> Dict:
        """
        Import data from SaxoBank (updates portfolio only, preserves local trade history)
        
        Args:
            portfolio: Portfolio data from SaxoBank
        
        Returns:
            Updated portfolio state
        """
        try:
            updated_portfolio = {
                "cash": portfolio.get("cash", 0.0),
                "positions": portfolio.get("positions", {}),
                "portfolio_value": portfolio.get("portfolio_value", 0.0),
                "equity": portfolio.get("equity", 0.0),
                "buying_power": portfolio.get("buying_power", 0.0),
                "currency": portfolio.get("currency", "DKK"),
                "last_sync": portfolio.get("last_sync", datetime.now().strftime('%Y-%m-%d %H:%M:%S')),
                "last_updated": datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
                "broker": "saxobank",
                "is_demo": portfolio.get("is_demo", True),
                "synced_from_saxo": True
            }
            self._write_portfolio(updated_portfolio)
            
            print(f"✅ Portfolio synced from SaxoBank: {updated_portfolio['cash']:,.2f} {updated_portfolio['currency']} cash, {len(updated_portfolio['positions'])} positions")
            
            return updated_portfolio
            
        except Exception as e:
            print(f"❌ Error importing SaxoBank data: {e}")
            raise
    
    def get_trades(self, limit: Optional[int] = None) -> List[Dict]:
        """
        Get trade history
        
        Args:
            limit: Maximum number of trades to return (most recent first)
        
        Returns:
            List of trade records (each with unique 'id' field)
        """
        if not self.trades_file.exists():
            return []
        
        try:
            trades = []
            with open(self.trades_file, 'r', encoding='utf-8') as f:
                for idx, line in enumerate(f):
                    if line.strip():
                        try:
                            trade = json.loads(line)
                            # Add unique ID based on line number (0-indexed)
                            trade['id'] = idx
                            trades.append(trade)
                        except json.JSONDecodeError:
                            continue
            
            # Sort by timestamp descending
            trades.sort(key=lambda x: x.get('timestamp', ''), reverse=True)
            
            if limit:
                return trades[:limit]
            return trades
        except Exception as e:
            print(f"❌ Error reading trades: {e}")
            return []
    
    def validate_trade(self, action: str, symbol: str, quantity: int, price: float) -> Tuple[bool, str]:
        """
        Validate if a trade can be executed
        
        Args:
            action: 'buy' or 'sell'
            symbol: Stock symbol
            quantity: Number of shares
            price: Price per share
        
        Returns:
            (is_valid, error_message)
        """
        if quantity <= 0:
            return False, "Quantity must be positive"
        
        if price <= 0:
            return False, "Price must be positive"
        
        portfolio = self.get_portfolio()
        total_cost = quantity * price
        
        if action == 'buy':
            if total_cost > portfolio['cash']:
                return False, f"Insufficient cash. Have ${portfolio['cash']:.2f}, need ${total_cost:.2f}"
            return True, ""
        
        elif action == 'sell':
            current_position = portfolio['positions'].get(symbol, 0)
            if current_position < quantity:
                return False, f"Insufficient shares. Have {current_position} {symbol}, trying to sell {quantity}"
            return True, ""
        
        else:
            return False, f"Invalid action: {action}"
    
    def execute_trade(self, action: str, symbol: str, quantity: int, price: float, date: str, agent: str) -> Dict:
        """
        Execute a trade and update portfolio
        
        Args:
            action: 'buy' or 'sell'
            symbol: Stock symbol
            quantity: Number of shares
            price: Price per share
            date: Trade date
        
        Returns:
            Trade record with updated portfolio state
        
        Raises:
            ValueError: If trade validation fails
        """
        # Validate trade
        is_valid, error_msg = self.validate_trade(action, symbol, quantity, price)
        if not is_valid:
            raise ValueError(error_msg)
        
        # Get current portfolio
        portfolio = self.get_portfolio()
        total_amount = quantity * price
        
        # Update portfolio based on action
        if action == 'buy':
            portfolio['cash'] -= total_amount
            portfolio['positions'][symbol] = portfolio['positions'].get(symbol, 0) + quantity
        elif action == 'sell':
            portfolio['cash'] += total_amount
            portfolio['positions'][symbol] -= quantity
            # Remove position if sold all shares
            if portfolio['positions'][symbol] == 0:
                del portfolio['positions'][symbol]
        
        portfolio['last_updated'] = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        
        # Create trade record
        trade = {
            "timestamp": datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
            "date": date,
            "agent": agent,
            "action": action,
            "symbol": symbol,
            "quantity": quantity,
            "price": price,
            "total": total_amount,
            "cash_after": portfolio['cash'],
            "positions_snapshot": dict(portfolio['positions'])
        }
        
        # Atomic updates
        try:
            # Preserve Alpaca sync data if it exists
            current_portfolio = self.get_portfolio()
            if 'portfolio_value' in current_portfolio:
                portfolio['portfolio_value'] = current_portfolio['portfolio_value']
            if 'equity' in current_portfolio:
                portfolio['equity'] = current_portfolio['equity']
            if 'buying_power' in current_portfolio:
                portfolio['buying_power'] = current_portfolio['buying_power']
            if 'last_sync' in current_portfolio:
                portfolio['last_sync'] = current_portfolio['last_sync']
            
            self._write_portfolio(portfolio)
            self._append_trade(trade)
            print(f"✅ Executed {action.upper()} {quantity} {symbol} @ ${price:.2f} (Total: ${total_amount:.2f})")
            print(f"   Cash: ${portfolio['cash']:.2f}, Positions: {portfolio['positions']}")
            return trade
        except Exception as e:
            print(f"❌ Failed to execute trade: {e}")
            raise
    
    def get_portfolio_value(self, current_prices: Dict[str, float]) -> float:
        """
        Calculate total portfolio value (cash + stock positions)
        
        Args:
            current_prices: Dict of {symbol: price}
        
        Returns:
            Total portfolio value
        """
        portfolio = self.get_portfolio()
        total_value = portfolio['cash']
        
        for symbol, quantity in portfolio['positions'].items():
            if symbol in current_prices:
                total_value += quantity * current_prices[symbol]
        
        return total_value
