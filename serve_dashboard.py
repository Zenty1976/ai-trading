#!/usr/bin/env python3
"""
Simple HTTP server to serve the AI-Trader web dashboard
"""
import http.server
import socketserver
import os
import json
import subprocess
import threading
import glob
from pathlib import Path
from datetime import datetime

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
    'error': None
}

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
    
    def do_GET(self):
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
                'error': analysis_state['error']
            }
            self.wfile.write(json.dumps(response).encode())
        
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
                print(f"▶️  Trading analysis started")
            except Exception as e:
                self.send_response(500)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                error_response = {"success": False, "error": str(e)}
                self.wfile.write(json.dumps(error_response).encode())
                print(f"❌ Error starting analysis: {e}")
        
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
        
        # Run get_daily_price.py and capture progress
        process = subprocess.Popen(
            ['python', 'data/get_daily_price.py'],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1
        )
        
        for line in process.stdout:
            line = line.strip()
            if line:
                print(line)
                
                # Parse progress from output
                if 'Fetching' in line or 'Successfully fetched' in line:
                    # Extract symbol from line like "Fetching AAPL data..."
                    parts = line.split()
                    if len(parts) >= 2:
                        symbol = parts[1]
                        stock_update_state['current_symbol'] = symbol
                        stock_update_state['current'] += 1
                        stock_update_state['progress'] = (stock_update_state['current'] / stock_update_state['total']) * 100
                        stock_update_state['message'] = f'Downloading {symbol}... ({stock_update_state["current"]}/{stock_update_state["total"]})'
        
        process.wait()
        
        if process.returncode != 0:
            raise Exception(f"Stock data download failed with exit code {process.returncode}")
        
        # Run merge_jsonl.py
        stock_update_state['message'] = 'Merging stock data files...'
        stock_update_state['progress'] = 95
        
        merge_process = subprocess.run(
            ['python', 'data/merge_jsonl.py'],
            capture_output=True,
            text=True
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
        
        analysis_state['logs'].append({'message': 'Initializing trading analysis...', 'type': 'info'})
        
        # Run main.py
        process = subprocess.Popen(
            ['python', 'main.py'],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1
        )
        
        analysis_state['process'] = process
        
        for line in process.stdout:
            line = line.strip()
            if line:
                print(line)
                
                # Determine log type based on content
                log_type = 'info'
                if 'error' in line.lower() or 'fail' in line.lower():
                    log_type = 'error'
                elif 'success' in line.lower() or 'complete' in line.lower():
                    log_type = 'success'
                
                analysis_state['logs'].append({'message': line, 'type': log_type})
        
        process.wait()
        
        if process.returncode != 0:
            raise Exception(f"Analysis failed with exit code {process.returncode}")
        
        analysis_state['status'] = 'completed'
        analysis_state['logs'].append({'message': 'Analysis completed successfully!', 'type': 'success'})
        print(f"✅ Trading analysis completed successfully")
        
    except Exception as e:
        analysis_state['status'] = 'error'
        analysis_state['error'] = str(e)
        analysis_state['logs'].append({'message': f'Error: {str(e)}', 'type': 'error'})
        print(f"❌ Trading analysis failed: {e}")
    finally:
        analysis_state['process'] = None

class MyHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def validate_config(self, config):
        from datetime import datetime
        
        required_keys = ['agent_type', 'stock_data_provider', 'date_range', 'models', 'agent_config', 'log_config']
        for key in required_keys:
            if key not in config:
                return f"Missing required field: {key}"
        
        if not isinstance(config['agent_type'], str) or not config['agent_type'].strip():
            return "agent_type must be a non-empty string"
        
        if not isinstance(config['stock_data_provider'], str) or not config['stock_data_provider'].strip():
            return "stock_data_provider must be a non-empty string"
        
        date_range = config['date_range']
        if 'init_date' not in date_range or 'end_date' not in date_range:
            return "date_range must contain init_date and end_date"
        
        init_date = date_range['init_date']
        end_date = date_range['end_date']
        
        if not isinstance(init_date, str) or not init_date.strip():
            return "init_date must be a non-empty string"
        
        if not isinstance(end_date, str) or not end_date.strip():
            return "end_date must be a non-empty string"
        
        try:
            init_dt = datetime.strptime(init_date, '%Y-%m-%d')
            end_dt = datetime.strptime(end_date, '%Y-%m-%d')
            
            if init_dt >= end_dt:
                return "init_date must be before end_date"
        except ValueError as e:
            return f"Invalid date format (expected YYYY-MM-DD): {str(e)}"
        
        if not isinstance(config['models'], list):
            return "models must be a list"
        
        for i, model in enumerate(config['models']):
            if not isinstance(model, dict):
                return f"models[{i}] must be an object"
            
            required_model_keys = ['name', 'basemodel', 'signature', 'enabled']
            for key in required_model_keys:
                if key not in model:
                    return f"models[{i}] missing required field: {key}"
            
            if not isinstance(model['enabled'], bool):
                return f"models[{i}].enabled must be a boolean"
        
        agent_config = config['agent_config']
        if not isinstance(agent_config.get('max_steps'), int) or agent_config['max_steps'] < 1:
            return "max_steps must be a positive integer"
        
        if not isinstance(agent_config.get('max_retries'), int) or agent_config['max_retries'] < 0:
            return "max_retries must be a non-negative integer"
        
        if not isinstance(agent_config.get('base_delay'), (int, float)) or agent_config['base_delay'] < 0:
            return "base_delay must be a non-negative number"
        
        if not isinstance(agent_config.get('initial_cash'), (int, float)) or agent_config['initial_cash'] <= 0:
            return "initial_cash must be a positive number"
        
        log_config = config['log_config']
        if 'log_path' not in log_config or not isinstance(log_config['log_path'], str):
            return "log_config must contain a valid log_path string"
        
        if not log_config['log_path'].strip():
            return "log_path must be a non-empty string"
        
        return None

def main():
    # Change to the docs directory
    web_dir = Path(__file__).parent / DIRECTORY
    if not web_dir.exists():
        print(f"Error: Directory '{DIRECTORY}' not found!")
        return
    
    print(f"🌐 Starting AI-Trader Dashboard Server")
    print(f"📂 Serving directory: {DIRECTORY}/")
    print(f"🔗 Server running at: http://0.0.0.0:{PORT}")
    print(f"📊 Dashboard: http://0.0.0.0:{PORT}/index.html")
    print(f"📈 Portfolio: http://0.0.0.0:{PORT}/portfolio.html")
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
