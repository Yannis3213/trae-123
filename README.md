# 长租公寓 - 月底集中处理租金账单系统

从租金账单登记进入队列开始，长租公寓要盯住租金账单的证据链，围绕月底集中处理租金账单实现，让列表、详情和批量结果互相回写。

## 技术栈

- **前端**：SvelteKit（开发端口 3101）
- **后端**：Python + Litestar（监听端口 8101）
- **数据库**：SQLite（项目内本地文件 `backend/rent_bill.db`）

## 端口契约

| 组件 | 端口 | 配置文件 |
|------|------|---------|
| 后端 Litestar 监听 | **8101** | [backend/run.py](file:///Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-10/backend/run.py#L4) |
| 前端 Vite Dev 端口 | **3101** | [frontend/vite.config.ts](file:///Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-10/frontend/vite.config.ts#L5) |
| Vite 代理 → 后端 | **8101** | [frontend/vite.config.ts](file:///Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-10/frontend/vite.config.ts#L6-L24) |
| CORS 白名单 | **3101** | [backend/app.py](file:///Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-10/backend/app.py#L15-L20) |

前端所有 `/api` 请求通过 Vite 代理转发到后端 8101，CORS 白名单只允许来源端口 3101。

## 快速启动

### 1. 启动后端

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

后端启动后监听 `http://0.0.0.0:8101`，首次启动自动初始化 SQLite 数据库并填充演示数据。

可通过环境变量覆盖端口：`BACKEND_PORT=8101 python run.py`

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端启动后访问 `http://localhost:3101`。

## SQLite 初始化

数据库在后端首次启动时自动创建和初始化（`backend/rent_bill.db`），包含以下表：

- `rent_bills` - 租金账单主表
- `attachments` - 附件/证据
- `processing_records` - 处理流转记录
- `audit_notes` - 审计备注
- `demo_users` - 演示用户

如需重置数据，删除 `backend/rent_bill.db` 文件后重启后端即可。

## 演示账号

| 用户名 | 密码 | 角色 | 职责 |
|--------|------|------|------|
| zhangwei | demo123 | 租务专员 | 初始队列：待补正、已退回 |
| liuna | demo123 | 维修协调员 | 处理中段：处理中 |
| wangqiang | demo123 | 门店经理 | 最终意见：复核中 |

## 四类演示单据

| 单号 | 租户 | 类型 | 状态 | 到期 | 说明 |
|------|------|------|------|------|------|
| RB-2026-001 | 李明 | 租金 | 待补正 | 正常 | 缺缴费凭证和收据，正常流转入口 |
| RB-2026-002 | 赵芳 | 租金 | 处理中 | 逾期 | 缺收据，逾期催缴场景 |
| RB-2026-003 | 孙鹏 | 水电 | 复核中 | 临期 | 证据齐全，复核归档入口 |
| RB-2026-004 | 周洁 | 滞纳金 | 待补正 | 逾期 | 全部证据缺失，缺材料补正场景 |
| RB-2026-005 | 吴昊 | 租金 | 办结 | 正常 | 完整流转记录，正常办结参考 |
| RB-2026-006 | 陈瑶 | 租金 | 待补正 | 逾期 | 缴费核销补正，退回补正场景 |
| RB-2026-007 | 黄磊 | 其他 | 处理中 | 正常 | 缺收据，正常处理中 |
| RB-2026-008 | 郑婷 | 租金 | 已退回 | 临期 | 门店经理复核退回，状态冲突入口 |

## 异常入口

- **缺材料**：RB-2026-004 全部证据缺失，提交处理时被拦截
- **超时/逾期**：RB-2026-002、RB-2026-004、RB-2026-006 已逾期，可使用"逾期推进"
- **退回补正**：RB-2026-008 已退回，需租务专员重新补正
- **状态冲突**：切换角色后操作非本角色队列的账单会被拦截
- **版本冲突**：多人同时操作同一账单时，旧版本提交返回 409 冲突

## 业务流转

```
待补正 ──[租务专员]──→ 处理中 ──[维修协调员]──→ 复核中 ──[门店经理]──→ 办结
  ↑                      |                      |                     |
  └────────[退回补正]─────┘                      └──[退回/退回补正]────┘
  ↑                                                                    |
  └──────────────────────[退回]─────────────────────────────────────────┘
```

## 证据链闭环

每次操作自动回写到 SQLite 审计记录：
- **登记创建**：写入 ProcessingRecord（action=create）+ AuditNote（含单号和金额）
- **提交处理/核验/归档**：写入 ProcessingRecord（含状态流转）+ AuditNote（含流转摘要和备注）
- **上传附件**：自动更新证据链布尔字段 + 写入 Attachment + AuditNote（含文件名和证据类型）
- **逾期推进**：写入 ProcessingRecord + AuditNote（含超时原因）
- **批量处理**：成功项逐条写入 ProcessingRecord + AuditNote，失败项逐条返回原因
- **审计备注**：直接写入 AuditNote，更新 updated_at

列表、详情、批量结果三个维度互相回写同步：
- 处理操作后前端 detailBill 直接用返回的完整 RentBillOut 更新
- updateBillInList() 同步更新列表中的状态、版本、异常原因
- 批量处理结果中成功的项，若正在详情中则自动刷新详情

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/login | 登录 |
| GET | /api/users/me | 当前用户 |
| GET | /api/bills | 账单列表（支持 status/due_status/role_queue/keyword 筛选） |
| GET | /api/bills/stats | 统计数据 |
| GET | /api/bills/{id} | 账单详情（含附件、处理记录、审计备注） |
| POST | /api/bills | 新增账单（仅租务专员，自动记录处理记录和审计备注） |
| POST | /api/bills/{id}/process | 单条处理（含版本校验、角色校验、证据校验、处理人校验） |
| POST | /api/bills/batch-process | 批量处理（逐条返回成功/失败原因，成功项自动记录审计备注） |
| POST | /api/bills/{id}/attachments | 添加附件/证据（自动更新证据链字段，记录审计备注） |
| POST | /api/bills/{id}/audit-notes | 添加审计备注 |
| PUT | /api/bills/{id}/overdue-push | 逾期强制推进（记录处理记录和审计备注） |

所有接口（除 login）需要在请求头中携带 `X-Current-User` 和 `X-Current-Role`。

接口根地址：`http://127.0.0.1:8101`
