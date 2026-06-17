import { component$, Slot } from '@builder.io/qwik';
import { Layout } from '@/components/Layout';
import { ToastContainer } from '@/components/Toast';

export default component$(() => {
  return (
    <Layout>
      <Slot />
      <ToastContainer />
    </Layout>
  );
});
