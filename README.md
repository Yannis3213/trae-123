# 便利店连锁-月底集中处理排班记录系统

## 项目概述

便利店连锁班次排班、考勤确认、异常补录的月底集中处理系统。支持多角色权限管理、状态流转、批量处理、审计轨迹追踪。

## 技术栈

- **前端**: Next.js 14 App Router + React 18 + TypeScript
- **后端**: Python + Django 5 + Django Ninja
- **数据库**: SQLite

## 端口配置

| 服务 | 端口 |
|------|------|
| 前端 | 3108 |
| 后端 | 8108 |

> 前端请求地址、后端监听端口、CORS 白名单均使用上述端口配置。

## 角色配置

| 角色 | 用户名 | 说明 |
|------|--------|------|
| 店长 | store_mgr_01 | 建单 |
| 排班登记员 | registrar_01 | 发起/补正 |
| 排班审核主管 | supervisor_01 | 办理审核 |
| 营运督导 | ops_super_01 | 推进复查 |
| 复核负责人 | reviewer_01 | 复核归档 |
| 总部运营 | hq_ops_01 | 复核归档 |

## 业务模块

1. **班次排班**: 管理各门店月度班次排班登记
2. **考勤确认**: 确认各门店月度考勤数据
3. **排班记录登记**: 排班记录登记、补正、归档管理

## 状态流转

```
草稿 → 待确认 → 待审核 → 已复查 → 已归档
         ↓        ↓        ↓
       异常 ←─── 异常 ←── 异常
         ↑        ↑
         └─ 重新提交 / 复查
```

## 快速启动

### 后端启动

```bash
cd backend
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_data
python manage.py runserver 0.0.0.0:8108
```

### 前端启动

```bash
cd frontend
npm install
npm run dev
```

### 访问地址

- 前端: http://localhost:3108
- 后端 API: http://localhost:8108/api/
- API 文档: http://localhost:8108/api/docs

## API 校验规则

退回重新提交时检查：
- **资料缺失**: 班次排班数量/证据、考勤确认数量/证据完整性
- **状态冲突**: 当前状态是否允许执行操作
- **越权推进**: 当前角色/处理人是否有权限
- **超期未处理**: 超过截止时间的记录拦截
- **版本冲突**: 乐观锁校验，防止并发修改

异常拦截均会记录审计备注，便于追溯。

## 到期预警

- **正常**: 截止时间 > 1天
- **临期**: 截止时间 ≤ 1天
- **逾期**: 已超过截止时间

节点超时落到责任人，逾期批量推进时逐条拦截，可回到详情补正动作、查看异常原因。

## 数据持久化

SQLite 持久化存储：
- 排班记录 (schedule_record)
- 附件 (attachment)
- 处理记录 (processing_record)
- 审计备注 (audit_note)
- 异常原因 (exception_reason)
