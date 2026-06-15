import { type Component } from 'solid-js';
import { Navigate } from '@solidjs/router';
import { isAuthenticated } from '@/lib/auth';

const Index: Component = () => {
  return isAuthenticated() ? <Navigate href="/events" /> : <Navigate href="/login" />;
};

export default Index;
