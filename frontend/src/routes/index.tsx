import { useNavigate } from '@solidjs/router';

export default function Index() {
  const nav = useNavigate();
  nav('/dashboard');
  return null;
}
