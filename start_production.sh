#!/bin/bash
# Production startup script for AI Trader
# Starts MCP services in background, then starts Dashboard server

# Get the directory where this script is located
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

echo "🚀 Starting AI Trader in production mode..."
echo "📂 Working directory: $(pwd)"

# Start MCP services in background
echo "📊 Starting MCP services..."
(cd agent_tools && python start_mcp_services.py) &
MCP_PID=$!

# Wait for MCP services to initialize
sleep 3

# Start Dashboard server (foreground - keeps deployment alive)
echo "🌐 Starting Dashboard server..."
python serve_dashboard.py

# Cleanup on exit
kill $MCP_PID 2>/dev/null || true
