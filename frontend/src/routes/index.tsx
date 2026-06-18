import { component$ } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { useAuth } from '../stores/auth-store';

export default component$(() => {
  const nav = useNavigate();
  const auth = useAuth();

  if (auth.token) {
    nav('/dashboard');
  } else {
    nav('/login');
  }

  return (
    <div class="min-h-screen flex items-center justify-center bg-[var(--color-bg)]">
      <p class="text-[var(--color-text-secondary)]">正在跳转...</p>
    </div>
  );
});
