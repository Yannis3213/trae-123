# 🏦 银行网点 - 资料年检单系统

> SolidStart 前端 + Rust Actix Web 后端 + SQLite 本地数据库

## 一、端口约定（全局统一）

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端（SolidStart / Vite） | **3101** | 用户访问地址：`http://localhost:3101` |
| 后端（Rust Actix Web）   | **8101** | API 基础地址：`http://localhost:8101/api` |
| CORS 白名单              | `http://localhost:3101` | 后端允许前端跨域访问 |

> ⚠️ **所有端口统一配置，不写死其他端口**。
> - 后端监听端口：`backend/.env` 的 `BACKEND_PORT=8101`
> - 前端服务端口：`frontend/app.config.ts` 中 `server.port = 3101` 和 `vite.server.port = 3101`
> - 前端 API 代理：`frontend/app.config.ts` 中代理 `/api` → `http://localhost:8101`
> - 后端 CORS：读取 `FRONTEND_URL=http://localhost:3101`

---

## 二、快速启动

### 2.1 启动后端

```bash
cd backend
# 首次运行会自动：
# ① 在 backend/data.db 创建 SQLite 数据库
# ② 执行建表 SQL（migrations.sql）
# ③ 插入演示账号和四类演示单据
cargo run
```

后端启动成功后会输出：
```
监听地址: http://localhost:8101
```

### 2.2 启动前端（新开终端）

```bash
cd frontend
npm install   # 首次安装依赖
npm run dev   # 启动开发服务器
```

前端启动成功后访问：`http://localhost:3101`

---

## 三、SQLite 数据库说明

- **数据库文件**：`backend/data.db`（首次启动自动生成）
- **建表脚本**：`backend/src/db/migrations.sql`（自动执行，幂等）
- **主要表结构**：

| 表名 | 说明 |
|------|------|
| `users` | 用户账号（3 种角色：客户经理、运营主管、支行行长） |
| `document_inspections` | 资料年检单（主表，含状态机、版本号、逾期、缺料等字段） |
| `attachments` | 附件/证据（对公资料、年检提醒、补正归档等分类） |
| `audit_logs` | 审计日志 / 处理记录（全部操作留痕） |
| `offline_ledgers` | 离线台账（含批次号、来源、差异、防止重复回填） |
| `batch_imports` | 批量导入汇总 |

---

## 四、演示账号

> 默认密码均为：**`123456`**

| 用户名 | 角色 | 姓名 | 职责 |
|--------|------|------|------|
| `kehujingli` | 客户经理 | 李明 | **建单**、补录材料、处理退回补正 |
| `yunyingzhuguan` | 运营主管 | 王芳 | **推进**年检、标记异常、标记补录、校验资料 |
| `zhihanghangzhang` | 支行行长 | 张伟 | **复核**、复查、退回补正 |

---

## 五、四类演示单据（初始化自动生成）

### 1. 正常流转（单据号：`NJ20240101000001`）
- **客户**：北京星辰科技有限公司
- **状态**：待确认 → 待复核 → 已复查
- **说明**：资料齐全、可正常推进，作为全流程演示
- **已附证据**：营业执照扫描件_2024.pdf（对公资料）

### 2. 缺材料（单据号：`NJ20240102000002`）
- **客户**：上海云端网络科技有限公司
- **状态**：异常（由运营主管标记）
- **异常原因**：缺少法人身份证正反面、公章印模
- **缺材料清单**：法人身份证正反面,公章印模,开户许可证
- **下一步动作**：退回客户经理补录材料
- **说明**：需要客户经理在详情页「补录提交」后才能继续

### 3. 超时/逾期（单据号：`NJ20231215000003`）
- **客户**：广州恒源贸易有限公司
- **状态**：待确认（`overdue_flag=1` 显示「逾期」标签）
- **异常原因**：年检已逾期 60 天，请客户尽快办理
- **已附证据**：年检逾期提醒通知书.pdf（年检提醒）
- **说明**：逾期单据继续留在待处理列表，不会自动关闭

### 4. 退回补正 / 状态冲突（单据号：`NJ20240105000004`）
- **客户**：深圳启航实业有限公司
- **状态**：待补录（版本号 v3，已流转多轮）
- **异常原因**：支行行长退回，线上线下信息不一致需补正
- **离线台账差异**：章程版本号线上为 v2，线下为 v3；股权结构不一致
- **已附证据**：退回补正意见书.pdf（补正归档）、旧版章程.pdf（对公资料）
- **处理轨迹**：客户经理建单 → 运营主管推进至复核 → 支行行长退回待补录
- **说明**：演示状态冲突、线上线下差异、多版本流转

---

## 六、核心功能

### 6.1 工作台（首页）
- **第一屏**：资料年检单队列为主
  - 顶部统计卡片（待确认/异常/已复查/逾期/缺材料）
  - 标签页只出现：**「待确认」「异常」「已复查」**
  - 列表支持：搜索、分页、多选、批量处理
- **侧边摘要**（点击可进入对应筛选）：
  - 📄 对公资料（证据摘要）
  - ⏰ 年检提醒（证据摘要）
  - 📋 补正归档（证据摘要）

### 6.2 列表和详情同步补录入口
- 列表页：状态为「待补录」或存在缺材料时，每行显示 **「补录」** 按钮
- 详情页：补录区包含「上传附件」+「导入离线台账」两个入口
- 详情页保留：**异常原因、处理人、下一步动作**

### 6.3 角色与队列拆分
| 角色 | 可执行动作 | 职责队列 |
|------|-----------|---------|
| 客户经理 | 建单、补录 | 创建、补录材料 |
| 运营主管 | 推进、标记异常、标记补录 | 推进年检流程 |
| 支行行长 | 复核、复查、退回 | 最终复核 |

### 6.4 后端拦截规则（绕开页面调接口也会被拦截）
1. **越权校验**：按当前角色限制可执行的动作
2. **重复提交**：相同单据短时间重复操作被拦截（版本号控制）
3. **跨角色操作**：客户经理不能执行复核、支行行长不能执行推进
4. **不符合顺序的状态变更**：状态机校验
   ```
   待确认 → 异常 / 待补录 / 待复核
   异常   → 待补录 / 待确认 / 已复查
   待补录 → 待确认 / 异常
   待复核 → 已复查 / 异常 / 待补录
   已复查 → （终态）
   ```
5. **旧版本提交**：请求必须携带 `version`，与 DB 不符返回「版本冲突」
6. **缺证据请求**：推进至「待复核」或「已复查」时必须已有附件或 evidence_ids
7. **重复回填**：离线台账相同 `batch_no` 不允许重复导入
8. **线上线下冲突 / 覆盖请求**：台账差异会被记录并拦截

### 6.5 批量处理
- 支持部分成功，逐条返回结果
- 结果展示：总数 / 成功数 / 失败数 / 每条成功失败原因
- 失败项可单独重试
- 全部操作写入审计日志

### 6.6 数据一致性
- 所有操作写入 `audit_logs` 表
- 刷新后列表、详情、统计、操作记录完全一致
- SQLite 中可直接查询所有数据

---

## 七、API 接口一览

### 认证
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 登录 |
| GET  | `/api/auth/me` | 当前用户信息 |
| GET  | `/api/auth/users` | 用户列表 |

### 资料年检单
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/documents` | 创建年检单 |
| GET  | `/api/documents?status=&keyword=&page=&page_size=` | 列表查询 |
| GET  | `/api/documents/{id}` | 详情 |
| POST | `/api/documents/process` | 单条处理 |
| POST | `/api/documents/batch-process` | 批量处理 |
| POST | `/api/documents/attachments` | 上传附件/证据 |
| POST | `/api/documents/ledgers` | 导入离线台账 |
| GET  | `/api/dashboard` | 工作台统计 |
| GET  | `/api/evidence` | 证据摘要（侧边栏） |
| GET  | `/api/audit-logs` | 审计日志 |

---

## 八、目录结构

```
trae-123-1/
├── backend/                     # Rust Actix Web 后端
│   ├── src/
│   │   ├── db/                  # 数据库层
│   │   │   ├── migrations.sql   # 建表 SQL
│   │   │   ├── pool.rs          # 连接池
│   │   │   ├── repository.rs    # Repository 层
│   │   │   └── seed.rs          # 演示数据初始化
│   │   ├── models/              # 数据模型（用户/单据/附件/审计/台账/批量）
│   │   ├── middleware/          # JWT 认证中间件
│   │   ├── services/            # 业务服务层（状态机、权限、校验）
│   │   ├── handlers/            # HTTP 路由
│   │   ├── utils/               # JWT 工具
│   │   └── main.rs              # 入口
│   ├── .env                     # 后端配置（端口 8101）
│   └── Cargo.toml
├── frontend/                    # SolidStart 前端
│   ├── src/
│   │   ├── routes/              # 页面路由
│   │   │   ├── login.tsx        # 登录 / 角色切换
│   │   │   ├── workbench.tsx    # 工作台主页（队列+侧边摘要）
│   │   │   ├── create.tsx       # 新建年检单
│   │   │   └── document/[id].tsx# 单据详情（补录、办理）
│   │   ├── components/          # 公共组件
│   │   ├── lib/                 # API 封装、类型定义
│   │   └── styles/global.css    # 全局样式
│   ├── app.config.ts            # 端口 3101 配置 + API 代理
│   └── package.json
└── README.md
```

---

## 九、数据校验 SQL 示例

进入 SQLite 检查数据：

```bash
cd backend
sqlite3 data.db
```

常用查询：
```sql
-- 查看所有单据及状态
SELECT doc_no, customer_name, status, handler_role, version, overdue_flag FROM document_inspections;

-- 查看审计日志
SELECT a.created_at, u.real_name, a.action, a.from_status, a.to_status, a.exception_reason
FROM audit_logs a LEFT JOIN users u ON a.operator_id = u.id ORDER BY a.created_at DESC;

-- 查看附件证据分类统计
SELECT evidence_type, COUNT(*) FROM attachments GROUP BY evidence_type;

-- 查看离线台账批次和差异
SELECT batch_no, source, diff_info, imported_at FROM offline_ledgers;
```

---

## 十、常见问题

**Q: 提示「版本冲突」怎么办？**
A: 刷新详情页，重新加载最新版本后再次提交。

**Q: 提示「缺少必要证据」怎么办？**
A: 在详情页先上传附件（证据），再推进至「待复核」或「已复查」。

**Q: 批量处理部分失败怎么办？**
A: 失败项会显示具体原因，修正后单独处理或重新选择后再次批量操作。

**Q: 如何重置演示数据？**
A: 删除 `backend/data.db`，然后重新启动后端即可自动重建。
