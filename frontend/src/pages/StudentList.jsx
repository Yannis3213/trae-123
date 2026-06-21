import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { studentAPI } from '../services/api';

function StudentList() {
  const [students, setStudents] = useState([]);
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    loadStudents();
  }, [keyword]);

  const loadStudents = async () => {
    setLoading(true);
    try {
      const response = await studentAPI.getStudents({ keyword });
      setStudents(response.data);
    } catch (err) {
      console.error('加载学员失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const viewServiceOrders = (student) => {
    navigate(`/service-orders?student_id=${student.id}`);
  };

  const viewHistoryTrace = (student) => {
    navigate(`/history-trace?student_id=${student.id}`);
  };

  return (
    <div>
      <h2 className="page-title">学员档案</h2>

      <div className="card">
        <div className="filter-bar">
          <div className="form-group" style={{ minWidth: '300px' }}>
            <label>搜索</label>
            <input
              type="text"
              placeholder="搜索学员姓名、学号、家长姓名..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>学号</th>
              <th>姓名</th>
              <th>年级</th>
              <th>联系电话</th>
              <th>家长姓名</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {students.map(s => (
              <tr key={s.id}>
                <td>{s.student_no}</td>
                <td>{s.name}</td>
                <td>{s.grade}</td>
                <td>{s.phone}</td>
                <td>{s.parent_name}</td>
                <td>{new Date(s.created_at).toLocaleDateString()}</td>
                <td>
                  <button className="link-btn" onClick={() => viewServiceOrders(s)} style={{ marginRight: '12px' }}>
                    查看服务单
                  </button>
                  <button className="link-btn" onClick={() => viewHistoryTrace(s)}>
                    历史追溯
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {loading && <div style={{ textAlign: 'center', padding: '40px' }}>加载中...</div>}
        {!loading && students.length === 0 && (
          <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>暂无数据</div>
        )}
      </div>
    </div>
  );
}

export default StudentList;
