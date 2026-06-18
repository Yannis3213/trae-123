'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { authStore } from '@/store/authStore';

export default function HomePage() {
  const router = useRouter();
  const token = authStore((s) => s.token);

  useEffect(() => {
    if (token) {
      router.replace('/complaints');
    } else {
      router.replace('/login');
    }
  }, [token, router]);

  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-gray-500">跳转中...</div>
    </div>
  );
}
