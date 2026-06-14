import React from 'react';
import { STATUS_LABELS, STATUS_COLORS, STATUS_DESCRIPTIONS } from '../api.js';

export default function StatusGuide() {
  const allStatuses = [
    { value: 'draft', label: '待提交', desc: '单据刚创建或被退回修改后，发起人尚未提交。报销专员可补充材料、修改内容后提交。此时处理人为发起人本人。' },
    { value: 'returned', label: '已退回', desc: '单据被费用会计或财务经理退回，需要发起人补充材料或修改内容。退回原因必须填写，并记录在审计轨迹中。' },
    { value: 'resubmitted', label: '重新提交', desc: '发起人对退回的单据进行修改后再次提交。系统自动递增版本号，多次退回会打上"多次退回"异常标签。' },
    { value: 'submitted', label: '已提交', desc: '发起人首次提交。当前处理人为费用会计，会计可确认通过或退回。' },
    { value: 'dept_confirmed', label: '部门已确认', desc: '费用会计确认通过。当前处理人为财务经理，经理可审批通过或退回。' },
    { value: 'approved', label: '审批通过', desc: '财务经理审批通过。下一步确认预算生效。' },
    { value: 'effective', label: '已生效', desc: '预算调整已确认生效，流程完结。' },
  ];

  return (
    <div>
      <div className="page-header">
        <div className="page-title">状态说明</div>
      </div>

      <div className="card">
        <div className="section-title">核心状态说明</div>
        <div className="status-guide">
          {STATUS_DESCRIPTIONS.map(s => (
            <div key={s.value} className="status-guide-card">
              <h3>
                <span className="tag status-tag" style={{ background: STATUS_COLORS[s.value] }}>
                  {s.label}
                </span>
              </h3>
              <p>{s.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="section-title">完整状态流转</div>
        <div className="status-guide">
          {allStatuses.map(s => (
            <div key={s.value} className="status-guide-card">
              <h3>
                <span className="tag status-tag" style={{ background: STATUS_COLORS[s.value] }}>
                  {s.label}
                </span>
                <span style={{ fontSize: 12, color: '#8c8c8c', fontWeight: 400 }}>
                  （{s.value}）
                </span>
              </h3>
              <p>{s.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="section-title">异常标签说明</div>
        <div className="status-guide">
          <div className="status-guide-card">
            <h3><span className="tag exception-tag missing">缺材料</span></h3>
            <p>单据缺少必要附件或凭证材料。提交和重新提交前需至少上传一个附件。</p>
          </div>
          <div className="status-guide-card">
            <h3><span className="tag exception-tag overdue">已逾期</span></h3>
            <p>当前时间已超过单据的截止时间。状态变更时后端会校验并返回明确错误。</p>
          </div>
          <div className="status-guide-card">
            <h3><span className="tag exception-tag">多次退回</span></h3>
            <p>单据被退回并重新提交累计达到 3 次及以上。审计轨迹中可查看每次退回原因。</p>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="section-title">权限说明</div>
        <table>
          <thead>
            <tr>
              <th>角色</th>
              <th>可查看</th>
              <th>可操作</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>报销专员</strong></td>
              <td>自己发起的单据</td>
              <td>创建、提交、重新提交（仅限自己的待提交/已退回单据）</td>
            </tr>
            <tr>
              <td><strong>费用会计</strong></td>
              <td>全部单据</td>
              <td>部门确认、退回（仅限自己为处理人的已提交/重新提交单据）</td>
            </tr>
            <tr>
              <td><strong>财务经理</strong></td>
              <td>全部单据</td>
              <td>审批、退回、确认生效（权限最高，任何环节均可退回）</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
