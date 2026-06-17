# 新能源汽车充电站 - 批量导入后校验备件领用单系统

## 简介

本系统用于新能源汽车充电站备件领用单的批量导入、校验与流转审批。页面视角按岗位拆开：站点值班员补齐材料、运维工程师办理、运营经理收口复核，接力处理而非口头流转。

## 技术栈

| 层 | 技术 |
|---|------|
| 前端 | Qwik City + Vite（端口 3010） |
| 后端 | Go 1.21+ / Chi 路由（端口 8010） |
| 数据库 | SQLite（项目内本地文件 `backend/data.db`） |

## 本地运行

### 前置条件

- Go 1.21+
- Node.js 18+
- npm

### 启动后端

```bash
cd backend
go mod tidy
go run .
# 后端监听 http://localhost:8010
```

首次启动自动创建 `data.db`、执行 schema 迁移并写入种子数据。如需重置，删除 `data.db` 后重新启动即可。

### 启动前端

```bash
cd frontend
npm install
npm run dev
# 前端监听 http://localhost:3010
```

前端开发服务器已配置 `/api` 代理到 `http://localhost:8010`，无需额外配置。

### CORS 白名单

后端 CORS 白名单已配置为 `http://localhost:3010`，与前端开发端口一致。生产部署时需修改 `backend/main.go` 中的 `CORSMiddleware` 参数。

## 演示账号

| 用户名 | 密码 | 角色 | 姓名 | 充电站 |
|--------|------|------|------|--------|
| zhangsan | 123456 | 站点值班员 | 张三 | 朝阳充电站 |
| lisi | 123456 | 运维工程师 | 李四 | 朝阳充电站 |
| wangwu | 123456 | 运营经理 | 王五 | 朝阳充电站 |

## SQLite 种子数据

系统启动时自动写入以下种子数据（仅首次，数据库为空时）：

### 充电站

| ID | 名称 | 编码 |
|----|------|------|
| 1 | 朝阳充电站 | CY-001 |
| 2 | 海淀充电站 | HD-002 |

### 四类演示数据

#### 1. 备件领用单（10 条，覆盖全部状态 × 五种场景）

| 领用单号 | 备件名称 | 数量 | 紧急度 | 状态 | 场景 |
|----------|---------|------|--------|------|------|
| REQ-2026-001 | 充电模块 | 2 | 紧急 | 待补正 | 顺利 |
| REQ-2026-002 | 散热风扇 | 5 | 普通 | 复核中 | 顺利 |
| REQ-2026-003 | 电源线缆 | 10 | 普通 | 办结 | 顺利 |
| REQ-2026-004 | 显示屏 | 1 | 特急 | 待补正 | 缺料 |
| REQ-2026-005 | 计量表 | 3 | 普通 | 退回 | 缺料 |
| REQ-2026-006 | 继电器 | 4 | 紧急 | 复核中 | 超时 |
| REQ-2026-007 | 熔断器 | 8 | 普通 | 待补正 | 超时 |
| REQ-2026-008 | 逆变器 | 1 | 特急 | 待补正 | 退回补正 |
| REQ-2026-009 | 变压器 | 2 | 紧急 | 办结 | 退回补正 |
| REQ-2026-010 | 电容器 | 6 | 普通 | 退回 | 状态冲突 |

五种场景说明：
- **顺利（normal）**：正常流转，无异常
- **缺料（out_of_stock）**：备件库存不足，需等待补货
- **超时（timeout）**：处理超时，需催办或升级
- **退回补正（returned）**：被运维工程师退回，值班员需重新补正
- **状态冲突（conflict）**：并发操作导致状态不一致，需人工介入

#### 2. 处理轨迹（23 条）

覆盖提交、补正、办理、复核通过、退回、退回补正、要求补正等全部操作记录。

#### 3. 附件（5 条）

- 充电模块故障照片.jpg（挂载于 REQ-2026-001）
- 散热风扇检测报告.pdf（挂载于 REQ-2026-002）
- 线缆磨损检测报告.pdf（挂载于 REQ-2026-003）
- 显示屏坏点照片.jpg（挂载于 REQ-2026-004）
- 继电器型号确认.pdf（挂载于 REQ-2026-006）

#### 4. 批量导入记录（1 条）

| 批次号 | 模式 | 总数 | 成功 | 失败 | 状态 |
|--------|------|------|------|------|------|
| BATCH-2026-001 | 新增 | 3 | 2 | 1 | 已完成 |

含 1 条失败重试记录（领用单号已存在冲突）和 3 条审计日志。

#### 5. 摘要数据

- 备件申领摘要：3 条（充电模块/散热风扇/电源线缆）
- 维修使用摘要：2 条（电源线缆/散热风扇）
- 库存回写摘要：2 条（消耗/入库）

## 补正入口

补正功能面向站点值班员，使用专用补正接口 `PUT /api/requisitions/{id}/correct`，保留原字段只覆盖传入的非空值：

1. **首页队列**：状态为「待补正」的领用单行显示「补正」和「提交」按钮
2. **领用单详情页**：值班员登录后查看「待补正」领用单时，显示补正表单（可修改数量、用途、紧急度、场景、备注），以及「保存补正」和「提交」按钮
3. **退回补正**：运维工程师可将「复核中」领用单退回至「待补正」状态，触发值班员重新补正

补正操作写入处理轨迹（action=correct）和备注，附件上传独立记录。

## 状态流转规则

```
待补正 ──[值班员提交]──→ 复核中 ──[运维工程师办理]──→ 办结
  ↑                        │                         │
  └──[运维工程师退回补正]──┘    └──[运维工程师退回]──→ 退回
                              └──[运营经理驳回]──→ 退回
                                                     │
                              办结 ──[运营经理复核]──→ 办结（加轨迹）
```

越权或状态冲突时，后端返回 403/409 + 明确中文错误信息，不依赖前端隐藏按钮。

## 批量导入模式

| 模式 | 说明 |
|------|------|
| 新增（create） | 仅插入新记录，领用单号重复则报错 |
| 覆盖（overwrite） | 存在则更新，不存在则插入 |
| 冲突检测（conflict） | 存在则跳过并记录冲突，不存在则插入 |

失败项自动进入重试表，可点击「重试」按钮重试（最多 3 次），重试记录不会丢失。每次导入/重试均写入 `import_audit_logs` 审计日志，记录操作类型（create/overwrite/conflict_skip/retry_success/retry_failed）、关联领用单号、错误详情和操作人。

## API 接口总览

```
POST   /api/auth/login                      登录
GET    /api/auth/me                          当前用户
GET    /api/requisitions                     领用单列表（?status=筛选&scenario=场景筛选）
GET    /api/requisitions/next-no             下一个领用单号
GET    /api/requisitions/{id}                领用单详情（含轨迹+附件+场景）
POST   /api/requisitions                     创建领用单
PUT    /api/requisitions/{id}                编辑领用单
PUT    /api/requisitions/{id}/correct        专用补正接口（保留原字段，只覆盖非空值）
POST   /api/requisitions/{id}/action         状态操作（submit/process/reject/review/request_correction）
POST   /api/requisitions/{id}/attachments    上传附件
GET    /api/requisitions/{id}/attachments    附件列表
POST   /api/imports                          批量导入
GET    /api/imports                          导入记录列表
GET    /api/imports/{id}/retries             重试记录
POST   /api/imports/{id}/retries/{rid}/retry 重试单条失败记录
GET    /api/imports/{id}/audit               导入审计日志
GET    /api/summaries/applications           备件申领摘要
GET    /api/summaries/maintenance            维修使用摘要
GET    /api/summaries/inventory              库存回写摘要
GET    /api/summaries/stats                  聚合统计（含场景维度：normal/out_of_stock/timeout/returned/conflict）
GET    /api/summaries/breakdown              按充电站/紧急度分布
```

## 项目结构

```
├── backend/
│   ├── main.go              # 入口：初始化 DB、路由、监听
│   ├── go.mod / go.sum      # Go 模块
│   ├── db/
│   │   └── db.go            # 数据库初始化、迁移、种子数据
│   ├── handlers/
│   │   ├── auth.go          # 认证接口
│   │   ├── requisition.go   # 领用单 CRUD + 状态流转
│   │   ├── import.go        # 批量导入 + 重试
│   │   ├── attachment.go    # 附件上传
│   │   └── summary.go      # 摘要 + 统计
│   ├── middleware/
│   │   └── auth.go          # 认证/角色/CORS 中间件
│   └── models/
│       └── models.go        # 数据模型 + 权限计算
├── frontend/
│   ├── package.json         # 项目配置
│   ├── vite.config.ts       # Vite + Qwik + 代理配置
│   ├── tsconfig.json
│   ├── index.html
│   └── src/
│       ├── root.tsx          # 根组件
│       ├── global.css        # 全局样式
│       ├── components/       # Header、Sidebar、LoginModal
│       ├── routes/           # 首页、登录、领用单、导入、统计
│       ├── utils/            # API 封装、认证管理
│       └── types/            # TypeScript 接口定义
└── README.md
```
