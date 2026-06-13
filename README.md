# 工程监理公司 - 批量导入后校验进度报告系统

## 技术栈

- **前端**：SvelteKit 5 + TailwindCSS + Vite，端口 3101
- **后端**：NestJS + TypeScript，端口 8101
- **数据库**：SQLite（better-sqlite3），本地运行

## 启动命令

```bash
# 启动后端（端口 8101）
cd backend
npm install
npm run seed
npm run start:dev

# 启动前端（端口 3101，新终端）
cd frontend
npm install
npm run dev
```

访问 http://localhost:3101

## 角色说明

| 角色 | 用户 | 权限 |
|------|------|------|
| 进度登记员 | 张监理（u1） | 发起/补正进度报告 |
| 进度审核主管 | 李主管（u2） | 审核进度报告、退回补正 |
| 复核负责人 | 王总监（u3） | 复核归档、退回补正 |

## 状态流转

草稿 → 待审核 → 待复核 → 已归档（退回可回退到草稿补正）

## 端口配置

- 前端开发服务器：3101
- 后端 API 服务器：8101
- CORS 白名单：http://localhost:3101
- API 代理：前端 /api 请求代理到 http://localhost:8101
