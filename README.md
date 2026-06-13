# 证券营业部 - 批量导入后校验交易核查单系统

异常交易驱动的交易核查单处理工作台，按岗位拆分工作视角：理财顾问提交 → 合规专员复核 → 营业部经理确认。

## 技术栈

- **前端**：SvelteKit + TypeScript + TailwindCSS + lucide-svelte（端口 3104）
- **后端**：NestJS + TypeScript + better-sqlite3（端口 8104）
- **数据库**：SQLite（文件存储，seed 脚本初始化）

## 快速启动

### 1. 安装依赖

```bash
cd backend && npm install
cd ../frontend && npm install
```

### 2. 初始化 SQLite 数据库

```bash
cd backend && npm run seed
```

这会创建 `backend/data/app.db`，包含：
- 4 个演示用户
- 10 条核查单（含正常/异常场景）
- 附件、处理记录、异常原因、台账批次等种子数据

### 3. 启动后端

```bash
cd backend && npm run start:dev
```

后端运行在 http://localhost:8104

### 4. 启动前端

```bash
cd frontend && npm run dev -- --port 3104
```

前端运行在 http://localhost:3104

## 演示账号

| 用户名    | 密码    | 角色       | 姓名   |
|-----------|---------|------------|--------|
| advisor1  | demo123 | 理财顾问   | 张理财 |
| advisor2  | demo123 | 理财顾问   | 李理财 |
| compliance1 | demo123 | 合规专员 | 王合规 |
| manager1  | demo123 | 营业部经理 | 赵经理 |

## 可试异常的四类单据

| 核查单 | 场景 | 如何触发异常 |
|--------|------|-------------|
| CHK-001 | **正常流转** | 用 advisor1 登录 → 提交 → compliance1 复核（需先上传 review_evidence 附件）→ manager1 确认（需上传 confirm_evidence）→ 正常办结 |
| CHK-002 | **缺材料** | 用 advisor1 登录 → 直接提交 → 被拦截，提示"缺少异常材料附件" |
| CHK-003 | **超时/逾期** | 用 compliance1 登录 → 尝试复核 → 被拦截，提示"已超过截止日期 2026-06-01" |
| CHK-004 | **退回补正/状态冲突** | 用 advisor1 登录 → 尝试提交时传 version=1（实际已是 version=2）→ 被拦截，提示版本冲突 |

其他演示数据：
- CHK-005：已办结参考案例
- CHK-006：复核中，合规专员可正常复核（需上传 review_evidence）
- CHK-007/008/009/010：批量操作演示，其中 CHK-008 缺材料、CHK-009 有版本冲突

## 核心流程

```
异常交易触发 → 理财顾问核查登记 → 提交
  → 合规专员复核 → 通过 → 营业部经理确认 → 办结
  → 合规专员复核 → 退回补正 → 理财顾问修改后重新提交
  → 任何环节异常（缺材料/超时/缺证据） → 停队列 + 同步异常原因
```

## 后端校验规则

后端对每个状态变更请求做五重校验，不依赖前端按钮：

1. **角色校验**：当前用户角色必须匹配操作所需角色
2. **处理人校验**：当前用户必须是核查单的 current_handler
3. **状态校验**：核查单状态必须允许当前操作
4. **版本校验**：请求中的 version 必须与数据库当前 version 一致（乐观锁）
5. **必填证据校验**：提交需 abnormal_material + registration_evidence，复核需 review_evidence，确认需 confirm_evidence

校验失败时自动记录 abnormal_reason，返回 409 Conflict。

## 批量操作

- 支持批量提交/复核/确认
- 部分成功：逐条返回成功/失败及原因
- 失败项可重试

## 离线台账

- 导入批次号 + 来源 + 差异记录
- 检测并拦截：重复回填、线上线下冲突、覆盖请求
- 回填操作支持部分成功

## 端口约定

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | 3104 | SvelteKit dev server |
| 后端 | 8104 | NestJS API server |
| CORS | - | 后端白名单 http://localhost:3104 |

## 项目结构

```
backend/
  src/
    main.ts              # 入口，端口 8104，CORS，/api 前缀
    app.module.ts        # 根模块
    database/            # better-sqlite3 数据库服务
    auth/                # 认证模块（Token + Guard + @User 装饰器）
    checks/              # 核查单 CRUD + 状态流转
    batch/               # 批量操作
    ledger/              # 离线台账导入/回填
    attachments/         # 附件管理
    audit/               # 处理记录/异常原因查询
    shared/              # 共享类型 + toCamelCase 转换
  seed.ts                # 种子数据脚本
  data/app.db            # SQLite 数据库文件（seed 后生成）

frontend/
  src/
    routes/              # SvelteKit 路由
      +page.svelte       # 工作台首页
      checks/+page.svelte       # 核查单列表
      checks/[id]/+page.svelte  # 核查单详情
      batch/+page.svelte        # 批量处理
      ledger/+page.svelte       # 离线台账
    lib/
      api.ts             # API 客户端
      stores.ts          # Svelte stores
      types.ts           # TypeScript 类型
      components/        # UI 组件
```
