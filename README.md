# 电子元器件工厂 - 月底集中处理首检记录系统

一套面向电子元器件工厂月底首检记录集中处理的 Web 系统。责任链清晰拆分：**物料员**发起登记 → **品质工程师**过程核验 → **生产经理**复核归档。

---

## 一、技术栈

| 层 | 技术 | 端口 |
|---|---|---|
| 前端 | [Qwik City](https://qwik.builder.io/)（基于 Vite + TypeScript） | **3009** |
| 后端 | Go 1.22+ [Chi](https://github.com/go-chi/chi) 路由 | **8009** |
| 数据库 | SQLite（内嵌，modernc.org/sqlite） | 本地文件 |

> ⚠️ 前后端通信端口、CORS 白名单、Vite 代理、启动命令**全部共用 3009/8009**这一组端口，代码中未写死其他端口。

---

## 二、项目结构

```
.
├── backend/                     # Go 后端
│   ├── main.go                  # 启动入口（监听 :8009）
│   ├── config/config.go         # 端口、CORS 白名单、角色、状态枚举
│   ├── database/database.go     # SQLite 初始化与建表
│   ├── seed/seed.go             # 演示数据种子（用户、单据、附件、异常、流程）
│   ├── middleware/auth.go       # JWT 鉴权、角色校验中间件、JSON 响应工具
│   ├── handlers/handlers.go     # 登录、台账 CRUD、状态流转、批量处理
│   └── go.mod
└── frontend/                    # Qwik City 前端
    ├── vite.config.ts           # devServer.port=3009，代理 /api → :8009
    ├── src/
    │   ├── types.ts             # 业务模型、枚举常量
    │   ├── api.ts               # fetch API 封装、localStorage 工具、日期格式化
    │   ├── global.css           # 全局样式
    │   ├── root.tsx / entry.ssr.tsx / entry.preview.tsx
    │   └── routes/
    │       ├── index.tsx        # 登录页
    │       └── dashboard/
    │           ├── layout.tsx   # 侧边栏 + 顶栏（按角色展示菜单）
    │           ├── index.tsx    # 首检记录台账（筛选、统计、列表、批量）
    │           ├── register/    # 物料员 - 首检记录登记
    │           ├── verify/      # 品质工程师 - 过程核验
    │           ├── review/      # 生产经理 - 复核归档
    │           └── [id]/        # 详情页（时间线、附件、异常、审计备注）
    └── package.json
```

---

## 三、启动方式

### 3.1 启动后端（端口 8009）

```bash
cd backend
go mod tidy                 # 首次需要拉依赖
go run .
# 或编译后运行
go build -o server . && ./server
```

启动后访问 `http://localhost:8009/api/health` 应返回 `{"status":"ok","port":"8009"}`。

### 3.2 启动前端（端口 3009）

```bash
cd frontend
npm install                 # 首次需要安装依赖
npm run dev
```

启动后访问 `http://localhost:3009` 进入登录页。

### 3.3 SQLite 初始化

- 后端首次启动会**自动创建** `backend/first_inspection.db` 并建表。
- 数据库无数据时会**自动注入演示种子数据**（用户 + 四类演示单据）。
- 如需重置演示数据，停止后端后删除 `backend/first_inspection.db` 再重新启动即可。

---

## 四、演示账号（统一密码 `123456`）

| 角色 | 账号 | 姓名 | 说明 |
|---|---|---|---|
| 物料员 | `mat01` | 张伟（物料员） | 可登记、查看台账、重提被驳回的单据 |
| 物料员 | `mat02` | 李娜（物料员） | 同上 |
| 品质工程师 | `qe01` | 王强（品质工程师） | 可核验通过/驳回，附证据 |
| 品质工程师 | `qe02` | 刘芳（品质工程师） | 同上 |
| 生产经理 | `pm01` | 陈磊（生产经理） | 可确认归档/退回补正，月底批量复核 |

> 登录页已提供「点击快速填充」的快捷按钮，方便角色切换测试。

---

## 五、四类可试异常的演示单据

演示库里预置了 8 条首检记录，涵盖**正常流转、缺材料、超时/逾期、退回补正或状态冲突**四种典型场景：

| 类别 | 首检单号 | 当前状态 | 说明 | 如何验证 |
|---|---|---|---|---|
| **正常流转** | `FJ20240601-N002` | 核验完成 | 已通过品质核验，等待生产经理归档 | 登录 `pm01` → 复核归档 → 选中确认归档 |
| **正常流转** | `FJ20240601-N001` | 待核验 | 新登记，流程正常、时间充裕 | 登录 `qe01` → 过程核验 → 勾选证据 → 通过 |
| **缺材料/缺文件** | `FJ20240602-M001` | 核验失败 | 已被驳回：批次不符且缺 COC 证书 | 登录 `mat02` 查看驳回原因 → 补充凭证 → 重提 |
| **超时/逾期** | `FJ20240528-O001` | 待核验 | 已逾期 24 小时，责任人：刘芳 | 登录 `qe02` 查看逾期提示 → 核验（后端仍允许处理但会标红） |
| **超时/逾期** | `FJ20240527-O002` | 待核验 | 已逾期 48 小时，责任人：王强 | 批量处理时会在结果中显示此单拦截信息 |
| **临期预警** | `FJ20240602-AP01` | 待核验 | 剩余 1 小时到期，标黄临期 | 台账筛选「临期」即可看到 |
| **退回补正/状态冲突** | `FJ20240601-C001` | 核验失败 | 两次驳回：外观不合格 → 补正后规格书版本冲突 | 登录 `mat01` → 详情查看异常原因与版本冲突说明 → 重提 |
| **已归档** | `FJ20240520-A001` | 已归档 | 全流程走完，可作为时间线参考 | 任意账号在台账筛选「已归档」查看完整责任链 |

---

## 六、核心功能对照需求

| 需求点 | 实现位置 |
|---|---|
| 入口名称「电子元器件工厂-月底集中处理首检记录系统」 | 登录页标题、侧边栏 Logo、顶栏 |
| 业务区三模块：登记 / 过程核验 / 复核归档 | 侧边栏按角色展示，对应 `register/`、`verify/`、`review/` |
| 状态驱动：待核验 / 核验失败 / 核验完成 / 已归档 | 后端 `config.InspectionStatus`，前端 `STATUS_LABEL` |
| 证据附件、异常原因、审计备注同步记录 | 详情页四个区块 + 处理弹窗三项输入，后端写入 5 张表 |
| 页面按岗位拆开 | `layout.tsx` 根据 `user.role` 渲染不同菜单 |
| 筛选条件保留「待核验、核验失败、核验完成」 | 台账筛选条 + 角色页面各自默认筛选 |
| 首检记录台账 | `dashboard/index.tsx`，含统计卡片、筛选、批量 |
| 按首件检验线索筛选 | 关键词（单号/物料/批次）、物料编码、产线等 |
| 追到不良复核、放行确认的核验状态 | 详情页「处理记录时间线」显示每一步状态、意见、责任人、截止时间 |
| 复核按钮触发后校验：责任人、截止时间、处理意见、审计备注 | `handlers.go#doProcess` + `validateTransition` |
| 异常停原队列，原因同步到页面和接口 | 处理记录 `exception_flag` + `exception_reasons` 表，详情页自动展示 |
| 前后端端口统一 3009 / 8009 | `config.go`、`vite.config.ts`、`main.go`、README |
| CORS 白名单仅放行 3009 | `main.go` 中 `cors.Options.AllowedOrigins` |
| 后端不信前端按钮：校验角色、处理人、状态、版本、证据 | `middleware` + `doProcess` 中 6 道校验 |
| 拦截越权、重复提交、状态冲突、旧版本、缺证据 | 同上，返回结构化错误信息 |
| SQLite 保存 5 类实体 | `database.go` 建表：首检记录/附件/处理记录/审计备注/异常原因 |
| 刷新后状态一致 | 所有状态均持久化到 SQLite，前端只读 API |
| 到期预警分正常 / 临期 / 逾期 | `calcWarningLevel` 按截止时间与当前时间差计算 |
| 节点超时显示责任人 | 台账、详情预警区显示 `current_handler` |
| 逾期批量推进不整批放行 | `batchProcess` 逐条走 `doProcess`，结果逐条返回 |
| 详情留补正动作和异常原因 | 处理记录时间线异常节点标红 + 异常原因表 |
| 批量结果逐条成功/失败原因 | 批量弹窗下方 `batch-result` 列表，显示单号 + 信息 |

---

## 七、后端 API 清单

所有接口除 `/api/login`、`/api/health` 外，均需携带 `Authorization: Bearer <token>` 头。

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/login` | 登录，返回 token + user |
| GET | `/api/me` | 当前用户信息 |
| GET | `/api/users?role=xxx` | 用户列表（可按角色筛选，用于指派人下拉） |
| GET | `/api/statistics` | 统计概览（8 个数字） |
| GET | `/api/inspections?status=...&page=1&size=20` | 首检记录列表（分页 + 多维筛选） |
| GET | `/api/inspections/:id` | 详情（含附件、异常、审计、处理记录） |
| POST | `/api/inspections` | 物料员登记新记录 |
| POST | `/api/inspections/process` | 单条处理（通过/驳回/归档/重提） |
| POST | `/api/inspections/batch` | 批量处理（逐条返回结果） |
| POST | `/api/inspections/attachments` | 登记凭证附件元数据 |

---

## 八、状态流转与权限矩阵

| 动作 | 允许角色 | 允许从状态 | 目标状态 | 下一处理人 |
|---|---|---|---|---|
| 发起登记 `initiate` | 物料员 | - | `pending_verify` | 品质工程师 |
| 重提核验 `submit_verify` | 物料员 | `pending_verify` / `verify_failed` | `pending_verify` | 品质工程师 |
| 核验通过 `process_verify` | 品质工程师 | `pending_verify` | `verify_completed` | 生产经理 |
| 核验驳回 `reject_verify` | 品质工程师 | `pending_verify` | `verify_failed` | 发起人（物料员） |
| 确认归档 `confirm_archive` | 生产经理 | `verify_completed` | `archived` | - |
| 退回补正 `reject_archive` | 生产经理 | `verify_completed` | `verify_failed` | 发起人（物料员） |

---

## 九、常见测试路径

1. **正常全流程**：`mat01` 登记 → `qe01` 核验通过（勾选证据、写意见） → `pm01` 确认归档 → 台账筛选「已归档」可见。
2. **驳回 + 重提**：`qe02` 对某条 `pending_verify` 驳回，填异常原因 → `mat01` 收到 `verify_failed`，补充附件 → 重提核验 → `qe01` 再处理。
3. **批量处理含逾期**：任意账号多选 3~5 条（包含至少 1 条逾期或状态不符） → 批量操作 → 查看结果中每条拦截原因。
4. **越权测试**：`mat01` 直接调后端 `/api/inspections/process` 的 `process_verify` 动作 → 后端返回 403「权限不足」。
5. **版本冲突测试**：两个浏览器标签用同一账号打开同一条详情 → 先提交 A → 提交 B → B 收到「版本冲突，请刷新后重试」。

## 十、说明

- 附件上传演示环境仅登记元数据，未接入对象存储。点击「+ 登记凭证」模拟上传。
- JWT 有效期 24 小时，存在浏览器 `localStorage`。
- 若前端出现「网络错误，请确认后端已启动」，请检查 `backend` 目录下 `go run .` 是否正常监听 8009 端口。
