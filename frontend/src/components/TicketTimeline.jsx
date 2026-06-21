import { Steps, Typography } from 'antd'
import { STATUS, STATUS_TEXT } from '../utils/constants'
import { formatDate } from '../utils/date'

const { Text } = Typography

function TicketTimeline({ ticket, auditTrail = [] }) {
  const findTrailByStatus = (status) => {
    return auditTrail.find((t) => (t.status_after || t.to_status) === status)
  }

  const getStepItem = (status, title, description, index) => {
    const trail = findTrailByStatus(status)
    const allTrails = auditTrail.filter((t) => (t.status_after || t.to_status) === status)
    const lastTrail = allTrails[allTrails.length - 1]

    const statusOrder = [
      STATUS.PENDING_RECTIFY,
      STATUS.IN_PROGRESS,
      STATUS.UNDER_REVIEW,
      STATUS.COMPLETED,
      STATUS.ARCHIVED
    ]

    const currentIndex = statusOrder.indexOf(ticket?.status)
    const stepIndex = statusOrder.indexOf(status)

    let statusType = 'wait'
    if (lastTrail) {
      statusType = 'finish'
    } else if (stepIndex === currentIndex) {
      statusType = 'process'
    }

    const extraContent = lastTrail ? (
      <div style={{ marginTop: 4, fontSize: 12, color: '#8c8c8c' }}>
        <div>操作人：{lastTrail.operator_name || '-'}</div>
        <div>时间：{formatDate(lastTrail.created_at)}</div>
        {lastTrail.remark && <div>备注：{lastTrail.remark}</div>}
      </div>
    ) : null

    return {
      title: (
        <div>
          {title}
          {status === STATUS.PENDING_RECTIFY && trail && (
            <Text type="warning" style={{ marginLeft: 8, fontSize: 12 }}>
              (有补正记录)
            </Text>
          )}
        </div>
      ),
      description: (
        <div>
          <div style={{ fontSize: 12, color: '#8c8c8c' }}>{description}</div>
          {extraContent}
        </div>
      ),
      status: statusType,
      subTitle: lastTrail ? STATUS_TEXT[status] : null
    }
  }

  const steps = [
    getStepItem(STATUS.PENDING_RECTIFY, '登记 / 补正', 'CSM 登记需求，如有需要可进行材料补正', 0),
    getStepItem(STATUS.IN_PROGRESS, 'CSM 提交 / 交付顾问办理', 'CSM 提交后由交付顾问接手办理', 1),
    getStepItem(STATUS.UNDER_REVIEW, '负责人复核', '办理完成后提交负责人复核', 2),
    getStepItem(STATUS.COMPLETED, '已办结', '复核通过，需求办结', 3),
    getStepItem(STATUS.ARCHIVED, '归档', '负责人对已办结单据进行归档', 4)
  ]

  return (
    <div className="timeline-wrapper">
      <Steps
        current={steps.findIndex((s) => s.status === 'process')}
        direction="vertical"
        items={steps}
      />
    </div>
  )
}

export default TicketTimeline
