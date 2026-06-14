# 光伏运维公司 - 批量导入后校验备件更换单系统

## 技术栈

- 前端：React 18 + TypeScript + Vite + TailwindCSS + Zustand（端口 3103）
- 后端：Rust + Poem + SQLx + SQLite（端口 8103）

## 启动命令

### 后端

```bash
cd backend
cargo run
```

服务启动在 http://localhost:8103

### 前端

```bash
cd frontend
npm install
npm run dev
```

服务启动在 http://localhost:3103，API 请求自动代理至 http://localhost:8103

## 端口说明

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | 3103 | React + Vite 开发服务器 |
| 后端 | 8103 | Rust Poem API 服务 |
| CORS | - | 白名单 http://localhost:3103 |

## 角色说明

| 角色 | 默认用户 | 职责 |
|------|----------|------|
| 站点巡检员 | inspector-001 / 张巡检 | 登记更换单、重新提交退回单据 |
| 运维工程师 | engineer-001 / 李工程师 | 过程核验、审核/退回 |
| 区域负责人 | manager-001 / 王负责人 | 复核归档、同步/退回 |
