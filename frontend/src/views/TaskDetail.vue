<template>
  <div class="task-detail-page">
    <div class="page-header">
      <el-button @click="goBack">
        <el-icon><ArrowLeft /></el-icon>返回列表
      </el-button>
      <h2>促销任务详情</h2>
      <div class="header-status">
        <el-tag :type="getStatusType(task?.status)" size="large" effect="dark">
          {{ getStatusLabel(task?.status) }}
        </el-tag>
        <el-tag
          v-if="task?.overdue_level && task?.overdue_level !== 'normal'"
          :type="getOverdueType(task?.overdue_level)"
          size="large"
          effect="dark"
          style="margin-left: 8px"
        >
          {{ getOverdueLabel(task?.overdue_level) }}
        </el-tag>
        <el-tag v-if="task?.process_overdue === 1" type="danger" size="large" style="margin-left: 8px">
          处理超时：{{ task?.process_overdue_user_name }}
        </el-tag>
        <el-tag v-if="task?.review_overdue === 1" type="danger" size="large" style="margin-left: 8px">
          复核超时：{{ task?.review_overdue_user_name }}
        </el-tag>
      </div>
    </div>

    <el-row :gutter="16">
      <el-col :span="18">
        <el-card class="detail-card" shadow="never">
          <template #header>
            <div class="card-title-wrap">
              <el-icon><InfoFilled /></el-icon>
              <span>基本信息</span>
            </div>
          </template>
          <el-descriptions :column="2" border size="default">
            <el-descriptions-item label="任务编号" :label-class-name="labelClassName">
              <span class="code-text">{{ task?.task_no }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="任务标题">{{ task?.title }}</el-descriptions-item>
            <el-descriptions-item label="品类">{{ task?.category || '-' }}</el-descriptions-item>
            <el-descriptions-item label="促销类型">{{ task?.promotion_type || '-' }}</el-descriptions-item>
            <el-descriptions-item label="门店">{{ task?.store }}</el-descriptions-item>
            <el-descriptions-item label="当前处理角色">
              <el-tag :type="getRoleTagType(task?.current_role)" size="small">
                {{ getRoleLabel(task?.current_role) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="促销开始日期">{{ task?.start_date }}</el-descriptions-item>
            <el-descriptions-item label="促销结束日期">{{ task?.end_date }}</el-descriptions-item>
            <el-descriptions-item label="截止日期">
              <span :class="{ 'overdue-text': task?.is_overdue }">
                <el-icon><Clock /></el-icon>
                {{ task?.deadline }}
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="预算金额">
              <span class="money-text budget">¥{{ task?.budget?.toFixed(2) }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="实际花费">
              <span class="money-text actual">¥{{ task?.actual_cost?.toFixed(2) }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag :type="getStatusType(task?.status)" size="small" effect="dark">
                {{ getStatusLabel(task?.status) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="采购员">{{ task?.buyer_name || '-' }}</el-descriptions-item>
            <el-descriptions-item label="门店主管">{{ task?.store_manager_name || '-' }}</el-descriptions-item>
            <el-descriptions-item label="区域督导">{{ task?.area_supervisor_name || '-' }}</el-descriptions-item>
            <el-descriptions-item label="创建人">{{ task?.creator_name }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ task?.created_at }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ task?.updated_at }}</el-descriptions-item>
            <el-descriptions-item label="任务描述" :span="2">
              <div class="desc-text">{{ task?.description || '-' }}</div>
            </el-descriptions-item>
            <el-descriptions-item v-if="task?.return_reason" label="退回原因" :span="2">
              <el-alert type="error" :closable="false" show-icon>
                <template #title>{{ task.return_reason }}</template>
              </el-alert>
            </el-descriptions-item>
            <el-descriptions-item v-if="task?.failure_reason" label="失败/异常原因" :span="2">
              <el-alert type="warning" :closable="false" show-icon>
                <template #title>{{ task.failure_reason }}</template>
              </el-alert>
            </el-descriptions-item>
            <el-descriptions-item
              v-if="task?.process_overdue === 1 || task?.review_overdue === 1"
              label="超时责任明细"
              :span="2"
            >
              <div class="overdue-detail">
                <div v-if="task?.process_overdue === 1" class="overdue-item process">
                  <div class="overdue-label">
                    <el-icon><WarningFilled /></el-icon>
                    <span>处理环节超时</span>
                  </div>
                  <div class="overdue-content">
                    <p>超时责任人：<strong>{{ task?.process_overdue_user_name }}</strong></p>
                    <p>异常原因：{{ task?.process_overdue_reason }}</p>
                    <p v-if="task?.process_deadline">节点截止：{{ task?.process_deadline }}</p>
                  </div>
                </div>
                <div v-if="task?.review_overdue === 1" class="overdue-item review">
                  <div class="overdue-label">
                    <el-icon><WarningFilled /></el-icon>
                    <span>复核环节超时</span>
                  </div>
                  <div class="overdue-content">
                    <p>超时责任人：<strong>{{ task?.review_overdue_user_name }}</strong></p>
                    <p>异常原因：{{ task?.review_overdue_reason }}</p>
                    <p v-if="task?.review_deadline">节点截止：{{ task?.review_deadline }}</p>
                  </div>
                </div>
              </div>
            </el-descriptions-item>
          </el-descriptions>
        </el-card>

        <el-card class="detail-card" shadow="never" style="margin-top: 16px">
          <template #header>
            <div class="card-title-wrap">
              <el-icon><Operation /></el-icon>
              <span>过程核验区</span>
            </div>
          </template>
          <div class="process-section">
            <div class="process-steps">
              <el-steps :active="currentStep" finish-status="success" align-center>
                <el-step title="促销任务登记" description="采购员">
                  <template #icon><el-icon><EditPen /></el-icon></template>
                </el-step>
                <el-step title="分派转办" description="采购员→门店主管">
                  <template #icon><el-icon><User /></el-icon></template>
                </el-step>
                <el-step title="过程核验" description="门店主管">
                  <template #icon><el-icon><Search /></el-icon></template>
                </el-step>
                <el-step title="复核归档" description="区域督导">
                  <template #icon><el-icon><FolderChecked /></el-icon></template>
                </el-step>
              </el-steps>
            </div>

            <div class="operation-area">
              <div class="operation-title">
                <el-icon><Tools /></el-icon>
                <h4>可操作区域</h4>
              </div>

              <div v-if="currentRole === 'buyer' && canBuyerOperate" class="buyer-actions">
                <el-alert v-if="task?.status === 'pending_assign'" type="info" :closable="false" style="margin-bottom: 12px" show-icon>
                  <template #title>待分派：请将任务分派给门店主管处理</template>
                </el-alert>
                <el-alert v-if="task?.status === 'reviewed'" type="success" :closable="false" style="margin-bottom: 12px" show-icon>
                  <template #title>已回访：区域督导已复核，可以归档</template>
                </el-alert>

                <div v-if="task?.status === 'pending_assign'" class="action-form">
                  <div class="form-title">
                    <el-icon><UserFilled /></el-icon>
                    <span>分派任务给门店主管</span>
                  </div>
                  <el-form :model="assignForm" label-width="110px">
                    <el-form-item label="门店主管" required>
                      <el-select v-model="assignForm.store_manager_id" placeholder="请选择门店主管" style="width: 320px" filterable>
                        <el-option
                          v-for="u in storeManagers"
                          :key="u.id"
                          :label="`${u.name} (${u.store || ''})`"
                          :value="u.id"
                        />
                      </el-select>
                    </el-form-item>
                    <el-form-item label="处理截止" required>
                      <el-date-picker
                        v-model="assignForm.process_deadline"
                        type="datetime"
                        placeholder="选择处理截止时间"
                        style="width: 320px"
                      />
                    </el-form-item>
                    <el-form-item label="备注说明">
                      <el-input v-model="assignForm.remark" type="textarea" :rows="2" style="width: 320px" />
                    </el-form-item>
                    <el-divider content-position="left">
                      <el-icon><Paperclip /></el-icon>证据材料（可选）
                    </el-divider>
                    <el-form-item label="证据类型">
                      <el-select v-model="assignForm.evidence.evidence_type" placeholder="请选择证据类型" style="width: 320px">
                        <el-option label="登记凭证" value="register" />
                        <el-option label="过程证据" value="process" />
                      </el-select>
                    </el-form-item>
                    <el-form-item label="证据标题">
                      <el-input v-model="assignForm.evidence.title" placeholder="证据材料标题" style="width: 320px" />
                    </el-form-item>
                    <el-form-item label="证据描述">
                      <el-input v-model="assignForm.evidence.description" type="textarea" :rows="2" style="width: 320px" />
                    </el-form-item>
                    <el-form-item label="文件链接">
                      <el-input v-model="assignForm.evidence.file_url" placeholder="证据文件URL链接" style="width: 320px" />
                    </el-form-item>
                    <el-form-item label="文件名称">
                      <el-input v-model="assignForm.evidence.file_name" placeholder="文件名（如：分派单.pdf）" style="width: 320px" />
                    </el-form-item>
                    <el-form-item>
                      <el-button type="primary" :loading="assignLoading" @click="handleAssign">
                        <el-icon><Check /></el-icon>分派任务
                      </el-button>
                    </el-form-item>
                  </el-form>
                </div>

                <div v-if="task?.status === 'reviewed'" class="action-form">
                  <div class="form-title">
                    <el-icon><FolderChecked /></el-icon>
                    <span>归档任务</span>
                  </div>
                  <el-form :model="archiveForm" label-width="110px">
                    <el-form-item label="归档说明">
                      <el-input v-model="archiveForm.remark" type="textarea" :rows="2" style="width: 320px" placeholder="请输入归档说明" />
                    </el-form-item>
                    <el-divider content-position="left">
                      <el-icon><Paperclip /></el-icon>归档证据材料
                    </el-divider>
                    <el-form-item label="证据类型">
                      <el-select v-model="archiveForm.evidence.evidence_type" placeholder="请选择证据类型" style="width: 320px">
                        <el-option label="归档凭证" value="archive" />
                        <el-option label="过程证据" value="process" />
                      </el-select>
                    </el-form-item>
                    <el-form-item label="证据标题">
                      <el-input v-model="archiveForm.evidence.title" placeholder="如：最终确认单" style="width: 320px" />
                    </el-form-item>
                    <el-form-item label="证据描述">
                      <el-input v-model="archiveForm.evidence.description" type="textarea" :rows="2" style="width: 320px" placeholder="描述证据内容" />
                    </el-form-item>
                    <el-form-item label="文件链接">
                      <el-input v-model="archiveForm.evidence.file_url" placeholder="归档文件URL链接" style="width: 320px" />
                    </el-form-item>
                    <el-form-item label="文件名称">
                      <el-input v-model="archiveForm.evidence.file_name" placeholder="文件名，如：归档确认书.pdf" style="width: 320px" />
                    </el-form-item>
                    <el-form-item>
                      <el-button type="success" :loading="archiveLoading" size="large" @click="handleArchive">
                        <el-icon><Check /></el-icon>确认归档
                      </el-button>
                    </el-form-item>
                  </el-form>
                </div>
              </div>

              <div v-if="currentRole === 'store_manager' && canStoreOperate" class="store-actions">
                <el-alert v-if="task?.status === 'assigned'" type="warning" :closable="false" style="margin-bottom: 12px" show-icon>
                  <template #title>已转办：请开始处理促销任务，并在完成后提交过程核验</template>
                </el-alert>
                <el-alert v-if="task?.status === 'returned'" type="error" :closable="false" style="margin-bottom: 12px" show-icon>
                  <template #title>已退回：请根据退回原因补正后重新提交</template>
                </el-alert>
                <el-alert v-if="task?.status === 'in_progress'" type="info" :closable="false" style="margin-bottom: 12px" show-icon>
                  <template #title>处理中：请完成所有核验工作后提交复核</template>
                </el-alert>

                <div class="action-form" v-if="task?.status === 'assigned' || task?.status === 'returned'">
                  <div class="form-title">
                    <el-icon><Setting /></el-icon>
                    <span>{{ task?.status === 'returned' ? '补正办理' : '开始办理' }}</span>
                  </div>
                  <el-form :model="processForm" label-width="110px">
                    <el-form-item label="办理说明">
                      <el-input v-model="processForm.remark" type="textarea" :rows="2" style="width: 320px" :placeholder="task?.status === 'returned' ? '请说明补正情况' : '请说明办理计划'" />
                    </el-form-item>
                    <el-divider content-position="left">
                      <el-icon><Paperclip /></el-icon>{{ task?.status === 'returned' ? '补正证据材料' : '办理证据材料' }}
                    </el-divider>
                    <el-form-item label="证据类型">
                      <el-select v-model="processForm.evidence.evidence_type" placeholder="请选择证据类型" style="width: 320px">
                        <el-option v-if="task?.status === 'returned'" label="补正材料" value="correction" />
                        <el-option label="过程证据" value="process" />
                      </el-select>
                    </el-form-item>
                    <el-form-item label="证据标题">
                      <el-input v-model="processForm.evidence.title" :placeholder="task?.status === 'returned' ? '如：补正说明文档' : '如：现场核查照片'" style="width: 320px" />
                    </el-form-item>
                    <el-form-item label="证据描述">
                      <el-input v-model="processForm.evidence.description" type="textarea" :rows="2" style="width: 320px" placeholder="描述证据内容" />
                    </el-form-item>
                    <el-form-item label="文件链接">
                      <el-input v-model="processForm.evidence.file_url" placeholder="证据材料URL链接" style="width: 320px" />
                    </el-form-item>
                    <el-form-item label="文件名称">
                      <el-input v-model="processForm.evidence.file_name" placeholder="文件名，如：办理记录.pdf" style="width: 320px" />
                    </el-form-item>
                    <el-form-item>
                      <el-button type="primary" size="large" :loading="processLoading" @click="handleProcess">
                        <el-icon><Check /></el-icon>
                        确认{{ task?.status === 'returned' ? '补正办理' : '开始办理' }}
                      </el-button>
                    </el-form-item>
                  </el-form>
                </div>

                <div v-if="task?.status === 'in_progress' || task?.status === 'returned'" class="action-form">
                  <div class="form-title">
                    <el-icon><Upload /></el-icon>
                    <span>提交过程核验</span>
                  </div>
                  <el-form :model="submitForm" :rules="submitRules" ref="submitFormRef" label-width="110px">
                    <el-form-item label="区域督导" prop="area_supervisor_id" required>
                      <el-select v-model="submitForm.area_supervisor_id" placeholder="请选择区域督导" style="width: 320px" filterable>
                        <el-option
                          v-for="u in supervisors"
                          :key="u.id"
                          :label="u.name"
                          :value="u.id"
                        />
                      </el-select>
                    </el-form-item>
                    <el-form-item label="实际花费" prop="actual_cost" required>
                      <el-input-number v-model="submitForm.actual_cost" :min="0" :precision="2" style="width: 320px" />
                    </el-form-item>
                    <el-form-item label="复核截止" prop="review_deadline" required>
                      <el-date-picker
                        v-model="submitForm.review_deadline"
                        type="datetime"
                        placeholder="选择复核截止时间"
                        style="width: 320px"
                      />
                    </el-form-item>
                    <el-form-item label="办理说明">
                      <el-input v-model="submitForm.remark" type="textarea" :rows="2" style="width: 320px" placeholder="请说明办理过程详情" />
                    </el-form-item>
                    <el-divider content-position="left">
                      <el-icon><Paperclip /></el-icon>过程核验证据材料（必填）
                    </el-divider>
                    <el-form-item label="证据类型" prop="evidence.evidence_type" required>
                      <el-select v-model="submitForm.evidence.evidence_type" placeholder="请选择证据类型" style="width: 320px">
                        <el-option label="过程证据" value="process" />
                        <el-option label="补正材料" value="correction" />
                      </el-select>
                    </el-form-item>
                    <el-form-item label="证据标题" prop="evidence.title" required>
                      <el-input v-model="submitForm.evidence.title" placeholder="请输入证据标题，如：销售日报表" style="width: 320px" />
                    </el-form-item>
                    <el-form-item label="证据描述">
                      <el-input v-model="submitForm.evidence.description" type="textarea" :rows="2" style="width: 320px" placeholder="描述证据内容" />
                    </el-form-item>
                    <el-form-item label="文件链接" prop="evidence.file_url" required>
                      <el-input v-model="submitForm.evidence.file_url" placeholder="证据材料URL链接" style="width: 320px" />
                    </el-form-item>
                    <el-form-item label="文件名称">
                      <el-input v-model="submitForm.evidence.file_name" placeholder="文件名，如：过程核验报告.pdf" style="width: 320px" />
                    </el-form-item>
                    <el-form-item>
                      <el-button type="primary" :loading="submitReviewLoading" @click="handleSubmitReview">
                        <el-icon><Upload /></el-icon>提交复核
                      </el-button>
                    </el-form-item>
                  </el-form>
                </div>
              </div>

              <div v-if="currentRole === 'area_supervisor' && canSupervisorOperate" class="supervisor-actions">
                <el-alert v-if="task?.status === 'pending_review'" type="warning" :closable="false" style="margin-bottom: 12px" show-icon>
                  <template #title>待复核：请复核任务过程核验结果</template>
                </el-alert>

                <div v-if="task?.status === 'pending_review'" class="action-form">
                  <div class="form-title">
                    <el-icon><CircleCheck /></el-icon>
                    <span>复核操作</span>
                  </div>
                  <el-form :model="reviewForm" :rules="reviewRules" ref="reviewFormRef" label-width="110px">
                    <el-form-item label="复核意见" prop="remark" required>
                      <el-input v-model="reviewForm.remark" type="textarea" :rows="2" style="width: 420px" placeholder="请输入复核意见" />
                    </el-form-item>
                    <el-divider content-position="left">
                      <el-icon><Paperclip /></el-icon>复核证据材料（必填）
                    </el-divider>
                    <el-form-item label="证据类型" prop="evidence.evidence_type" required>
                      <el-select v-model="reviewForm.evidence.evidence_type" placeholder="请选择证据类型" style="width: 420px">
                        <el-option label="复核报告" value="review" />
                        <el-option label="补正材料" value="correction" />
                      </el-select>
                    </el-form-item>
                    <el-form-item label="证据标题" prop="evidence.title" required>
                      <el-input v-model="reviewForm.evidence.title" placeholder="证据标题，如：复核意见书" style="width: 420px" />
                    </el-form-item>
                    <el-form-item label="证据描述">
                      <el-input v-model="reviewForm.evidence.description" type="textarea" :rows="2" style="width: 420px" />
                    </el-form-item>
                    <el-form-item label="文件链接" prop="evidence.file_url" required>
                      <el-input v-model="reviewForm.evidence.file_url" placeholder="证据文件URL链接" style="width: 420px" />
                    </el-form-item>
                    <el-form-item label="文件名称">
                      <el-input v-model="reviewForm.evidence.file_name" placeholder="文件名" style="width: 420px" />
                    </el-form-item>
                    <el-form-item>
                      <el-button type="success" :loading="reviewLoading" @click="handleReview">
                        <el-icon><Check /></el-icon>复核通过
                      </el-button>
                      <el-button type="danger" @click="showReturnDialog = true">
                        <el-icon><RefreshLeft /></el-icon>退回补正
                      </el-button>
                    </el-form-item>
                  </el-form>
                </div>
              </div>

              <div v-if="!canOperate" class="no-operation">
                <el-empty description="当前角色无可操作内容" :image-size="80" />
              </div>
            </div>
          </div>
        </el-card>

        <el-card class="detail-card" shadow="never" style="margin-top: 16px">
          <template #header>
            <div class="card-title-wrap">
              <el-icon><Folder /></el-icon>
              <span>证据材料</span>
              <div class="header-right">
                <el-tag type="info" size="small">共 {{ evidences.length }} 条</el-tag>
                <el-button type="primary" size="small" :icon="Plus" @click="showEvidenceDialog = true">
                  新增证据
                </el-button>
              </div>
            </div>
          </template>
          <el-table :data="evidences" stripe style="width: 100%" v-loading="evidenceLoading">
            <el-table-column label="序号" type="index" width="60" align="center" />
            <el-table-column prop="title" label="标题" min-width="160" show-overflow-tooltip>
              <template #default="{ row }">
                <div class="evidence-title">
                  <el-icon class="evidence-icon"><Document /></el-icon>
                  <span>{{ row.title }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column prop="evidence_type" label="类型" width="90" align="center">
              <template #default="{ row }">
                <el-tag
                  size="small"
                  :style="{
                    backgroundColor: getEvidenceColor(row.evidence_type) + '15',
                    borderColor: getEvidenceColor(row.evidence_type) + '50',
                    color: getEvidenceColor(row.evidence_type)
                  }"
                >
                  {{ getEvidenceTypeLabel(row.evidence_type) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="description" label="描述说明" min-width="180" show-overflow-tooltip />
            <el-table-column label="上传人" width="100" align="center">
              <template #default="{ row }">
                <el-tag size="small" type="info" effect="plain">{{ row.uploader_name || '-' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="文件" min-width="180">
              <template #default="{ row }">
                <div v-if="row.file_url" class="file-cell">
                  <el-icon class="file-icon"><Link /></el-icon>
                  <el-link type="primary" :href="row.file_url" target="_blank" :underline="false">
                    {{ row.file_name || row.file_url }}
                  </el-link>
                </div>
                <span v-else class="muted">-</span>
              </template>
            </el-table-column>
            <el-table-column prop="audit_log_id" label="关联审计" width="90" align="center">
              <template #default="{ row }">
                <span v-if="row.audit_log_id" class="link-id">#{{ row.audit_log_id }}</span>
                <span v-else class="muted">-</span>
              </template>
            </el-table-column>
            <el-table-column prop="created_at" label="上传时间" width="160" align="center" />
          </el-table>
          <el-empty v-if="evidences.length === 0" description="暂无证据材料，点击右上角「新增证据」补充" />
        </el-card>
      </el-col>

      <el-col :span="6">
        <el-card class="timeline-card" shadow="never">
          <template #header>
            <div class="card-title-wrap">
              <el-icon><Notebook /></el-icon>
              <span>审计轨迹</span>
            </div>
          </template>
          <el-timeline>
            <el-timeline-item
              v-for="log in auditLogs"
              :key="log.id"
              :timestamp="log.created_at"
              :type="getTimelineType(log.action)"
              placement="top"
              :hollow="log.action === 'create'"
            >
              <div class="log-item">
                <div class="log-title">
                  <span class="log-action" :style="{ color: getActionColor(log.action) }">
                    {{ getActionLabel(log.action) }}
                  </span>
                  <el-tag size="small" :type="getStatusType(log.to_status)" effect="plain">
                    {{ getStatusLabel(log.to_status) }}
                  </el-tag>
                </div>
                <div class="log-meta">
                  <span>{{ log.operator_name }}</span>
                  <span class="log-role">({{ getRoleLabel(log.operator_role) }})</span>
                </div>
                <div v-if="log.remark" class="log-remark">{{ log.remark }}</div>
                <div v-if="log.evidence_url || log.evidence_id" class="log-evidence">
                  <el-icon><Paperclip /></el-icon>
                  <span v-if="log.evidence_id" class="ev-id">#{{ log.evidence_id }}</span>
                  <el-link
                    v-if="log.evidence_url"
                    type="primary"
                    :href="log.evidence_url"
                    target="_blank"
                    :underline="false"
                    size="small"
                  >
                    查看证据
                  </el-link>
                </div>
              </div>
            </el-timeline-item>
          </el-timeline>
          <el-empty v-if="auditLogs.length === 0" description="暂无操作记录" />
        </el-card>
      </el-col>
    </el-row>

    <el-dialog v-model="showReturnDialog" title="退回补正" width="560px" :close-on-click-modal="false">
      <el-form :model="returnForm" label-width="110px">
        <el-form-item label="退回原因" required>
          <el-input
            v-model="returnForm.return_reason"
            type="textarea"
            :rows="4"
            placeholder="请输入退回原因，说明需要补正的内容"
          />
        </el-form-item>
        <el-divider content-position="left">
          <el-icon><Paperclip /></el-icon>退回证据（可选）
        </el-divider>
        <el-form-item label="证据标题">
          <el-input v-model="returnForm.evidence.title" placeholder="证据标题，如：补正要求说明" style="width: 100%" />
        </el-form-item>
        <el-form-item label="文件链接">
          <el-input v-model="returnForm.evidence.file_url" placeholder="证据文件URL链接" style="width: 100%" />
        </el-form-item>
        <el-form-item label="文件名称">
          <el-input v-model="returnForm.evidence.file_name" placeholder="文件名" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showReturnDialog = false">取消</el-button>
        <el-button type="danger" :loading="returnLoading" @click="handleReturn">确认退回</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showEvidenceDialog" title="新增证据材料" width="560px" :close-on-click-modal="false">
      <el-form :model="newEvidence" label-width="110px" ref="evidenceFormRef" :rules="evidenceRules">
        <el-form-item label="证据类型" prop="evidence_type" required>
          <el-select v-model="newEvidence.evidence_type" placeholder="请选择证据类型" style="width: 100%">
            <el-option v-for="(label, key) in EVIDENCE_TYPE_MAP" :key="key" :label="label" :value="key" />
          </el-select>
        </el-form-item>
        <el-form-item label="证据标题" prop="title" required>
          <el-input v-model="newEvidence.title" placeholder="请输入证据材料标题" style="width: 100%" />
        </el-form-item>
        <el-form-item label="证据描述">
          <el-input v-model="newEvidence.description" type="textarea" :rows="2" style="width: 100%" placeholder="描述证据内容" />
        </el-form-item>
        <el-form-item label="文件链接" prop="file_url" required>
          <el-input v-model="newEvidence.file_url" placeholder="请输入证据材料URL链接" style="width: 100%" />
        </el-form-item>
        <el-form-item label="文件名称">
          <el-input v-model="newEvidence.file_name" placeholder="请输入文件名，如：现场照片.jpg" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注说明">
          <el-input v-model="newEvidence.remark" type="textarea" :rows="2" style="width: 100%" placeholder="操作备注（会写入审计日志）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showEvidenceDialog = false; resetEvidenceForm()">取消</el-button>
        <el-button type="primary" :loading="addEvidenceLoading" @click="handleAddEvidence">
          <el-icon><Plus /></el-icon>确认添加
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, markRaw } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import {
  getTask,
  getTaskAuditLogs,
  getTaskEvidences,
  addTaskEvidence,
  assignTask as apiAssignTask,
  processTask as apiProcessTask,
  submitReview as apiSubmitReview,
  reviewTask as apiReviewTask,
  returnTask as apiReturnTask,
  archiveTask as apiArchiveTask,
} from '../api/task'
import { listUsers as apiListUsers } from '../api/user'
import { useUserStore } from '../store/user'
import { storeToRefs } from 'pinia'
import {
  STATUS_MAP,
  ROLE_MAP,
  ROLE_COLOR_MAP,
  OVERDUE_MAP,
  ACTION_MAP,
  ACTION_COLOR_MAP,
  EVIDENCE_TYPE_MAP,
  EVIDENCE_COLOR_MAP
} from '../utils/constants'

const PlusIcon = markRaw(Plus)

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const { currentUser, currentRole } = storeToRefs(userStore)

const task = ref(null)
const auditLogs = ref([])
const evidences = ref([])
const storeManagers = ref([])
const supervisors = ref([])
const evidenceLoading = ref(false)
const evidenceFormRef = ref(null)

const assignLoading = ref(false)
const processLoading = ref(false)
const submitReviewLoading = ref(false)
const reviewLoading = ref(false)
const returnLoading = ref(false)
const archiveLoading = ref(false)
const addEvidenceLoading = ref(false)

const labelClassName = 'label-bold'

const defaultEvidence = () => ({
  evidence_type: '',
  title: '',
  description: '',
  file_url: '',
  file_name: ''
})

const assignForm = reactive({
  store_manager_id: null,
  process_deadline: '',
  remark: '',
  evidence: defaultEvidence()
})

const submitFormRef = ref(null)
const reviewFormRef = ref(null)

const submitRules = {
  area_supervisor_id: [{ required: true, message: '请选择区域督导', trigger: 'change' }],
  actual_cost: [{ required: true, message: '请输入实际花费', trigger: 'blur' }],
  review_deadline: [{ required: true, message: '请选择复核截止时间', trigger: 'change' }],
  'evidence.evidence_type': [{ required: true, message: '请选择证据类型', trigger: 'change' }],
  'evidence.title': [{ required: true, message: '请输入证据标题', trigger: 'blur' }],
  'evidence.file_url': [{ required: true, message: '请输入证据文件链接', trigger: 'blur' }]
}

const reviewRules = {
  remark: [{ required: true, message: '请输入复核意见', trigger: 'blur' }],
  'evidence.evidence_type': [{ required: true, message: '请选择证据类型', trigger: 'change' }],
  'evidence.title': [{ required: true, message: '请输入证据标题', trigger: 'blur' }],
  'evidence.file_url': [{ required: true, message: '请输入证据文件链接', trigger: 'blur' }]
}

const submitForm = reactive({
  area_supervisor_id: null,
  actual_cost: 0,
  review_deadline: '',
  remark: '',
  evidence: defaultEvidence()
})

const reviewForm = reactive({
  remark: '',
  evidence: defaultEvidence()
})

const returnForm = reactive({
  return_reason: '',
  evidence: defaultEvidence()
})

const processForm = reactive({
  remark: '',
  evidence: defaultEvidence()
})

const archiveForm = reactive({
  remark: '',
  evidence: defaultEvidence()
})

const newEvidence = reactive({
  evidence_type: 'process',
  title: '',
  description: '',
  file_url: '',
  file_name: '',
  remark: ''
})

const evidenceRules = {
  evidence_type: [{ required: true, message: '请选择证据类型', trigger: 'change' }],
  title: [{ required: true, message: '请输入证据标题', trigger: 'blur' }],
  file_url: [{ required: true, message: '请输入证据文件链接', trigger: 'blur' }]
}

const showReturnDialog = ref(false)
const showEvidenceDialog = ref(false)

const getStatusLabel = (status) => (status && STATUS_MAP[status]) ? STATUS_MAP[status].label : (status || '')
const getStatusType = (status) => (status && STATUS_MAP[status]) ? STATUS_MAP[status].type : 'info'
const getRoleLabel = (role) => ROLE_MAP[role] || role
const getRoleTagType = (role) => {
  const map = { buyer: 'primary', store_manager: 'warning', area_supervisor: 'success' }
  return map[role] || 'info'
}
const getOverdueLabel = (level) => (level && OVERDUE_MAP[level]) ? OVERDUE_MAP[level].label : (level || '')
const getOverdueType = (level) => (level && OVERDUE_MAP[level]) ? OVERDUE_MAP[level].type : 'info'
const getActionLabel = (action) => ACTION_MAP[action] || action
const getActionColor = (action) => ACTION_COLOR_MAP[action] || '#409eff'
const getEvidenceTypeLabel = (type) => EVIDENCE_TYPE_MAP[type] || type
const getEvidenceColor = (type) => EVIDENCE_COLOR_MAP[type] || '#409eff'

const currentStep = computed(() => {
  if (!task.value) return 0
  const status = task.value.status
  if (status === 'pending_assign') return 0
  if (status === 'assigned') return 1
  if (['in_progress', 'pending_review', 'returned'].includes(status)) return 2
  if (['reviewed', 'completed'].includes(status)) return 3
  return 0
})

const canBuyerOperate = computed(() => {
  if (!task.value) return false
  return ['pending_assign', 'reviewed'].includes(task.value.status)
})

const canStoreOperate = computed(() => {
  if (!task.value) return false
  return ['assigned', 'in_progress', 'returned'].includes(task.value.status)
})

const canSupervisorOperate = computed(() => {
  if (!task.value) return false
  return task.value.status === 'pending_review'
})

const canOperate = computed(() => {
  if (currentRole.value === 'buyer') return canBuyerOperate.value
  if (currentRole.value === 'store_manager') return canStoreOperate.value
  if (currentRole.value === 'area_supervisor') return canSupervisorOperate.value
  return false
})

const getTimelineType = (action) => {
  const map = {
    create: 'primary',
    assign: 'warning',
    process: 'primary',
    correct: 'primary',
    submit: 'warning',
    review: 'success',
    return: 'danger',
    archive: 'info',
    evidence: 'primary'
  }
  return map[action] || 'primary'
}

const buildEvidencePayload = (evidence) => {
  if (!evidence) return undefined
  const { evidence_type, title, description, file_url, file_name } = evidence
  if (!evidence_type && !title && !description && !file_url && !file_name) {
    return undefined
  }
  return {
    evidence_type: evidence_type || undefined,
    title: title || undefined,
    description: description || undefined,
    file_url: file_url || undefined,
    file_name: file_name || undefined
  }
}

const loadTask = async () => {
  try {
    const res = await getTask(route.params.id)
    task.value = res.data
  } catch (e) {
    console.error('加载任务详情失败', e)
  }
}

const loadAuditLogs = async () => {
  try {
    const res = await getTaskAuditLogs(route.params.id)
    auditLogs.value = res.data || []
  } catch (e) {
    console.error('加载审计日志失败', e)
  }
}

const loadEvidences = async () => {
  evidenceLoading.value = true
  try {
    const res = await getTaskEvidences(route.params.id)
    evidences.value = res.data || []
  } catch (e) {
    console.error('加载证据列表失败', e)
  } finally {
    evidenceLoading.value = false
  }
}

const loadStoreManagers = async () => {
  try {
    const res = await apiListUsers('store_manager')
    storeManagers.value = res.data || []
  } catch (e) {
    console.error('加载门店主管列表失败', e)
  }
}

const loadSupervisors = async () => {
  try {
    const res = await apiListUsers('area_supervisor')
    supervisors.value = res.data || []
  } catch (e) {
    console.error('加载督导列表失败', e)
  }
}

const handleAssign = async () => {
  if (!assignForm.store_manager_id) {
    ElMessage.warning('请选择门店主管')
    return
  }
  if (!assignForm.process_deadline) {
    ElMessage.warning('请选择处理截止时间')
    return
  }
  assignLoading.value = true
  try {
    const evidence = buildEvidencePayload(assignForm.evidence)
    const data = {
      task_id: task.value.id,
      store_manager_id: assignForm.store_manager_id,
      process_deadline: assignForm.process_deadline,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value,
      remark: assignForm.remark || undefined,
      evidence
    }
    await apiAssignTask(data)
    ElMessage.success('分派任务成功')
    Object.assign(assignForm, { store_manager_id: null, process_deadline: '', remark: '', evidence: defaultEvidence() })
    refreshAll()
  } catch (e) {
    console.error('分派失败', e)
  } finally {
    assignLoading.value = false
  }
}

const handleProcess = async () => {
  processLoading.value = true
  try {
    const evidence = buildEvidencePayload(processForm.evidence)
    const data = {
      task_id: task.value.id,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value,
      remark: processForm.remark || (task.value.status === 'returned' ? '补正办理中' : '开始办理'),
      evidence
    }
    await apiProcessTask(data)
    ElMessage.success(task.value.status === 'returned' ? '补正办理成功，证据已自动关联审计记录' : '开始办理成功，证据已自动关联审计记录')
    Object.assign(processForm, { remark: '', evidence: defaultEvidence() })
    refreshAll()
  } catch (e) {
    console.error('处理失败', e)
  } finally {
    processLoading.value = false
  }
}

const handleSubmitReview = async () => {
  if (!submitFormRef.value) return
  try {
    await submitFormRef.value.validate()
  } catch (e) {
    ElMessage.warning('请完整填写提交复核表单和必填证据信息')
    return
  }
  submitReviewLoading.value = true
  try {
    const evidence = buildEvidencePayload(submitForm.evidence)
    const data = {
      task_id: task.value.id,
      area_supervisor_id: submitForm.area_supervisor_id,
      actual_cost: submitForm.actual_cost,
      review_deadline: submitForm.review_deadline,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value,
      remark: submitForm.remark || undefined,
      evidence
    }
    await apiSubmitReview(data)
    ElMessage.success('提交复核成功，证据已自动关联审计记录')
    Object.assign(submitForm, {
      area_supervisor_id: null, actual_cost: 0, review_deadline: '',
      remark: '', evidence: defaultEvidence()
    })
    submitFormRef.value?.clearValidate()
    refreshAll()
  } catch (e) {
    console.error('提交失败', e)
  } finally {
    submitReviewLoading.value = false
  }
}

const handleReview = async () => {
  if (!reviewFormRef.value) return
  try {
    await reviewFormRef.value.validate()
  } catch (e) {
    ElMessage.warning('请完整填写复核意见和必填证据信息')
    return
  }
  reviewLoading.value = true
  try {
    const evidence = buildEvidencePayload(reviewForm.evidence)
    const data = {
      task_id: task.value.id,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value,
      remark: reviewForm.remark || undefined,
      evidence
    }
    await apiReviewTask(data)
    ElMessage.success('复核通过，证据已归档留存')
    Object.assign(reviewForm, { remark: '', evidence: defaultEvidence() })
    reviewFormRef.value?.clearValidate()
    refreshAll()
  } catch (e) {
    console.error('复核失败', e)
  } finally {
    reviewLoading.value = false
  }
}

const handleReturn = async () => {
  if (!returnForm.return_reason) {
    ElMessage.warning('请输入退回原因')
    return
  }
  returnLoading.value = true
  try {
    const evidence = buildEvidencePayload(returnForm.evidence)
    const data = {
      task_id: task.value.id,
      return_reason: returnForm.return_reason,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value,
      evidence
    }
    await apiReturnTask(data)
    ElMessage.success('已退回补正，退回原因已记录到审计轨迹')
    showReturnDialog.value = false
    Object.assign(returnForm, { return_reason: '', evidence: defaultEvidence() })
    refreshAll()
  } catch (e) {
    console.error('退回失败', e)
  } finally {
    returnLoading.value = false
  }
}

const handleArchive = async () => {
  archiveLoading.value = true
  try {
    const evidence = buildEvidencePayload(archiveForm.evidence)
    const data = {
      task_id: task.value.id,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value,
      remark: archiveForm.remark || '任务归档处理',
      evidence
    }
    await apiArchiveTask(data)
    ElMessage.success('归档成功，证据已自动关联审计记录，任务流程已闭环')
    Object.assign(archiveForm, { remark: '', evidence: defaultEvidence() })
    refreshAll()
  } catch (e) {
    console.error('归档失败', e)
  } finally {
    archiveLoading.value = false
  }
}

const resetEvidenceForm = () => {
  Object.assign(newEvidence, {
    evidence_type: 'process',
    title: '',
    description: '',
    file_url: '',
    file_name: '',
    remark: ''
  })
}

const handleAddEvidence = async () => {
  if (!newEvidence.title || !newEvidence.evidence_type || !newEvidence.file_url) {
    ElMessage.warning('请填写证据类型、标题和文件链接')
    return
  }
  addEvidenceLoading.value = true
  try {
    const data = {
      uploader_id: currentUser.value.id,
      uploader_name: currentUser.value.name,
      evidence_type: newEvidence.evidence_type,
      title: newEvidence.title,
      description: newEvidence.description || undefined,
      file_url: newEvidence.file_url,
      file_name: newEvidence.file_name || undefined,
      operator_id: currentUser.value.id,
      operator_name: currentUser.value.name,
      operator_role: currentRole.value,
      remark: newEvidence.remark || undefined
    }
    await addTaskEvidence(task.value.id, data)
    ElMessage.success('证据添加成功，已记录到审计轨迹')
    showEvidenceDialog.value = false
    resetEvidenceForm()
    refreshAll()
  } catch (e) {
    console.error('添加证据失败', e)
  } finally {
    addEvidenceLoading.value = false
  }
}

const refreshAll = () => {
  loadTask()
  loadAuditLogs()
  loadEvidences()
}

const goBack = () => {
  router.back()
}

onMounted(() => {
  loadTask()
  loadAuditLogs()
  loadEvidences()
  loadStoreManagers()
  loadSupervisors()
})
</script>

<style scoped>
.task-detail-page {
  padding: 0;
}
.page-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}
.page-header h2 {
  margin: 0;
  flex: 1;
  color: #2b5f3e;
  font-size: 20px;
}
.header-status {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.detail-card {
  margin-bottom: 0;
  border-radius: 10px;
}
.card-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #303133;
  font-weight: 600;
  flex: 1;
}
.card-title-wrap .header-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
  font-weight: 400;
}
.label-bold :deep(.el-descriptions__label) {
  font-weight: 600;
  background: #fafafa;
}
.code-text {
  font-family: 'SF Mono', Monaco, Consolas, monospace;
  font-size: 13px;
  color: #409eff;
  background: #ecf5ff;
  padding: 2px 8px;
  border-radius: 4px;
}
.money-text {
  font-family: 'SF Mono', Monaco, Consolas, monospace;
  font-weight: 600;
}
.money-text.budget {
  color: #909399;
}
.money-text.actual {
  color: #67c23a;
}
.overdue-text {
  color: #f56c6c;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.desc-text {
  color: #606266;
  line-height: 1.6;
}
.overdue-detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.overdue-item {
  border: 1px solid #fde2e2;
  border-radius: 8px;
  padding: 12px;
  background: #fef0f0;
}
.overdue-item .overdue-label {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #f56c6c;
  font-weight: 600;
  margin-bottom: 8px;
}
.overdue-item .overdue-content p {
  margin: 4px 0;
  font-size: 13px;
  color: #606266;
}
.overdue-item.process { border-left: 4px solid #e6a23c; background: #fdf6ec; }
.overdue-item.process .overdue-label { color: #e6a23c; }
.overdue-item.review { border-left: 4px solid #f56c6c; }
.process-section {
  padding: 10px 0;
}
.process-steps {
  margin-bottom: 28px;
  padding: 16px;
  background: linear-gradient(135deg, #f8faf9 0%, #f0f4f2 100%);
  border-radius: 10px;
}
.operation-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 16px 0;
}
.operation-title h4 {
  margin: 0;
  color: #303133;
}
.action-form {
  background: #f8faf9;
  padding: 20px;
  border-radius: 10px;
  border: 1px solid #e6ebe8;
}
.form-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  color: #2b5f3e;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px dashed #dbe0dd;
}
.action-buttons {
  display: flex;
  gap: 12px;
}
.no-operation {
  padding: 20px 0;
}
.timeline-card {
  position: sticky;
  top: 20px;
  border-radius: 10px;
}
.log-item {
  font-size: 13px;
}
.log-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.log-action {
  font-weight: 600;
}
.log-meta {
  color: #909399;
  font-size: 12px;
  margin-bottom: 6px;
}
.log-role {
  margin-left: 2px;
}
.log-remark {
  color: #606266;
  background: #f4f4f5;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 12px;
  margin-bottom: 6px;
  line-height: 1.5;
}
.log-evidence {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #ecf5ff;
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 12px;
  color: #409eff;
}
.log-evidence .ev-id {
  font-family: monospace;
  margin-right: 4px;
}
.evidence-title {
  display: flex;
  align-items: center;
  gap: 6px;
}
.evidence-icon {
  color: #409eff;
}
.file-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}
.file-icon {
  color: #909399;
  font-size: 14px;
}
.link-id {
  font-family: monospace;
  font-size: 12px;
  color: #67c23a;
  background: #f0f9eb;
  padding: 2px 6px;
  border-radius: 4px;
}
.muted {
  color: #c0c4cc;
}
:deep(.el-divider__text) {
  color: #606266;
  font-weight: 500;
  font-size: 13px;
}
</style>
