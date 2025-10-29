#!/usr/bin/env python3
"""
Simple test script to verify AI Agent can connect to MCP services
"""
import asyncio
import sys
from agent.base_agent.base_agent import BaseAgent

async def test_agent():
    """Test basic agent functionality"""
    print("🧪 Testing AI Agent Setup...")
    print("=" * 50)
    
    try:
        # Create agent instance
        print("\n1️⃣ Creating BaseAgent instance...")
        agent = BaseAgent(
            signature="test-gpt-4o",
            basemodel="gpt-4o",
            init_date="2025-10-01",
            initial_cash=10000.0
        )
        print("✅ Agent instance created")
        
        # Initialize agent (connects to MCP services)
        print("\n2️⃣ Initializing agent and connecting to MCP services...")
        await agent.initialize()
        print("✅ Agent initialized successfully!")
        
        # Check tools
        print(f"\n3️⃣ Checking available tools...")
        print(f"✅ Loaded {len(agent.tools)} MCP tools:")
        for tool in agent.tools[:5]:  # Show first 5 tools
            print(f"   - {tool.name}")
        if len(agent.tools) > 5:
            print(f"   ... and {len(agent.tools) - 5} more tools")
        
        # Check AI model
        print(f"\n4️⃣ Checking AI model...")
        print(f"✅ Model: {agent.basemodel}")
        print(f"✅ API Key configured: {'Yes' if agent.openai_api_key else 'No'}")
        
        print("\n" + "=" * 50)
        print("🎉 All tests passed! AI Agent is ready to trade!")
        print("=" * 50)
        
        return True
        
    except Exception as e:
        print(f"\n❌ Test failed: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    result = asyncio.run(test_agent())
    sys.exit(0 if result else 1)
