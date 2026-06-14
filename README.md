# 生鲜超市-月底集中处理损耗记录系统

## 技术栈

- 前端：React 18 + Rsbuild + TypeScript + Tailwind CSS + Zustand
- 后端：Node.js + Fastify + TypeScript
- 数据库：SQLite（项目内本地文件 `data/loss_records.db`）
- 前端端口：3106
- 后端端口：8106

## 启动命令

```bash
# 安装依赖
npm install

# 初始化数据库
npm run db:init

# 导入演示数据
npm run db:seed

# 同时启动前端和后端（开发模式）
npm run dev

# 或分别启动
npm run dev:backend   # 后端 http://localhost:8106
npm run dev:frontend  # 前端 http://localhost:3106
```

## SQLite 初始化

数据库文件位于 `data/loss_records.db`，首次启动后端时会自动创建并执行迁移。

手动初始化：
```bash
npm run db:init
```

清除并重新导入演示数据：
```bash
npm run db:seed
```

## 演示账号

| 账号 | 姓名 | 角色 | 权限 |
|------|------|------|------|
| clerk01 | 采购员张三 | 损耗登记员 | 发起损耗记录、补正材料、重新提交 |
| supervisor01 | 门店主管李四 | 损耗审核主管 | 审核办理损耗记录、退回补正 |
| reviewer01 | 区域督导王五 | 生鲜超市复核负责人 | 复核归档、终审确认 |

## 四类异常样例

### 1. 正常流转
- 损耗登记员创建记录 → 提交 → 审核主管通过 → 复核负责人归档
- 演示数据：SH-2026-0011（阿根廷红虾，已归档完整流程）

### 2. 缺材料
- 提交时必填证据附件缺失，后端拦截返回 422 错误
- 演示数据：SH-2026-0003（澳洲和牛M5，待提交但无附件）
- 演示数据：SH-2026-0006（冰鲜虾仁，已退回因缺少照片证据）

### 3. 超时/逾期
- 记录超过截止时间未处理，预警区显示为逾期
- 演示数据：SH-2026-0012（挪威三文鱼排，已超截止时间）
- 到期预警页面可查看正常/临期/逾期分组

### 4. 退回补正/状态冲突
- 主管退回 → 登记员补正重新提交 → 可能遇到版本冲突
- 演示数据：SH-2026-0008（智利车厘子，重新提交状态）
- 演示数据：SH-2026-0007（法国鹅肝，已退回需补充审批文件）
- 旧版本提交会返回 409 版本冲突错误

## API 端点

### 认证
- `POST /api/auth/login` - 登录
- `GET /api/auth/me` - 获取当前用户

### 损耗记录
- `GET /api/records` - 列表（支持 status, module, group, keyword 筛选）
- `GET /api/records/:id` - 详情
- `POST /api/records` - 新建
- `PUT /api/records/:id/submit` - 提交
- `PUT /api/records/:id/approve` - 审核通过
- `PUT /api/records/:id/reject` - 退回
- `PUT /api/records/:id/resubmit` - 重新提交
- `PUT /api/records/:id/archive` - 归档
- `PUT /api/records/:id/supplement` - 补正材料
- `POST /api/records/batch` - 批量处理

### 其他
- `GET /api/records/:id/audit-trail` - 审计轨迹
- `GET /api/warnings` - 到期预警
- `GET /api/stats` - 统计数据

## 后端校验规则

| 异常类型 | HTTP 状态码 | 触发条件 |
|----------|-------------|----------|
| 权限不足 | 403 | 角色不匹配当前节点所需角色 |
| 状态冲突 | 409 | 记录状态已变更或版本号不匹配 |
| 材料缺失 | 422 | 必填附件/字段缺失 |
