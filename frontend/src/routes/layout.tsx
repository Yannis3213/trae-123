import { component$, Slot } from '@builder.io/qwik';
import { AuthContextId, useAuthProvider } from '../utils/auth';
import { Header } from '../components/Header';
import { Sidebar } from '../components/Sidebar';
import { LoginModal } from '../components/LoginModal';

export default component$(() => {
  const auth = useAuthProvider();

  return (
    <AuthContextId.Provider value={auth}>
      <div class="app-layout">
        <Header />
        {auth.user.value ? (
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
