// src/lib/supabase.ts
// Supabase client for the portfolio project.
//
// IMPORTANT — why the credentials are also hard-coded here:
// The site is deployed as a static bundle (Firebase Hosting / Vercel). If the
// machine that runs `npm run build` has no `.env`, `import.meta.env` is empty
// and the old code silently fell back to `https://placeholder.supabase.co`.
// Every admin edit was then written into thin air (and only logged to the
// browser console), which is exactly the "my changes disappear" bug.
// The URL and the public API key are public by design (they ship inside the JS
// bundle anyway) and RLS decides what an anonymous visitor may do, so baking
// them in as a fallback is safe and makes persistence work on every build/host.
//
// KEY FORMAT: this project uses Supabase's current API keys (`sb_publishable_…`),
// not the legacy `anon` JWT. The legacy JWT keys for this project are revoked —
// sending one returns `401 Invalid API key`, which is what made the admin login
// fail with "Invalid API key". The publishable key is not a JWT, so it must only
// ever travel in the `apikey` header (supabase-js ≥ 2.119 does this itself).

import { createClient, type SupabaseClient } from "@supabase/supabase-js"

const FALLBACK_SUPABASE_URL = "https://stlgoihugnrqofmnkkql.supabase.co"
const FALLBACK_SUPABASE_ANON_KEY = "sb_publishable_y64QhP7WCx-jE3Zn1ynntA_QnSbIc4A"

export const SUPABASE_URL: string =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || FALLBACK_SUPABASE_URL

export const SUPABASE_ANON_KEY: string =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || FALLBACK_SUPABASE_ANON_KEY

/** True when the build carried real env vars (otherwise the baked-in defaults are used). */
export const usingEnvCredentials = Boolean((import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim())

// ========================
// Client-side Supabase (public key — RLS protected)
// ========================
/**
 * supabase-js mirrors the client key into `Authorization: Bearer …` while there
 * is no session. That is right for the legacy JWT keys but wrong for the current
 * `sb_publishable_…` keys, which are opaque strings: they belong in `apikey`
 * only (some Supabase gateway routes answer "Invalid JWT" otherwise, because the
 * value is parsed as a JWT). Everything else — including the real session
 * access token after login — is left untouched.
 */
const keyAwareFetch: typeof fetch = (input, init) => {
  const headers = new Headers(init?.headers)
  if (headers.get("authorization") === `Bearer ${SUPABASE_ANON_KEY}`) {
    headers.delete("authorization")
  }
  return fetch(input, { ...init, headers })
}

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  global: { fetch: keyAwareFetch },
  auth: {
    // The admin session lives in localStorage (survives a browser restart) and
    // is refreshed automatically; public visitors never create a session.
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: "rm_admin_session",
  },
})

// ========================
// Storage
// ========================
// Direct `storage.from(...).upload()` calls need an INSERT policy on
// `storage.objects`, which cannot be created from a migration (that table is
// owned by Supabase's storage superuser). Uploads therefore go through the
// `admin-upload` Edge Function, which validates type/size and writes with the
// service-role key. If the function is unreachable we fall back to the direct
// upload (which works once `supabase/storage_policies.sql` has been applied).

// ========================
// Storage Utility Functions
// ========================
const BUCKET_IMAGES = "images"
const BUCKET_PDFS = "pdfs"

/** Hard limits enforced on the client *and* in the Edge Function. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
const ALLOWED_IMAGE = /^image\/(png|jpe?g|webp|gif|svg\+xml|avif)$/i
const ALLOWED_PDF = /^application\/pdf$/i

export interface StorageFile {
  id: string
  name: string
  url: string
  size: number
  bucket: string
  createdAt: string
}

function validate(file: File, kind: "image" | "pdf") {
  if (file.size === 0) throw new Error("ফাইলটি খালি (empty file)।")
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`ফাইল অনেক বড় (${(file.size / 1024 / 1024).toFixed(1)} MB)। সর্বোচ্চ ৫ MB।`)
  }
  const ok = kind === "image" ? ALLOWED_IMAGE.test(file.type) : ALLOWED_PDF.test(file.type)
  if (!ok) {
    throw new Error(kind === "image"
      ? "শুধু PNG, JPG, WEBP, GIF, SVG বা AVIF ছবি আপলোড করা যাবে।"
      : "শুধু PDF ফাইল আপলোড করা যাবে।")
  }
}

/**
 * Calls the `admin-upload` Edge Function (service role → bypasses the missing
 * storage.objects policy). The function's own error text is returned to the
 * caller so the UI can show the real reason instead of a generic hint.
 *
 * The function is deployed with `verify_jwt: true`, so it needs the signed-in
 * admin's access token in `Authorization`. The publishable key only goes in
 * `apikey` — it is not a JWT and must never be sent as a bearer token.
 */
interface UploadResult { ok: boolean; data?: any; error?: string }

async function callAdminUpload(fields: Record<string, string | Blob>): Promise<UploadResult> {
  const form = new FormData()
  Object.entries(fields).forEach(([k, v]) => form.append(k, v as any))

  // The session token goes in the multipart body (not a header) so the request
  // stays a CORS "simple request": no preflight, hence no chance of the
  // gateway answering that preflight with 401 + no CORS headers.
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (token) form.append("token", token)
  } catch {
    /* no session — the function answers 401 and we fall back below */
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 25000)
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/admin-upload`, {
      method: "POST",
      body: form,
      signal: controller.signal,
    })
    const parsed = await res.json().catch(() => null)
    if (!res.ok) {
      const reason = (parsed && (parsed.error || parsed.message)) || `HTTP ${res.status}`
      console.warn("[Storage] admin-upload returned", res.status, reason)
      return { ok: false, error: reason }
    }
    return { ok: true, data: parsed }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "network error" }
  } finally {
    clearTimeout(timer)
  }
}

async function uploadViaEdgeFunction(file: File, bucket: string, path: string) {
  const result = await callAdminUpload({ mode: "upload", file, bucket, path })
  if (!result.ok) return { url: "", path, error: result.error }
  const data = result.data ?? {}
  if (!data.url) return { url: "", path, error: "Edge function returned no URL" }
  return { url: data.url as string, path: (data.path as string) || path, error: undefined }
}

async function uploadFile(file: File, bucket: string, path: string, upsert = false): Promise<{ url: string; path: string }> {
  const viaFn = await uploadViaEdgeFunction(file, bucket, path)
  if (viaFn.url) return { url: viaFn.url, path: viaFn.path }

  const { data, error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    upsert,
    contentType: file.type || undefined,
  })
  if (error) {
    throw new Error(
      `আপলোড ব্যর্থ: ${viaFn.error || error.message}. ` +
      `(স্টোরেজ আপলোড সার্ভিস সাড়া দিচ্ছে না — এডমিনকে জানান।)`
    )
  }
  const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(data.path)
  return { url: urlData.publicUrl, path: data.path }
}

function safeExt(name: string) {
  const ext = (name.split(".").pop() || "").toLowerCase()
  return /^[a-z0-9]{1,5}$/.test(ext) ? ext : "bin"
}

/**
 * ছবি Supabase Storage এ upload করো
 * @param file - File object
 * @param folder - ফোল্ডার নাম (যেমন "projects", "testimonials")
 */
export async function uploadImage(file: File, folder: string = "general"): Promise<StorageFile> {
  validate(file, "image")
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt(file.name)}`
  const { url } = await uploadFile(file, BUCKET_IMAGES, path)

  return {
    id: path,
    name: file.name,
    url,
    size: file.size,
    bucket: BUCKET_IMAGES,
    createdAt: new Date().toISOString(),
  }
}

/**
 * PDF Supabase Storage এ upload করো (CV)
 */
export async function uploadPdf(file: File): Promise<StorageFile> {
  validate(file, "pdf")
  const path = `cv/${Date.now()}-${safeExt(file.name) === "pdf" ? "cv" : safeExt(file.name)}.pdf`
  const { url } = await uploadFile(file, BUCKET_PDFS, path, true)

  return {
    id: path,
    name: file.name,
    url,
    size: file.size,
    bucket: BUCKET_PDFS,
    createdAt: new Date().toISOString(),
  }
}

/**
 * Storage থেকে file মুছে ফেলো
 */
export async function deleteFile(bucket: string, path: string): Promise<void> {
  const viaFn = await callAdminUpload({ mode: "delete", bucket, path })
  if (viaFn.ok) return
  const { error } = await supabase.storage.from(bucket).remove([path])
  if (error) throw new Error(`ফাইল ডিলিট ব্যর্থ: ${error.message}`)
}

/**
 * Bucket এর সব ফাইলের লিস্ট পাও
 */
export async function listFiles(bucket: string, folder: string = ""): Promise<StorageFile[]> {
  // The Edge Function can list even when storage.objects has no SELECT policy.
  const viaFn = await callAdminUpload({ mode: "list", bucket, path: folder })
  if (viaFn.ok && Array.isArray(viaFn.data?.files)) {
    return (viaFn.data.files as any[]).map((f) => ({
      id: f.id || f.path,
      name: f.name,
      url: f.url,
      size: f.size || 0,
      bucket,
      createdAt: f.createdAt || new Date().toISOString(),
    }))
  }

  const { data, error } = await supabase.storage.from(bucket).list(folder, {
    limit: 100,
    sortBy: { column: "created_at", order: "desc" },
  })

  if (error || !data) return []

  return data
    .filter((item) => item.id)
    .map((item) => {
      const { data: urlData } = supabase.storage
        .from(bucket)
        .getPublicUrl(folder ? `${folder}/${item.name}` : item.name)
      return {
        id: item.id || Math.random().toString(36).slice(2),
        name: item.name,
        url: urlData.publicUrl,
        size: item.metadata?.size || 0,
        bucket,
        createdAt: item.created_at || new Date().toISOString(),
      }
    })
}
