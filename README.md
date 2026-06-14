# 中央厨房-批量导入后校验留样记录系统

## 技术栈

- **前端**: Lit + Vite + TypeScript，端口 **3008**
- **后端**: Node.js + Hono + TypeScript，端口 **8008**
- **数据库**: SQLite (本地文件 `backend/data/central_kitchen.db`)

## 快速启动

```bash
# 1. 安装后端依赖
cd backend && npm install

# 2. 初始化数据库 + 演示数据
npm run seed

# 3. 启动后端 (端口 8008)
npm run dev

# 新终端：安装前端依赖
cd ../frontend && npm install

# 4. 启动前端 (端口 3008)
npm run dev
```

启动后访问 http://localhost:3008

## 端口约定

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 Vite Dev Server | 3008 | 浏览器访问地址 |
| 后端 Hono API | 8008 | API 服务，前端通过 Vite 代理访问 |
| CORS 白名单 | 3008 | 后端仅允许来自 localhost:3008 的跨域请求 |

前端 `vite.config.ts` 将 `/api` 请求代理到 `http://localhost:8008`。

## SQLite 初始化

首次运行 `npm run seed` 时自动完成：

1. 创建 `backend/data/` 目录
2. 初始化数据库表结构 (users, sample_records, food_samples, temperature_records, anomaly_disposals, process_logs, audit_notes, batch_imports, batch_import_details, sessions)
3. 插入演示用户和演示数据

数据库文件位于 `backend/data/central_kitchen.db`，已被 `.gitignore` 排除。

## 演示账号

| 角色 | 用户名 | 密码 | 职责 |
|------|--------|------|------|
| 排产文员 | clerk1 | 123456 | 创建记录、填写食品留样/温度/异常、提交复核 |
| 品控主管 | qc1 | 123456 | 复核待审记录、退回补正、添加审计备注 |
| 生产经理 | mgr1 | 123456 | 最终归档、退回补正 |

## 四类演示单据

| 批次号 | 状态 | 说明 |
|--------|------|------|
| LS-2026-001 | 草稿 | 初始队列，缺温度记录和异常处置 |
| LS-2026-002 | 待复核 | 食品留样+温度记录已填，待异常处置复核 |
| LS-2026-003 | 待复核 | 温度异常(8.2°C)，异常待处置 |
| LS-2026-004 | 已归档 | 完整流程已完成归档 |

## 异常入口

- **温度异常**: 温度记录标记"异常"时自动进入异常处置流程
- **手动标记**: 异常处置步骤可选择"有异常"
- **异常限制**: 异常只允许**补正**或**退回**，不能悄悄推进状态
- **退回补正**: 品控主管/生产经理可退回记录到草稿状态

## 核心流程

```
草稿 ──(排产文员提交)──→ 待复核 ──(生产经理归档)──→ 已归档
  ↑                        │
  └──(品控主管/生产经理退回)─┘
```

记录详情页支持 **食品留样 → 温度记录 → 异常处置** 三步连续办理，每步保存后自动推进到下一步。

## 批量导入

支持离线台账批量导入，Tab 分隔格式，首行为表头：

```
batch_no	sample_name	sample_amount	sample_time	sample_method	keeper	storage_location	temp_value	temp_unit	recorded_at	recorder	equipment	is_normal	has_anomaly	anomaly_type	anomaly_desc	disposal_method
```

- 必填字段: `batch_no`, `sample_name`
- 重复批次号会被拒绝，不可覆盖
- 批量结果逐条给出成功/失败原因
- 失败项支持重试

## 权限校验

后端在提交处理结果时校验：

- **角色校验**: 当前角色是否有权执行此操作
- **处理人校验**: 当前用户是否为记录处理人
- **状态校验**: 当前状态是否允许此操作
- **版本校验**: 提交版本号必须匹配当前版本（防并发冲突）
- **必填证据**: 提交/归档时必须完成食品留样、温度记录、异常处置
- **异常约束**: 有异常时必须填写处置方式（补正或退回）
