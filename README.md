# 冷链物流仓-月底集中处理温控巡检单系统

冷链物流仓温控巡检单集中处理系统，实现温度巡检、偏差处置、温控巡检单登记三方数据核对与闭环流程管理。

---

## 技术栈

| 层级 | 技术 | 端口 |
|------|------|------|
| 前端 | Remix 2 + React 18 + TypeScript + Vite | **3002** |
| 后端 | NestJS 10 + TypeScript + Passport/JWT | **8002** |
| 数据库 | SQLite (better-sqlite3 + TypeORM) | - |

---

## 目录结构

```
trae-123-2/
├── backend/                 # NestJS 后端
│   ├── src/
│   │   ├── auth/            # 认证模块：JWT策略、角色守卫、登录接口
│   │   ├── inspection/      # 巡检单模块：DTO、Service、Controller
│   │   ├── entities/        # TypeORM 实体（5张表）
│   │   ├── users/           # 用户模块
│   │   ├── database/        # 数据库模块 + Seed脚本
│   │   ├── app.module.ts
│   │   └── main.ts          # 入口（启用CORS、全局前缀/api）
│   ├── data/                # SQLite 数据库文件目录（自动创建）
│   └── package.json
└── frontend/                # Remix 前端
    ├── app/
    │   ├── routes/          # 路由页面
    │   │   ├── _index.tsx   # 登录页
    │   │   ├── dashboard.tsx # 主控台（队列/列表/新建）
    │   │   └── orders.$id.tsx # 巡检单详情页
    │   ├── api.ts           # 后端API封装 + 类型定义
    │   ├── session.server.ts # Cookie Session 管理
    │   └── root.tsx         # 根布局 + 全局样式
    ├── vite.config.ts       # Vite 配置（端口 3002）
    └── package.json
```

---

## SQLite 数据模型

| 表名 | 说明 |
|------|------|
| `users` | 用户：账号、密码明文、角色(role)、职称(title)、状态 |
| `inspection_orders` | 温控巡检单：单号、状态、温度、三方核对标志、预警级别、到期日、责任人、证据标志、冲突标志 |
| `attachments` | 附件/证据：文件名、类型、URL、来源模块(温度巡检/偏差处置/温控巡检单登记) |
| `processing_records` | 处理记录：来源模块、状态流转、备注、证据、异常原因、操作人 |
| `audit_notes` | 审计备注：内容、类型、操作人 |

巡检单状态流转：
```
待审核 ──温控主管审核──→ 审核通过 ──仓储经理复核──→ 已同步
   │                        ↑
   └──退回补正──登记员补正提交──┘
```

---

## 角色与权限（不是总开关，按职责分开）

| 用户名 | 密码 | 角色(role) | 职称(title) | 可见数据范围 | 可操作 |
|--------|------|------------|-------------|------------|--------|
| `registrar` | `123456` | warehouse_keeper (仓管员) | **温控巡检登记员** | 自己创建的：待审核、退回补正 | 发起巡检单、提交补正、标记三方核对 |
| `auditor` | `123456` | temperature_supervisor (温控主管) | **温控巡检审核主管** | 待审核、退回补正、审核通过 | 审核通过、退回补正、标记三方核对 |
| `reviewer` | `123456` | warehouse_manager (仓储经理) | **冷链物流仓复核负责人** | 审核通过、已同步 | 复核归档同步、标记三方核对 |

接口与列表、详情均按上述职责过滤。

---

## 四类演示数据

执行 Seed 后将预置 **7 张巡检单**，覆盖以下场景：

### 1. 待审核（3张）
| 单号 | 状态 | 场景说明 |
|------|------|----------|
| WK202606150001 | 待审核 | **正常**：三方数据均匹配、有证据、预警=正常、到期7天后 |
| WK202606150002 | 待审核 | **缺证据**：三方匹配、`hasEvidence=false`、预警=临期(2天) |
| WK202606150003 | 待审核 | **状态冲突+逾期**：偏差处置未匹配(`hasStatusConflict=true`)、预警=逾期(过期3天)、责任人=张登记、异常原因="制冷设备短暂停机导致温度波动" |

### 2. 审核通过（2张）
| 单号 | 场景说明 |
|------|----------|
| WK202606100004 | 待归档同步，三方匹配，1张附件 |
| WK202606100005 | 三方匹配，2张附件（温度记录+巡检签字） |

### 3. 已同步（1张）
| 单号 | 场景说明 |
|------|----------|
| WK202606050006 | 完整处理链：登记→审核通过→偏差复核→**已同步归档**，4条处理记录+2条审计备注 |

### 4. 退回补正（1张）
| 单号 | 场景说明 |
|------|----------|
| WK202606180007 | `correctionNote`="温度读数证据缺失，请补充上传"，预警=临期(1天)，**补正入口在详情页可见** |

到期预警规则：
- **正常**：距到期日 > 3天
- **临期**：距到期日 0~3 天
- **逾期**：已过期，节点超时自动落到责任人（登记人姓名）

---

## 补正入口

当巡检单状态为 **"退回补正"** 时：
1. 登录 `registrar / 123456`（温控巡检登记员）
2. 「我的队列」→「待处理」栏可看到该单
3. 点击进入详情页 → 页面中部出现 **"提交补正"** 表单区
4. 填写：补正说明（必填）、补正证据URL（每行一个）、异常原因
5. 提交后状态自动回到「待审核」

---

## 本地启动命令

### 1. 初始化数据库（Seed）
```bash
cd backend
npm install
npm run seed
# 或 npx ts-node src/database/seed.ts
```
> Seed 会自动创建 3 个演示用户 + 7 张演示巡检单（含附件、处理记录、审计备注）。

### 2. 启动后端（端口 8002）
```bash
cd backend
npm run start:dev
# 或 npx ts-node src/main.ts
```
启动后输出：
```
[冷链物流仓-月底集中处理温控巡检单系统] 后端服务已启动: http://localhost:8002
API 前缀: /api
CORS 白名单: http://localhost:3002
```

### 3. 启动前端（端口 3002）
```bash
cd frontend
npm install
npm run dev
```
浏览器打开 **http://localhost:3002/** 即可访问。

---

## CORS 白名单

后端在 `backend/src/main.ts` 中已配置：

```typescript
app.enableCors({
  origin: ['http://localhost:3002', 'http://127.0.0.1:3002'],
  credentials: true,
  methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
});
```

如需修改，编辑 `main.ts` 即可。

---

## 接口地址（Base: `http://localhost:8002/api`）

### 认证
| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/auth/login` | 登录，返回 `{ accessToken, user }` | 公开 |

### 温控巡检单（均需 Bearer Token）
| 方法 | 路径 | 说明 | 权限角色 |
|------|------|------|----------|
| GET | `/inspection` | 列表（按角色职责过滤） | 全部 |
| GET | `/inspection/queue/my` | 我的队列（pending/inProgress/done 分组） | 全部 |
| GET | `/inspection/:id` | 详情（含附件、处理记录、审计备注） | 全部（登记员只能看自己的） |
| POST | `/inspection` | 发起巡检单 | warehouse_keeper（登记员） |
| PATCH | `/inspection/:id/status` | 更新状态（按岗位权限校验+三方核对校验） | 按岗位 |
| PATCH | `/inspection/:id/matching` | 更新三方核对（温度巡检/偏差处置/温控巡检单登记） | 全部 |
| PATCH | `/inspection/:id/correction` | 提交补正 | warehouse_keeper（登记员） |

**核心业务规则**：
- 状态推进（待审核→审核通过、审核通过→已同步）前必须 **三方数据全部匹配**，否则返回错误"温度巡检、偏差处置、温控巡检单登记三方数据对不上，温控巡检单不能推进"。
- 审核通过必须 `hasEvidence=true`（有证据）。
- 每次状态变更、三方核对、补正提交，均自动写入 `processing_records` 处理记录表。
- 刷新页面时，列表和详情均从服务端重新拉取，保证一致。

---

## 三方核对功能区（温度巡检/偏差处置/温控巡检单登记）

在巡检单详情页，三个模块均**非静态展示**：
- 每个模块显示当前匹配状态（✓已匹配 / ✗未匹配）
- 提供「标记已匹配」和「标记未匹配」按钮
- 可填写证据URL和异常原因后提交
- 任一模块标记未匹配 → 巡检单 `hasStatusConflict=true`，无法推进状态
- 三个模块全部标记匹配 → 冲突解除，可推进
