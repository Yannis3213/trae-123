# 派出所 · 批量导入后校验走访记录系统

走访记录批量导入校验的责任链系统。按 **接警员（走访登记员）→ 民警（走访审核主管）→ 所队负责人（复核归档负责人）** 三段式流转。

## 端口约定（全局一致）

| 服务 | 端口 |
|------|------|
| 前端（Angular + Vite） | **3009** |
| 后端（Rust + Axum） | **8009** |
| SQLite 数据文件 | `backend/visit_records.db`（首次启动自动创建） |

> 前端通过 Vite 代理 `/api/**` → `http://localhost:8009`，后端 CORS 白名单已放行 `http://localhost:3009` 与 `http://127.0.0.1:3009`。

## 角色与责任链

| 角色 | 账号 | 密码 | 权限 |
|------|------|------|------|
| 接警员（走访登记员） | `dispatcher001` | `123456` | 走访记录登记、批量导入、派发至民警（待派发 → 处理中） |
| 民警（走访审核主管） | `officer001` | `123456` | 核验本人队列、上传证据、归档或退回补正（处理中 → 已关闭 / 待派发） |
| 所队负责人（复核归档） | `chief001` | `123456` | 全局查看、复核归档、台账查询、风险追踪 |

状态机三段：**待派发 → 处理中 → 已关闭**，每段只允许对应角色操作。

## 目录结构

```
.
├── backend/                # Rust + Axum
│   ├── Cargo.toml
│   ├── src/
│   │   ├── main.rs        # 入口，监听 8009
│   │   ├── auth.rs        # JWT、角色中间件
│   │   ├── db.rs          # SQLite schema 与演示数据
│   │   ├── errors.rs      # 状态冲突 / 版本冲突 / 缺证据 / 越权
│   │   ├── handlers.rs    # HTTP 路由
│   │   ├── models.rs      # 数据模型
│   │   └── service.rs     # 业务逻辑（状态机、版本控制、批量）
│   └── visit_records.db   # 运行后自动生成
└── frontend/              # Angular 18 + Vite
    ├── package.json
    ├── vite.config.ts     # 端口 3009 + API 代理
    ├── tsconfig.json
    └── src/
        ├── main.ts
        ├── styles.css
        └── app/
            ├── app.component.ts
            ├── app.routes.ts
            ├── models/types.ts
            ├── services/
            ├── components/
            └── pages/
```

## 快速启动

### 1. 后端（Rust）

```bash
cd backend
cargo run
# 启动后监听 http://localhost:8009
# 首次运行会在 backend/ 下自动创建 visit_records.db 并写入三个演示账号
```

构建生产版本：

```bash
cargo build --release
./target/release/visit-record-server
```

### 2. 前端（Angular + Vite）

```bash
cd frontend
npm install
npm run dev
# 启动后访问 http://localhost:3009
```

构建生产版本：

```bash
npm run build
npm run preview    # 同样在 3009 端口预览
```

## SQLite 表结构

自动创建以下表（`backend/src/db.rs`）：

| 表名 | 说明 |
|------|------|
| `users` | 用户账号、角色、所属派出所 |
| `visit_records` | 走访记录主表（含 status / version / risk_level / is_overdue / has_missing_materials） |
| `attachments` | 证据附件（关联 visit_record_id、证据类型） |
| `processing_records` | 处理流水（sequence 序号、from→to 状态、处理人角色） |
| `audit_notes` | 审计备注 |
| `exception_reasons` | 异常原因（缺材料 / 超时 / 退回 / 线上线下冲突 / 重复回填） |

## 四类测试样例（离线台账 JSON）

可在"走访记录登记 → 批量导入"中粘贴使用：

### ① 正常流转样例

```json
[
  {
    "visit_date": "2025-06-10T09:30:00Z",
    "visitor_name": "王警官",
    "visitor_id_card": "110101198505051234",
    "visited_person": "赵大爷",
    "visited_address": "东城区和平里街道12号楼3单元201",
    "visit_purpose": "日常治安走访",
    "visit_content": "入户走访，核实居住信息，告知防诈骗注意事项，被走访人情绪稳定。",
    "risk_level": "none",
    "source": "日常走访"
  }
]
```

### ② 缺材料样例（导入后派发，再由民警退回补正）

```json
[
  {
    "visit_date": "2025-06-09T14:00:00Z",
    "visitor_name": "李警官",
    "visitor_id_card": "110101198808085678",
    "visited_person": "孙女士",
    "visited_address": "东城区安定门内大街88号",
    "visit_purpose": "重点人员回访",
    "visit_content": "未见被走访人，家属称其外出。缺少现场照片和签字确认单。",
    "risk_level": "medium",
    "source": "重点人员台账"
  }
]
```

### ③ 超时 / 逾期样例

```json
[
  {
    "visit_date": "2025-05-20T10:00:00Z",
    "visitor_name": "周警官",
    "visitor_id_card": "110101199001019999",
    "visited_person": "吴某某",
    "visited_address": "东城区北新桥头条15号",
    "visit_purpose": "矛盾纠纷排查",
    "visit_content": "邻里噪音纠纷，走访后双方情绪较激动，需二次跟进但超期未处理。",
    "risk_level": "high",
    "source": "110警情关联"
  }
]
```

### ④ 退回补正 / 状态冲突样例（两批同一人不同来源，用于验证线上线下冲突与覆盖保护）

```json
[
  {
    "visit_date": "2025-06-11T16:20:00Z",
    "visitor_name": "郑警官",
    "visitor_id_card": "110101198706063333",
    "visited_person": "钱某某",
    "visited_address": "东城区交道口南大街42号",
    "visit_purpose": "流动人口登记",
    "visit_content": "线下台账版本：已登记、已签字，有照片（批次A）。",
    "risk_level": "low",
    "source": "离线台账-批次A"
  },
  {
    "visit_date": "2025-06-11T16:20:00Z",
    "visitor_name": "郑警官",
    "visitor_id_card": "110101198706063333",
    "visited_person": "钱某某",
    "visited_address": "东城区交道口南大街42号",
    "visit_purpose": "流动人口登记",
    "visit_content": "线上填报版本：仅系统登记，无附件，来源重复（批次B）。",
    "risk_level": "low",
    "source": "线上填报-批次B"
  }
]
```

## 后端 API 快速参考

所有接口（除 `/api/auth/login`）均需 `Authorization: Bearer <token>`。

| 方法 | 路径 | 角色 | 说明 |
|------|------|------|------|
| POST | `/api/auth/login` | 公开 | 登录获取 JWT |
| GET | `/api/auth/me` | 登录 | 当前用户信息 |
| GET | `/api/visit-records` | 登录（按角色过滤） | 列表分页查询（status / risk_level / batch_id / keyword / is_overdue 等） |
| POST | `/api/visit-records` | 接警员 | 新增单条走访记录 |
| POST | `/api/visit-records/batch-import` | 接警员 | 批量导入（逐条返回成功/失败原因） |
| POST | `/api/visit-records/batch-process` | 接警员/民警 | 批量状态变更（支持部分成功、失败可重试） |
| GET | `/api/visit-records/:id` | 按角色权限 | 走访详情（含附件、处理链路、审计、异常） |
| POST | `/api/visit-records/:id/status` | 对应角色 | 状态变更（必须传 expected_version；版本/状态/角色/证据均校验） |
| POST | `/api/visit-records/:id/attachments` | 接警员/民警 | 新增证据附件 |
| POST | `/api/visit-records/:id/audit-notes` | 登录 | 追加审计备注 |
| POST | `/api/visit-records/:id/exceptions` | 接警员/民警 | 登记异常原因 |
| GET | `/api/statistics` | 登录（按角色过滤） | 队列与风险统计 |

### 状态/版本/越权/缺证据校验

后端会在每次状态变更时校验：

- **角色匹配**：待派发→处理中 仅接警员；处理中→已关闭/待派发 仅当前处理民警。
- **版本号**：请求体 `expected_version` 必须等于数据库最新 `version`，否则返回 **409 版本冲突**，前端需刷新后重试，避免静默覆盖。
- **必填证据**：派发需 ≥1 份（通知书/凭证）；归档需 ≥2 份（照片/确认单等），否则返回 **400 缺少必填证据**。
- **状态冲突**：非法状态跳转返回 **409**，响应体含 `current / expected / actor`，明确需谁补正，数据库保留原值不写入。
- **重复提交与线上线下冲突**：批量接口逐条返回 `success / error / error_type`，失败记录可单独重试，不会被静默覆盖。

## 前端页面

| 路由 | 角色 | 模块 |
|------|------|------|
| `/registration` | 接警员 / 所队负责人 | 走访记录登记（新增、批量导入、批量派发） |
| `/verification` | 民警 / 所队负责人 | 过程核验（本人队列处理、批量完成归档、批量退回补正） |
| `/archive` | 所队负责人 | 复核归档（全局查阅已关闭记录） |
| `/ledger` | 所队负责人 | 走访记录台账（线索筛选、风险标记追踪、复查核验状态） |
| `/detail/:id` | 按权限 | 详情页（处理顺序时间线、证据、异常、审计、办理动作） |

## 验证 Checklist

- [ ] 三角色登录后左侧菜单、列表数据各自只显示权限范围内队列
- [ ] 批量导入 4 类样例后逐条显示成功/失败原因
- [ ] 正常流转：待派发 → 处理中 → 已关闭，每步有处理记录与证据校验
- [ ] 缺材料 / 退回补正：民警→接警员，异常原因被登记，列表标记"缺材料"
- [ ] 版本冲突：两窗口同时修改，后者被拒绝并提示刷新，数据库保留原值
- [ ] 直接打 API：用错角色、错版本、漏证据均返回对应错误（401/403/409/400）
- [ ] 刷新后列表、详情、统计、操作记录完全一致
- [ ] 台账可按走访线索关键词（身份证、姓名、地址、事由）、批次号、来源、风险、核验状态筛选
- [ ] 批量状态变更支持**部分成功 + 失败明细 + 单独重试**
