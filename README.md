# 派出所-批量导入后校验线索核查单系统

## 系统概述

本系统用于派出所线索核查单的批量导入、校验和流转管理。支持补正、办理、复核三段动作，围绕线索核查登记员、线索核查审核主管、派出所复核负责人三类岗位推进，状态覆盖"待审核→审核通过→已同步"全流程。

## 技术栈

- **前端**: React 19 + Vite + TanStack Router，端口 `3004`
- **后端**: Python Django Ninja + SQLite，端口 `8004`

## 快速启动

### 1. 后端

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_data
python manage.py runserver 8004
```

### 2. 前端

```bash
cd frontend
npm install
npm run dev
```

前端启动后访问 http://localhost:3004

## 端口配置

| 服务 | 端口 |
|------|------|
| 前端 Vite Dev Server | 3004 |
| 后端 Django API | 8004 |

CORS 白名单已配置 `http://localhost:3004` 和 `http://127.0.0.1:3004`。前端 Vite 代理 `/api` 请求到后端 8004 端口。

## SQLite Seed 数据

运行 `python manage.py seed_data` 后自动导入：

### 演示账号

| 用户名 | 姓名 | 角色 | 职责 |
|--------|------|------|------|
| dengjiyuan | 张登记 | 线索核查登记员 | 补正、重新提交 |
| shenhezhuguan | 李审核 | 线索核查审核主管 | 审核通过、驳回 |
| fuhefuzeren | 王复核 | 派出所复核负责人 | 复核归档、退回 |

### 四类演示数据

1. **群众举报线索** (XS-2026-001): 传销窝点举报，状态-待审核
2. **视频巡查线索** (XS-2026-002): 电动车电瓶被盗，状态-审核通过
3. **上级交办线索** (XS-2026-003): 物流违禁品，状态-补正中（补正入口演示）
4. **110接警线索** (XS-2026-004): 网络诈骗，状态-已同步

另有两条补充数据:
- XS-2026-005: 群众举报假冒商品，状态-已驳回（可重新提交演示）
- XS-2026-006: 110接警疑似制毒窝点，状态-待审核

### 补正入口

- 登记员角色可对待审核/已驳回的核查单执行"补正"操作
- 补正需填写备注说明
- 补正后状态变为"补正中"，填写完成后可"提交补正"回到"待审核"
- 已驳回的核查单可"重新提交"回到"待审核"

## 状态流转

```
待审核 ──[登记员补正]──→ 补正中 ──[提交补正]──→ 待审核
待审核 ──[主管审核通过]──→ 审核通过 ──[负责人复核]──→ 已同步
待审核 ──[主管驳回]──→ 已驳回 ──[登记员重新提交]──→ 待审核
审核通过 ──[负责人退回]──→ 待审核
```

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/clue/users | 用户列表 |
| GET | /api/clue/forms | 核查单列表（支持 role/status/batch_id 筛选） |
| GET | /api/clue/forms/{id} | 核查单详情 |
| POST | /api/clue/forms | 创建核查单 |
| POST | /api/clue/forms/batch-import | 批量导入 |
| POST | /api/clue/forms/transition | 单条状态流转 |
| POST | /api/clue/forms/batch-transition | 批量状态流转 |
| GET | /api/clue/forms/{id}/audit-trail | 单条审计轨迹 |
| GET | /api/clue/audit-trail | 全局审计轨迹（支持 batch_id/form_number 筛选） |
| GET | /api/clue/batch-results | 批量结果查询 |

## 批量操作说明

- 批量导入返回每条成功/失败详情，失败原因逐条展示
- 批量状态流转同样返回成功/失败明细，不只在总提示停住
- 所有批量操作自动生成批次号，可在审计轨迹和批量结果中查询
