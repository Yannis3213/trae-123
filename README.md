# 食品检测机构-批量导入后校验复检记录系统

基于 **SolidStart + Python/Starlette + SQLite** 的复检记录流转平台。

---

## 一、端口约定（前后端共用）

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端（SolidStart / Vinxi） | **3010** | `http://localhost:3010` |
| 后端（Starlette / Uvicorn） | **8010** | `http://localhost:8010` |

> 前端请求地址、后端监听端口、CORS 白名单、README 启动命令均使用以上端口，无其他硬编码端口。

---

## 二、快速启动

### 1. 启动后端（Starlette + SQLite，端口 8010）

```bash
cd backend

# 首次使用创建虚拟环境（可选）
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

# 安装依赖
pip install -r requirements.txt

# 启动（会自动初始化 SQLite、创建表、插入演示用户与数据）
python run.py
```

启动后控制台会输出：
```
后端端口: 8010
前端端口: 3010
CORS 白名单: http://localhost:3010, http://127.0.0.1:3010
```

### 2. 启动前端（SolidStart，端口 3010）

新开一个终端：

```bash
cd frontend

# 安装依赖
npm install
# 或：pnpm install / yarn

# 启动开发服务器
npm run dev
```

浏览器访问：`http://localhost:3010`

---

## 三、SQLite 数据库说明

### 3.1 自动初始化
首次运行 `python run.py` 会自动：
- 创建 `backend/data/food_inspection.db`
- 执行建表脚本（review_records / attachments / processing_logs / audit_notes / import_batches / import_batch_items / users）
- 初始化 3 个演示账号
- 插入 6 条可试异常的复检记录、附件、审计备注与处理日志

### 3.2 表结构
| 表名 | 作用 |
|------|------|
| `users` | 账号与角色（收样员 / 检测工程师 / 实验室主任） |
| `review_records` | 复检记录主表（含状态、版本、截止时间、异常原因） |
| `attachments` | 附件记录 |
| `processing_logs` | 操作处理流水（成功/失败 + 异常类型 + 证据） |
| `audit_notes` | 审计备注 |
| `import_batches` | 批量导入批次头 |
| `import_batch_items` | 批量导入明细（成功/失败/重复/冲突 分类） |

### 3.3 重置数据
删除 `backend/data/food_inspection.db` 后重启后端即可。

---

## 四、演示账号

| 用户名 | 密码 | 角色 | 职责 |
|--------|------|------|------|
| `shouyang` | `shouyang123` | **收样员 (receiver)** | 维护入口数据、批量导入、补充材料、提交检测 |
| `jiance` | `jiance123` | **检测工程师 (engineer)** | 结果比对、填写复检结果、提交主任复核 |
| `zhuren` | `zhuren123` | **实验室主任 (director)** | 确认结果、退回补正、标记异常 |

---

## 五、四类异常单据（演示数据）

系统已预置 6 条数据，覆盖全部 4 类异常场景：

| 记录编号 | 样品 | 状态 | 异常类型 | 触发方式 |
|----------|------|------|----------|----------|
| **FJ20260601001** | 牛奶-巴氏杀菌乳 | 待确认 | *（正常流转）* | 收样员 → 提交检测 → 工程师比对 → 主任确认 |
| **FJ20260601002** | 酱油-酿造酱油 | 待确认 | *（正常流转）* | 工程师已完成比对，主任直接确认 |
| **FJ20260601003** | 食用油-大豆油 | 待确认 | **材料问题 (material)** | 缺「复检申请表、原始检测报告」，主任无法确认结果 |
| **FJ20260601004** | 白酒-浓香型 | 待确认 | **时限问题 (timeline)** | 已超期 1 天，主任无法直接确认，需先延期 |
| **FJ20260601005** | 矿泉水-瓶装饮用 | 异常 | **状态问题 (status)** | 主任退回补正中，工程师尝试操作会被拦截 |
| **FJ20260601006** | 大米-籼米 | 已复查 | *（已完成）* | 已走完整个流程，展示完整时间线 |

---

## 六、角色规则与状态流转

### 6.1 状态定义
- `待确认 (pending)`：默认初始 / 流转中
- `异常 (exception)`：退回补正 / 有问题待处理
- `已复查 (reviewed)`：主任确认，流程结束

### 6.2 角色 × 状态流转矩阵
| 角色 | 可从状态 | 可流转到 | 典型操作 |
|------|----------|----------|----------|
| 收样员 | pending / exception | pending / exception | 创建、更新、提交检测、退回补正 |
| 检测工程师 | pending | pending / exception | 结果比对、提交复核、标记异常 |
| 实验室主任 | pending / exception | reviewed / pending / exception | 确认结果、退回重检、标记异常 |

### 6.3 复核按钮校验（后端强制校验）
每次状态流转都会检查：
1. **材料问题 (material)**：材料齐全性 + 必要证据数量（确认结果需 ≥2 项）
2. **权限问题 (permission)**：角色权限 + 当前处理人匹配
3. **时限问题 (timeline)**：是否超期
4. **状态问题 (status)**：状态可达性 + 乐观锁版本号 + 重复提交

任何异常都会在响应的 `exception_type` 字段明确返回 `material / permission / timeline / status`。

---

## 七、后端 API 安全机制

后端**不依赖前端按钮**，直接调接口也会被以下校验拦截：

| 校验项 | 说明 |
|--------|------|
| 当前角色 | Header 中 `X-Auth-Token` 反查用户角色，与流转矩阵对比 |
| 当前处理人 | `review_records.current_handler` 必须等于当前登录用户 |
| 状态 | 源状态与目标状态必须符合角色可达 |
| 版本（乐观锁） | `review_records.version` 必须与提交一致，防止重复/覆盖提交 |
| 必填证据 | 到 `reviewed` 状态需至少 2 项证据 |
| 越权推进 | 工程师不能直接到 reviewed，收样员不能最终确认 |
| 重复提交 | 版本号每次操作自增，旧版本请求被拒 |
| 状态冲突 | 已复查 (reviewed) 的记录不可修改 |
| 缺证据请求 | 证据不足无法确认结果 |

所有操作都会写入 `processing_logs`，包括失败原因和异常类型。

---

## 八、批量导入与批量处理

### 8.1 批量导入（收样员）
- 支持部分成功、部分失败
- **重复回填检测**：相同 `record_no` 默认标记失败（提示"记录编号已存在"）
- **线上线下冲突**：相同 `sample_code` 的在办记录会被拦截
- **覆盖模式**：勾选后允许强制覆盖已存在的 `record_no`
- 导入结果按行列出：成功/失败/重复/冲突 + 具体原因
- 所有批次可在「导入批次」页追溯

### 8.2 批量状态流转（列表页 → 批量处理）
- 勾选多条后统一选择目标状态
- 结果**逐条列出**成功/失败及失败原因（材料/权限/时限/状态）
- 失败项可单条修正后再次批量重试
- 批量操作写入审计与处理日志

---

## 九、目录结构

```
trae-123-10/
├── backend/
│   ├── run.py                    # 后端启动入口 (uvicorn port 8010)
│   ├── requirements.txt
│   ├── data/
│   │   └── food_inspection.db    # SQLite（运行后自动生成）
│   └── app/
│       ├── main.py               # Starlette 应用 + 全部路由
│       ├── database.py           # SQLite 连接 + 建表 DDL
│       ├── auth.py               # 登录 / Token / 演示账号
│       ├── validation.py         # 状态流转校验 + 版本校验
│       └── demo_data.py          # 演示数据
└── frontend/
    ├── app.config.ts             # Vinxi 配置 (port 3010 + API proxy)
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── app.tsx
        ├── entry-client.tsx
        ├── entry-server.tsx
        ├── api.ts                # fetch 封装 + 认证上下文
        ├── styles.css
        ├── components/
        │   ├── Layout.tsx
        │   ├── TransitionModal.tsx   # 办理/复核（单条+批量）
        │   ├── CreateRecordModal.tsx # 新建记录
        │   └── EditRecordModal.tsx   # 编辑资料
        └── routes/
            ├── index.tsx         # 工作台
            ├── login.tsx
            ├── import.tsx        # 批量导入
            ├── batches.tsx       # 导入批次
            └── records/
                ├── index.tsx     # 复检记录列表
                └── [id].tsx      # 详情 + 办理
```
