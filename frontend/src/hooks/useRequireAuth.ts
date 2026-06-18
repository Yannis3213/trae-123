import { useEffect } from "react"
import { useAuth } from "../store/auth"
import { useRouter } from "@tanstack/react-router"

export function useRequireAuth() {
  const { user, initialized } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!initialized) return
    if (!user && typeof location !== "undefined" && !location.pathname.startsWith("/login")) {
      router.navigate({ to: "/login" })
    }
  }, [user, initialized, router])

  return { user, initialized }
}
