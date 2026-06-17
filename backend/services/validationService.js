const config = require('../config')

function validateApplication(data, { isUpdate = false, existingData = null } = {}) {
  const errors = []
  const warnings = []
  const exceptions = []

  if (!isUpdate || data.application_no !== undefined) {
    if (!data.application_no) {
      errors.push('用车申请单号不能为空')
    }
  }

  if (!isUpdate || data.applicant_dept !== undefined) {
    if (!data.applicant_dept) errors.push('申请部门不能为空')
  }
  if (!isUpdate || data.applicant_name !== undefined) {
    if (!data.applicant_name) errors.push('申请人不能为空')
  }
  if (!isUpdate || data.use_date !== undefined) {
    if (!data.use_date) errors.push('用车日期不能为空')
  }
  if (!isUpdate || data.start_time !== undefined) {
    if (!data.start_time) errors.push('开始时间不能为空')
  }
  if (!isUpdate || data.end_time !== undefined) {
    if (!data.end_time) errors.push('结束时间不能为空')
  }
  if (!isUpdate || data.start_location !== undefined) {
    if (!data.start_location) errors.push('出发地不能为空')
  }
  if (!isUpdate || data.end_location !== undefined) {
    if (!data.end_location) errors.push('目的地不能为空')
  }

  if (data.start_mileage !== undefined && data.end_mileage !== undefined) {
    if (data.start_mileage !== null && data.end_mileage !== null) {
      if (data.end_mileage < data.start_mileage) {
        errors.push('结束里程不能小于起始里程')
      }
    }
  }

  const hasMileageData = data.start_mileage !== undefined ||
    data.end_mileage !== undefined ||
    data.total_mileage !== undefined

  if (hasMileageData) {
    if ((data.start_mileage !== null || data.end_mileage !== null) && !data.mileage_evidence) {
      exceptions.push({
        type: config.exceptionTypes.MISSING_MATERIALS,
        fields: ['mileage_evidence'],
        message: '缺少里程回写证据（油费发票、高速通行记录、行程拍照等），请补充完整后再提交复核'
      })
    }
  }

  if (data.use_date) {
    const useDate = new Date(data.use_date)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const diffDays = Math.floor((today - useDate) / (1000 * 60 * 60 * 24))
    if (diffDays > 15) {
      exceptions.push({
        type: config.exceptionTypes.OVERDUE,
        fields: ['use_date'],
        message: `用车日期已逾期${diffDays}天，超过15天未处理，请确认是否仍需办理或作废`
      })
    }
  }

  if (existingData && existingData.exception_type === config.exceptionTypes.RETURNED) {
    exceptions.push({
      type: config.exceptionTypes.RETURNED,
      fields: ['status'],
      message: existingData.exception_remark || '该用车申请单已被退回，请核对修改后重新提交'
    })
  }

  if (data.total_mileage !== undefined && data.total_mileage !== null) {
    if (data.start_mileage !== null && data.end_mileage !== null) {
      const calculatedMileage = data.end_mileage - data.start_mileage
      if (Math.abs(calculatedMileage - data.total_mileage) > 1) {
        warnings.push({
          field: 'total_mileage',
          message: `填报总里程(${data.total_mileage}km)与计算值(${calculatedMileage}km)不一致，请核对`
        })
      }
    }
  }

  return { errors, warnings, exceptions }
}

function checkConflict(currentVersion, expectedVersion) {
  if (currentVersion !== expectedVersion) {
    return {
      hasConflict: true,
      type: config.exceptionTypes.CONFLICT,
      message: `并发冲突：当前版本为v${currentVersion}，您基于v${expectedVersion}修改，请刷新后重试`
    }
  }
  return { hasConflict: false }
}

function checkDataMismatch(importData, onlineData) {
  const mismatchFields = []
  const fieldLabels = {
    applicant_dept: '申请部门',
    applicant_name: '申请人',
    use_date: '用车日期',
    start_time: '开始时间',
    end_time: '结束时间',
    start_location: '出发地',
    end_location: '目的地',
    vehicle_plate: '车牌号',
    driver_name: '驾驶员',
    start_mileage: '起始里程',
    end_mileage: '结束里程',
    total_mileage: '总里程'
  }

  for (const [field, label] of Object.entries(fieldLabels)) {
    const importVal = importData[field]
    const onlineVal = onlineData[field]
    if (importVal !== undefined && onlineVal !== undefined && importVal !== onlineVal) {
      mismatchFields.push({
        field,
        label,
        importValue: importVal,
        onlineValue: onlineVal
      })
    }
  }

  return mismatchFields.length > 0 ? mismatchFields : null
}

module.exports = {
  validateApplication,
  checkConflict,
  checkDataMismatch
}
