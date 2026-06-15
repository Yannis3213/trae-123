'use client';

import React, { useState, useEffect } from 'react';
import { Modal, Form, Select, Input, Button, Space, Table, Tag, message } from 'antd';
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
  onSuccess: () => void;
  userRole: Role;
}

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

  useEffect(() => {
    if (open) {
      authApi.listUsers().then((res) => setUsers(res.data));
      form.resetFields();
      setResult(null);
      setShowResult(false);
    }
  }, [open, form]);

  const actionOptions = [
    { value: 'assign', label: '批量分派' },
    { value: 'process', label: '批量办理' },
    { value: 'correct', label: '批量补正' },
    { value: 'review', label: '批量审核' },
    { value: 'return', label: '批量退回' },
    { value: 'archive', label: '批量归档' },
    { value: 'final_review', label: '批量最终复核' },
  ];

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
          target_status: values.target_status,
          target_stage: values.target_stage,
          remarks: values.remarks,
          correction_content: values.correction_content,
          evidence_complete: values.evidence_complete,
          versions,
        });
      }

      setResult(response.data);
      setShowResult(true);
      message.success(
        `批量处理完成：成功 ${response.data.success_count} 条，失败 ${response.data.failed_count} 条`
      );

      if (response.data.failed_count === 0) {
        setTimeout(() => {
          onSuccess();
          onClose();
        }, 1500);
      }
    } catch (error: any) {
      message.error(error.response?.data?.detail || '批量处理失败');
    } finally {
      setLoading(false);
    }
  };

  const resultColumns = [
    {
      title: '合同编号',
      dataIndex: 'contract_no',
      key: 'contract_no',
    },
    {
      title: '结果',
      dataIndex: 'success',
      key: 'success',
      render: (success: boolean) =>
        success ? (
          <Tag color="success">成功</Tag>
        ) : (
          <Tag color="error">失败</Tag>
        ),
    },
    {
      title: '错误码',
      dataIndex: 'error_code',
      key: 'error_code',
      render: (code: string) => code || '-',
    },
    {
      title: '错误信息',
      dataIndex: 'error_message',
      key: 'error_message',
      render: (msg: string) => msg || '-',
    },
  ];

  return (
    <Modal
      title={`批量处理（${selectedRows.length} 条）`}
      open={open}
      onCancel={onClose}
      width={800}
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
              >
                提交
              </Button>,
            ]
      }
    >
      {!showResult ? (
        <Form form={form} layout="vertical">
          <Form.Item
            name="action"
            label="操作类型"
            rules={[{ required: true, message: '请选择操作类型' }]}
          >
            <Select options={actionOptions} />
          </Form.Item>

          <Form.Item
            noStyle
            shouldUpdate={(prev, curr) => prev.action !== curr.action}
          >
            {({ getFieldValue }) => {
              const action = getFieldValue('action');
              if (action === 'assign') {
                return (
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
                );
              }
              return null;
            }}
          </Form.Item>

          <Form.Item noStyle shouldUpdate={(prev, curr) => prev.action !== curr.action}>
            {({ getFieldValue }) => {
              const action = getFieldValue('action');
              if (action && action !== 'assign') {
                return (
                  <Space direction="vertical" style={{ width: '100%' }}>
                    <Form.Item name="target_status" label="目标状态">
                      <Select
                        placeholder="请选择目标状态"
                        options={Object.entries(STATUS_LABELS).map(([value, label]) => ({
                          value,
                          label,
                        }))}
                      />
                    </Form.Item>

                    <Form.Item name="target_stage" label="目标阶段">
                      <Select
                        placeholder="请选择目标阶段"
                        options={Object.entries(STAGE_LABELS).map(([value, label]) => ({
                          value,
                          label,
                        }))}
                      />
                    </Form.Item>

                    <Form.Item
                      name="evidence_complete"
                      label="证据完整性"
                      valuePropName="checked"
                    >
                      <Select
                        placeholder="是否标记证据完整"
                        options={[
                          { value: true, label: '标记为证据完整' },
                          { value: false, label: '标记为证据不完整' },
                        ]}
                      />
                    </Form.Item>

                    <Form.Item name="correction_content" label="补正内容">
                      <Input.TextArea rows={3} placeholder="请输入补正内容说明" />
                    </Form.Item>
                  </Space>
                );
              }
              return null;
            }}
          </Form.Item>

          <Form.Item name="remarks" label="备注">
            <Input.TextArea rows={2} placeholder="请输入处理备注" />
          </Form.Item>

          <div style={{ background: '#f5f5f5', padding: 12, borderRadius: 6 }}>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>
              已选择的单据：
            </div>
            <div style={{ maxHeight: 120, overflow: 'auto' }}>
              {selectedRows.map((row) => (
                <div key={row.id} style={{ fontSize: 12, marginBottom: 4 }}>
                  {row.contract_no} - {row.contract_name}
                  <Tag color={row.is_overdue ? 'red' : row.is_approaching ? 'orange' : 'green'}>
                    {row.warning_status_name}
                  </Tag>
                </div>
              ))}
            </div>
          </div>
        </Form>
      ) : (
        result && (
          <div>
            <div style={{ marginBottom: 16 }}>
              <Tag color="success">成功 {result.success_count} 条</Tag>
              <Tag color="error">失败 {result.failed_count} 条</Tag>
            </div>
            <Table
              columns={resultColumns}
              dataSource={result.results}
              rowKey="contract_id"
              pagination={false}
              size="small"
            />
          </div>
        )
      )}
    </Modal>
  );
}
