# 外贸公司-批量导入后校验订舱申请系统

基于 Qwik City + Python + Django Ninja 构建的外贸公司订舱申请管理系统，重点支持批量导入后的校验、补正和复核流程。

## 功能特性

- **批量导入**：支持 Excel/CSV 批量导入订舱申请，自动区分新增、覆盖和冲突
- **智能校验**：导入时自动校验数据，失败项区分缺证据、越权、旧版本和状态冲突
- **补正流程**：订舱申请或装柜确认缺项时可从详情页补正，保留操作痕迹
- **三级审核**：外贸业务员补齐材料 → 单证主管办理 → 业务经理收口
- **状态分组**：列表按「待审核」「审核通过」「已同步」分组统计
- **操作轨迹**：所有操作留下状态、证据和异常原因，可反推责任
- **详情审计**：详情保留上一处理人意见、附件和审计备注
- **部分成功**：处理多条订舱申请时保留部分成功结果
- **重试机制**：导入失败后的重试记录完整保留，可追踪每次重试结果
- **附件管理**：订舱申请的附件、处理轨迹、失败原因全部入库

## 技术栈

- **前端**：Qwik City 1.x + TypeScript
- **后端**：Python 3.12 + Django 4.2 + Django Ninja 1.x
- **数据库**：SQLite（本地）
- **文件处理**：openpyxl（Excel）、python-multipart

## 项目结构

```
trae-123-8/
├── backend/                 # Django Ninja 后端
│   ├── booking/             # 订舱管理应用
│   │   ├── models.py        # 数据模型
│   │   ├── schemas.py       # Pydantic 模式
│   │   ├── api.py           # API 接口
│   │   └── management/      # 管理命令（seed）
│   ├── booking_system/      # Django 项目配置
│   ├── media/               # 上传文件目录
│   ├── db.sqlite3           # SQLite 数据库
│   ├── manage.py            # Django 管理脚本
│   └── requirements.txt     # Python 依赖
├── frontend/                # Qwik City 前端
│   ├── src/
│   │   ├── routes/          # 页面路由
│   │   ├── components/      # 组件
│   │   └── api/             # API 封装
│   └── public/              # 静态资源
└── README.md
```

## 快速开始

### 一、后端启动

#### 1. 进入后端目录

```bash
cd backend
```

#### 2. 创建虚拟环境并安装依赖

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

#### 3. 初始化数据库

```bash
python manage.py makemigrations booking
python manage.py migrate
```

#### 4. 导入演示数据（seed）

```bash
python manage.py seed
```

seed 命令会创建以下内容：

**演示账号：**

| 账号 | 密码 | 角色 | 说明 |
|------|------|------|------|
| sales01 | sales123 | 外贸业务员 | 负责创建和补正订舱申请 |
| sales02 | sales123 | 外贸业务员 | 备用业务员账号 |
| doc01 | doc123 | 单证主管 | 负责审核和办理订舱 |
| manager01 | manager123 | 业务经理 | 负责最终收口和同步 |

**四类演示数据：**

| 状态 | 订舱号 | 客户名称 | 说明 |
|------|--------|----------|------|
| 待审核 | BK202606001 | 环球国际贸易有限公司 | 新创建的待审核订舱 |
| 待审核 | BK202606002 | 华盛进出口贸易公司 | 有部分资料的待审核订舱 |
| 审核通过 | BK202606003 | 远洋科技股份有限公司 | 单证主管已审核通过 |
| 待补正 | BK202606004 | 恒达物流有限公司 | 缺装箱单和商业发票，待补正 |
| 已同步 | BK202606005 | 利丰贸易（上海）有限公司 | 经理已同步完成的订舱 |
| 已驳回 | BK202606006 | 新海联贸易有限公司 | 客户资质不符被驳回 |

#### 5. 启动后端服务

```bash
python manage.py runserver 0.0.0.0:8008
```

后端服务将在 `http://localhost:8008` 启动。

API 文档：`http://localhost:8008/api/docs`

### 二、前端启动

#### 1. 进入前端目录

```bash
cd frontend
```

#### 2. 安装依赖

```bash
npm install
```

#### 3. 启动开发服务器

```bash
npm run dev
```

前端服务将在 `http://localhost:3008` 启动。

前端已配置代理，所有 `/api` 和 `/media` 请求会自动转发到后端 `http://localhost:8008`。

### 三、访问系统

1. 打开浏览器访问 `http://localhost:3008`
2. 使用演示账号登录（推荐先用 `sales01 / sales123` 体验业务员流程）
3. 查看订舱申请列表，按状态分组浏览
4. 点击「详情」查看完整信息、装柜确认、订舱登记、附件和处理轨迹
5. 点击「批量导入」上传 Excel/CSV 文件测试导入功能
6. 切换不同角色账号体验完整流程

## 业务流程说明

### 角色权限

- **外贸业务员**：创建订舱、补正材料、上传附件
- **单证主管**：审核订舱、办理登记、确认装柜
- **业务经理**：同步系统、最终驳回收口

### 状态流转

```
待审核 → 审核通过 → 已同步
   ↓         ↓
待补正    已驳回
   ↓
待审核（补正后重新提交）
```

### 批量导入结果类型

- **新增**：订舱号不存在，创建新记录
- **覆盖**：订舱号存在且状态可编辑，更新记录
- **冲突**：订舱号存在但状态不可编辑（如已同步），无法覆盖
- **失败**：数据校验错误或其他异常

### 失败原因分类

- **缺证据**：缺少必要的附件或证明材料
- **越权**：当前角色无权限执行该操作
- **旧版本**：数据版本已过期，需重新获取
- **状态冲突**：当前状态不允许执行该操作
- **校验错误**：数据格式或内容校验不通过

## 补正入口

在订舱详情页：

1. 当状态为「待补正」时，可点击顶部的「补正」按钮
2. 补正弹窗中可修改订舱基本信息和装柜确认信息
3. 填写补正意见后提交，状态自动转回「待审核」
4. 补正操作会完整记录在处理轨迹中

## 批量导入模板

Excel/CSV 文件表头参考（中英文均可）：

| 中文表头 | 英文表头 | 说明 |
|----------|----------|------|
| 订舱号 | booking_no | 必填，唯一标识 |
| 客户名称 | customer_name | 必填 |
| 发货人 | shipper | 可选 |
| 收货人 | consignee | 可选 |
| 通知人 | notify_party | 可选 |
| 装货港 | pol | 可选 |
| 卸货港 | pod | 可选 |
| 目的地 | final_dest | 可选 |
| 船名 | vessel | 可选 |
| 航次 | voyage | 可选 |
| 柜型 | container_type | 可选 |
| 柜量 | container_qty | 可选，数字 |
| 货物描述 | cargo_desc | 可选 |
| 重量 | weight | 可选，数字 |
| 体积 | volume | 可选，数字 |

## 端口配置

- **前端**：3008
- **后端**：8008
- **CORS**：已配置允许所有来源（开发环境）

## 数据库说明

本地使用 SQLite 数据库，文件位于 `backend/db.sqlite3`。

所有数据均持久化存储：
- 订舱申请及装柜确认、订舱登记
- 附件信息（文件存在 `backend/media/attachments/`）
- 操作记录（完整的处理轨迹）
- 批量导入记录及重试记录

## 开发说明

### 后端 API 接口

- `POST /api/auth/login` - 登录
- `POST /api/auth/logout` - 登出
- `GET /api/auth/me` - 获取当前用户
- `GET /api/statistics` - 获取统计数据
- `GET /api/bookings` - 订舱列表
- `GET /api/bookings/:id` - 订舱详情
- `POST /api/bookings` - 创建订舱
- `PUT /api/bookings/:id` - 更新订舱
- `POST /api/bookings/:id/correction` - 补正订舱
- `POST /api/bookings/:id/review` - 审核订舱
- `POST /api/bookings/:id/handle` - 办理/同步/驳回
- `GET /api/bookings/:id/attachments` - 附件列表
- `POST /api/bookings/:id/attachments` - 上传附件
- `POST /api/batch/import` - 批量导入
- `GET /api/batch/imports` - 导入批次列表
- `GET /api/batch/imports/:id` - 导入批次详情
- `POST /api/batch/imports/:id/retry` - 重试失败项

## License

MIT
