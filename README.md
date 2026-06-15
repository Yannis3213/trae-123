# 水产养殖基地-月底集中处理投喂记录系统

实际岗位协作系统，按职责拆分队列：塘口管理员 → 水质工程师 → 基地负责人，三段状态「草稿」「待复核」「已归档」。

## 技术栈

| 层 | 技术 | 端口 |
|---|---|---|
| 前端 | Qwik City | 3006 |
| 后端 | Django Ninja | 8006 |
| 数据库 | SQLite（项目内本地文件 `backend/db.sqlite3`） | — |

## 本地运行

### 1. 后端

```bash
cd backend
pip install -r requirements.txt
python manage.py migrate
python seed.py                # 初始化演示数据
python manage.py runserver 8006
```

后端 API 地址：`http://localhost:8006/api/`

### 2. 前端

```bash
cd frontend
npm install
npm run dev
```

前端访问地址：`http://localhost:3006/`

前端通过 Vite proxy 将 `/api` 请求代理到 `http://localhost:8006`，CORS 已在 Django settings 中配置允许 `localhost:3006`。

## SQLite 初始化

数据库文件位于 `backend/db.sqlite3`，首次运行后自动创建。执行 `python seed.py` 会：

1. 创建三个演示账号（见下文）
2. 插入五条不同类别的投喂记录
3. 生成对应的状态流转记录和审计备注

如需重置数据库：

```bash
cd backend
rm db.sqlite3
python manage.py migrate
python seed.py
```

## 演示账号

| 用户名 | 密码 | 角色 | 职责 |
|---|---|---|---|
| `zhangwei` | `admin123` | 塘口管理员 | 新建记录、提交草稿、补正退回记录 |
| `lishui` | `admin123` | 水质工程师 | 复核待审核记录、退回补正 |
| `wangchang` | `admin123` | 基地负责人 | 确认归档 |

## 状态流转

```
草稿 ──[塘口管理员提交]──→ 待复核 ──[水质工程师复核]──→ 已归档
                              │                        │
                              └──[水质工程师退回]──→ 草稿（补正）
```

- **草稿**：塘口管理员可编辑、提交，提交时必须上传至少一个附件
- **待复核**：水质工程师可复核通过（流转至已归档）或退回补正（退回原因必填）
- **已归档**：基地负责人可最终确认归档，添加确认备注

## 五类数据

| 类别 | 标识 | 说明 |
|---|---|---|
| 顺利 | `smooth` | 投喂按计划正常执行 |
| 缺料 | `shortage` | 饲料库存不足，投喂量低于计划 |
| 超时 | `overtime` | 投喂执行超时 |
| 退回补正 | `returned` | 被水质工程师退回，需塘口管理员补正后重新提交 |
| 状态冲突 | `conflict` | 并发操作导致状态不一致，需手动修复 |

## 异常入口

### 权限校验异常

提交处理结果时，后端会核对当前角色、当前状态和必填附件，异常返回：

| 错误码 | 说明 |
|---|---|
| `ROLE_MISMATCH` | 当前角色无权处理此状态的记录 |
| `INVALID_STATUS` | 当前状态不允许该操作 |
| `MISSING_ATTACHMENT` | 草稿提交时缺少必填附件 |

异常发生时：
- 原队列流程暂停，不更新状态
- 错误原因同步返回给前端页面和 API 响应
- 审计备注中自动记录校验失败信息

### 退回补正

水质工程师退回记录时：
- 记录状态回到「草稿」，类别标记为「退回补正」
- 塘口管理员可在详情页「补正操作」区域修改内容
- 补正后重新提交进入正常流转

### 临期/逾期

- 刷新页面后，临期和逾期分组不会丢失（基于记录的 `is_urgent` / `is_overdue` 字段持久化到 SQLite）
- 首屏队列按逾期 → 临期 → 常规分组展示

## API 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/me` | 获取当前用户信息 |
| GET | `/api/records` | 投喂记录列表（支持 status/category 筛选） |
| GET | `/api/records/{id}` | 投喂记录详情 |
| POST | `/api/records` | 新建投喂记录 |
| PUT | `/api/records/{id}` | 更新投喂记录 |
| POST | `/api/records/{id}/submit` | 提交处理（草稿→待复核 / 待复核→已归档） |
| POST | `/api/records/{id}/return` | 退回补正（待复核→草稿） |
| POST | `/api/records/{id}/archive-confirm` | 基地负责人确认归档 |
| POST | `/api/records/{id}/attachments` | 上传附件 |
| POST | `/api/records/{id}/audit-notes` | 添加审计备注 |
| GET | `/api/seed` | 初始化种子数据 |
