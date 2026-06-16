# 仓储配送中心-月底集中处理出库单系统

> 专为月底集中处理出库单设计的仓储作业系统，支持拣货任务、复核打包、出库交接全流程操作，围绕出库单组织批量结果、审计轨迹、列表和详情。

## 技术栈

- **前端**：Vue 3 + Vite
- **后端**：Python + Django Ninja + SQLite
- **数据库**：SQLite（项目内本地文件）

## 端口配置

| 服务 | 端口 | 地址 |
|------|------|------|
| 前端 | 3006 | http://localhost:3006 |
| 后端 API | 8006 | http://localhost:8006/api |
| API 文档 | 8006 | http://localhost:8006/api/docs |

## 目录结构

```
trae-123-6/
├── backend/                    # 后端项目
│   ├── db.sqlite3             # SQLite 数据库文件（初始化后生成）
│   ├── init_db.py             # 数据库初始化脚本
│   ├── manage.py              # Django 管理命令
│   ├── requirements.txt       # Python 依赖
│   ├── settings.py            # Django 配置
│   ├── urls.py                # 路由配置
│   └── warehouse/             # 仓储应用
│       ├── models.py          # 数据模型
│       ├── api.py             # API 接口
│       └── migrations/        # 数据库迁移
└── frontend/                   # 前端项目
    ├── index.html
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── main.js
        ├── App.vue
        ├── styles.css
        ├── api/index.js       # API 封装
        ├── router/index.js    # 路由
        └── views/             # 页面组件
            ├── OrderList.vue  # 出库单列表
            └── OrderDetail.vue # 出库单详情
```

## 快速开始

### 1. 后端启动

```bash
cd backend

# 安装依赖
pip install -r requirements.txt

# 数据库迁移（首次运行）
python manage.py makemigrations warehouse
python manage.py migrate

# 初始化演示数据（包含异常场景样例）
python init_db.py

# 启动服务（端口 8006）
python manage.py runserver 0.0.0.0:8006
```

### 2. 前端启动

```bash
cd frontend

# 安装依赖
npm install

# 启动开发服务（端口 3006）
npm run dev
```

### 3. 访问系统

- 前端页面：http://localhost:3006
- API 文档：http://localhost:8006/api/docs

## CORS 配置

后端已开启 CORS 全域名白名单（`CORS_ALLOW_ALL_ORIGINS = True`），允许所有来源的跨域请求。

前端 Vite 开发服务器已配置 `/api` 代理到后端 8006 端口，无需额外配置即可联调。

**CORS 配置详情**（backend/settings.py）：
- 允许方法：GET, POST, PUT, PATCH, DELETE, OPTIONS
- 允许请求头：所有
- 允许来源：所有

## 演示账号

| 角色 | 账号 | 姓名 | 职责 |
|------|------|------|------|
| 库管员 | warehouse_keeper_01 | 李库管 | 拣货、复核、交接操作 |
| 库管员 | warehouse_keeper_02 | 王库管 | 拣货、复核、交接操作 |
| 仓储主管 | supervisor_01 | 张主管 | 退回审核（仓储环节） |
| 运营经理 | manager_01 | 赵经理 | 退回审核、归档（运营环节） |

> 在页面右上角可以切换当前登录角色，体验不同角色的权限差异。

## 出库单状态

| 状态 | 说明 |
|------|------|
| 待提交 | 正常流程中的单据 |
| 已退回 | 被审核退回，需要补正 |
| 重新提交 | 补正后重新提交的单据 |

## 处理环节

| 环节 | 说明 |
|------|------|
| 拣货任务 | 从货架拣取商品 |
| 复核打包 | 二次核对并打包 |
| 出库交接 | 与配送方交接出库 |

## 异常场景入口

初始化脚本已生成 12 张覆盖各种场景的出库单：

| 场景 | 出库单号 | 说明 |
|------|----------|------|
| 缺证据 | CK20260601004 | 库存不足待补货，已逾期，无证据 |
| 逾期 | CK20260601004 | 截止时间已过6小时 |
| 逾期 | CK20260601012 | 已退回且逾期，库存盘点中 |
| 退回补正 | CK20260601005 | 拣货缺件2个，在复核环节退回 |
| 退回补正 | CK20260601008 | 交接凭证缺失+复核差异，在交接环节退回 |
| 重新提交 | CK20260601006 | 补正后重新提交，当前在复核环节 |
| 重新提交 | CK20260601010 | 重新提交，当前在拣货环节 |
| 状态冲突 | CK20260601005 | 已退回状态但停留在复核环节 |
| 紧急预警 | CK20260601002 | 12小时内截止，紧急 |
| 紧急预警 | CK20260601011 | 6小时内截止，次日达专线 |

## 功能说明

### 月底出库单队列

- 顶部统计卡片：全部、待提交、已退回、重新提交、紧急、逾期
- 多维度筛选：状态、环节、预警等级、责任人、关键词搜索
- 批量操作：支持批量退回
- 预警等级：正常 / 预警 / 紧急 / 逾期，根据截止时间自动计算

### 出库单详情

- 基本信息 + 异常说明 + 退回原因
- 商品明细：计划数、拣货数、复核数
- 三环节流程进度条
- **拣货任务操作**：录入拣货数量、上传证据
- **复核打包操作**：录入复核数量、上传证据
- **出库交接操作**：确认交接、上传凭证
- 证据记录：按环节分类展示
- 审计轨迹：状态变更完整记录（从哪到哪、谁操作的、原因）
- 操作记录：所有操作动作流水

### 角色权限

- **库管员**：可执行拣货、复核、交接操作
- **仓储主管**：可执行退回操作（仓储环节）
- **运营经理**：可执行退回和归档操作（运营环节）
- 状态变更必须回到出库单本身，不能跳环节处理

## 主要 API 接口

| 接口 | 方法 | 说明 |
|------|------|------|
| `/api/orders` | GET | 出库单列表（支持筛选） |
| `/api/orders/{id}` | GET | 出库单详情（含明细、证据、日志） |
| `/api/orders/{id}/picking/submit` | POST | 提交拣货 |
| `/api/orders/{id}/review/submit` | POST | 提交复核 |
| `/api/orders/{id}/handover/submit` | POST | 提交出库交接 |
| `/api/orders/{id}/return` | POST | 退回单据 |
| `/api/orders/{id}/resubmit` | POST | 重新提交 |
| `/api/orders/batch-return` | POST | 批量退回 |
| `/api/statistics` | GET | 统计数据 |
| `/api/users` | GET | 用户列表 |
| `/api/status-log/{order_id}` | GET | 状态变更轨迹 |
| `/api/operation-log/{order_id}` | GET | 操作记录 |

## 重新初始化数据

如需重置数据库并重新生成样例数据：

```bash
cd backend
rm -f db.sqlite3
python manage.py makemigrations warehouse
python manage.py migrate
python init_db.py
```

## 设计特点

1. **围绕出库单组织**：所有列表、详情、统计、操作记录都以出库单为核心
2. **三环节操作闭环**：拣货、复核、交接每个环节都能修改状态、上传证据、记录异常
3. **审计完整**：状态变更有轨迹，操作有记录，谁做的、什么时候、原因都可追溯
4. **月底队列视角**：责任人、截止时间、预警等级、状态串成一张表，一目了然
5. **刷新后数据一致**：列表、详情、统计、操作记录同口径，刷新后继续查看同一单据
