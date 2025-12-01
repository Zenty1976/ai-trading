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

def get_intraday_price_finnhub(SYMBOL: str):
    APIKEY = os.getenv("FINNHUB_API_KEY")
    
    to_timestamp = int(datetime.now().timestamp())
    from_timestamp = to_timestamp - (30 * 24 * 60 * 60)
    
    url = f'https://finnhub.io/api/v1/stock/candle'
    params = {
        'symbol': SYMBOL,
        'resolution': '60',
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
        print(f"No intraday data available for {SYMBOL} from Finnhub")
        return None
    
    time_series = {}
    for i in range(len(data['t'])):
        timestamp = datetime.fromtimestamp(data['t'][i]).strftime('%Y-%m-%d %H:%M:%S')
        time_series[timestamp] = {
            "1. open": str(data['o'][i]),
            "2. high": str(data['h'][i]),
            "3. low": str(data['l'][i]),
            "4. close": str(data['c'][i]),
            "5. volume": str(data['v'][i])
        }
    
    formatted_data = {
        "Meta Data": {
            "1. Information": "Intraday (60min) Prices (Finnhub)",
            "2. Symbol": SYMBOL,
            "3. Last Refreshed": datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
            "4. Interval": "60min",
            "5. Output Size": "Compact",
            "6. Time Zone": "US/Eastern"
        },
        "Time Series (60min)": time_series
    }
    
    return formatted_data

def get_intraday_price_alphavantage(SYMBOL: str):
    FUNCTION = "TIME_SERIES_INTRADAY"
    INTERVAL = "60min"
    OUTPUTSIZE = 'compact'
    APIKEY = os.getenv("ALPHAADVANTAGE_API_KEY")
    url = f'https://www.alphavantage.co/query?function={FUNCTION}&symbol={SYMBOL}&interval={INTERVAL}&outputsize={OUTPUTSIZE}&entitlement=delayed&apikey={APIKEY}'
    r = requests.get(url)
    data = r.json()
    
    if data.get('Note') is not None or data.get('Information') is not None:
        print(f"Error: {data}")
        return None
    
    return data

def get_intraday_price_yfinance(SYMBOL: str):
    try:
        ticker = yf.Ticker(SYMBOL)
        hist = ticker.history(period="30d", interval="60m")
        
        if hist.empty:
            print(f"No intraday data for {SYMBOL}")
            return None
        
        time_series = {}
        for date, row in hist.iterrows():
            timestamp = date.strftime('%Y-%m-%d %H:%M:%S')
            time_series[timestamp] = {
                "1. open": str(row['Open']),
                "2. high": str(row['High']),
                "3. low": str(row['Low']),
                "4. close": str(row['Close']),
                "5. volume": str(int(row['Volume']))
            }
        
        formatted_data = {
            "Meta Data": {
                "1. Information": "Intraday (60min) Prices (yfinance)",
                "2. Symbol": SYMBOL,
                "3. Last Refreshed": datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
                "4. Interval": "60min",
                "5. Output Size": "Compact",
                "6. Time Zone": "US/Eastern"
            },
            "Time Series (60min)": time_series
        }
        
        return formatted_data
    except Exception as e:
        print(f"Error fetching yfinance intraday data for {SYMBOL}: {e}")
        return None

def get_intraday_price_alpaca(SYMBOL: str):
    try:
        api_key = os.getenv("ALPACA_API_KEY")
        secret_key = os.getenv("ALPACA_SECRET_KEY")
        
        if not api_key or not secret_key:
            print(f"Error: Alpaca API credentials not set")
            return None
        
        client = StockHistoricalDataClient(api_key, secret_key)
        
        # Get date range from config and add buffer for intraday data
        init_date_str, end_date_str = get_date_range()
        end_date = datetime.strptime(end_date_str, '%Y-%m-%d')
        start_date = datetime.strptime(init_date_str, '%Y-%m-%d') - timedelta(days=30)
        
        request_params = StockBarsRequest(
            symbol_or_symbols=SYMBOL,
            timeframe=TimeFrame.Hour,
            start=start_date,
            end=end_date
        )
        
        bars = client.get_stock_bars(request_params)
        
        if bars.df.empty:
            print(f"No intraday data for {SYMBOL}")
            return None
        
        df = bars.df
        if isinstance(df.index, pd.MultiIndex):
            df = df.xs(SYMBOL, level='symbol')
        
        time_series = {}
        for timestamp, row in df.iterrows():
            timestamp_str = timestamp.strftime('%Y-%m-%d %H:%M:%S')
            time_series[timestamp_str] = {
                "1. open": str(row['open']),
                "2. high": str(row['high']),
                "3. low": str(row['low']),
                "4. close": str(row['close']),
                "5. volume": str(int(row['volume']))
            }
        
        formatted_data = {
            "Meta Data": {
                "1. Information": "Intraday (60min) Prices (Alpaca Markets)",
                "2. Symbol": SYMBOL,
                "3. Last Refreshed": datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
                "4. Interval": "60min",
                "5. Output Size": "Compact",
                "6. Time Zone": "US/Eastern"
            },
            "Time Series (60min)": time_series
        }
        
        return formatted_data
    except Exception as e:
        print(f"Error fetching Alpaca intraday data for {SYMBOL}: {e}")
        return None

def get_daily_price(SYMBOL: str):
    provider = get_stock_data_provider()
    
    if provider == 'yfinance':
        print(f"Fetching {SYMBOL} intraday data from yfinance...")
        data = get_intraday_price_yfinance(SYMBOL)
    elif provider == 'finnhub':
        print(f"Fetching {SYMBOL} intraday data from Finnhub...")
        data = get_intraday_price_finnhub(SYMBOL)
    elif provider == 'alpaca':
        print(f"Fetching {SYMBOL} intraday data from Alpaca Markets...")
        data = get_intraday_price_alpaca(SYMBOL)
    else:
        print(f"Fetching {SYMBOL} intraday data from AlphaVantage...")
        data = get_intraday_price_alphavantage(SYMBOL)
    
    if data is None:
        print(f"Error fetching data for {SYMBOL}")
        return
    
    print(f"Successfully fetched {SYMBOL} intraday data")
    
    with open(f'./intraday_prices_{SYMBOL}.json', 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=4)
    if SYMBOL == "QQQ":
        with open(f'./Aintraday_prices_{SYMBOL}.json', 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=4)



if __name__ == "__main__":
    for symbol in all_nasdaq_100_symbols:
        get_daily_price(symbol)

    get_daily_price("QQQ")