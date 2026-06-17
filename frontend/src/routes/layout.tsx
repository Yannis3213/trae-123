import { component$, Slot, useContext } from '@builder.io/qwik';
import { AuthContextId, useAuthProvider } from '../utils/auth';
import { Header } from '../components/Header';
import { Sidebar } from '../components/Sidebar';
import { LoginModal } from '../components/LoginModal';

export default component$(() => {
  const auth = useAuthProvider();
  const ctx = useContext(AuthContextId);

  return (
    <AuthContextId.Provider value={auth}>
      <div class="app-layout">
        <Header />
        {ctx.user.value ? (
          <>
            <Sidebar />
            <main class="app-body">
              <Slot />
            </main>
          </>
        ) : (
          <LoginModal />
        )}
      </div>
    </AuthContextId.Provider>
  );
});
