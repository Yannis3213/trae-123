# K12培训机构-月底集中处理测评记录系统

## 一、系统概述

本系统为 K12 培训机构打造的月底集中处理测评记录平台，围绕测评记录的登记、过程核验、复核归档全流程，实现多角色协同作业。

### 核心特点

- **岗位分离**：教务老师只做创建和补正、班主任只做处理、校区校长只做复核
- **三分组统计**：列表按「待签收」「异常回传」「签收完成」分组统计
- **三段式证据链**：测评报名（入口数据）、成绩录入（过程核对）、学习建议（最终证据）
- **批量处理**：支持批量通过、批量退回，逐条返回成功/失败原因
- **留痕可追溯**：补正动作、异常原因、处理轨迹全部入库留痕
- **逾期管控**：逾期单据不能整批放行，需单独处理

---

## 二、数据库初始化

### 数据库说明

- 数据库类型：SQLite（本地文件存储，无需额外安装）
- 数据库文件路径：`backend/data/assessment.db`
- 首次启动时自动创建数据库表结构

### 自动建表

后端服务首次启动时，会通过 GORM AutoMigrate 自动创建以下数据表：

| 表名 | 说明 |
|------|------|
| users | 用户表（账号、角色） |
| assessments | 测评记录表（核心业务表） |
| attachments | 附件表（报名表、成绩单、学习建议等） |
| process_tracks | 处理轨迹表（操作日志，含成绩/建议/异常原因快照） |

### 核心字段说明

#### 测评记录（assessments）

| 字段 | 类型 | 说明 |
|------|------|------|
| status | string | 业务状态：pending / normal / lack_material / overdue / returned / completed |
| sign_status | string | 分组状态：to_sign（待签收）/ abnormal（异常回传）/ signed（签收完成） |
| score | float | 测评成绩 |
| suggestion | text | 学习建议 |
| abnormal_reason | text | 异常/退回原因 |
| correction_note | text | 教务补正说明 |
| handler_name | string | 处理人（班主任） |
| reviewer_name | string | 复核人（校长） |

#### 处理轨迹（process_tracks）

每条操作都会写入处理轨迹，包含操作时刻的完整快照：

| 字段 | 类型 | 说明 |
|------|------|------|
| action | string | 动作名称（创建/审核通过/退回/标记缺料/标记逾期/复核等） |
| from_status | string | 操作前状态（"status/sign_status" 双轴格式） |
| to_status | string | 操作后状态 |
| score | float | 操作时刻的成绩快照 |
| suggestion | text | 操作时刻的学习建议快照 |
| abnormal_reason | text | 操作时刻的异常原因快照 |
| correction_note | text | 操作时刻的补正说明快照 |
| operator_name / operator_role | string | 操作人姓名与角色 |

### 初始化演示数据

系统启动时会自动检测是否已有数据，若为空则自动插入演示数据，包括：

- 4 个演示账号（教务老师、班主任、校区校长、管理员）
- 10 条测评记录（覆盖各种状态：正常、缺料、逾期、退回、已完成、待复核）
- 30 条处理轨迹（每条记录含完整的操作留痕，含成绩、建议、异常原因快照）
- 8 份附件样例（报名表、成绩条、学习建议等分类）

> 如需重置数据，删除 `backend/data/assessment.db` 文件后重启后端服务即可。

---

## 三、演示账号

所有账号密码均为：`123456`

| 用户名 | 姓名 | 角色 | 权限说明 |
|--------|------|------|----------|
| teacher1 | 李老师 | 教务老师 | 创建测评记录、补正退回的记录 |
| homeroom1 | 王班主任 | 班主任 | 处理测评记录、批量通过/退回 |
| principal1 | 张校长 | 校区校长 | 复核归档、批量复核通过/退回 |
| admin | 系统管理员 | 管理员 | 全部权限 |

### 角色切换

系统支持在工作台顶部快速切换角色，方便演示不同岗位的操作视角。

---

## 四、常见异常说明

系统预置了多种异常场景，均可在演示数据中找到对应样例：

### 1. 缺料（lack_material → abnormal）

- **说明**：测评记录缺少必要材料（如学习建议、成绩条等）
- **样例**：李四 - 期末语文测评、冯十一 - 作文竞赛（缺成绩+缺附件）
- **处理方式**：教务老师补正材料后重新提交

### 2. 逾期（overdue → abnormal）

- **说明**：超过截止日期仍未处理的测评记录
- **样例**：王五 - 期末英语测评（已逾期）
- **特殊规则**：逾期单据**不能整批放行**，需逐条单独处理；也不能直接补正
- **处理方式**：联系教务老师确认后，由班主任先取消逾期标记再处理

### 3. 退回（returned → abnormal）

- **说明**：班主任或校长审核不通过，退回给教务老师补正
- **样例**：
  - 孙七 - 单元测试（班主任退回：成绩录入有误+缺建议）
  - 陈十二 - 小升初模拟考（校长退回：学习建议深度不足）
- **处理方式**：教务老师查看退回原因，补正后重新提交

### 4. 待复核（completed → to_sign）

- **说明**：班主任已处理完成，等待校长复核
- **样例**：周八 - 毕业测评
- **处理方式**：校长复核通过后进入签收完成

### 5. 批量处理失败

- **说明**：批量操作时，部分记录因状态不满足或数据缺失导致失败
- **返回结果**：逐条返回成功/失败状态及错误码（NOT_FOUND / OVERDUE_BLOCKED / LACK_SCORE / LACK_SUGGESTION 等 13 类）
- **定位方式**：批量结果弹窗中查看每条记录的失败原因 + 详细建议

---

## 五、本地启动方式

### 环境要求

- **Node.js** >= 18
- **Go** >= 1.21

### 端口说明

- 前端服务：**3006** 端口
- 后端服务：**8006** 端口

### CORS 配置

后端已配置 CORS 允许 `http://localhost:3006` 跨域访问。
前端通过 Vite 代理 `/api` 路径到 `http://localhost:8006`，请求地址保持同步。

---

### 步骤一：启动后端服务

```bash
cd backend

# 安装依赖（首次运行）
go mod tidy

# 创建数据目录
mkdir -p data

# 构建并启动
go run main.go

# 或先编译再运行
go build -o server .
./server
```

后端启动成功后会输出：
```
Database initialized successfully
Seed data created successfully
Server starting on port 8006...
```

---

### 步骤二：启动前端服务

```bash
# 在项目根目录
cd /path/to/project

# 安装依赖（首次运行）
npm install

# 启动开发服务器
npm run dev
```

前端启动成功后会输出：
```
VITE v5.x.x  ready in xxx ms
➜  Local:   http://localhost:3006/
```

---

### 步骤三：访问系统

打开浏览器访问：**http://localhost:3006**

使用演示账号登录即可开始体验。

---

## 六、功能清单

### 工作台主页

- [x] 顶部角色切换器（演示用）
- [x] 统计卡片：待签收、异常回传、签收完成、全部
- [x] 点击统计卡片可筛选对应分组
- [x] 筛选栏：年级、科目、状态、关键词搜索
- [x] 测评记录列表（分页）
- [x] 批量选择与批量操作
- [x] 右侧详情面板（点击列表项显示）

### 测评记录详情

- [x] 基本信息展示
- [x] 成绩与学习建议
- [x] 异常原因展示（异常记录）
- [x] 补正说明展示（补正后的记录）
- [x] 相关附件列表
- [x] 处理轨迹时间线
- [x] 操作按钮（根据角色动态显示）

### 状态流转

双轴状态模型：业务状态（status）× 分组状态（sign_status）

```
【待签收组 to_sign】        【异常回传组 abnormal】        【签收完成组 signed】
                                                                            
normal ────┐            lack_material ───┐             completed / signed    
           │ 班主任approve               │ 教务补正       (校长复核通过后)    
           │ (需成绩+建议非空)           │                              
           └──→ completed / to_sign ────┘                              
                 （班主任处理后）             
                      │                    returned ────────┐             
                      │ 校长复核           (班主任/校长退回)  │ 教务补正   
                      │                                       │           
                      └───────────────────────────────────────┘           
                                                                            
overdue ──────────────────────────────────────────── (逾期禁止直接补正/批量通过)
```

### 批量处理

- [x] 批量选择（全选/多选）
- [x] 批量通过（支持统一补录成绩和学习建议）
- [x] 批量退回（支持统一填写退回原因，写入 abnormal_reason 字段）
- [x] 逐条返回处理结果（成功/失败 + 错误码 + 详细提示 + 异常原因）
- [x] 逾期记录自动拦截（批量失败）
- [x] 操作轨迹自动记录（含成绩/建议/异常原因快照）

---

## 七、目录结构

```
trae-123-6/
├── backend/                 # 后端（Go + Gin）
│   ├── main.go             # 入口文件
│   ├── go.mod              # Go 依赖
│   ├── models/             # 数据模型
│   │   └── models.go       # Assessment/ProcessTrack/BatchResult 等模型
│   ├── handlers/           # 接口处理器
│   │   ├── auth.go         # 登录认证
│   │   ├── assessment.go   # 测评记录 CRUD + 处理 + 批量
│   │   └── attachment.go   # 附件管理
│   ├── middleware/         # 中间件
│   │   └── auth.go         # JWT 认证 + 角色权限
│   ├── utils/              # 工具函数
│   │   ├── database.go     # 数据库初始化 + 种子数据
│   │   ├── jwt.go          # JWT 工具
│   │   └── password.go     # 密码哈希
│   └── data/               # SQLite 数据库文件目录
│       └── assessment.db   # 运行时自动生成
├── src/                     # 前端（SolidJS）
│   ├── main.tsx            # 入口（render App）
│   ├── App.tsx             # 路由配置 + RequireAuth 守卫
│   ├── index.css           # 全局样式
│   ├── lib/
│   │   └── api.ts          # API 封装（含 batchHandle 扩展参数）
│   └── pages/
│       ├── Login.tsx       # 登录页（表单+快速登录）
│       └── Home.tsx        # 工作台主页（列表+详情+弹窗）
├── index.html
├── vite.config.ts          # Vite 配置（端口3006 + API代理）
├── package.json            # 前端依赖（solid-js + @solidjs/router）
└── README.md
```

---

## 八、API 接口列表

### 认证接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/login` | 用户登录 |
| GET | `/api/user` | 获取当前用户信息 |

### 测评记录接口

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | `/api/assessments` | 获取测评记录列表 | 所有登录用户 |
| GET | `/api/assessments/stats` | 获取统计数据 | 所有登录用户 |
| GET | `/api/assessments/:id` | 获取详情 | 所有登录用户 |
| POST | `/api/assessments` | 创建测评记录 | 教务老师/管理员 |
| PUT | `/api/assessments/:id` | 更新/补正记录 | 教务老师/管理员 |
| POST | `/api/assessments/:id/handle` | 处理/复核记录 | 班主任/校长/管理员 |
| POST | `/api/assessments/batch` | 批量处理 | 班主任/校长/管理员 |
| DELETE | `/api/assessments/:id` | 删除记录 | 教务老师/管理员 |

### 附件接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/attachments/by-assessment/:id` | 获取测评记录的附件列表 |
| POST | `/api/attachments/by-assessment/:id` | 上传附件（元数据） |
| DELETE | `/api/attachments/item/:id` | 删除附件 |

---

## 九、技术栈

### 后端

- **框架**：Gin v1.9.1
- **ORM**：GORM v1.25.5
- **数据库**：SQLite
- **认证**：JWT（golang-jwt v5.2.0）
- **跨域**：gin-contrib/cors

### 前端

- **框架**：SolidJS v1.8（类 SolidStart 路由结构）
- **路由**：@solidjs/router v0.13（Router + Route 声明式路由 + Navigate 守卫）
- **构建工具**：Vite v5
- **样式**：内联样式对象（无额外 UI 库）

---

## 十、使用演示建议

1. **教务老师视角**（teacher1）
   - 查看自己创建的记录
   - 对退回的记录进行补正
   - 创建新的测评记录

2. **班主任视角**（homeroom1）
   - 查看待签收列表
   - 单条/批量处理记录
   - 对有问题的记录退回

3. **校长视角**（principal1）
   - 查看已完成的记录
   - 复核归档
   - 查看整体统计数据

4. **异常流程演示**
   - 演示缺料记录的补正流程
   - 演示逾期记录不能批量通过的限制
   - 演示退回-补正-重新提交的完整闭环

