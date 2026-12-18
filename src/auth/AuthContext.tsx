import { createContext, useContext, useEffect, useMemo, useState } from "react"
import { getMe, login, SessionReadError, type AuthenticatedUserResponse, type LoginRequest } from "./authApi"
import { googleAds } from "../utils/googleAds"
import { metaPixel } from "../utils/metaPixel"

type AuthContextType = {
  user: AuthenticatedUserResponse | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  loginUser: (payload: LoginRequest) => Promise<void>
  logoutUser: () => void
  refreshUser: (options?: { keepOnTransientError?: boolean }) => Promise<void>
  applySession: (session: { token: string; user: AuthenticatedUserResponse }) => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const TOKEN_KEY = "camelyon_token"
const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000
const ACTIVITY_EVENTS = ["click", "keydown", "mousedown", "mousemove", "scroll", "touchstart"] as const

function persistSessionToken(token: string) {
  const reload = googleAds?.leavePublicDocument()
  if (reload) metaPixel?.setPublicView(null)
  localStorage.setItem(TOKEN_KEY, token)
  if (reload) window.location.reload()
  return !reload
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUserResponse | null>(null)
  const [token, setToken] = useState<string | null>(localStorage.getItem(TOKEN_KEY))
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function restoreSession() {
      try {
        await refreshUser()
      } finally {
        setIsLoading(false)
      }
    }

    restoreSession()
  }, [token])

  useEffect(() => {
    if (!token) {
      return
    }

    let timeoutId = window.setTimeout(logoutUser, SESSION_IDLE_TIMEOUT_MS)

    function resetIdleTimer() {
      window.clearTimeout(timeoutId)
      timeoutId = window.setTimeout(logoutUser, SESSION_IDLE_TIMEOUT_MS)
    }

    ACTIVITY_EVENTS.forEach((eventName) => {
      window.addEventListener(eventName, resetIdleTimer, { passive: true })
    })

    return () => {
      window.clearTimeout(timeoutId)
      ACTIVITY_EVENTS.forEach((eventName) => {
        window.removeEventListener(eventName, resetIdleTimer)
      })
    }
  }, [token])

  async function loginUser(payload: LoginRequest) {
    const response = await login(payload)
    if (!persistSessionToken(response.token)) return
    setToken(response.token)
    setUser(response.user)
  }

  function logoutUser() {
    localStorage.removeItem(TOKEN_KEY)
    setToken(null)
    setUser(null)
  }

  function applySession(session: { token: string; user: AuthenticatedUserResponse }) {
    if (!persistSessionToken(session.token)) return
    setToken(session.token)
    setUser(session.user)
  }

  async function refreshUser(options?: { keepOnTransientError?: boolean }) {
    if (!token) {
      setUser(null)
      return
    }

    try {
      const me = await getMe(token)
      if (localStorage.getItem(TOKEN_KEY) !== token) return
      setUser(me)
    } catch (err) {
      console.error(err)
      if (localStorage.getItem(TOKEN_KEY) !== token) throw err
      if (options?.keepOnTransientError && (!(err instanceof SessionReadError) || err.status >= 500 || err.status === 429)) throw err
      localStorage.removeItem(TOKEN_KEY)
      setToken(null)
      setUser(null)
      throw err
    }
  }

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: !!user && !!token,
      isLoading,
      loginUser,
      logoutUser,
      refreshUser,
      applySession,
    }),
    [user, token, isLoading]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider")
  }
  return context
}
