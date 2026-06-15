# 小贷公司 - 月底集中处理贷后跟进单系统

贷后跟进单全流程处理系统，支持贷后回访、风险预警、催收跟进三类单据的连续办理。

## 技术栈

- **前端**: React 18 + Vite（端口 3010）
- **后端**: Node.js + Fastify（端口 8010）
- **数据库**: SQLite (better-sqlite3)，内置 seed 演示数据

## 端口约定

- 前端: http://localhost:3010
- 后端: http://localhost:8010
- CORS 白名单仅允许 localhost:3010

## 快速启动

```bash
# 1. 安装后端依赖并初始化数据
cd backend
npm install
npm run seed   # 初始化 SQLite 数据库和演示数据

# 2. 启动后端服务 (端口 8010)
npm start

# 3. 新开终端，安装前端依赖
cd ../frontend
npm install

# 4. 启动前端服务 (端口 3010)
npm run dev
```

## 演示账号 (Token)

系统使用 Token 作为身份凭证，可在登录页直接使用：

| Token | 姓名 | 角色 | 职责 |
|---|---|---|---|
| `token-registrar` | 张明 | 贷后跟进登记员 | 发起/补正跟进单 |
| `token-supervisor` | 李华 | 贷后跟进审核主管 | 审核中段办理 |
| `token-reviewer` | 王芳 | 小贷公司复核负责人 | 复核归档最终意见 |
| `token-credit` | 陈勇 | 信贷员 | 初始队列查看 |
| `token-risk` | 赵静 | 风控审核员 | 风控处理中段 |

## 业务流程

```
草稿/待补正 → 待审核(登记员提交) → 复核中(审核主管通过) → 办结(复核负责人归档)
                ↓                      ↓
             待补正(退回)           待补正(退回)
```

## 核心功能

- 角色切换: 顶部"切换身份"按钮可快速切换演示身份
- 列表页: 状态/类型/紧急度筛选，关键词搜索，正常/临期/逾期预警
- 详情页: 基本信息、处理记录、审计备注、异常原因、附件材料 Tab 切换
- 办理操作: 审核通过、退回补正（带异常原因）、重新提交、归档办结
- 批量处理: 支持多选单据批量通过/退回/归档，逐条返回成功/失败原因
- 后端校验: 当前角色、当前处理人、状态、版本(乐观锁)、必填证据校验

## 接口说明

所有接口需在 Header 中携带 `x-auth-token`。

- `GET /api/followup` - 列表查询（支持 status/followup_type/urgency/keyword 参数）
- `GET /api/followup/:id` - 详情
- `POST /api/followup` - 新建
- `POST /api/followup/:id/submit` - 登记员重新提交（补正后）
- `POST /api/followup/:id/approve` - 审核通过/复核通过
- `POST /api/followup/:id/reject` - 退回补正（需 exception_reason）
- `POST /api/followup/:id/archive` - 归档办结
- `POST /api/followup/batch/process` - 批量处理，返回逐条结果
