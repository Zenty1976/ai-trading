#!/usr/bin/env python3
"""
Setup script to configure AI-Trader environment variables from Replit Secrets
"""
import os
from pathlib import Path

def setup_environment():
    """Set up environment variables from Replit Secrets and defaults"""
    
    # Create .env content from environment variables
    env_content = []
    
    # OpenAI API Configuration (required for AI agents)
    openai_key = os.getenv('OPENAI_API_KEY', '')
    env_content.append(f'OPENAI_API_BASE=https://api.openai.com/v1')
    env_content.append(f'OPENAI_API_KEY={openai_key}')
    env_content.append('')
    
    # Data Source Configuration (optional)
    alpha_key = os.getenv('ALPHAADVANTAGE_API_KEY', '')
    jina_key = os.getenv('JINA_API_KEY', '')
    alpaca_api_key = os.getenv('ALPACA_API_KEY', '')
    alpaca_secret_key = os.getenv('ALPACA_SECRET_KEY', '')
    env_content.append(f'ALPHAADVANTAGE_API_KEY={alpha_key}')
    env_content.append(f'JINA_API_KEY={jina_key}')
    env_content.append(f'ALPACA_API_KEY={alpaca_api_key}')
    env_content.append(f'ALPACA_SECRET_KEY={alpaca_secret_key}')
    env_content.append('')
    
    # Service Port Configuration
    env_content.append('MATH_HTTP_PORT=8000')
    env_content.append('SEARCH_HTTP_PORT=8001')
    env_content.append('TRADE_HTTP_PORT=8002')
    env_content.append('GETPRICE_HTTP_PORT=8003')
    env_content.append('')
    
    # Agent Configuration
    env_content.append('AGENT_MAX_STEP=30')
    env_content.append('')
    
    # Runtime Environment Path
    env_content.append('RUNTIME_ENV_PATH=./.runtime_env.json')
    
    # Write to .env file
    env_file = Path('.env')
    env_file.write_text('\n'.join(env_content))
    
    print("✅ Environment configuration created")
    print(f"   - OpenAI API Key: {'Set' if openai_key else 'NOT SET'}")
    print(f"   - AlphaVantage API Key: {'Set' if alpha_key else 'NOT SET (optional)'}")
    print(f"   - Alpaca API Key: {'Set' if alpaca_api_key else 'NOT SET (optional)'}")
    print(f"   - Jina API Key: {'Set' if jina_key else 'NOT SET (optional)'}")
    
    if not openai_key:
        print("\n⚠️  WARNING: OPENAI_API_KEY is not set!")
        print("   The AI trading agents will not work without an OpenAI API key.")
        print("   Please add it using Replit Secrets.")
    
    return bool(openai_key)

if __name__ == "__main__":
    setup_environment()
