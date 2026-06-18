# 餐饮连锁总部 - 批量导入后校验餐饮客诉单系统

## 系统说明

餐饮客诉单全生命周期管理系统，通过三核对联控（客诉处理、补偿登记、回访关闭）确保客诉单数据完整性与流程合规性。系统入口固定为「餐饮连锁总部-批量导入后校验餐饮客诉单系统」，角色边界落到页面和接口。

## 技术栈

| 层 | 技术 | 端口 |
|----|------|------|
| 前端 | Next.js 14 App Router + Tailwind CSS + Zustand | 3004 |
| 后端 | Rust + Rocket 0.5 + rusqlite + serde | 8004 |
| 数据库 | SQLite（本地文件 `backend/data/complaint.db`） | - |

CORS 白名单：`http://localhost:3004`  
前端 API 基址通过 Next.js rewrites 代理到 `http://localhost:8004/api`

## 快速启动

### 环境要求

- Node.js >= 18
- Rust >= 1.70（含 Cargo）
- SQLite3（rusqlite bundled 模式，无需额外安装）

### 启动后端

```bash
cd backend
cargo run
```

后端将在 `http://localhost:8004` 启动，首次运行自动创建 `data/complaint.db` 并写入 seed 数据。

### 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端将在 `http://localhost:3004` 启动。

## 演示账号

| 角色 | 用户名 | 密码 | 说明 |
|------|--------|------|------|
| 餐饮客诉登记员 | registrar01 | pass123 | 发起客诉单、补正退回单、批量导入 |
| 餐饮客诉审核主管 | reviewer01 | pass123 | 办理（审核）客诉单、退回补正 |
| 餐饮连锁总部复核负责人 | archiver01 | pass123 | 复核归档、查看全部单据、统计报表 |

登录页提供三个演示账号快捷按钮，点击即可登录（演示模式无需输入密码）。

## SQLite Seed 数据

首次启动时，`backend/src/db.rs` 中的 `seed_data()` 函数自动写入：

### 用户

| ID | 用户名 | 角色 | 显示名 |
|----|--------|------|--------|
| 1 | registrar01 | registrar | 客诉登记员-张三 |
| 2 | reviewer01 | reviewer | 审核主管-李四 |
| 3 | archiver01 | archiver | 复核负责人-王五 |

### 四类演示客诉单

| 编号 | 标题 | 状态 | 场景类型 | 说明 |
|------|------|------|----------|------|
| CP-2024-001 | 某门店食品质量问题 | 已归档 | 顺利 | 三核对完整，各环节一次通过 |
| CP-2024-002 | 某门店服务态度投诉 | 审核中 | 缺料 | 补偿登记缺少金额（compensation_amount 为 NULL） |
| CP-2024-003 | 某门店卫生问题投诉 | 已提交 | 超时 | 截止日期 2024-06-01 已过，未办理 |
| CP-2024-004 | 某门店退款纠纷 | 已退回 | 退回补正 | 审核主管退回，等待登记员补正 |

## 主链路

```
登记员发起 → 填写客诉处理入口数据 → 提交审核
→ 审核主管办理 → 填写补偿登记 → 审核通过
→ 复核负责人复核 → 填写回访关闭 → 归档
```

三核对联控规则：
- **提交**需客诉处理完整（客诉类型、内容、发生日期、门店名称）
- **审核通过**需补偿登记完整（补偿类型、金额、原因）
- **归档**需回访关闭完整（回访方式、结果、顾客满意度）

任一核对缺失则拦截推进，异常记录进审计备注。

## 补正入口

当客诉单被审核主管或复核负责人退回时：
1. 状态变为「已退回」（returned）
2. 审计轨迹记录退回原因和审计备注
3. 登记员在列表页点击「纠正」进入补正页
4. 补正页显示退回原因，允许修改客诉处理数据
5. 补正后重新提交，状态流转回「已提交」

## 权限边界

| 操作 | 登记员 | 审核主管 | 复核负责人 |
|------|--------|----------|------------|
| 发起客诉单 | ✅ | ❌ | ❌ |
| 补正退回单 | ✅ | ❌ | ❌ |
| 办理（审核） | ❌ | ✅ | ❌ |
| 退回补正 | ❌ | ✅ | ✅ |
| 复核归档 | ❌ | ❌ | ✅ |
| 查看本人单据 | ✅ | ✅ | ✅ |
| 查看全部单据 | ❌ | ❌ | ✅ |
| 批量导入 | ✅ | ❌ | ❌ |
| 统计概览 | ❌ | ❌ | ✅ |

## API 概览

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/auth/login | 登录（演示模式无需密码） |
| GET | /api/auth/me | 获取当前用户信息 |
| GET | /api/complaints | 客诉单列表（分页+筛选） |
| GET | /api/complaints/:id | 客诉单详情（含三核对子资源） |
| POST | /api/complaints | 创建客诉单 |
| PUT | /api/complaints/:id | 更新客诉单基本信息 |
| PUT | /api/complaints/:id/handling | 更新客诉处理数据 |
| PUT | /api/complaints/:id/compensation | 更新补偿登记数据 |
| PUT | /api/complaints/:id/return_visit | 更新回访关闭数据 |
| POST | /api/complaints/:id/submit | 登记员提交 |
| POST | /api/complaints/:id/process | 审核主管受理 |
| POST | /api/complaints/:id/approve | 审核主管通过 |
| POST | /api/complaints/:id/reject | 退回补正 |
| POST | /api/complaints/:id/review | 复核负责人受理 |
| POST | /api/complaints/:id/archive | 复核负责人归档 |
| GET | /api/complaints/:id/tri-check | 三核对状态 |
| GET | /api/complaints/:id/audit-trail | 审计轨迹 |
| POST | /api/complaints/:id/attachments | 上传附件 |
| DELETE | /api/complaints/:id/attachments/:aid | 删除附件 |
| POST | /api/import/upload | 批量导入上传 |
| POST | /api/import/confirm | 确认导入 |
| GET | /api/statistics | 统计数据 |

## 线下台账

批量导入支持 CSV 文件，系统校验：
- **批次号**：每批导入自动生成批次号
- **来源**：标记数据来源（线下台账/批量导入）
- **差异**：与已有数据比对，标记差异行
- **重复回填拦截**：按客诉编号去重，重复行拒绝导入并返回错误明细

## 项目结构

```
.
├── backend/                  # Rust + Rocket 后端
│   ├── Cargo.toml
│   ├── Rocket.toml           # 端口 8004 配置
│   └── src/
│       ├── main.rs           # 服务器入口、CORS、路由挂载
│       ├── db.rs             # SQLite 初始化、Schema、Seed 数据
│       ├── models.rs         # 数据模型与请求/响应结构
│       ├── auth.rs           # Token 生成/验证、角色守卫
│       └── routes/           # API 路由处理
│           ├── auth.rs       # 登录/认证
│           ├── complaints.rs # 客诉单 CRUD
│           ├── workflow.rs   # 状态流转（提交/审核/退回/归档）
│           ├── tri_check.rs  # 三核对校验
│           ├── audit.rs      # 审计轨迹
│           ├── attachments.rs# 附件管理
│           ├── import_r.rs   # 批量导入
│           └── statistics.rs # 统计
├── frontend/                 # Next.js App Router 前端
│   ├── package.json          # dev 脚本 -p 3004
│   ├── next.config.ts        # API 代理到 localhost:8004
│   └── src/
│       ├── app/              # 页面路由
│       │   ├── login/        # 登录页
│       │   ├── complaints/   # 客诉单列表/详情/发起/补正
│       │   ├── import/       # 批量导入
│       │   └── statistics/   # 统计概览
│       ├── components/       # UI 组件
│       ├── lib/              # API 客户端、类型定义
│       └── store/            # Zustand 状态管理
└── .trae/documents/          # PRD 与技术架构文档
```
