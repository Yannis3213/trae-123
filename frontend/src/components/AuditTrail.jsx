import { Table, Tag, Space, Typography, Descriptions } from 'antd'
import { STATUS_TEXT, STATUS_COLOR, ROLE_TEXT } from '../utils/constants'
import { formatDate } from '../utils/date'

const { Text, Paragraph } = Typography

function AuditTrail({ dataSource = [], loading = false }) {
  const columns = [
    {
      title: '序号',
      key: 'index',
      width: 60,
      render: (_, __, index) => index + 1
    },
    {
      title: '操作时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 170,
      render: (val) => formatDate(val)
    },
    {
      title: '操作',
      dataIndex: 'action',
      key: 'action',
      width: 100,
      render: (val) => val || '-'
    },
    {
      title: '操作人',
      dataIndex: 'operator_name',
      key: 'operator_name',
      width: 120,
      render: (val) => val || '-'
    },
    {
      title: '角色',
      dataIndex: 'operator_role',
      key: 'operator_role',
      width: 140,
      render: (val) => {
        if (!val) return '-'
        return ROLE_TEXT[val] || val
      }
    },
    {
      title: '状态变化',
      key: 'status_change',
      width: 220,
      render: (_, record) => (
        <Space>
          {(record.status_before || record.from_status) && (
            <>
              <Tag color={STATUS_COLOR[record.status_before || record.from_status]}>
                {STATUS_TEXT[record.status_before || record.from_status]}
              </Tag>
              <Text type="secondary">→</Text>
            </>
          )}
          <Tag color={STATUS_COLOR[record.status_after || record.to_status]}>
            {STATUS_TEXT[record.status_after || record.to_status]}
          </Tag>
        </Space>
      )
    },
    {
      title: '备注',
      dataIndex: 'remark',
      key: 'remark',
      ellipsis: true,
      render: (val) => val || '-'
    },
    {
      title: '异常原因',
      dataIndex: 'anomaly_reason',
      key: 'anomaly_reason',
      ellipsis: true,
      render: (val, record) => {
        const v = val || record.exception_reason
        if (!v) return '-'
        return (
          <Text type="danger">{v}</Text>
        )
      }
    },
    {
      title: '证据附件',
      dataIndex: 'evidence',
      key: 'evidence',
      width: 140,
      render: (val, record) => {
        const ev = val || record.evidence_urls || []
        if (!ev || ev.length === 0) return '-'
        if (Array.isArray(ev) && ev.every((e) => typeof e === 'string')) {
          return (
            <Space direction="vertical" size={4}>
              {ev.map((url, idx) => (
                <a
                  key={idx}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.preventDefault()}
                >
                  📎 证据文件 {idx + 1}
                </a>
              ))}
            </Space>
          )
        }
        return (
          <Space direction="vertical" size={4}>
            {ev.map((item, idx) => (
              <a
                key={idx}
                href={item.url || item}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.preventDefault()}
              >
                📎 {item.name || `证据文件${idx + 1}`}
              </a>
            ))}
          </Space>
        )
      }
    }
  ]

  const renderEvidence = (record) => {
    const ev = record.evidence || record.evidence_urls || []
    if (!ev || ev.length === 0) return '无'
    if (Array.isArray(ev) && ev.every((e) => typeof e === 'string')) {
      return (
        <Space direction="vertical">
          {ev.map((url, idx) => (
            <a
              key={idx}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.preventDefault()}
            >
              📎 证据文件 {idx + 1} ({url})
            </a>
          ))}
        </Space>
      )
    }
    return (
      <Space direction="vertical">
        {ev.map((item, idx) => (
          <a
            key={idx}
            href={item.url || item}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.preventDefault()}
          >
            📎 {item.name || `证据文件${idx + 1}`} ({item.url || item})
          </a>
        ))}
      </Space>
    )
  }

  return (
    <div>
      <Table
        className="audit-trail-table"
        columns={columns}
        dataSource={dataSource}
        rowKey="id"
        loading={loading}
        pagination={false}
        expandable={{
          expandedRowRender: (record) => (
            <Descriptions size="small" column={2} bordered>
              <Descriptions.Item label="备注" span={2}>
                <Paragraph style={{ marginBottom: 0 }}>
                  {record.remark || '无'}
                </Paragraph>
              </Descriptions.Item>
              <Descriptions.Item label="异常原因" span={2}>
                <Paragraph style={{ marginBottom: 0 }} type="danger">
                  {record.anomaly_reason || record.exception_reason || '无'}
                </Paragraph>
              </Descriptions.Item>
              <Descriptions.Item label="证据附件" span={2}>
                {renderEvidence(record)}
              </Descriptions.Item>
            </Descriptions>
          ),
          rowExpandable: (record) =>
            record.remark ||
            record.anomaly_reason ||
            record.exception_reason ||
            (record.evidence && record.evidence.length > 0) ||
            (record.evidence_urls && record.evidence_urls.length > 0)
        }}
        scroll={{ x: 1300 }}
      />
    </div>
  )
}

export default AuditTrail
