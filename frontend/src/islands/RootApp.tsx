import { useState } from 'react';
import LoginForm from './LoginForm.tsx';
import AppWrapper from './App.tsx';
import { api } from '../utils/api.js';

export default function RootApp() {
  const [user, setUser] = useState(() => {
    try {
      const t = api.getToken();
      const u = api.getUser();
      return t && u ? u : null;
    } catch (e) { return null; }
  });
  const [, forceRender] = useState(0);

  if (!user) {
    return <LoginForm onLogin={(u) => { setUser(u); forceRender(x => x + 1); }} />;
  }

  return (
    <AppWrapper
      initialUser={user}
      onLogout={() => {
        api.clearAuth();
        setUser(null);
        forceRender(x => x + 1);
      }}
    />
  );
}
