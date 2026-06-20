'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { isAuthenticated } from '@/lib/auth'

export default function HomeRedirect() {
  const router = useRouter()

  useEffect(() => {
    if (isAuthenticated()) {
      router.replace('/home')
    } else {
      router.replace('/login')
    }
  }, [router])

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100vh',
      background: 'linear-gradient(135deg, #f0f9ff 0%, #e0e7ff 100%)',
    }}>
      <div style={{
        background: '#fff',
        padding: '40px 60px',
        borderRadius: '16px',
        boxShadow: '0 20px 60px rgba(0,0,0,0.08)',
        textAlign: 'center',
      }}>
        <div style={{ fontSize: '40px', marginBottom: '16px' }}>⚙️</div>
        <div style={{ fontSize: '16px', color: '#64748b' }}>正在跳转...</div>
      </div>
    </div>
  )
}
