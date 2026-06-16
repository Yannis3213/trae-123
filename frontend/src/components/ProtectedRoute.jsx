import { Navigate } from '@solidjs/router';

export default function ProtectedRoute(props) {
  const token = localStorage.getItem('token');
  if (!token) {
    return <Navigate href="/login" />;
  }
  return props.children;
}
