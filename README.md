# 街道办事处-批量导入后校验商户备案单系统

## 技术栈

- **前端**：Next.js 14 (App Router) + React 18 + TypeScript
- **后端**：Python 3.10+ + Flask 3 + SQLAlchemy + SQLite
- **数据库**：SQLite（项目内本地文件：`backend/merchant_filing.db`）

## 端口统一配置

| 服务 | 端口 | 配置位置 |
|------|------|----------|
| 前端 Next.js | **3008** | `frontend/package.json` (dev/start 脚本)、`frontend/next.config.js` |
| 后端 Flask | **8008** | `backend/config.py`、`backend/app.py` |
| CORS 白名单 | http://localhost:3008 | `backend/config.py` |
| 前端 API 代理 | /api/* → http://localhost:8008/api/* | `frontend/next.config.js` rewrites |

## 目录结构

```
trae-123-8/
├── backend/                    # Flask 后端
│   ├── app.py                  # 应用入口，监听 8008
│   ├── config.py               # 端口、CORS、数据库配置
│   ├── requirements.txt
│   ├── run_tests.py            # 接口全量测试脚本
│   ├── merchant_filing.db      # SQLite 数据库（首次启动后自动生成）
│   ├── models/                 # 数据模型
│   ├── blueprints/             # API 路由蓝图
│   ├── services/               # 业务服务
│   └── utils/                  # 工具函数、权限装饰器
└── frontend/                   # Next.js 前端
    ├── package.json            # dev 端口 3008
    ├── next.config.js          # API 代理重写到 8008
    ├── tsconfig.json
    ├── app/
    │   ├── layout.tsx          # 根布局
    │   ├── AppLayout.tsx       # 主布局（角色切换、侧边栏）
    │   ├── page.tsx            # 商户备案列表页
    │   ├── login/page.tsx      # 登录页
    │   ├── filing/[id]/page.tsx # 商户备案详情页
    │   ├── batch/page.tsx      # 批量导入与处理页
    │   └── audit/page.tsx      # 审计轨迹页
    ├── types/                  # TypeScript 类型
    ├── context/                # React Context（用户认证）
    └── lib/                    # API 请求封装
```

## 快速启动

### 1. 启动后端（端口 8008）

```bash
cd backend
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

后端启动后：
- 健康检查：http://localhost:8008/api/health
- 自动初始化 SQLite 数据库并写入 8 条示例商户备案单、3 个角色共 5 个测试账号、2 个导入批次
- 处理记录、审计备注、异常原因、附件等数据同步生成

### 2. 启动前端（端口 3008）

```bash
cd frontend
npm install
npm run dev
```

前端启动后：
- 访问 http://localhost:3008
- 首次访问会跳转到登录页

### 3. 运行后端测试脚本

```bash
cd backend
python run_tests.py
```

测试覆盖：认证、列表筛选、详情、角色越权、版本冲突、状态冲突、四种数据场景（正常流转/缺材料/超时逾期/退回补正）、批量导入（含重复/缺字段的部分成功）、批量处理部分成功、审计轨迹、SQLite 持久化一致性。

## 测试账号（默认密码均为 123456）

| 用户名 | 角色 | 说明 |
|--------|------|------|
| community1 | 社区专干 | 张社区（阳光社区），负责提交备案单 |
| community2 | 社区专干 | 李社区（和谐社区） |
| street1 | 街道科员 | 王街道（营商环境科），负责材料审核与现场核查 |
| street2 | 街道科员 | 赵街道（市场监管科） |
| leader1 | 分管领导 | 刘领导，负责最终确认签收 |

> 登录页可点击账号快速登录；系统顶部可一键切换角色体验不同岗位权限。

## 核心功能说明

### 工作区与流程

```
社区专干（提交） → 街道科员（材料审核） → 街道科员（现场核查） → 分管领导（确认签收）
      │                  │  ↓退回              │  ↓退回                │
      └──────────────────┘异常回传─────────────┘──────────────────────┘
                          （社区专干补正后可重新提交）
```

| 工作区 | 负责角色 | 关键动作 |
|--------|----------|----------|
| 商户备案 | 社区专干 | 创建、提交、重新提交 |
| 材料审核 | 街道科员 | 审核通过/退回（校验材料完整性） |
| 现场核查 | 街道科员 | 核查通过/退回（校验现场证据） |
| 确认签收 | 分管领导 | 最终签收，写入审计备注 |

### 状态定义

| 状态码 | 中文 |
|--------|------|
| `draft` | 草稿 |
| `pending_sign` | 待签收 |
| `reviewing` | 材料审核中 |
| `site_checking` | 现场核查中 |
| `exception_return` | 异常回传 |
| `sign_complete` | 签收完成 |

### 接口校验规则（后端强制，不靠前端隐藏按钮）

1. **角色校验**：所有操作根据 `X-User-Id` 读取用户角色，越权返回 `403 permission_denied` + 明确错误码
2. **当前处理人校验**：非当前处理人操作返回 `403 not_current_handler`
3. **状态机校验**：非法状态流转返回 `400 invalid_status_*`
4. **版本冲突校验**：提交 `version` 与数据库不一致返回 `409 version_conflict`
5. **材料/证据校验**：重新提交、审核通过、核查通过时必填材料/证据，缺少返回 `400 missing_materials / missing_evidence`
6. **退回必填写原因**：无原因返回 `400 missing_return_reason`
7. **重复数据校验**：统一社会信用代码重复返回 `409 duplicate_license`

### 批量功能

- **批量导入**：支持离线台账，逐条校验返回成功/失败原因（缺字段、重复、格式等错误码）
- **部分成功**：批次状态区分 processing / partial / completed / audited
- **失败重试**：可针对失败项（或全部失败）重试，记录重试次数
- **批量处理**：列表多选后执行批量审核/核查/签收/退回
- **批量审计**：分管领导对导入批次执行审计，写入审计备注

### 示例数据覆盖的四种场景

| 场景 | 示例商户 | 说明 |
|------|----------|------|
| 正常流转 | 顺达超市、诚信水果店 | 已走完签收完成全流程 |
| 缺材料 | 美美理发店 | 状态为异常回传，has_materials=false，有退回原因 |
| 超时逾期 | 幸福餐厅 | 材料审核时限已过期；和谐五金店 现场核查时限已过期 |
| 退回补正/状态冲突 | 安宁大药房 | 证据不足+状态冲突双异常标签，待补正后重新提交 |

## 数据模型持久化（SQLite）

- `merchant_filings`：商户备案单主表
- `attachments`：附件（备案材料/核查证据/其他）
- `processing_records`：全量处理记录（审计轨迹来源）
- `audit_notes`：审计备注
- `exception_reasons`：异常原因记录
- `import_batches`：导入批次
- `batch_item_results`：导入逐条结果（含错误码、错误原因、重试次数）
- `users`：系统用户（三种角色）

所有页面刷新后，列表、详情、统计、操作记录通过 API 读取同一 SQLite 数据库，保持一致。
