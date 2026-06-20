# 新闻采编中心 - 批量导入后校验素材申请单系统

## 一、系统简介

本系统面向新闻采编中心实际岗位协作，围绕「素材申请单」按三类岗位推进协作：
素材申请登记员（补正）→ 素材申请审核主管（办理）→ 新闻采编中心复核负责人（归档）。
业务主线为「版权素材 → 授权核验 → 使用归档」。

技术栈：
- 前端：Lit 3 + Vite 5（端口 **3001**）
- 后端：Python Starlette 0.37 + Uvicorn（端口 **8001**）
- 数据库：本地 SQLite（文件位于 `backend/app/data/material_orders.db`）

---

## 二、数据库初始化

首次启动后端服务时会自动完成数据库初始化：
1. 自动创建 `backend/app/data/material_orders.db` SQLite 文件；
2. 自动创建 `users`、`material_orders`、`audit_trails`、`import_batches`、`import_records` 五张表；
3. 自动插入 3 个演示账号与 6 条示例素材申请单（覆盖顺利、缺料、超时、退回补正、状态冲突等场景）及相应审计轨迹。

如需重置数据库，直接删除 `backend/app/data/material_orders.db` 后重启后端服务即可。

每张素材申请单都会持久化：**状态**、**当前处理人**、**版本号（version，每次变更自增）**、**审计备注（auditor_remark）**，所有操作会写入 `audit_trails` 审计轨迹表。

---

## 三、演示账号（密码统一为 `123456`）

| 用户名      | 角色                          | 可执行操作                                        |
|-------------|-------------------------------|---------------------------------------------------|
| register01  | 素材申请登记员（补正）        | 新建申请单、保存补正、提交/重新提交复核、批量导入  |
| auditor01   | 素材申请审核主管（办理）      | 保存办理信息、办理完成（转复核负责人）、退回补正   |
| reviewer01  | 新闻采编中心复核负责人（归档）| 保存复核意见、复核并归档                          |

> 责任编辑（示例对应审核主管）**不能替总编室归档**；采编助理（示例对应登记员）**不能跳处理环节**。
> 列表筛选与后端校验都会严格根据登录身份过滤和拦截。

---

## 四、素材申请单状态

| 状态   | 说明                                       |
|--------|--------------------------------------------|
| 草稿   | 新建或被退回补正，由登记员负责              |
| 待复核 | 登记员提交后进入，审核主管办理 / 复核负责人复核 |
| 已归档 | 复核负责人完成复核归档，不可再修改          |

---

## 五、批量导入规则

导入时对每条记录按申请单号 `order_no` 区分三种情况：
- **新增（new）**：`order_no` 不存在，直接插入新素材申请单（状态=草稿，版本=1）；
- **覆盖（overwrite）**：`order_no` 已存在，在 `mode=overwrite` 时覆盖更新版权素材等字段，版本号自增；
- **冲突（conflict）**：`order_no` 已存在，在 `mode=skip_conflict` 时跳过，在 `mode=error_on_conflict` 时直接报错。

导入失败的记录会保留在 `import_records` 表中（状态为 `failed`/`skipped`，`retry_count` 记录重试次数，原始 `payload` 完整保留），
可在「批量导入」页面对失败记录勾选后执行**批量重试**，重试不会丢失失败历史。

---

## 六、常见异常与处理

| 异常                              | 原因 / 处理                                                  |
|-----------------------------------|--------------------------------------------------------------|
| 未登录（HTTP 401）                | 请求头未携带 `X-Username`；请先通过登录接口获取当前用户       |
| 权限不足（HTTP 403）              | 当前角色不允许该操作。例如登记员不能归档，审核主管不能越权归档 |
| 参数错误（HTTP 400）              | 必填字段缺失或 JSON 格式错误                                 |
| 申请单号已存在                    | 新建或导入时单号冲突，可改用覆盖模式或跳过冲突                |
| 当前状态不支持该操作              | 例如对「已归档」申请单再执行提交/办理。请按状态流转规则操作    |
| 申请单不存在                      | ID 或单号错误，或已被删除                                    |
| 端口被占用                        | 请确保本地 3001、8001 端口未被其他进程占用                    |

---

## 七、本地启动方式

### 1. 启动后端服务（Starlette，端口 8001）

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

启动后健康检查：浏览器访问 `http://localhost:8001/api/health`，返回 JSON `{"status":"ok",...}` 即成功。
CORS 已配置允许全部来源，无需额外处理。

### 2. 启动前端服务（Vite，端口 3001）

```bash
cd frontend
npm install
npm run dev
```

启动后浏览器访问 `http://localhost:3001`，使用上述演示账号登录即可。
前端已在 `vite.config.js` 中配置代理：所有 `/api/*` 请求会被转发到 `http://localhost:8001`。

---

## 八、主要接口一览

| 方法   | 路径                                         | 说明                                              |
|--------|----------------------------------------------|---------------------------------------------------|
| POST   | /api/login                                   | 登录，返回用户信息                                |
| GET    | /api/me                                      | 获取当前登录用户                                  |
| GET    | /api/orders?status=&keyword=                 | 列表查询（按身份过滤）                            |
| POST   | /api/orders                                  | 新建素材申请单（仅登记员）                        |
| GET    | /api/orders/{id}                             | 详情（含审计轨迹）                                |
| PUT    | /api/orders/{id}                             | 保存修改                                          |
| POST   | /api/orders/{id}/action/{save\|submit\|resubmit\|process\|return\|archive} | 状态流转动作 |
| POST   | /api/orders/batch-action                     | 批量操作（按身份限定可执行动作）                  |
| GET    | /api/audit-trails                            | 全局审计轨迹                                      |
| POST   | /api/import?mode=skip_conflict               | 批量导入（mode 可选 skip_conflict/overwrite/error_on_conflict） |
| GET    | /api/import/batches                          | 导入批次列表                                      |
| GET    | /api/import/records?batch_id=                | 批次明细                                          |
| POST   | /api/import/retry                            | 失败记录批量重试，保留重试计数                    |

---

## 九、目录结构

```
trae-123-1/
├── backend/
│   ├── requirements.txt
│   └── app/
│       ├── __init__.py
│       ├── main.py              # Starlette 入口，路由与业务
│       ├── database.py          # SQLite 连接、建表、演示数据
│       ├── schemas.py           # Pydantic 请求/响应模型
│       ├── auth.py              # 认证中间件、角色权限与状态流转校验
│       └── data/                # SQLite 数据库文件所在目录（自动创建）
├── frontend/
│   ├── package.json
│   ├── vite.config.js           # Vite 配置：端口 3001，代理 /api → :8001
│   ├── index.html
│   └── src/
│       ├── main.js
│       ├── api.js               # 统一请求封装，X-Username 注入
│       ├── styles.css           # 全局样式
│       └── components/
│           ├── app-root.js      # 根组件（登录态 / 导航）
│           ├── login-view.js    # 登录页
│           ├── orders-view.js   # 申请单列表、批量操作、新建
│           ├── order-detail.js  # 申请单详情、处理动作、审计轨迹
│           ├── import-view.js   # 批量导入、批次、失败重试
│           └── audit-view.js    # 全局审计轨迹
└── README.md
```
