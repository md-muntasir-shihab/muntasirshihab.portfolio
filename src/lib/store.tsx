import { createContext, useContext, useState, useEffect, useMemo, ReactNode, useCallback } from "react"
import {
  profile as defProfile, experience as defExp, skills as defSkills,
  projects as defProjects, testimonials as defTesti, recommendations as defRecs,
  blogPosts as defBlog, services as defServices, sectionVisibility as defVis,
  tools as defTools, hireMe as defHireMe, education as defEdu, achievements as defAchieve,
  pageBackgroundMap as defBgMap
} from "./data"
import { supabase } from "./supabase"
import { EMAIL_TEMPLATES } from "./email"
import type { BGType } from "../components/backgrounds"

// ---------- Types ----------
export interface ContactMessage {
  id: string; contactId?: string; subject?: string; name: string; email: string; phone: string; message: string; date: string; read: boolean; replied?: boolean;
}

export interface Contact {
  id: string; name: string; email: string; phone: string; company: string; source: string; tags: string[]; notes: string; isStarred: boolean; lastContact: string;
}

export interface EmailTemplate {
  id: string; name: string; slug: string; subject: string; bodyHtml: string; bodyText: string; variables: string[]; category: string; isActive: boolean; isDefault: boolean; designJson?: string;
}

export interface EmailLog {
  id: string;
  templateId?: string;
  contactId?: string;
  toEmail: string;
  subject: string;
  status: string;
  sentAt: string;
  type: string;
  messageBody?: string;
  recipientName?: string;
  senderPhone?: string;
  visitorMessage?: string;
  cvIp?: string;
  cvCountry?: string;
}

export interface FollowUp {
  id: string; contactId: string; subject: string; bodyHtml: string; scheduledAt: string; status: string; note: string;
}

export interface EmailSettings {
  resendApiKey: string; fromName: string; fromEmail: string; replyTo: string; adminEmail: string; sendAutoReply: boolean; sendAdminNotify: boolean; sendCvNotify: boolean; sendVisitorNotify: boolean; footerText: string; signatureHtml: string;
}

interface StoreShape {
  profile: typeof defProfile & { customLogo?: string; favicon?: string }
  experience: typeof defExp
  skills: typeof defSkills
  projects: typeof defProjects
  testimonials: typeof defTesti
  recommendations: typeof defRecs
  blogPosts: typeof defBlog
  services: typeof defServices
  tools: typeof defTools
  hireMe: typeof defHireMe
  education: typeof defEdu
  achievements: typeof defAchieve
  visibility: typeof defVis
  pageBackgroundMap: Record<string, BGType>
  messages: ContactMessage[]
  contacts: Contact[]
  emailTemplates: EmailTemplate[]
  emailLogs: EmailLog[]
  followUps: FollowUp[]
  emailSettings: EmailSettings
  cvCount: number
  admin_2fa: { enabled: boolean; encryptedSecret: string }
}


interface StoreCtxType extends StoreShape {
  loading: boolean
  /** "saved" = written to Supabase, "local" = only localStorage (retried later) */
  syncState: SaveState
  lastSavedAt: number | null
  setVisibility: (k: keyof typeof defVis, v: boolean) => Promise<void>
  addMessage: (m: Omit<ContactMessage, "id" | "date" | "read">) => Promise<{ ok: boolean }>
  markRead: (id: string) => Promise<void>
  deleteMessage: (id: string) => Promise<void>
  incCv: () => Promise<number>
  updateProfile: (patch: Partial<typeof defProfile & { customLogo?: string; favicon?: string }>) => Promise<void>
  updateExperience: (val: typeof defExp) => Promise<void>
  updateEducation: (val: typeof defEdu) => Promise<void>
  updateSkills: (val: typeof defSkills) => Promise<void>
  updateProjects: (val: typeof defProjects) => Promise<void>
  updateTestimonials: (val: typeof defTesti) => Promise<void>
  updateRecommendations: (val: typeof defRecs) => Promise<void>
  updateBlogPosts: (val: typeof defBlog) => Promise<void>
  updateServices: (val: typeof defServices) => Promise<void>
  updateTools: (val: typeof defTools) => Promise<void>
  updateHireMe: (val: typeof defHireMe) => Promise<void>
  updateAchievements: (val: typeof defAchieve) => Promise<void>
  updatePageBackgroundMap: (val: Record<string, BGType>) => Promise<void>
  updateAdmin2FA: (val: { enabled: boolean; encryptedSecret: string }) => Promise<void>
  
  // Email CRM updates
  updateContacts: (val: Contact[]) => Promise<void>
  updateEmailTemplates: (val: EmailTemplate[]) => Promise<void>
  updateEmailLogs: (val: EmailLog[]) => Promise<void>
  updateFollowUps: (val: FollowUp[]) => Promise<void>
  updateEmailSettings: (val: EmailSettings) => Promise<void>
  updateMessages: (msgs: ContactMessage[]) => Promise<void>

  resetAll: () => Promise<void>
}


// ============================================================
// Persistence layer
// ------------------------------------------------------------
// Every admin edit is written twice:
//   1. to localStorage ("rm_content_v1")  — synchronous, never fails, so the
//      change survives a reload even if the network/database is down;
//   2. to Supabase via the SECURITY DEFINER RPC `upsert_portfolio_content`.
// On load we read both and keep the newest value per key, which means a write
// that reached only localStorage still wins over an older database row.
// ============================================================

const MIRROR_KEY = "rm_content_v1"
type MirrorEntry = { v: unknown; t: number }
type Mirror = Record<string, MirrorEntry>

export type SaveState = "idle" | "saving" | "saved" | "local"

let reportSync: ((state: SaveState) => void) | null = null

function readMirror(): Mirror {
  try {
    const raw = localStorage.getItem(MIRROR_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === "object" ? (parsed as Mirror) : {}
  } catch {
    return {}
  }
}

function writeMirror(key: string, value: unknown) {
  try {
    const mirror = readMirror()
    mirror[key] = { v: value, t: Date.now() }
    localStorage.setItem(MIRROR_KEY, JSON.stringify(mirror))
  } catch (err) {
    console.warn("[Store] localStorage mirror failed (quota?):", err)
  }
}

async function saveToDb(key: string, value: any): Promise<boolean> {
  // 1) local first — this cannot fail and is what keeps the UI honest
  writeMirror(key, value)

  // 2) remote
  reportSync?.("saving")
  try {
    const { error } = await supabase.rpc("upsert_portfolio_content", {
      p_key: key,
      p_value: value,
    })
    if (error) throw error
    reportSync?.("saved")
    return true
  } catch (err) {
    console.error(`[Store] Could not save "${key}" to Supabase — kept a local copy:`, err)
    reportSync?.("local")
    return false
  }
}

/** Retry any key that is newer locally than in the database. */
async function pushUnsyncedKeys() {
  const mirror = readMirror()
  const keys = Object.keys(mirror)
  if (!keys.length) return
  try {
    const { data } = await supabase.from("portfolio_content").select("key, updated_at")
    const dbTs = new Map<string, number>()
    ;(data || []).forEach((row: any) => dbTs.set(row.key, Date.parse(row.updated_at || "") || 0))
    for (const key of keys) {
      const local = mirror[key]
      if (!local) continue
      if (local.t > (dbTs.get(key) || 0)) {
        const { error } = await supabase.rpc("upsert_portfolio_content", { p_key: key, p_value: local.v })
        if (!error) writeMirror(key, local.v)
      }
    }
  } catch (err) {
    console.warn("[Store] Backfill of unsynced keys skipped:", err)
  }
}

function getDefaultTemplates() {
  return EMAIL_TEMPLATES.map(tpl => ({
    id: tpl.id,
    name: tpl.name,
    slug: tpl.id,
    subject: tpl.subject,
    bodyHtml: tpl.body,
    bodyText: tpl.body.replace(/<[^>]*>/g, ""),
    variables: ["name", "email", "message", "phone", "date"],
    category: tpl.id === "auto_reply" || tpl.id === "admin_notify" ? "System" : "Marketing",
    isActive: true,
    isDefault: true
  }))
}

const StoreCtx = createContext<StoreCtxType | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [syncState, setSyncState] = useState<SaveState>("idle")
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null)
  const [state, setState] = useState<StoreShape>(() => ({
    profile: defProfile,
    experience: defExp,
    skills: defSkills,
    projects: defProjects,
    testimonials: defTesti,
    recommendations: defRecs,
    blogPosts: defBlog,
    services: defServices,
    tools: defTools,
    hireMe: defHireMe,
    education: defEdu,
    achievements: defAchieve,
    visibility: defVis,
    pageBackgroundMap: defBgMap as Record<string, BGType>,
    messages: [],
    contacts: [],
    emailTemplates: getDefaultTemplates(),
    emailLogs: [],
    followUps: [],
    emailSettings: { resendApiKey: "", fromName: "", fromEmail: "", replyTo: "", adminEmail: "", sendAutoReply: true, sendAdminNotify: true, sendCvNotify: true, sendVisitorNotify: false, footerText: "", signatureHtml: "" },
    cvCount: 0,
    admin_2fa: { enabled: false, encryptedSecret: "" },
  }))


  // Persistence status is reported by the module-level `saveToDb` helper.
  useEffect(() => {
    reportSync = (state) => {
      setSyncState(state)
      if (state === "saved") setLastSavedAt(Date.now())
    }
    return () => { reportSync = null }
  }, [])

  // Safety net: never leave the app on a loading spinner forever.
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 10000)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    async function loadData() {
      // PERF: both queries used to run one after another. Run them in parallel
      // and give up after 10s so a slow/unreachable Supabase never blocks the UI.
      const withTimeout = <T,>(p: PromiseLike<T>): Promise<T> =>
        Promise.race([
          Promise.resolve(p),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Supabase request timed out")), 10000)),
        ])

      // Merge strategy (see the persistence notes above): start from the DB,
      // then let any *newer* local copy win. If the DB is unreachable the local
      // copy is the only source, so nothing the admin typed is ever dropped.
      const mirror = readMirror()
      const dbRows: Record<string, { v: any; t: number }> = {}
      let cvDownloadsCount: number | null = null
      let dbReachable = false

      try {
        const [contentResult, cvResult] = await withTimeout(Promise.all([
          supabase.from("portfolio_content").select("key, value, updated_at"),
          supabase.from("cv_downloads").select("*", { count: "exact", head: true }),
        ]))

        if (!contentResult.error) {
          dbReachable = true
          ;(contentResult.data || []).forEach((row: any) => {
            dbRows[row.key] = { v: row.value, t: Date.parse(row.updated_at || "") || 0 }
          })
        } else {
          console.warn("[Store] portfolio_content read failed:", contentResult.error)
        }

        if (!cvResult.error) cvDownloadsCount = cvResult.count ?? null
      } catch (err) {
        console.warn("[Store] Supabase unreachable, using the local copy:", err)
      }

      const merged: Record<string, any> = {}
      const keys = new Set([...Object.keys(dbRows), ...Object.keys(mirror)])
      keys.forEach((key) => {
        const db = dbRows[key]
        const local = mirror[key]
        if (db && local) merged[key] = local.t > db.t ? local.v : db.v
        else if (db) merged[key] = db.v
        else if (local) merged[key] = local.v
      })

      setState((prev) => {
        const dbState = merged as Partial<StoreShape>
        let mergedProfile = prev.profile
        if (dbState.profile) {
          mergedProfile = {
            ...prev.profile,
            ...dbState.profile,
            name: { ...prev.profile.name, ...(dbState.profile.name || {}) },
            title: { ...prev.profile.title, ...(dbState.profile.title || {}) },
            bioShort: { ...prev.profile.bioShort, ...(dbState.profile.bioShort || {}) },
            bioLong: { ...prev.profile.bioLong, ...(dbState.profile.bioLong || {}) },
            location: { ...prev.profile.location, ...(dbState.profile.location || {}) },
            personalDetails: { ...prev.profile.personalDetails, ...(dbState.profile.personalDetails || {}) },
          }
        }
        return {
          ...prev,
          profile: mergedProfile,
          experience: dbState.experience || prev.experience,
          education: dbState.education || prev.education,
          skills: dbState.skills || prev.skills,
          projects: dbState.projects || prev.projects,
          testimonials: dbState.testimonials || prev.testimonials,
          recommendations: dbState.recommendations || prev.recommendations,
          blogPosts: dbState.blogPosts || prev.blogPosts,
          services: dbState.services || prev.services,
          tools: dbState.tools || prev.tools,
          hireMe: dbState.hireMe || prev.hireMe,
          achievements: dbState.achievements || prev.achievements,
          visibility: dbState.visibility ? { ...prev.visibility, ...dbState.visibility } : prev.visibility,
          pageBackgroundMap: dbState.pageBackgroundMap ? { ...prev.pageBackgroundMap, ...dbState.pageBackgroundMap } : prev.pageBackgroundMap,
          messages: dbState.messages || [],
          contacts: dbState.contacts || [],
          emailTemplates: (dbState.emailTemplates && dbState.emailTemplates.length > 0) ? dbState.emailTemplates : getDefaultTemplates(),
          emailLogs: dbState.emailLogs || [],
          followUps: dbState.followUps || [],
          emailSettings: dbState.emailSettings || prev.emailSettings,
          cvCount: cvDownloadsCount !== null ? cvDownloadsCount : prev.cvCount,
          admin_2fa: dbState.admin_2fa || prev.admin_2fa,
        }
      })

      if (dbReachable) {
        // Push anything that only made it into localStorage (offline edits,
        // failed saves from an earlier session).
        void pushUnsyncedKeys().then(() => reportSync?.("saved"))
      } else {
        reportSync?.("local")
      }
      setLoading(false)
    }
    loadData()
  }, [])

  const setVisibility = useCallback(async (k: keyof typeof defVis, v: boolean) => {
    const nextVis = { ...state.visibility, [k]: v };
    await saveToDb("visibility", nextVis);
    setState(s => ({ ...s, visibility: nextVis }));
  }, [state.visibility])

  const addMessage = useCallback(async (m: Omit<ContactMessage, "id" | "date" | "read">): Promise<{ ok: boolean }> => {
    const msg: ContactMessage = {
      ...m,
      id: Math.random().toString(36).slice(2),
      date: new Date().toISOString(),
      read: false,
    }
    // BUGFIX: this used to only touch React state, so every message submitted
    // through the contact form disappeared on reload.
    let next: ContactMessage[] = []
    setState(s => {
      next = [msg, ...s.messages]
      return { ...s, messages: next }
    })
    writeMirror("messages", next)

    // Visitors are anonymous, so they cannot use the admin-only
    // `upsert_portfolio_content`. `append_portfolio_message` is append-only and
    // validates the payload server-side.
    reportSync?.("saving")
    try {
      const { error } = await supabase.rpc("append_portfolio_message", { p_message: msg })
      if (error) throw error
      reportSync?.("saved")
      return { ok: true }
    } catch (err) {
      console.error("[Store] Could not deliver the message to Supabase:", err)
      reportSync?.("local")
      return { ok: false }
    }
  }, [])

  const markRead = useCallback(async (id: string) => {
    let next: ContactMessage[] = []
    setState(s => {
      next = s.messages.map(m => m.id === id ? { ...m, read: true } : m)
      return { ...s, messages: next }
    })
    await new Promise(r => setTimeout(r, 0))
    await saveToDb("messages", next)
  }, [])

  const deleteMessage = useCallback(async (id: string) => {
    let next: ContactMessage[] = []
    setState(s => {
      next = s.messages.filter(m => m.id !== id)
      return { ...s, messages: next }
    })
    await new Promise(r => setTimeout(r, 0))
    await saveToDb("messages", next)
  }, [])

  const incCv = useCallback(async () => {
    let next = state.cvCount + 1
    try {
      const { incrementCvDownload } = await import("./upstash")
      const count = await incrementCvDownload()
      if (count > 0) next = count
    } catch (e) {
      console.warn("Failed to increment CV count in Redis:", e)
    }
    setState(s => ({ ...s, cvCount: next }))
    return next
  }, [state.cvCount])

  const updateProfile = useCallback(async (patch: Partial<typeof defProfile & { customLogo?: string; favicon?: string }>) => {
    const nextProfile = { ...state.profile, ...patch };
    await saveToDb("profile", nextProfile);
    setState(s => ({ ...s, profile: nextProfile }));
  }, [state.profile])

  const updateExperience = useCallback(async (val: typeof defExp) => {
    await saveToDb("experience", val);
    setState(s => ({ ...s, experience: val }));
  }, [])

  const updateEducation = useCallback(async (val: typeof defEdu) => {
    await saveToDb("education", val);
    setState(s => ({ ...s, education: val }));
  }, [])

  const updateSkills = useCallback(async (val: typeof defSkills) => {
    await saveToDb("skills", val);
    setState(s => ({ ...s, skills: val }));
  }, [])

  const updateProjects = useCallback(async (val: typeof defProjects) => {
    await saveToDb("projects", val);
    setState(s => ({ ...s, projects: val }));
  }, [])

  const updateTestimonials = useCallback(async (val: typeof defTesti) => {
    await saveToDb("testimonials", val);
    setState(s => ({ ...s, testimonials: val }));
  }, [])

  const updateRecommendations = useCallback(async (val: typeof defRecs) => {
    await saveToDb("recommendations", val);
    setState(s => ({ ...s, recommendations: val }));
  }, [])

  const updateBlogPosts = useCallback(async (val: typeof defBlog) => {
    await saveToDb("blogPosts", val);
    setState(s => ({ ...s, blogPosts: val }));
  }, [])

  const updateServices = useCallback(async (val: typeof defServices) => {
    await saveToDb("services", val);
    setState(s => ({ ...s, services: val }));
  }, [])

  const updateTools = useCallback(async (val: typeof defTools) => {
    await saveToDb("tools", val);
    setState(s => ({ ...s, tools: val }));
  }, [])

  const updateHireMe = useCallback(async (val: typeof defHireMe) => {
    await saveToDb("hireMe", val);
    setState(s => ({ ...s, hireMe: val }));
  }, [])

  const updateAchievements = useCallback(async (val: typeof defAchieve) => {
    await saveToDb("achievements", val);
    setState(s => ({ ...s, achievements: val }));
  }, [])

  const updatePageBackgroundMap = useCallback(async (val: Record<string, BGType>) => {
    await saveToDb("pageBackgroundMap", val);
    setState(s => ({ ...s, pageBackgroundMap: val }));
  }, [])

  const updateMessages = useCallback(async (msgs: ContactMessage[]) => {
    setState(s => ({ ...s, messages: msgs }))
    await saveToDb("messages", msgs)
  }, [])

  const updateContacts = useCallback(async (val: Contact[]) => {
    await saveToDb("contacts", val);
    setState(s => ({ ...s, contacts: val }));
  }, [])
  const updateEmailTemplates = useCallback(async (val: EmailTemplate[]) => {
    await saveToDb("emailTemplates", val);
    setState(s => ({ ...s, emailTemplates: val }));
  }, [])
  const updateEmailLogs = useCallback(async (val: EmailLog[]) => {
    await saveToDb("emailLogs", val);
    setState(s => ({ ...s, emailLogs: val }));
  }, [])
  const updateFollowUps = useCallback(async (val: FollowUp[]) => {
    await saveToDb("followUps", val);
    setState(s => ({ ...s, followUps: val }));
  }, [])
  const updateEmailSettings = useCallback(async (val: EmailSettings) => {
    await saveToDb("emailSettings", val);
    setState(s => ({ ...s, emailSettings: val }));
  }, [])

  const resetAll = useCallback(async () => {
    try {
      const { error } = await supabase.rpc('reset_portfolio_content')
      if (error) console.warn('[Store] resetAll RPC failed:', error.message)
    } catch (err) {
      console.warn('[Store] resetAll failed:', err)
    }
    // Drop the local mirror too, otherwise the (newer) local copy would win the
    // next time the app boots and the reset would look like it did nothing.
    try { localStorage.removeItem(MIRROR_KEY) } catch { /* ignore */ }
    setState({
      profile: defProfile,
      experience: defExp,
      skills: defSkills,
      projects: defProjects,
      testimonials: defTesti,
      recommendations: defRecs,
      blogPosts: defBlog,
      services: defServices,
      tools: defTools,
      hireMe: defHireMe,
      education: defEdu,
      achievements: defAchieve,
      visibility: defVis,
      pageBackgroundMap: defBgMap as Record<string, BGType>,
      messages: [],
      contacts: [],
      emailTemplates: getDefaultTemplates(),
      emailLogs: [],
      followUps: [],
      emailSettings: { resendApiKey: "", fromName: "", fromEmail: "", replyTo: "", adminEmail: "", sendAutoReply: true, sendAdminNotify: true, sendCvNotify: true, sendVisitorNotify: false, footerText: "", signatureHtml: "" },
      cvCount: 0,
      admin_2fa: { enabled: false, encryptedSecret: "" },
    })
  }, [])

  // PERF: keep the context value stable so the ~1,700-line tree below does not
  // re-render on every parent render — only when the data or a callback changes.
  const updateAdmin2FA = useCallback(async (val: { enabled: boolean; encryptedSecret: string }) => {
    await saveToDb("admin_2fa", val);
    setState(s => ({ ...s, admin_2fa: val }));
  }, [])

  const ctxValue = useMemo(() => ({
      ...state,
      loading,
      syncState,
      lastSavedAt,
      setVisibility,
      addMessage,
      markRead,
      deleteMessage,
      incCv,
      updateProfile,
      updateExperience,
      updateEducation,
      updateSkills,
      updateProjects,
      updateTestimonials,
      updateRecommendations,
      updateBlogPosts,
      updateServices,
      updateTools,
      updateHireMe,
      updateAchievements,
      updatePageBackgroundMap,
      updateMessages,
      updateContacts,
      updateEmailTemplates,
      updateEmailLogs,
      updateFollowUps,
      updateEmailSettings,
      updateAdmin2FA,
      resetAll
  }), [state, loading, syncState, lastSavedAt, setVisibility, addMessage, markRead, deleteMessage, incCv, updateProfile, updateExperience, updateEducation, updateSkills, updateProjects, updateTestimonials, updateRecommendations, updateBlogPosts, updateServices, updateTools, updateHireMe, updateAchievements, updatePageBackgroundMap, updateMessages, updateContacts, updateEmailTemplates, updateEmailLogs, updateFollowUps, updateEmailSettings, updateAdmin2FA, resetAll ])

  return (
    <StoreCtx.Provider value={ctxValue}>
      {children}
    </StoreCtx.Provider>
  )
}


export function useStore() {
  const ctx = useContext(StoreCtx)
  if (!ctx) throw new Error("useStore must be used inside StoreProvider")
  return ctx
}

// ---------- Security helpers ----------
// Login itself is handled by Supabase Auth (see hooks/useAuth.tsx). What is
// left here is the brute-force rate limit and the passphrase used to encrypt
// the 2FA secret in the browser. The old demo password is gone: no credential
// is baked into the bundle any more.
const SEC_KEY = "rm_admin_security_v1"
interface SecState { fails: number; lockedUntil: number }
function loadSec(): SecState {
  try { return JSON.parse(localStorage.getItem(SEC_KEY) || "") } catch { return { fails: 0, lockedUntil: 0 } }
}
function saveSec(s: SecState) { localStorage.setItem(SEC_KEY, JSON.stringify(s)) }

/** Passphrase for the (client-side only) TOTP secret. Not a login secret. */
export const ADMIN_2FA_PASSPHRASE = "rm-admin-2fa-2026"

export const adminSecurity = {
  /** Last known admin email, used for display only. */
  get EMAIL() { return localStorage.getItem("rm_admin_email") || "" },
  set EMAIL(v: string) { try { localStorage.setItem("rm_admin_email", v) } catch { /* ignore */ } },
  getState: loadSec,
  isLocked() { const s = loadSec(); return s.lockedUntil > Date.now() },
  lockRemainingMin() { const s = loadSec(); return Math.max(0, Math.ceil((s.lockedUntil - Date.now()) / 60000)) },
  registerFail() {
    const s = loadSec(); s.fails += 1
    if (s.fails >= 5) { s.lockedUntil = Date.now() + 10 * 60 * 1000; s.fails = 0 }
    saveSec(s); return s
  },
  reset() { saveSec({ fails: 0, lockedUntil: 0 }) },
  failsLeft() { const s = loadSec(); return Math.max(0, 5 - s.fails) },
}

export function sanitize(input: string): string {
  return input
    .replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/javascript:/gi, "").replace(/on\w+=/gi, "")
    .trim()
}
