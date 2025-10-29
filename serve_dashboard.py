#!/usr/bin/env python3
"""
Simple HTTP server to serve the AI-Trader web dashboard
"""
import http.server
import socketserver
import os
from pathlib import Path

# Configuration
PORT = 5000
DIRECTORY = "docs"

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
