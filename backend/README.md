# 政务证照领取系统 - 后端

## 启动说明

### 1. 安装依赖
```bash
cd backend
npm install
```

### 2. 启动开发服务器
```bash
npm run start:dev
```
服务将在 **http://localhost:8007** 启动

### 3. 初始化种子数据
种子数据会在应用启动时自动执行。如需手动执行：
```bash
npm run seed
```

### 4. 演示账号

| 用户名 | 密码 | 姓名 | 角色 | 部门 |
|--------|------|------|------|------|
| clerk01 | 123456 | 张晓华 | WINDOW_CLERK(窗口受理员) | 综合受理窗口 |
| officer01 | 123456 | 李明远 | APPROVAL_OFFICER(审批科员) | 证照审批科 |
| manager01 | 123456 | 王国栋 | HALL_MANAGER(大厅负责人) | 政务服务大厅 |

### 5. API 前缀
所有接口统一前缀: `/api`

### 6. CORS
允许来源: `http://localhost:3007`

### 7. 数据库
SQLite 数据库文件: `backend/data/gov-cert.db`
