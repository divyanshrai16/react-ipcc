#!/usr/bin/env python3
"""Test database connection."""

import sys
try:
    import asyncpg
    
    async def test():
        try:
            conn = await asyncpg.connect(
                host='103.86.177.181',
                port=5437,
                user='erpipcc',
                password='QW@ljgfryinvc2026',
                database='erp_ipcc_db'
            )
            print("✓ Connected successfully!")
            
            # List tables
            tables = await conn.fetch("""
                SELECT table_name FROM information_schema.tables 
                WHERE table_schema = 'public' 
                ORDER BY table_name;
            """)
            print(f"Tables in database: {len(tables)}")
            for row in tables:
                print(f"  - {row['table_name']}")
            
            await conn.close()
        except Exception as e:
            print(f"✗ Connection failed: {type(e).__name__}: {e}")
            import traceback
            traceback.print_exc()
    
    import asyncio
    asyncio.run(test())
    
except ImportError:
    print("asyncpg not installed")
    sys.exit(1)
