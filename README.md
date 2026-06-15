# 产业园物业-批量导入后校验能耗账单系统

## 项目概述

以园区经理复核视角反推页面结构，围绕能耗账单管理的全流程系统，支持批量导入、队列分派、状态流转、审计追踪等核心功能。

## 技术栈

- **前端**: SolidStart (SolidJS) + TypeScript + Tailwind CSS
- **后端**: Python 3.10+ + Litestar 2.12 + SQLAlchemy 2.0 + Pydantic 2.6
- **数据库**: SQLite 本地持久化
- **认证**: JWT + Passlib

## 端口说明

⚠️ **端口统一约定**：所有配置文件已统一使用以下端口，请勿修改

- **前端端口**: 3008
- **后端端口**: 8008
- **CORS 白名单**: http://localhost:3008, http://127.0.0.1:3008
- **前端 API 地址**: http://localhost:8008/api

## 目录结构

```
trae-123-8/
├── backend/                    # 后端 Litestar 项目
│   ├── app/
│   │   ├── api/                # API 路由层
│   │   ├── core/               # 核心配置、常量、状态机、安全
│   │   ├── models/             # SQLAlchemy 数据模型
│   │   ├── schemas/            # Pydantic 数据校验模型
│   │   ├── services/           # 业务服务层
│   │   ├── db/                 # 数据库初始化
│   │   └── main.py             # 应用入口
│   ├── data/                   # SQLite 数据文件目录
│   ├── pyproject.toml
│   └── requirements.txt
├── frontend/                   # 前端 SolidStart 项目
│   ├── src/
│   │   ├── routes/             # 页面路由
│   │   ├── lib/                # API 客户端、类型定义
│   │   └── store/              # 状态管理
│   ├── package.json
│   └── vite.config.ts
└── README.md
```

## 快速开始

### 1. 环境准备

- Python 3.10+
- Node.js 18+
- pnpm 或 npm

### 2. 数据库初始化

进入后端目录，执行初始化脚本创建表结构和演示数据：

```bash
cd backend

# 使用 poetry
poetry install
poetry run init-db

# 或使用 pip
pip install -r requirements.txt
python -m app.db.init
```

初始化完成后，SQLite 数据库文件位于 `backend/data/energy_bills.db`。

### 3. 启动后端服务

```bash
cd backend

# 使用 poetry
poetry run start

# 或使用 python
python -m uvicorn app.main:app --host 0.0.0.0 --port 8008
```

后端服务将在 http://localhost:8008 启动，OpenAPI 文档地址：
- Swagger UI: http://localhost:8008/schema
- Redoc: http://localhost:8008/redoc

### 4. 启动前端服务

```bash
cd frontend

# 安装依赖
npm install
# 或
pnpm install

# 启动开发服务器
npm run dev
# 或
pnpm dev
```

前端服务将在 http://localhost:3008 启动。

## 演示账号

所有演示账号密码统一为：**123456**

| 用户名 | 姓名 | 角色 | 职责说明 |
|--------|------|------|----------|
| kefu | 李客服 | 企业客服 | 负责初始队列：待分派、已分派、处理中 |
| kefu2 | 赵客服 | 企业客服 | 负责初始队列：待分派、已分派、处理中 |
| gongcheng | 王工程 | 工程主管 | 负责中段处理：已转办、处理中、缺材料 |
| yuanqu | 张经理 | 园区经理 | 负责最终意见：已复核、已回访、已逾期 |

## 四类演示单据

系统初始化时会创建 8 条能耗账单，覆盖四类典型业务场景：

### 第一类：正常流转单据（2 条）
- **电费账单（NF-2025-001）**：状态 `pending_assign`（待分派）- 企业客服可正常分派
- **水费账单（SF-2025-002）**：状态 `in_process`（处理中）- 工程主管处理中

### 第二类：缺材料单据（2 条）
- **电费账单（NF-2025-003）**：状态 `materials_missing`（缺材料）- 缺失抄表照片
- **燃气账单（RF-2025-004）**：状态 `materials_missing`（缺材料）- 缺失缴费凭证

### 第三类：超时或逾期单据（2 条）
- **电费账单（NF-2025-005）**：状态 `overdue`（已逾期）- 截止时间已过 3 天
- **水费账单（SF-2025-006）**：状态 `reviewed`（已复核）- 即将逾期，截止时间在 1 天后

### 第四类：退回补正或状态冲突单据（2 条）
- **电费账单（NF-2025-007）**：状态 `returned`（已退回）- 需要补正后重新处理
- **燃气账单（RF-2025-008）**：状态 `transferred`（已转办）- 工程主管处理中，可测试状态冲突

## 异常入口说明

系统提供以下异常场景测试入口：

### 1. 越权访问测试
- 登录企业客服账号，尝试操作 `transferred`（已转办）状态的单据
- 预期：返回 403 错误，提示"无权限操作此状态的单据"

### 2. 重复提交测试
- 快速连续点击同一单据的"提交处理"按钮
- 预期：第二次请求返回 409 错误，提示"单据已被处理，请刷新后重试"

### 3. 状态冲突测试
- 两个浏览器分别登录不同账号，同时打开同一条单据
- A 账号先提交处理，B 账号后提交
- 预期：B 账号返回 409 错误，提示"单据状态已变更，请刷新后重试"

### 4. 旧版本提交测试
- 修改前端代码，将提交的 version 参数减 1
- 预期：返回 409 错误，提示"版本冲突，请刷新后重试"

### 5. 缺证据请求测试
- 提交处理时，不填写必填证据字段（如转办说明、抄表照片等）
- 预期：返回 400 错误，提示"缺少必填证据字段：xxx"

### 6. 导入冲突测试
- 准备与已有账单编号相同的 Excel 文件
- 上传导入，预期：系统检测到冲突，记录离线台账，标记冲突状态

## 核心功能模块

### 1. 能耗抄表模块
- 管理电表、水表、燃气表等抄表数据
- 支持抄表照片上传、现场核实记录
- 抄表数据异常自动标记

### 2. 账单生成模块
- 根据抄表数据自动计算费用
- 支持阶梯电价、违约金计算
- 账单生成后自动进入待分派队列

### 3. 缴费核销模块
- 管理缴费凭证、核销记录
- 支持部分缴费、分期缴费
- 核销完成后自动进入回访流程

## 安全拦截机制

后端实现多层安全拦截，确保数据安全和流程合规：

1. **角色权限拦截**：根据用户角色判断是否有权操作
2. **状态转移拦截**：根据状态机判断状态变更是否合法
3. **处理人拦截**：验证当前处理人是否为单据的当前经办人
4. **版本号拦截**：乐观锁机制，防止并发冲突
5. **必填证据拦截**：验证处理所需的证据材料是否齐全

## 数据持久化

SQLite 数据库持久化以下数据：

- **能耗账单主表**：账单基本信息、状态、版本号、抄表数据、费用信息
- **附件表**：抄表照片、缴费凭证等文件
- **处理记录表**：每次处理的详细记录、意见、证据
- **审计日志表**：所有状态变更的操作人、前后状态、失败原因
- **导入批次表**：批量导入的批次信息、导入人、导入时间
- **离线台账表**：导入冲突、差异记录、线上线下对比

## 穿透测试建议

### 测试场景 1：正常流转
```
kefu 登录 → 待分派列表 → 分派给自己 → 转办给工程主管
→ gongcheng 登录 → 已转办列表 → 上传抄表照片 → 提交复核
→ yuanqu 登录 → 已复核列表 → 确认缴费核销 → 完成回访归档
```

### 测试场景 2：缺材料
```
gongcheng 登录 → 缺材料列表 → 查看详情 → 标记缺材料
→ kefu 登录 → 收到通知 → 补充材料 → 重新转办
```

### 测试场景 3：超时或逾期
```
yuanqu 登录 → 已逾期列表 → 查看详情 → 查看逾期原因
→ 退回补正 或 特殊审批 → 继续流程
```

### 测试场景 4：退回补正或状态冲突
```
yuanqu 登录 → 已复核列表 → 发现问题 → 退回补正
→ gongcheng 登录 → 已退回列表 → 修改处理意见 → 重新提交
→ 测试状态冲突：两个账号同时操作同一条单据
```

## API 接口说明

核心接口路径前缀：`/api`

### 认证接口
- `POST /auth/login` - 用户登录
- `GET /auth/me` - 获取当前用户信息

### 账单接口
- `GET /bills` - 账单列表（支持筛选、分页）
- `GET /bills/{id}` - 账单详情
- `POST /bills/{id}/process` - 处理账单
- `POST /bills/batch-process` - 批量处理
- `POST /bills/{id}/retry` - 重试失败项

### 审计接口
- `GET /audit/logs` - 审计日志列表
- `GET /audit/bills/{id}/trail` - 单条账单审计轨迹
- `GET /audit/bills/{id}/records` - 单条账单处理记录

### 导入接口
- `POST /import/upload` - 批量导入 Excel
- `GET /import/batches` - 导入批次列表
- `GET /import/ledger` - 离线台账列表

### 导出接口
- `POST /export/bills` - 导出当前筛选结果（标注数据时间）
- `GET /export/download/{file_id}` - 下载导出文件
- `POST /export/audit` - 导出审计日志

### 队列接口
- `GET /queue/my` - 我的队列（按角色拆分）
- `GET /queue/stats` - 队列统计

## 开发说明

### 状态枚举（小写下划线格式）
```
pending_assign    待分派
assigned          已分派
in_process        处理中
transferred       已转办
materials_missing 缺材料
overdue           已逾期
returned          已退回
rectified         已补正
reviewed          已复核
paid              已缴费
visited           已回访
approved          已通过
rejected          已驳回
cancelled         已取消
```

### 提交处理必填字段
- `target_status` - 目标状态
- `responsible_person` - 责任人
- `deadline` - 截止时间
- `processing_opinion` - 处理意见
- `audit_remark` - 审计备注
- `evidence` - 证据字段（根据目标状态动态要求）

## 常见问题

### Q: 前端启动后无法连接后端？
A: 检查后端是否已启动（端口 8008），确认前端 API 地址配置正确。

### Q: 数据库文件在哪里？
A: SQLite 数据库文件位于 `backend/data/energy_bills.db`，删除后重新执行初始化脚本即可重置。

### Q: 如何重置演示数据？
A: 删除 `backend/data/energy_bills.db` 文件，然后执行 `poetry run init-db` 重新初始化。

### Q: 批量导入支持什么格式？
A: 支持 .xlsx 和 .xls 格式，模板可在导入页面下载。

## License

MIT
