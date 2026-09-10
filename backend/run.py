import uvicorn
import os
import sys

# Ensure backend root is in sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

if __name__ == "__main__":
    print("[*] Starting Campus Active LMS Backend on http://0.0.0.0:8002 (Local & Network 172.16.10.89:8002)...")
    uvicorn.run("app.main:app", host="0.0.0.0", port=8002, reload=True)
