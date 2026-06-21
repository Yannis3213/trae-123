# 汽车4S店-历史记录追溯维修工单系统

## 项目简介

基于 Angular + Vite 前端和 Python + FastAPI + SQLite 后端的汽车4S店维修工单闭环管理系统，实现服务顾问建单、维修技师办理、售后经理审核的完整业务流程。

## 技术栈

### 前端
- Angular 18 + Vite 6
- TypeScript
- RxJS
- Angular Router
- Standalone Components

### 后端
- Python 3.10+
- FastAPI 0.109+
- SQLAlchemy 2.0
- Pydantic 2.0
- Uvicorn
- SQLite（本地运行，无需额外数据库服务）

## 端口配置

| 服务 | 端口 | 说明 |
|------|------|------|
| 前端服务 | 3002 | http://localhost:3002 |
| 后端服务 | 8002 | http://localhost:8002 |
| API 文档 | 8002 | http://localhost:8002/docs |

## CORS 配置

后端 CORS 白名单已配置：
- `http://localhost:3002`
- `http://127.0.0.1:3002`

前端 API 基址：`http://localhost:8002`

## 快速开始

### 1. 启动后端服务

```bash
cd backend

# 创建虚拟环境（macOS 必需）
python3 -m venv venv
source venv/bin/activate

# 安装依赖
pip install -r requirements.txt

# 初始化数据库和种子数据
python seed.py

# 启动后端服务
python main.py
```

后端启动成功后，访问：http://localhost:8002/docs 查看 API 文档

### 2. 启动前端服务

```bash
cd frontend

# 安装依赖
npm install

# 启动前端服务
npm start
```

前端启动成功后，访问：http://localhost:3002

## SQLite Seed 数据说明

运行 `python seed.py` 会自动初始化以下数据：

### 演示账号（共4个）

| 用户名 | 密码 | 角色 | 权限 |
|--------|------|------|------|
| advisor | advisor123 | 服务顾问 | 建单、查看、提交申诉 |
| tech | tech123 | 维修技师 | 处理工单、核验、提交申诉 |
| tech2 | tech2123 | 维修技师 | 处理工单、核验、提交申诉 |
| manager | manager123 | 售后经理 | 审核、复核、处理申诉 |

### 四类演示数据

| 工单号 | 状态 | 异常类型 | 责任人 | 说明 |
|--------|------|----------|--------|------|
| #WO20240001 | 草稿 | 顺利办结 | tech（张技师） | 正常维修工单，待提交复核 |
| #WO20240002 | 草稿 | 缺料 | tech（张技师） | 刹车片缺货，缺料异常 |
| #WO20240003 | 待复核 | 超时 | tech2（李技师） | 维修超时，等待经理审核 |
| #WO20240004 | 已归档 | 退回补正 | tech2（李技师） | 已被退回补正，有申诉记录 |

### 操作记录

每条工单均包含完整的操作日志链：
- 创建工单 → 开始维修 → 完成维修 → 提交复核 → （复核通过/退回补正）

### 申诉记录

工单 #WO20240004 包含一条完整的申诉流程记录：
- 状态：已解决
- 异常类型：状态冲突
- 申诉流程：提交 → 受理 → 驳回补正 → 再次提交 → 解决

## 核心功能

### 1. 角色分工与队列拆分

- **服务顾问（初始队列）**：负责创建工单、填写预约进厂信息、查看草稿状态工单
- **维修技师（处理中段）**：负责工单派修核验、填写维修过程、提交复核
- **售后经理（最终意见）**：负责复核归档、审批通过或退回补正

### 2. 工单三阶段状态流转

```
草稿 → 待复核 → 已归档
  ↓       ↓
退回补正 退回补正
```

### 3. 异常类型（5种）

1. **顺利办结**：正常完成，无异常
2. **缺料**：维修过程中物料不足
3. **超时**：未在截止时间前完成
4. **退回补正**：信息不全被退回
5. **状态冲突**：状态流转异常

### 4. 异常申诉四步流程

```
提交 → 受理 → 驳回补正 → 再次提交 → （受理 → 解决）
```

申诉结果会自动联动维修工单状态。

### 5. 工单列表筛选

支持多维度筛选：
- 责任人筛选
- 优先级筛选（高/中/低）
- 截止时间筛选（全部/即将过期/已过期）
- 状态筛选（草稿/待复核/已归档）
- 异常类型筛选
- 关键词搜索

### 6. 详情页可编辑区域

- **预约进厂区域**（可编辑）：预约时间、到店时间、客户信息
- **工单派修区域**（可核验）：派工时间、技师分配、维修项目
- **交车回访区域**（可核验）：交车时间、回访记录、客户满意度

### 7. 数据一致性

所有操作均通过 API 调用持久化到数据库，刷新页面后：
- 工单列表
- 工单详情
- 统计面板
- 操作记录

均保持完全一致。

### 8. 接口与页面一致性

- 接口返回的状态、异常类型枚举与页面提示完全一致
- 不允许出现两套术语
- 统一的成功/失败提示机制

## 补正入口位置

1. **工单详情页**：
   - 状态为"草稿"被退回补正 → 编辑区域可见"补正后提交"按钮
   - 底部申诉列表中，被驳回的申诉卡片上有"补正后再次提交"按钮

2. **申诉列表页**：
   - 状态为"驳回补正"且为当前用户创建的申诉，右侧有"补正后再次提交"按钮

## 目录结构

```
trae-123-2/
├── backend/                    # 后端服务
│   ├── main.py                # FastAPI 主入口
│   ├── database.py            # 数据库连接配置
│   ├── models.py              # SQLAlchemy 数据模型
│   ├── schemas.py             # Pydantic 请求响应模型
│   ├── auth.py                # 认证授权模块
│   ├── seed.py                # 数据库种子数据
│   ├── requirements.txt       # Python 依赖
│   └── workshop.db            # SQLite 数据库（运行后生成）
├── frontend/                   # 前端应用
│   ├── src/
│   │   ├── app/
│   │   │   ├── core/          # 核心模块
│   │   │   │   ├── models.ts
│   │   │   │   ├── api.service.ts
│   │   │   │   ├── auth.service.ts
│   │   │   │   ├── auth.guard.ts
│   │   │   │   └── auth.interceptor.ts
│   │   │   ├── pages/         # 页面组件
│   │   │   │   ├── login/
│   │   │   │   ├── dashboard/
│   │   │   │   ├── work-order-list/
│   │   │   │   ├── work-order-form/
│   │   │   │   ├── work-order-detail/
│   │   │   │   └── appeal-list/
│   │   │   ├── app.component.ts
│   │   │   └── app.routes.ts
│   │   ├── environments/
│   │   │   └── environment.ts # API 基址配置
│   │   └── main.ts
│   ├── vite.config.ts         # Vite 配置（端口3002）
│   ├── package.json
│   └── tsconfig.json
└── README.md
```

## 开发调试

### 后端 API 测试

访问 http://localhost:8002/docs 打开 Swagger UI：
1. 点击 `/auth/login` 接口，用演示账号登录获取 token
2. 点击右上角 "Authorize" 按钮，输入 `Bearer {token}`
3. 即可测试所有需要认证的接口

### 前端调试

- 浏览器打开开发者工具（F12）
- Network 面板查看 API 请求
- Application → Local Storage 查看 token 存储位置

## 常见问题

### Q: macOS 安装 Python 包报错 "externally-managed-environment"

A: 必须创建虚拟环境：
```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### Q: 前后端跨域问题

A: 确保后端已配置正确的 CORS 白名单（已配置 localhost:3002），前端使用 `/api` 代理或完整 URL。

### Q: 数据库重置

A: 删除 `backend/workshop.db` 文件，重新运行 `python seed.py` 即可。

### Q: 端口被占用

A: 修改对应配置文件的端口号，确保前后端端口同步：
- 前端：`vite.config.ts` 的 `server.port`
- 后端：`main.py` 的 `uvicorn.run` port 参数
- 前端：`environment.ts` 的 `apiBaseUrl`
- 后端：`main.py` 的 `origins` 白名单

## 操作流程演示

### 服务顾问流程
1. 登录 advisor / advisor123
2. 点击"新建工单"，填写客户信息、车辆信息、维修项目
3. 保存工单（状态：草稿）
4. 派工给维修技师

### 维修技师流程
1. 登录 tech / tech123
2. 在工单列表查看分配给自己的工单
3. 进入工单详情，填写维修过程、更换零件
4. 选择异常类型（顺利办结/缺料/超时）
5. 点击"提交复核"（状态：待复核）

### 售后经理流程
1. 登录 manager / manager123
2. 在工单列表查看"待复核"状态的工单
3. 审核维修内容、检查证据
4. 选择"复核通过"（状态：已归档）或"退回补正"（状态：草稿）
5. 处理异常申诉：受理/驳回补正/办结

### 异常申诉流程
1. 工单详情页点击"提交申诉"
2. 选择异常类型、填写申诉理由、上传证据
3. 售后经理查看申诉，选择"受理"或"驳回补正"
4. 如被驳回，提交人填写补正内容后"再次提交"
5. 售后经理最终"办结"申诉

## License

MIT
