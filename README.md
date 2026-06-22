# 长租公寓-历史记录追溯租约申请系统

> 三角色接力处理 · 操作全程入库可追溯 · 批量处理前置校验
> 租务专员建单 → 维修协调员推进 → 门店经理复核归档

---

## 一、数据库初始化说明

### 1.1 数据库选型
- **本地 SQLite**：文件名 `lease-app.db`，存放于 `backend/` 运行目录
- **ORM**：TypeORM + `sql.js`（纯 JS 实现，无需本地编译，兼容 Node 26+），配置见 `backend/src/app.module.ts`
- **自动建表**：启动 NestJS 服务时 `synchronize: true` 自动同步所有实体结构，**无需手动执行 SQL**
- **加密算法**：`bcryptjs`（纯 JS，替代原生 bcrypt，兼容所有 Node 版本）

### 1.2 实体与表结构（5 张表）

| 表名（实体） | 说明 | 关键字段 |
|---|---|---|
| **user** | 系统用户（4 种角色） | id, username(唯一), password(bcrypt), realName, role, storeName |
| **lease_application** | 租约申请（核心表） | id, leaseNo(唯一, LA2024xxxxxx), tenantName, idCardNo, phone, roomNo, roomType, monthlyRent, leaseMonths, startDate, endDate, status, currentStage, createdBy, assignedTo, reviewedBy, isOverdue, overdueHours, rejectionReason, hasMissingDocs, missingDocList, **version(@VersionColumn 乐观锁防覆盖)** |
| **process_trace** | 处理轨迹（反推责任） | id, leaseApplicationId, operatorId, operatorName, operatorRole, action, fromStatus, toStatus, stage, remark, **failureReason, exceptionType** |
| **attachment** | 附件入库 | id, leaseApplicationId, fileName, fileType, fileSize, uploadedBy, uploadedAt |
| **room** | 房态表 | id, roomNo(唯一), building, floor, roomType, monthlyRent, status(空房/已租/维修中) |

### 1.3 数据状态集合（固定三值）
```
待审核（PENDING）→ 审核通过（APPROVED）→ 已同步（SYNCED）
```

### 1.4 三大办理阶段（三环节联动）
```
租客签约（入口数据，租务专员录入）
    → 房态确认（过程核对，维修协调员检查）
        → 入住交接（最终证据，门店经理复核）
```

### 1.5 数据库初始化触发时机
- NestJS 启动时自动执行 `SeedService.onModuleInit`（见 `backend/src/seed/seed.service.ts`）
- 若 `lease-app.db` 已存在，已初始化的数据（按 leaseNo、username 唯一键）**不会重复插入**，可安全重启
- 如需**重新初始化演示数据**：删除 `backend/lease-app.db` 后重启后端即可

---

## 二、演示账号（密码统一 `123456`）

| 用户名 | 真实姓名 | 角色（role） | 门店 | 权限说明 |
|---|---|---|---|---|
| `admin` | 系统管理员 | 系统管理员（ADMIN） | - | 最高权限，可执行所有操作，查看所有数据 |
| `zhuwuyuan` | 张专员 | 租务专员（RENTAL_CLERK） | 朝阳门店 | 创建租约申请、推进「租客签约→房态确认」阶段 |
| `weixiu` | 李协调 | 维修协调员（MAINTENANCE_COORDINATOR） | 朝阳门店 | 推进「房态确认→入住交接」阶段、房态设施检查 |
| `jingli` | 王经理 | 门店经理（STORE_MANAGER） | 朝阳门店 | 审核通过、退回补正、同步归档、批量处理 |

> 💡 登录页提供 4 个演示账号的**快捷标签按钮**，一键登录无需输入。

---

## 三、8 个租约申请演示样例（覆盖所有异常场景）

后端启动后自动插入以下 8 个样例，编号 `LA2024000001 ~ LA2024000008`：

| 租约号 | 租客 | 场景分类 | 当前状态 | 阶段 | 预期测试点 |
|---|---|---|---|---|---|
| **LA2024000001** | 张三 | ✅ 顺利流程 | 待审核 | 入住交接 | 可直接「审核通过」（材料齐全、在最后阶段） |
| **LA2024000002** | 李四 | 📋 缺材料 | 待审核 | 租客签约 | hasMissingDocs=true；批量审核时被**材料问题**拦截：缺失「身份证复印件,收入证明」 |
| **LA2024000003** | 王五 | ⏰ 超时逾期 | 待审核 | 房态确认 | 创建于 5 天前，overdueHours=96，isOverdue=true；批量处理时被**时限问题**拦截：超期未处理96小时 |
| **LA2024000004** | 赵六 | 🔄 退回补正 | 待审核 | 租客签约 | rejectionReason='收入证明金额不足'，missingDocList='补充收入证明'；详情页顶部黄色预警 |
| **LA2024000005** | 钱七 | ⚠️ 状态冲突 | 审核通过 | 入住交接 | 已处于 APPROVED 状态，尝试「批量审核通过」触发 **STATUS 冲突**：需从待审核→审核通过 |
| **LA2024000006** | 孙八 | ✅ 已同步完成 | 已同步 | 入住交接 | 完整三阶段轨迹，可在「处理统计」中计入 synced 统计 |
| **LA2024000007** | 测试重复 | 🔂 重复补录用 | 待审核 | 房态确认 | 与 LA2024000008 同房号+同租客（演示场景，建单拦截说明） |
| **LA2024000008** | 周九 | 🔒 覆盖写入测试 | 待审核 | 租客签约 | version=2；模拟多用户并发编辑时乐观锁拦截 |

> 每个样例自动关联 2 个附件（租赁合同 PDF、身份证 JPG）和完整处理轨迹记录，可在详情页「Tabs」中查看。

---

## 四、常见异常说明（接口校验逻辑）

### 4.1 四大异常类型（exceptionType）

| 枚举值 | 中文 | 触发条件 | 典型错误消息 |
|---|---|---|---|
| **MATERIAL** | 材料问题 | hasMissingDocs=true / missingDocList 非空 / currentStage 未到入住交接就审核 | `缺失材料:身份证复印件,收入证明` `阶段房态确认资料不完整` |
| **PERMISSION** | 权限问题 | 角色与操作不匹配（越权） | `越权推进: 阶段入住交接需角色维修协调员` `当前角色无权审核通过` `仅租务专员可创建` |
| **TIMELIMIT** | 时限问题 | 租约创建 > 72 小时且未同步（非 SYNCED） | `申请已超期未处理96小时` `租约申请创建已超过72小时` |
| **STATUS** | 状态问题 | 状态流转顺序错误 / 重复补录 / 乐观锁版本冲突 | `状态冲突: 需从待审核转为审核通过` `重复补录: 该租客此房间本月已有申请` `覆盖写入拦截:记录已被其他用户修改` `房态冲突: 当前房间状态为已租` |

### 4.2 批量处理执行前校验顺序
接口 `POST /lease-applications/batch-process` 对 `leaseIds[]` **逐项检查**，异常项跳过并写入 failed 列表：

```
Step 1 — 资料缺失检查：hasMissingDocs || missingDocList>0 → MATERIAL 跳过
Step 2 — 状态冲突检查：非目标前置状态 → STATUS 跳过
         (目标 APPROVED 必须当前 PENDING；目标 SYNCED 必须当前 APPROVED)
Step 3 — 越权推进检查：角色不在权限链内 → PERMISSION 跳过
Step 4 — 超期未处理检查：diffHours>72 && 非SYNCED → TIMELIMIT 跳过
Step 5 — 以上均通过：执行 save() 并写入轨迹
```

返回结构：
```json
{
  "code": 0, "message": "success",
  "data": {
    "success": [{ "leaseId", "leaseNo", "status" }],
    "failed":  [{ "leaseId", "leaseNo", "exceptionType", "reason" }]
  }
}
```

### 4.3 建单拦截（历史追溯）
- **重复补录拦截**：同 `tenantName + roomNo + 同月` 已有申请 → 抛 STATUS 异常，并在原申请上追加「重复补录拦截」轨迹记录
- **房态冲突拦截**：所选房间状态非「空房」 → STATUS 异常
- **越权建单**：非租务专员 / 管理员 → PERMISSION 异常

### 4.4 覆盖写入拦截（乐观锁）
`lease_application.version` + `@VersionColumn`：更新时 TypeORM 自动附加 `WHERE version = 当前值`，若版本不匹配 → 抛：
```
exceptionType = STATUS
message = "覆盖写入拦截:记录已被其他用户修改"
```
详情页底部固定栏显示 `版本 vX（乐观锁防覆盖写入）`。

---

## 五、本地启动方式

### 5.0 环境要求
- Node.js ≥ 18.x
- npm ≥ 9.x
- 本地无占用端口：**前端 3005**、**后端 8005**

### 5.1 启动后端（端口 8005）

```bash
# 终端 1
cd backend

# 首次运行：安装依赖
npm install
# 或国内源加速：npm install --registry=https://registry.npmmirror.com

# 启动（开发模式，热更新）
npm run start:dev
```

启动成功日志：
```
[Nest] 1234  - LOG [RouterExplorer] Mapped {/auth/login, POST} route
[Nest] 1234  - LOG [SeedService] 开始初始化演示数据...
[Nest] 1234  - LOG [SeedService] 演示数据初始化完成！
[Nest] 1234  - LOG [NestApplication] Nest application successfully started +8ms
```
访问接口基地址：`http://localhost:8005`（自带 CORS 允许 `http://localhost:3005`）

### 5.2 启动前端（端口 3005）

```bash
# 终端 2（新开）
cd frontend

# 首次运行：安装依赖
npm install

# 启动（开发模式，热更新）
npm run dev
```

启动成功日志：
```
  VITE v5.x.x  ready in 568 ms
  ➜  Local:   http://localhost:3005/
```
浏览器打开：**http://localhost:3005**

### 5.3 CORS 与请求地址
| 项目 | 地址 | 说明 |
|---|---|---|
| 前端本地服务 | `http://localhost:3005` | `vite.config.ts` server.port=3005 |
| 后端本地服务 | `http://localhost:8005` | `main.ts` app.listen(8005) |
| 前端 API 请求 | 直连 `http://localhost:8005` | 双配置：`VITE_API_BASE` / axios baseURL 默认值 |
| CORS 白名单 | `http://localhost:3005` | `app.enableCors({ origin, credentials: true })` |

> 注：`vite.config.ts` 也配置了 `/api` 代理 → `http://localhost:8005`，实际代码采用双配置直连方式。

---

## 六、目录结构速览

```
trae-123-5/
├── README.md                     # 本文件（初始化/演示账号/异常说明/启动方式）
├── backend/
│   ├── .env                      # PORT=8005, JWT_SECRET
│   ├── package.json              # NestJS + TypeORM + better-sqlite3
│   ├── tsconfig.json
│   ├── lease-app.db              # （首次启动自动生成）SQLite 数据库
│   └── src/
│       ├── main.ts               # 入口（端口8005 + CORS + ValidationPipe）
│       ├── app.module.ts         # TypeORM SQLite 根模块
│       ├── constants/enums.ts    # 4 枚举：UserRole/LeaseStatus/ProcessStage/ExceptionType
│       ├── entities/             # 5 实体（user/lease/process-trace/attachment/room）
│       ├── dto/                  # 6 DTO（登录/创建/更新/批量/筛选/阶段推进）
│       ├── auth/                 # JWT 鉴权 + Roles 守卫
│       ├── user/                 # 用户模块
│       ├── lease-application/    # 核心：Service 批量校验 + Controller 9 接口
│       ├── process-trace/        # 轨迹模块（入库+查询）
│       ├── attachment/           # 附件模块
│       ├── room/                 # 房态模块
│       └── seed/                 # onModuleInit 自动注入演示数据
└── frontend/
    ├── package.json              # React 18 + Vite + antd + zustand
    ├── vite.config.ts            # 端口 3005 + /api 代理
    ├── .env.development          # VITE_API_BASE=http://localhost:8005
    └── src/
        ├── main.tsx, App.tsx     # 入口 + 路由（鉴权守卫 RequireAuth）
        ├── types/index.ts        # 全量类型（与后端枚举对齐）
        ├── utils/format.ts       # 状态/阶段/角色/异常中文映射
        ├── store/authStore.ts    # zustand + localStorage 持久化
        ├── api/                  # request 拦截器（token/异常中文提示）+ 各业务 API
        └── pages/
            ├── Login.tsx         # 4 演示账号一键快捷登录
            ├── Layout.tsx        # Sider + Header（门店/角色/退出）
            ├── Home.tsx          # 重定向到租约列表
            ├── RoomList.tsx      # 房态统计 + 表格
            ├── Statistics.tsx    # 处理统计（超期/缺材料明细）
            └── lease/
                ├── LeaseList.tsx    # 筛选 + 多选 + 批量推进 Modal（含异常项列表）
                ├── LeaseCreate.tsx  # 选房自动填充户型租金、租期回算到期日
                └── LeaseDetail.tsx  # 三栏布局：基本信息 | 三环节联动表单 | 操作面板
                                                   # Tabs：处理轨迹 / 附件列表 / 异常记录
                                                   # 底部固定操作栏（版本号+超期提醒+快捷按钮）
```

---

## 七、快速验证清单

| # | 操作 | 登录身份 | 预期结果 |
|---|---|---|---|
| 1 | 一键登录租务专员 → 新建租约申请 → 选 B201 → 提交 | zhuwuyuan | 进入详情，状态=待审核，阶段=租客签约 |
| 2 | 同租约：点击「推进至房态确认」 | zhuwuyuan / weixiu | 阶段变为房态确认；轨迹新增一条推进记录 |
| 3 | 切换 weixiu → 推进至入住交接 | weixiu | 阶段变为入住交接；否则 PERMISSION 越权 |
| 4 | 切换 jingli → 查看 LA2024000001 → 审核通过 | jingli | 状态变为审核通过 |
| 5 | 继续「同步归档」 | jingli | 状态变为已同步 |
| 6 | 多选 LA002+LA003+LA005 → 批量审核通过 | jingli | 成功0条，失败3条，异常类型分别为 MATERIAL/TIMELIMIT/STATUS |
| 7 | 尝试 zhuwuyuan 创建 租客=测试重复 + 房号=A101 | zhuwuyuan | 被拦截：重复补录: 该租客此房间本月已有申请 |
| 8 | 详情页 → Tabs → 处理轨迹 Tab | 任意登录 | 按时间倒序，异常行带红色失败原因列 |

---

© 长租公寓历史记录追溯租约申请系统 · 端口：前端3005 · 后端8005
