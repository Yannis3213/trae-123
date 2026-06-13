# 图书馆-月底集中处理图书采购单系统

一个基于角色分工的图书采购单流程管理系统，支持流通馆员、采编馆员、馆长按岗位分工处理采购单。

## 技术栈

- **前端**：Preact 10 + Vite 5
- **后端**：Python 3.9+ + FastAPI 0.104
- **数据库**：SQLite（项目内置，无需额外安装）
- **认证**：JWT + 角色权限控制
- **端口配置**：
  - 前端端口：`3105`
  - 后端端口：`8105`
  - API 地址：`http://localhost:8105/api`
  - 前端地址：`http://localhost:3105`

## 端口约定

> ⚠️ **重要**：本系统严格使用以下端口配置，所有组件已统一：
> - 前端 Vite 开发服务器：`3105`
> - 后端 FastAPI 服务：`8105`
> - CORS 白名单：仅允许 `http://localhost:3105` 跨域访问
> - 前端代理：`/api` 自动转发到 `http://localhost:8105`

## 快速开始

### 1. 后端启动

```bash
# 进入后端目录
cd backend

# 安装依赖（首次运行）
pip install -r requirements.txt

# 初始化数据库并填充演示数据（首次运行）
python seed.py

# 启动后端服务（端口 8105）
uvicorn main:app --host 0.0.0.0 --port 8105 --reload
```

### 2. 前端启动

```bash
# 进入前端目录
cd frontend

# 安装依赖（首次运行）
npm install

# 启动前端开发服务器（端口 3105）
npm run dev
```

### 3. 访问系统

打开浏览器访问：`http://localhost:3105`

## SQLite 初始化说明

系统使用 SQLite 作为嵌入式数据库，数据库文件为 `backend/library_purchase.db`。

### 初始化步骤

1. **自动建表**：启动后端服务时，SQLAlchemy 会自动创建所有数据表
2. **填充演示数据**：运行 `python seed.py` 会创建：
   - 5 个演示账号
   - 4 类演示采购单
   - 相关附件、处理记录、审计备注
3. **重置数据库**：删除 `library_purchase.db` 文件后重新运行 `seed.py` 即可

### 数据表结构

- `users` - 用户表（账号、角色、密码哈希）
- `purchase_orders` - 图书采购单主表
- `order_books` - 采购单图书明细表
- `attachments` - 附件表（凭证、验收单等）
- `handling_records` - 处理记录表（操作日志）
- `audit_notes` - 审计备注表
- `exception_records` - 异常原因记录表

## 演示账号

| 用户名 | 密码 | 角色 | 姓名 | 岗位说明 |
|--------|------|------|------|----------|
| `registrar` | `registrar123` | 图书采购登记员 | 张流通 | 发起采购单、补正材料 |
| `registrar2` | `registrar123` | 图书采购登记员 | 李流通 | 发起采购单、补正材料 |
| `reviewer` | `reviewer123` | 图书采购审核主管 | 王采编 | 审核采购单、到馆验收 |
| `reviewer2` | `reviewer123` | 图书采购审核主管 | 赵采编 | 审核采购单、到馆验收 |
| `director` | `director123` | 图书馆复核负责人 | 刘馆长 | 复核、上架确认、归档 |

## 四类演示单据

系统预置了 4 类典型采购单，覆盖不同测试场景：

### 1. 正常流转单（PO-2024-001）
- **状态**：已到馆（待上架确认）
- **说明**：已完成采购登记、审核通过、到馆验收，等待馆长上架确认
- **测试场景**：正常流程推进、上架确认操作、归档操作

### 2. 缺材料单（PO-2024-002）
- **状态**：退回补正（待登记员补正）
- **说明**：审核时发现缺少采购预算审批文件，已退回
- **测试场景**：退回补正流程、补正材料后重新提交、附件上传

### 3. 超时逾期单（PO-2024-003）
- **状态**：待接单（已逾期）
- **说明**：采购单发起后超过截止时间未处理
- **测试场景**：到期预警（逾期红色标记）、超时批量拦截、逾期责任归属

### 4. 状态冲突测试单（PO-2024-004）
- **状态**：验收通过（待上架）
- **说明**：用于测试并发修改、旧版本提交、状态冲突场景
- **测试场景**：乐观锁冲突、重复提交拦截、跨角色操作拦截

## 异常测试入口

### 前端测试入口
1. **登录页快速登录**：点击演示账号卡片可一键登录
2. **列表页批量操作**：选择多个采购单进行批量处理，观察逐条失败原因
3. **详情页操作**：
   - 使用错误角色尝试操作（如采编馆员点击归档）
   - 打开两个浏览器窗口修改同一订单，测试版本冲突
   - 验收/上架时不上传凭证，测试缺证据拦截

### API 直接测试
后端 API 文档：`http://localhost:8105/docs`

#### 越权测试
```bash
# 使用登记员 token 尝试审核（应返回 403）
curl -X POST "http://localhost:8105/api/orders/1/action" \
  -H "Authorization: Bearer <registrar-token>" \
  -H "Content-Type: application/json" \
  -d '{"action":"approve","version":1}'
```

#### 重复提交测试
```bash
# 连续两次提交相同操作（第二次应返回 409）
curl -X POST "http://localhost:8105/api/orders/1/action" \
  -H "Authorization: Bearer <reviewer-token>" \
  -H "Content-Type: application/json" \
  -d '{"action":"receive","version":2,"has_evidence":true}'
```

#### 旧版本提交测试
```bash
# 使用过期的 version 号（应返回 409 冲突）
curl -X POST "http://localhost:8105/api/orders/1/action" \
  -H "Authorization: Bearer <reviewer-token>" \
  -H "Content-Type: application/json" \
  -d '{"action":"receive","version":1,"has_evidence":true}'
```

#### 缺证据测试
```bash
# 验收操作不上传凭证（应返回 400）
curl -X POST "http://localhost:8105/api/orders/1/action" \
  -H "Authorization: Bearer <reviewer-token>" \
  -H "Content-Type: application/json" \
  -d '{"action":"receive","version":3,"has_evidence":false}'
```

## 业务流程

### 角色分工
```
图书采购登记员（流通馆员）
    ↓ 发起/补正
图书采购审核主管（采编馆员）
    ↓ 审核/到馆验收
图书馆复核负责人（馆长）
    ↓ 上架确认/复核归档
完成
```

### 状态流转
1. **待接单** → 登记员发起，等待审核主管接单
2. **已接单** → 审核主管已接单，正在审核
3. **审核通过** → 审核通过，等待到馆
4. **已到馆** → 图书已到馆，验收通过
5. **验收通过** → 验收合格，等待上架
6. **已上架** → 图书已上架，等待归档
7. **已归档** → 流程完成（终端状态）
8. **退回补正** → 审核不通过，需要登记员补正
9. **审核驳回** → 审核不通过，流程终止（终端状态）
10. **验收不通过** → 验收不合格，流程终止（终端状态）

## 核心功能

### 列表页
- 统计卡片：正常、临期（3天内）、逾期分组统计
- 筛选条件：待接单、已接单、验收通过等状态筛选
- 列表字段：责任人、优先级、截止时间、当前处理人、异常标签
- 批量选择：支持多选批量处理
- 到期预警：截止时间实时高亮（绿色正常、黄色临期、红色逾期）

### 详情页
- 两栏布局：左侧基本信息 + 图书清单，右侧处理记录 + 审计轨迹
- 附件管理：上传、下载凭证附件
- 处理操作：根据角色动态显示可用操作按钮
- 审计备注：展示完整操作历史，包含操作人、时间、状态变更
- 异常原因：退回或驳回时显示具体原因

### 批量处理
- 逐条校验权限、状态、版本
- 逐条返回成功/失败原因
- 失败结果包含：错误码、错误信息、所需角色、补救措施

## 穿透测试场景

| 测试场景 | 预期结果 |
|---------|---------|
| 正常流转 | 按岗位顺序推进，状态正确回写 |
| 缺材料 | 退回补正，补正后可重新提交 |
| 超时逾期 | 列表红色标记，批量推进被拦截 |
| 退回补正 | 状态回退到待补正，登记员可修改 |
| 状态冲突 | 返回 409，保留原值，提示刷新 |
| 越权操作 | 返回 403，提示无权限 |
| 重复提交 | 返回 409，提示已处理 |
| 旧版本提交 | 返回 409，提示版本过期 |
| 缺证据提交 | 返回 400，提示需要上传凭证 |

## 项目结构

```
trae-123-5/
├── backend/
│   ├── main.py              # FastAPI 主应用
│   ├── models.py            # SQLAlchemy 数据模型
│   ├── schemas.py           # Pydantic 验证模型
│   ├── database.py          # 数据库连接配置
│   ├── auth.py              # JWT 认证与权限
│   ├── workflow.py          # 工作流状态机
│   ├── seed.py              # 演示数据初始化
│   ├── requirements.txt     # Python 依赖
│   └── library_purchase.db  # SQLite 数据库（运行后生成）
├── frontend/
│   ├── src/
│   │   ├── main.jsx         # 应用入口
│   │   ├── App.jsx          # 路由配置
│   │   ├── api.js           # API 客户端
│   │   ├── utils.js         # 工具函数与常量
│   │   ├── styles.css       # 全局样式
│   │   ├── context/
│   │   │   └── auth.jsx     # 认证上下文
│   │   ├── components/
│   │   │   ├── Layout.jsx       # 布局组件
│   │   │   ├── ActionModal.jsx  # 操作弹窗
│   │   │   └── BatchModal.jsx   # 批量操作弹窗
│   │   └── pages/
│   │       ├── Login.jsx        # 登录页
│   │       ├── OrderList.jsx    # 采购单列表
│   │       ├── OrderDetail.jsx  # 采购单详情
│   │       └── CreateOrder.jsx  # 新建/编辑采购单
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
└── README.md
```

## 安全特性

1. **JWT 认证**：无状态身份验证，token 有效期 24 小时
2. **角色权限拦截**：后端中间件校验用户角色，防止越权
3. **乐观锁**：version 字段防止并发修改冲突
4. **操作留痕**：所有操作记录审计日志，包含操作人、时间、IP
5. **状态机校验**：严格的状态流转规则，防止跳流程
6. **凭证校验**：关键操作必须上传证据附件
7. **CORS 限制**：仅允许前端端口 3105 跨域访问

## 常见问题

**Q: 如何重置数据库？**
A: 删除 `backend/library_purchase.db`，然后重新运行 `python seed.py`

**Q: 后端启动失败，提示端口被占用？**
A: 确认 8105 端口未被占用，或修改 `main.py` 中 `BACKEND_PORT` 变量（不推荐）

**Q: 前端无法连接后端？**
A: 确认后端已启动在 8105 端口，检查 `vite.config.js` 代理配置

**Q: 密码哈希报错？**
A: 确认已安装 `bcrypt==4.0.1`，版本过高或过低都会导致兼容性问题
