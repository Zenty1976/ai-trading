import os
import json
import requests
from datetime import datetime, timedelta
from pathlib import Path


class SaxoBankSync:
    def __init__(self):
        self.client_id = os.getenv('SAXO_CLIENT_ID')
        self.client_secret = os.getenv('SAXO_CLIENT_SECRET')
        self.redirect_uri = os.getenv('SAXO_REDIRECT_URI')
        self.log_prefix = "🔄 [SaxoBank Sync]"
        
        self.saxo_environment = os.getenv('SAXO_ENVIRONMENT', 'sim')
        
        if self.saxo_environment == 'live':
            self.auth_base_url = "https://live.logonvalidation.net"
            self.api_base_url = "https://gateway.saxobank.com/openapi"
        else:
            self.auth_base_url = "https://sim.logonvalidation.net"
            self.api_base_url = "https://gateway.saxobank.com/sim/openapi"
        
        self.token_file = Path(__file__).resolve().parents[1] / "data" / "saxo_tokens.json"
        self.token_file.parent.mkdir(parents=True, exist_ok=True)
        
        if not self.client_id or not self.client_secret:
            self.enabled = False
            print(f"{self.log_prefix} ⚠️  Disabled - SAXO_CLIENT_ID and SAXO_CLIENT_SECRET not configured")
            return
        
        self.enabled = True
        self.is_demo = self.saxo_environment != 'live'
        print(f"{self.log_prefix} ✅ Enabled - SaxoBank {'Demo' if self.is_demo else 'Live'} Trading")
        print(f"{self.log_prefix}    API Base: {self.api_base_url}")
    
    def get_auth_url(self, state: str = None) -> str:
        if not state:
            state = str(int(datetime.now().timestamp()))
        
        params = {
            'response_type': 'code',
            'client_id': self.client_id,
            'redirect_uri': self.redirect_uri,
            'state': state
        }
        
        query = '&'.join(f"{k}={v}" for k, v in params.items())
        return f"{self.auth_base_url}/authorize?{query}"
    
    def exchange_code_for_tokens(self, code: str) -> dict:
        try:
            import base64
            credentials = base64.b64encode(f"{self.client_id}:{self.client_secret}".encode()).decode()
            
            response = requests.post(
                f"{self.auth_base_url}/token",
                headers={
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Authorization': f'Basic {credentials}'
                },
                data={
                    'grant_type': 'authorization_code',
                    'code': code,
                    'redirect_uri': self.redirect_uri
                }
            )
            
            if not response.ok:
                print(f"{self.log_prefix} ❌ Token exchange failed: {response.text}")
                return {"success": False, "error": response.text}
            
            tokens = response.json()
            
            token_data = {
                'access_token': tokens.get('access_token'),
                'refresh_token': tokens.get('refresh_token'),
                'expires_at': datetime.now().timestamp() + tokens.get('expires_in', 1200),
                'token_type': tokens.get('token_type', 'Bearer')
            }
            
            with open(self.token_file, 'w') as f:
                json.dump(token_data, f, indent=2)
            
            print(f"{self.log_prefix} ✅ Tokens saved successfully")
            return {"success": True, "tokens": token_data}
            
        except Exception as e:
            print(f"{self.log_prefix} ❌ Token exchange error: {e}")
            return {"success": False, "error": str(e)}
    
    def refresh_access_token(self) -> dict:
        try:
            tokens = self._load_tokens()
            if not tokens or not tokens.get('refresh_token'):
                return {"success": False, "error": "No refresh token available"}
            
            import base64
            credentials = base64.b64encode(f"{self.client_id}:{self.client_secret}".encode()).decode()
            
            response = requests.post(
                f"{self.auth_base_url}/token",
                headers={
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Authorization': f'Basic {credentials}'
                },
                data={
                    'grant_type': 'refresh_token',
                    'refresh_token': tokens['refresh_token']
                }
            )
            
            if not response.ok:
                print(f"{self.log_prefix} ❌ Token refresh failed: {response.text}")
                return {"success": False, "error": response.text}
            
            new_tokens = response.json()
            
            token_data = {
                'access_token': new_tokens.get('access_token'),
                'refresh_token': new_tokens.get('refresh_token', tokens['refresh_token']),
                'expires_at': datetime.now().timestamp() + new_tokens.get('expires_in', 1200),
                'token_type': new_tokens.get('token_type', 'Bearer')
            }
            
            with open(self.token_file, 'w') as f:
                json.dump(token_data, f, indent=2)
            
            print(f"{self.log_prefix} ✅ Token refreshed successfully")
            return {"success": True, "tokens": token_data}
            
        except Exception as e:
            print(f"{self.log_prefix} ❌ Token refresh error: {e}")
            return {"success": False, "error": str(e)}
    
    def _load_tokens(self) -> dict:
        try:
            if self.token_file.exists():
                with open(self.token_file, 'r') as f:
                    return json.load(f)
        except Exception as e:
            print(f"{self.log_prefix} ⚠️  Could not load tokens: {e}")
        return None
    
    def _get_valid_token(self) -> str:
        tokens = self._load_tokens()
        if not tokens:
            return None
        
        if tokens.get('expires_at', 0) < datetime.now().timestamp() + 60:
            result = self.refresh_access_token()
            if result.get('success'):
                tokens = result['tokens']
            else:
                return None
        
        return tokens.get('access_token')
    
    def is_authenticated(self) -> bool:
        token = self._get_valid_token()
        return token is not None
    
    def _api_request(self, method: str, endpoint: str, data: dict = None, params: dict = None) -> dict:
        token = self._get_valid_token()
        if not token:
            return {"success": False, "error": "Not authenticated", "needs_auth": True}
        
        url = f"{self.api_base_url}{endpoint}"
        headers = {
            'Authorization': f'Bearer {token}',
            'Content-Type': 'application/json'
        }
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, params=params)
            elif method == 'POST':
                response = requests.post(url, headers=headers, json=data)
            elif method == 'PUT':
                response = requests.put(url, headers=headers, json=data)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers)
            else:
                return {"success": False, "error": f"Unknown method: {method}"}
            
            if response.status_code == 401:
                result = self.refresh_access_token()
                if result.get('success'):
                    return self._api_request(method, endpoint, data, params)
                return {"success": False, "error": "Authentication expired", "needs_auth": True}
            
            if not response.ok:
                return {"success": False, "error": response.text, "status_code": response.status_code}
            
            if response.text:
                return {"success": True, "data": response.json()}
            return {"success": True, "data": {}}
            
        except Exception as e:
            return {"success": False, "error": str(e)}
    
    def search_instruments(self, query: str) -> dict:
        result = self._api_request(
            'GET',
            '/ref/v1/instruments',
            params={
                'Keywords': query,
                'AssetTypes': 'Stock',
                '$top': 20
            }
        )
        return result
    
    def get_instrument_by_symbol(self, symbol: str) -> dict:
        result = self.search_instruments(symbol)
        if not result.get('success'):
            return result
        
        data = result.get('data', {})
        instruments = data.get('Data', [])
        
        for inst in instruments:
            if inst.get('Symbol', '').upper() == symbol.upper():
                return {"success": True, "instrument": inst}
        
        if instruments:
            return {"success": True, "instrument": instruments[0]}
        
        return {"success": False, "error": f"Instrument not found: {symbol}"}
    
    def get_quote(self, uic: int, asset_type: str = 'Stock') -> dict:
        result = self._api_request(
            'GET',
            '/trade/v1/infoprices',
            params={
                'Uic': uic,
                'AssetType': asset_type,
                'FieldGroups': 'Quote,PriceInfo,PriceInfoDetails'
            }
        )
        return result
    
    def get_historical_prices(self, uic: int, asset_type: str = 'Stock', days: int = 30) -> dict:
        from_date = (datetime.now() - timedelta(days=days)).strftime('%Y-%m-%d')
        
        result = self._api_request(
            'GET',
            '/chart/v1/charts',
            params={
                'Uic': uic,
                'AssetType': asset_type,
                'Horizon': days,
                'Mode': 'From',
                'Time': from_date
            }
        )
        return result
    
    def get_balances(self) -> dict:
        result = self._api_request('GET', '/port/v1/balances/me')
        return result
    
    def get_accounts(self) -> dict:
        result = self._api_request('GET', '/port/v1/accounts/me')
        return result
    
    def get_positions(self, client_key: str = None) -> dict:
        endpoint = '/port/v1/positions/me'
        if client_key:
            endpoint += f'?ClientKey={client_key}'
        result = self._api_request('GET', endpoint)
        return result
    
    def get_orders(self, client_key: str = None) -> dict:
        endpoint = '/port/v1/orders/me'
        if client_key:
            endpoint += f'?ClientKey={client_key}'
        result = self._api_request('GET', endpoint)
        return result
    
    def place_order(self, account_key: str, uic: int, amount: int, buy_sell: str, 
                   asset_type: str = 'Stock', order_type: str = 'Market') -> dict:
        order_data = {
            'AccountKey': account_key,
            'Uic': uic,
            'AssetType': asset_type,
            'Amount': amount,
            'BuySell': buy_sell,
            'OrderType': order_type,
            'OrderDuration': {'DurationType': 'DayOrder'}
        }
        
        result = self._api_request('POST', '/trade/v2/orders', data=order_data)
        
        if result.get('success'):
            print(f"{self.log_prefix} ✅ {buy_sell} order placed: {amount} units of UIC {uic}")
        else:
            print(f"{self.log_prefix} ❌ Order failed: {result.get('error')}")
        
        return result
    
    def submit_buy_order(self, symbol: str, quantity: int, price: float = None) -> dict:
        if not self.enabled:
            return {"success": False, "message": "SaxoBank sync disabled"}
        
        inst_result = self.get_instrument_by_symbol(symbol)
        if not inst_result.get('success'):
            return inst_result
        
        instrument = inst_result['instrument']
        uic = instrument.get('Identifier')
        
        accounts_result = self.get_accounts()
        if not accounts_result.get('success'):
            return accounts_result
        
        accounts_data = accounts_result.get('data', {})
        accounts = accounts_data.get('Data', [])
        if not accounts:
            return {"success": False, "error": "No accounts found"}
        
        account_key = accounts[0].get('AccountKey')
        
        return self.place_order(account_key, uic, quantity, 'Buy')
    
    def submit_sell_order(self, symbol: str, quantity: int, price: float = None) -> dict:
        if not self.enabled:
            return {"success": False, "message": "SaxoBank sync disabled"}
        
        inst_result = self.get_instrument_by_symbol(symbol)
        if not inst_result.get('success'):
            return inst_result
        
        instrument = inst_result['instrument']
        uic = instrument.get('Identifier')
        
        accounts_result = self.get_accounts()
        if not accounts_result.get('success'):
            return accounts_result
        
        accounts_data = accounts_result.get('data', {})
        accounts = accounts_data.get('Data', [])
        if not accounts:
            return {"success": False, "error": "No accounts found"}
        
        account_key = accounts[0].get('AccountKey')
        
        return self.place_order(account_key, uic, quantity, 'Sell')
    
    def get_yesterday_portfolio_value(self) -> float:
        try:
            history_file = Path(__file__).resolve().parents[1] / "data" / "real_trading" / "portfolio_history.jsonl"
            if not history_file.exists():
                return None
            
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
        if not self.enabled:
            return {"success": False, "message": "SaxoBank sync disabled"}
        
        balances_result = self.get_balances()
        if not balances_result.get('success'):
            return balances_result
        
        balances = balances_result.get('data', {})
        
        cash = balances.get('CashBalance', 0)
        total_value = balances.get('TotalValue', 0)
        margin_available = balances.get('MarginAvailableForTrading', 0)
        
        return {
            "success": True,
            "cash": float(cash),
            "portfolio_value": float(total_value),
            "buying_power": float(margin_available),
            "equity": float(total_value),
            "currency": balances.get('Currency', 'DKK')
        }
    
    def get_positions_formatted(self) -> dict:
        if not self.enabled:
            return {"success": False, "message": "SaxoBank sync disabled"}
        
        positions_result = self.get_positions()
        if not positions_result.get('success'):
            return positions_result
        
        data = positions_result.get('data', {})
        positions_list = data.get('Data', [])
        
        formatted_positions = []
        for pos in positions_list:
            position_base = pos.get('PositionBase', {})
            position_view = pos.get('PositionView', {})
            
            formatted_positions.append({
                "symbol": pos.get('DisplayAndFormat', {}).get('Symbol', 'Unknown'),
                "qty": float(position_base.get('Amount', 0)),
                "avg_entry_price": float(position_view.get('AverageOpenPrice', 0)),
                "current_price": float(position_view.get('CurrentPrice', 0)),
                "market_value": float(position_view.get('MarketValue', 0)),
                "unrealized_pl": float(position_view.get('ProfitLossOnTrade', 0)),
                "uic": pos.get('PositionBase', {}).get('Uic')
            })
        
        return {"success": True, "positions": formatted_positions}
    
    def sync_from_saxo(self) -> dict:
        if not self.enabled:
            return {"success": False, "message": "SaxoBank sync disabled"}
        
        if not self.is_authenticated():
            return {"success": False, "error": "Not authenticated", "needs_auth": True}
        
        print(f"{self.log_prefix} 📥 Starting sync from SaxoBank {'Demo' if self.is_demo else 'Live'}...")
        
        try:
            account_info = self.get_account_info()
            if not account_info.get("success"):
                return account_info
            
            positions_info = self.get_positions_formatted()
            if not positions_info.get("success"):
                return positions_info
            
            positions_dict = {}
            for pos in positions_info.get("positions", []):
                positions_dict[pos["symbol"]] = int(pos["qty"])
            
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
                "currency": account_info.get("currency", "DKK"),
                "last_sync": datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
                "broker": "saxobank",
                "is_demo": self.is_demo
            }
            
            portfolio_file = Path(__file__).resolve().parents[1] / "data" / "real_trading" / "portfolio.json"
            portfolio_file.parent.mkdir(parents=True, exist_ok=True)
            
            try:
                with open(portfolio_file, 'w', encoding='utf-8') as f:
                    json.dump(portfolio_data, f, indent=2)
                print(f"{self.log_prefix} 💾 Portfolio data saved to portfolio.json")
            except Exception as save_err:
                print(f"{self.log_prefix} ⚠️  Failed to save portfolio.json: {save_err}")
            
            try:
                today = datetime.now().strftime('%Y-%m-%d')
                history_file = Path(__file__).resolve().parents[1] / "data" / "real_trading" / "portfolio_history.jsonl"
                
                history_entries = {}
                if history_file.exists():
                    with open(history_file, 'r', encoding='utf-8') as f:
                        for line in f:
                            if line.strip():
                                entry = json.loads(line)
                                history_entries[entry['date']] = entry
                
                history_entries[today] = {
                    'date': today,
                    'portfolio_value': account_info['portfolio_value'],
                    'cash': account_info['cash'],
                    'equity': account_info['equity'],
                    'buying_power': account_info['buying_power'],
                    'timestamp': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
                }
                
                with open(history_file, 'w', encoding='utf-8') as f:
                    for date in sorted(history_entries.keys()):
                        f.write(json.dumps(history_entries[date]) + '\n')
                
                print(f"{self.log_prefix} 📊 Portfolio history updated for {today}")
            except Exception as history_err:
                print(f"{self.log_prefix} ⚠️  Failed to save portfolio history: {history_err}")
            
            print(f"{self.log_prefix} ✅ Sync complete:")
            print(f"{self.log_prefix}    Account: {account_info['portfolio_value']:.2f} {account_info.get('currency', 'DKK')} total, {account_info['cash']:.2f} cash")
            print(f"{self.log_prefix}    Positions: {len(positions_dict)} open positions")
            
            return {
                "success": True,
                "account": account_info,
                "positions": positions_dict,
                "portfolio": portfolio_data
            }
            
        except Exception as e:
            error_msg = f"Failed to sync from SaxoBank: {str(e)}"
            print(f"{self.log_prefix} ❌ {error_msg}")
            return {"success": False, "error": error_msg}
    
    def get_account_type(self) -> dict:
        if not self.enabled:
            return {
                "success": False,
                "is_paper": True,
                "message": "SaxoBank sync disabled"
            }
        
        return {
            "success": True,
            "is_paper": self.is_demo,
            "account_type": "Demo Trading" if self.is_demo else "Live Trading",
            "broker": "SaxoBank"
        }


saxo_sync = SaxoBankSync()
