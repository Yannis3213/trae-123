import { checkAuth } from '../components/Layout.tsx';

export default function Home() {
  checkAuth();
  if (typeof window !== 'undefined') {
    window.location.href = '/approvals';
  }
  return <div>Redirecting...</div>;
}
