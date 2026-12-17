import os
import sys
import pymysql

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app.core.config import settings

conn = pymysql.connect(
    host=settings.DB_HOST,
    user=settings.DB_USER,
    password=settings.DB_PASSWORD,
    port=settings.DB_PORT,
    database=settings.DB_NAME,
)
try:
    with conn.cursor() as cur:
        cur.execute("SHOW COLUMNS FROM users LIKE 'ai_api_key'")
        exists = cur.fetchone()
        if not exists:
            cur.execute("""
                ALTER TABLE users 
                ADD COLUMN ai_api_key VARCHAR(255) NULL AFTER college_enrollment_no,
                ADD COLUMN ai_api_key_updated_at TIMESTAMP NULL AFTER ai_api_key
            """)
            conn.commit()
            print("SUCCESS: Added ai_api_key and ai_api_key_updated_at columns to users table.")
        else:
            print("INFO: ai_api_key column already exists in users table.")
finally:
    conn.close()
