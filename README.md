# 光伏运维公司-月底集中处理发电分析单系统

用于光伏运维公司月底集中处理发电分析单的异常拦截系统，确保异常诊断逾期不影响发电分析单办理。

## 技术栈

- **前端**: Remix 2.8.0 + React 18 + TypeScript + Tailwind CSS 3
- **后端**: Python Flask 3.0.0 + Flask-SQLAlchemy 3.1.1
- **数据库**: SQLite（项目内置，无需额外安装）
- **端口**: 前端 3010，后端 8010

## 项目结构

```
.
├── backend/                    # 后端 Flask 应用
│   ├── app/
│   │   ├── __init__.py        # 应用工厂、权限校验装饰器
│   │   ├── config.py          # 统一端口配置、CORS 白名单
│   │   ├── models.py          # 数据库模型、状态常量
│   │   └── routes.py          # API 路由定义
│   ├── run.py                 # 后端启动入口（端口 8010）
│   ├── seed_data.py           # SQLite 种子数据初始化
│   └── requirements.txt       # Python 依赖
├── frontend/                   # 前端 Remix 应用
│   ├── app/
│   │   ├── components/        # 公共组件
│   │   ├── context/           # React Context（认证状态）
│   │   ├── routes/            # 页面路由
│   │   ├── utils/             # API 客户端等工具
│   │   ├── root.tsx           # 根组件
│   │   ├── tailwind.css       # 全局样式
│   │   └── types.ts           # TypeScript 类型定义
│   ├── package.json
│   └── vite.config.ts         # Vite 配置（端口 3010）
└── README.md
```

## 端口配置

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端 | 3010 | Remix 开发服务器 |
| 后端 | 8010 | Flask API 服务器 |

**重要**: 前端请求地址、后端监听端口、CORS 白名单和启动命令共用这组端口，不可修改。

## SQLite 初始化

### 1. 安装后端依赖

```bash
cd backend
pip install -r requirements.txt
```

### 2. 初始化数据库和种子数据

```bash
cd backend
python seed_data.py
```

该脚本会：
- 自动创建 SQLite 数据库文件 `backend/instance/power_generation.db`
- 创建所有数据表结构
- 插入演示用户和发电分析单数据
- 生成处理记录、审计备注、异常原因等关联数据

**重新初始化**: 删除 `backend/instance/power_generation.db` 后重新运行 `python seed_data.py` 即可。

## 演示账号

系统预置 5 个演示账号，可在登录页或右上角「切换角色」快速切换：

| 用户名 | 姓名 | 角色 | 权限说明 |
|--------|------|------|----------|
| inspector1 | 张三 | 站点巡检员 | 维护入口数据，登记发电分析单 |
| inspector2 | 李四 | 站点巡检员 | 维护入口数据，登记发电分析单 |
| engineer1 | 王五 | 运维工程师 | 核对过程，进行核验 |
| engineer2 | 赵六 | 运维工程师 | 核对过程，进行核验 |
| manager1 | 钱七 | 区域负责人 | 确认结果，复核归档，处理逾期 |

## 四类演示数据

seed 数据预置了 11 条发电分析单，覆盖四类业务场景：

### 1. 正常流转（2 条）
- `PV-2026-06-NORMAL01`：已完成登记、核验，审核通过待同步归档
- `PV-2026-06-NORMAL02`：已完成登记，核验中

### 2. 缺材料（2 条）
- `PV-2026-06-MISSING01`：缺少异常报告证据，拦截在登记节点
- `PV-2026-06-MISSING02`：缺少电表读数、异常报告，拦截在登记节点

### 3. 逾期/临期（4 条）
- `PV-2026-05-OVERDUE01`：已逾期，当前节点：核验，处理人：王五（工程师）
- `PV-2026-05-OVERDUE03`：已逾期，**当前节点：复核，处理人：钱七（负责人）** - 用于测试复核逾期拦截
- `PV-2026-05-OVERDUE04`：已逾期，**状态：审核通过** - 用于测试同步归档逾期拦截
- `PV-2026-06-OVERDUE02`：临期（1 天内到期），预警状态显示黄色

### 4. 退回补正/状态冲突（2 条）
- `PV-2026-06-RETURN01`：核验时退回补正，当前在登记节点
- `PV-2026-06-RETURN02`：复核时退回补正，当前在核验节点

### 5. 已完成归档（1 条）
- `PV-2026-05-COMPLETE01`：已同步归档，完整的处理记录和审计轨迹

## 启动命令

### 启动后端（端口 8010）

```bash
cd backend
python run.py
```

服务将在 `http://localhost:8010` 启动。

### 启动前端（端口 3010）

```bash
cd frontend
npm install
npm run dev
```

服务将在 `http://localhost:3010` 启动。

### 完整启动流程

```bash
# 终端 1 - 后端
cd backend
pip install -r requirements.txt
python seed_data.py
python run.py

# 终端 2 - 前端
cd frontend
npm install
npm run dev
```

## 核心功能

### 三个业务模块

1. **发电分析单登记**：站点巡检员录入发电数据、上传证据材料、提交至核验
2. **过程核验**：运维工程师核对数据和证据、核验通过或退回补正
3. **复核归档**：区域负责人确认结果、复核通过或退回、同步归档

### 状态标签

页面仅显示三种状态：
- **待审核**：正在流转中的单据
- **审核通过**：复核通过，待同步归档
- **已同步**：已完成归档的单据

### 到期预警

- **正常**：剩余办理时间 > 3 天，绿色标识
- **临期**：剩余办理时间 ≤ 3 天，黄色标识
- **逾期**：已超过办理截止日期，红色标识，节点超时显示责任人

### 异常拦截机制

即使绕开页面直接调用接口，后端也会凭以下维度进行拦截：

| 拦截类型 | 说明 | 错误码 |
|---------|------|--------|
| 越权访问 | 角色不匹配、非当前处理人 | 403 |
| 重复提交 | 同一动作重复提交 | 409 |
| 状态冲突 | 当前节点不匹配 | 409 |
| 旧版本提交 | 版本号已过期（乐观锁） | 409 |
| 缺证据请求 | 必备证据类别不完整 | 400 |

### 必备证据类别

每份发电分析单必须具备三类证据：
1. `operation_log` - 运行日志
2. `meter_reading` - 电表读数
3. `abnormal_report` - 异常报告

### 批量处理

- 过程核验和复核归档页面支持批量操作
- 批量处理逐条校验，不整批放行
- 每条单据独立返回成功/失败原因
- 批量结果弹窗逐条显示处理明细

### 操作记录与责任追溯

- 每次操作记录版本号变化（V1 → V2 → ...）
- 记录上一处理人、退回意见、补正原因
- 节点超时自动记录责任人
- 完整的审计轨迹和处理记录时间线

## 异常场景测试流程

### 1. 正常流转测试

1. 登录 `张三`（巡检员），进入「新建发电分析单」
2. 填写数据，上传三类必备证据，提交至核验
3. 切换到 `王五`（工程师），进入「过程核验」
4. 核验通过，提交至复核
5. 切换到 `钱七`（负责人），进入「复核归档」
6. 复核通过，同步归档

### 2. 缺材料拦截测试

1. 登录 `张三`（巡检员），查看 `FD-2025-003`（缺运行日志）
2. 尝试提交，后端拦截并提示缺少证据
3. 上传运行日志证据后，再次提交成功

### 3. 逾期拦截测试

1. 登录 `钱七`（负责人），查看 `FD-2025-005`（已逾期）
2. 进入详情页，点击「点击处理逾期」
3. 填写解决说明，设置新的截止日期
4. 处理完成后，逾期状态更新为正常

### 4. 退回补正测试

1. 登录 `王五`（工程师），核验 `FD-2025-001`
2. 点击「退回补正」，填写退回意见
3. 切换到 `张三`（巡检员），查看详情
4. 在「异常原因」标签页看到退回异常
5. 处理异常，填写补正原因，重新提交

### 5. 越权访问测试（直调接口）

```bash
# 尝试用工程师身份提交登记（应该被拦截）
curl -X POST http://localhost:8010/api/analyses/1/registration/submit \
  -H "X-User-Id: 3" \
  -H "Content-Type: application/json" \
  -d '{"version": 1}'
# 返回：{"error": "permission_denied", "message": "当前节点不匹配"}
```

## API 列表

### 认证接口
- `POST /api/auth/login` - 登录
- `GET /api/auth/current` - 获取当前用户
- `GET /api/auth/users` - 获取用户列表

### 分析单接口
- `GET /api/analyses` - 获取分析单列表（支持筛选）
- `GET /api/analyses/stats` - 获取统计数据
- `GET /api/analyses/:id` - 获取分析单详情
- `POST /api/analyses` - 创建分析单
- `GET /api/analyses/:id/evidence/check` - 检查证据完整性

### 节点操作接口
- `POST /api/analyses/:id/registration/submit` - 提交登记
- `POST /api/analyses/:id/verification/approve` - 核验通过
- `POST /api/analyses/:id/verification/return` - 核验退回
- `POST /api/analyses/:id/review/approve` - 复核通过
- `POST /api/analyses/:id/review/return` - 复核退回
- `POST /api/analyses/:id/sync` - 同步归档

### 批量处理接口
- `POST /api/analyses/batch/process` - 批量处理（逐条校验）

### 附件接口
- `POST /api/analyses/:id/attachments` - 上传附件
- `DELETE /api/analyses/:id/attachments/:aid` - 删除附件

### 异常处理接口
- `POST /api/analyses/:id/exception/:eid/resolve` - 解决异常

## 数据库表结构

- `users` - 用户表
- `power_generation_analyses` - 发电分析单主表
- `attachments` - 附件表（证据材料）
- `processing_records` - 处理记录表
- `audit_notes` - 审计备注表
- `exception_reasons` - 异常原因表
