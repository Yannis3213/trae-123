import { render } from 'preact';
import { Router } from 'preact-router';
import { useState, useEffect } from 'preact/hooks';
import App from './App.jsx';
import './styles.css';

const root = document.getElementById('app');

function Main() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    const saved = localStorage.getItem('zqzl_user');
    if (saved) setUser(JSON.parse(saved));
  }, []);

  const login = (u) => {
    setUser(u);
    localStorage.setItem('zqzl_user', JSON.stringify(u));
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('zqzl_user');
  };

  return <App user={user} onLogin={login} onLogout={logout} />;
}

render(<Main />, root);
