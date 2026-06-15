import { useState, useEffect } from 'react';
import { getUsers, login, type User } from '../lib/api';

interface UserSelectorProps {
  currentUser: User | null;
  onUserChange: (user: User) => void;
}

export default function UserSelector({ currentUser, onUserChange }: UserSelectorProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const data = await getUsers();
      setUsers(data);
    } catch (err) {
      console.error('Failed to fetch users:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const username = e.target.value;
    if (!username) return;

    try {
      const result = await login(username);
      localStorage.setItem('currentUser', JSON.stringify(result.user));
      onUserChange(result.user);
    } catch (err) {
      console.error('Failed to switch user:', err);
    }
  };

  const getRoleDisplayName = (role: string) => {
    const roleMap: Record<string, string> = {
      'reimbursement_specialist': '报销专员',
      'expense_accountant': '费用会计',
      'finance_manager': '财务经理',
    };
    return roleMap[role] || role;
  };

  return (
    <div className="user-info">
      <span className="user-name">
        当前角色：
        <strong style={{ marginLeft: 4 }}>
          {currentUser ? getRoleDisplayName(currentUser.role) : '未登录'}
        </strong>
      </span>
      <select
        value={currentUser?.username || ''}
        onChange={handleChange}
        disabled={loading}
      >
        <option value="">切换角色</option>
        {users.map((user) => (
          <option key={user.id} value={user.username}>
            {user.name} - {getRoleDisplayName(user.role)}
          </option>
        ))}
      </select>
      {currentUser && (
        <span className="user-name">{currentUser.name}</span>
      )}
    </div>
  );
}
