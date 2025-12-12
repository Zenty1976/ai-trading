import requests
import os
from dotenv import load_dotenv
load_dotenv()
import json
from datetime import datetime, timedelta
import yfinance as yf
import pandas as pd
from alpaca.data.historical import StockHistoricalDataClient
from alpaca.data.requests import StockBarsRequest
from alpaca.data.timeframe import TimeFrame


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

def get_config():
    config_path = os.path.join(os.path.dirname(__file__), '..', 'configs', 'default_config.json')
    try:
        with open(config_path, 'r') as f:
            return json.load(f)
    except:
        return {}

def get_stock_data_provider():
    config = get_config()
    return config.get('stock_data_provider', 'alphavantage')

def get_date_range():
    config = get_config()
    date_range = config.get('date_range', {})
    init_date = date_range.get('init_date', '2024-10-01')
    end_date = date_range.get('end_date', '2024-10-18')
    return init_date, end_date

def get_daily_price_finnhub(SYMBOL: str):
    APIKEY = os.getenv("FINNHUB_API_KEY")
    
    to_timestamp = int(datetime.now().timestamp())
    from_timestamp = to_timestamp - (365 * 24 * 60 * 60)
    
    url = f'https://finnhub.io/api/v1/stock/candle'
    params = {
        'symbol': SYMBOL,
        'resolution': 'D',
        'from': from_timestamp,
        'to': to_timestamp,
        'token': APIKEY
    }
    
    r = requests.get(url, params=params)
    data = r.json()
    
    if data.get('error'):
        print(f"Finnhub API error for {SYMBOL}: {data['error']}")
        print(f"Note: Finnhub free tier may not support candle endpoint for US stocks")
        return None
    
    if data.get('s') == 'no_data' or not data.get('t'):
        print(f"No data available for {SYMBOL} from Finnhub")
        return None
    
    time_series = {}
    for i in range(len(data['t'])):
        date = datetime.fromtimestamp(data['t'][i]).strftime('%Y-%m-%d')
        time_series[date] = {
            "1. open": str(data['o'][i]),
            "2. high": str(data['h'][i]),
            "3. low": str(data['l'][i]),
            "4. close": str(data['c'][i]),
            "5. volume": str(data['v'][i])
        }
    
    formatted_data = {
        "Meta Data": {
            "1. Information": "Daily Prices (Finnhub)",
            "2. Symbol": SYMBOL,
            "3. Last Refreshed": datetime.now().strftime('%Y-%m-%d'),
            "4. Output Size": "Compact",
            "5. Time Zone": "US/Eastern"
        },
        "Time Series (Daily)": time_series
    }
    
    return formatted_data

def get_daily_price_alphavantage(SYMBOL: str):
    FUNCTION = "TIME_SERIES_DAILY"
    OUTPUTSIZE = 'compact'
    APIKEY = os.getenv("ALPHAADVANTAGE_API_KEY")
    url = f'https://www.alphavantage.co/query?function={FUNCTION}&symbol={SYMBOL}&outputsize={OUTPUTSIZE}&apikey={APIKEY}'
    r = requests.get(url)
    data = r.json()
    
    if data.get('Note') is not None or data.get('Information') is not None:
        print(f"Error: {data}")
        return None
    
    return data

def get_daily_price_yfinance(SYMBOL: str):
    try:
        ticker = yf.Ticker(SYMBOL)
        hist = ticker.history(period="1y", interval="1d")
        
        if hist.empty:
            print(f"No data for {SYMBOL}")
            return None
        
        time_series = {}
        for date, row in hist.iterrows():
            date_str = date.strftime('%Y-%m-%d')
            time_series[date_str] = {
                "1. open": str(row['Open']),
                "2. high": str(row['High']),
                "3. low": str(row['Low']),
                "4. close": str(row['Close']),
                "5. volume": str(int(row['Volume']))
            }
        
        formatted_data = {
            "Meta Data": {
                "1. Information": "Daily Prices (yfinance)",
                "2. Symbol": SYMBOL,
                "3. Last Refreshed": datetime.now().strftime('%Y-%m-%d'),
                "4. Output Size": "Compact",
                "5. Time Zone": "US/Eastern"
            },
            "Time Series (Daily)": time_series
        }
        
        return formatted_data
    except Exception as e:
        print(f"Error fetching yfinance data for {SYMBOL}: {e}")
        return None

def get_daily_price_alpaca(SYMBOL: str, start_date_str: str = None, end_date_str: str = None):
    try:
        api_key = os.getenv("ALPACA_API_KEY")
        secret_key = os.getenv("ALPACA_SECRET_KEY")
        
        if not api_key or not secret_key:
            print(f"Error: Alpaca API credentials not set")
            return None
        
        client = StockHistoricalDataClient(api_key, secret_key)
        
        # If dates not provided, get from config
        if start_date_str is None or end_date_str is None:
            init_date_str, config_end_date_str = get_date_range()
        else:
            init_date_str = start_date_str
            config_end_date_str = end_date_str
        
        # For QQQ (benchmark), use fixed range for Real Trading chart baseline
        if SYMBOL == "QQQ":
            # Use provided end_date_str instead of hardcoded tomorrow
            # This ensures we don't try to fetch future data when market is closed
            end_date = datetime.strptime(config_end_date_str, '%Y-%m-%d') + timedelta(days=1)
            # Fixed start date for Real Trading baseline (matches portfolio baseline)
            start_date = datetime(2024, 1, 1)  # Start from Jan 2024 to cover Oct 2024 baseline
            print(f"  📊 Downloading QQQ benchmark data from {start_date.date()} to {end_date.date()}")
        else:
            # Add 1 day to end_date to ensure we get data for the end_date day
            # (since datetime defaults to 00:00:00 and market data is timestamped later in the day)
            end_date = datetime.strptime(config_end_date_str, '%Y-%m-%d') + timedelta(days=1)
            start_date = datetime.strptime(init_date_str, '%Y-%m-%d')
        
        request_params = StockBarsRequest(
            symbol_or_symbols=SYMBOL,
            timeframe=TimeFrame.Day,
            start=start_date,
            end=end_date
        )
        
        bars = client.get_stock_bars(request_params)
        
        if bars.df.empty:
            print(f"No data for {SYMBOL}")
            return None
        
        df = bars.df
        if isinstance(df.index, pd.MultiIndex):
            df = df.xs(SYMBOL, level='symbol')
        
        time_series = {}
        for timestamp, row in df.iterrows():
            date_str = timestamp.strftime('%Y-%m-%d')
            time_series[date_str] = {
                "1. open": str(row['open']),
                "2. high": str(row['high']),
                "3. low": str(row['low']),
                "4. close": str(row['close']),
                "5. volume": str(int(row['volume']))
            }
        
        formatted_data = {
            "Meta Data": {
                "1. Information": "Daily Prices (Alpaca Markets)",
                "2. Symbol": SYMBOL,
                "3. Last Refreshed": datetime.now().strftime('%Y-%m-%d'),
                "4. Output Size": "Compact",
                "5. Time Zone": "US/Eastern"
            },
            "Time Series (Daily)": time_series
        }
        
        return formatted_data
    except Exception as e:
        print(f"Error fetching Alpaca data for {SYMBOL}: {e}")
        return None

def get_daily_price_saxobank(SYMBOL: str, start_date_str: str = None, end_date_str: str = None):
    """
    Fetch daily prices using SaxoBank API.
    Note: SaxoBank API requires authentication, so we use yfinance as fallback for price data.
    SaxoBank integration is primarily used for trading, not historical data.
    """
    try:
        import sys
        sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
        from tools.saxo_sync import saxo_sync
        
        if not saxo_sync.is_authenticated():
            print(f"  ⚠️  SaxoBank not authenticated - using yfinance as fallback for {SYMBOL}")
            return get_daily_price_yfinance(SYMBOL)
        
        inst_result = saxo_sync.get_instrument_by_symbol(SYMBOL)
        if not inst_result.get('success'):
            print(f"  ⚠️  Could not find {SYMBOL} in SaxoBank - using yfinance as fallback")
            return get_daily_price_yfinance(SYMBOL)
        
        instrument = inst_result['instrument']
        uic = instrument.get('Identifier')
        asset_type = instrument.get('AssetType', 'Stock')
        
        days = 365
        if start_date_str and end_date_str:
            start = datetime.strptime(start_date_str, '%Y-%m-%d')
            end = datetime.strptime(end_date_str, '%Y-%m-%d')
            days = (end - start).days + 30
        
        price_result = saxo_sync.get_historical_prices(uic, asset_type, days)
        if not price_result.get('success'):
            print(f"  ⚠️  Could not fetch prices from SaxoBank - using yfinance as fallback")
            return get_daily_price_yfinance(SYMBOL)
        
        data = price_result.get('data', {})
        chart_data = data.get('Data', [])
        
        if not chart_data:
            print(f"  ⚠️  No chart data from SaxoBank - using yfinance as fallback")
            return get_daily_price_yfinance(SYMBOL)
        
        time_series = {}
        for bar in chart_data:
            time_str = bar.get('Time', '')
            if time_str:
                date_str = time_str.split('T')[0]
                time_series[date_str] = {
                    "1. open": str(bar.get('Open', 0)),
                    "2. high": str(bar.get('High', 0)),
                    "3. low": str(bar.get('Low', 0)),
                    "4. close": str(bar.get('Close', 0)),
                    "5. volume": str(int(bar.get('Volume', 0)))
                }
        
        formatted_data = {
            "Meta Data": {
                "1. Information": "Daily Prices (SaxoBank)",
                "2. Symbol": SYMBOL,
                "3. Last Refreshed": datetime.now().strftime('%Y-%m-%d'),
                "4. Output Size": "Compact",
                "5. Time Zone": "Europe/Copenhagen"
            },
            "Time Series (Daily)": time_series
        }
        
        return formatted_data
        
    except Exception as e:
        print(f"Error fetching SaxoBank data for {SYMBOL}: {e}")
        print(f"  Falling back to yfinance...")
        return get_daily_price_yfinance(SYMBOL)

def check_existing_data(symbol: str) -> dict:
    """
    Check what price data already exists for a symbol.
    
    Returns:
        {
            "has_data": bool,
            "dates": set of date strings,
            "latest_date": str or None,
            "oldest_date": str or None
        }
    """
    from pathlib import Path
    
    # Get the data directory path (same directory as this script)
    data_dir = Path(__file__).resolve().parent
    filename = data_dir / f'daily_prices_{symbol}.json'
    
    if not filename.exists():
        return {"has_data": False, "dates": set(), "latest_date": None, "oldest_date": None}
    
    try:
        with open(filename, 'r', encoding='utf-8') as f:
            data = json.load(f)
        
        time_series = data.get('Time Series (Daily)', {})
        dates = set(time_series.keys())
        
        if not dates:
            return {"has_data": False, "dates": set(), "latest_date": None, "oldest_date": None}
        
        sorted_dates = sorted(dates)
        return {
            "has_data": True,
            "dates": dates,
            "latest_date": sorted_dates[-1],
            "oldest_date": sorted_dates[0]
        }
    except Exception as e:
        print(f"Error reading existing data for {symbol}: {e}")
        return {"has_data": False, "dates": set(), "latest_date": None, "oldest_date": None}

def get_trading_days_between(start_date: str, end_date: str) -> list:
    """
    Get all trading days (Monday-Friday) between start and end date.
    
    Args:
        start_date: Date string in YYYY-MM-DD format
        end_date: Date string in YYYY-MM-DD format
    
    Returns:
        List of date strings in YYYY-MM-DD format
    """
    start = datetime.strptime(start_date, '%Y-%m-%d')
    end = datetime.strptime(end_date, '%Y-%m-%d')
    
    trading_days = []
    current = start
    
    while current <= end:
        # Only include weekdays (Monday=0, Friday=4)
        if current.weekday() < 5:
            trading_days.append(current.strftime('%Y-%m-%d'))
        current += timedelta(days=1)
    
    return trading_days

def smart_fetch_stock_prices(symbols: list = None, force_today: bool = True) -> dict:
    """
    Smart fetch stock prices - only fetch missing days, always fetch today.
    
    Args:
        symbols: List of symbols to fetch. If None, uses all_nasdaq_100_symbols + QQQ
        force_today: If True, always fetch/update today's data
    
    Returns:
        {
            "fetched_symbols": list,
            "skipped_symbols": list,
            "dates_fetched": dict,  # {symbol: [dates]}
            "message": str
        }
    """
    from pathlib import Path
    import pytz
    
    if symbols is None:
        symbols = all_nasdaq_100_symbols + ["QQQ"]
    
    provider = get_stock_data_provider()
    
    # Check market status
    eastern = pytz.timezone('US/Eastern')
    now_eastern = datetime.now(eastern)
    market_open_time = now_eastern.replace(hour=9, minute=30, second=0, microsecond=0)
    market_close_time = now_eastern.replace(hour=16, minute=0, second=0, microsecond=0)
    is_weekday = now_eastern.weekday() < 5
    is_market_currently_open = is_weekday and market_open_time <= now_eastern <= market_close_time
    
    today = now_eastern.strftime('%Y-%m-%d')
    
    # Get the data directory path (same directory as this script)
    data_dir = Path(__file__).resolve().parent
    
    # CRITICAL: If market is closed and we're asking for "today", use last trading day instead
    # This prevents Alpaca API errors when trying to fetch same-day data before market opens
    if not is_market_currently_open and force_today:
        # Get last trading day (yesterday if weekday, Friday if weekend)
        last_trading = today  # Start with today
        check_date = now_eastern
        
        # If weekend, go back to Friday
        while check_date.weekday() >= 5:
            check_date -= timedelta(days=1)
        
        # If weekday but before market open, use yesterday's close
        if check_date.weekday() < 5 and now_eastern < market_open_time:
            check_date -= timedelta(days=1)
            # Skip weekend if we land on Saturday/Sunday
            while check_date.weekday() >= 5:
                check_date -= timedelta(days=1)
        
        last_trading = check_date.strftime('%Y-%m-%d')
        end_date = last_trading
        print(f"\n🔒 Market is closed - using last trading day data: {last_trading}")
        print(f"   Current time: {now_eastern.strftime('%Y-%m-%d %H:%M:%S %Z')}")
        print(f"   Market opens: {market_open_time.strftime('%H:%M %Z')}")
    else:
        end_date = today
        if is_market_currently_open:
            print(f"\n📈 Market is OPEN - fetching real-time data")
    
    # Calculate date range: last 30 days if no data, or fill gaps
    default_start = (datetime.now() - timedelta(days=30)).strftime('%Y-%m-%d')
    
    fetched_symbols = []
    skipped_symbols = []
    dates_fetched = {}
    
    print(f"\n🔍 Smart Fetching Stock Prices for {len(symbols)} symbols...")
    print(f"   Provider: {provider}")
    print(f"   Target date: {end_date}\n")
    
    for symbol in symbols:
        existing = check_existing_data(symbol)
        
        # Determine what to fetch
        if not existing['has_data']:
            # No data - fetch last 30 days
            print(f"📥 {symbol}: No existing data, fetching last 30 days ({default_start} to {end_date})")
            start_date = default_start
            needs_fetch = True
        else:
            latest = existing['latest_date']
            
            # Check if we need to update end_date's data
            if latest == end_date and not force_today:
                print(f"✅ {symbol}: Up to date (latest: {latest})")
                skipped_symbols.append(symbol)
                needs_fetch = False
            elif latest == end_date and force_today:
                print(f"🔄 {symbol}: Refreshing {end_date} data")
                start_date = end_date
                needs_fetch = True
            else:
                # Calculate missing days
                start_date = (datetime.strptime(latest, '%Y-%m-%d') + timedelta(days=1)).strftime('%Y-%m-%d')
                trading_days = get_trading_days_between(start_date, end_date)
                missing_days = [d for d in trading_days if d not in existing['dates']]
                
                if missing_days:
                    print(f"📥 {symbol}: Fetching {len(missing_days)} missing days ({start_date} to {end_date})")
                    needs_fetch = True
                else:
                    print(f"✅ {symbol}: Up to date (latest: {latest})")
                    skipped_symbols.append(symbol)
                    needs_fetch = False
        
        if needs_fetch:
            # Fetch data for the calculated date range
            if provider == 'saxobank':
                data = get_daily_price_saxobank(symbol, start_date, end_date)
            elif provider == 'alpaca':
                data = get_daily_price_alpaca(symbol, start_date, end_date)
            elif provider == 'yfinance':
                data = get_daily_price_yfinance(symbol)
            elif provider == 'finnhub':
                data = get_daily_price_finnhub(symbol)
            else:
                data = get_daily_price_alphavantage(symbol)
            
            if data:
                # Merge with existing data if we have any
                if existing['has_data']:
                    try:
                        filename = data_dir / f'daily_prices_{symbol}.json'
                        with open(filename, 'r', encoding='utf-8') as f:
                            old_data = json.load(f)
                        
                        # Merge time series
                        old_series = old_data.get('Time Series (Daily)', {})
                        new_series = data.get('Time Series (Daily)', {})
                        merged_series = {**old_series, **new_series}
                        
                        # Update data with merged series
                        data['Time Series (Daily)'] = merged_series
                        print(f"   ✅ Merged with existing data (total: {len(merged_series)} days)")
                    except Exception as e:
                        print(f"   ⚠️ Could not merge with existing data: {e}")
                
                # Save to file
                filename = data_dir / f'daily_prices_{symbol}.json'
                with open(filename, 'w', encoding='utf-8') as f:
                    json.dump(data, f, ensure_ascii=False, indent=4)
                
                # Also save QQQ to Adaily_prices_QQQ.json
                if symbol == "QQQ":
                    qqq_filename = data_dir / f'Adaily_prices_{symbol}.json'
                    with open(qqq_filename, 'w', encoding='utf-8') as f:
                        json.dump(data, f, ensure_ascii=False, indent=4)
                
                fetched_symbols.append(symbol)
                dates_fetched[symbol] = list(data.get('Time Series (Daily)', {}).keys())
            else:
                print(f"   ❌ Failed to fetch data for {symbol}")
    
    message = f"✅ Fetched {len(fetched_symbols)} symbols, skipped {len(skipped_symbols)} (already up-to-date)"
    print(f"\n{message}")
    
    return {
        "fetched_symbols": fetched_symbols,
        "skipped_symbols": skipped_symbols,
        "dates_fetched": dates_fetched,
        "message": message
    }

def get_daily_price(SYMBOL: str):
    provider = get_stock_data_provider()
    
    if provider == 'saxobank':
        print(f"Fetching {SYMBOL} data from SaxoBank (with yfinance fallback)...")
        data = get_daily_price_saxobank(SYMBOL)
    elif provider == 'yfinance':
        print(f"Fetching {SYMBOL} data from yfinance...")
        data = get_daily_price_yfinance(SYMBOL)
    elif provider == 'finnhub':
        print(f"Fetching {SYMBOL} data from Finnhub...")
        data = get_daily_price_finnhub(SYMBOL)
    elif provider == 'alpaca':
        print(f"Fetching {SYMBOL} data from Alpaca Markets...")
        data = get_daily_price_alpaca(SYMBOL)
    else:
        print(f"Fetching {SYMBOL} data from AlphaVantage...")
        data = get_daily_price_alphavantage(SYMBOL)
    
    if data is None:
        print(f"Error fetching data for {SYMBOL}")
        return
    
    print(f"Successfully fetched {SYMBOL} data")
    
    with open(f'./daily_prices_{SYMBOL}.json', 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=4)
    if SYMBOL == "QQQ":
        with open(f'./Adaily_prices_{SYMBOL}.json', 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=4)



if __name__ == "__main__":
    for symbol in all_nasdaq_100_symbols:
        get_daily_price(symbol)

    get_daily_price("QQQ")