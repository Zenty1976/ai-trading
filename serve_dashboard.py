#!/usr/bin/env python3
"""
Simple HTTP server to serve the AI-Trader web dashboard
"""
import http.server
import socketserver
import os
import json
from pathlib import Path

# Configuration
PORT = 5000
DIRECTORY = "docs"
CONFIG_PATH = "configs/default_config.json"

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
        else:
            self.send_response(404)
            self.end_headers()
    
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
