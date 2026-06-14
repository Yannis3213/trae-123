import dayjs from 'dayjs'

export function generateMockMaterials() {
  const statuses = ['pending', 'transferred', 'visited', 'returned', 'overdue']
  const plaintiffs = ['张三', '李四', '王五', '赵六', '钱七', '孙八', '周九', '吴十']
  const defendants = ['某科技公司', '某贸易有限公司', '某地产集团', '某物流公司', '某金融服务公司']
  const handlers = ['张登记员', '李主管', '王复核', '赵审核', '钱处理']
  const titles = [
    '合同纠纷起诉状',
    '借款合同诉讼材料',
    '房屋买卖合同纠纷',
    '劳动合同争议材料',
    '侵权责任纠纷诉讼',
    '股权转让协议纠纷',
    '建设工程施工合同纠纷',
    '租赁合同争议材料'
  ]

  const list = []
  for (let i = 1; i <= 50; i++) {
    const createTime = dayjs().subtract(Math.floor(Math.random() * 60), 'day').format('YYYY-MM-DD HH:mm:ss')
    const deadline = dayjs(createTime).add(Math.floor(Math.random() * 30) + 5, 'day').format('YYYY-MM-DD HH:mm:ss')
    const isOverdue = dayjs().isAfter(dayjs(deadline))
    const status = isOverdue ? 'overdue' : statuses[Math.floor(Math.random() * statuses.length)]

    list.push({
      id: i,
      caseNo: `AJ${dayjs().format('YYYY')}${String(i).padStart(6, '0')}`,
      batchNo: `PC${String(Math.floor(i / 10) + 1).padStart(4, '0')}`,
      title: titles[i % titles.length] + ` (${i})`,
      plaintiff: plaintiffs[i % plaintiffs.length],
      defendant: defendants[i % defendants.length],
      status,
      currentHandler: handlers[i % handlers.length],
      createTime,
      deadline,
      isOverdue: isOverdue || status === 'overdue',
      auditRemark: Math.random() > 0.5 ? '材料基本齐全，注意核对证据清单' : '',
      attachments: [
        { id: 1, name: '起诉状.pdf', size: '256KB', uploadTime: createTime },
        { id: 2, name: '证据清单.xlsx', size: '128KB', uploadTime: createTime }
      ],
      evidenceList: generateMockEvidence(i),
      processingRecords: generateMockRecords(i, status)
    })
  }
  return list
}

function generateMockEvidence(materialId) {
  const evidenceTypes = ['书证', '物证', '视听资料', '电子数据', '证人证言', '鉴定意见']
  const evidenceNames = [
    '借款合同原件',
    '转账凭证',
    '还款承诺书',
    '微信聊天记录',
    '银行流水明细',
    '担保协议',
    '催款函',
    '签收记录'
  ]
  const list = []
  const count = Math.floor(Math.random() * 5) + 3
  for (let i = 0; i < count; i++) {
    list.push({
      id: materialId * 100 + i,
      name: evidenceNames[i % evidenceNames.length],
      type: evidenceTypes[i % evidenceTypes.length],
      provided: Math.random() > 0.2,
      checked: Math.random() > 0.4,
      remark: Math.random() > 0.7 ? '需要核对原件' : ''
    })
  }
  return list
}

function generateMockRecords(materialId, currentStatus) {
  const records = []
  const actions = [
    { status: 'created', action: '创建材料单', operator: '张登记员' },
    { status: 'pending', action: '提交审核', operator: '张登记员' },
    { status: 'transferred', action: '转办处理', operator: '李主管' },
    { status: 'returned', action: '退回补正', operator: '李主管' },
    { status: 'visited', action: '回访完成', operator: '王复核' }
  ]

  const baseTime = dayjs().subtract(Math.floor(Math.random() * 60), 'day')
  let step = 0
  for (const act of actions) {
    if (act.status === 'created' || act.status === 'pending') {
      records.push({
        id: materialId * 10 + step,
        action: act.action,
        operator: act.operator,
        time: baseTime.add(step, 'hour').format('YYYY-MM-DD HH:mm:ss'),
        remark: '正常流程处理',
        status: act.status
      })
      step++
    } else if (act.status === currentStatus || (currentStatus === 'overdue' && act.status === 'transferred')) {
      records.push({
        id: materialId * 10 + step,
        action: act.action,
        operator: act.operator,
        time: baseTime.add(step * 2, 'hour').format('YYYY-MM-DD HH:mm:ss'),
        remark: '流程处理中',
        status: act.status
      })
      break
    } else if (['transferred', 'visited'].includes(currentStatus) && ['transferred'].includes(act.status)) {
      records.push({
        id: materialId * 10 + step,
        action: act.action,
        operator: act.operator,
        time: baseTime.add(step * 2, 'hour').format('YYYY-MM-DD HH:mm:ss'),
        remark: '正常流转',
        status: act.status
      })
      step++
    } else if (currentStatus === 'visited' && act.status === 'visited') {
      records.push({
        id: materialId * 10 + step,
        action: act.action,
        operator: act.operator,
        time: baseTime.add(step * 2, 'hour').format('YYYY-MM-DD HH:mm:ss'),
        remark: '已完成回访并归档',
        status: act.status
      })
      break
    }
  }
  return records
}

let mockDataCache = null

export function getMockData() {
  if (!mockDataCache) {
    mockDataCache = generateMockMaterials()
  }
  return mockDataCache
}

export function filterMockData(params) {
  const data = getMockData()
  let filtered = [...data]
  if (params.status) {
    filtered = filtered.filter(item => item.status === params.status)
  }
  if (params.caseNo) {
    filtered = filtered.filter(item => item.caseNo.includes(params.caseNo))
  }
  if (params.batchNo) {
    filtered = filtered.filter(item => item.batchNo.includes(params.batchNo))
  }
  if (params.startTime) {
    filtered = filtered.filter(item => dayjs(item.createTime).isAfter(dayjs(params.startTime)))
  }
  if (params.endTime) {
    filtered = filtered.filter(item => dayjs(item.createTime).isBefore(dayjs(params.endTime).add(1, 'day')))
  }
  return filtered
}

export function getMockStatistics() {
  const data = getMockData()
  const statusCount = {}
  const roleCount = { clerk: 0, supervisor: 0, reviewer: 0 }
  let overdueCount = 0

  for (const item of data) {
    statusCount[item.status] = (statusCount[item.status] || 0) + 1
    if (item.status === 'pending') roleCount.clerk++
    if (item.status === 'transferred') roleCount.supervisor++
    if (item.status === 'visited' || item.status === 'returned') roleCount.reviewer++
    if (item.isOverdue || item.status === 'overdue') overdueCount++
  }

  return {
    total: data.length,
    statusCount,
    roleCount,
    overdueCount,
    pendingCount: statusCount.pending || 0,
    transferredCount: statusCount.transferred || 0,
    visitedCount: statusCount.visited || 0,
    returnedCount: statusCount.returned || 0
  }
}
