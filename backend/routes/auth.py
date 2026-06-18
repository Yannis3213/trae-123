from starlette.responses import JSONResponse
from starlette.requests import Request

from database import get_db

ROLE_MAP = {
    'registrar': '投诉登记员',
    'auditor': '投诉审核主管',
    'reviewer': '城市公交公司复核负责人',
}

async def login(request: Request):
    body = await request.json()
    username = body.get('username', '')
    password = body.get('password', '')

    if not username or not password:
        return JSONResponse({'error': '用户名和密码不能为空'}, status_code=400)

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM users WHERE username = ? AND password = ?",
            (username, password)
        )
        user = cursor.fetchone()

    if not user:
        return JSONResponse({'error': '用户名或密码错误'}, status_code=401)

    user_data = {
        'id': user['id'],
        'username': user['username'],
        'role': user['role'],
        'name': user['name'],
        'role_label': ROLE_MAP.get(user['role'], user['role']),
    }

    return JSONResponse({'user': user_data, 'token': f'token_{user["id"]}_{username}'})

async def current_user(request: Request):
    auth_header = request.headers.get('Authorization', '')
    if not auth_header or not auth_header.startswith('Bearer '):
        return JSONResponse({'error': '未登录'}, status_code=401)

    token = auth_header.replace('Bearer ', '')
    parts = token.split('_')
    if len(parts) < 3 or parts[0] != 'token':
        return JSONResponse({'error': '无效的 token'}, status_code=401)

    user_id = parts[1]
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM users WHERE id = ?", (user_id,))
        user = cursor.fetchone()

    if not user:
        return JSONResponse({'error': '用户不存在'}, status_code=404)

    user_data = {
        'id': user['id'],
        'username': user['username'],
        'role': user['role'],
        'name': user['name'],
        'role_label': ROLE_MAP.get(user['role'], user['role']),
    }

    return JSONResponse({'user': user_data})

def get_current_user(request: Request):
    auth_header = request.headers.get('Authorization', '')
    if not auth_header or not auth_header.startswith('Bearer '):
        return None

    token = auth_header.replace('Bearer ', '')
    parts = token.split('_')
    if len(parts) < 3 or parts[0] != 'token':
        return None

    user_id = parts[1]
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM users WHERE id = ?", (user_id,))
        user = cursor.fetchone()

    if not user:
        return None

    return {
        'id': user['id'],
        'username': user['username'],
        'role': user['role'],
        'name': user['name'],
        'role_label': ROLE_MAP.get(user['role'], user['role']),
    }
