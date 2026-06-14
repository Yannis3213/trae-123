# 餐饮连锁总部-批量导入后校验菜品上新单系统

## 项目简介

本系统是为餐饮连锁总部设计的菜品上新单校验系统，实现**门店店长发起 → 品控专员处理 → 营运经理确认**的三级审批流程。系统支持批量导入离线台账数据，具备完善的状态流转、版本控制、异常检测和权限控制机制。

## 技术栈

| 层级 | 技术选型 | 说明 |
|------|---------|------|
| 前端 | Astro 4 + React 18 | 静态渲染 + React Islands 交互式组件 |
| 前端状态 | Zustand | 轻量级状态管理 |
| UI组件 | Tailwind CSS + Lucide React | 现代化UI设计 |
| 后端 | Node.js + Express | RESTful API 服务 |
| 数据库 | SQLite (better-sqlite3) | 本地文件存储，无需额外服务 |
| 认证 | JWT (jsonwebtoken) | Bearer Token 认证 |
| 密码加密 | bcryptjs | 安全的密码哈希 |
| 语言 | TypeScript | 类型安全 |

## 端口配置

> **重要提示**：所有配置统一使用以下端口，请勿修改：
> - **前端端口**：`3009` (http://localhost:3009)
> - **后端端口**：`8009` (http://localhost:8009)
> - **CORS 白名单**：`http://localhost:3009`
> - **前端代理**：`/api` → `http://localhost:8009`

## 目录结构

```
trae-123-9/
├── frontend/                    # 前端项目
│   ├── src/
│   │   ├── components/          # React 组件
│   │   │   ├── Layout.tsx       # 布局组件
│   │   │   ├── LoginForm.tsx    # 登录表单
│   │   │   ├── Dashboard.tsx    # 仪表盘
│   │   │   ├── OrderList.tsx    # 订单列表
│   │   │   ├── OrderDetail.tsx  # 订单详情
│   │   │   ├── NewOrderForm.tsx # 新建表单
│   │   │   ├── ImportPage.tsx   # 批量导入
│   │   │   └── StatusBadge.tsx  # 状态标签
│   │   ├── pages/               # Astro 页面
│   │   │   ├── login.astro
│   │   │   ├── index.astro
│   │   │   ├── orders/
│   │   │   │   ├── index.astro
│   │   │   │   ├── [id].astro
│   │   │   │   └── new.astro
│   │   │   └── import.astro
│   │   ├── api/client.ts        # API 客户端
│   │   ├── store/authStore.ts   # 认证状态管理
│   │   ├── types/index.ts       # 类型定义
│   │   └── styles/globals.css   # 全局样式
│   ├── astro.config.mjs         # Astro 配置
│   └── package.json
├── backend/                     # 后端项目
│   ├── src/
│   │   ├── controllers/         # 控制器层
│   │   ├── services/            # 业务逻辑层
│   │   ├── repositories/        # 数据访问层
│   │   ├── middleware/          # 中间件
│   │   ├── routes/              # 路由定义
│   │   ├── db/                  # 数据库相关
│   │   │   ├── connection.ts    # 数据库连接
│   │   │   ├── init.ts          # 初始化脚本
│   │   │   └── seed.ts          # 种子数据
│   │   ├── config/index.ts      # 配置
│   │   ├── types/index.ts       # 类型定义
│   │   └── index.ts             # 服务入口
│   ├── data/                    # SQLite 数据文件目录
│   └── package.json
└── README.md
```

## 快速开始

### 1. 环境要求

- Node.js >= 18.x
- npm 或 yarn

### 2. 安装依赖

```bash
# 安装后端依赖
cd backend
npm install

# 安装前端依赖
cd ../frontend
npm install
```

### 3. SQLite 数据库初始化

数据库使用本地文件存储，无需安装额外的数据库服务。

```bash
cd backend

# 初始化数据库（创建表结构）
npm run init-db

# 插入演示数据
npm run seed
```

数据库文件位置：`backend/data/dish_verification.db`

### 4. 启动服务

#### 启动后端服务（端口 8009）

```bash
cd backend
npm run dev
```

后端服务将在 http://localhost:8009 启动

#### 启动前端服务（端口 3009）

```bash
cd frontend
npm run dev
```

前端服务将在 http://localhost:3009 启动

### 5. 访问系统

打开浏览器访问：http://localhost:3009

---

## 演示账号

所有演示账号的密码均为：**123456**

| 用户名 | 角色 | 姓名 | 门店 | 权限说明 |
|--------|------|------|------|---------|
| `manager01` | 门店店长 | 张伟 | 朝阳门店 | 创建、补正、提交单据 |
| `manager02` | 门店店长 | 李娜 | 海淀店 | 创建、补正、提交单据 |
| `qc01` | 品控专员 | 王芳 | - | 核验单据、退回补正 |
| `qc02` | 品控专员 | 刘强 | - | 核验单据、退回补正 |
| `ops01` | 营运经理 | 陈明 | - | 复核单据、最终归档 |

---

## 四类演示单据

系统初始化后自动创建 6 条演示单据，覆盖以下四种场景：

### 1. 正常流转单据

**单据号**：`DISH-2024-0006` - 健康轻食-藜麦沙拉

- **状态**：已归档 (ARCHIVED)
- **流转过程**：门店店长创建 → 品控专员核验通过 → 营运经理复核通过
- **特点**：完整的正常审批链路，包含处理记录和审计轨迹

**操作建议**：
- 使用任一账号查看详情，了解完整的处理记录时间线
- 查看附件、处理记录、审计备注

---

### 2. 缺材料单据

**单据号**：`DISH-2024-0003` - 儿童套餐-小熊饭团

- **状态**：已退回 (REJECTED)
- **版本**：v2
- **异常原因**：缺少营养成分检测报告
- **当前处理人**：门店店长 (李娜)

**操作建议**：
1. 登录 `manager02` / 123456
2. 查看详情，查看异常原因
3. 补充配方说明、成本价、售价等信息
4. 重新提交审核

---

### 3. 超时或逾期单据

**单据号**：`DISH-2024-0005` - 限时特惠-麻辣小龙虾

- **状态**：待核验 (PENDING_VERIFY)
- **优先级**：紧急 (URGENT)
- **截止时间**：已逾期（昨天）
- **异常原因**：单据已超过截止时间
- **当前处理人**：品控专员 (王芳)

**操作建议**：
1. 登录 `qc01` / 123456
2. 在列表中筛选"截止时间" = "已逾期"
3. 查看详情，注意红色的截止时间警告
4. 可选择核验通过或退回补正（需填写原因）

---

### 4. 退回补正或状态冲突单据

**单据号**：`DISH-2024-0002` - 招牌牛肉面升级

- **状态**：待提交 (PENDING_SUBMIT)
- **优先级**：紧急 (URGENT)
- **特点**：关键信息缺失（配方、价格等为空）
- **当前处理人**：门店店长 (张伟)

**操作建议**（模拟状态冲突）：
1. 登录 `manager01` / 123456
2. 打开详情页，在两个浏览器窗口同时打开
3. 在窗口A中修改菜品名称并保存
4. 在窗口B中尝试修改同一个字段，观察版本冲突提示
5. 补充完整信息后提交审核

---

## 异常样例

系统设计了完善的异常检测和拦截机制，以下是可测试的异常场景：

### 越权访问拦截

- **场景**：使用品控专员账号尝试新建单据
- **预期**：系统提示权限不足，不允许访问新建页面
- **技术实现**：前端路由检查 + 后端接口角色校验

### 重复提交拦截

- **场景**：对同一条单据连续点击两次"提交"按钮
- **预期**：第二次提交被拦截，提示"单据状态已变更，请刷新后重试"
- **技术实现**：乐观锁版本号校验

### 状态冲突检测

- **场景**：品控专员已将单据退回，但门店店长页面未刷新仍尝试提交
- **预期**：提交失败，提示状态冲突，页面自动刷新
- **技术实现**：处理前比较页面状态与后端记录

### 旧版本提交

- **场景**：两人同时编辑同一条单据，先保存的版本成功，后保存的版本被拦截
- **预期**：提示"版本已过期，请刷新页面获取最新数据"
- **技术实现**：`version` 字段乐观锁机制

### 缺证据请求

- **场景**：品控专员核验时，单据缺少必要的附件证据
- **预期**：核验不通过，记录异常原因，单据停留在原状态
- **技术实现**：证据校验中间件

### 批量导入冲突

- **场景**：导入的菜品名称与系统已有菜品重复
- **预期**：冲突数据不静默覆盖，导入结果明确标注，差异字段高亮显示
- **技术实现**：导入前查重，逐条处理，部分成功机制

---

## 业务流程

### 状态流转图

```
草稿 (DRAFT) → 待提交 (PENDING_SUBMIT) → 待核验 (PENDING_VERIFY) → 核验通过 (VERIFIED) → 待复核 (PENDING_REVIEW) → 已归档 (ARCHIVED)
                       ↓                         ↓                         ↓
                  待提交 (重新)              已退回 (REJECTED)          已退回 (REJECTED)
                       ↑                         ↑
                       └─────────────────────────┘
```

### 角色与操作

| 角色 | 可操作状态 | 权限 |
|------|-----------|------|
| 门店店长 | DRAFT, PENDING_SUBMIT, REJECTED | 创建、编辑、补正、提交 |
| 品控专员 | PENDING_VERIFY | 核验通过、退回补正 |
| 营运经理 | PENDING_REVIEW | 复核通过、退回补正 |

### 三个业务模块

1. **菜品上新单登记**（门店店长）
   - 新建菜品上新单
   - 三个业务区域：菜单上新、价格审批、门店发布
   - 保存草稿或直接提交

2. **过程核验**（品控专员）
   - 核验菜单上新信息（配方、图片）
   - 核验价格审批（成本价、售价、毛利率）
   - 核验门店发布（范围、日期）
   - 上传核验证据附件

3. **复核归档**（营运经理）
   - 最终复核所有信息
   - 确认后归档
   - 查看完整审计轨迹

---

## 核心功能

### 列表筛选

- **状态筛选**：草稿、待提交、待核验、已退回、待复核、已归档等
- **责任人筛选**：按当前处理人筛选
- **优先级筛选**：低、中、高、紧急
- **截止时间筛选**：已逾期、今日到期、本周到期
- **关键词搜索**：标题、菜品名称模糊搜索

### 批量处理

- 支持批量选择多条单据
- 支持批量操作：提交、核验、复核、退回
- 批量结果逐条显示成功/失败原因
- 失败数据可单独查看原因并重试

### 批量导入

- 支持从 Excel 复制粘贴数据
- 自动生成批次号
- 导入前数据预览和冲突检测
- 差异字段高亮对比
- 支持部分成功，失败数据可重试
- 导入后可查看批次详情

### 数据一致性保证

- 所有状态变更自动递增版本号
- 提交前校验版本号防止并发覆盖
- 状态变更自动记录处理记录
- 所有异常情况记录异常原因表
- 刷新后列表、详情、统计保持一致

---

## 数据库表结构

### 1. USER (用户表)

| 字段 | 类型 | 说明 |
|------|------|------|
| id | VARCHAR | 用户ID |
| username | VARCHAR | 用户名 |
| password | VARCHAR | 哈希密码 |
| role | VARCHAR | 角色：STORE_MANAGER / QC_SPECIALIST / OPERATIONS_MANAGER |
| name | VARCHAR | 姓名 |
| store | VARCHAR | 所属门店 |
| created_at | DATETIME | 创建时间 |

### 2. DISH_ORDER (菜品上新单表)

| 字段 | 类型 | 说明 |
|------|------|------|
| id | VARCHAR | 单据ID |
| order_no | VARCHAR | 单据编号 |
| title | VARCHAR | 标题 |
| status | VARCHAR | 状态 |
| priority | VARCHAR | 优先级 |
| creator_id | VARCHAR | 创建人ID |
| creator_name | VARCHAR | 创建人姓名 |
| current_handler_id | VARCHAR | 当前处理人ID |
| current_handler_name | VARCHAR | 当前处理人姓名 |
| deadline | DATETIME | 截止时间 |
| version | INTEGER | 版本号（乐观锁） |
| dish_name | VARCHAR | 菜品名称 |
| dish_category | VARCHAR | 菜品分类 |
| recipe | TEXT | 配方说明 |
| dish_image | VARCHAR | 菜品图片URL |
| cost_price | DECIMAL | 成本价 |
| sale_price | DECIMAL | 售价 |
| gross_margin | DECIMAL | 毛利率 |
| promotion_strategy | TEXT | 促销策略 |
| store_scope | TEXT | 发布门店范围 |
| launch_date | DATE | 上架日期 |
| sale_period | VARCHAR | 售卖周期 |
| import_batch_id | VARCHAR | 导入批次ID |
| created_at | DATETIME | 创建时间 |
| updated_at | DATETIME | 更新时间 |

### 3. ATTACHMENT (附件表)

| 字段 | 类型 | 说明 |
|------|------|------|
| id | VARCHAR | 附件ID |
| order_id | VARCHAR | 关联单据ID |
| file_name | VARCHAR | 文件名 |
| file_type | VARCHAR | 文件类型 |
| file_size | INTEGER | 文件大小 |
| file_path | VARCHAR | 文件路径 |
| evidence_type | VARCHAR | 证据类型：MENU / PRICE / STORE / OTHER |
| uploaded_by | VARCHAR | 上传人ID |
| uploaded_at | DATETIME | 上传时间 |

### 4. PROCESS_RECORD (处理记录表)

| 字段 | 类型 | 说明 |
|------|------|------|
| id | VARCHAR | 记录ID |
| order_id | VARCHAR | 关联单据ID |
| operator_id | VARCHAR | 操作人ID |
| operator_name | VARCHAR | 操作人姓名 |
| operator_role | VARCHAR | 操作人角色 |
| action | VARCHAR | 操作名称 |
| from_status | VARCHAR | 原状态 |
| to_status | VARCHAR | 目标状态 |
| remark | TEXT | 处理备注 |
| created_at | DATETIME | 操作时间 |

### 5. EXCEPTION_REASON (异常原因表)

| 字段 | 类型 | 说明 |
|------|------|------|
| id | VARCHAR | 异常ID |
| order_id | VARCHAR | 关联单据ID |
| type | VARCHAR | 异常类型 |
| message | TEXT | 异常详情 |
| operator_id | VARCHAR | 触发异常的操作人 |
| resolved | BOOLEAN | 是否已解决 |
| created_at | DATETIME | 创建时间 |

### 6. IMPORT_BATCH (导入批次表)

| 字段 | 类型 | 说明 |
|------|------|------|
| id | VARCHAR | 批次ID |
| batch_no | VARCHAR | 批次号 |
| source | VARCHAR | 数据来源 |
| total_count | INTEGER | 总条数 |
| success_count | INTEGER | 成功条数 |
| fail_count | INTEGER | 失败条数 |
| imported_by | VARCHAR | 导入人ID |
| conflict_details | TEXT | 冲突详情 |
| created_at | DATETIME | 导入时间 |

---

## API 接口说明

### 认证接口

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/auth/login` | 登录 | 公开 |
| GET | `/api/auth/me` | 获取当前用户信息 | 已认证 |

### 订单接口

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/orders` | 获取订单列表（支持筛选） | 已认证 |
| GET | `/api/orders/:id` | 获取订单详情（含记录、附件、异常） | 已认证 |
| POST | `/api/orders` | 创建新订单 | 门店店长 |
| PUT | `/api/orders/:id` | 更新订单 | 创建人（仅草稿/退回状态） |
| POST | `/api/orders/:id/submit` | 提交审核 | 门店店长 |
| POST | `/api/orders/:id/verify` | 核验通过 | 品控专员 |
| POST | `/api/orders/:id/review` | 复核通过 | 营运经理 |
| POST | `/api/orders/:id/reject` | 退回补正 | 品控/营运经理 |
| POST | `/api/orders/batch` | 批量处理 | 对应角色 |
| GET | `/api/orders/statistics` | 获取统计数据 | 已认证 |
| POST | `/api/orders/import` | 批量导入 | 门店店长/营运经理 |
| GET | `/api/orders/import/:batchId` | 获取导入批次详情 | 已认证 |

### 中间件校验

所有状态变更接口（submit/verify/review/reject）均经过以下中间件链：

1. **JWT 认证** - 验证 Token 有效性
2. **角色权限** - 验证用户角色是否有权执行操作
3. **版本校验** - 验证前端版本与后端版本一致（防止旧版本提交）
4. **处理人校验** - 验证当前用户是否为单据处理人
5. **状态校验** - 验证当前状态是否允许执行该操作

---

## 测试场景指南

### 场景 1：正常审批流程

**目标**：体验完整的三级审批流程

1. 登录 `manager01` / 123456
2. 点击「新建单据」，填写完整信息
3. 点击「提交审核」，状态变为「待核验」
4. 登出，登录 `qc01` / 123456
5. 找到刚创建的单据，点击「核验通过」，状态变为「待复核」
6. 登出，登录 `ops01` / 123456
7. 找到该单据，点击「复核通过」，状态变为「已归档」
8. 查看详情，确认处理记录时间线完整

### 场景 2：退回补正流程

**目标**：体验退回、补正、重新提交流程

1. 登录 `manager02` / 123456
2. 找到状态为「已退回」的单据 `DISH-2024-0003`
3. 查看详情，阅读退回原因和异常提示
4. 补充缺失的信息（配方、价格等）
5. 点击「重新提交」，状态变为「待核验」
6. 登出，登录 `qc01` / 123456
7. 核验通过，继续流程

### 场景 3：批量导入

**目标**：体验批量导入和冲突检测

1. 登录 `manager01` / 123456
2. 进入「批量导入」页面
3. 点击「加载示例」，自动填充4条测试数据
4. 生成批次号，点击「预览数据」
5. 观察数据校验结果（错误、警告、冲突）
6. 展开某一行查看详细信息和差异对比
7. 点击「确认导入」
8. 查看导入结果，确认成功/失败条数和原因

### 场景 4：批量处理

**目标**：体验批量处理和部分成功

1. 登录 `qc01` / 123456
2. 进入订单列表，筛选「待核验」状态
3. 勾选多条单据（建议选 3 条）
4. 点击「批量核验」按钮
5. 填写核验备注，确认批量操作
6. 查看批量处理结果弹窗
7. 注意逐条显示的成功/失败原因

### 场景 5：版本冲突测试

**目标**：体验乐观锁机制

1. 登录 `manager01` / 123456
2. 打开两个浏览器窗口，同时打开同一条草稿单据的详情页
3. 在窗口A中修改菜品名称，点击保存
4. 在窗口B中尝试修改同一个字段并保存
5. 观察窗口B的错误提示：「版本已过期，请刷新」
6. 刷新窗口B，确认数据已更新为窗口A的修改

### 场景 6：列表筛选

**目标**：体验多维度筛选功能

1. 登录任意账号
2. 进入订单列表
3. 尝试不同的筛选组合：
   - 状态筛选：选择「已退回」，查看需要补正的单据
   - 优先级筛选：选择「紧急」，查看高优先级单据
   - 截止时间：选择「已逾期」，查看超时单据
   - 关键词搜索：输入「沙拉」，搜索相关单据
4. 观察筛选结果和统计卡片的联动

### 场景 7：角色切换测试

**目标**：体验不同角色的权限差异

1. 登录 `manager01`（门店店长）
   - 确认可以看到「新建」按钮
   - 确认可以编辑草稿和退回状态的单据

2. 点击右上角角色下拉框，切换到 `qc01`（品控专员）
   - 确认看不到「新建」按钮
   - 确认只能对「待核验」状态的单据操作
   - 确认不能编辑单据字段

3. 切换到 `ops01`（营运经理）
   - 确认只能对「待复核」状态的单据操作
   - 确认可以看到「批量导入」入口

---

## 常见问题

### Q: 数据库文件在哪里？如何重置？

A: 数据库文件在 `backend/data/dish_verification.db`。如需重置，停止后端服务后删除该文件，重新执行 `npm run init-db` 和 `npm run seed`。

### Q: 端口被占用怎么办？

A: 请确保端口 3009 和 8009 没有被其他程序占用。可以使用以下命令检查：
```bash
# macOS / Linux
lsof -i :3009
lsof -i :8009

# Windows
netstat -ano | findstr :3009
```

### Q: 如何查看详细的 API 日志？

A: 后端服务启动后，所有 API 请求都会在控制台输出详细日志，包括请求方法、路径、状态码、用户信息和校验结果。

### Q: 可以修改演示数据吗？

A: 可以。修改 `backend/src/db/seed.ts` 文件后，删除数据库文件并重新执行 `npm run seed` 即可。

---

## 许可证

MIT License
