import os
import psycopg2
from psycopg2.extras import Json
from typing import Dict, List, Optional
from datetime import datetime

def get_db_connection():
    """Get PostgreSQL database connection"""
    return psycopg2.connect(os.environ['DATABASE_URL'])

def save_agent_reasoning(
    agent_name: str,
    trade_date: str,
    reasoning_summary: str,
    key_observations: List[str],
    final_decision: str
) -> None:
    """
    Save GPT-4o's reasoning for a trading day
    
    Args:
        agent_name: Name of the agent (e.g., 'gpt-4o')
        trade_date: Trading date (YYYY-MM-DD)
        reasoning_summary: Full reasoning text from GPT-4o
        key_observations: List of key insights/observations
        final_decision: Final trading decision summary
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        cursor.execute("""
            INSERT INTO agent_reasoning 
            (agent_name, trade_date, reasoning_summary, key_observations, final_decision)
            VALUES (%s, %s, %s, %s, %s)
            ON CONFLICT (agent_name, trade_date) 
            DO UPDATE SET 
                reasoning_summary = EXCLUDED.reasoning_summary,
                key_observations = EXCLUDED.key_observations,
                final_decision = EXCLUDED.final_decision,
                created_at = CURRENT_TIMESTAMP
        """, (agent_name, trade_date, reasoning_summary, Json(key_observations), final_decision))
        
        conn.commit()
        print(f"✅ Saved reasoning for {agent_name} on {trade_date}")
    except Exception as e:
        print(f"❌ Error saving reasoning: {e}")
        conn.rollback()
    finally:
        cursor.close()
        conn.close()

def get_recent_reasoning(agent_name: str, limit: int = 10) -> List[Dict]:
    """
    Get recent reasoning history for an agent
    
    Args:
        agent_name: Name of the agent
        limit: Number of recent days to retrieve (default 10)
    
    Returns:
        List of reasoning records, sorted by date descending
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        cursor.execute("""
            SELECT trade_date, reasoning_summary, key_observations, final_decision
            FROM agent_reasoning
            WHERE agent_name = %s
            ORDER BY trade_date DESC
            LIMIT %s
        """, (agent_name, limit))
        
        rows = cursor.fetchall()
        
        results = []
        for row in rows:
            results.append({
                'date': row[0].strftime('%Y-%m-%d') if isinstance(row[0], datetime) else str(row[0]),
                'reasoning': row[1],
                'observations': row[2] if row[2] else [],
                'decision': row[3]
            })
        
        return results
    except Exception as e:
        print(f"❌ Error fetching reasoning: {e}")
        return []
    finally:
        cursor.close()
        conn.close()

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
    Get ALL reasoning history for an agent (for dashboard display)
    
    Args:
        agent_name: Name of the agent
    
    Returns:
        List of all reasoning records, sorted by date descending
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        cursor.execute("""
            SELECT trade_date, reasoning_summary, key_observations, final_decision, created_at
            FROM agent_reasoning
            WHERE agent_name = %s
            ORDER BY trade_date DESC
        """, (agent_name,))
        
        rows = cursor.fetchall()
        
        results = []
        for row in rows:
            results.append({
                'date': row[0].strftime('%Y-%m-%d') if isinstance(row[0], datetime) else str(row[0]),
                'reasoning': row[1],
                'observations': row[2] if row[2] else [],
                'decision': row[3],
                'created_at': row[4].strftime('%Y-%m-%d %H:%M:%S') if row[4] else None
            })
        
        return results
    except Exception as e:
        print(f"❌ Error fetching all reasoning: {e}")
        return []
    finally:
        cursor.close()
        conn.close()
