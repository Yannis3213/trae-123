# 软件外包项目组-批量导入后校验发布申请系统

## 系统概述

面向软件外包项目组的发布申请全流程管理系统，支持**批量导入离线台账 → 按岗位角色协作办理 → 全过程审计留痕 → 办结归档**的闭环管理。

---

## 技术栈

| 层级 | 技术选型 | 监听地址 |
|------|----------|----------|
| 前端 | **Angular 17 + Vite** | `http://localhost:3009` |
| 后端 | **Python 3.9+ FastAPI** | `http://localhost:8009` |
| 数据库 | **SQLite**（项目内本地文件 `backend/app.db`） | - |
| UI 组件库 | **ng-zorro-antd**（Ant Design for Angular） | - |

### 端口约定（全局统一，不写死其他端口）

- ✅ 前端 Vite 端口：**3009**
- ✅ 后端 uvicorn 端口：**8009**
- ✅ 前端 axios 请求地址：`http://localhost:8009/api`
- ✅ 后端 CORS 白名单：`http://localhost:3009`
- ✅ Vite 开发代理：`/api/*` → `http://localhost:8009`

---

## 快速启动

### 0. 环境检查

```bash
# 后端
python3 --version   # 需要 3.9+
pip3 --version

# 前端
node --version      # 需要 18+
npm --version
```

### 1. 启动后端（终端 1）

```bash
cd backend

# 1.1 安装依赖
pip3 install -r requirements.txt
# 如果速度慢，可使用国内镜像：
# pip3 install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple

# 1.2 初始化 SQLite 数据库 + 导入演示数据
python3 -c "from init_db import init_database; init_database()"
# 或者 bash run_init.sh

# 1.3 启动后端服务（监听 0.0.0.0:8009）
uvicorn app.main:app --host 0.0.0.0 --port 8009 --reload
```

启动成功后访问健康检查：
```bash
curl http://localhost:8009/health
# 返回 {"status":"healthy"}

# 查看 Swagger 文档
open http://localhost:8009/docs
```

### 2. 启动前端（终端 2）

```bash
cd frontend

# 2.1 安装依赖
npm install --legacy-peer-deps

# 2.2 启动 Vite 开发服务器（端口 3009）
npm run dev
```

启动成功后：
```bash
open http://localhost:3009
```

---

## SQLite 数据库说明

### 文件位置
```
backend/
├── app.db              ← SQLite 主数据库文件（初始化后生成）
├── init_db.py          ← 建表 + 演示数据脚本
├── run_init.sh         ← 一键初始化脚本
└── uploads/            ← 附件存储目录（初始化时自动创建）
    └── batch_import/   ← 批量导入文件缓存
```

### 重建数据库（重置演示数据）

```bash
cd backend
rm -f app.db && rm -rf uploads
python3 -c "from init_db import init_database; init_database()"
```

初始化完成后会打印各表数据统计，预期约 **110+ 条**演示数据。

---

## 演示账号（统一密码：`123456`）

| 用户名 | 姓名 | 角色编码 | 岗位说明 | 可见菜单 |
|--------|------|----------|----------|----------|
| `registrar01` | 发布登记员王芳 | `registrar` | 发起申请 / 补正 / 批量导入 | 全部菜单 |
| `auditor01` | 发布审核主管李强 | `auditor` | 办理 / 退回 / 批量审核 | 列表 / 批量处理 / 审计 / 导出 |
| `reviewer01` | 复核负责人赵明 | `reviewer` | 最终复核 / 办结归档 / 批量办结 | 列表 / 批量处理 / 审计 / 导出 |
| `pmassist01` | 项目助理陈静 | `pm_assistant` | 查看我的项目队列 / 待补正 | 列表（我的项目）/ 审计 / 导出 |
| `devlead01` | 开发负责人周伟 | `dev_lead` | 查看本人开发项目 / 复核中队列 | 列表（我的项目）/ 审计 / 导出 |
| `delivery01` | 交付经理孙磊 | `delivery_mgr` | 查看本人负责的交付项目 / 全状态查阅 | 列表（我的项目）/ 审计 / 导出 |

> 💡 登录页有 **6 个演示账号快捷登录按钮**，直接点击即可填入账号密码，免手输。
>
> 💡 主布局顶部支持**模拟角色切换**（方便一个用户测试多岗位流程），切换矩阵：
> - 登记员 ⇄ 项目助理
> - 审核主管 ⇄ 开发负责人
> - 复核负责人 ⇄ 交付经理

---

## 四类异常场景演示单据（内置 8 条）

### A 类 - 正常流转（建议：校验完整闭环）
| 编号 | 项目代码 | 状态 | 用途 |
|------|----------|------|------|
| **A1** | `REL-A1-20250115` | `复核中` | ✅ **材料齐全直接办结**：必填附件「测试报告/审批单/上线清单」全齐 → 用 `auditor01` 或 `reviewer01` 登录，进详情点「办理」→ 办结 |
| **A2** | `REL-A2-20250110` | `办结` | ✅ **完整样例参考**：版本发布 / 回滚预案 / 上线复盘 三模块数据最完整 → 查看详情的 5 个 Tab 结构 |

### B 类 - 缺材料异常（建议：校验必填附件拦截）
| 编号 | 项目代码 | 状态 | 用途 |
|------|----------|------|------|
| **B1** | `REL-B1-20250118` | `复核中` | ❗ **触发必填附件校验失败**：required 列表包含「测试报告」但实际没传 → 点「办理」会被后端拦截，返回「缺少必填附件: 测试报告」，失败原因写入审计日志 |
| **B2** | `REL-B2-20250116` | `待补正` | ❗ **已被退回等待补正**：最新处理记录 fail_reason = 「缺少回滚预案审批单，请补正后重新提交」→ 切 `registrar01`，进详情点「补正」，上传对应附件后重新提交 |

### C 类 - 超时或逾期（建议：校验超期检测）
| 编号 | 项目代码 | 状态 | 用途 |
|------|----------|------|------|
| **C1** | `REL-C1-20250105` | `复核中` | ⚠️ **审核超期 3 天**：`is_timeout=True`，截止日期 3 天前 → 列表截止时间列**红色高亮**，顶部仪表盘「超期数」+1 |
| **C2** | `REL-C2-20250112` | `待补正` | ⚠️ **补正超期**：`is_timeout=True`，截止日为昨天 → 列表红色，切 `registrar01` 可见「待我补正」队列中超期项 |

### D 类 - 退回补正或状态冲突（建议：校验乐观锁 / 冲突拦截）
| 编号 | 项目代码 | 状态 | 用途 |
|------|----------|------|------|
| **D1** | `REL-D1-20250114` | `复核中` | 🔄 **退回后重新提交流程**：处理记录完整闭环 `reviewing → pending_correction → reviewing` → 详情「办理流程」Tab 可见完整时间轴 |
| **D2** | `REL-D2-20250117` | `复核中` | 🔒 **乐观锁冲突演示**：DB 中 `import_version=5` → 用 Postman 直接调接口时传旧版本号会被拦截，返回「版本冲突，请刷新后重试」 |

---

## 核心业务规则

### 角色 × 状态流转矩阵

| 当前状态 | 允许操作角色 | 可流转到 | 操作名 |
|----------|-------------|----------|--------|
| `待补正` | **发布登记员** | `复核中` | 重新提交 / 补正提交 |
| `复核中` | **发布审核主管** / **复核负责人** | `办结` | 办理 / 复核通过 |
| `复核中` | **发布审核主管** / **复核负责人** | `待补正` | 退回补正 |
| `办结` | - | - | 终态，不可变更 |

### 后端 6 重强制校验（调接口也躲不过）

1. ✅ **角色权限校验**：只允许矩阵内的角色执行操作
2. ✅ **前置状态校验**：只允许矩阵内的状态流转路径
3. ✅ **处理人校验**：必须是 `current_handler_id` 指定的处理人（或角色有代收权限）
4. ✅ **必填附件校验**：`required_attachments` 每项必须有对应 `attachment_type` 的附件
5. ✅ **版本号校验**：请求体 `import_version` 必须 == DB 当前值（拦截旧版本 / 重复提交）
6. ✅ **防重复点击**：近 1 分钟内相同操作自动拦截

> 任何校验失败 → 返回 HTTP 400 + 明确中文原因 → 同时写入 **`audit_logs.fail_reason`** 和 **`process_records.fail_reason`**，禁止悄悄推进。

### 批量导入冲突拦截

| 冲突类型 | 判定规则 | 处理方式 |
|----------|----------|----------|
| **重复回填** | `apply_no` 已存在 | 标记失败，`conflict_type=duplicate` |
| **线上线下冲突** | 同一项目同日存在不同版本 | 标记失败，`conflict_type=conflict` |
| **覆盖请求** | 已存在且状态 ≠ 待补正的同单号 | 标记失败 + 拦截，`conflict_type=overwrite` |

支持**部分成功**，批次结束后 `diff_summary` 统计三类冲突数量。

---

## 主要功能模块

### 1. 列表页（按角色队列展示）
- 顶部 Tab：发布登记员（全部/我发起的/待我补正）、审核主管（待我处理/我已办理/全部）、项目助理（我的项目/待补正）等
- 筛选：申请单号、项目名称、外包单位、状态、优先级、是否超期、时间范围
- 超期截止日期**红色高亮**，状态彩色标签
- 操作列按角色+状态动态显示按钮
- 批量复选框 + 顶部批量操作栏

### 2. 详情页（5 个 Tab）
| Tab | 内容 |
|-----|------|
| **基本信息** | 基本字段 + 版本发布 / 回滚预案 / 上线复盘 三个核心模块分区展示 |
| **附件材料** | 按类型筛选附件列表 + 下载，缺失必填附件**红色感叹号** |
| **办理流程** | nz-timeline 时间轴，每条记录含操作人、前后状态、备注、失败原因 |
| **审计轨迹** | 完整操作记录：操作时间、操作人、动作类型、前后状态、失败原因、IP |
| **批量结果** | 导入批次明细 + 被批量处理的历史批次明细 |

### 3. 三个操作 Modal（带校验）
- **办理 Modal**：必填附件检查清单（已传✅ / 缺❌），可填备注
- **退回 Modal**：必填退回原因（*红），选择「退回补正 / 退回重填」
- **补正 Modal**：需补正的字段**高亮**，对应附件上传区

### 4. 批量导入（含离线台账）
- 支持 Excel / CSV 上传，`batch_no = IMP+YYYYMMDDHHMMSS`
- 结果展示：批次信息 + **差异摘要（nz-statistic 红色数字）** + 逐条表格（行号/单号/成功/失败原因/冲突类型）
- 离线台账 Tab：历史批次列表 + 查看明细 Modal

### 5. 批量处理
- 选择模式：按列表勾选 / 粘贴申请单号
- 操作类型：批量办理 / 批量退回补正 / 批量办结
- 逐条返回成功/失败原因，支持**失败重试**
- 历史批次 Tab + 详情

### 6. 导出
- 筛选条件同列表（只导出**当前筛选结果**）
- 文件名格式：`发布申请导出_YYYYMMDD_HHMMSS.xlsx`
- 第一行标注：`数据导出时间：2026-xx-xx xx:xx:xx`

---

## 直接调接口测试（校验后端独立安全）

```bash
# 1. 登录（支持 JSON 和 form-data 两种）
TOKEN=$(curl -s -X POST http://localhost:8009/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"auditor01","password":"123456"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['data']['access_token'])")

# 2. 尝试直接调接口（模拟越权）- 应该被拦截
curl -s -X POST http://localhost:8009/api/release-applications/1/change-status \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"to_status":"completed","remark":"越权测试","import_version":5}'
# → 返回 code=400，message="缺少必填附件: 测试报告"（B1 的话）或 "版本冲突"

# 3. 列表（按角色自动过滤）
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8009/api/release-applications?page=1&page_size=10&status=reviewing"
```

---

## 数据一致性验证（刷新后复查）

操作后建议按以下清单自查一致性：

1. ✅ 列表页状态 == 详情页头部状态标签
2. ✅ 办理流程时间轴最后一条 == 当前状态
3. ✅ 审计轨迹对应行有记录（成功 / 失败都有）
4. ✅ 顶部仪表盘统计数 == 列表各 Tab 计数
5. ✅ 操作人姓名 == 当前登录用户（不可伪造）
6. ✅ 超期标志：`deadline < today && status != completed → is_timeout=True`

---

## 目录结构

```
trae-123-9/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                 ← FastAPI 入口（端口 8009，CORS 白名单）
│   │   ├── database.py             ← SQLite 引擎配置
│   │   ├── models.py               ← 9 张数据表 ORM 模型
│   │   ├── schemas.py              ← Pydantic 请求/响应模型
│   │   ├── auth.py                 ← JWT + bcrypt 密码
│   │   ├── dependencies.py         ← DB Session + 当前用户 + 角色装饰器
│   │   ├── core/
│   │   │   └── response.py         ← 统一 {code,message,data} 响应
│   │   └── routers/                ← 8 个路由模块，28 个 API
│   │       ├── auth.py             ← 登录 / 角色切换
│   │       ├── release_applications.py ← CRUD + 状态流转（核心 6 重校验）
│   │       ├── attachments.py      ← 上传 / 下载
│   │       ├── batch_import.py     ← 批量导入 + 冲突拦截
│   │       ├── batch_process.py    ← 批量处理 + 失败重试
│   │       ├── audit_logs.py       ← 审计轨迹
│   │       ├── export.py           ← xlsx 导出 + 时间标注
│   │       └── statistics.py       ← 仪表盘统计
│   ├── init_db.py                  ← 建表 + 8 条 4 类演示数据
│   ├── run_init.sh                 ← 一键初始化
│   ├── requirements.txt
│   └── app.db                      ← SQLite 文件（初始化后生成）
│
├── frontend/
│   ├── package.json                ← 脚本：dev/build/preview（端口 3009）
│   ├── vite.config.ts              ← 端口 3009 + /api 代理到 8009
│   ├── tsconfig.json
│   ├── index.html
│   └── src/
│       ├── main.ts
│       ├── environments/           ← apiUrl = http://localhost:8009/api
│       └── app/
│           ├── app.module.ts       ← 路由 + 守卫 + 中文国际化
│           ├── app.component.ts
│           ├── models/             ← TS 模型（与后端严格对齐的枚举/接口）
│           ├── services/           ← 6 个 API 服务（snake↔camel 自动转换）
│           ├── guards/             ← AuthGuard + RoleGuard
│           ├── layout/             ← 主布局（侧边栏按角色动态菜单）
│           └── pages/
│               ├── login/          ← 登录 + 快捷演示账号按钮
│               ├── dashboard/      ← 5 张统计卡 + 3 个角色队列
│               ├── application/    ← 列表 / 详情（5Tab）/ 新建 / 补正
│               ├── batch/          ← 批量导入 + 批量处理
│               ├── audit/          ← 审计查询 + 新旧值对比
│               └── export/         ← 筛选 + 预览 + 导出
│
├── README.md                       ← 本文档
└── .gitignore
```

---

## 常见问题

### Q: 前端提示 CORS 错误？
A: 检查 3 处：① 后端是否运行在 8009 端口；② `backend/app/main.py` 的 `CORS_ORIGINS` 是否包含 `http://localhost:3009`；③ 前端请求地址是否用了正确端口。

### Q: 登录报「用户名或密码错误」？
A: 确认已执行 **`python3 init_db.py`**（用户表初始为空），统一密码 `123456`。

### Q: 「办理」按钮灰掉 / 看不到？
A: 检查角色 × 状态矩阵：只有 `复核中` 状态 + `auditor/reviewer` 角色才能看到办理按钮。

### Q: 点击「办理」返回「缺少必填附件」？
A: 进入详情 → 附件材料 Tab，红色感叹号标记的就是缺失项，补正后上传对应类型附件即可。

### Q: 数据库怎么重置？
A: `cd backend && rm -f app.db && python3 -c "from init_db import init_database; init_database()"`
