# 小贷公司-批量导入后校验展期申请系统

## 端口配置

| 服务 | 端口 |
|------|------|
| 前端 (Nuxt 3) | 3104 |
| 后端 (Django Ninja) | 8104 |

## 快速启动

### 后端

```bash
cd backend
source venv/bin/activate
python manage.py migrate
python -c "import os,django;os.environ['DJANGO_SETTINGS_MODULE']='config.settings';django.setup();from apps.seed import seed;seed()"
python manage.py runserver 8104
```

### 前端

```bash
cd frontend
npm install
npm run dev
```

## 测试账号

| 用户名 | 密码 | 角色 |
|--------|------|------|
| credit_officer | 123456 | 信贷员 |
| review_supervisor | 123456 | 展期审核主管 |
| review_manager | 123456 | 小贷公司复核负责人 |

## 工作流

```
待补正 --[信贷员提交]--> 复核中 --[复核负责人通过]--> 办结
   ^                       |
   |----[退回补正]<---------|
   |----[驳回]<-------------|
```

## API 文档

启动后端后访问: http://localhost:8104/api/docs
