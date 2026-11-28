// src/hooks/useAuth.tsx
// Admin authentication — Supabase Auth (email + password).
//
// Replaces the old demo login. The credentials are no longer baked into the
// bundle: the admin signs in against Supabase, the session is persisted in
// localStorage (`rm_admin_session`) and refreshed automatically, and database
// writes are gated on `authenticated` at the RLS/RPC level.
//
// Public visitors never trigger any of this: the admin routes are the only
// place `AuthProvider` matters, and `supabase.auth.getSession()` is a local
// read (no network) when there is no session.

import { useState, useEffect, useCallback, createContext, useContext, ReactNode } from "react"
import { supabase } from "../lib/supabase"
import { adminSecurity } from "../lib/store"

export interface AuthUser {
  id: string
  email: string | null
}

interface AuthContextType {
  user: AuthUser | null
  loading: boolean
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
  logout: () => Promise<void>
  changeCredentials: (opts: { currentPassword: string; newEmail?: string; newPassword: string }) => Promise<{ success: boolean; error?: string }>
  sendPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>
}

const AuthContext = createContext<AuthContextType | null>(null)

function friendlyError(message: string): string {
  const m = message.toLowerCase()
  if (m.includes("invalid login credentials")) return "ইমেইল বা পাসওয়ার্ড ভুল। / Wrong email or password."
  if (m.includes("email not confirmed")) return "ইমেইল এখনো কনফার্ম হয়নি। / Email not confirmed yet."
  if (m.includes("too many requests") || m.includes("rate limit")) return "অনেকবার চেষ্টা হয়েছে, কিছুক্ষণ পরে আবার চেষ্টা করুন। / Too many attempts, try again later."
  if (m.includes("failed to fetch") || m.includes("network")) return "নেটওয়ার্ক সমস্যা — ইন্টারনেট চেক করুন। / Network problem — check your connection."
  return message
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return
        const session = data.session
        setUser(session?.user ? { id: session.user.id, email: session.user.email ?? null } : null)
        setLoading(false)
      })
      .catch(() => {
        if (active) setLoading(false)
      })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      setUser(session?.user ? { id: session.user.id, email: session.user.email ?? null } : null)
      setLoading(false)
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const login = useCallback(async (email: string, password: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !password) return { success: false, error: "ইমেইল ও পাসওয়ার্ড দুটোই দিন। / Email and password are required." }

    if (adminSecurity.isLocked()) {
      return { success: false, error: `অনেকবার ভুল হয়েছে। ${adminSecurity.lockRemainingMin()} মিনিট পরে চেষ্টা করুন।` }
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password })

    if (error) {
      adminSecurity.registerFail()
      if (adminSecurity.isLocked()) {
        return { success: false, error: "৫ বার ভুল হয়েছে — ১০ মিনিটের জন্য লক করা হলো।" }
      }
      return { success: false, error: friendlyError(error.message) }
    }

    adminSecurity.reset()
    setUser(data.user ? { id: data.user.id, email: data.user.email ?? null } : null)
    return { success: true }
  }, [])

  const logout = useCallback(async () => {
    try {
      await supabase.auth.signOut()
    } catch {
      /* ignore — clear the local session anyway */
    }
    sessionStorage.removeItem("rm_admin_2fa")
    setUser(null)
    window.location.href = "/"
  }, [])

  const changeCredentials = useCallback(async (opts: { currentPassword: string; newEmail?: string; newPassword: string }): Promise<{ success: boolean; error?: string }> => {
    if (!user?.email) return { success: false, error: "লগইন করা নেই। / Not signed in." }

    // Re-authenticate first: Supabase requires a recent session for these changes.
    const { error: reauthError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: opts.currentPassword,
    })
    if (reauthError) return { success: false, error: "বর্তমান পাসওয়ার্ড ভুল। / Current password is incorrect." }

    if (opts.newEmail && opts.newEmail.trim().toLowerCase() !== user.email) {
      const { error } = await supabase.auth.updateUser({ email: opts.newEmail.trim().toLowerCase() })
      if (error) return { success: false, error: friendlyError(error.message) }
    }

    if (opts.newPassword) {
      if (opts.newPassword.length < 8) {
        return { success: false, error: "নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে। / New password must be at least 8 characters." }
      }
      const { error } = await supabase.auth.updateUser({ password: opts.newPassword })
      if (error) return { success: false, error: friendlyError(error.message) }
    }

    return { success: true }
  }, [user])

  const sendPasswordReset = useCallback(async (email: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail) return { success: false, error: "ইমেইল দিন। / Enter your email." }
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/`,
    })
    if (error) return { success: false, error: friendlyError(error.message) }
    return { success: true }
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, changeCredentials, sendPasswordReset }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider")
  }
  return context
}
