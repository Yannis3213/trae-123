import { redirect } from '@remix-run/node';
import { useNavigate } from '@remix-run/react';
import { useEffect } from 'react';
import AppLayout from '~/components/AppLayout';
import { AuthProvider } from '~/lib/auth-context';

export const loader = async () => {
  return redirect('/approvals');
};

export default function Index() {
  const navigate = useNavigate();
  useEffect(() => { navigate('/approvals'); }, [navigate]);
  return null;
}

export function LayoutWithAuth({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <AppLayout>{children}</AppLayout>
    </AuthProvider>
  );
}
