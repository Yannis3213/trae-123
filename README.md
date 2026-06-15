# 餐饮连锁总部 - 月底集中处理巡检整改单系统

## 项目概述

本系统围绕餐饮连锁总部的月底集中处理巡检整改单业务，将**巡检整改单登记、过程核验、复核归档**三段证据落地为完整的工作流系统。主工作区按三个阶段组织，状态、证据和异常原因在各区域同步更新。

### 核心流程

| 阶段 | 说明 | 负责角色 |
|------|------|----------|
| 巡检整改单登记 | 门店店长录入巡检问题、整改措施、上传证据 | 门店店长 |
| 过程核验 | 品控专员核对整改过程和证据的真实性、完整性 | 品控专员 |
| 复核归档 | 营运经理确认最终结果，归档销项 | 营运经理 |

### 状态流转

```
待提交(draft) → 已提交(submitted) → 已核验(verified) → 已归档(archived)
     ↑                                            ↓
     └──────── 已退回(rejected) ←────────────────┘
                    ↓
              重新提交(resubmitted) → 已提交(submitted) → ...
```

## 技术栈

- **前端**: Solid.js + Vite（端口 3010）
- **后端**: Rust + Rocket + SQLite（端口 8010）
- **数据库**: SQLite（项目内本地文件 `backend/data/requisitions.db`）
- **CORS**: 后端白名单 `http://localhost:3010`

## 快速启动

### 1. 启动后端

```bash
cd backend
cargo run
```

后端将在 `http://localhost:8010` 启动，首次运行自动初始化 SQLite 数据库和种子数据。

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端将在 `http://localhost:3010` 启动，API 请求通过 Vite 代理转发到后端。

## SQLite 种子数据

系统首次启动时自动执行种子数据初始化，包含：

### 演示账号

| 用户名 | 密码 | 角色 | 姓名 | 门店 |
|--------|------|------|------|------|
| `store_manager` | `123456` | 门店店长 | 张店长 | 朝阳旗舰店 |
| `store_manager2` | `123456` | 门店店长 | 李店长 | 海淀万达店 |
| `qc_specialist` | `123456` | 品控专员 | 王品控 | - |
| `ops_manager` | `123456` | 营运经理 | 赵营运经理 | - |

### 四类演示数据

| 编号 | 标题 | 门店 | 优先级 | 状态 | 阶段 | 到期状态 |
|------|------|------|--------|------|------|----------|
| r001 | 后厨卫生巡检整改 | 朝阳旗舰店 | 高 | 待提交 | 登记 | 正常 |
| r002 | 食品安全存储巡检整改 | 朝阳旗舰店 | 高 | 已提交 | 核验 | 临期 |
| r003 | 前厅服务标准巡检整改 | 海淀万达店 | 中 | 已退回 | 登记 | 逾期 |
| r004 | 消防安全设备巡检整改 | 海淀万达店 | 紧急 | 已核验 | 归档 | 正常 |

### 补正入口

- **API 补正**: `POST http://localhost:8010/api/seed/reset` — 重置种子数据到初始状态
- **前端补正**: 点击列表页「重置演示数据」按钮
- **手动补正**: 删除 `backend/data/requisitions.db` 文件后重启后端

## API 说明

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 登录 |
| GET | `/api/users` | 获取用户列表 |
| GET | `/api/requisitions` | 整改单列表（支持筛选） |
| GET | `/api/requisitions/:id` | 整改单详情 |
| POST | `/api/requisitions` | 创建整改单 |
| PUT | `/api/requisitions/:id` | 更新整改单 |
| POST | `/api/requisitions/:id/action` | 状态变更（提交/核验/复核/退回） |
| POST | `/api/requisitions/batch` | 批量操作 |
| GET | `/api/requisitions/:id/logs` | 操作记录 |
| GET | `/api/requisitions/stats` | 统计数据 |
| POST | `/api/seed/reset` | 重置种子数据 |

### 筛选参数

`GET /api/requisitions` 支持以下查询参数：

- `status` — 状态筛选（draft / submitted / verified / archived / rejected / pending_submit / resubmit）
- `stage` — 阶段筛选（registration / verification / archive）
- `responsible_person` — 责任人
- `priority` — 优先级（critical / high / medium / low）
- `deadline_from` / `deadline_to` — 截止时间范围
- `store_name` — 门店名称
- `keyword` — 关键词搜索（标题/类别）

## 业务规则

### 角色权限

| 操作 | 门店店长 | 品控专员 | 营运经理 |
|------|----------|----------|----------|
| 创建整改单 | ✅ | - | - |
| 编辑/提交 | ✅ | - | - |
| 核验通过 | - | ✅ | - |
| 退回（核验阶段） | - | ✅ | - |
| 复核归档 | - | - | ✅ |
| 退回（复核阶段） | - | - | ✅ |

### 批量操作失败原因

批量操作逐单处理，失败原因包含：

- **缺证据**: 整改单未上传整改证据
- **越权**: 当前角色无权执行此操作
- **状态冲突**: 当前单据状态不允许此操作
- **旧版本**: 单据版本号已被其他操作更新

### 到期预警

| 状态 | 条件 | 标签颜色 |
|------|------|----------|
| 正常 | 截止时间 > 3天 | 绿色 |
| 临期 | 截止时间 ≤ 3天 | 黄色 |
| 逾期 | 截止时间已过 | 红色 |

逾期和临期节点超时责任落实到整改单责任人。

## 端口与 CORS 配置

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | 3010 | Vite dev server |
| 后端 | 8010 | Rocket server |

- 后端 CORS 允许来源: `http://localhost:3010`
- 前端 Vite 代理: `/api` → `http://localhost:8010`
