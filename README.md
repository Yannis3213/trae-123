# 中医馆-月底集中处理药材验收单系统

一套面向中医馆月底药材验收集中处理的全栈应用，覆盖从药材入库、批次验收、库存盘点的完整证据链。

---

## 技术栈

| 层级 | 技术 | 端口 |
|------|------|------|
| 前端 | Vue 3 + Vite + Element Plus | 3009 |
| 后端 | Python FastAPI + SQLAlchemy | 8009 |
| 数据库 | 本地 SQLite（`tcm_acceptance.db`） | - |

---

## 项目结构

```
trae-123-9/
├── backend/                 # FastAPI 后端
│   ├── main.py              # 入口与全部 API 路由
│   ├── database.py          # SQLite 连接与会话
│   ├── models.py            # ORM 模型（验收单/操作记录/补正/证据）
│   ├── schemas.py           # Pydantic 请求/响应模型
│   ├── init_db.py           # 数据库初始化与演示数据
│   └── requirements.txt     # Python 依赖
└── frontend/                # Vue 3 前端
    ├── src/
    │   ├── api/             # Axios 接口封装
    │   ├── router/          # 路由（hash 模式）
    │   ├── store/           # 轻量用户状态
    │   ├── layouts/         # 主布局
    │   └── views/           # 登录/列表/详情/统计
    ├── index.html
    ├── vite.config.js       # 端口 3009 + 代理 /api → 8009
    └── package.json
```

---

## 一、后端本地运行

### 1. 安装依赖

```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # macOS / Linux
# venv\Scripts\activate         # Windows

pip install -r requirements.txt
```

### 2. 初始化 SQLite 数据库（首次必须执行）

```bash
cd backend
source venv/bin/activate
python init_db.py
```

执行成功后将看到：

```
演示账号已创建
药材验收单样例已创建
操作记录已创建
补正记录已创建
证据记录已创建
数据库初始化完成！
```

初始化会在 `backend/` 目录下生成 `tcm_acceptance.db`，同时写入**演示账号**、**验收单样例**、**操作记录**、**补正记录**、**证据材料**。

### 3. 启动后端服务

```bash
cd backend
source venv/bin/activate
python main.py
```

或使用 uvicorn：

```bash
uvicorn main:app --host 0.0.0.0 --port 8009 --reload
```

服务启动后访问：

- 接口文档（Swagger UI）：<http://localhost:8009/docs>
- 接口根路径：<http://localhost:8009/api/>

### 4. CORS 与接口地址

后端已在 `main.py` 中配置 CORS 白名单：

```python
allow_origins=["http://localhost:3009"]
```

前端 `vite.config.js` 已配置代理：

```javascript
proxy: { '/api': { target: 'http://localhost:8009', changeOrigin: true } }
```

前端 `src/api/index.js` 中 `baseURL` 也已指向：

```
http://localhost:8009
```

---

## 二、前端本地运行

### 1. 安装依赖

```bash
cd frontend
npm install
```

### 2. 启动开发服务器

```bash
npm run dev
```

启动成功后访问：<http://localhost:3009>

---

## 三、演示账号（密码均为 `123456`）

| 账号 | 姓名 | 角色 | 权限说明 |
|------|------|------|----------|
| `register` | 张登记 | 药材验收登记员 | 补正、分派、转办 |
| `auditor` | 李审核 | 药材验收审核主管 | 办理、审核、退回补正、回访 |
| `reviewer` | 王复核 | 中医馆复核负责人 | 归档、复核、最终确认 |
| `assistant` | 赵助理 | 接诊助理 | 登记入库、启动验收流程 |
| `doctor` | 孙医师 | 坐诊医师 | 审核确认、操作记录责任链 |
| `pharmacy` | 钱药房 | 药房管理员 | 最终确认、库存闭环 |

登录页可直接点击下方的演示账号标签快速填入。

---

## 四、状态枚举（固定三态）

```
待分派  →  已转办  →  已回访
```

| 状态 | 责任角色 | 按钮动作 |
|------|----------|----------|
| 待分派 | 药材验收登记员 | 转办 / 编辑 / 补正 |
| 已转办 | 药材验收审核主管 | 回访 / 退回登记员 / 退回补正 |
| 已回访 | 中医馆复核负责人 | 归档 / 退回补正 |

接口返回的 `current_role` 字段会随状态自动切换。列表、详情、批量操作三者互相回写，刷新不丢失分组。

---

## 五、异常样例（初始化数据自带）

### 1. 缺证据

- **验收单**：`YA20260601003`（枸杞子）、`YA20260601006`（熟地黄）
- **表现**：列表显示 `缺证据` 标签，详情页 `证据材料` 缺少必要文件，`evidence_complete = false`
- **处理**：详情页 → `添加证据` → 上传入库单/质检报告/资质证明

### 2. 逾期

- **验收单**：`YA20260601002`（黄芪）、`YA20260601005`（白芍）
- **表现**：列表显示 `逾期` 红色标签，自动归入「逾期」分组
- **处理**：发起补正说明逾期原因 → 补正完成后继续流转

### 3. 退回补正

- **验收单**：`YA20260601003`（枸杞子）
- **表现**：已被审核主管退回 1 次，`correction_count = 2`，含 1 条未完成补正
- **处理**：详情页 → 「补正记录」→ 点击「完成补正」填写补正内容

### 4. 状态冲突 / 重复操作

- 接口在 `POST /api/acceptances/{id}/status` 中会校验：
  - 目标状态必须在 `[待分派, 已转办, 已回访]` 中
  - 目标状态与当前相同且非补正动作将视为重复
  - 批量操作会跳过已处于目标状态的单据，并在返回中给出 `success_count` 和 `failed_ids`

---

## 六、主要 API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/login` | 登录（演示账号见上） |
| GET | `/api/acceptances` | 列表（支持 status/role/overdue/expiring/abnormal/keyword） |
| GET | `/api/acceptances/grouped` | 分组列表（逾期/临期/正常），刷新不丢失 |
| POST | `/api/acceptances` | 新建入库登记 |
| GET | `/api/acceptances/{id}` | 详情（含操作记录/补正/证据） |
| PUT | `/api/acceptances/{id}` | 编辑基本信息 |
| POST | `/api/acceptances/{id}/status` | 单条状态变更（操作记录自动落库） |
| POST | `/api/acceptances/batch-status` | 批量状态变更 |
| POST | `/api/acceptances/{id}/corrections` | 发起补正 |
| PUT | `/api/acceptances/{id}/corrections/{cid}` | 完成补正 |
| GET | `/api/acceptances/{id}/operations` | 责任链操作记录 |
| POST | `/api/acceptances/{id}/evidence` | 添加证据材料 |
| DELETE | `/api/acceptances/{id}/evidence/{eid}` | 删除证据 |
| GET | `/api/statistics` | 统计看板数据 |
| GET | `/api/notifications` | 通知（逾期/临期/缺证据/待补正） |
| GET | `/api/export/csv` | 导出全部 CSV（带 UTF-8 BOM） |

---

## 七、核心功能亮点

1. **连续办理流程**：列表页顶部统计卡 → Tab 分组（全部/逾期/临期/正常）→ 单条/批量状态按钮，沿着药材入库、批次验收、库存盘点的逻辑串联。
2. **证据链完整**：每条验收单绑定入库单、质检报告、资质证明等证据；操作记录可反推责任人（接诊助理 → 坐诊医师 → 药房管理员）。
3. **权限责任链**：`current_role` 字段自动跟随状态流转，接口返回体现当前角色；角色权限：登记员补正 → 审核主管办理 → 复核负责人归档。
4. **刷新不丢失分组**：Tab 选中状态存入 `localStorage`，分组数据由后端 `/grouped` 接口保证稳定。
5. **异常全覆盖**：缺证据、逾期、退回补正、状态冲突均在初始化数据中给出样例，并在 UI 上用不同颜色标签呈现。
6. **互相回写**：列表 → 详情 → 批量处理之间任意操作成功，均自动重新拉取数据，保持三方同步。

---

## 八、常见问题

**Q：启动后端提示 `ModuleNotFoundError`？**
A：确保已经 `source venv/bin/activate` 并执行 `pip install -r requirements.txt`。

**Q：前端登录后 401？**
A：检查后端是否已在 8009 端口启动；`vite.config.js` 的代理配置默认指向 `http://localhost:8009`。

**Q：如何重置数据库？**
A：删除 `backend/tcm_acceptance.db`，重新执行 `python init_db.py`。

**Q：CSV 用 Excel 打开乱码？**
A：接口已输出 UTF-8 BOM，新版 Excel 可直接打开；如遇乱码请用「数据 → 从文本/CSV」导入并选择 UTF-8。
