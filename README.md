# 产业园物业 - 批量导入后校验装修施工单系统

面向产业园物业管理场景的装修施工单全流程校验系统。支持批量导入、三环节工作流（登记/核验/复核）、按岗位权限流转、审计轨迹全追溯、异常原因持久化管理、SQLite本地存储。

---

## 一、数据库初始化说明

系统使用 **SQLite** 作为本地持久化存储，数据库文件自动生成在 `backend/data/decoration_orders.db`，首次启动后端服务时自动执行建表与初始化。

### 1.1 数据库表结构（共8张表）

| 表名 | 用途 | 关键字段 |
|------|------|----------|
| `users` | 系统用户与岗位角色 | `id, username, name, role` (三种岗位) |
| `decoration_orders` | 装修施工单主表 | `id, order_no, status, current_stage, current_handler_role` |
| `attachments` | 三环节附件/证据材料 | `order_id, stage, file_name, evidence_type` |
| `process_records` | 三环节处理记录 | `order_id, stage, action, action_type, evidence_description, exception_reason` |
| `audit_logs` | 审计轨迹（追状态变化到字段级） | `order_id, action, old/new_status, old/new_stage, field_name, old/new_value` |
| `exception_reasons` | 异常原因（分分类+解决状态） | `order_id, stage, category, reason_text, resolved, resolution_note` |
| `import_records` | 批量导入批次记录 | `batch_no, total/success/fail/conflict/overwrite/new_count, status` |
| `import_details` | 导入明细 + 重试记录（失败不丢） | `import_record_id, row_index, result, error_message, retry_count, last_retry_at, raw_data` |

### 1.2 手动初始化脚本

如果数据库被删除或需要重置，可在 `backend` 目录执行：

```bash
npm run init-db
```

脚本会自动完成：建表 → 创建演示账号 → 插入演示装修施工单。

---

## 二、演示账号

启动后系统自动创建 3 个岗位的演示用户，可在首页顶部直接切换体验：

| 岗位角色 | 登录用户名 | 姓名 | 权限与职责 |
|----------|-----------|------|-----------|
| **企业客服** (customer_service) | `cs001` | 王客服 | ✅ 创建装修施工单、✅ 批量导入施工单、✅ 编辑基础信息、✅ 补正被退回的材料 |
| **工程主管** (engineering_supervisor) | `eng001` | 李工管 | ✅ 查看登记环节的材料与证据、✅ 接单核验、✅ 标注异常（通知客服补正）、✅ 提交复核、✅ 查看上一环节完整资料 |
| **园区经理** (park_manager) | `pm001` | 张经理 | ✅ 查看登记+核验全环节结果、✅ 最终复核通过、✅ 归档施工单、✅ 查看审计轨迹 |

> 🔐 **权限隔离说明**：每个岗位只能处理自己所在环节的施工单，跨环节操作会返回 403。例如企业客服不能处理过程核验中的施工单。

### 三、装修施工单状态流转

```
待接单 (pending_accept)  ──工程主管接单──▶  已接单 (accepted)
      │                                 │
      │                                 ├─► 待补正 (supplement_needed) ──客服补正──► 已接单
      │                                 │
      │                                 └────────核验通过────────►  验收通过 (passed)
      │                                                               │
      └───────────────────────────────────────────────────────────园区经理复核归档──▶ 已归档 (archived)
```

- **待接单** → 企业客服创建，在「登记」区等待工程主管接单
- **已接单 / 审核中 / 巡检中 / 待补正** → 「核验」区，工程主管处理，可看到上一环节登记的所有材料
- **验收通过** → 「复核」区，园区经理处理，可看到前两个环节的全部记录
- **已归档** → 全流程完成，审计轨迹可追

---

## 四、常见异常与处理方式

| 异常场景 | 现象/错误信息 | 处理方式 |
|----------|--------------|----------|
| 施工单号已存在（批量导入） | 预览时显示「冲突」，可选择导入模式 | ① 选「存在则覆盖」模式直接覆盖<br>② 选「冲突自动跳过」忽略<br>③ 修改 Excel 中的施工单号后重新导入 |
| 必填字段缺失 | 导入或创建时提示字段不能为空 | 企业名称、园区名称、施工类型为必填，按模板填充 |
| 当前岗位无权操作 | 返回 403，提示角色/环节不匹配 | 切换到对应岗位角色（顶部切换器），施工单流转到对应环节后才可操作 |
| 导入状态「部分失败」 | 部分行入库成功，部分失败或冲突 | 打开「历史记录」→ 点击批次 → 对失败/冲突行单独「🔁 重试」，重试次数永久记录，不会丢失原始数据 |
| 施工单处于待补正状态 | 核验环节标注了异常 | 切换到企业客服 → 在详情中补充基础信息 → 工程主管重新接单核验 |
| 数据库文件损坏 | 启动报错 SQLITE_CORRUPT | 删除 `backend/data/decoration_orders.db` 及 `*.db-*` 文件，重启后端自动重建 |
| CORS 跨域错误 | 前端请求后端被拦截 | 确认前端地址是 `http://localhost:3005`，后端已在白名单中，不要通过 IP 访问（如 192.168.x.x） |
| 端口被占用 | `Error: listen EADDRINUSE` | 关闭占用 3005/8005 端口的进程，或修改 `astro.config.mjs` / `backend/src/app.js` 中的端口 |

---

## 五、本地启动方式

### 5.1 环境要求
- **Node.js** >= 18.x（推荐 20.x）
- **npm** >= 9.x
- 无需外部数据库，SQLite 由 better-sqlite3 本地驱动

### 5.2 目录结构

```
trae-123/
├── backend/                  # Node + Koa 后端 (端口 8005)
│   ├── package.json
│   ├── data/                 # SQLite 数据库文件目录（自动创建）
│   └── src/
│       ├── app.js            # Koa 服务入口，CORS + 全局路由
│       ├── config/database.js
│       ├── middleware/auth.js      # 角色权限 + 岗位环节校验
│       ├── routes/
│       │   ├── users.js      # 用户/登录/演示账号
│       │   ├── orders.js     # 装修施工单 CRUD + 状态流转
│       │   ├── imports.js    # 批量导入预览/执行/重试
│       │   └── audit.js      # 审计日志 + 时间线轨迹
│       ├── utils/audit.js    # 审计/处理记录写入工具
│       ├── utils/generator.js
│       └── scripts/init-db.js
│
├── frontend/                 # Astro + React 前端 (端口 3005)
│   ├── package.json
│   ├── astro.config.mjs      # 已配置端口 3005 + /api 代理到 8005
│   ├── tsconfig.json
│   └── src/
│       ├── layouts/BaseLayout.astro
│       ├── pages/index.astro # 首页入口（渲染 React Islands）
│       └── components/
│           ├── App.tsx / AppContext.tsx / api.ts
│           └── components/
│               ├── Header.tsx            # 岗位切换 + 操作按钮
│               ├── FilterBar.tsx         # 筛选条件（保留 待接单/已接单/验收通过）
│               ├── WorkStages.tsx        # 三区域工作区（登记/核验/复核）
│               ├── OrderDetailModal.tsx  # 详情页，业务区可编辑，非只读
│               └── ImportModal.tsx       # 批量导入 + 新增/覆盖/冲突 + 失败重试
└── README.md
```

### 5.3 第一步：启动后端服务 (端口 8005)

```bash
cd backend
npm install
npm start
```

启动成功后终端会输出：
```
========================================
  产业园物业-装修施工单校验系统 后端
  服务已启动: http://localhost:8005
  API前缀: /api
========================================
```

健康检查：访问 `http://localhost:8005/api/health`，应返回 `{"code":200,"data":{"status":"ok",...}}`

> **CORS 配置说明**：后端 `@koa/cors` 中间件已放行 `http://localhost:3005` 和 `http://127.0.0.1:3005`，允许携带自定义请求头 `X-User-Id`、`X-Username`（前端用于模拟登录态）。

### 5.4 第二步：启动前端服务 (端口 3005)

新开终端：

```bash
cd frontend
npm install
npm run dev
```

启动成功后终端会输出：
```
  Astro  v4.x.x ready in xxx ms
  ┃ Local    http://localhost:3005/
```

浏览器访问 `http://localhost:3005` 即可使用。

> **请求地址说明**：
> - 开发模式下，Astro 的 Vite 代理会把前端 `/api/*` 请求自动转发到 `http://localhost:8005`（见 `astro.config.mjs`）
> - 前端 axios 实例 `api.ts` 中开发模式直连 `http://localhost:8005`，确保端口一致性

### 5.5 一键验证流程

启动完成后，按以下步骤体验全流程：

1. **默认角色「企业客服」** → 点击「📥 批量导入施工单」 → 下载模板 → 填入数据 → 上传 → 预览分析 → 确认导入
2. 施工单会出现在「📝 装修施工单登记」区，状态为「待接单」
3. 顶部切换到 **工程主管** → 施工单自动进入「🔍 过程核验」区 → 点击「接单核验」
4. 点击卡片查看详情 → 切到「🔍 核验结果」可看到「上一环节（登记）提交材料」区块 → 核验通过 → 「提交复核」
5. 顶部切换到 **园区经理** → 施工单进入「✅ 复核归档」区 → 详情中切「✅ 复核结果」→ 最终复核通过归档
6. 任意角色进入详情 → 切「🕐 审计轨迹」，可追全流程状态变化与字段变更

---

## 六、功能清单

| 功能模块 | 说明 |
|----------|------|
| 三区域工作区 | 登记/核验/复核 三个 Kanban 式区域，按 `current_stage` 自动分类 |
| 筛选条件 | 保留：**待接单 / 已接单 / 验收通过**，另支持 全状态、园区、关键字搜索 |
| 岗位驱动 | 企业客服(创建补正) / 工程主管(处理看前序材料) / 园区经理(复核) |
| 详情页业务区 | 登记/核验/复核 三区域 Tab，每个区域：处理记录+附件+**可操作表单**，非只读概览 |
| 上一环节材料 | 工程主管详情页「🔍 核验结果」专门展示登记环节的记录与证据 |
| 对象名规范 | 所有统计、详情、文案、数据库均使用「装修施工单」，不混用别的业务对象名 |
| 审计轨迹 | 状态变更、环节切换、字段修改均写入 `audit_logs`，详情页可视化时间线 |
| 批量导入 | 支持 Excel，**区分新增/覆盖/冲突** 三种模式，预览后执行 |
| 失败重试 | 失败/冲突行写入 `import_details`，`retry_count` 累计，`raw_data` 永不丢失 |
| SQLite 持久化 | 施工单、附件、处理记录、审计备注、异常原因 5 类核心对象全量落盘，重启列表/详情一致 |
| 异常原因管理 | 标注异常带分类(资料/资质/现场/安全/流程/其他)，独立 Tab 展示与解决状态 |
