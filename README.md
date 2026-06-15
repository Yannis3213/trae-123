# 农业合作社-月底集中处理病虫害处理单系统

## SQLite Seed 说明

系统使用本地 SQLite 数据库（`data/pest_control.db`），首次启动自动初始化表结构并植入种子数据。数据库文件持久化存储，重启后数据不丢失。

### 演示账号

| 角色 | 用户名 | 密码 | 权限说明 |
|------|--------|------|---------|
| 病虫害处理登记员 | registrar | registrar123 | 发起处理单、补正材料、查看自己提交的单据 |
| 病虫害处理审核主管 | reviewer | reviewer123 | 办理审核（处置建议、复查登记）、退回单据、查看待办 |
| 农业合作社复核负责人 | approver | approver123 | 复核归档、查看所有单据、处理逾期异常 |

### 四类演示数据

1. **缺材料** — 单据状态为"核验失败"，异常类型 `missing_material`，提示登记员补正
   - 示例单据：「小麦赤霉病疑似报告-缺田间照片」「玉米螟虫害初报-缺地块坐标」
2. **逾期** — 超过处理期限，列表中标红，批量推进时拦截
   - 示例单据：「水稻稻瘟病紧急上报」「大豆蚜虫大面积发生报告」
3. **退回** — 审核主管退回登记员，需补正后重新提交
   - 示例单据：「棉花枯萎病复核退回」「油菜菌核病处置退回」
4. **并发冲突** — 两人同时操作同单据时提示冲突，需刷新后重试
   - 示例单据：「温室番茄灰霉病冲突单据」

另有正常流程单据（待核验、核验完成、已归档）供完整流转测试。

### 补正入口

- 登记员登录后，在"核验失败"状态的处理单详情页可看到「补正」按钮
- 点击补正弹窗可选择补充的段落（上报/处置/复查），填写补充内容和补正原因
- 补正操作自动记录到补正留痕表和时间线

## 本地启动方式

### 前置条件

- Go 1.22+
- Node.js 18+
- CGO 环境（macOS 自带，SQLite 驱动需要）

### 启动后端服务（端口 8009）

```bash
cd backend
go run ./cmd/
```

后端服务启动后：
- API 地址：http://localhost:8009
- SQLite 数据库：`data/pest_control.db`（自动创建）
- CORS 已配置允许 http://localhost:3009

### 启动前端服务（端口 3009）

```bash
cd frontend
npm install
npm run dev
```

前端服务启动后：
- 访问地址：http://localhost:3009
- API 请求代理到 http://localhost:8009

### CORS 和请求地址同步

- 后端 CORS 配置允许 `http://localhost:3009` 的跨域请求
- 前端 API 基地址配置为 `http://localhost:8009`
- 两端端口和地址需保持一致，不可单独修改

## 状态流转说明

```
登记员发起上报 → 待核验(pending_verify)
  ├→ 审核主管办理处置建议 → 待核验
  │   ├→ 复查登记通过 → 核验完成(verify_complete) → 复核负责人归档(archived)
  │   └→ 复查登记未通过 → 核验失败(verify_failed) → 退回登记员补正 → 待核验
  └→ 审核主管退回 → 核验失败(verify_failed)
```

- 逾期单据在批量推进时自动拦截，需逐单填写异常原因
- 补正动作和异常原因均留痕（supplement_records、exception_records、timeline_events）
- 复核负责人归档前可查看田间管理员和农技员的完整记录

## 项目结构

```
├── backend/                    # Go + Echo 后端
│   ├── cmd/main.go            # 入口文件
│   ├── internal/
│   │   ├── controller/        # HTTP 处理器
│   │   ├── service/           # 业务逻辑
│   │   ├── repository/        # 数据库操作
│   │   ├── model/             # 数据模型
│   │   └── middleware/        # JWT 鉴权中间件
│   └── go.mod
├── frontend/                   # Astro + React Islands 前端
│   ├── src/
│   │   ├── components/        # React Island 组件
│   │   ├── layouts/           # Astro 布局
│   │   ├── pages/             # Astro 页面
│   │   └── lib/               # 工具库和类型定义
│   └── package.json
└── data/                       # SQLite 数据库文件（运行时自动创建）
```
