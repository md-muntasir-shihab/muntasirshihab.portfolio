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
import { ADMIN_SLUG } from "../lib/data"

export interface AuthUser {
  id: string
  email: string | null
}

/**
 * State of an incoming password-recovery link. Supabase redirects back with the
 * tokens in the URL fragment (`#access_token=…&type=recovery`); because the
 * client runs with `detectSessionInUrl: false` we pick them up here, turn them
 * into a real session and show the "set a new password" screen instead of
 * dropping the visitor straight into the dashboard.
 */
export interface RecoveryState {
  active: boolean
  error: string
}

export const ADMIN_RECOVERY_DONE_KEY = "rm_pw_reset_done"

interface AuthContextType {
  user: AuthUser | null
  loading: boolean
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
  logout: () => Promise<void>
  changeCredentials: (opts: { currentPassword: string; newEmail?: string; newPassword: string }) => Promise<{ success: boolean; error?: string }>
  sendPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>
  recovery: RecoveryState
  completeRecovery: (password: string) => Promise<{ success: boolean; error?: string }>
  cancelRecovery: () => Promise<void>
  resetWithRecoveryCode: (email: string, code: string, password: string) => Promise<{ success: boolean; error?: string }>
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
  const [recovery, setRecovery] = useState<RecoveryState>({ active: false, error: "" })

  // Pick up the tokens Supabase appends when the visitor opens a recovery mail
  // (`#access_token=…&refresh_token=…&type=recovery`) and swap them for a real
  // session, so the admin portal can ask for a new password.
  useEffect(() => {
    const rawHash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : ""
    if (!rawHash || (!rawHash.includes("access_token") && !rawHash.includes("error"))) return

    const params = new URLSearchParams(rawHash)
    const cleanUrl = window.location.pathname + window.location.search
    // The recovery screens live inside the admin portal; older mails pointed at
    // the site root, so make sure the admin lands where the message can be seen.
    const ensureAdminRoute = () => {
      const adminPath = `/${ADMIN_SLUG}`
      if (window.location.pathname.startsWith(adminPath)) return
      // Client-side hop (no reload) so the recovery state below survives and the
      // admin sees the message / the "set a new password" form.
      window.history.replaceState(null, "", adminPath)
      window.dispatchEvent(new PopStateEvent("popstate"))
    }

    const linkError = params.get("error_description") || params.get("error")
    if (linkError) {
      setRecovery({ active: false, error: decodeURIComponent(linkError.replace(/\+/g, " ")) })
      window.history.replaceState(null, "", cleanUrl)
      ensureAdminRoute()
      return
    }

    const accessToken = params.get("access_token")
    const refreshToken = params.get("refresh_token")
    if (params.get("type") !== "recovery" || !accessToken || !refreshToken) return

    // Never leave the tokens in the address bar / browser history.
    window.history.replaceState(null, "", cleanUrl)

    supabase.auth
      .setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ error }) => {
        if (error) {
          setRecovery({
            active: false,
            error: "রিসেট লিংকটা আর কাজ করছে না (মেয়াদ শেষ)। আবার লিংক পাঠান। / This reset link has expired — request a new one.",
          })
          ensureAdminRoute()
        } else {
          setRecovery({ active: true, error: "" })
          ensureAdminRoute()
        }
      })
      .catch(() => {
        setRecovery({
          active: false,
          error: "রিসেট লিংকটা ব্যবহার করা গেল না। আবার চেষ্টা করুন। / Could not use the reset link.",
        })
        ensureAdminRoute()
      })
  }, [])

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
    // Land back on the admin portal (not the public home page) so the
    // "set a new password" screen can take over. The URL must be listed in
    // Supabase → Authentication → URL Configuration, otherwise Supabase falls
    // back to the Site URL for the mail link.
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/${ADMIN_SLUG}`,
    })
    if (error) return { success: false, error: friendlyError(error.message) }
    return { success: true }
  }, [])

  // Recovery without email: the admin types the long recovery code (its bcrypt
  // hash lives in `public.app_secrets`) plus a new password, and the
  // SECURITY DEFINER RPC swaps the hash on auth.users. Used when the Supabase
  // reset mail never arrives.
  const resetWithRecoveryCode = useCallback(async (email: string, code: string, password: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail) return { success: false, error: "ইমেইল দিন। / Enter your email." }
    if (!code.trim()) return { success: false, error: "রিকভারি কোড দিন। / Enter the recovery code." }
    if (password.length < 8) {
      return { success: false, error: "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে। / Must be at least 8 characters." }
    }

    const { data, error } = await supabase.rpc("admin_reset_password", {
      p_email: cleanEmail,
      p_code: code.trim(),
      p_new_password: password,
    })
    if (error) return { success: false, error: friendlyError(error.message) }

    const result = (data ?? {}) as { ok?: boolean; error?: string }
    if (!result.ok) {
      const messages: Record<string, string> = {
        bad_code: "রিকভারি কোড ভুল। / Wrong recovery code.",
        too_many_attempts: "অনেকবার ভুল হয়েছে — ১ ঘণ্টা পরে আবার চেষ্টা করুন। / Too many attempts — try again in an hour.",
        not_found: "এই ইমেইলে কোনো অ্যাডমিন অ্যাকাউন্ট নেই। / No admin account with that email.",
        weak_password: "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে। / Must be at least 8 characters.",
      }
      return { success: false, error: messages[result.error ?? ""] ?? "পাসওয়ার্ড বদলানো যায়নি। / Could not change the password." }
    }
    return { success: true }
  }, [])

  const completeRecovery = useCallback(async (password: string): Promise<{ success: boolean; error?: string }> => {
    if (password.length < 8) {
      return { success: false, error: "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে। / Must be at least 8 characters." }
    }
    const { error } = await supabase.auth.updateUser({ password })
    if (error) return { success: false, error: friendlyError(error.message) }

    // The recovery session is only good for changing the password — end it and
    // send the admin back to the normal login form.
    try {
      await supabase.auth.signOut()
    } catch {
      /* ignore — the password is already changed */
    }
    sessionStorage.removeItem("rm_admin_2fa")
    sessionStorage.setItem(ADMIN_RECOVERY_DONE_KEY, "1")
    setUser(null)
    setRecovery({ active: false, error: "" })
    return { success: true }
  }, [])

  const cancelRecovery = useCallback(async () => {
    try {
      await supabase.auth.signOut()
    } catch {
      /* ignore */
    }
    setUser(null)
    setRecovery({ active: false, error: "" })
  }, [])

  return (
    <AuthContext.Provider
      value={{ user, loading, login, logout, changeCredentials, sendPasswordReset, recovery, completeRecovery, cancelRecovery, resetWithRecoveryCode }}
    >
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
