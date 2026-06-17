import { useState } from 'react';
import { useAuthStore } from './store/auth';
import { roleLabels, type UserRole } from './types';
import Workbench from './components/Workbench';
import BatchImportModal from './components/BatchImportModal';
import ImportHistoryModal from './components/ImportHistoryModal';

function App() {
  const { user, role, switchRole } = useAuthStore();
  const [showImportModal, setShowImportModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  const roles: UserRole[] = ['data_officer', 'construction_manager', 'project_manager'];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header style={{
        background: 'linear-gradient(90deg, #1890ff 0%, #096dd9 100%)',
        color: 'white',
        padding: '0 24px',
        height: '56px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ fontSize: '18px', fontWeight: '600' }}>
            🏗️ 建筑施工项目部
          </div>
          <div style={{ fontSize: '13px', opacity: 0.9 }}>
            批量导入后校验签证申请单系统
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '13px', opacity: 0.9 }}>角色切换：</span>
            {roles.map((r) => (
              <button
                key={r}
                onClick={() => switchRole(r)}
                style={{
                  padding: '4px 12px',
                  borderRadius: '4px',
                  border: '1px solid rgba(255,255,255,0.5)',
                  background: role === r ? 'white' : 'transparent',
                  color: role === r ? '#1890ff' : 'white',
                  fontSize: '13px',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                {roleLabels[r]}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '13px' }}>👤 {user?.name}</span>
          </div>
        </div>
      </header>

      <div style={{
        padding: '16px 24px',
        background: 'white',
        borderBottom: '1px solid #f0f0f0',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
      }}>
        <button
          className="btn btn-primary"
          onClick={() => setShowImportModal(true)}
        >
          📥 批量导入签证单
        </button>
        <button
          className="btn btn-default"
          onClick={() => setShowHistoryModal(true)}
        >
          📋 导入历史 / 失败查询
        </button>
        <div style={{ flex: 1 }} />
        <div style={{ fontSize: '13px', color: '#666' }}>
          当前角色：<span style={{ fontWeight: 500, color: '#1890ff' }}>{roleLabels[role as UserRole]}</span>
        </div>
      </div>

      <div style={{ flex: 1, padding: '16px 24px' }}>
        <Workbench />
      </div>

      {showImportModal && (
        <BatchImportModal
          onClose={() => setShowImportModal(false)}
          onSuccess={() => setShowImportModal(false)}
        />
      )}

      {showHistoryModal && (
        <ImportHistoryModal onClose={() => setShowHistoryModal(false)} />
      )}
    </div>
  );
}

export default App;
