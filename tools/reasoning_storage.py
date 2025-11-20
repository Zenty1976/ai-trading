import os
import json
import re
import tempfile
from typing import Dict, List
from pathlib import Path
from datetime import datetime

def _sanitize_agent_name(agent_name: str) -> str:
    """
    Sanitize agent name to prevent directory traversal attacks
    
    Args:
        agent_name: Raw agent name from user input
        
    Returns:
        Sanitized agent name safe for file paths
    """
    if not agent_name or not isinstance(agent_name, str):
        raise ValueError("Invalid agent name")
    
    sanitized = re.sub(r'[^\w\-.]', '', agent_name)
    
    if '.' in sanitized or sanitized.startswith('-'):
        raise ValueError("Invalid agent name format")
    
    if sanitized != agent_name:
        raise ValueError(f"Agent name contains invalid characters: {agent_name}")
    
    return sanitized

def save_agent_reasoning(
    agent_name: str,
    trade_date: str,
    reasoning_summary: str,
    key_observations: List[str],
    final_decision: str
) -> None:
    """
    Save GPT-4o's reasoning for a trading day to JSONL file
    
    Args:
        agent_name: Name of the agent (e.g., 'gpt-4o')
        trade_date: Trading date (YYYY-MM-DD)
        reasoning_summary: Full reasoning text from GPT-4o
        key_observations: List of key insights/observations
        final_decision: Final trading decision summary
    """
    agent_name = _sanitize_agent_name(agent_name)
    
    base_dir = Path(__file__).resolve().parents[1]
    reasoning_dir = base_dir / "data" / "agent_data" / agent_name / "reasoning"
    reasoning_file = reasoning_dir / "reasoning.jsonl"
    
    reasoning_dir.mkdir(parents=True, exist_ok=True)
    
    reasoning_record = {
        "date": trade_date,
        "reasoning_summary": reasoning_summary,
        "key_observations": key_observations,
        "final_decision": final_decision,
        "created_at": datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    }
    
    try:
        existing_records = []
        temp_path = None
        
        if reasoning_file.exists():
            with open(reasoning_file, "r", encoding="utf-8") as f:
                for line_num, line in enumerate(f, 1):
                    if not line.strip():
                        continue
                    try:
                        record = json.loads(line)
                        if record.get("date") != trade_date:
                            existing_records.append(record)
                    except json.JSONDecodeError as e:
                        print(f"⚠️  Skipping malformed line {line_num}: {e}")
                        continue
        
        existing_records.append(reasoning_record)
        
        existing_records.sort(key=lambda x: x.get("date", ""))
        
        with tempfile.NamedTemporaryFile(
            mode='w',
            encoding='utf-8',
            dir=reasoning_dir,
            delete=False,
            suffix='.tmp'
        ) as temp_file:
            for record in existing_records:
                temp_file.write(json.dumps(record) + "\n")
            temp_path = temp_file.name
        
        os.replace(temp_path, reasoning_file)
        
        print(f"✅ Saved reasoning for {agent_name} on {trade_date} to {reasoning_file}")
    except Exception as e:
        print(f"❌ Error saving reasoning: {e}")
        if temp_path and os.path.exists(temp_path):
            try:
                os.unlink(temp_path)
            except:
                pass

def get_recent_reasoning(agent_name: str, limit: int = 10) -> List[Dict]:
    """
    Get recent reasoning history for an agent from JSONL file
    
    Args:
        agent_name: Name of the agent
        limit: Number of recent days to retrieve (default 10)
    
    Returns:
        List of reasoning records, sorted by date descending
    """
    try:
        agent_name = _sanitize_agent_name(agent_name)
    except ValueError as e:
        print(f"❌ Invalid agent name: {e}")
        return []
    
    base_dir = Path(__file__).resolve().parents[1]
    reasoning_file = base_dir / "data" / "agent_data" / agent_name / "reasoning" / "reasoning.jsonl"
    
    if not reasoning_file.exists():
        return []
    
    try:
        records = []
        with open(reasoning_file, "r", encoding="utf-8") as f:
            for line_num, line in enumerate(f, 1):
                if not line.strip():
                    continue
                try:
                    record = json.loads(line)
                    records.append({
                        'date': record.get('date', ''),
                        'reasoning': record.get('reasoning_summary', ''),
                        'observations': record.get('key_observations', []),
                        'decision': record.get('final_decision', '')
                    })
                except json.JSONDecodeError as e:
                    print(f"⚠️  Skipping malformed line {line_num} in {reasoning_file.name}: {e}")
                    continue
        
        records.sort(key=lambda x: x['date'], reverse=True)
        
        return records[:limit]
    except Exception as e:
        print(f"❌ Error fetching reasoning: {e}")
        return []

def get_reasoning_for_prompt(agent_name: str, limit: int = 10) -> str:
    """
    Get formatted reasoning history for inclusion in system prompt
    
    Args:
        agent_name: Name of the agent
        limit: Number of recent days to include
    
    Returns:
        Formatted string with reasoning history
    """
    history = get_recent_reasoning(agent_name, limit)
    
    if not history:
        return "No previous trading history available."
    
    formatted = "RECENT TRADING HISTORY AND LEARNINGS:\n\n"
    
    for i, record in enumerate(reversed(history)):
        formatted += f"Day {i+1} ({record['date']}):\n"
        formatted += f"Decision: {record['decision']}\n"
        
        if record['observations']:
            formatted += "Key Observations:\n"
            for obs in record['observations']:
                formatted += f"  - {obs}\n"
        
        formatted += "\n"
    
    return formatted

def get_all_reasoning_for_agent(agent_name: str) -> List[Dict]:
    """
    Get ALL reasoning history for an agent from JSONL file (for dashboard display)
    
    Args:
        agent_name: Name of the agent
    
    Returns:
        List of all reasoning records, sorted by date descending
    """
    try:
        agent_name = _sanitize_agent_name(agent_name)
    except ValueError as e:
        print(f"❌ Invalid agent name: {e}")
        return []
    
    base_dir = Path(__file__).resolve().parents[1]
    reasoning_file = base_dir / "data" / "agent_data" / agent_name / "reasoning" / "reasoning.jsonl"
    
    if not reasoning_file.exists():
        return []
    
    try:
        records = []
        with open(reasoning_file, "r", encoding="utf-8") as f:
            for line_num, line in enumerate(f, 1):
                if not line.strip():
                    continue
                try:
                    record = json.loads(line)
                    records.append({
                        'date': record.get('date', ''),
                        'reasoning': record.get('reasoning_summary', ''),
                        'observations': record.get('key_observations', []),
                        'decision': record.get('final_decision', ''),
                        'created_at': record.get('created_at', '')
                    })
                except json.JSONDecodeError as e:
                    print(f"⚠️  Skipping malformed line {line_num} in {reasoning_file.name}: {e}")
                    continue
        
        records.sort(key=lambda x: x['date'], reverse=True)
        
        return records
    except Exception as e:
        print(f"❌ Error fetching all reasoning: {e}")
        return []

def save_real_trading_reasoning(
    agent_name: str,
    trade_date: str,
    recommendation: str,
    reasoning_summary: str = ""
) -> None:
    """
    Save Real Trading recommendation reasoning to JSONL file
    
    Args:
        agent_name: Name of the agent (e.g., 'gpt-4o')
        trade_date: Trading date (YYYY-MM-DD)
        recommendation: Full AI recommendation text (JSON or text)
        reasoning_summary: Optional market overview summary
    """
    try:
        agent_name = _sanitize_agent_name(agent_name)
    except ValueError as e:
        print(f"❌ Invalid agent name for real trading reasoning: {e}")
        return
    
    # SAFETY CHECK: Prevent Training mode data (2024) from being saved to Real Trading
    if trade_date and trade_date.startswith('2024'):
        print(f"🚨 CRITICAL: Attempted to save Training mode data (date={trade_date}) to Real Trading reasoning - BLOCKED!")
        print(f"   Training data belongs in: data/agent_data/{agent_name}/reasoning/reasoning.jsonl")
        print(f"   Real Trading data belongs in: data/agent_data/{agent_name}/real_trading_reasoning/reasoning.jsonl")
        print(f"   These two datasets must NEVER mix!")
        return
    
    base_dir = Path(__file__).resolve().parents[1]
    reasoning_dir = base_dir / "data" / "agent_data" / agent_name / "real_trading_reasoning"
    reasoning_file = reasoning_dir / "reasoning.jsonl"
    
    reasoning_dir.mkdir(parents=True, exist_ok=True)
    
    # Try to parse recommendation as JSON to extract stock recommendations
    stock_recommendations = []
    try:
        rec_json = json.loads(recommendation)
        stock_recs = rec_json.get('recommendations', [])
        for stock in stock_recs[:5]:  # Save top 5 stock recommendations
            stock_recommendations.append({
                'symbol': stock.get('symbol', ''),
                'action': stock.get('action', ''),
                'reasoning': stock.get('reasoning', '')
            })
    except:
        # If not JSON, skip stock recommendations
        pass
    
    record = {
        'date': trade_date,
        'reasoning_summary': reasoning_summary or recommendation,
        'recommendation': recommendation,
        'stock_recommendations': stock_recommendations,
        'created_at': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    }
    
    # Check if reasoning for this date already exists
    existing_dates = set()
    all_records = []
    if reasoning_file.exists():
        try:
            with open(reasoning_file, "r", encoding="utf-8") as f:
                for line in f:
                    if not line.strip():
                        continue
                    try:
                        existing = json.loads(line)
                        existing_dates.add(existing.get('date', ''))
                        all_records.append(existing)
                    except json.JSONDecodeError:
                        continue
        except Exception as e:
            print(f"⚠️  Error reading existing real trading reasoning: {e}")
    
    # For Real Trading, ALWAYS overwrite if date exists (portfolio state may have changed)
    # This ensures recommendations always reflect current portfolio
    if trade_date in existing_dates:
        # Remove old entry for this date and rewrite file
        try:
            updated_records = [r for r in all_records if r.get('date') != trade_date]
            updated_records.append(record)
            
            with open(reasoning_file, "w", encoding="utf-8") as f:
                for r in updated_records:
                    f.write(json.dumps(r) + "\n")
            print(f"♻️  Updated real trading reasoning for {agent_name} on {trade_date} (portfolio changed)")
        except Exception as e:
            print(f"❌ Error updating real trading reasoning: {e}")
    else:
        # New date, just append
        try:
            with open(reasoning_file, "a", encoding="utf-8") as f:
                f.write(json.dumps(record) + "\n")
            print(f"✅ Saved real trading reasoning for {agent_name} on {trade_date}")
        except Exception as e:
            print(f"❌ Error saving real trading reasoning: {e}")

def get_real_trading_reasoning(agent_name: str) -> List[Dict]:
    """
    Get all Real Trading reasoning history for an agent
    
    Args:
        agent_name: Name of the agent
    
    Returns:
        List of real trading reasoning records, sorted by date ascending
    """
    try:
        agent_name = _sanitize_agent_name(agent_name)
    except ValueError as e:
        print(f"❌ Invalid agent name: {e}")
        return []
    
    base_dir = Path(__file__).resolve().parents[1]
    reasoning_file = base_dir / "data" / "agent_data" / agent_name / "real_trading_reasoning" / "reasoning.jsonl"
    
    if not reasoning_file.exists():
        return []
    
    try:
        records = []
        with open(reasoning_file, "r", encoding="utf-8") as f:
            for line_num, line in enumerate(f, 1):
                if not line.strip():
                    continue
                try:
                    record = json.loads(line)
                    records.append({
                        'date': record.get('date', ''),
                        'reasoning_summary': record.get('reasoning_summary', ''),
                        'recommendation': record.get('recommendation', ''),
                        'stock_recommendations': record.get('stock_recommendations', []),
                        'created_at': record.get('created_at', '')
                    })
                except json.JSONDecodeError as e:
                    print(f"⚠️  Skipping malformed line {line_num} in real trading reasoning: {e}")
                    continue
        
        # Sort by date ascending (oldest first)
        records.sort(key=lambda x: x['date'])
        
        return records
    except Exception as e:
        print(f"❌ Error fetching real trading reasoning: {e}")
        return []

def get_combined_reasoning_for_agent(agent_name: str, current_date: str) -> List[Dict]:
    """
    Get combined reasoning from both training and Real Trading
    
    For Real Trading recommendations, this includes:
    - All training reasoning (from reasoning.jsonl)
    - All Real Trading reasoning BEFORE current_date (from real_trading_reasoning.jsonl)
    
    Args:
        agent_name: Name of the agent
        current_date: Current date for the recommendation (YYYY-MM-DD)
    
    Returns:
        List of combined reasoning records, sorted by date ascending
    """
    # Get training reasoning
    training_reasoning = get_all_reasoning_for_agent(agent_name)
    
    # Get real trading reasoning
    real_trading_reasoning = get_real_trading_reasoning(agent_name)
    
    # Filter real trading reasoning to only include dates before current_date
    real_trading_reasoning = [
        r for r in real_trading_reasoning 
        if r['date'] < current_date
    ]
    
    # Combine and sort by date
    all_reasoning = []
    
    # Add training reasoning
    for r in training_reasoning:
        all_reasoning.append({
            'date': r['date'],
            'reasoning_summary': r.get('reasoning', ''),
            'source': 'training'
        })
    
    # Add real trading reasoning
    for r in real_trading_reasoning:
        all_reasoning.append({
            'date': r['date'],
            'reasoning_summary': r.get('reasoning_summary', ''),
            'source': 'real_trading'
        })
    
    # Sort by date ascending
    all_reasoning.sort(key=lambda x: x['date'])
    
    return all_reasoning
