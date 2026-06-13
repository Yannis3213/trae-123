# 职业技能学校 - 设备借用单处理工作台

实训设备驱动的「**职业技能学校-月底集中处理设备借用单系统**」处理工作台。不先画运营大盘，核心页面围绕 **实训设备 → 预约使用 → 损耗登记** 之间连续办理设备借用单。

- **技术栈**：前端 Next.js 14 App Router · 后端 Python Litestar 2.x · SQLite（项目内本地文件）
- **端口约定**（前后端及 CORS、README 启动命令共用同一组，**未写死其他端口**）：
  - 前端监听：`3106` → http://localhost:3106
  - 后端监听：`8106` → http://localhost:8106
  - CORS 白名单：`http://localhost:3106` / `http://127.0.0.1:3106` / `http://0.0.0.0:3106`
  - 前端通过 `/api/*` 反向代理到后端 `http://localhost:8106/api/*`

---

## 目录结构

```
.
├── backend/                    # Litestar 后端
│   ├── app/
│   │   ├── data/               # SQLite 文件自动生成目录（equipment_borrow.db）
│   │   ├── database.py         # 引擎、Session、Base
│   │   ├── models.py           # 用户 / 设备 / 借用单 / 附件 / 处理记录 / 审计备注 / 预约 / 损耗
│   │   ├── schemas.py          # Pydantic DTO
│   │   ├── auth.py             # JWT、密码哈希、角色校验
│   │   ├── services.py         # 流程编排：权限/状态/版本/证据/补正校验、审计拦截、批量、预警
│   │   ├── seed.py             # SQLite 初始化 & 演示数据 / 四类单据样例
│   │   ├── routers/api.py      # 路由（auth / orders / equipments / warning-queue / stats ...）
│   │   └── main.py             # create_app + CORS + 首次启动自动 seed
│   ├── requirements.txt
│   └── start.sh                # 一键启动：创建 venv / 装依赖 / uvicorn --port 8106
│
├── frontend/                   # Next.js 14 App Router 前端 (端口 3106)
│   ├── app/
│   │   ├── login/              # 登录 / 演示账号面板
│   │   ├── orders/             # 借用单工作台 / 详情 / 新建
│   │   ├── warning-queue/      # 到期预警队列（正常 / 临期 / 逾期 一眼分清）
│   │   ├── equipments/         # 实训设备库 → 一键发起借用
│   │   ├── stats/              # 流转统计（列表/详情/记录 一致性验证）
│   │   ├── dashboard-layout.tsx
│   │   ├── layout.tsx
│   │   ├── globals.css
│   │   └── page.tsx            # 重定向 /orders
│   ├── lib/                    # api.ts / auth.ts(zustand) / utils.ts
│   ├── types/index.ts
│   ├── tailwind.config.js / postcss.config.js / tsconfig.json
│   ├── next.config.js          # rewrites /api → localhost:8106（dev 端口 3106）
│   ├── package.json            # dev: "next dev -p 3106"
│   └── start.sh
│
└── README.md
```

---

## 快速启动（两条命令）

> 需本地装有 Python ≥3.10 和 Node.js ≥18。

```bash
# 终端 1：启动后端（端口 8106）
cd backend && chmod +x start.sh && ./start.sh

# 终端 2：启动前端（端口 3106）
cd frontend && chmod +x start.sh && ./start.sh
```

然后浏览器打开 **http://localhost:3106**，使用下方演示账号登录。

---

## SQLite 初始化说明

后端首次启动会在 `backend/app/data/equipment_borrow.db` 自动：

1. `Base.metadata.create_all()` 建表；
2. 检测 `users` 表为空则调用 `seed.seed_data(db)` **全量重建**（DROP + CREATE + 插入）；
3. 若数据库已存在用户则跳过，仅执行建表。

**需要重新生成演示数据**：删除 `backend/app/data/equipment_borrow.db` 再重启后端即可。

已建表：
| 表名 | 作用 | 反推责任的关键字段 |
| --- | --- | --- |
| `users` | 三类角色账号 | `role`(招生顾问/教务主管/校务负责人) |
| `equipments` | 实训设备库 | `available_quantity`、`location` |
| `borrow_orders` | 设备借用单 | `status`、`version`、`current_handler_id`、`rectification_reason`、`return_opinion`、`warning_level`、`is_overdue_pushed` |
| `attachments` | 证据附件 | `evidence_type`、`uploaded_by_id` |
| `processing_records` | **处理记录（反推责任核心）** | `operator_id`、`action`、`from_status`、`to_status`、`version`、`evidence_required/provided`、`rectification_checked`、`previous_result_checked` |
| `audit_notes` | **审计备注（异常拦截）** | `note_type`、`content`、`detail`(JSON)、`created_by` |
| `reservations` | 预约使用 | `reserve_start/end`、`actual_start/end` |
| `loss_records` | 损耗登记 | `loss_type`、`loss_level`、`estimated_value` |

---

## 演示账号（三类角色）

| 账号 | 密码 | 姓名 | 角色 | 能做什么 |
| --- | --- | --- | --- | --- |
| `zs01` | `zs123456` | 张招生 | 招生顾问 | 发起借用、补正重提（退回后）、撤销、查看「我的」单据 |
| `zs02` | `zs123456` | 李顾问 | 招生顾问 | 同上，用于多用户模拟责任归属 |
| `jw01` | `jw123456` | 王教务 | 教务主管 | 接单/退回/拒绝、确认取用、归还登记、批量推进、查看全部待处理 |
| `xw01` | `xw123456` | 赵校长 | 校务负责人 | 验收通过 / 验收退回补正、查看审计、查看待验收 |

> 登录页右侧与工作台侧栏均提供「快速角色切换」，便于验证同一单据在不同角色视角下的筛选、操作、权限差异。

---

## 核心办理流程（按责任链）

```
招生顾问发起 ──(待接单)──▶ 教务主管处理
                               ├─ 接单通过 ──(已接单)──▶ 确认取用 ──(使用中)──▶ 归还登记 ──(待验收)─┐
                               ├─ 退回补正 ──(已退回)──▶ 招生顾问补正重提 ──(待接单)── 循环         │
                               └─ 拒绝申请 ──(已拒绝)── 结束                                            │
                                                                                                        │
                                                                          校务负责人验收 ◀──(待验收)───┘
                                                                              ├─ 验收通过 ──(验收通过)── 结束
                                                                              └─ 验收退回 ──(已退回)── 补正
```

- **操作记录可反推责任**：每一步都写入 `processing_records`，含操作人、动作、前后状态、版本号、证据校验结果、补正校验结果、上一节点结果校验。
- **状态变更时**：`services.validate_process()` 会逐一检查：
  1. **角色匹配**（动作→允许角色）
  2. **状态匹配**（动作→起始状态）
  3. **版本号**（防止并发/旧版本提交）
  4. **当前处理人**（越权拦截）
  5. **必填证据**（evidence_urls / attachments 至少一项）
  6. **补正原因 / 退回意见**（退回类动作必填）
  7. **上一处理人结果**（确认前序记录状态与当前一致）
- **异常自动进入审计备注**（`audit_notes`）：版本冲突、越权、上一节点不一致、缺证据、补正不充分等都会被 JSON 化记录，便于追溯。

---

## 四类单据样例（SQLite seed 已预置）

试用时直接用下列 4 类单据即可覆盖场景：

| # | 样例单据 | 状态 | 预警 | 用途 |
| --- | --- | --- | --- | --- |
| ① | `24级新生PLC入门实训`（PLC 实训台 ×8） | **验收通过** | 正常 | **正常流转**：走完完整链路，包含损耗登记、多份证据 |
| ② | `23汽维班发动机拆装实训（材料待补）`（EA888 ×2） | **已退回** | 正常 | **缺材料**：退回意见+补正原因已填，切换 `zs02` 登录可在「待我处理→已退回」看到并执行补正重提 |
| ③ | `23数控班3D打印创新作品制作`、`22级高级焊工技能鉴定考前实训`、`逾期超7天-待批量推进` | **使用中 / 待验收 / 使用中** | **逾期** / **逾期** / **逾期** | **超时逾期**：逾期队列 >0；教务主管可「批量推进」获得逐条拦截结果 |
| ④ | `状态冲突测试单`、`汽车发动机台架（已退回）` | **待接单 / 已退回** | 正常 / 正常 | **退回补正 / 状态冲突**：旧版本号提交、非该角色操作、跨状态流转会被后端拦截进审计备注 |

---

## 试用要点（后端接口级校验会直接返回 400/401/403）

你可以直接打接口验证（curl / Postman / Python `requests`），带上 `Authorization: Bearer <登录返回的 token>`。

**登录**
```
POST http://localhost:8106/api/auth/login
Body: {"username":"jw01","password":"jw123456"}
```

**关键校验点（后端会挡住）**：

| 场景 | 后端响应 |
| --- | --- |
| 用招生顾问 token 对「待接单」执行 `accept`（应该教务主管做） | 400 角色不匹配 |
| 用教务主管 token 处理不属于自己发起/负责的单据（非待接单/已接单/使用中） | 400 越权操作 |
| `version` 字段 != 当前 DB 中 `borrow_orders.version`（旧版本/重复提交） | 400 版本冲突，提示请刷新重试 |
| 动作要求从「待接单」→ 但当前是「已接单」 | 400 状态冲突 |
| `accept` / `confirm_use` 等关键动作，但未传任何 evidence_urls / attachments | 400 缺少必要的证据材料 |
| `return_rectify` 但未传 `return_opinion` 或 `rectification_reason` | 400 退回必须填写退回意见/补正原因 |
| `resubmit` 但未传补正说明或零证据 | 400 补正重提必须填写补正原因并补充证据 |

**示例（Python `requests` 直接打接口）**：
```python
import requests, json

BASE = "http://localhost:8106"
# 登录
r = requests.post(f"{BASE}/api/auth/login", json={"username":"jw01","password":"jw123456"})
token = r.json()["access_token"]
H = {"Authorization": f"Bearer {token}"}

# 列表（按教务主管的「待我处理」筛选）
print(requests.get(f"{BASE}/api/orders", params={"scope":"todo"}, headers=H).json())

# 详情（含处理记录 / 审计备注）
print(requests.get(f"{BASE}/api/orders/1", headers=H).json())

# 办理（会校验版本、角色、状态、证据、补正原因、上一处理人结果）
r = requests.post(f"{BASE}/api/orders/1/process", headers=H, json={
  "action": "accept",
  "version": 1,
  "comment": "同意接单",
  "evidence_urls": ["https://demo.edu/recheck.pdf"]
})
print(r.status_code, r.json())
```

---

## 批量处理（逐条结果）

前端工作台勾选多条 → 上方出现「批量 xxx」按钮（仅当所选单据在当前角色下有**同一动作可执行**时才显示）。

后端逐条调用 `process_order`，即便是同一条请求，也**逐条写入审计 + 返回成功/失败原因**：

```json
[
  {"order_id": 2, "order_no": "EQB2025...", "success": true,  "message": "处理成功，当前状态：已接单"},
  {"order_id": 7, "order_no": "EQB2025...", "success": false, "message": "版本冲突：您提交的版本为v1，当前单据已更新至v2，请刷新后重试"}
]
```

---

## 到期预警队列

- 预警等级由 `services.calc_warning_level()` 按「预计归还时间 - 当前时间」实时计算：
  - 剩余 >2 天 → **正常**
  - 0 < 剩余 ≤2 天 → **临期**
  - <0 → **逾期**
- 每次列表 / 详情 / 统计接口访问前都会 `refresh_warning_levels()`，保证刷新后结果一致。
- **逾期批量推进**会逐条写入「逾期批量推进」审计备注（记录责任人、逾期天数、操作人），并返回每条的催办/拦截原因。

---

## 刷新一致性验证方法

1. 打开工作台（列表）→ 选某单据记下状态/预警；
2. 进入详情页 → 切到「处理记录」「审计备注」核对是否一致；
3. 切换角色 → 同一单据在不同角色的列表可见性 / 动作按钮是否变化；
4. 再打开「流转统计」→ 数字与列表筛选结果吻合；
5. 直接请求 `GET /api/orders/{id}` 与页面数据完全一致（单数据源 SQLite）。

---

## 启动端口总结（全部一致，没有写死其他端口）

| 组件 | 端口 | 位置 |
| --- | --- | --- |
| 前端 dev server | **3106** | `frontend/package.json` dev 脚本、`frontend/next.config.js` rewrites、`frontend/start.sh` |
| 后端 uvicorn | **8106** | `backend/app/main.py` `BACKEND_PORT`、`backend/start.sh`、健康检查 `/health` 返回 |
| CORS 白名单 | 仅放行 `:3106` 等 | `backend/app/main.py` `CORSConfig.allow_origins` |
| 前端反向代理 | `/api/*` → `localhost:8106` | `frontend/next.config.js` `rewrites()` |
| README 启动命令 | `start.sh`（3106 / 8106） | 本文件「快速启动」章节 |

Enjoy your 实训设备借用单办理 📋🛠️
