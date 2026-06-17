# 幼儿园-月底集中处理膳食确认单系统

按照幼儿园一线口径实现的膳食确认单管理系统，采用三级岗位权限分离机制，确保流程规范、权责清晰、安全可追溯。

## 系统架构

- **前端**: Fresh (Deno + Preact) - 端口: 3008
- **后端**: Python + Flask - 端口: 8008
- **数据库**: SQLite

## 三类岗位职责

| 岗位 | 用户名 | 职责 |
|------|--------|------|
| 膳食确认登记员 | `registrar` | 发起补正申请、提交补正材料 |
| 膳食确认审核主管 | `supervisor` | 办理膳食确认、标记异常、复查 |
| 幼儿园复核负责人 | `principal` | 复核确认、归档、查看统计 |

## 业务流程队列

```
班主任建单 → 保健老师推进 → 园长复核
```

## 页面标签

- **待确认** - 等待处理的正常单据
- **异常** - 有问题需要补正或复查的单据
- **已复查** - 已完成审核等待归档或已完成归档的单据

## 快速开始

### 1. 环境准备

```bash
# 后端依赖
cd backend
pip install -r requirements.txt

# 前端环境 (Deno 已预装)
deno --version
```

### 2. 数据库初始化 (SQLite Seed)

```bash
cd backend
python seed.py
```

这将创建包含以下内容的示例数据库：

#### 演示账号 (密码均为 `123456`)

| 用户名 | 密码 | 角色 | 姓名 |
|--------|------|------|------|
| `registrar` | `123456` | 膳食确认登记员 | 李登记 |
| `supervisor` | `123456` | 膳食确认审核主管 | 王审核 |
| `principal` | `123456` | 幼儿园复核负责人 | 张园长 |

#### 四类演示数据

**1. 待确认类 (可办理、可发起补正)**
- 小明（小班1班）：材料齐全，正常待办
- 小红（小班2班）：缺少家长反馈，临期（3天内）
- 小刚（中班1班）：缺少过敏校验，已逾期

**2. 异常类 (可复查、可补正)**
- 小丽（中班2班）：「待确认」队列，过敏校验不通过，已发起补正
- 小芳（大班2班）：「异常」队列，缺少家长反馈，临期
- 小军（小班1班）：「异常」队列，缺少餐食计划，已逾期

**3. 已复查类 (可归档)**
- 小强（大班1班）：「待确认」队列，补正后待审核
- 小燕（小班2班）：「已复查」队列，待归档
- 小龙（中班1班）：「已复查」队列，待归档

**4. 归档完成类 (历史记录)**
- 小凤（大班1班）：「已复查」队列，已完成归档

### 3. 启动后端服务

```bash
cd backend
python app.py
```

后端服务将在 `http://localhost:8008` 启动

### 4. 启动前端服务

```bash
cd frontend
deno task start
```

前端服务将在 `http://localhost:3008` 启动

### 5. 访问系统

打开浏览器访问 `http://localhost:3008`

## 补正入口说明

系统提供多个补正入口，确保补正流程顺畅：

### 入口1：列表页快速补正
1. 进入膳食确认单列表页
2. 找到需要补正的单据（队列标签为「待确认」）
3. 点击「发起补正」按钮
4. 填写补正原因并提交

### 入口2：详情页补正
1. 点击单据进入详情页
2. 在右侧「可执行操作」区域点击「发起补正」或「提交补正材料」
3. 弹出补正模态框，可补充修改：
   - 餐食计划（早餐、午餐、晚餐、点心）
   - 过敏校验（过敏史、过敏原、校验结果）
   - 家长反馈（反馈内容、满意度、特殊需求）
4. 提交后版本号自动递增，保留完整操作记录

### 入口3：批量处理结果页
1. 批量处理后进入结果页
2. 对"缺证据"类失败项，可直接点击「去补正」按钮
3. 自动跳转至对应单据详情页进行补正

## 核心功能说明

### 1. 权限校验机制

第一屏会详细解释为什么膳食确认单需要停在权限校验环节：
- 岗位职责明确，避免权责不清
- 数据安全隔离，敏感信息仅授权人员可见
- 流程可追溯，每一步操作都有明确的经办人记录
- 符合教育部门幼儿园膳食管理规范

### 2. 膳食确认单列表

- **标签分组**：待确认、异常、已复查
- **紧急程度分组**：已逾期、临期（3天内）、正常
- **刷新保留**：页面刷新后临期/逾期分组不丢失
- **批量操作**：支持批量办理、批量归档、批量发起补正

### 3. 膳食确认单详情

包含五个模块，每个模块都能回到详情页：
- **基本信息**：幼儿信息、状态、版本、紧急程度
- **餐食计划**：早/午/晚餐、点心、备注
- **过敏校验**：过敏史、过敏原、校验结果
- **家长反馈**：反馈内容、满意度、特殊需求
- **审计轨迹**：完整的操作记录时间线

### 4. 批量处理规则

批量处理**不会一错全吞**，成功项继续走流程，失败项按四类原因分类：

| 失败类型 | 说明 |
|---------|------|
| 📋 缺证据 | 缺少餐食计划、过敏校验或家长反馈等必要材料 |
| 🔒 越权 | 当前岗位没有权限执行此操作 |
| 🔄 旧版本 | 提交的版本与当前版本冲突，需要刷新后重试 |
| ⚠️ 状态冲突 | 当前单据状态不允许执行此操作 |

### 5. 数据一致性

页面刷新后，以下数据保持对齐：
- 膳食确认单列表
- 膳食确认单详情
- 统计数据
- 审计轨迹/操作记录

## CORS 配置

后端已配置 CORS 允许前端 `http://localhost:3008` 访问：

```python
CORS(app, resources={r"/api/*": {"origins": "http://localhost:3008"}}, supports_credentials=True)
```

前端 API 基础地址：
```typescript
export const API_BASE = 'http://localhost:8008/api';
```

## 端口配置

| 服务 | 端口 | 配置文件 |
|------|------|----------|
| 前端 Fresh | 3008 | `frontend/deno.json` |
| 后端 Flask | 8008 | `backend/app.py` |

## API 接口列表

### 认证相关
- `POST /api/auth/login` - 登录
- `POST /api/auth/logout` - 登出
- `GET /api/auth/me` - 获取当前用户信息
- `GET /api/auth/explanation` - 获取权限校验说明

### 膳食确认单相关
- `GET /api/confirmations?tab=pending|abnormal|reviewed` - 获取列表
- `GET /api/confirmations/:id` - 获取详情
- `POST /api/confirmations` - 创建
- `POST /api/confirmations/:id/request-correction` - 发起补正
- `POST /api/confirmations/:id/submit-correction` - 提交补正
- `POST /api/confirmations/:id/review` - 办理确认
- `POST /api/confirmations/:id/mark-abnormal` - 标记异常
- `POST /api/confirmations/:id/re-review` - 复查
- `POST /api/confirmations/:id/archive` - 归档
- `POST /api/confirmations/batch` - 批量处理

### 批量结果
- `GET /api/batch-results/:batchNo` - 获取批量处理结果

### 审计轨迹
- `GET /api/confirmations/:id/audit-logs` - 获取操作记录

### 统计
- `GET /api/statistics` - 获取统计数据

### 业务模块
- `GET /api/meal-plans/:id` - 获取餐食计划
- `GET /api/allergy-checks/:id` - 获取过敏校验
- `GET /api/parent-feedbacks/:id` - 获取家长反馈

## 项目结构

```
.
├── backend/                    # 后端 Flask 项目
│   ├── app.py                 # 主应用入口
│   ├── models.py              # 数据库模型
│   ├── auth.py                # 权限校验
│   ├── seed.py                # 数据库初始化脚本
│   ├── requirements.txt       # Python 依赖
│   └── instance/
│       └── kindergarten_meal.db  # SQLite 数据库
├── frontend/                   # 前端 Fresh 项目
│   ├── dev.ts                 # 开发入口
│   ├── main.ts                # 生产入口
│   ├── deno.json              # Deno 配置
│   ├── fresh.gen.ts           # Fresh 生成文件
│   ├── components/            # 通用组件
│   │   └── Layout.tsx         # 布局组件
│   ├── islands/               # 交互组件 (Islands)
│   │   ├── LoginForm.tsx      # 登录表单
│   │   ├── ConfirmationList.tsx    # 列表页
│   │   ├── ConfirmationDetail.tsx  # 详情页
│   │   ├── BatchResultView.tsx     # 批量结果页
│   │   └── CorrectionModal.tsx     # 补正模态框
│   ├── routes/                # 页面路由
│   │   ├── _app.tsx           # 应用外壳
│   │   ├── index.tsx          # 首页 (登录 + 权限说明)
│   │   ├── confirmations/
│   │   │   ├── index.tsx      # 列表页
│   │   │   └── [id].tsx       # 详情页
│   │   └── batch-results/
│   │       └── [batchNo].tsx  # 批量结果页
│   ├── utils/                 # 工具函数
│   │   ├── api.ts             # API 客户端
│   │   └── store.ts           # 状态管理
│   └── static/
│       └── styles.css         # 全局样式
└── README.md                  # 本文件
```

## 常见问题

### Q: 如何重置数据库？
A: 删除 `backend/instance/kindergarten_meal.db`，然后重新运行 `python seed.py`

### Q: 前端端口被占用？
A: 修改 `frontend/deno.json` 中的端口配置，同时修改后端 `backend/app.py` 中的 CORS 配置

### Q: 后端端口被占用？
A: 修改 `backend/app.py` 最后一行的端口配置，同时修改前端 `frontend/utils/api.ts` 中的 API_BASE

### Q: 临期/逾期的判断标准？
A: 截止日期在3天内为临期，超过截止日期为逾期

## 版本信息

- 系统版本: v1.0.0
- 前端端口: 3008
- 后端端口: 8008
- CORS 源: http://localhost:3008
- API 地址: http://localhost:8008/api
