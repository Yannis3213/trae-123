# 眼科诊所 - 批量导入后校验耗材申领单系统

眼科诊所实际岗位协作场景下的耗材申领单批量导入校验系统。支持三类角色（验光师、眼科医生、运营主管）协同处理耗材申领单，包含状态流转、差异对比、审计日志和版本控制。

## 技术栈

- **前端**: TanStack Start 1.168 + React 18 + TypeScript + Vite 8
- **后端**: Fastify 4 + TypeScript + tsx
- **数据库**: sql.js SQLite（纯 JS 实现，无需原生编译）
- **Node.js**: >= 20
- **端口**: 前端 3007，后端 8007
- **CORS**: 后端允许 `http://localhost:3007`
- **API 地址**: 前端通过 Vite proxy `/api` → `http://localhost:8007/api`

## 项目结构

```
.
├── frontend/          # 前端应用
│   ├── src/
│   │   ├── routes/    # TanStack Router 文件路由
│   │   ├── lib/       # 工具库 (API, Auth)
│   │   ├── router.tsx # 路由入口 (getRouter)
│   │   └── types.ts   # 类型定义
│   └── vite.config.ts # TanStack Start + Vite 配置
├── backend/           # 后端服务
│   ├── src/
│   │   ├── db/        # 数据库 (sql.js)
│   │   ├── routes/    # API 路由
│   │   ├── types/     # 类型声明 (sql.js.d.ts)
│   │   └── seed.ts    # 种子数据
│   └── data/          # SQLite 数据库文件目录
└── README.md
```

## 演示账号

| 角色 | 用户名 | 密码 | 姓名 | 职责 |
|------|--------|------|------|------|
| 验光师 (optometrist) | optometrist1 | 123456 | 张验光师 | 维护入口数据、创建申领单、提交核验、补正修改、重新提交 |
| 眼科医生 (doctor) | doctor1 | 123456 | 李医生 | 核对过程、核验通过/失败、退回补正 |
| 运营主管 (supervisor) | supervisor1 | 123456 | 王主管 | 确认结果、复核通过、库存扣减 |

## 耗材主数据

系统内置 8 种眼科耗材，申领单的编码/名称/规格/单位必须与库存主数据一致：

| 编码 | 名称 | 规格 | 单位 | 初始库存 |
|------|------|------|------|----------|
| CON-001 | 人工晶状体 | 单焦点 20D | 个 | 150 |
| CON-002 | 人工晶状体 | 多焦点 22D | 个 | 80 |
| CON-003 | 隐形眼镜护理液 | 360ml | 瓶 | 200 |
| CON-004 | 验光镜片 | -6.00D | 片 | 50 |
| CON-005 | 眼压计耗材 | 一次性测压头 | 个 | 120 |
| CON-006 | 裂隙灯灯泡 | 12V 30W | 个 | 25 |
| CON-007 | 散瞳眼药水 | 托吡卡胺 5ml | 支 | 90 |
| CON-008 | 人工晶状体 | 散光矫正 20D | 个 | 0 |

## 演示数据

系统包含五类演示申领单，覆盖不同业务场景：

### 1. 顺利通过 (REQ-2026-0001)
- **状态**: 核验完成 (`verification_completed`)
- **流程**: 验光师创建 → 提交核验 → 医生核验通过 → 主管确认完成
- **明细**: CON-001 × 10、CON-003 × 20，核定数量=申领数量，无差异
- **版本**: v2（主管确认时版本递增）
- **库存已扣减**: CON-001 150→140、CON-003 200→180

### 2. 缺料失败 (REQ-2026-0002)
- **状态**: 核验失败 (`verification_failed`)
- **流程**: 验光师创建 → 提交核验 → 医生核验失败
- **异常项**: CON-008（散光矫正 20D）库存为 0，无法满足申领需求
- **差异字段**: 无 `diff_fields`（属于库存不足而非数据不一致）
- **补正入口**: 验光师无法直接补正此状态，需等待补货后重新创建申领单

### 3. 超时待验 (REQ-2026-0003)
- **状态**: 待核验 (`pending_verification`)
- **流程**: 验光师创建 → 提交核验 → 医生未处理（已逾期）
- **明细**: CON-004 × 10、CON-005 × 30、CON-007 × 15
- **标记**: 显示"已逾期"红色标识，继续留在待处理列表
- **差异字段**: 无

### 4. 退回补正 (REQ-2026-0004)
- **状态**: 退回补正 (`returned_for_correction`)
- **流程**: 验光师创建 → 提交核验 → 医生退回 → 验光师补正修改
- **差异项**: CON-002 数量差异（导入 30 个 / 线上 20 个）
- **差异字段**: `diff_fields.requested_qty = { import: 30, online: 20, remark: '导入数据与线上记录不一致，数量有差异' }`
- **补正入口**: 验光师在详情页点击"编辑"修改后，或点击"重新提交"直接补正提交
- **版本**: v2（补正修改时版本递增）

### 5. 状态冲突 (REQ-2026-0005)
- **状态**: 医生已核验 (`doctor_verified`)
- **流程**: 验光师创建 → 提交核验 → 医生核验通过（规格差异属正常调整）→ 主管标记冲突
- **差异项**: CON-001 规格差异（导入"单焦点 21D" / 线上"单焦点 20D"）
- **差异字段**: `diff_fields.specification = { import: '单焦点 21D', online: '单焦点 20D', remark: '导入规格与线上库存规格不一致' }`
- **补正入口**: 主管可退回补正（将状态从 `doctor_verified` 退回至 `returned_for_correction`）

## 状态流转

```
草稿 ──提交──→ 待核验 ──医生通过──→ 医生已核验 ──主管确认──→ 核验完成
  ↑              │                    │
  │              ├──医生失败──→ 核验失败  └──主管退回──→ 退回补正
  │              │
  └──退回补正←───┘ (医生退回)
      │
      └──补正后重新提交──→ 待核验 (version+1)
```

## 列表统计分组

系统按三类状态分组展示申领单队列：

- **待核验**: 包含草稿、待核验、退回补正、医生已核验
- **核验失败**: 核验不通过的申领单
- **核验完成**: 全部流程完成的申领单

## 功能特性

### 可点击证据摘要
- 📋 **耗材申领证据**: 展示申领明细、数量、核定数量、导入来源等
- 📦 **库存扣减证据**: 展示扣减前后库存、变动数量
- ⚠️ **异常复核证据**: 展示数据差异项（导入值/线上值对比）、异常操作记录

### 差异字段统一 Schema

当线上记录与导入来源不一致，或验光师补正修改时，`requisition_items.diff_fields` 统一使用以下结构：

```typescript
interface DiffFieldValue {
  import?: string | number;   // 导入来源值
  online?: string | number;   // 当前线上记录值
  online_previous?: string | number; // 补正修改前线上值
  online_new?: string | number;      // 补正修改后线上值
  remark?: string;            // 该字段的差异说明
}

interface RequisitionDiffFields {
  requested_qty?: DiffFieldValue;    // 申领数量差异
  specification?: DiffFieldValue;    // 规格差异
  approved_qty?: DiffFieldValue;     // 核定数量差异
  item_name?: DiffFieldValue;        // 耗材名称差异
  unit?: DiffFieldValue;             // 单位差异
  remark?: string;                   // 该明细的整体差异说明
}
```

**示例**：

数量差异（导入 vs 线上）：
```json
{
  "requested_qty": {
    "import": 30,
    "online": 20,
    "remark": "导入数据与线上记录不一致，数量有差异"
  }
}
```

规格差异（导入 vs 线上）：
```json
{
  "specification": {
    "import": "单焦点 21D",
    "online": "单焦点 20D",
    "remark": "导入规格与线上库存规格不一致"
  }
}
```

补正修改后（保留历史，含补正前后值）：
```json
{
  "requested_qty": {
    "import": 30,
    "online": 20,
    "online_previous": 30,
    "online_new": 20,
    "remark": "补正后重新提交"
  },
  "remark": "已从30个修正为20个"
}
```

**前端展示规则**：
- 存在 `import` / `online`：显示「导入：X / 线上：Y」对比
- 存在 `online_previous` / `online_new`：额外显示「补正前：X / 补正后：Y」
- 存在 `remark`（字段级或明细级）：斜体灰字展示说明
- 所有字段通过中文 `diffFieldLabelMap` 展示标签（如 `requested_qty` → "申领数量"），不出现 `undefined`

### 状态流转与权限控制
- **验光师**: 创建、编辑（草稿/退回补正）、提交核验、补正后重新提交
- **眼科医生**: 核验通过/不通过、退回补正
- **运营主管**: 复核确认（仅限 `doctor_verified` 状态）、退回补正
- 退回重新提交时：需存在医生的退回记录
- 运营主管复核确认时：自动扣减库存、版本号 +1
- 逾期或缺资料：继续留在待处理列表，不自动移至失败组

### 数据持久化
- 状态流转记录落盘 SQLite
- 当前处理人记录落盘
- 版本控制记录落盘（补正/确认时 version 递增）
- 审计备注记录落盘（全操作留痕）

## 本地运行

### 前置要求
- Node.js >= 20
- npm

### 启动步骤

1. **安装后端依赖并初始化数据库**
```bash
cd backend
npm install
npm run seed
```

2. **启动后端服务** (端口 8007)
```bash
cd backend
npm run dev
```

3. **安装前端依赖** (新开终端)
```bash
cd frontend
npm install
```

4. **启动前端服务** (端口 3007)
```bash
cd frontend
npm run dev
```

5. **访问应用**
打开浏览器访问 http://localhost:3007

### 重置数据

如需重置演示数据，删除数据库文件后重新执行 seed：

```bash
rm backend/data/clinic.db
cd backend
npm run seed
```

## API 接口

基础路径: `http://localhost:8007/api`

### 认证
- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户
- `POST /api/auth/logout` - 退出登录

### 申领单
- `GET /api/requisitions` - 获取申领单列表（支持 status、group 参数）
- `GET /api/requisitions/:id` - 获取申领单详情（含 items + audit_logs）
- `POST /api/requisitions` - 创建申领单（验光师）
- `PUT /api/requisitions/:id` - 修改申领单（验光师，草稿/退回补正状态）
- `POST /api/requisitions/:id/submit` - 提交核验（验光师）
- `POST /api/requisitions/:id/doctor-verify` - 医生核验（眼科医生，`{ pass, remark, items }`）
- `POST /api/requisitions/:id/return` - 退回补正（医生/主管）
- `POST /api/requisitions/:id/resubmit` - 补正后重新提交（验光师，version+1）
- `POST /api/requisitions/:id/supervisor-confirm` - 主管确认（运营主管，version+1，扣减库存）
- `GET /api/requisitions/:id/evidence?type=xxx` - 获取证据摘要（requisition/inventory/exception）

### 库存
- `GET /api/inventory` - 获取库存列表
- `GET /api/inventory/:itemCode` - 获取库存详情
