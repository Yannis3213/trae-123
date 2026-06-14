# 农业合作社-批量导入后校验采收记录系统

一套能追责、能退回、能复核的采收记录管理系统。

## 系统架构

- **前端**: React + Rsbuild (端口 3010)
- **后端**: Node.js + NestJS (端口 8010)
- **数据库**: SQLite

## 功能模块

### 业务区三模块
1. **采收记录登记** - 田间管理员建单、采收预约新增
2. **过程核验** - 农技员推进、分级入库补正
3. **复核归档** - 合作社主任复核、销售交接复核

### 角色系统
- **田间管理员** - 建单、补录采收记录
- **农技员** - 接单、验收、退回
- **合作社主任** - 复核、归档

### 状态流转
待接单 → 已接单 → 验收通过 → 复核通过 → 已归档
↳ 缺材料
↳ 逾期
↳ 退回补正

## 快速启动

### 后端
```bash
cd backend
npm install
npm run seed
npm run start:dev
```
后端服务: http://localhost:8010

### 前端
```bash
cd frontend
npm install
npm run dev
```
前端服务: http://localhost:3010

## API 端口配置
- 前端请求地址: `http://localhost:8010`
- 后端监听端口: `8010`
- CORS 白名单: `http://localhost:3010`
