import { component$ } from '@builder.io/qwik';
import { useNavigate, type DocumentHead } from '@builder.io/qwik-city';

export default component$(() => {
  const nav = useNavigate();
  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#f1f5f9',
      padding: '24px'
    }}>
      <div style={{
        background: '#fff',
        padding: '48px',
        borderRadius: '16px',
        boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
        textAlign: 'center',
        maxWidth: '420px',
      }}>
        <div style={{ fontSize: '72px', marginBottom: '10px' }}>🔍</div>
        <h1 style={{ margin: '0 0 10px', color: '#1e40af', fontSize: '28px' }}>404</h1>
        <p style={{ color: '#64748b', marginBottom: '24px' }}>
          页面不存在或链接有误
        </p>
        <button
          class="primary"
          onClick$={() => nav('/orders')}
          style={{
            background: '#1e40af',
            color: '#fff',
            padding: '12px 28px',
            border: 'none',
            borderRadius: '8px',
            fontSize: '14px',
            cursor: 'pointer',
          }}
        >
          返回借用单列表
        </button>
      </div>
    </div>
  );
});

export const head: DocumentHead = {
  title: '404 - 页面不存在',
};
