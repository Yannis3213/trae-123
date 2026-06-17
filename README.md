# 口腔连锁门诊-月底集中处理预约记录系统

## 项目简介

多角色协同处理口腔门诊预约记录的流程化管理系统，实现从预约录入、医生核对到院长确认的全链路可追溯管理。

## 技术栈

- **前端**：React 18 + TypeScript + Rsbuild + TailwindCSS
- **后端**：Python 3.10 + Flask 3.x + SQLite3
- **状态管理**：Zustand
- **路由**：React Router 6
- **图标**：Lucide React

## 端口约定

| 服务 | 端口 |
|------|------|
| 前端 | 3006 |
| 后端 | 8006 |

## CORS 白名单

- `http://localhost:3006`

## 接口地址

所有 API 接口前缀：`http://localhost:8006/api`

| 方法 | 路由 | 说明 |
|------|------|------|
| POST | `/auth/login` | 用户登录 |
| GET | `/appointments` | 获取预约记录列表 |
| GET | `/appointments/:id` | 获取预约记录详情 |
| POST | `/appointments/:id/status` | 变更预约状态 |
| POST | `/appointments/batch/status` | 批量变更状态 |
| POST | `/appointments/:id/evidence` | 上传证据附件 |
| GET | `/appointments/:id/exceptions` | 获取异常日志 |
| GET | `/statistics` | 获取统计数据 |

## 演示账号

演示密码统一为：`123456`

| 角色 | 用户名 | 权限 |
|------|--------|------|
| 前台顾问 | `frontdesk` | 维护入口数据、提交「待分派」 |
| 口腔医生 | `dentist` | 核对预约过程、提交「已转办」 |
| 门店院长 | `director` | 确认处理结果、提交「已回访」 |

## 状态流转

```
待分派 → 已转办 → 已回访
   ↑        ↑        ↑
  前台     医生      院长
```

**禁止操作**：
- 跨角色操作（如前台直接转已回访）
- 逆向状态变更（如已回访 → 已转办）
- 跳变状态（如待分派 → 已回访）
- 重复提交相同状态变更

## 异常入口

系统内置异常拦截机制，以下操作会触发异常日志记录：

| 异常类型 | 触发场景 |
|---------|----------|
| `missing_evidence` | 缺少必要证据时提交状态变更 |
| `unauthorized` | 跨角色操作 |
| `old_version` | 数据版本冲突 |
| `status_conflict` | 不符合状态流转顺序 |
| `duplicate_submit` | 重复提交相同状态 |

异常日志仅作为证据展示，不替代详情页的真实处理结果。

## 本地启动

### 1. 初始化数据库

```bash
cd backend
pip install -r requirements.txt
python -c "from database import init_db; init_db()"
```

或者直接运行后端服务，首次启动会自动初始化数据库：

```bash
cd backend
python app.py
```

### 2. 启动后端服务

```bash
cd backend
pip install -r requirements.txt
python app.py
```

后端服务将在 `http://localhost:8006` 启动

### 3. 启动前端服务

```bash
# 在项目根目录
npm install
npm run dev
```

前端服务将在 `http://localhost:3006` 启动

### 4. 访问系统

打开浏览器访问 `http://localhost:3006`，使用演示账号登录即可。

## 快速启动脚本

### 后端（新开终端）

```bash
cd backend && pip install -r requirements.txt && python app.py
```

### 前端（新开终端）

```bash
npm install && npm run dev
```

## 项目结构

```
.
├── backend/                    # 后端服务
│   ├── app.py                  # Flask 主应用
│   ├── database.py             # 数据库操作
│   ├── middleware.py           # 权限校验中间件
│   ├── schema.sql              # 数据库初始化脚本
│   ├── requirements.txt        # Python 依赖
│   └── app.db                  # SQLite 数据库文件（自动生成）
├── src/                        # 前端源码
│   ├── components/             # 通用组件
│   │   ├── Navbar.tsx          # 顶部导航栏
│   │   ├── StatusTag.tsx       # 状态标签
│   │   ├── WarningDot.tsx      # 预警标识
│   │   ├── EvidenceCard.tsx    # 证据卡片
│   │   ├── Timeline.tsx        # 处理轨迹时间轴
│   │   ├── StatusActionModal.tsx   # 状态操作弹窗
│   │   └── BatchResultToast.tsx    # 批量结果通知
│   ├── pages/                  # 页面组件
│   │   ├── Login.tsx           # 登录页
│   │   ├── AppointmentList.tsx # 预约记录队列
│   │   └── AppointmentDetail.tsx   # 预约记录详情
│   ├── hooks/                  # 自定义 Hooks
│   │   └── usePermission.ts    # 权限判断 Hook
│   ├── store/                  # 状态管理
│   │   └── authStore.ts        # 认证状态
│   ├── types/                  # TypeScript 类型定义
│   │   └── index.ts
│   ├── utils/                  # 工具函数
│   │   └── api.ts              # API 封装
│   ├── App.tsx                 # 应用入口
│   ├── index.tsx               # 渲染入口
│   └── index.css               # 全局样式
├── index.html                  # HTML 模板
├── rsbuild.config.ts           # Rsbuild 配置
├── tailwind.config.js          # TailwindCSS 配置
├── tsconfig.json               # TypeScript 配置
├── package.json                # npm 依赖
└── README.md                   # 项目说明
```

## 核心功能说明

### 1. 预约记录队列

- 第一屏展示所有预约记录列表
- 显示到期预警（正常/临期/逾期）
- 支持按状态筛选和关键词搜索
- 支持批量选择和批量处理
- 右侧侧栏展示证据摘要和快速统计

### 2. 预约记录详情

- 处理时序轨迹时间轴，清晰展示前台→医生→院长的处理顺序
- 每个节点显示操作人、角色、时间、备注
- 证据附件管理
- 异常日志侧栏（仅作证据展示）
- 状态操作按钮（根据角色和当前状态动态显示/禁用）

### 3. 权限控制

- 前端权限判断：根据登录角色和当前状态动态禁用操作按钮
- 后端权限校验：状态变更时拦截重复提交、跨角色操作和不符合顺序的状态变更
- 版本号机制：防止并发修改导致的数据冲突

### 4. 批量处理

- 按单据返回处理结果
- 失败原因清晰说明（缺证据/越权/旧版本/状态冲突）
- 右下角弹窗展示批量处理结果汇总

### 5. 到期预警

- 正常：截止时间 > 2 天
- 临期：截止时间 ≤ 2 天
- 逾期：已超过截止时间
- 节点超时落到具体责任人

### 6. 统计数据

- 基于持久化记录计算，不另算一套
- 状态统计、角色统计、预警统计
- 超时责任人统计

## 注意事项

1. SQLite 数据库文件位于 `backend/app.db`，删除后重新启动会自动初始化
2. 首次启动后端会自动创建数据库和演示数据
3. 演示环境密码统一为 `123456`，生产环境请修改
4. 异常日志会记录所有被拦截的操作，可在详情页查看
