# 工程监理公司-月底集中处理见证取样单系统

见证取样单全流程管理系统，覆盖登记员发起、审核主管办理、复核负责人归档的完整链路。

## 技术栈

- 前端：Nuxt 3 + TypeScript（端口 3007）
- 后端：Go Fiber + SQLite（端口 8007）

## 快速启动

### 后端

```bash
cd backend
go run main.go
```

服务启动后监听 `http://localhost:8007`

### 前端

```bash
cd frontend
npm install
npm run dev
```

开发服务器启动后访问 `http://localhost:3007`

## 角色说明

| 角色 | 用户名 | 职责 |
|------|--------|------|
| 见证取样登记员 | zhangsan | 发起/补正见证取样单 |
| 见证取样审核主管 | lisi | 审核办理 |
| 工程监理公司复核负责人 | wangwu | 复核归档 |

## 状态流转

```
草稿(draft) → 待审核主管办理(pending_supervisor) → 待复核负责人复核(pending_reviewer) → 已归档(archived)
                ↑                    ↓
                └── 退回补正(returned) ←┘
```

列表按"草稿""待复核""已归档"三组展示：
- 草稿组：草稿 + 退回补正
- 待复核组：待审核主管办理 + 待复核负责人复核
- 已归档组：已归档

## API 概览

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/auth/login | 登录 |
| GET | /api/auth/me | 当前用户 |
| GET | /api/forms | 见证取样单列表 |
| GET | /api/forms/stats | 统计数据 |
| GET | /api/forms/:id | 见证取样单详情 |
| POST | /api/forms | 新建见证取样单 |
| PUT | /api/forms/:id | 编辑见证取样单 |
| DELETE | /api/forms/:id | 删除见证取样单 |
| POST | /api/forms/:id/submit | 提交 |
| POST | /api/forms/:id/process | 审核办理 |
| POST | /api/forms/:id/review | 复核归档 |
| POST | /api/forms/:id/return | 退回 |
| POST | /api/batch/process | 批量处理 |
| GET | /api/audit/:formId | 审计日志 |
| GET | /api/export | 导出CSV |
