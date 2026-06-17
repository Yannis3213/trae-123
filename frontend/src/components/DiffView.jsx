const FIELD_LABELS = {
  reporter_name: '报修人',
  reporter_phone: '联系电话',
  reporter_address: '报修地址',
  urgency: '紧急程度',
  description: '问题描述',
  report_time: '报修时间',
};

export default function DiffView({ diffs }) {
  if (!diffs || diffs.length === 0) {
    return <p style={{ color: '#7f8c8d' }}>无差异记录</p>;
  }

  return (
    <div className="table-wrapper">
      <table className="diff-table">
        <thead>
          <tr>
            <th>字段</th>
            <th>线上记录</th>
            <th>导入来源</th>
          </tr>
        </thead>
        <tbody>
          {diffs.map((d, i) => {
            const isDiff = d.online_value !== d.import_value;
            return (
              <tr key={i} className={isDiff ? 'diff-row' : ''}>
                <td>{FIELD_LABELS[d.field_name] || d.field_name}</td>
                <td>{d.online_value ?? '-'}</td>
                <td>{d.import_value ?? '-'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
