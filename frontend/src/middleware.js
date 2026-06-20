import { NextResponse } from 'next/server'

const TOKEN_KEY = 'token'
const USER_KEY = 'user'

export function middleware(request) {
  const { pathname } = request.nextUrl

  const token = request.cookies.get(TOKEN_KEY)?.value
  const userCookie = request.cookies.get(USER_KEY)?.value

  let user = null
  if (userCookie) {
    try {
      user = JSON.parse(decodeURIComponent(userCookie))
    } catch {
      user = null
    }
  }

  const localStorageToken = getTokenFromStorage(request)
  const localStorageUser = getUserFromStorage(request)
  const isAuthenticated = !!(token || localStorageToken)
  const currentRole = user?.role || localStorageUser?.role

  const publicPaths = ['/login']
  const isPublicPath = publicPaths.includes(pathname)

  if (!isAuthenticated && !isPublicPath) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  if (isAuthenticated && pathname === '/login') {
    const url = request.nextUrl.clone()
    url.pathname = '/home'
    return NextResponse.redirect(url)
  }

  if (pathname === '/') {
    const url = request.nextUrl.clone()
    if (isAuthenticated) {
      url.pathname = '/home'
    } else {
      url.pathname = '/login'
    }
    return NextResponse.redirect(url)
  }

  const response = NextResponse.next()

  return response
}

function getTokenFromStorage(request) {
  const cookieHeader = request.headers.get('cookie') || ''
  const match = cookieHeader.match(/token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

function getUserFromStorage(request) {
  const cookieHeader = request.headers.get('cookie') || ''
  const match = cookieHeader.match(/user=([^;]+)/)
  if (!match) return null
  try {
    return JSON.parse(decodeURIComponent(match[1]))
  } catch {
    return null
  }
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js)$).*)',
  ],
}
