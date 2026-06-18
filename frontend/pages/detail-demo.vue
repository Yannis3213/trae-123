<template>
  <div>
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="top-alert"
      title="异常样例演示入口 - 从这里可快速进入包含各类异常（缺材料/逾期/退回/并发冲突）的申请单详情，体验责任链校验"
    />

    <el-row :gutter="16" class="demo-cards">
      <el-col :span="12">
        <el-card shadow="hover" class="demo-card demo-correction" @click="go('CL20240002')">
          <div class="card-header">
            <el-icon :size="28" color="#e6a23c"><WarningFilled /></el-icon>
            <div class="card-title">样例 1：缺材料待补正</div>
            <el-tag type="warning" effect="dark">待补正</el-tag>
          </div>
          <div class="card-body">
            <div class="field-row"><span class="label">申请单号</span><span class="mono">CL20240002</span></div>
            <div class="field-row"><span class="label">养殖场</span><span>第一养殖场</span></div>
            <div class="field-row"><span class="label">异常原因</span><span class="error-text">缺少养殖场健康证明</span></div>
            <div class="field-row"><span class="label">补正次数</span><span>1 次</span></div>
            <div class="field-row"><span class="label">适合角色</span><span>饲养员</span></div>
          </div>
          <div class="card-footer">
            <el-button type="warning" :icon="EditPen">饲养员补正办理</el-button>
          </div>
        </el-card>
      </el-col>

      <el-col :span="12">
        <el-card shadow="hover" class="demo-card demo-returned" @click="go('CL20240006')">
          <div class="card-header">
            <el-icon :size="28" color="#f56c6c"><CircleCloseFilled /></el-icon>
            <div class="card-title">样例 2：兽医退回</div>
            <el-tag type="danger" effect="dark">兽医退回</el-tag>
          </div>
          <div class="card-body">
            <div class="field-row"><span class="label">申请单号</span><span class="mono">CL20240006</span></div>
            <div class="field-row"><span class="label">养殖场</span><span>第三养殖场（肉羊）</span></div>
            <div class="field-row"><span class="label">退回原因</span><span class="error-text">检疫检测出异常指标，需重新送检</span></div>
            <div class="field-row"><span class="label">退回人</span><span>李兽医（兽医主管）</span></div>
            <div class="field-row"><span class="label">适合角色</span><span>饲养员（重新补正）</span></div>
          </div>
          <div class="card-footer">
            <el-button type="danger" :icon="RefreshRight">重新补正提交</el-button>
          </div>
        </el-card>
      </el-col>

      <el-col :span="12">
        <el-card shadow="hover" class="demo-card demo-overdue" @click="go('CL20240007')">
          <div class="card-header">
            <el-icon :size="28" color="#909399"><Clock /></el-icon>
            <div class="card-title">样例 3：逾期未处理</div>
            <el-tag type="info" effect="dark">逾期</el-tag>
          </div>
          <div class="card-body">
            <div class="field-row"><span class="label">申请单号</span><span class="mono">CL20240007</span></div>
            <div class="field-row"><span class="label">养殖场</span><span>第三养殖场（肉羊）</span></div>
            <div class="field-row"><span class="label">逾期原因</span><span class="error-text">超过办理时限 48 小时未处理</span></div>
            <div class="field-row"><span class="label">截止日期</span><span>已超期 72 小时</span></div>
            <div class="field-row"><span class="label">适合角色</span><span>饲养员 / 兽医</span></div>
          </div>
          <div class="card-footer">
            <el-button type="info" :icon="Warning">查看逾期详情</el-button>
          </div>
        </el-card>
      </el-col>

      <el-col :span="12">
        <el-card shadow="hover" class="demo-card demo-manager" @click="go('CL20240011')">
          <div class="card-header">
            <el-icon :size="28" color="#f56c6c"><Finished /></el-icon>
            <div class="card-title">样例 4：场长退回</div>
            <el-tag type="danger" effect="dark">场长退回</el-tag>
          </div>
          <div class="card-body">
            <div class="field-row"><span class="label">申请单号</span><span class="mono">CL20240011</span></div>
            <div class="field-row"><span class="label">养殖场</span><span>第三养殖场（肉羊）</span></div>
            <div class="field-row"><span class="label">退回原因</span><span class="error-text">销售合同条款不清晰，缺少出库单</span></div>
            <div class="field-row"><span class="label">退回人</span><span>王场长（场长）</span></div>
            <div class="field-row"><span class="label">适合角色</span><span>饲养员 / 兽医补充材料</span></div>
          </div>
          <div class="card-footer">
            <el-button type="danger" :icon="RefreshRight">补正材料重新提交</el-button>
          </div>
        </el-card>
      </el-col>

      <el-col :span="12">
        <el-card shadow="hover" class="demo-card demo-reviewing" @click="go('CL20240004')">
          <div class="card-header">
            <el-icon :size="28" color="#409eff"><View /></el-icon>
            <div class="card-title">样例 5：兽医复核中（并发冲突模拟）</div>
            <el-tag type="primary" effect="dark">复核中</el-tag>
          </div>
          <div class="card-body">
            <div class="field-row"><span class="label">申请单号</span><span class="mono">CL20240004</span></div>
            <div class="field-row"><span class="label">养殖场</span><span>第二养殖场（肉牛）</span></div>
            <div class="field-row"><span class="label">当前节点</span><span>兽医主管核验中</span></div>
            <div class="field-row"><span class="label">异常模拟</span><span class="error-text">打开两个标签同时操作可触发并发冲突</span></div>
            <div class="field-row"><span class="label">适合角色</span><span>兽医主管（推进→检疫通过）</span></div>
          </div>
          <div class="card-footer">
            <el-button type="primary" :icon="Promotion">兽医推进办理</el-button>
          </div>
        </el-card>
      </el-col>

      <el-col :span="12">
        <el-card shadow="hover" class="demo-card demo-completed" @click="go('CL20240010')">
          <div class="card-header">
            <el-icon :size="28" color="#67c23a"><CircleCheckFilled /></el-icon>
            <div class="card-title">样例 6：完整办结（全链路参考）</div>
            <el-tag type="success" effect="dark">办结</el-tag>
          </div>
          <div class="card-body">
            <div class="field-row"><span class="label">申请单号</span><span class="mono">CL20240010</span></div>
            <div class="field-row"><span class="label">养殖场</span><span>第二养殖场（肉牛）</span></div>
            <div class="field-row"><span class="label">主路径</span><span class="success-text">出栏申请 → 检疫确认 → 销售交接</span></div>
            <div class="field-row"><span class="label">当前节点</span><span>责任链全部完成，附件齐全</span></div>
            <div class="field-row"><span class="label">适合角色</span><span>全部角色（查看完整流程）</span></div>
          </div>
          <div class="card-footer">
            <el-button type="success" :icon="View">查看完整链路日志</el-button>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-card shadow="never" class="tips-card">
      <h3><el-icon><InfoFilled /></el-icon> 责任链办理说明</h3>
      <el-steps :active="5" align-center finish-status="success" class="steps">
        <el-step title="导入 / 建单" description="饲养员（批量导入）" />
        <el-step title="提交核验" description="饲养员补正+提交" />
        <el-step title="检疫确认" description="兽医主管（核心推进）" />
        <el-step title="销售确认" description="场长复核" />
        <el-step title="办结 / 出库" description="场长最终办结" />
      </el-steps>
      <ul class="rule-list">
        <li><strong>饲养员（FEEDER）</strong>：仅能查看和操作自己创建的申请单 → 负责补正材料、提交、在退回后重新提交</li>
        <li><strong>兽医主管（VET_SUPERVISOR）</strong>：队列领取 → 核验养殖记录/健康证明 → 上传检疫报告和照片 → 检疫通过或退回</li>
        <li><strong>场长（FARM_MANAGER）</strong>：队列领取 → 销售合同确认 → 出库交接 → 最终办结或退回</li>
        <li><strong>异常处理</strong>：每一步都会校验「当前角色 + 当前状态 + 必填附件」，三项任一异常即<strong style="color:#f56c6c">中断原队列</strong>，原因写入数据库并同步到页面与接口响应</li>
        <li><strong>并发控制</strong>：使用乐观锁 version 字段，多人同时操作会触发并发冲突，提示稍后重试</li>
      </ul>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import {
  WarningFilled, CircleCloseFilled, Clock, Finished, View, CircleCheckFilled,
  EditPen, RefreshRight, Warning, Promotion, InfoFilled,
} from '@element-plus/icons-vue';

definePageMeta({ layout: 'default' });

const demoMap = {
  CL20240002: '',
  CL20240006: '',
  CL20240007: '',
  CL20240011: '',
  CL20240004: '',
  CL20240010: '',
};

const api = useApi();
const appNoToId = reactive<Record<string, string>>({});

const resolveId = async (no: string) => {
  if (appNoToId[no]) return appNoToId[no];
  try {
    const res: any = await api.get('/applications', { keyword: no, pageSize: 5 });
    const list = res?.list || res?.data?.list || res || [];
    const found = list.find((item: any) => item.applicationNo === no);
    if (found) {
      appNoToId[no] = found.id;
      return found.id;
    }
  } catch {}
  return '';
};

const go = async (no: string) => {
  const id = await resolveId(no);
  if (!id) {
    ElMessage.warning(`未找到申请单 ${no}，请先完成数据库初始化`);
    return;
  }
  navigateTo(`/detail/${id}`);
};

onMounted(() => {
  Object.keys(demoMap).forEach((no) => resolveId(no));
});
</script>

<style scoped>
.top-alert { margin-bottom: 20px; }

.demo-cards { margin-bottom: 20px; }
.demo-card {
  border-radius: 12px;
  margin-bottom: 16px;
  cursor: pointer;
  transition: transform .2s, box-shadow .2s;
  border-left: 5px solid #409eff;
}
.demo-card:hover { transform: translateY(-3px); box-shadow: 0 8px 20px rgba(0,0,0,.12); }
.demo-correction { border-left-color: #e6a23c; }
.demo-returned { border-left-color: #f56c6c; }
.demo-overdue { border-left-color: #909399; }
.demo-manager { border-left-color: #c0392b; }
.demo-reviewing { border-left-color: #409eff; }
.demo-completed { border-left-color: #67c23a; }

.card-header { display: flex; align-items: center; gap: 10px; padding-bottom: 12px; margin-bottom: 12px; border-bottom: 1px dashed #ebeef5; }
.card-title { flex: 1; font-size: 16px; font-weight: 600; color: #303133; }

.card-body .field-row { display: flex; padding: 4px 0; font-size: 13px; }
.card-body .label { width: 90px; color: #909399; flex-shrink: 0; }
.card-body .error-text { color: #f56c6c; }
.card-body .success-text { color: #67c23a; font-weight: 500; }
.mono { font-family: Consolas, monospace; color: #409eff; }

.card-footer { margin-top: 12px; display: flex; justify-content: flex-end; }

.tips-card { border-radius: 12px; }
.tips-card h3 { display: flex; align-items: center; gap: 6px; margin: 0 0 16px; color: #303133; }
.steps { margin-bottom: 20px; }
.rule-list { color: #606266; line-height: 2; padding-left: 20px; margin: 0; }
.rule-list li strong { color: #303133; }
</style>
