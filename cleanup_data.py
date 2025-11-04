#!/usr/bin/env python3
"""
Cleanup Script for AI-Trader Data Reset
========================================
Dette script fjerner alle tidligere trænings- og simulationsdata,
så du kan starte på en frisk med nye trading simuleringer.

Sletter:
- Alle stock data filer (daily_prices_*.json, intraday_prices_*.json)
- Alle log filer fra MCP services
- Python cache filer (__pycache__)
- Agent træningsdata (valgfrit)

Usage:
    python cleanup_data.py              # Viser hvad der slettes
    python cleanup_data.py --confirm    # Udfører sletningen
    python cleanup_data.py --all        # Sletter også agent træningsdata
"""

import os
import shutil
import argparse
from pathlib import Path
from typing import List, Tuple

class DataCleanup:
    def __init__(self, workspace_dir: str = "."):
        self.workspace = Path(workspace_dir).resolve()
        self.files_to_delete: List[Path] = []
        self.dirs_to_delete: List[Path] = []
        
    def find_stock_data_files(self) -> int:
        """Find alle stock data filer i data/ mappen"""
        data_dir = self.workspace / "data"
        if not data_dir.exists():
            return 0
        
        patterns = [
            "daily_prices_*.json",
            "intraday_prices_*.json",
            "Adaily_prices_*.json",
            "Aintraday_prices_*.json"
        ]
        
        count = 0
        for pattern in patterns:
            for file in data_dir.glob(pattern):
                self.files_to_delete.append(file)
                count += 1
        
        return count
    
    def find_log_files(self) -> int:
        """Find alle log filer"""
        logs_dir = self.workspace / "logs"
        if not logs_dir.exists():
            return 0
        
        count = 0
        for log_file in logs_dir.glob("*.log"):
            self.files_to_delete.append(log_file)
            count += 1
        
        return count
    
    def find_cache_dirs(self) -> int:
        """Find alle __pycache__ mapper"""
        count = 0
        for cache_dir in self.workspace.rglob("__pycache__"):
            if cache_dir.is_dir():
                self.dirs_to_delete.append(cache_dir)
                count += 1
        
        return count
    
    def find_agent_data(self) -> int:
        """Find agent træningsdata mapper (valgfrit at slette)"""
        agent_data_dir = self.workspace / "data" / "agent_data"
        if not agent_data_dir.exists():
            return 0
        
        # Slet alle agent mapper (deepseek, gpt, claude, osv.)
        count = 0
        for agent_dir in agent_data_dir.iterdir():
            if agent_dir.is_dir() and not agent_dir.name.startswith('.'):
                self.dirs_to_delete.append(agent_dir)
                count += 1
        
        return count
    
    def calculate_total_size(self) -> Tuple[int, str]:
        """Beregn samlet størrelse af filer der slettes"""
        total_bytes = 0
        
        for file in self.files_to_delete:
            try:
                total_bytes += file.stat().st_size
            except:
                pass
        
        for dir in self.dirs_to_delete:
            try:
                total_bytes += sum(f.stat().st_size for f in dir.rglob("*") if f.is_file())
            except:
                pass
        
        # Konverter til menneskeligt læsbart format
        if total_bytes < 1024:
            size_str = f"{total_bytes} B"
        elif total_bytes < 1024 * 1024:
            size_str = f"{total_bytes / 1024:.1f} KB"
        else:
            size_str = f"{total_bytes / (1024 * 1024):.1f} MB"
        
        return total_bytes, size_str
    
    def scan(self, include_agent_data: bool = False) -> dict:
        """Scan for filer der skal slettes"""
        self.files_to_delete.clear()
        self.dirs_to_delete.clear()
        
        stock_data = self.find_stock_data_files()
        log_files = self.find_log_files()
        cache_dirs = self.find_cache_dirs()
        agent_data = self.find_agent_data() if include_agent_data else 0
        
        total_bytes, size_str = self.calculate_total_size()
        
        return {
            "stock_data": stock_data,
            "log_files": log_files,
            "cache_dirs": cache_dirs,
            "agent_data": agent_data,
            "total_files": len(self.files_to_delete),
            "total_dirs": len(self.dirs_to_delete),
            "total_bytes": total_bytes,
            "size_str": size_str
        }
    
    def execute_cleanup(self) -> Tuple[int, int]:
        """Udfør selve sletningen"""
        deleted_files = 0
        deleted_dirs = 0
        
        # Slet filer
        for file in self.files_to_delete:
            try:
                file.unlink()
                deleted_files += 1
                print(f"  ✓ Slettet: {file.relative_to(self.workspace)}")
            except Exception as e:
                print(f"  ✗ Kunne ikke slette {file.name}: {e}")
        
        # Slet mapper
        for dir in self.dirs_to_delete:
            try:
                shutil.rmtree(dir)
                deleted_dirs += 1
                print(f"  ✓ Slettet mappe: {dir.relative_to(self.workspace)}")
            except Exception as e:
                print(f"  ✗ Kunne ikke slette {dir.name}: {e}")
        
        return deleted_files, deleted_dirs


def main():
    parser = argparse.ArgumentParser(
        description="Rens AI-Trader data for fresh start",
        formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--confirm", 
        action="store_true",
        help="Udfør sletningen (ellers kun preview)"
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Slet ALLE agent mapper (inkl. deepseek osv.) - fuld reset"
    )
    
    args = parser.parse_args()
    
    print("=" * 70)
    print("🧹 AI-Trader Data Cleanup Script")
    print("=" * 70)
    print()
    
    # Scan for filer
    cleanup = DataCleanup()
    stats = cleanup.scan(include_agent_data=args.all)
    
    # Vis hvad der bliver fundet
    print("📊 Fundet følgende data til sletning:")
    print()
    print(f"  📈 Stock data filer:     {stats['stock_data']} filer")
    print(f"  📝 Log filer:            {stats['log_files']} filer")
    print(f"  🗑️  Cache mapper:         {stats['cache_dirs']} mapper")
    
    if args.all:
        print(f"  🤖 Agent træningsdata:   {stats['agent_data']} filer")
    else:
        print(f"  🤖 Agent træningsdata:   ⊗ (brug --all for at inkludere)")
    
    print()
    print(f"  📦 Total:                {stats['total_files']} filer + {stats['total_dirs']} mapper")
    print(f"  💾 Samlet størrelse:     {stats['size_str']}")
    print()
    
    if stats['total_files'] == 0 and stats['total_dirs'] == 0:
        print("✨ Ingen data fundet - systemet er allerede rent!")
        return
    
    # Udfør sletning eller vis preview
    if args.confirm:
        print("⚠️  ADVARSEL: Dette sletter dataene permanent!")
        print()
        response = input("Er du sikker på du vil fortsætte? (skriv 'ja' for at bekræfte): ")
        
        if response.lower() in ['ja', 'yes', 'y']:
            print()
            print("🗑️  Sletter data...")
            print()
            
            deleted_files, deleted_dirs = cleanup.execute_cleanup()
            
            print()
            print("=" * 70)
            print(f"✅ Cleanup færdig!")
            print(f"   Slettede {deleted_files} filer og {deleted_dirs} mapper")
            print(f"   Frigjort {stats['size_str']} disk plads")
            print("=" * 70)
            print()
            print("💡 Du kan nu køre 'python main.py' for at starte fresh trading simuleringer")
        else:
            print()
            print("❌ Cleanup annulleret - ingen filer blev slettet")
    else:
        print("=" * 70)
        print("ℹ️  PREVIEW MODE - ingen filer blev slettet")
        print()
        print("For at udføre sletningen, kør:")
        print("  python cleanup_data.py --confirm")
        print()
        print("For også at slette agent træningsdata:")
        print("  python cleanup_data.py --confirm --all")
        print("=" * 70)


if __name__ == "__main__":
    main()
