import asyncio
import httpx
import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app.main import app
from app.core.security import create_access_token

async def main():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        token = create_access_token({'sub': '1', 'role': 'STUDENT'})
        headers = {'Authorization': f'Bearer {token}'}

        # 1. GET key status
        resp = await client.get('/api/v1/user/ai-key', headers=headers)
        print('GET /user/ai-key status:', resp.status_code)
        print('GET response:', resp.json())

        # 2. POST invalid key
        resp_invalid = await client.post('/api/v1/user/ai-key', json={'api_key': 'AIzaSyFakeKeyThatFailsGoogleValidation'}, headers=headers)
        print('POST /user/ai-key invalid status:', resp_invalid.status_code)
        print('POST invalid response:', resp_invalid.json())

if __name__ == '__main__':
    asyncio.run(main())
