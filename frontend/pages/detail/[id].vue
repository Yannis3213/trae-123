<template>
  <div class="detail-page" v-loading="loading">
    <el-card shadow="never" class="header-card">
      <div class="header-top">
        <div class="header-left">
          <el-button :icon="ArrowLeft" @click="goBack" circle />
          <div class="title-wrap">
            <h2 class="app-title">{{ detail?.applicationNo || '加载中...' }}</h2>
            <el-tag
              v-if="detail"
              :type="statusTagType(detail.status)"
              effect="light"
              size="large"
              class="status-tag"
            >
              {{ StatusDisplayMap[detail.status] || detail.status }}
            </el-tag>
          </div>
        </div>
        <div class="header-right">
          <span class="update-time" v-if="detail">
            最后更新：{{ formatDate(detail.updatedAt) }}
          </span>
        </div>
      </div>

      <div class="alert-wrap" v-if="detail && (detail.hasException || detail.isOverdue)">
        <el-alert
          v-if="detail.isOverdue"
          type="error"
          :closable="false"
          show-icon
          class="alert-item"
        >
          <template #title>
            <span class="alert-title-bold">已逾期</span>
            <span v-if="detail.deadline">（截止日期：{{ formatDate(detail.deadline) }}）</span>
          </template>
          该申请单已超过办理时限，请尽快处理。
        </el-alert>
        <el-alert
          v-if="detail.hasException"
          type="error"
          :closable="false"
          show-icon
          class="alert-item"
        >
          <template #title>
            <span class="alert-title-bold">存在异常</span>
          </template>
          {{ detail.exceptionReason || '详情请查看「异常追踪」标签页' }}
        </el-alert>
        <el-alert
          v-if="detail.rejectReason && !detail.hasException"
          type="warning"
          :closable="false"
          show-icon
          class="alert-item"
        >
          <template #title>
            <span class="alert-title-bold">退回原因</span>
          </template>
          {{ detail.rejectReason }}
        </el-alert>
        <el-alert
          v-if="hasConflict"
          type="warning"
          :closable="false"
          show-icon
          class="alert-item"
        >
          <template #title>
            <span class="alert-title-bold">并发冲突</span>
          </template>
          该申请单存在并发操作记录，请注意核对数据一致性。
        </el-alert>
      </div>
    </el-card>

    <el-card shadow="never" class="info-card" v-if="detail">
      <div class="section-title">
        <el-icon><Document /></el-icon>
        <span>基础信息</span>
      </div>
      <el-descriptions :column="3" border size="default">
        <el-descriptions-item label="申请单号">
          <span class="mono-text">{{ detail.applicationNo }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="养殖场">{{ detail.farmName }}</el-descriptions-item>
        <el-descriptions-item label="畜禽类型">{{ detail.livestockType }}</el-descriptions-item>
        <el-descriptions-item label="数量（头/只）">
          <span class="num-text">{{ detail.quantity }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="总重量（kg）">
          <span class="num-text" v-if="detail.totalWeight !== null">{{ detail.totalWeight }}</span>
          <span v-else class="empty-text">-</span>
        </el-descriptions-item>
        <el-descriptions-item label="栏舍编号">
          <el-tag v-if="detail.barnNo" size="small" type="info">{{ detail.barnNo }}</el-tag>
          <span v-else class="empty-text">-</span>
        </el-descriptions-item>
        <el-descriptions-item label="批次号">
          <el-tag v-if="detail.batchNo" size="small">{{ detail.batchNo }}</el-tag>
          <span v-else class="empty-text">-</span>
        </el-descriptions-item>
        <el-descriptions-item label="计划出栏日期">
          <span v-if="detail.plannedDate">{{ formatDate(detail.plannedDate) }}</span>
          <span v-else class="empty-text">-</span>
        </el-descriptions-item>
        <el-descriptions-item label="办理期限">
          <span v-if="detail.deadline" :class="{ 'text-danger': detail.isOverdue }">
            {{ formatDate(detail.deadline) }}
          </span>
          <span v-else class="empty-text">-</span>
        </el-descriptions-item>
        <el-descriptions-item label="当前办理人">
          <span v-if="detail.currentHandler">{{ detail.currentHandler }}</span>
          <span v-else class="empty-text">-</span>
        </el-descriptions-item>
        <el-descriptions-item label="补正次数">
          <el-tag
            v-if="detail.correctionCount > 0"
            :type="detail.correctionCount >= 3 ? 'danger' : 'warning'"
            size="small"
            effect="dark"
          >
            {{ detail.correctionCount }} 次
          </el-tag>
          <span v-else style="color: #909399">0 次</span>
        </el-descriptions-item>
        <el-descriptions-item label="版本号">
          <span class="mono-text">v{{ detail.version }}</span>
        </el-descriptions-item>
        <el-descriptions-item label="创建人">
          <span v-if="detail.createdBy">{{ detail.createdBy }}</span>
          <span v-else class="empty-text">-</span>
        </el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ formatDate(detail.createdAt) }}</el-descriptions-item>
        <el-descriptions-item label="导入批次号">
          <span class="mono-text" v-if="detail.importBatchId">{{ detail.importBatchId }}</span>
          <span v-else class="empty-text">-</span>
        </el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">
          <span v-if="detail.remark">{{ detail.remark }}</span>
          <span v-else class="empty-text">-</span>
        </el-descriptions-item>
      </el-descriptions>
    </el-card>

    <el-card shadow="never" class="tabs-card" v-if="detail">
      <el-tabs v-model="activeTab" class="main-tabs">
        <el-tab-pane label="办理动作" name="action">
          <div class="section-title timeline-title">
            <el-icon><Connection /></el-icon>
            <span>责任链进度</span>
          </div>
          <div class="timeline-wrap">
            <el-steps :active="timelineActive" finish-status="success" align-center>
              <el-step
                v-for="(step, idx) in timelineSteps"
                :key="idx"
                :title="step.title"
                :description="step.description"
                :status="step.status"
                :icon="step.icon"
              />
            </el-steps>
          </div>

          <div class="section-title attach-title">
            <el-icon><Paperclip /></el-icon>
            <span>附件材料</span>
            <el-tag
              v-if="missingRequired.length > 0"
              type="danger"
              size="small"
              effect="dark"
              style="margin-left: 8px"
            >
              缺少 {{ missingRequired.length }} 项必填
            </el-tag>
          </div>

          <div class="missing-tip" v-if="missingRequired.length > 0">
            <el-alert type="error" :closable="false" show-icon>
              <template #title>
                <span>缺少以下必填材料，请先上传后再推进流程：</span>
              </template>
              <div class="missing-list">
                <el-tag
                  v-for="t in missingRequired"
                  :key="t"
                  type="danger"
                  effect="light"
                  size="small"
                  class="missing-tag"
                >
                  {{ AttachmentDisplayMap[t] }}
                </el-tag>
              </div>
            </el-alert>
          </div>

          <div class="attachment-groups">
            <div
              v-for="(group, type) in attachmentGroups"
              :key="type"
              class="attach-group"
              :class="{ 'is-missing': isRequired(type) && !hasAttachment(type) }"
            >
              <div class="group-header">
                <span class="group-name">
                  {{ AttachmentDisplayMap[type as AttachmentRequiredType] }}
                  <el-tag
                    v-if="isRequired(type)"
                    type="danger"
                    size="small"
                    effect="plain"
                    style="margin-left: 6px"
                  >
                    必填
                  </el-tag>
                  <el-tag
                    v-else
                    size="small"
                    effect="plain"
                    style="margin-left: 6px"
                    type="info"
                  >
                    选填
                  </el-tag>
                </span>
                <el-upload
                  v-if="canUploadAttachment(type as AttachmentRequiredType)"
                  :show-file-list="false"
                  :before-upload="(file) => beforeUpload(file, type as AttachmentRequiredType)"
                  :http-request="(opts) => uploadAttachment(opts, type as AttachmentRequiredType)"
                  accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx"
                >
                  <el-button type="primary" size="small" :icon="Upload" :loading="uploadingType === type">
                    上传
                  </el-button>
                </el-upload>
              </div>
              <div v-if="group.length === 0" class="empty-attach">
                <el-empty description="暂无附件" :image-size="50">
                  <template #description>
                    <span :class="{ 'text-danger': isRequired(type) }">
                      {{ isRequired(type) ? '必传材料，尚未上传' : '暂无附件' }}
                    </span>
                  </template>
                </el-empty>
              </div>
              <div v-else class="attach-list">
                <div
                  v-for="att in group"
                  :key="att.id"
                  class="attach-item"
                  :class="{ 'is-invalid': !att.isValid }"
                >
                  <div class="attach-left">
                    <el-icon class="attach-icon"><Document /></el-icon>
                    <div class="attach-info">
                      <div class="attach-name" :title="att.fileName">{{ att.fileName }}</div>
                      <div class="attach-meta">
                        <span v-if="att.uploadedBy">上传人：{{ att.uploadedBy }}</span>
                        <span v-if="att.createdAt">· {{ formatDate(att.createdAt) }}</span>
                        <span v-if="att.fileSize">· {{ formatFileSize(att.fileSize) }}</span>
                        <el-tag
                          v-if="!att.isValid"
                          type="danger"
                          size="small"
                          effect="light"
                          style="margin-left: 6px"
                        >
                          已失效
                        </el-tag>
                      </div>
                    </div>
                  </div>
                  <div class="attach-right">
                    <el-button
                      type="primary"
                      link
                      size="small"
                      :icon="Download"
                      @click="downloadAttachment(att)"
                    >
                      下载
                    </el-button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <el-divider />

          <div class="section-title action-title">
            <el-icon><Operation /></el-icon>
            <span>办理动作</span>
          </div>
          <div class="action-buttons-wrap">
            <template v-if="auth.isFeeder">
              <el-button
                v-if="showFeederCorrect"
                type="primary"
                size="large"
                :icon="EditPen"
                @click="openCorrectDialog"
              >
                信息补正并提交
              </el-button>
              <el-alert
                v-if="showFeederCorrect && missingRequired.length > 0"
                type="warning"
                :closable="false"
                show-icon
                style="margin-top: 12px; max-width: 520px"
              >
                提示：提交前建议先上传所有必填附件
              </el-alert>
            </template>

            <template v-if="auth.isVet">
              <el-button
                v-if="detail.status === ApplicationStatus.FEEDER_SUBMITTED"
                type="primary"
                size="large"
                :icon="Avatar"
                @click="vetPickup"
              >
                领取办理
              </el-button>
              <template v-if="detail.status === ApplicationStatus.VET_REVIEWING">
                <el-button
                  type="success"
                  size="large"
                  :icon="CircleCheck"
                  @click="vetPass"
                  :disabled="missingRequired.length > 0"
                >
                  检疫通过
                </el-button>
                <el-button
                  type="danger"
                  size="large"
                  :icon="Close"
                  @click="vetReturn"
                >
                  退回
                </el-button>
                <el-alert
                  v-if="missingRequired.length > 0"
                  type="error"
                  :closable="false"
                  show-icon
                  style="margin-top: 12px; max-width: 520px"
                >
                  缺少必填附件，无法通过检疫
                </el-alert>
              </template>
            </template>

            <template v-if="auth.isManager">
              <el-button
                v-if="detail.status === ApplicationStatus.VET_QUARANTINE_PASS"
                type="primary"
                size="large"
                :icon="Avatar"
                @click="managerPickup"
              >
                领取办理
              </el-button>
              <template v-if="detail.status === ApplicationStatus.MANAGER_REVIEWING">
                <el-button
                  type="success"
                  size="large"
                  :icon="CircleCheck"
                  @click="managerSalesConfirm"
                  :disabled="missingRequired.length > 0"
                >
                  销售确认
                </el-button>
                <el-button
                  type="danger"
                  size="large"
                  :icon="Close"
                  @click="managerReturn"
                >
                  退回
                </el-button>
                <el-alert
                  v-if="missingRequired.length > 0"
                  type="error"
                  :closable="false"
                  show-icon
                  style="margin-top: 12px; max-width: 520px"
                >
                  缺少必填附件，无法确认销售
                </el-alert>
              </template>
              <template v-if="detail.status === ApplicationStatus.MANAGER_SALES_CONFIRMED">
                <el-button
                  type="success"
                  size="large"
                  :icon="Finished"
                  @click="managerComplete"
                  :disabled="missingRequired.length > 0"
                >
                  办结出库
                </el-button>
                <el-button
                  type="danger"
                  size="large"
                  :icon="Close"
                  @click="managerReturn"
                >
                  退回
                </el-button>
                <el-alert
                  v-if="missingRequired.length > 0"
                  type="error"
                  :closable="false"
                  show-icon
                  style="margin-top: 12px; max-width: 520px"
                >
                  缺少必填附件，无法办结
                </el-alert>
              </template>
            </template>

            <el-alert
              v-if="!hasAnyAction"
              type="info"
              :closable="false"
              show-icon
              style="max-width: 520px"
            >
              当前状态下，您的角色无可执行的操作
            </el-alert>
          </div>
        </el-tab-pane>

        <el-tab-pane label="补正到复核全过程（操作日志）" name="logs">
          <el-table
            :data="logsSorted"
            stripe
            border
            class="logs-table"
            :header-cell-style="{ background: '#fafafa', color: '#303133', fontWeight: 600 }"
          >
            <el-table-column label="时间" prop="createdAt" width="170">
              <template #default="{ row }">{{ formatDate(row.createdAt) }}</template>
            </el-table-column>
            <el-table-column label="动作类型" width="140">
              <template #default="{ row }">
                <el-tag
                  :type="actionTagType(row.actionType)"
                  effect="light"
                  size="small"
                >
                  {{ ActionDisplayMap[row.actionType] || row.actionType }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作人" width="120">
              <template #default="{ row }">
                <span>{{ row.operatorName || '-' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="角色" width="100">
              <template #default="{ row }">
                <span v-if="row.operatorRole">
                  {{ RoleDisplayMap[row.operatorRole] || row.operatorRole }}
                </span>
                <span v-else class="empty-text">-</span>
              </template>
            </el-table-column>
            <el-table-column label="状态流转" width="260">
              <template #default="{ row }">
                <div class="status-flow" v-if="row.fromStatus || row.toStatus">
                  <el-tag
                    v-if="row.fromStatus"
                    size="small"
                    effect="plain"
                    :type="statusTagType(row.fromStatus)"
                  >
                    {{ StatusDisplayMap[row.fromStatus] || row.fromStatus }}
                  </el-tag>
                  <el-icon class="flow-arrow" :size="16"><Right /></el-icon>
                  <el-tag
                    v-if="row.toStatus"
                    size="small"
                    :type="statusTagType(row.toStatus)"
                    effect="light"
                  >
                    {{ StatusDisplayMap[row.toStatus] || row.toStatus }}
                  </el-tag>
                </div>
                <span v-else class="empty-text">-</span>
              </template>
            </el-table-column>
            <el-table-column label="备注" min-width="200">
              <template #default="{ row }">
                <span v-if="row.remark">{{ row.remark }}</span>
                <span v-else class="empty-text">-</span>
              </template>
            </el-table-column>
            <el-table-column label="异常详情" min-width="200">
              <template #default="{ row }">
                <div v-if="row.exceptionDetail" class="exception-detail">
                  <el-alert type="error" :closable="false" show-icon size="small">
                    {{ row.exceptionDetail }}
                  </el-alert>
                </div>
                <span v-else class="empty-text">-</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="异常追踪" name="exception">
          <div v-if="!hasAnyException" class="no-exception-box">
            <el-result icon="success" title="暂无异常记录" sub-title="该申请单办理过程正常，无异常情况。">
              <template #extra>
                <el-button type="primary" @click="activeTab = 'action'">返回办理</el-button>
              </template>
            </el-result>
          </div>
          <div v-else class="exception-section">
            <div class="exception-cards">
              <el-card v-if="detail?.hasException || detail?.exceptionReason" shadow="hover" class="exc-card">
                <div class="exc-card-header exc-error">
                  <el-icon :size="20"><Warning /></el-icon>
                  <span>申请单异常信息</span>
                </div>
                <el-descriptions :column="1" size="small" border class="exc-desc">
                  <el-descriptions-item label="异常标记">
                    <el-tag type="danger" size="small" effect="dark">
                      {{ detail?.hasException ? '有异常' : '无标记' }}
                    </el-tag>
                  </el-descriptions-item>
                  <el-descriptions-item label="异常原因">
                    <span class="danger-text">{{ detail?.exceptionReason || '-' }}</span>
                  </el-descriptions-item>
                </el-descriptions>
              </el-card>

              <el-card v-if="detail?.rejectReason" shadow="hover" class="exc-card">
                <div class="exc-card-header exc-warning">
                  <el-icon :size="20"><CircleClose /></el-icon>
                  <span>退回/驳回记录</span>
                </div>
                <el-descriptions :column="1" size="small" border class="exc-desc">
                  <el-descriptions-item label="退回原因">
                    <span class="warning-text">{{ detail?.rejectReason }}</span>
                  </el-descriptions-item>
                </el-descriptions>
              </el-card>

              <el-card v-if="detail?.isOverdue" shadow="hover" class="exc-card">
                <div class="exc-card-header exc-error">
                  <el-icon :size="20"><AlarmClock /></el-icon>
                  <span>逾期信息</span>
                </div>
                <el-descriptions :column="1" size="small" border class="exc-desc">
                  <el-descriptions-item label="办理期限">
                    <span class="danger-text">{{ formatDate(detail?.deadline || '') }}</span>
                  </el-descriptions-item>
                  <el-descriptions-item label="状态">
                    <el-tag type="danger" effect="dark" size="small">已逾期</el-tag>
                  </el-descriptions-item>
                </el-descriptions>
              </el-card>

              <el-card v-if="hasConflict" shadow="hover" class="exc-card">
                <div class="exc-card-header exc-warning">
                  <el-icon :size="20"><WarningFilled /></el-icon>
                  <span>并发冲突</span>
                </div>
                <el-descriptions :column="1" size="small" border class="exc-desc">
                  <el-descriptions-item label="说明">
                    <span class="warning-text">该申请单存在并发冲突操作记录，请在下方日志中查看详情</span>
                  </el-descriptions-item>
                </el-descriptions>
              </el-card>
            </div>

            <el-divider />

            <div class="section-title">
              <el-icon><List /></el-icon>
              <span>异常操作日志</span>
            </div>
            <el-table
              :data="exceptionLogs"
              stripe
              border
              class="logs-table"
              :header-cell-style="{ background: '#fef0f0', color: '#f56c6c', fontWeight: 600 }"
              empty-text="暂无异常操作日志"
            >
              <el-table-column label="时间" prop="createdAt" width="170">
                <template #default="{ row }">{{ formatDate(row.createdAt) }}</template>
              </el-table-column>
              <el-table-column label="动作类型" width="140">
                <template #default="{ row }">
                  <el-tag type="danger" effect="light" size="small">
                    {{ ActionDisplayMap[row.actionType] || row.actionType }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="操作人" width="120">
                <template #default="{ row }">
                  <span>{{ row.operatorName || '-' }}</span>
                </template>
              </el-table-column>
              <el-table-column label="角色" width="100">
                <template #default="{ row }">
                  <span v-if="row.operatorRole">
                    {{ RoleDisplayMap[row.operatorRole] || row.operatorRole }}
                  </span>
                  <span v-else class="empty-text">-</span>
                </template>
              </el-table-column>
              <el-table-column label="状态流转" width="260">
                <template #default="{ row }">
                  <div class="status-flow" v-if="row.fromStatus || row.toStatus">
                    <el-tag v-if="row.fromStatus" size="small" effect="plain">
                      {{ StatusDisplayMap[row.fromStatus] || row.fromStatus }}
                    </el-tag>
                    <el-icon class="flow-arrow" :size="16"><Right /></el-icon>
                    <el-tag v-if="row.toStatus" size="small" type="danger">
                      {{ StatusDisplayMap[row.toStatus] || row.toStatus }}
                    </el-tag>
                  </div>
                  <span v-else class="empty-text">-</span>
                </template>
              </el-table-column>
              <el-table-column label="备注/原因" min-width="200">
                <template #default="{ row }">
                  <span v-if="row.remark" class="warning-text">{{ row.remark }}</span>
                  <span v-else class="empty-text">-</span>
                </template>
              </el-table-column>
              <el-table-column label="异常详情" min-width="240">
                <template #default="{ row }">
                  <el-alert type="error" :closable="false" show-icon size="small">
                    {{ row.exceptionDetail || '-' }}
                  </el-alert>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <el-dialog
      v-model="correctDialogVisible"
      title="信息补正并提交"
      width="560px"
      :close-on-click-modal="false"
      destroy-on-close
    >
      <el-form
        ref="correctFormRef"
        :model="correctForm"
        :rules="correctRules"
        label-width="100px"
      >
        <el-form-item label="栏舍编号" prop="barnNo">
          <el-input v-model="correctForm.barnNo" placeholder="请输入栏舍编号" />
        </el-form-item>
        <el-form-item label="批次号" prop="batchNo">
          <el-input v-model="correctForm.batchNo" placeholder="请输入批次号" />
        </el-form-item>
        <el-form-item label="计划出栏日期" prop="plannedDate">
          <el-date-picker
            v-model="correctForm.plannedDate"
            type="date"
            placeholder="选择计划出栏日期"
            value-format="YYYY-MM-DD"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="correctForm.remark"
            type="textarea"
            :rows="3"
            placeholder="请输入补正说明备注（可选）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="correctDialogVisible = false">取消</el-button>
        <el-button type="primary" :icon="Check" :loading="submitting" @click="submitCorrect">
          确认补正并提交
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="returnDialogVisible"
      :title="returnDialogTitle"
      width="520px"
      :close-on-click-modal="false"
    >
      <el-form :model="returnForm" label-width="90px">
        <el-form-item label="退回原因" required>
          <el-input
            v-model="returnForm.reason"
            type="textarea"
            :rows="4"
            placeholder="请详细说明退回原因，便于相关人员补正"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="returnDialogVisible = false">取消</el-button>
        <el-button
          type="danger"
          :icon="Close"
          :loading="submitting"
          :disabled="!returnForm.reason?.trim()"
          @click="submitReturn"
        >
          确认退回
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ElMessage, ElMessageBox, type FormInstance, type UploadProps, type UploadRawFile } from 'element-plus';
import {
  ArrowLeft,
  Document,
  Connection,
  Paperclip,
  Upload,
  Download,
  EditPen,
  Avatar,
  CircleCheck,
  Close,
  Finished,
  Right,
  Warning,
  CircleClose,
  AlarmClock,
  WarningFilled,
  List,
  Check,
} from '@element-plus/icons-vue';
import {
  ApplicationStatus,
  StatusDisplayMap,
  StatusTagTypeMap,
  AttachmentRequiredType,
  AttachmentDisplayMap,
  RequiredAttachmentsByStatus,
  ActionType,
  ActionDisplayMap,
  UserRole,
  RoleDisplayMap,
  type ApplicationDetail,
  type ApplicationAttachment,
  type ApplicationLogItem,
} from '../../types';

const api = useApi();
const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const config = useRuntimeConfig();

const loading = ref(false);
const detail = ref<ApplicationDetail | null>(null);
const activeTab = ref('action');
const submitting = ref(false);
const uploadingType = ref<string | null>(null);

const correctDialogVisible = ref(false);
const correctFormRef = ref<FormInstance>();
const correctForm = reactive({
  barnNo: '',
  batchNo: '',
  plannedDate: '',
  remark: '',
});
const correctRules = {
  barnNo: [{ required: true, message: '请输入栏舍编号', trigger: 'blur' }],
  batchNo: [{ required: true, message: '请输入批次号', trigger: 'blur' }],
  plannedDate: [{ required: true, message: '请选择计划出栏日期', trigger: 'change' }],
};

const returnDialogVisible = ref(false);
const returnDialogTitle = ref('退回申请单');
const returnActionType = ref<'vet' | 'manager'>('vet');
const returnForm = reactive({ reason: '' });

const allAttachmentTypes: AttachmentRequiredType[] = [
  AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD,
  AttachmentRequiredType.FEEDER_HEALTH_CERT,
  AttachmentRequiredType.VET_QUARANTINE_REPORT,
  AttachmentRequiredType.VET_INSPECTION_PHOTO,
  AttachmentRequiredType.MANAGER_SALES_CONTRACT,
  AttachmentRequiredType.MANAGER_DELIVERY_ORDER,
];

const timelineSteps = computed(() => {
  if (!detail.value) return [];
  const steps = [
    { title: '导入', description: 'Excel 导入', icon: Document, status: '' as any },
    { title: '饲养员提交', description: '补正信息+提交', icon: EditPen, status: '' as any },
    { title: '兽医检疫', description: '审核+检疫', icon: CircleCheck, status: '' as any },
    { title: '销售确认', description: '场长确认', icon: Finished, status: '' as any },
    { title: '办结', description: '出库完成', icon: Check, status: '' as any },
  ];

  const s = detail.value.status;
  const isReturned = [
    ApplicationStatus.VET_RETURNED,
    ApplicationStatus.MANAGER_RETURNED,
    ApplicationStatus.PENDING_CORRECTION,
    ApplicationStatus.IMPORTED,
  ].includes(s);

  if (s === ApplicationStatus.COMPLETED) {
    steps.forEach((st) => (st.status = 'success'));
  } else if (s === ApplicationStatus.MANAGER_SALES_CONFIRMED || s === ApplicationStatus.MANAGER_REVIEWING) {
    steps[0].status = 'success';
    steps[1].status = 'success';
    steps[2].status = 'success';
    steps[3].status = s === ApplicationStatus.MANAGER_SALES_CONFIRMED ? 'success' : 'process';
    steps[4].status = 'wait';
  } else if (s === ApplicationStatus.VET_QUARANTINE_PASS) {
    steps[0].status = 'success';
    steps[1].status = 'success';
    steps[2].status = 'success';
    steps[3].status = 'wait';
    steps[4].status = 'wait';
  } else if (s === ApplicationStatus.VET_REVIEWING) {
    steps[0].status = 'success';
    steps[1].status = 'success';
    steps[2].status = 'process';
    steps[3].status = 'wait';
    steps[4].status = 'wait';
  } else if (s === ApplicationStatus.FEEDER_SUBMITTED) {
    steps[0].status = 'success';
    steps[1].status = 'success';
    steps[2].status = 'wait';
    steps[3].status = 'wait';
    steps[4].status = 'wait';
  } else {
    steps[0].status = [ApplicationStatus.IMPORTED].includes(s) ? 'success' : (isReturned ? 'warning' : 'process');
    steps[1].status = isReturned ? 'warning' : 'process';
  }

  if (detail.value.isOverdue || detail.value.hasException) {
    const activeIdx = timelineActive.value;
    if (activeIdx >= 0 && activeIdx < steps.length && steps[activeIdx].status === 'process') {
      steps[activeIdx].status = 'error';
    }
  }

  return steps;
});

const timelineActive = computed(() => {
  if (!detail.value) return 0;
  const s = detail.value.status;
  if (s === ApplicationStatus.COMPLETED) return 5;
  if ([ApplicationStatus.MANAGER_SALES_CONFIRMED, ApplicationStatus.MANAGER_REVIEWING].includes(s)) return 3;
  if (s === ApplicationStatus.VET_QUARANTINE_PASS) return 3;
  if (s === ApplicationStatus.VET_REVIEWING) return 2;
  if (s === ApplicationStatus.FEEDER_SUBMITTED) return 2;
  if ([ApplicationStatus.VET_RETURNED, ApplicationStatus.MANAGER_RETURNED, ApplicationStatus.PENDING_CORRECTION].includes(s)) return 1;
  if (s === ApplicationStatus.IMPORTED) return 0;
  return 0;
});

const attachmentGroups = computed(() => {
  const groups: Record<string, ApplicationAttachment[]> = {};
  allAttachmentTypes.forEach((t) => (groups[t] = []));
  if (detail.value?.attachments) {
    detail.value.attachments.forEach((a) => {
      if (groups[a.attachmentType]) {
        groups[a.attachmentType].push(a);
      }
    });
  }
  return groups;
});

const requiredAttachments = computed(() => {
  if (!detail.value) return [];
  return RequiredAttachmentsByStatus[detail.value.status] || [];
});

const missingRequired = computed(() => {
  return requiredAttachments.value.filter((t) => !hasAttachment(t));
});

const hasConflict = computed(() => {
  if (!detail.value?.logs) return false;
  return detail.value.logs.some((l) => l.actionType === ActionType.CONFLICT_DETECTED);
});

const exceptionLogs = computed(() => {
  if (!detail.value?.logs) return [];
  return detail.value.logs.filter(
    (l) => !!l.exceptionDetail || l.actionType === ActionType.CONFLICT_DETECTED,
  ).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
});

const hasAnyException = computed(() => {
  return (
    (detail.value?.hasException || false) ||
    !!detail.value?.rejectReason ||
    (detail.value?.isOverdue || false) ||
    exceptionLogs.value.length > 0
  );
});

const logsSorted = computed(() => {
  if (!detail.value?.logs) return [];
  return [...detail.value.logs].sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
});

const showFeederCorrect = computed(() => {
  if (!detail.value) return false;
  return [
    ApplicationStatus.IMPORTED,
    ApplicationStatus.PENDING_CORRECTION,
    ApplicationStatus.VET_RETURNED,
    ApplicationStatus.MANAGER_RETURNED,
  ].includes(detail.value.status);
});

const hasAnyAction = computed(() => {
  if (!detail.value) return false;
  const s = detail.value.status;
  if (auth.isFeeder) return showFeederCorrect.value;
  if (auth.isVet) return s === ApplicationStatus.FEEDER_SUBMITTED || s === ApplicationStatus.VET_REVIEWING;
  if (auth.isManager) {
    return (
      s === ApplicationStatus.VET_QUARANTINE_PASS ||
      s === ApplicationStatus.MANAGER_REVIEWING ||
      s === ApplicationStatus.MANAGER_SALES_CONFIRMED
    );
  }
  return false;
});

function statusTagType(status: ApplicationStatus) {
  return StatusTagTypeMap[status] || 'info';
}

function actionTagType(action: ActionType) {
  const map: Record<string, string> = {
    [ActionType.IMPORT]: 'info',
    [ActionType.CORRECT]: 'warning',
    [ActionType.FEEDER_SUBMIT]: 'primary',
    [ActionType.VET_PICKUP]: 'primary',
    [ActionType.VET_QUARANTINE_PASS]: 'success',
    [ActionType.VET_RETURN]: 'danger',
    [ActionType.MANAGER_PICKUP]: 'primary',
    [ActionType.MANAGER_SALES_CONFIRM]: 'success',
    [ActionType.MANAGER_COMPLETE]: 'success',
    [ActionType.MANAGER_RETURN]: 'danger',
    [ActionType.REJECT]: 'danger',
    [ActionType.OVERDUE_MARK]: 'danger',
    [ActionType.UPLOAD_ATTACHMENT]: 'info',
    [ActionType.BATCH_ADVANCE]: 'primary',
    [ActionType.CONFLICT_DETECTED]: 'warning',
  };
  return map[action] || '';
}

function isRequired(type: string) {
  return requiredAttachments.value.includes(type as AttachmentRequiredType);
}

function hasAttachment(type: string) {
  const list = attachmentGroups.value[type];
  return list && list.some((a) => a.isValid);
}

function canUploadAttachment(type: AttachmentRequiredType) {
  if (!detail.value) return false;
  if (detail.value.status === ApplicationStatus.COMPLETED) return false;
  if (auth.isFeeder) {
    return [
      AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD,
      AttachmentRequiredType.FEEDER_HEALTH_CERT,
    ].includes(type) && showFeederCorrect.value;
  }
  if (auth.isVet) {
    return [
      AttachmentRequiredType.VET_QUARANTINE_REPORT,
      AttachmentRequiredType.VET_INSPECTION_PHOTO,
    ].includes(type) && detail.value.status === ApplicationStatus.VET_REVIEWING;
  }
  if (auth.isManager) {
    if (detail.value.status === ApplicationStatus.MANAGER_REVIEWING) {
      return type === AttachmentRequiredType.MANAGER_SALES_CONTRACT;
    }
    if (detail.value.status === ApplicationStatus.MANAGER_SALES_CONFIRMED) {
      return type === AttachmentRequiredType.MANAGER_DELIVERY_ORDER;
    }
  }
  return false;
}

function formatDate(val: string | null) {
  if (!val) return '-';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return val;
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return val;
  }
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 / 1024).toFixed(2) + ' MB';
}

function goBack() {
  router.push('/');
}

async function loadDetail() {
  const id = route.params.id as string;
  if (!id) return;
  loading.value = true;
  try {
    const res = await api.get<ApplicationDetail>(`/applications/${id}`);
    detail.value = res;
  } catch (e) {
    console.error('load detail error:', e);
  } finally {
    loading.value = false;
  }
}

function openCorrectDialog() {
  correctForm.barnNo = detail.value?.barnNo || '';
  correctForm.batchNo = detail.value?.batchNo || '';
  correctForm.plannedDate = detail.value?.plannedDate || '';
  correctForm.remark = detail.value?.remark || '';
  correctDialogVisible.value = true;
}

async function submitCorrect() {
  try {
    await correctFormRef.value?.validate();
  } catch {
    return;
  }
  submitting.value = true;
  try {
    await api.post(`/applications/${detail.value!.id}/feeder-submit`, {
      barnNo: correctForm.barnNo,
      batchNo: correctForm.batchNo,
      plannedDate: correctForm.plannedDate,
      remark: correctForm.remark,
    });
    ElMessage.success('补正提交成功');
    correctDialogVisible.value = false;
    await loadDetail();
  } catch {
    //
  } finally {
    submitting.value = false;
  }
}

async function vetPickup() {
  try {
    await ElMessageBox.confirm(`确定领取申请单「${detail.value!.applicationNo}」吗？`, '领取确认', {
      type: 'primary',
    });
    submitting.value = true;
    await api.post(`/applications/${detail.value!.id}/vet-pickup`);
    ElMessage.success('领取成功');
    await loadDetail();
  } catch {
    // cancel
  } finally {
    submitting.value = false;
  }
}

async function vetPass() {
  try {
    const { value } = await ElMessageBox.prompt('请输入检疫通过备注（可选）', '检疫通过', {
      inputPlaceholder: '选填：检疫合格说明',
      type: 'success',
    });
    submitting.value = true;
    await api.post(`/applications/${detail.value!.id}/vet-quarantine-pass`, { remark: value });
    ElMessage.success('检疫通过');
    await loadDetail();
  } catch {
    // cancel
  } finally {
    submitting.value = false;
  }
}

function vetReturn() {
  returnDialogTitle.value = '兽医退回申请单';
  returnActionType.value = 'vet';
  returnForm.reason = '';
  returnDialogVisible.value = true;
}

async function managerPickup() {
  try {
    await ElMessageBox.confirm(`确定领取申请单「${detail.value!.applicationNo}」吗？`, '领取确认', {
      type: 'primary',
    });
    submitting.value = true;
    await api.post(`/applications/${detail.value!.id}/manager-pickup`);
    ElMessage.success('领取成功');
    await loadDetail();
  } catch {
    // cancel
  } finally {
    submitting.value = false;
  }
}

async function managerSalesConfirm() {
  try {
    const { value } = await ElMessageBox.prompt('请输入销售确认备注（可选）', '销售确认', {
      inputPlaceholder: '选填：销售合同说明',
      type: 'success',
    });
    submitting.value = true;
    await api.post(`/applications/${detail.value!.id}/manager-sales-confirm`, { remark: value });
    ElMessage.success('销售确认成功');
    await loadDetail();
  } catch {
    // cancel
  } finally {
    submitting.value = false;
  }
}

async function managerComplete() {
  try {
    await ElMessageBox.confirm(
      `确认办结申请单「${detail.value!.applicationNo}」吗？办结后不可撤销。`,
      '办结确认',
      { type: 'warning', confirmButtonText: '确认办结' },
    );
    submitting.value = true;
    await api.post(`/applications/${detail.value!.id}/manager-complete`);
    ElMessage.success('已办结');
    await loadDetail();
  } catch {
    // cancel
  } finally {
    submitting.value = false;
  }
}

function managerReturn() {
  returnDialogTitle.value = '场长退回申请单';
  returnActionType.value = 'manager';
  returnForm.reason = '';
  returnDialogVisible.value = true;
}

async function submitReturn() {
  if (!returnForm.reason.trim()) return;
  submitting.value = true;
  try {
    const endpoint =
      returnActionType.value === 'vet'
        ? `/applications/${detail.value!.id}/vet-return`
        : `/applications/${detail.value!.id}/manager-return`;
    await api.post(endpoint, { reason: returnForm.reason });
    ElMessage.success('退回成功');
    returnDialogVisible.value = false;
    await loadDetail();
  } catch {
    //
  } finally {
    submitting.value = false;
  }
}

function beforeUpload(file: UploadRawFile, type: AttachmentRequiredType) {
  const maxSize = 20 * 1024 * 1024;
  if (file.size > maxSize) {
    ElMessage.error('文件大小不能超过 20MB');
    return false;
  }
  return true;
}

async function uploadAttachment(
  options: ReturnType<UploadProps['httpRequest']> extends infer T ? any : any,
  type: AttachmentRequiredType,
) {
  const { file } = options;
  uploadingType.value = type;
  try {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('attachmentType', type);
    const token = useCookie('token').value;
    const fullUrl = `${config.public.apiBase}/applications/${detail.value!.id}/attachments`;
    const data: any = await $fetch(fullUrl, {
      method: 'POST',
      body: formData,
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    ElMessage.success(`${AttachmentDisplayMap[type]} 上传成功`);
    await loadDetail();
    options.onSuccess?.(data);
  } catch (err: any) {
    const msg = err?.data?.message || err?.message || '上传失败';
    ElMessage.error(msg);
    options.onError?.(err);
  } finally {
    uploadingType.value = null;
  }
}

function downloadAttachment(att: ApplicationAttachment) {
  const token = useCookie('token').value;
  const fullUrl = att.filePath.startsWith('http')
    ? att.filePath
    : `${config.public.apiBase}${att.filePath}`;
  const a = document.createElement('a');
  a.href = fullUrl + (fullUrl.includes('?') ? '&' : '?') + `token=${encodeURIComponent(token || '')}`;
  a.download = att.fileName;
  a.target = '_blank';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

onMounted(() => {
  loadDetail();
});
</script>

<style scoped>
.detail-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-bottom: 40px;
}

.header-card,
.info-card,
.tabs-card {
  border-radius: 10px;
}

.header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 16px;
}

.title-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
}

.app-title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: #1f2937;
  letter-spacing: 0.5px;
}

.status-tag {
  height: 32px;
  line-height: 30px;
  padding: 0 14px;
  font-size: 14px;
  font-weight: 500;
}

.update-time {
  color: #909399;
  font-size: 13px;
}

.alert-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

.alert-item :deep(.el-alert__title) {
  font-weight: 600;
}

.alert-title-bold {
  font-weight: 700;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 16px;
  padding-bottom: 10px;
  border-bottom: 1px solid #ebeef5;
}

.section-title:not(.timeline-title) {
  margin-top: 8px;
}

.mono-text {
  font-family: 'SF Mono', 'Menlo', 'Consolas', monospace;
  font-weight: 500;
  color: #263238;
}

.num-text {
  font-weight: 600;
  font-size: 15px;
  color: #1976d2;
}

.empty-text {
  color: #c0c4cc;
}

.text-danger {
  color: #f56c6c;
  font-weight: 600;
}

.danger-text {
  color: #f56c6c;
  font-weight: 500;
}

.warning-text {
  color: #e6a23c;
  font-weight: 500;
}

.timeline-wrap {
  background: linear-gradient(180deg, #f5f9ff 0%, #fafbfc 100%);
  padding: 24px 16px 28px;
  border-radius: 10px;
  border: 1px solid #e6edf3;
  margin-bottom: 20px;
}

.timeline-wrap :deep(.el-step__icon.is-text) {
  border-radius: 50%;
}

.missing-tip {
  margin-bottom: 16px;
}

.missing-list {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.missing-tag {
  margin-right: 0 !important;
}

.attachment-groups {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 14px;
}

.attach-group {
  border: 1px solid #ebeef5;
  border-radius: 10px;
  padding: 14px 16px;
  background: #fff;
  transition: all 0.2s;
}

.attach-group.is-missing {
  border-color: #fbc4c4;
  background: #fef0f0;
}

.group-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  padding-bottom: 10px;
  border-bottom: 1px dashed #ebeef5;
}

.group-name {
  font-weight: 600;
  color: #303133;
  font-size: 14px;
}

.empty-attach {
  padding: 12px 0 6px;
}

.empty-attach :deep(.el-empty) {
  padding: 0;
  margin: 0;
}

.attach-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.attach-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: #f7f9fc;
  border-radius: 8px;
  transition: all 0.15s;
}

.attach-item:hover {
  background: #eef3fb;
}

.attach-item.is-invalid {
  background: #fef0f0;
  opacity: 0.75;
}

.attach-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.attach-icon {
  font-size: 20px;
  color: #409eff;
  flex-shrink: 0;
}

.attach-info {
  min-width: 0;
  flex: 1;
}

.attach-name {
  font-weight: 500;
  color: #303133;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attach-meta {
  font-size: 12px;
  color: #909399;
  margin-top: 2px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.action-buttons-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.main-tabs :deep(.el-tabs__header) {
  margin: -20px -20px 20px;
  padding: 0 20px;
  border-bottom: 1px solid #ebeef5;
}

.main-tabs :deep(.el-tabs__item) {
  font-size: 15px;
  font-weight: 600;
  height: 52px;
  line-height: 52px;
}

.logs-table {
  width: 100%;
}

.status-flow {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.flow-arrow {
  color: #909399;
  flex-shrink: 0;
}

.exception-detail {
  max-width: 320px;
}

.no-exception-box {
  padding: 40px 0;
}

.exception-section {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.exception-cards {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
}

.exc-card {
  border-radius: 10px;
  overflow: hidden;
}

.exc-card :deep(.el-card__body) {
  padding: 0;
}

.exc-card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 20px;
  font-weight: 600;
  font-size: 15px;
}

.exc-error {
  background: linear-gradient(90deg, #fef0f0 0%, #fff 100%);
  color: #f56c6c;
  border-bottom: 2px solid #fde2e2;
}

.exc-warning {
  background: linear-gradient(90deg, #fdf6ec 0%, #fff 100%);
  color: #e6a23c;
  border-bottom: 2px solid #faecd8;
}

.exc-desc {
  margin: 16px 20px 20px;
}

.exc-desc :deep(.el-descriptions__label) {
  width: 110px;
  background: #fafafa;
  font-weight: 500;
}

@media (max-width: 960px) {
  .attachment-groups {
    grid-template-columns: 1fr;
  }
  .exception-cards {
    grid-template-columns: 1fr;
  }
}
</style>
