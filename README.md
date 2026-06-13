# 眼科诊所-月底集中处理检查记录系统

## 项目简介

眼科医生每天追的不是报表数字，而是哪些检查记录能从草稿推进到待复核。本系统实现了眼科诊所检查记录的全流程管理，包含检查记录登记、过程核验、复核归档三个业务模块，支持状态流转、证据管理、异常处理和到期预警。

## 技术栈

- **前端**: SvelteKit (端口: 31010)
- **后端**: Node.js + Express (端口: 18010)
- **数据库**: SQLite (本地文件存储)
- **认证**: JWT Token
- **文件上传**: Multer

## 端口说明

| 服务 | 端口 | 地址 | 说明 |
|------|------|------|------|
| 前端 | 31010 | http://localhost:31010 | SvelteKit 前端服务 |
| 后端 | 18010 | http://localhost:18010 | Express API 服务 |

**注意**: 前端请求地址、后端监听端口、CORS 白名单统一使用上述端口。

## 目录结构

```
.
├── frontend/                # 前端 SvelteKit 项目
│   ├── src/
│   │   ├── lib/
│   │   │   ├── components/  # 公共组件
│   │   │   ├── stores/      # Svelte 状态管理
│   │   │   └── utils/       # 工具函数
│   │   └── routes/          # 页面路由
│   └── package.json
├── backend/                 # 后端 Express 项目
│   ├── src/
│   │   ├── config/          # 配置文件
│   │   ├── middleware/      # 中间件
│   │   ├── routes/          # API 路由
│   │   └── scripts/         # 数据库脚本
│   ├── data/                # SQLite 数据库文件目录
│   ├── uploads/             # 附件上传目录
│   └── package.json
└── README.md
```

## 快速启动

### 1. 安装依赖

```bash
# 安装后端依赖
cd backend
npm install

# 安装前端依赖
cd ../frontend
npm install
```

### 2. 初始化数据库

```bash
cd backend

# 初始化数据库表结构
npm run init-db

# 插入演示数据（用户、异常原因、检查记录）
npm run seed-db
```

### 3. 启动服务

```bash
# 启动后端服务 (端口 18010)
cd backend
npm run dev

# 启动前端服务 (端口 31010)
cd ../frontend
npm run dev
```

### 4. 访问系统

打开浏览器访问: http://localhost:31010

## 演示账号

| 角色 | 用户名 | 密码 | 职责 |
|------|--------|------|------|
| 验光师 | yanguangshi | 123456 | 创建草稿、提交复核、编辑草稿 |
| 眼科医生 | yanke | 123456 | 核验通过、退回补正 |
| 运营主管 | yunying | 123456 | 复核归档、退回补正 |

## 四类演示单据

系统预置了 4 条典型检查记录，覆盖各种业务场景：

| 记录编号 | 患者 | 状态 | 场景说明 |
|----------|------|------|----------|
| REC-2024-0001 | 张三 | 已归档 | **正常流转**: 草稿→待复核→核验通过→归档 |
| REC-2024-0002 | 李四 | 草稿 | **缺材料**: 被眼科医生退回，缺少身份证件 |
| REC-2024-0003 | 王五 | 待复核 | **超时逾期**: 已逾期，待眼科医生核验 |
| REC-2024-0004 | 赵六 | 待复核 | **退回补正**: 运营主管退回，需补充材料说明 |

## 核心功能

### 1. 业务模块

- **检查记录登记**: 验光师创建检查记录草稿，录入患者信息和检查类型
- **过程核验**: 眼科医生核验检查记录，可通过或退回补正
- **复核归档**: 运营主管最终复核，可归档或退回补正

### 2. 状态管理

仅三个状态标签，流转不可逆：
- **草稿** (draft) → **待复核** (pending_review) → **已归档** (archived)

### 3. 到期预警队列

按截止日期自动分类：
- **正常**: 截止日期 > 3天
- **临期**: 截止日期 ≤ 3天 (黄色预警)
- **逾期**: 截止日期 < 今天 (红色预警)

### 4. 批量处理

支持批量核验、批量退回、批量归档，逐条返回处理结果（成功/失败原因）。

### 5. 审计轨迹

完整记录每个操作：操作人、角色、时间、状态变更、异常原因、备注。

## 权限校验规则

后端在提交处理结果时进行多重校验：

### 1. 角色权限校验
- 验光师：只能创建、编辑、提交草稿
- 眼科医生：只能核验待复核记录，不能归档
- 运营主管：只能归档待复核记录，不能替医生核验

### 2. 状态流转校验
- 草稿 → 待复核：仅验光师可提交
- 待复核 → 草稿：仅眼科医生可退回
- 待复核 → 待复核：眼科医生核验通过 / 运营主管退回补正
- 待复核 → 已归档：仅运营主管可归档

### 3. 版本冲突检测 (乐观锁)
- 每次提交需携带当前版本号
- 版本号不匹配时拒绝操作，返回当前最新版本
- 状态冲突时保留原值，提示需要谁补正

### 4. 防重复提交
- 5秒内相同操作视为重复提交，自动拦截

### 5. 必填证据校验
- 提交复核：需要「登记材料」类附件
- 核验通过：需要「核验材料」类附件
- 归档：需要「复核材料」类附件

## 异常原因

| 代码 | 名称 | 适用阶段 |
|------|------|----------|
| MISSING_ID | 缺少身份证件 | 登记 |
| MISSING_INSURANCE | 缺少保险凭证 | 登记 |
| INCOMPLETE_EXAM | 检查项目不完整 | 核验 |
| AMBIGUOUS_RESULT | 检查结果存疑 | 核验 |
| DOCUMENT_ERROR | 文档填写错误 | 复核 |
| SIGNATURE_MISSING | 缺少签名 | 复核 |
| EXPIRED | 超时未处理 | 全部 |

## API 接口说明

### 认证接口
```
POST /api/auth/login          # 登录
GET  /api/auth/profile        # 获取当前用户信息
```

### 检查记录接口
```
GET    /api/records                  # 获取记录列表（支持筛选、排序、分页）
GET    /api/records/:id              # 获取记录详情
POST   /api/records                  # 创建草稿（验光师）
PUT    /api/records/:id              # 编辑草稿（验光师）
POST   /api/records/:id/process      # 处理状态流转
POST   /api/records/batch            # 批量处理
GET    /api/records/:id/audit        # 获取审计轨迹
POST   /api/records/:id/audit        # 添加审计备注
POST   /api/records/:id/attachments  # 上传附件
```

### 仪表盘接口
```
GET /api/dashboard/queue       # 获取到期预警队列
```

### 异常原因接口
```
GET /api/exception-reasons     # 获取异常原因列表
```

## 穿透测试用例

### 1. 正常流转
```
验光师登录 → 创建草稿 → 提交复核 → 
眼科医生登录 → 核验通过 → 
运营主管登录 → 归档
```

### 2. 缺材料
```
验光师提交复核（未上传身份证件）→ 
眼科医生退回，选择「缺少身份证件」→ 
验光师补充材料后重新提交
```

### 3. 超时逾期
```
查看到期预警队列 → 逾期记录红色高亮 → 
逾期记录批量推进 → 逐条返回拦截结果
```

### 4. 退回补正/状态冲突
```
眼科医生核验通过 → 运营主管发现问题退回 → 
系统提示需要眼科医生补正 → 
眼科医生重新处理后再次提交
```

### 5. 接口越权测试
```bash
# 使用验光师token尝试归档（应返回403）
curl -X POST http://localhost:18010/api/records/1/process \
  -H "Authorization: Bearer {optometrist_token}" \
  -H "Content-Type: application/json" \
  -d '{"action":"archive","version":1}'
```

### 6. 重复提交测试
```bash
# 5秒内重复提交相同请求（应返回429）
curl -X POST http://localhost:18010/api/records/1/process \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{"action":"verify","version":1}'
```

### 7. 版本冲突测试
```bash
# 使用旧版本号提交（应返回409）
curl -X POST http://localhost:18010/api/records/1/process \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{"action":"verify","version":1}'  # 当前版本已为2
```

### 8. 缺证据测试
```bash
# 提交复核但未上传登记材料（应返回400）
curl -X POST http://localhost:18010/api/records/1/process \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{"action":"submit","version":1}'
```

## 数据库表结构

### users (用户表)
- id, username, password, role, name, created_at

### examination_records (检查记录表)
- id, record_no, patient_name, patient_id_card, examination_type
- status, current_handler, created_by, deadline, version
- is_overdue, anomaly_reason, anomaly_handler_role
- created_at, updated_at

### attachments (附件表)
- id, record_id, file_name, file_type, file_path
- uploaded_by, evidence_type, created_at

### processing_records (处理记录表)
- id, record_id, action, from_status, to_status
- operator_id, operator_role, remark, anomaly_reason
- evidence_ids, version, created_at

### audit_notes (审计备注表)
- id, record_id, note, operator_id, operator_role, created_at

### exception_reasons (异常原因表)
- id, code, name, description, applicable_stage

## 常见问题

### 1. 端口被占用
```bash
# 查看端口占用
lsof -i :18010  # 后端
lsof -i :31010  # 前端

# 杀掉占用进程
kill -9 <PID>
```

### 2. 数据库文件损坏
删除 `backend/data/clinic.db` 后重新运行初始化脚本。

### 3. CORS 跨域错误
确认前端访问地址为 http://localhost:31010，后端 CORS 白名单已配置该地址。

### 4. 附件上传失败
检查 `backend/uploads/` 目录是否存在且有写入权限。

## 开发说明

### 后端脚本
```bash
npm run dev        # 开发模式 (nodemon)
npm run start      # 生产模式
npm run init-db    # 初始化数据库
npm run seed-db    # 插入演示数据
```

### 前端脚本
```bash
npm run dev        # 开发模式
npm run build      # 构建生产版本
npm run preview    # 预览构建结果
```

## License

MIT
