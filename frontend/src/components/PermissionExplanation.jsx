import React from 'react'
import { Card, Button, Timeline, Tag, Space, Alert } from 'antd'
import {
  UserAddOutlined, PushpinOutlined, ExperimentOutlined,
  FileSearchOutlined, FileDoneOutlined, CloseOutlined,
  LockOutlined, WarningOutlined, ArrowRightOutlined
} from '@ant-design/icons'
import { getRoleName, getUser } from '../utils/auth'

const stepIcons = {
  '登记': <UserAddOutlined />,
  '派发': <PushpinOutlined />,
  '实验检测': <ExperimentOutlined />,
  '数据复核': <FileSearchOutlined />,
  '报告出具': <FileDoneOutlined />
}

export default function PermissionExplanation({ data, onClose }) {
  const user = getUser()

  if (!data) return null

  const { workflow, why_permission_check, interception_rules } = data

  const getStepStatus = (stage) => {
    if (!user) return 'default'
    const roleStageMap = {
      sampler: '登记',
      supervisor: '派发',
      tester: '实验检测',
      checker: '数据复核',
      issuer: '报告出具',
      reviewer: '派发'
    }
    return roleStageMap[user.role] === stage ? 'active' : 'default'
  }

  return (
    <Card className="permission-explanation">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <Space>
            <LockOutlined style={{ fontSize: 20, color: '#1677ff' }} />
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
              为什么检测报告单停在权限校验？
            </h2>
          </Space>
          <p style={{ margin: '8px 0 0', color: '#595959' }}>
            理解处理流程和权限规则，确保月底集中处理高效有序
          </p>
        </div>
        <Button
          type="text"
          icon={<CloseOutlined />}
          onClick={onClose}
        />
      </div>

      <Alert
        message="当前登录身份"
        description={
          <Space>
            <Tag color="blue">{getRoleName(user?.role)}</Tag>
            <span>{user?.real_name}</span>
            <span style={{ color: '#8c8c8c' }}>
              您只能执行职责范围内的操作，越权操作会被系统拦截
            </span>
          </Space>
        }
        type="info"
        showIcon
        style={{ marginBottom: 24 }}
      />

      <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600 }}>
        处理流程说明（处理顺序）
      </h3>

      <div className="workflow-diagram">
        {workflow.map((step, index) => (
          <React.Fragment key={step.stage}>
            <div className={`workflow-step ${getStepStatus(step.stage)}`}>
              <div className="workflow-step-icon">
                {stepIcons[step.stage]}
              </div>
              <div className="workflow-step-title">{step.stage}</div>
              <div className="workflow-step-role">{step.role}</div>
              <Tag color="geekblue" style={{ marginTop: 8 }}>
                {step.action}
              </Tag>
            </div>
            {index < workflow.length - 1 && (
              <div className="workflow-arrow">
                <ArrowRightOutlined />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 24 }}>
        <div>
          <h4 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600 }}>
            <WarningOutlined style={{ color: '#fa8c16', marginRight: 4 }} />
            为什么需要严格的权限校验？
          </h4>
          <ul style={{ paddingLeft: 20, color: '#595959', fontSize: 13, lineHeight: 1.8 }}>
            {why_permission_check.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600 }}>
            <LockOutlined style={{ color: '#f5222d', marginRight: 4 }} />
            系统拦截规则（不仅靠隐藏按钮）
          </h4>
          <Timeline
            className="trace-timeline"
            items={interception_rules.map((rule, index) => ({
              color: 'red',
              children: (
                <div>
                  <div className="trace-action">{rule}</div>
                </div>
              )
            }))}
          />
        </div>
      </div>

      <div className="flow-explanation" style={{ marginTop: 24 }}>
        <div className="flow-explanation-title">
          各岗位职责说明
        </div>
        <ul className="flow-explanation-list">
          <li><strong>采样员：</strong>负责登记报告单，采样完成后创建检测申请</li>
          <li><strong>检测主管：</strong>负责派发任务，将检测任务分配给实验检测员</li>
          <li><strong>实验检测员：</strong>负责入口数据，录入原始检测数据</li>
          <li><strong>数据复核员：</strong>负责过程核对，检查数据完整性和准确性</li>
          <li><strong>报告出具员：</strong>负责最终证据，出具正式检测报告并归档</li>
          <li><strong>项目负责人：</strong>拥有全流程权限，可监督和干预各环节</li>
        </ul>
      </div>

      <Alert
        message="状态枚举说明"
        description={
          <Space>
            <Tag color="orange">待派发</Tag>
            <span>报告单已创建，等待检测主管派发任务</span>
            <Tag color="blue" style={{ marginLeft: 16 }}>处理中</Tag>
            <span>任务已派发，正在进行检测、复核或出具报告</span>
            <Tag color="green" style={{ marginLeft: 16 }}>已关闭</Tag>
            <span>报告已出具归档，流程结束</span>
          </Space>
        }
        type="success"
        showIcon
      />
    </Card>
  )
}
