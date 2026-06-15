'use client';

import React, { useState, useEffect } from 'react';
import { Modal, Form, Select, Input, Button, Space, Table, Tag, message, Alert, Checkbox } from 'antd';
import {
  STATUS_LABELS,
  STAGE_LABELS,
  BatchProcessResponse,
  BatchResultItem,
  ContractReviewListItem,
  Status,
  Stage,
  UserSimple,
  Role,
} from '@/lib/types';
import { batchApi, authApi } from '@/lib/api';

interface BatchProcessModalProps {
  open: boolean;
  selectedRows: ContractReviewListItem[];
  onClose: () => void;
  onSuccess: (successfulIds?: number[]) => void;
  onUpdateSelection?: (remainingRows: ContractReviewListItem[]) => void;
  userRole: Role;
}

const ACTION_CONFIG: Record<string, { 
  label: string; 
  targetStatus?: string; 
  targetStage?: string;
  roles: Role[];
}> = {
  assign: { 
    label: '批量分派', 
    targetStatus: 'ASSIGNED', 
    targetStage: 'OPINION_CORRECTION',
    roles: [Role.CONTRACT_REGISTRAR, Role.REVIEW_SUPERVISOR]
  },
  review: { 
    label: '批量审核通过', 
    targetStatus: 'REVIEWED', 
    targetStage: 'FINAL_ARCHIVE',
    roles: [Role.REVIEW_SUPERVISOR, Role.LAWYER]
  },
  process: { 
    label: '批量办理', 
    targetStatus: 'REVIEWED', 
    targetStage: 'FINAL_ARCHIVE',
    roles: [Role.REVIEW_SUPERVISOR, Role.LAWYER]
  },
  return: { 
    label: '批量退回', 
    roles: [Role.REVIEW_SUPERVISOR, Role.LAWYER, Role.REVIEW_LEADER, Role.DIRECTOR]
  },
  correct: { 
    label: '批量补正', 
    roles: [Role.REVIEW_SUPERVISOR, Role.LAWYER]
  },
  archive: { 
    label: '批量归档', 
    targetStatus: 'REVIEWED', 
    targetStage: 'FINAL_ARCHIVE',
    roles: [Role.REVIEW_LEADER, Role.DIRECTOR]
  },
  final_review: { 
    label: '批量最终复核', 
    targetStatus: 'REVIEWED', 
    targetStage: 'FINAL_ARCHIVE',
    roles: [Role.REVIEW_LEADER, Role.DIRECTOR]
  },
};

export default function BatchProcessModal({
  open,
  selectedRows,
  onClose,
  onSuccess,
  userRole,
}: BatchProcessModalProps) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BatchProcessResponse | null>(null);
  const [users, setUsers] = useState<UserSimple[]>([]);
  const [showResult, setShowResult] = useState(false);
  const [selectedAction, setSelectedAction] = useState<string>('');

  useEffect(() => {
    if (open) {
      authApi.listUsers().then((res) => setUsers(res.data));
      form.resetFields();
      setResult(null);
      setShowResult(false);
      setSelectedAction('');
    }
  }, [open, form]);

  const availableActions = Object.entries(ACTION_CONFIG)
    .filter(([_, config]) => config.roles.includes(userRole))
    .map(([value, config]) => ({ value, label: config.label }));

  const getActionInfo = (action: string) => {
    return ACTION_CONFIG[action] || { label: action, targetStatus: undefined, targetStage: undefined };
  };

  const handleActionChange = (value: string) => {
    setSelectedAction(value);
  };

  const handleSubmit = async (values: any) => {
    setLoading(true);
    try {
      const versions: Record<string, number> = {};
      selectedRows.forEach((row) => {
        versions[String(row.id)] = row.version;
      });

      let response;
      if (values.action === 'assign') {
        response = await batchApi.assign({
          contract_ids: selectedRows.map((r) => r.id),
          assignee_id: values.assignee_id,
          remarks: values.remarks,
          versions,
        });
      } else {
        response = await batchApi.process({
          contract_ids: selectedRows.map((r) => r.id),
          action: values.action,
          remarks: values.remarks,
          correction_content: values.correction_content,
          evidence_complete: values.evidence_complete,
          versions,
        });
      }

      const resultData = response.data;
      setResult(resultData);
      setShowResult(true);
      message.success(
        `批量处理完成：成功 ${resultData.success_count} 条，失败 ${resultData.failed_count} 条`
      );

      const successfulIds = resultData.results
        .filter((r: any) => r.success)
        .map((r: any) => r.contract_id);

      if (successfulIds.length > 0) {
        onSuccess(successfulIds);
      }

      if (resultData.failed_count > 0 && onUpdateSelection) {
        const failedIds = new Set(
          resultData.results
            .filter((r: any) => !r.success)
            .map((r: any) => r.contract_id)
        );
        const remainingRows = selectedRows.filter((r) => failedIds.has(r.id));
        onUpdateSelection(remainingRows);
      }

      if (resultData.failed_count === 0) {
        setTimeout(() => {
          onClose();
        }, 1500);
      }
    } catch (error: any) {
      const detail = error.response?.data?.detail || '批量处理失败';
      const errorCode = error.response?.data?.error_code;
      const contractNo = error.response?.data?.contract_no;
      message.error(`${contractNo ? `[${contractNo}] ` : ''}${detail}${errorCode ? ` (错误码: ${errorCode})` : ''}`);
    } finally {
      setLoading(false);
    }
  };

  const resultColumns = [
    {
      title: '合同编号',
      dataIndex: 'contract_no',
      key: 'contract_no',
      width: 140,
      render: (text: string, record: any) => (
        <Space>
          <span style={{ fontWeight: 500 }}>{text}</span>
          {record.success ? (
            <Tag color="success">成功</Tag>
          ) : (
            <Tag color="error">失败</Tag>
          )}
        </Space>
      ),
    },
    {
      title: '合同名称',
      dataIndex: 'contract_name',
      key: 'contract_name',
      ellipsis: true,
    },
    {
      title: '错误码',
      dataIndex: 'error_code',
      key: 'error_code',
      width: 100,
      render: (code: string) => code || <Tag color="success">无</Tag>,
    },
    {
      title: '错误信息',
      dataIndex: 'error_message',
      key: 'error_message',
      ellipsis: true,
      render: (msg: string) => msg || '-',
    },
  ];

  const actionInfo = getActionInfo(selectedAction);
  const needsCorrection = selectedAction === 'correct' || selectedAction === 'return';
  const needsEvidenceConfirm = selectedAction === 'archive' || selectedAction === 'review' || selectedAction === 'final_review';

  return (
    <Modal
      title={`批量处理（${selectedRows.length} 条）`}
      open={open}
      onCancel={onClose}
      width={720}
      footer={
        showResult
          ? [
              <Button key="close" onClick={onClose}>
                关闭
              </Button>,
              result?.failed_count === 0 && (
                <Button key="confirm" type="primary" onClick={onClose}>
                  确定
                </Button>
              ),
            ]
          : [
              <Button key="cancel" onClick={onClose}>
                取消
              </Button>,
              <Button
                key="submit"
                type="primary"
                loading={loading}
                onClick={() => form.submit()}
                disabled={!selectedAction}
              >
                提交
              </Button>,
            ]
      }
    >
      {!showResult ? (
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Form.Item
            name="action"
            label="操作类型"
            rules={[{ required: true, message: '请选择操作类型' }]}
          >
            <Select 
              options={availableActions} 
              placeholder="请选择操作类型"
              onChange={handleActionChange}
            />
          </Form.Item>

          {selectedAction && actionInfo.targetStatus && (
            <Alert
              type="info"
              showIcon
              message="操作预览"
              description={
                <Space split={<span style={{ color: '#999' }}>|</span>}>
                  <span>
                    目标状态：<b>{STATUS_LABELS[actionInfo.targetStatus as keyof typeof STATUS_LABELS]}</b>
                  </span>
                  <span>
                    目标阶段：<b>{STAGE_LABELS[actionInfo.targetStage as keyof typeof STAGE_LABELS]}</b>
                  </span>
                </Space>
              }
              style={{ marginBottom: 16 }}
            />
          )}

          {selectedAction === 'assign' && (
            <Form.Item
              name="assignee_id"
              label="分派给"
              rules={[{ required: true, message: '请选择处理人' }]}
            >
              <Select
                placeholder="请选择处理人"
                options={users.map((u) => ({
                  value: u.id,
                  label: `${u.username} - ${u.role_name}`,
                }))}
              />
            </Form.Item>
          )}

          {needsCorrection && (
            <Form.Item
              name="correction_content"
              label="补正内容"
              rules={[{ required: true, message: '请输入补正内容' }]}
            >
              <Input.TextArea rows={4} placeholder="请详细说明需要补正的内容" />
            </Form.Item>
          )}

          {needsEvidenceConfirm && (
            <Form.Item
              name="evidence_complete"
              label="证据完整性确认"
              valuePropName="checked"
            >
              <Checkbox>确认三阶段证据已对齐、完整</Checkbox>
            </Form.Item>
          )}

          <Form.Item name="remarks" label="备注">
            <Input.TextArea rows={2} placeholder="请输入处理备注（可选）" />
          </Form.Item>

          <div style={{ background: '#f5f5f5', padding: 12, borderRadius: 6 }}>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>
              已选择的单据（{selectedRows.length} 条）：
            </div>
            <div style={{ maxHeight: 150, overflow: 'auto' }}>
              {selectedRows.map((row) => (
                <div key={row.id} style={{ fontSize: 12, marginBottom: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>
                    <span style={{ fontWeight: 500 }}>{row.contract_no}</span>
                    {' - '}
                    {row.contract_name}
                  </span>
                  <Space size={4}>
                    <Tag color={row.status === 'PENDING_ASSIGN' ? 'gold' : row.status === 'ASSIGNED' ? 'blue' : 'green'}>
                      {row.status_name}
                    </Tag>
                    <Tag color={row.warning_status === 'OVERDUE' ? 'red' : row.warning_status === 'APPROACHING' ? 'orange' : 'green'}>
                      {row.warning_status_name}
                    </Tag>
                  </Space>
                </div>
              ))}
            </div>
          </div>
        </Form>
      ) : (
        result && (
          <div>
            <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
              <Tag color="success" style={{ fontSize: 14, padding: '4px 12px' }}>
                成功 {result.success_count} 条
              </Tag>
              <Tag color="error" style={{ fontSize: 14, padding: '4px 12px' }}>
                失败 {result.failed_count} 条
              </Tag>
              {result.failed_count > 0 && (
                <span style={{ color: '#999', fontSize: 12 }}>
                  请查看下方失败详情，修正后重新提交
                </span>
              )}
            </div>
            <Table
              columns={resultColumns}
              dataSource={result.results}
              rowKey="contract_id"
              pagination={false}
              size="small"
              scroll={{ y: 300 }}
            />
          </div>
        )
      )}
    </Modal>
  );
}
