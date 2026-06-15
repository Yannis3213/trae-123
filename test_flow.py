import requests
import json
import sys

BASE_URL = 'http://localhost:8006/api'

def login(username, password='123456'):
    res = requests.post(f'{BASE_URL}/auth/login', json={'username': username, 'password': password})
    data = res.json()
    return data['access_token'], data['user']

def get_headers(token, role=None):
    headers = {'Authorization': f'Bearer {token}'}
    if role:
        headers['X-Role'] = role
    return headers

def print_section(title):
    print()
    print('=' * 60)
    print(f'  {title}')
    print('=' * 60)

def main():
    print_section('测试1: 合同审查登记员 - 查看列表和统计')
    
    token, user = login('contract_registrar')
    print(f'登录用户: {user["username"]} - {user["role_name"]}')
    
    res = requests.get(f'{BASE_URL}/contracts', headers=get_headers(token, 'CONTRACT_REGISTRAR'))
    list_data = res.json()
    print(f'列表总数: {list_data["total"]} 条')
    print(f'首条: {list_data["items"][0]["contract_no"]} - {list_data["items"][0]["status_name"]}')
    print(f'列表包含统计: {"statistics" in list_data}')
    if 'statistics' in list_data:
        s = list_data['statistics']
        print(f'统计-总数:{s["total"]} 待分派:{s["pending_assign"]} 已转办:{s["assigned"]} 已回访:{s["reviewed"]}')
    
    res = requests.get(f'{BASE_URL}/statistics', headers=get_headers(token, 'CONTRACT_REGISTRAR'))
    stats = res.json()
    print(f'独立统计-总数:{stats["total"]} 待分派:{stats["pending_assign"]} 已转办:{stats["assigned"]} 已回访:{stats["reviewed"]}')
    
    res = requests.get(f'{BASE_URL}/warnings', headers=get_headers(token, 'CONTRACT_REGISTRAR'))
    warnings = res.json()
    print(f'预警队列-正常:{len(warnings["normal"])} 临期:{len(warnings["approaching"])} 逾期:{len(warnings["overdue"])}')
    
    print_section('测试2: 获取合同详情')
    
    contract_id = 1
    res = requests.get(f'{BASE_URL}/contracts/{contract_id}', headers=get_headers(token, 'CONTRACT_REGISTRAR'))
    contract = res.json()
    print(f'合同: {contract["contract_no"]} - {contract["contract_name"]}')
    print(f'状态: {contract["status_name"]}')
    print(f'阶段: {contract["current_stage_name"]}')
    print(f'版本: v{contract["version"]}')
    print(f'证据完整: {contract["has_required_evidence"]}')
    print(f'处理记录: {len(contract["records"])} 条')
    print(f'附件: {len(contract["attachments"])} 个')
    print(f'异常记录: {len(contract["exceptions"])} 条')
    
    print_section('测试3: 分派合同 (合同审查登记员)')
    
    pending_items = [item for item in list_data['items'] if item['status'] == 'PENDING_ASSIGN']
    if pending_items:
        contract = pending_items[0]
        print(f'选择待分派合同: {contract["contract_no"]} (v{contract["version"]})')
        
        res = requests.get(f'{BASE_URL}/auth/users?role=LAWYER', headers=get_headers(token, 'CONTRACT_REGISTRAR'))
        users = res.json()
        lawyer = users[0]
        print(f'分派给: {lawyer["username"]} - {lawyer["role_name"]}')
        
        res = requests.post(
            f'{BASE_URL}/contracts/{contract["id"]}/assign',
            headers=get_headers(token, 'CONTRACT_REGISTRAR'),
            json={
                'action': 'assign',
                'version': contract['version'],
                'assignee_id': lawyer['id'],
                'remarks': '测试分派'
            }
        )
        result = res.json()
        if res.status_code == 200:
            print(f'✓ 分派成功')
            print(f'  状态: {result["status_name"]}')
            print(f'  阶段: {result["current_stage_name"]}')
            print(f'  版本: v{result["version"]}')
            print(f'  处理人: {result["current_handler"]["username"] if result.get("current_handler") else "无"}')
        else:
            print(f'✗ 分派失败: {res.status_code}')
            print(f'  错误码: {result.get("error_code", "")}')
            print(f'  错误信息: {result.get("detail", "")}')
    else:
        print('没有待分派的合同，跳过')
    
    print_section('测试4: 承办律师 - 办理审核')
    
    lawyer_token, lawyer_user = login('lawyer')
    print(f'登录用户: {lawyer_user["username"]} - {lawyer_user["role_name"]}')
    
    res = requests.get(f'{BASE_URL}/contracts?mine_only=true', headers=get_headers(lawyer_token, 'LAWYER'))
    lawyer_list = res.json()
    print(f'我的待办: {lawyer_list["total"]} 条')
    
    assigned_items = [item for item in lawyer_list['items'] if item['status'] == 'ASSIGNED']
    if assigned_items:
        contract = assigned_items[0]
        print(f'选择已分派合同: {contract["contract_no"]} (v{contract["version"]})')
        
        res = requests.post(
            f'{BASE_URL}/contracts/{contract["id"]}/process',
            headers=get_headers(lawyer_token, 'LAWYER'),
            json={
                'action': 'review',
                'version': contract['version'],
                'remarks': '审核通过，同意归档',
                'evidence_complete': True
            }
        )
        result = res.json()
        if res.status_code == 200:
            print(f'✓ 审核通过成功')
            print(f'  状态: {result["status_name"]}')
            print(f'  阶段: {result["current_stage_name"]}')
            print(f'  版本: v{result["version"]}')
        else:
            print(f'✗ 审核失败: {res.status_code}')
            print(f'  错误码: {result.get("error_code", "")}')
            print(f'  错误信息: {result.get("detail", "")}')
    else:
        print('没有已分派的合同，跳过')
    
    print_section('测试5: 版本冲突校验')
    
    if assigned_items:
        contract = assigned_items[0]
        print(f'使用旧版本号 v{contract["version"] - 1 if contract["version"] > 1 else 0} 尝试提交')
        
        res = requests.post(
            f'{BASE_URL}/contracts/{contract["id"]}/process',
            headers=get_headers(lawyer_token, 'LAWYER'),
            json={
                'action': 'review',
                'version': max(0, contract['version'] - 2),
                'remarks': '测试版本冲突'
            }
        )
        result = res.json()
        if res.status_code != 200:
            print(f'✓ 版本冲突拦截成功')
            print(f'  状态码: {res.status_code}')
            print(f'  错误码: {result.get("error_code", "")}')
            print(f'  错误信息: {result.get("detail", "")}')
        else:
            print(f'✗ 版本冲突拦截失败')
    
    print_section('测试6: 越权操作校验')
    
    # 尝试用合同审查登记员的身份去审核
    if pending_items:
        contract = pending_items[0]
        print(f'用合同审查登记员身份尝试审核合同: {contract["contract_no"]}')
        
        res = requests.post(
            f'{BASE_URL}/contracts/{contract["id"]}/process',
            headers=get_headers(token, 'CONTRACT_REGISTRAR'),
            json={
                'action': 'review',
                'version': contract['version'],
                'remarks': '测试越权'
            }
        )
        result = res.json()
        if res.status_code == 403:
            print(f'✓ 越权拦截成功')
            print(f'  状态码: {res.status_code}')
            print(f'  错误码: {result.get("error_code", "")}')
            print(f'  错误信息: {result.get("detail", "")}')
        else:
            print(f'✗ 越权拦截失败: {res.status_code}')
    
    print_section('测试7: 批量处理')
    
    # 先找到更多待分派的合同
    res = requests.get(f'{BASE_URL}/contracts?status=PENDING_ASSIGN', headers=get_headers(token, 'CONTRACT_REGISTRAR'))
    pending_data = res.json()
    print(f'待分派合同: {pending_data["total"]} 条')
    
    if pending_data['total'] >= 2:
        selected = pending_data['items'][:2]
        ids = [c['id'] for c in selected]
        versions = {str(c['id']): c['version'] for c in selected}
        print(f'选择 {len(ids)} 条进行批量分派')
        
        res = requests.get(f'{BASE_URL}/auth/users?role=LAWYER', headers=get_headers(token, 'CONTRACT_REGISTRAR'))
        users = res.json()
        lawyer = users[0]
        
        res = requests.post(
            f'{BASE_URL}/batch/assign',
            headers=get_headers(token, 'CONTRACT_REGISTRAR'),
            json={
                'contract_ids': ids,
                'assignee_id': lawyer['id'],
                'remarks': '批量分派测试',
                'versions': versions
            }
        )
        result = res.json()
        if res.status_code == 200:
            print(f'✓ 批量分派完成')
            print(f'  成功: {result["success_count"]} 条')
            print(f'  失败: {result["failed_count"]} 条')
            for r in result['results']:
                status = '✓' if r['success'] else '✗'
                err = f' ({r.get("error_code", "")}: {r.get("error_message", "")})' if not r['success'] else ''
                print(f'  {status} {r["contract_no"]}{err}')
        else:
            print(f'✗ 批量分派失败: {res.status_code}')
            print(f'  错误码: {result.get("error_code", "")}')
            print(f'  错误信息: {result.get("detail", "")}')
    else:
        print('待分派合同不足2条，跳过批量测试')
    
    print_section('测试8: 数据一致性验证')
    
    # 验证列表、统计、预警队列的数据一致
    res = requests.get(f'{BASE_URL}/contracts', headers=get_headers(token, 'CONTRACT_REGISTRAR'))
    list_data = res.json()
    list_stats = list_data.get('statistics', {})
    
    res = requests.get(f'{BASE_URL}/statistics', headers=get_headers(token, 'CONTRACT_REGISTRAR'))
    api_stats = res.json()
    
    print(f'列表统计-总数: {list_stats.get("total", "N/A")}')
    print(f'独立统计-总数: {api_stats["total"]}')
    print(f'列表统计-待分派: {list_stats.get("pending_assign", "N/A")}')
    print(f'独立统计-待分派: {api_stats["pending_assign"]}')
    
    if list_stats.get('total') == api_stats['total']:
        print('✓ 总数一致')
    else:
        print('✗ 总数不一致')
    
    print_section('测试总结')
    print('端到端测试完成')

if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print(f'测试出错: {e}')
        import traceback
        traceback.print_exc()
        sys.exit(1)
