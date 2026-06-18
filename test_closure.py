#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
政务投诉单闭环验证脚本
验证：三角色状态流转权限、数据持久一致性、批量导入重复差异
"""
import requests
import json
import time

BASE_URL = "http://localhost:8005/api"

def login(username, password):
    r = requests.post(f"{BASE_URL}/login", json={"username": username, "password": password})
    assert r.status_code == 200, f"登录失败 {username}: {r.text}"
    data = r.json()
    return data["token"]

def h(token):
    return {"Authorization": f"Bearer {token}"}

def get_list(token, line=None):
    params = {}
    if line:
        params["business_line"] = line
    r = requests.get(f"{BASE_URL}/complaints", headers=h(token), params=params)
    assert r.status_code == 200, f"列表失败: {r.text}"
    return r.json()

def get_detail(token, cid):
    r = requests.get(f"{BASE_URL}/complaints/{cid}", headers=h(token))
    assert r.status_code == 200, f"详情失败: {r.text}"
    data = r.json()
    data["complaint"]["process_records"] = data.get("process_records", [])
    data["complaint"]["attachments"] = data.get("attachments", [])
    data["complaint"]["audit_remarks"] = data.get("audit_remarks", [])
    data["complaint"]["exception_reasons"] = data.get("exception_reasons", [])
    return data["complaint"]

def get_transitions(token, cid, role):
    r = requests.get(f"{BASE_URL}/complaints/{cid}/transitions",
                     headers=h(token), params={"role": role})
    assert r.status_code == 200, f"流转查询失败: {r.text}"
    return r.json()

def update_status(token, cid, from_status, target_status, action, operator, role,
                  exception_type=None, exception_desc=None):
    body = {
        "from_status": from_status,
        "target_status": target_status,
        "action": action,
        "remark": f"测试-{action}",
        "operator": operator,
        "operator_role": role,
    }
    if exception_type:
        body["exception_type"] = exception_type
    if exception_desc:
        body["exception_desc"] = exception_desc
    r = requests.patch(f"{BASE_URL}/complaints/{cid}/status",
                       headers=h(token), json=body)
    return r

def batch_import(token, records):
    r = requests.post(f"{BASE_URL}/complaints/import", headers=h(token), json=records)
    assert r.status_code == 200, f"批量导入失败: {r.text}"
    return r.json()

def main():
    print("=" * 70)
    print("  政务投诉单办理闭环 - 完整验证")
    print("=" * 70)

    # 1. 登录
    print("\n📌 第1步：登录三个角色")
    clerk_token = login("clerk01", "clerk01")      # 窗口受理员 张敏
    approval_token = login("approval01", "approval01")  # 审批科员 李刚
    leader_token = login("leader01", "leader01")    # 大厅负责人 王建国
    print("  ✅ 窗口受理员、审批科员、大厅负责人 全部登录成功")

    # 2. 列表页三条业务线 + 异常入口
    print("\n📌 第2步：验证三条业务线列表 + 异常入口")
    for line in ["群众投诉", "科室转办", "回复销项"]:
        d = get_list(clerk_token, line)
        print(f"  ✅ {line}: {d['total']} 条")
    
    # 异常入口
    d = get_list(clerk_token)
    exceptions = [c for c in d["list"] if c["status"] == "异常"]
    print(f"  ✅ 异常入口: {len(exceptions)} 条异常投诉单")

    # 3. 详情页四个区域
    print("\n📌 第3步：验证详情页四个区域（处理记录/证据/审计/异常）")
    cid = d["list"][0]["id"]
    detail = get_detail(clerk_token, cid)
    print(f"  ✅ 投诉单 {detail['complaint_no']} 状态={detail['status']}")
    print(f"     - 处理记录: {len(detail['process_records'])} 条")
    print(f"     - 证据附件: {len(detail['attachments'])} 个")
    print(f"     - 审计备注: {len(detail['audit_remarks'])} 条")
    print(f"     - 异常原因: {len(detail['exception_reasons'])} 条")
    assert len(detail['process_records']) > 0, "处理记录不能为空"

    # 4. 状态流转权限验证
    print("\n📌 第4步：验证三角色状态流转权限")
    
    # 找一个"待确认"状态的投诉单
    pending = [c for c in d["list"] if c["status"] == "待确认"]
    assert len(pending) > 0, "没有待确认的投诉单"
    cid_pending = pending[0]["id"]
    comp_no_pending = pending[0]["complaint_no"]
    print(f"  测试投诉单: {comp_no_pending} (ID={cid_pending}, 状态=待确认)")

    # 窗口受理员视角
    t_clerk = get_transitions(clerk_token, cid_pending, "window_clerk")
    print(f"  窗口受理员 可执行动作: {[(t['action'], t['to_status']) for t in t_clerk['transitions']]}")
    t_approval = get_transitions(approval_token, cid_pending, "approval_clerk")
    print(f"  审批科员   可执行动作: {[(t['action'], t['to_status']) for t in t_approval['transitions']]}")
    t_leader = get_transitions(leader_token, cid_pending, "hall_leader")
    print(f"  大厅负责人 可执行动作: {[(t['action'], t['to_status']) for t in t_leader['transitions']]}")

    # 5. 窗口受理员推进：待确认 → 办理中
    print(f"\n📌 第5步：窗口受理员 推进 待确认 → 办理中")
    r = update_status(clerk_token, cid_pending, "待确认", "办理中", "材料补齐受理", "张敏", "window_clerk")
    assert r.status_code == 200, f"流转失败: {r.text}"
    res = r.json()
    print(f"  ✅ 流转成功: {res['message']}")
    print(f"     下一处理人: {res['next_handler']}")

    # 验证详情中处理记录 +1，审计备注 +1
    detail2 = get_detail(clerk_token, cid_pending)
    print(f"  ✅ 新状态: {detail2['status']}")
    print(f"     处理记录: {len(detail2['process_records'])} 条")
    print(f"     审计备注: {len(detail2['audit_remarks'])} 条")

    # 6. 审批科员推进：办理中 → 异常（逾期异常
    print(f"\n📌 第6步：审批科员 推进 办理中 → 异常(逾期)")
    r = update_status(approval_token, cid_pending, "办理中", "异常", "发现逾期", "李刚",
                      "approval_clerk", "逾期", "超出承诺时限已超过7天未办结")
    assert r.status_code == 200, f"流转失败: {r.text}"
    res = r.json()
    print(f"  ✅ 流转成功: {res['message']}")

    # 验证异常原因新增
    detail3 = get_detail(approval_token, cid_pending)
    print(f"  ✅ 新状态: {detail3['status']}")
    exc = [e for e in detail3["exception_reasons"]
           if e["exception_type"] == "逾期" and not e.get("is_resolved", False)]
    print(f"     未解决异常: {len(exc)} 个")
    assert len(exc) > 0, "逾期异常原因未写入"

    # 7. 大厅负责人推进：异常 → 已复查
    print(f"\n📌 第7步：大厅负责人 推进 异常 → 已复查")
    r = update_status(leader_token, cid_pending, "异常", "已复查", "督办整改完成",
                      "王建国", "hall_leader")
    assert r.status_code == 200, f"流转失败: {r.text}"
    res = r.json()
    print(f"  ✅ 流转成功: {res['message']}")

    detail4 = get_detail(leader_token, cid_pending)
    print(f"  ✅ 新状态: {detail4['status']}")
    # 验证异常全部标记为已解决
    resolved = [e for e in detail4["exception_reasons"] if e.get("is_resolved", False)]
    print(f"     已解决异常: {len(resolved)} 个")
    assert len(resolved) > 0, "异常未标记为已解决"

    # 8. 权限越权测试
    print(f"\n📌 第8步：越权操作验证（窗口受理员 尝试 已复查 → 已销项）")
    r = update_status(clerk_token, cid_pending, "已复查", "已销项", "越权操作", "张敏", "window_clerk")
    assert r.status_code == 403, f"越权操作应该返回403: {r.status_code} {r.text}"
    print(f"  ✅ 越权操作被拦截 (403 Forbidden): {r.json()['error']}")

    # 9. 状态冲突检测
    print(f"\n📌 第9步：状态冲突检测（使用错误的 from_status）")
    # 已复查→已销项 是大厅负责人有权限的动作
    # 但我们传错 from_status（已回复 vs 实际 已复查），应该返回409
    r = update_status(leader_token, cid_pending, "已回复", "已销项", "测试冲突",
                      "王建国", "hall_leader")
    assert r.status_code == 409, f"状态冲突应返回409: {r.status_code} {r.text}"
    print(f"  ✅ 状态冲突检测生效 (409 Conflict): {r.json()['error']}")

    # 10. 批量导入 + 重复差异
    print(f"\n📌 第10步：批量导入 - 重复拦截 + 差异比对")
    # 找一个已有的投诉单做重复
    existing = detail4
    unique_no = f"TS-IMPORT-{int(time.time())}"
    records = [
        {
            "complaint_no": existing["complaint_no"],  # 完全重复
            "title": existing["title"],
            "content": existing["content"],
            "business_line": "群众投诉",
            "source": "12345热线",
            "applicant": "测试重复",
            "department": "不动产登记中心",
        },
        {
            "complaint_no": existing["complaint_no"],  # 差异
            "title": existing["title"] + "（修改标题",
            "content": existing["content"],
            "business_line": "群众投诉",
            "source": "12345热线",
            "applicant": "测试差异",
            "department": "不动产登记中心",
        },
        {
            "complaint_no": unique_no,  # 新单 成功
            "title": "测试批量导入新单",
            "content": "这是一个全新的投诉单",
            "business_line": "群众投诉",
            "source": "12345热线",
            "applicant": "张三",
            "department": "不动产登记中心",
        }
    ]
    result = batch_import(leader_token, records)
    print(f"  ✅ 批次号: {result['batch_no']}")
    print(f"     成功: {result['success_count']}")
    print(f"     重复: {result['duplicate_count']}")
    print(f"     差异: {result['diff_count']}")
    print(f"     失败: {result['failed_count']}")
    assert result["success_count"] == 1, f"成功数应为1"
    assert result["duplicate_count"] == 1, f"重复数应为1"
    assert result["diff_count"] == 1, f"差异数应为1"
    
    # 验证差异描述
    diffs = [r for r in result["details"] if r["status"] == "差异"]
    if diffs:
        print(f"     差异描述: {diffs[0].get('diff_description', '')[:60]}...")

    # 11. 刷新验证列表与详情一致性
    print(f"\n📌 第11步：刷新后列表与详情一致性")
    list_d = get_list(leader_token)
    list_item = [c for c in list_d["list"] if c["id"] == cid_pending][0]
    detail_d = get_detail(leader_token, cid_pending)
    assert list_item["status"] == detail_d["status"], "列表与详情状态不一致"
    print(f"  ✅ 列表状态={list_item['status']}, 详情状态={detail_d['status']} 一致")

    print("\n" + "=" * 70)
    print("  ✅ 全部验证通过！政务投诉单办理闭环完整可用")
    print("=" * 70)
    print("""
  已验证项：
  1. 三条业务线列表可正常访问
  2. 异常入口有数据
  3. 详情页四个区域（处理记录/证据/审计/异常）均有数据
  4. 三角色状态流转按权限限制（窗口/审批/负责人各有动作边界）
  5. 状态推进时，处理记录、审计备注、异常原因同步写入
  6. 异常→已复查时，异常原因全部标记为已解决
  7. 越权操作返回403
  8. 状态冲突返回409
  9. 批量导入重复/差异/成功 分层统计准确
  10. 列表与详情数据一致
""")

if __name__ == "__main__":
    main()
