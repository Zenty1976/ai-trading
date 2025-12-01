import os
from dotenv import load_dotenv
load_dotenv()
import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional
import sys

# 将项目根目录加入 Python 路径，便于从子目录直接运行本文件
project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if project_root not in sys.path:
    sys.path.insert(0, project_root)
from tools.general_tools import get_config_value

all_nasdaq_100_symbols = [
    "NVDA", "MSFT", "AAPL", "GOOG", "GOOGL", "AMZN", "META", "AVGO", "TSLA",
    "NFLX", "PLTR", "COST", "ASML", "AMD", "CSCO", "AZN", "TMUS", "MU", "LIN",
    "PEP", "SHOP", "APP", "INTU", "AMAT", "LRCX", "PDD", "QCOM", "ARM", "INTC",
    "BKNG", "AMGN", "TXN", "ISRG", "GILD", "KLAC", "PANW", "ADBE", "HON",
    "CRWD", "CEG", "ADI", "ADP", "DASH", "CMCSA", "VRTX", "MELI", "SBUX",
    "CDNS", "ORLY", "SNPS", "MSTR", "MDLZ", "ABNB", "MRVL", "CTAS", "TRI",
    "MAR", "MNST", "CSX", "ADSK", "PYPL", "FTNT", "AEP", "WDAY", "REGN", "ROP",
    "NXPI", "DDOG", "AXON", "ROST", "IDXX", "EA", "PCAR", "FAST", "EXC", "TTWO",
    "XEL", "ZS", "PAYX", "WBD", "BKR", "CPRT", "CCEP", "FANG", "TEAM", "CHTR",
    "KDP", "MCHP", "GEHC", "VRSK", "CTSH", "CSGP", "KHC", "ODFL", "DXCM", "TTD",
    "ON", "BIIB", "LULU", "CDW", "GFS"
]

def get_yesterday_date(today_date: str) -> str:
    """
    获取昨日日期，考虑休市日。
    Args:
        today_date: 日期字符串，格式 YYYY-MM-DD，代表今天日期。

    Returns:
        yesterday_date: 昨日日期字符串，格式 YYYY-MM-DD。
    """
    # 计算昨日日期，考虑休市日
    today_dt = datetime.strptime(today_date, "%Y-%m-%d")
    yesterday_dt = today_dt - timedelta(days=1)
    
    # 如果昨日是周末，向前找到最近的交易日
    while yesterday_dt.weekday() >= 5:  # 5=Saturday, 6=Sunday
        yesterday_dt -= timedelta(days=1)
    
    yesterday_date = yesterday_dt.strftime("%Y-%m-%d")
    return yesterday_date

def get_open_prices(today_date: str, symbols: List[str], merged_path: Optional[str] = None) -> Dict[str, Optional[float]]:
    """从 data/merged.jsonl 中读取指定日期与标的的开盘价。

    Args:
        today_date: 日期字符串，格式 YYYY-MM-DD。
        symbols: 需要查询的股票代码列表。
        merged_path: 可选，自定义 merged.jsonl 路径；默认读取项目根目录下 data/merged.jsonl。

    Returns:
        {symbol_price: open_price 或 None} 的字典；若未找到对应日期或标的，则值为 None。
    """
    wanted = set(symbols)
    results: Dict[str, Optional[float]] = {}

    if merged_path is None:
        base_dir = Path(__file__).resolve().parents[1]
        merged_file = base_dir / "data" / "merged.jsonl"
    else:
        merged_file = Path(merged_path)

    if not merged_file.exists():
        return results

    with merged_file.open("r", encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            try:
                doc = json.loads(line)
            except Exception:
                continue
            meta = doc.get("Meta Data", {}) if isinstance(doc, dict) else {}
            sym = meta.get("2. Symbol")
            if sym not in wanted:
                continue
            series = doc.get("Time Series (Daily)", {})
            if not isinstance(series, dict):
                continue
            bar = series.get(today_date)
            if isinstance(bar, dict):
                open_val = bar.get("1. buy price")
                try:
                    results[f'{sym}_price'] = float(open_val) if open_val is not None else None
                except Exception:
                    results[f'{sym}_price'] = None

    return results

def get_yesterday_open_and_close_price(today_date: str, symbols: List[str], merged_path: Optional[str] = None) -> tuple[Dict[str, Optional[float]], Dict[str, Optional[float]]]:
    """从 data/merged.jsonl 中读取指定日期与股票的昨日买入价和卖出价。

    Args:
        today_date: 日期字符串，格式 YYYY-MM-DD，代表今天日期。
        symbols: 需要查询的股票代码列表。
        merged_path: 可选，自定义 merged.jsonl 路径；默认读取项目根目录下 data/merged.jsonl。

    Returns:
        (买入价字典, 卖出价字典) 的元组；若未找到对应日期或标的，则值为 None。
    """
    wanted = set(symbols)
    buy_results: Dict[str, Optional[float]] = {}
    sell_results: Dict[str, Optional[float]] = {}

    if merged_path is None:
        base_dir = Path(__file__).resolve().parents[1]
        merged_file = base_dir / "data" / "merged.jsonl"
    else:
        merged_file = Path(merged_path)

    if not merged_file.exists():
        return buy_results, sell_results

    yesterday_date = get_yesterday_date(today_date)

    with merged_file.open("r", encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            try:
                doc = json.loads(line)
            except Exception:
                continue
            meta = doc.get("Meta Data", {}) if isinstance(doc, dict) else {}
            sym = meta.get("2. Symbol")
            if sym not in wanted:
                continue
            series = doc.get("Time Series (Daily)", {})
            if not isinstance(series, dict):
                continue
            
            # 尝试获取昨日买入价和卖出价
            bar = series.get(yesterday_date)
            if isinstance(bar, dict):
                buy_val = bar.get("1. buy price")  # 买入价字段
                sell_val = bar.get("4. sell price")  # 卖出价字段
                
                try:
                    buy_price = float(buy_val) if buy_val is not None else None
                    sell_price = float(sell_val) if sell_val is not None else None
                    buy_results[f'{sym}_price'] = buy_price
                    sell_results[f'{sym}_price'] = sell_price
                except Exception:
                    buy_results[f'{sym}_price'] = None
                    sell_results[f'{sym}_price'] = None
            else:
                # 如果昨日没有数据，尝试向前查找最近的交易日
                today_dt = datetime.strptime(today_date, "%Y-%m-%d")
                yesterday_dt = today_dt - timedelta(days=1)
                current_date = yesterday_dt
                found_data = False
                
                # 最多向前查找5个交易日
                for _ in range(5):
                    current_date -= timedelta(days=1)
                    # 跳过周末
                    while current_date.weekday() >= 5:
                        current_date -= timedelta(days=1)
                    
                    check_date = current_date.strftime("%Y-%m-%d")
                    bar = series.get(check_date)
                    if isinstance(bar, dict):
                        buy_val = bar.get("1. buy price")
                        sell_val = bar.get("4. sell price")
                        
                        try:
                            buy_price = float(buy_val) if buy_val is not None else None
                            sell_price = float(sell_val) if sell_val is not None else None
                            buy_results[f'{sym}_price'] = buy_price
                            sell_results[f'{sym}_price'] = sell_price
                            found_data = True
                            break
                        except Exception:
                            continue
                
                if not found_data:
                    buy_results[f'{sym}_price'] = None
                    sell_results[f'{sym}_price'] = None

    return buy_results, sell_results

def get_yesterday_profit(today_date: str, yesterday_buy_prices: Dict[str, Optional[float]], yesterday_sell_prices: Dict[str, Optional[float]], yesterday_init_position: Dict[str, float]) -> Dict[str, float]:
    """
    获取今日开盘时持仓的收益，收益计算方式为：(昨日收盘价格 - 昨日开盘价格)*当前持仓。
    Args:
        today_date: 日期字符串，格式 YYYY-MM-DD，代表今天日期。
        yesterday_buy_prices: 昨日开盘价格字典，格式为 {symbol_price: price}
        yesterday_sell_prices: 昨日收盘价格字典，格式为 {symbol_price: price}
        yesterday_init_position: 昨日初始持仓字典，格式为 {symbol: weight}

    Returns:
        {symbol: profit} 的字典；若未找到对应日期或标的，则值为 0.0。
    """
    profit_dict = {}
    
    # 遍历所有股票代码
    for symbol in all_nasdaq_100_symbols:
        symbol_price_key = f'{symbol}_price'
        
        # 获取昨日开盘价和收盘价
        buy_price = yesterday_buy_prices.get(symbol_price_key)
        sell_price = yesterday_sell_prices.get(symbol_price_key)
        
        # 获取昨日持仓权重
        position_weight = yesterday_init_position.get(symbol, 0.0)
        
        # 计算收益：(收盘价 - 开盘价) * 持仓权重
        if buy_price is not None and sell_price is not None and position_weight > 0:
            profit = (sell_price - buy_price) * position_weight
            profit_dict[symbol] = round(profit, 4)  # 保留4位小数
        else:
            profit_dict[symbol] = 0.0
    
    return profit_dict

def get_today_init_position(today_date: str, modelname: str) -> Dict[str, float]:
    """
    获取今日开盘时的初始持仓（即文件中上一个交易日代表的持仓）。从../data/agent_data/{modelname}/position/position.jsonl中读取。
    如果同一日期有多条记录，选择id最大的记录作为初始持仓。
    
    Args:
        today_date: 日期字符串，格式 YYYY-MM-DD，代表今天日期。
        modelname: 模型名称，用于构建文件路径。

    Returns:
        {symbol: weight} 的字典；若未找到对应日期，则返回空字典。
    """
    base_dir = Path(__file__).resolve().parents[1]
    position_file = base_dir / "data" / "agent_data" / modelname / "position" / "position.jsonl"

    if not position_file.exists():
        print(f"Position file {position_file} does not exist")
        return {}
    
    yesterday_date = get_yesterday_date(today_date)
    max_id = -1
    latest_positions = {}
  
    with position_file.open("r", encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            try:
                doc = json.loads(line)
                if doc.get("date") == yesterday_date:
                    current_id = doc.get("id", 0)
                    if current_id > max_id:
                        max_id = current_id
                        latest_positions = doc.get("positions", {})
            except Exception:
                continue
    
    return latest_positions

def get_latest_position(today_date: str, modelname: str) -> Dict[str, float]:
    """
    获取最新持仓。从 ../data/agent_data/{modelname}/position/position.jsonl 中读取。
    优先选择当天 (today_date) 中 id 最大的记录；
    若当天无记录，则回退到上一个交易日，选择该日中 id 最大的记录。

    Args:
        today_date: 日期字符串，格式 YYYY-MM-DD，代表今天日期。
        modelname: 模型名称，用于构建文件路径。

    Returns:
        (positions, max_id):
          - positions: {symbol: weight} 的字典；若未找到任何记录，则为空字典。
          - max_id: 选中记录的最大 id；若未找到任何记录，则为 -1。
    """
    base_dir = Path(__file__).resolve().parents[1]
    position_file = base_dir / "data" / "agent_data" / modelname / "position" / "position.jsonl"

    if not position_file.exists():
        return {}, -1
    
    # 先尝试读取当天记录
    max_id_today = -1
    latest_positions_today: Dict[str, float] = {}
    
    with position_file.open("r", encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            try:
                doc = json.loads(line)
                if doc.get("date") == today_date:
                    current_id = doc.get("id", -1)
                    if current_id > max_id_today:
                        max_id_today = current_id
                        latest_positions_today = doc.get("positions", {})
            except Exception:
                continue
    
    if max_id_today >= 0:
        return latest_positions_today, max_id_today

    # 当天没有记录，则回退到上一个交易日
    prev_date = get_yesterday_date(today_date)
    max_id_prev = -1
    latest_positions_prev: Dict[str, float] = {}

    with position_file.open("r", encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            try:
                doc = json.loads(line)
                if doc.get("date") == prev_date:
                    current_id = doc.get("id", -1)
                    if current_id > max_id_prev:
                        max_id_prev = current_id
                        latest_positions_prev = doc.get("positions", {})
            except Exception:
                continue

    return latest_positions_prev, max_id_prev

def add_no_trade_record(today_date: str, modelname: str):
    """
    添加不交易记录。从 ../data/agent_data/{modelname}/position/position.jsonl 中前一日最后一条持仓，并更新在今日的position.jsonl文件中。
    Args:
        today_date: 日期字符串，格式 YYYY-MM-DD，代表今天日期。
        modelname: 模型名称，用于构建文件路径。

    Returns:
        None
    """
    save_item = {}
    current_position, current_action_id = get_latest_position(today_date, modelname)
    
    # If this is the first record (empty position), initialize with default cash and stocks
    if not current_position and current_action_id == -1:
        print(f"⚠️  First record detected, initializing position with $10000 cash")
        current_position = {symbol: 0 for symbol in all_nasdaq_100_symbols}
        current_position['CASH'] = 10000.0
        current_action_id = -1  # Will become 0 after +1
    
    print(f"Current position: CASH={current_position.get('CASH', 0)}, Stocks={len([k for k in current_position if k != 'CASH'])}, ID={current_action_id}")
    save_item["date"] = today_date
    save_item["id"] = current_action_id+1
    save_item["this_action"] = {"action":"no_trade","symbol":"","amount":0}
    
    save_item["positions"] = current_position
    base_dir = Path(__file__).resolve().parents[1]
    position_file = base_dir / "data" / "agent_data" / modelname / "position" / "position.jsonl"
    
    # Ensure the directory exists before opening the file
    position_file.parent.mkdir(parents=True, exist_ok=True)

    with position_file.open("a", encoding="utf-8") as f:
        f.write(json.dumps(save_item) + "\n")
    return 

def is_market_open() -> bool:
    """
    Check if the US stock market (NYSE) is currently open.
    Market hours: 09:30-16:00 EST, Monday-Friday
    
    Returns:
        True if market is open, False otherwise
    """
    from datetime import datetime
    import pytz
    
    eastern = pytz.timezone('US/Eastern')
    now_eastern = datetime.now(eastern)
    
    # Check if weekend
    if now_eastern.weekday() >= 5:  # Saturday=5, Sunday=6
        return False
    
    # Check if within trading hours (09:30-16:00 EST)
    market_open = now_eastern.replace(hour=9, minute=30, second=0, microsecond=0)
    market_close = now_eastern.replace(hour=16, minute=0, second=0, microsecond=0)
    
    return market_open <= now_eastern < market_close

def get_last_trading_day(from_date: str = None) -> str:
    """
    Get the most recent trading day (excluding weekends).
    
    Args:
        from_date: Optional date string (YYYY-MM-DD). If None, uses today.
        
    Returns:
        Last trading day as YYYY-MM-DD string
    """
    if from_date is None:
        check_date = datetime.now()
    else:
        check_date = datetime.strptime(from_date, "%Y-%m-%d")
    
    # If today is a weekend, go back to Friday
    while check_date.weekday() >= 5:  # Saturday=5, Sunday=6
        check_date -= timedelta(days=1)
    
    # If today is a weekday but before market open, might want yesterday's data
    # For simplicity, just return the current trading day
    return check_date.strftime("%Y-%m-%d")

def get_latest_available_date(from_date: str = None, max_lookback_days: int = 10, symbols: List[str] = None) -> Optional[str]:
    """
    Find the most recent date that has actual price data in merged.jsonl.
    
    Args:
        from_date: Optional date string (YYYY-MM-DD). If None, uses today.
        max_lookback_days: Maximum number of days to look back (default 10)
        symbols: Not used, kept for API compatibility
        
    Returns:
        Latest date with available data as YYYY-MM-DD string, or None if not found
    """
    if from_date is None:
        check_date = datetime.now()
    else:
        check_date = datetime.strptime(from_date, "%Y-%m-%d")
    
    # Get path to merged.jsonl
    base_dir = Path(__file__).resolve().parents[1]
    merged_file = base_dir / "data" / "merged.jsonl"
    
    if not merged_file.exists():
        return None
    
    # Check up to max_lookback_days in the past
    for _ in range(max_lookback_days):
        # Skip weekends
        while check_date.weekday() >= 5:  # Saturday=5, Sunday=6
            check_date -= timedelta(days=1)
        
        date_str = check_date.strftime("%Y-%m-%d")
        
        # Check if ANY data exists for this date in merged.jsonl
        has_data = False
        with merged_file.open("r", encoding="utf-8") as f:
            for line in f:
                if not line.strip():
                    continue
                try:
                    doc = json.loads(line)
                    series = doc.get("Time Series (Daily)", {})
                    if isinstance(series, dict) and date_str in series:
                        has_data = True
                        break  # Found data for this date
                except Exception:
                    continue
        
        if has_data:
            return date_str
        
        # Move to previous day
        check_date -= timedelta(days=1)
    
    return None

def fetch_latest_stock_prices(symbols: List[str] = None, include_today: bool = True) -> Dict[str, any]:
    """
    Smart fetch latest stock prices - only fetches missing days and always fetches today.
    
    This function:
    1. Checks existing price data for each symbol
    2. Only fetches missing days (gaps between last data and today)
    3. Always fetches/updates today's data
    4. If no data exists, fetches last 30 days
    5. Never refetches data that's already up-to-date
    
    Args:
        symbols: List of stock symbols. If None, uses all_nasdaq_100_symbols
        include_today: If True, always fetch/update today's data (default True)
        
    Returns:
        Dictionary with:
        {
            "last_trading_day": "YYYY-MM-DD",
            "last_trading_day_data_available": bool,
            "today": "YYYY-MM-DD",
            "today_data_available": bool,
            "market_open": bool,
            "message": str,
            "fetched_symbols": list,
            "skipped_symbols": list
        }
    """
    import sys
    import pytz
    
    if symbols is None:
        symbols = all_nasdaq_100_symbols
    
    eastern = pytz.timezone('US/Eastern')
    now_eastern = datetime.now(eastern)
    today_str = now_eastern.strftime("%Y-%m-%d")
    
    # Get last trading day
    last_trading = get_last_trading_day(today_str)
    
    # Check if market is open
    market_is_open = is_market_open()
    
    result = {
        "last_trading_day": last_trading,
        "last_trading_day_data_available": False,
        "today": today_str,
        "today_data_available": False,
        "market_open": market_is_open,
        "message": "",
        "fetched_symbols": [],
        "skipped_symbols": []
    }
    
    # Use smart fetching from get_daily_price module
    try:
        base_dir = Path(__file__).resolve().parents[1]
        data_dir = base_dir / "data"
        
        # Add data directory to path so we can import the module
        sys.path.insert(0, str(data_dir))
        
        # Import and call smart_fetch_stock_prices
        from get_daily_price import smart_fetch_stock_prices
        
        # Smart fetch - only fetches missing days and today
        fetch_result = smart_fetch_stock_prices(symbols=symbols, force_today=include_today)
        
        result["fetched_symbols"] = fetch_result.get("fetched_symbols", [])
        result["skipped_symbols"] = fetch_result.get("skipped_symbols", [])
        result["message"] = fetch_result.get("message", "Data fetched successfully")
        
        # Check if data was successfully fetched by looking at merged.jsonl
        merged_file = base_dir / "data" / "merged.jsonl"
        if merged_file.exists():
            # Try to get prices for last trading day
            last_day_prices = get_open_prices(last_trading, symbols[:5])  # Test with first 5 symbols
            if any(price is not None for price in last_day_prices.values()):
                result["last_trading_day_data_available"] = True
            
            # Try to get today's prices if different from last trading day
            if today_str != last_trading and include_today:
                today_prices = get_open_prices(today_str, symbols[:5])
                if any(price is not None for price in today_prices.values()):
                    result["today_data_available"] = True
        
    except Exception as e:
        result["message"] = f"⚠️ Error during smart fetch: {str(e)}"
        print(f"Error during smart fetch: {e}")
        import traceback
        traceback.print_exc()
    
    return result

def get_ohlcv_last_n_days(symbols: List[str], n_days: int = 20) -> Dict[str, List[Dict[str, any]]]:
    """
    Get OHLCV (Open, High, Low, Close, Volume) data for the last N days for given symbols.
    Uses existing daily_prices_*.json files - does NOT fetch new data.
    
    Args:
        symbols: List of stock symbols to get data for
        n_days: Number of recent days to include (default 20)
        
    Returns:
        Dictionary mapping symbol to list of OHLCV dictionaries:
        {
            "AAPL": [
                {
                    "date": "2025-11-19",
                    "open": 229.52,
                    "high": 231.45,
                    "low": 228.10,
                    "close": 230.25,
                    "volume": 45123456
                },
                ...
            ],
            ...
        }
    """
    import json
    from pathlib import Path
    
    base_dir = Path(__file__).resolve().parents[1]
    data_dir = base_dir / "data"
    
    result = {}
    
    for symbol in symbols:
        price_file = data_dir / f"daily_prices_{symbol}.json"
        
        if not price_file.exists():
            result[symbol] = []
            continue
        
        try:
            with open(price_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            time_series = data.get('Time Series (Daily)', {})
            
            # Get all dates and sort in descending order (most recent first)
            all_dates = sorted(time_series.keys(), reverse=True)
            
            # Take last n_days
            recent_dates = all_dates[:n_days]
            
            # Build OHLCV list
            ohlcv_list = []
            for date in reversed(recent_dates):  # Reverse to get chronological order
                bar = time_series[date]
                
                # Handle both Alpha Vantage format and standard format
                ohlcv = {
                    "date": date,
                    "open": float(bar.get('1. open') or bar.get('open') or bar.get('1. buy price') or 0),
                    "high": float(bar.get('2. high') or bar.get('high') or 0),
                    "low": float(bar.get('3. low') or bar.get('low') or 0),
                    "close": float(bar.get('4. close') or bar.get('close') or bar.get('4. sell price') or 0),
                    "volume": int(float(bar.get('5. volume') or bar.get('volume') or 0))
                }
                
                ohlcv_list.append(ohlcv)
            
            result[symbol] = ohlcv_list
            
        except Exception as e:
            print(f"Error reading OHLCV data for {symbol}: {e}")
            result[symbol] = []
    
    return result

if __name__ == "__main__":
    today_date = get_config_value("TODAY_DATE")
    signature = get_config_value("SIGNATURE")
    if signature is None:
        raise ValueError("SIGNATURE environment variable is not set")
    print(today_date, signature)
    yesterday_date = get_yesterday_date(today_date)
    # print(yesterday_date)
    today_buy_price = get_open_prices(today_date, all_nasdaq_100_symbols)
    # print(today_buy_price)
    yesterday_buy_prices, yesterday_sell_prices = get_yesterday_open_and_close_price(today_date, all_nasdaq_100_symbols)
    # print(yesterday_buy_prices)
    # print(yesterday_sell_prices)
    today_init_position = get_today_init_position(today_date, signature)
    # print(today_init_position)
    latest_position, latest_action_id = get_latest_position(today_date, signature)
    print(latest_position, latest_action_id)
    yesterday_profit = get_yesterday_profit(today_date, yesterday_buy_prices, yesterday_sell_prices, today_init_position)
    # print(yesterday_profit)
    add_no_trade_record(today_date, signature)
