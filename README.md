# 三甲医院医务部 - 历史记录追溯会诊申请单系统

## 一、系统概述

本系统用于三甲医院医务部对会诊申请单的历史记录追溯与全流程管理，覆盖三条业务线：
- **会诊申请单登记**：科室秘书发起会诊申请
- **过程核验**：质控医生接单并核验会诊过程
- **复核归档**：医务部主任验收通过并完成归档

按岗位进行队列划分与权限控制，支持原记录与补录记录的对比追溯。

---

## 二、数据库初始化

系统使用本地 SQLite 数据库，数据文件位于 `backend/data/consultation.db`。

### 初始化步骤

1. 进入后端目录并安装依赖：
```bash
cd backend
npm install
```

2. 执行数据库初始化脚本（自动建表并灌入种子数据）：
```bash
npm run init-db
```

执行成功后，控制台会输出：
```
数据库初始化完成！
共创建 5 个用户账号
共创建 13 个科室
共创建 8 条会诊申请单
```

> ⚠️ 初始化脚本会删除已存在的数据库文件并重建，请谨慎操作。

### 数据表结构

| 表名 | 说明 |
|------|------|
| `users` | 用户账号表（含角色、科室字段） |
| `departments` | 科室字典表 |
| `consultation_forms` | 会诊申请单主表 |
| `supplementary_records` | 补录/修改记录表 |
| `operation_logs` | 操作日志表（全流程追溯） |

---

## 三、演示账号

所有演示账号密码统一为：`123456`

| 角色 | 用户名 | 姓名 | 所属科室 |
|------|--------|------|----------|
| 科室秘书 | `dept_secretary_01` | 张秘书 | 心内科 |
| 科室秘书 | `dept_secretary_02` | 李秘书 | 神经内科 |
| 质控医生 | `qc_doctor_01` | 王质控 | 医务部 |
| 质控医生 | `qc_doctor_02` | 赵质控 | 医务部 |
| 医务部主任 | `director_01` | 孙主任 | 医务部 |

### 各角色权限说明

- **科室秘书**：发起会诊申请、查看本人发起的申请单、不能处理状态
- **质控医生**：查看所有待接单/已接单据、接单、编辑排班/结果字段、核验通过（提交医务部主任复核）
- **医务部主任**：查看核验通过/已归档单据、接单、验收通过并复核归档

---

## 四、本地启动方式

### 前置要求
- Node.js >= 16
- npm >= 8

### 端口说明
| 服务 | 端口 | 地址 |
|------|------|------|
| 前端（Astro + React Islands） | 3003 | http://localhost:3003 |
| 后端（Koa + SQLite） | 8003 | http://localhost:8003 |

### 步骤一：启动后端服务（新开一个终端）

```bash
cd backend
npm install          # 首次运行需安装
npm run init-db      # 首次运行需初始化数据库
npm start
```

启动成功后看到：
```
=========================================
  会诊申请单系统后端服务启动成功
  服务地址: http://localhost:8003
  允许来源: http://localhost:3003
=========================================
```

### 步骤二：启动前端服务（新开一个终端）

```bash
cd frontend
npm install          # 首次运行需安装
npm start
```

启动成功后访问：**http://localhost:3003**

### 步骤三：CORS 与请求地址同步说明

- 后端已通过 `@koa/cors` 配置允许来源 `http://localhost:3003`
- 前端 API 请求统一走 `http://localhost:8003`，在 `frontend/src/utils/api.ts` 中的 `API_BASE` 常量维护
- 如需修改端口：
  - 后端端口：修改 `backend/config/index.js` 的 `PORT`
  - 前端端口：修改 `frontend/astro.config.mjs` 的 `server.port`
  - CORS 来源：修改 `backend/config/index.js` 的 `FRONTEND_ORIGIN`
  - 前端请求地址：修改 `frontend/src/utils/api.ts` 的 `API_BASE`

---

## 五、常见异常处理

### 1. 后端启动报 `Module not found`
```
原因：未安装依赖
处理：cd backend && npm install
```

### 2. 前端启动报 `Cannot find module 'astro'`
```
原因：未安装依赖
处理：cd frontend && npm install
```

### 3. 登录时提示「认证令牌无效或已过期」
```
原因：JWT Token 过期或被篡改
处理：重新登录获取新 Token
```

### 4. 登录时提示「用户名或密码错误」
```
原因：账号密码不正确 / 数据库未初始化
处理：
  - 检查账号密码是否匹配演示账号
  - 执行 cd backend && npm run init-db 重新初始化数据库
```

### 5. 前端请求报 `Network Error` 或 CORS 错误
```
原因：后端未启动 / CORS 配置不匹配
处理：
  - 确认后端 8003 端口已启动
  - 确认 backend/config/index.js 中 FRONTEND_ORIGIN 与前端地址一致
  - 确认 frontend/src/utils/api.ts 中 API_BASE 指向正确后端地址
```

### 6. 操作时提示「权限不足」
```
原因：当前角色无此操作权限
处理：切换到对应角色的账号登录。例如只有质控医生可以「核验通过」，只有医务部主任可以「复核归档」。
```

### 7. 列表页看不到数据
```
原因：角色过滤了队列
处理：科室秘书只能看到自己发起的申请单；质控医生看到待接单/已接单据；医务部主任看到核验通过/已归档单据。切换不同角色账号查看不同队列。
```

### 8. SQLite 数据库锁（database is locked）
```
原因：多个进程同时访问数据库
处理：关闭其他可能占用数据库文件的程序，或重启后端服务
```

---

## 六、项目结构

```
.
├── backend/                        # 后端服务（Koa + SQLite）
│   ├── app.js                      # 服务入口
│   ├── package.json
│   ├── config/
│   │   └── index.js                # 端口、JWT、CORS 配置
│   ├── db/
│   │   └── index.js                # SQLite 连接
│   ├── data/
│   │   └── consultation.db         # SQLite 数据库文件（init-db 后生成）
│   ├── middleware/
│   │   └── auth.js                 # JWT 认证与角色权限中间件
│   ├── routes/
│   │   ├── auth.js                 # 登录接口
│   │   └── consultation.js         # 会诊申请单 CRUD、状态流转接口
│   └── scripts/
│       └── init-db.js              # 数据库建表与种子数据脚本
│
└── frontend/                       # 前端（Astro + React Islands）
    ├── astro.config.mjs            # Astro 配置（含 3003 端口）
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── layouts/
        │   └── BaseLayout.astro
        ├── pages/
        │   └── index.astro         # 应用入口页面
        ├── components/             # React Islands 组件
        │   ├── App.tsx             # 应用容器（登录/列表/详情路由）
        │   ├── LoginPage.tsx       # 登录页
        │   ├── ListPage.tsx        # 申请单列表页（多维度筛选）
        │   └── DetailPage.tsx      # 申请单详情页（原记录+补录+操作记录）
        └── utils/
            └── api.ts              # 请求封装、常量字典
```

---

## 七、业务流程说明

```
科室秘书发起申请 → [会诊申请单登记] 待接单
        ↓
质控医生接单 → [过程核验] 已接单
        ↓
质控医生核验通过 → [复核归档] 核验通过
        ↓
医务部主任验收通过 → [复核归档] 验收通过（归档完成）
```

流程中任意节点均可补录/修改排班、结果等字段，系统会记录原值与补录值，并在详情页中并列展示，保证历史可追溯。
