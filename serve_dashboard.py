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
                
                with open(CONFIG_PATH, 'w', encoding='utf-8') as f:
                    json.dump(new_config, f, indent=2, ensure_ascii=False)
                
                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.end_headers()
                response = {"success": True, "message": "Configuration saved successfully"}
                self.wfile.write(json.dumps(response).encode())
                print(f"✅ Configuration updated successfully")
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
