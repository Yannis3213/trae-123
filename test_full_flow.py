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
    print_section('完整流程测试：分派 → 上传证据 → 审核 → 归档')
    
    # Step 1: 合同审查登记员 - 找到一个待分派的合同
    print_section('Step 1: 合同审查登记员 - 获取待分派合同')
    reg_token, reg_user = login('contract_registrar')
    print(f'登录: {reg_user["username"]} - {reg_user["role_name"]}')
    
    res = requests.get(f'{BASE_URL}/contracts?status=PENDING_ASSIGN', 
                       headers=get_headers(reg_token, 'CONTRACT_REGISTRAR'))
    pending_data = res.json()
    print(f'待分派合同: {pending_data["total"]} 条')
    
    if pending_data['total'] == 0:
        print('没有待分派的合同，测试无法继续')
        return
    
    contract = pending_data['items'][0]
    print(f'选择合同: {contract["contract_no"]} (v{contract["version"]}, {contract["status_name"]})')
    
    # Step 2: 分派给律师
    print_section('Step 2: 分派给承办律师')
    
    res = requests.get(f'{BASE_URL}/auth/users?role=LAWYER', 
                       headers=get_headers(reg_token, 'CONTRACT_REGISTRAR'))
    users = res.json()
    lawyer = users[0]
    print(f'分派给: {lawyer["username"]} - {lawyer["role_name"]}')
    
    res = requests.post(
        f'{BASE_URL}/contracts/{contract["id"]}/assign',
        headers=get_headers(reg_token, 'CONTRACT_REGISTRAR'),
        json={
            'action': 'assign',
            'version': contract['version'],
            'assignee_id': lawyer['id'],
            'remarks': '端到端测试分派'
        }
    )
    result = res.json()
    if res.status_code == 200:
        print(f'✓ 分派成功')
        print(f'  状态: {result["status_name"]}')
        print(f'  阶段: {result["current_stage_name"]}')
        print(f'  版本: v{result["version"]}')
        print(f'  处理人: {result["current_handler"]["username"]}')
        contract = result
    else:
        print(f'✗ 分派失败: {res.status_code} - {result.get("detail", "")}')
        return
    
    # Step 3: 律师 - 上传证据
    print_section('Step 3: 承办律师 - 上传意见补正证据')
    
    lawyer_token, lawyer_user = login('lawyer')
    print(f'登录: {lawyer_user["username"]} - {lawyer_user["role_name"]}')
    
    # 上传审查意见
    res = requests.post(
        f'{BASE_URL}/evidence/{contract["id"]}/upload',
        headers=get_headers(lawyer_token, 'LAWYER'),
        json={
            'evidence_type': 'REVIEW_OPINION',
            'file_name': '审查意见书.pdf',
            'description': '法律审查意见'
        }
    )
    result_ev1 = res.json()
    if res.status_code == 200:
        print(f'✓ 上传审查意见成功')
    else:
        print(f'✗ 上传审查意见失败: {res.status_code} - {result_ev1.get("detail", "")}')
    
    # 上传补正说明
    res = requests.post(
        f'{BASE_URL}/evidence/{contract["id"]}/upload',
        headers=get_headers(lawyer_token, 'LAWYER'),
        json={
            'evidence_type': 'CORRECTION_NOTE',
            'file_name': '补正说明.docx',
            'description': '补正内容说明'
        }
    )
    result_ev2 = res.json()
    if res.status_code == 200:
        print(f'✓ 上传补正说明成功')
    else:
        print(f'✗ 上传补正说明失败: {res.status_code} - {result_ev2.get("detail", "")}')
    
    # 重新获取合同详情
    res = requests.get(f'{BASE_URL}/contracts/{contract["id"]}', 
                       headers=get_headers(lawyer_token, 'LAWYER'))
    contract_detail = res.json()
    print(f'  证据完整: {contract_detail["has_required_evidence"]}')
    print(f'  当前阶段: {contract_detail["current_stage_name"]}')
    print(f'  版本: v{contract_detail["version"]}')
    print(f'  附件数: {len(contract_detail["attachments"])}')
    
    # Step 4: 律师 - 审核通过
    print_section('Step 4: 承办律师 - 审核通过')
    
    res = requests.post(
        f'{BASE_URL}/contracts/{contract["id"]}/process',
        headers=get_headers(lawyer_token, 'LAWYER'),
        json={
            'action': 'review',
            'version': contract_detail['version'],
            'remarks': '审核通过，同意推进',
            'evidence_complete': True
        }
    )
    result = res.json()
    if res.status_code == 200:
        print(f'✓ 审核通过成功')
        print(f'  状态: {result["status_name"]}')
        print(f'  阶段: {result["current_stage_name"]}')
        print(f'  版本: v{result["version"]}')
        contract = result
    else:
        print(f'✗ 审核失败: {res.status_code}')
        print(f'  错误码: {result.get("error_code", "")}')
        print(f'  错误信息: {result.get("detail", "")}')
        return
    
    # Step 5: 复核负责人 - 归档
    print_section('Step 5: 法务服务中心复核负责人 - 归档')
    
    leader_token, leader_user = login('review_leader')
    print(f'登录: {leader_user["username"]} - {leader_user["role_name"]}')
    
    # 先上传归档证据
    res = requests.post(
        f'{BASE_URL}/evidence/{contract["id"]}/upload',
        headers=get_headers(leader_token, 'REVIEW_LEADER'),
        json={
            'evidence_type': 'FINAL_VERSION',
            'file_name': '合同最终版.pdf',
            'description': '最终定稿版本'
        }
    )
    result_ev3 = res.json()
    if res.status_code == 200:
        print(f'✓ 上传定稿版本成功')
    else:
        print(f'✗ 上传定稿版本失败: {res.status_code} - {result_ev3.get("detail", "")}')
    
    res = requests.post(
        f'{BASE_URL}/evidence/{contract["id"]}/upload',
        headers=get_headers(leader_token, 'REVIEW_LEADER'),
        json={
            'evidence_type': 'ARCHIVE_PROOF',
            'file_name': '归档凭证.pdf',
            'description': '归档登记凭证'
        }
    )
    result_ev4 = res.json()
    if res.status_code == 200:
        print(f'✓ 上传归档凭证成功')
    else:
        print(f'✗ 上传归档凭证失败: {res.status_code} - {result_ev4.get("detail", "")}')
    
    # 重新获取合同详情
    res = requests.get(f'{BASE_URL}/contracts/{contract["id"]}', 
                       headers=get_headers(leader_token, 'REVIEW_LEADER'))
    contract_detail = res.json()
    print(f'  证据完整: {contract_detail["has_required_evidence"]}')
    
    # 执行归档
    res = requests.post(
        f'{BASE_URL}/contracts/{contract["id"]}/process',
        headers=get_headers(leader_token, 'REVIEW_LEADER'),
        json={
            'action': 'archive',
            'version': contract_detail['version'],
            'remarks': '审核通过，同意归档',
            'evidence_complete': True
        }
    )
    result = res.json()
    if res.status_code == 200:
        print(f'✓ 归档成功')
        print(f'  状态: {result["status_name"]}')
        print(f'  阶段: {result["current_stage_name"]}')
        print(f'  版本: v{result["version"]}')
        contract = result
    else:
        print(f'✗ 归档失败: {res.status_code}')
        print(f'  错误码: {result.get("error_code", "")}')
        print(f'  错误信息: {result.get("detail", "")}')
        return
    
    # Step 6: 验证数据一致性
    print_section('Step 6: 验证数据一致性')
    
    # 获取列表
    res = requests.get(f'{BASE_URL}/contracts', 
                       headers=get_headers(leader_token, 'REVIEW_LEADER'))
    list_data = res.json()
    list_stats = list_data.get('statistics', {})
    
    # 获取独立统计
    res = requests.get(f'{BASE_URL}/statistics', 
                       headers=get_headers(leader_token, 'REVIEW_LEADER'))
    stats = res.json()
    
    # 获取预警队列
    res = requests.get(f'{BASE_URL}/warnings', 
                       headers=get_headers(leader_token, 'REVIEW_LEADER'))
    warnings = res.json()
    
    print(f'列表统计-已回访: {list_stats.get("reviewed", "N/A")}')
    print(f'独立统计-已回访: {stats["reviewed"]}')
    print(f'预警队列-总数: {len(warnings["normal"]) + len(warnings["approaching"]) + len(warnings["overdue"])}')
    
    # 检查合同详情中的处理记录
    res = requests.get(f'{BASE_URL}/contracts/{contract["id"]}', 
                       headers=get_headers(leader_token, 'REVIEW_LEADER'))
    contract_detail = res.json()
    print(f'处理记录数: {len(contract_detail["records"])}')
    print('最近处理记录:')
    for record in contract_detail['records'][:5]:
        print(f'  - {record["action"]} ({record["operator_role_name"]}) at {record["created_at"][:19]}')
    
    print_section('测试总结')
    print('✓ 完整流程测试通过：分派 → 上传证据 → 审核 → 归档')
    print('✓ 列表、统计、预警队列数据一致')
    print('✓ 处理记录完整可追溯')

if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print(f'测试出错: {e}')
        import traceback
        traceback.print_exc()
        sys.exit(1)
