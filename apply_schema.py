#!/usr/bin/env python3
"""Apply database schema from SQL files."""

import asyncio
import asyncpg
import sys
from pathlib import Path

async def apply_schema():
    """Connect and apply schema."""
    try:
        # Connect with explicit parameters
        conn = await asyncpg.connect(
            host='103.86.177.181',
            port=5437,
            user='erpipcc',
            password='QW@ljgfryinvc2026',
            database='erp_ipcc_db'
        )
        print("✓ Connected to database")
        
        # Apply init.sql
        init_sql_path = Path("backend/sql/init.sql")
        if init_sql_path.exists():
            with open(init_sql_path, "r", encoding="utf-8") as f:
                init_sql = f.read()
            print(f"Applying {init_sql_path.name} ({len(init_sql)} bytes)...")
            try:
                await conn.execute(init_sql)
                print(f"✓ {init_sql_path.name} applied successfully")
            except Exception as e:
                print(f"⚠ {init_sql_path.name} error: {e}")
        
        # Apply erp_schema.sql
        schema_sql_path = Path("backend/sql/erp_schema.sql")
        if schema_sql_path.exists():
            with open(schema_sql_path, "r", encoding="utf-8") as f:
                schema_sql = f.read()
            print(f"Applying {schema_sql_path.name} ({len(schema_sql)} bytes)...")
            try:
                await conn.execute(schema_sql)
                print(f"✓ {schema_sql_path.name} applied successfully")
            except Exception as e:
                print(f"⚠ {schema_sql_path.name} error: {e}")
        
        # Verify tables
        tables = await conn.fetch("""
            SELECT table_name FROM information_schema.tables 
            WHERE table_schema = 'public' 
            ORDER BY table_name;
        """)
        
        if tables:
            print(f"\n✓ Database schema applied! {len(tables)} tables created:")
            for row in tables:
                print(f"  - {row['table_name']}")
        else:
            print("⚠ No tables found after schema application")
        
        await conn.close()
        return True
        
    except Exception as e:
        print(f"✗ Error: {type(e).__name__}: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    success = asyncio.run(apply_schema())
    sys.exit(0 if success else 1)
