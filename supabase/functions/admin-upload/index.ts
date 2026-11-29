// admin-upload — media writes for the portfolio admin panel.
//
// Why this exists: `storage.objects` is owned by Supabase's storage superuser,
// so no INSERT/DELETE policy can be created from a migration and the anon
// client cannot upload or delete directly. This function runs with the
// service-role secret and enforces its own validation:
//   * bucket allowlist (images | pdfs | media)
//   * mime allowlist (png/jpeg/webp/gif/svg/avif/pdf)
//   * 5 MB per file cap
//
// KEY FORMAT (2026-11): the project's legacy JWT `service_role` key was
// disabled by Supabase, so the platform now exposes the current secret key
// (`sb_secret_…`) via SUPABASE_SECRET_KEYS. Supabase documents those keys as
// `apikey`-only, but the Storage gateway has been seen rejecting requests where
// `Authorization` is missing, so every operation is attempted twice: once with
// the SDK's `Authorization: Bearer <secret>` stripped and once with it kept.
//
// AUTH: `verify_jwt` is OFF, because the platform's JWT gate answers the CORS
// preflight with 401 and no CORS headers — the browser then reports a bare
// "Failed to fetch". The function therefore validates the caller itself: the
// signed-in admin's access token travels in the multipart `token` field (a
// multipart POST is a CORS "simple request", so no preflight is needed at all)
// and is checked against /auth/v1/user.
//
// POST multipart/form-data with `mode=upload` (default), `mode=list` or
// `mode=delete`.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2"

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

const BUCKETS = ["images", "pdfs", "media"]
const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED = /^(image\/(png|jpe?g|webp|gif|svg\+xml|avif)|application\/pdf)$/i

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } })

const cleanPath = (raw: string) =>
  raw
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/")

/** Current secret key if the platform exposes the new key set, else the legacy env. */
function resolveSecretKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS")
  if (raw) {
    try {
      const map = JSON.parse(raw) as Record<string, string>
      const first = map.default ?? Object.values(map)[0]
      if (typeof first === "string" && first.length > 0) return first
    } catch {
      /* fall through to the legacy variable */
    }
  }
  return Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
}

function makeClient(url: string, key: string, stripBearer: boolean) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: stripBearer
      ? {
          fetch: (input: RequestInfo | URL, init?: RequestInit) => {
            const headers = new Headers(init?.headers)
            if (headers.get("authorization") === `Bearer ${key}`) headers.delete("authorization")
            return fetch(input, { ...init, headers })
          },
        }
      : {},
  })
}

/** Validates the caller's access token; returns a Response to short-circuit on failure. */
async function authorize(req: Request, url: string, secret: string, form: FormData): Promise<Response | null> {
  const header = req.headers.get("authorization") ?? ""
  const fromHeader = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : ""
  const token = String(form.get("token") ?? "").trim() || fromHeader

  // Publishable/secret API keys are not user sessions.
  if (!token || token.startsWith("sb_")) return json({ error: "Unauthorized — sign in again" }, 401)

  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: secret, Authorization: `Bearer ${token}` },
    })
    if (!res.ok) return json({ error: "Unauthorized — sign in again" }, 401)
    const user = (await res.json()) as { id?: string; email?: string }
    if (!user?.id) return json({ error: "Unauthorized — sign in again" }, 401)

    const allowed = Deno.env.get("ADMIN_EMAIL")?.trim().toLowerCase()
    if (allowed && String(user.email ?? "").trim().toLowerCase() !== allowed) {
      return json({ error: "Forbidden" }, 403)
    }
    return null
  } catch {
    return json({ error: "Could not verify the session" }, 401)
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS })
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405)

  const url = Deno.env.get("SUPABASE_URL")
  const serviceKey = resolveSecretKey()
  if (!url || !serviceKey) return json({ error: "Server is not configured" }, 500)

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return json({ error: "Expected multipart/form-data" }, 400)
  }

  const denied = await authorize(req, url, serviceKey, form)
  if (denied) return denied

  const mode = String(form.get("mode") ?? "upload")
  const bucket = String(form.get("bucket") ?? "images")
  if (!BUCKETS.includes(bucket)) return json({ error: "Unknown bucket" }, 400)

  const clients = [makeClient(url, serviceKey, true), makeClient(url, serviceKey, false)]
  const errors: string[] = []

  if (mode === "list") {
    const folder = cleanPath(String(form.get("path") ?? ""))
    for (const client of clients) {
      const { data, error } = await client.storage.from(bucket).list(folder, {
        limit: 100,
        sortBy: { column: "created_at", order: "desc" },
      })
      if (!error) {
        const files = (data ?? [])
          .filter((item) => item.id)
          .map((item) => {
            const itemPath = folder ? `${folder}/${item.name}` : item.name
            return {
              id: item.id,
              name: item.name,
              path: itemPath,
              size: (item.metadata as Record<string, number> | null)?.size ?? 0,
              createdAt: item.created_at ?? new Date().toISOString(),
              url: client.storage.from(bucket).getPublicUrl(itemPath).data.publicUrl,
            }
          })
        return json({ files })
      }
      errors.push(error.message)
    }
    return json({ error: errors.join(" | ") || "List failed" }, 502)
  }

  if (mode === "delete") {
    const path = cleanPath(String(form.get("path") ?? ""))
    if (!path) return json({ error: "Invalid path" }, 400)
    for (const client of clients) {
      const { error } = await client.storage.from(bucket).remove([path])
      if (!error) return json({ ok: true, path })
      errors.push(error.message)
    }
    return json({ error: errors.join(" | ") || "Delete failed" }, 502)
  }

  const file = form.get("file")
  const path = cleanPath(String(form.get("path") ?? ""))

  if (!(file instanceof File)) return json({ error: "Missing file" }, 400)
  if (file.size === 0) return json({ error: "Empty file" }, 400)
  if (file.size > MAX_BYTES) return json({ error: "File larger than 5 MB" }, 413)
  if (!ALLOWED.test(file.type)) return json({ error: `Type not allowed: ${file.type}` }, 415)
  if (!path) return json({ error: "Invalid path" }, 400)

  for (const client of clients) {
    const { data, error } = await client.storage.from(bucket).upload(path, file, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: true,
    })
    if (!error && data) {
      return json({
        url: client.storage.from(bucket).getPublicUrl(data.path).data.publicUrl,
        path: data.path,
        bucket,
        size: file.size,
      })
    }
    errors.push(error?.message ?? "Upload failed")
  }

  return json({ error: errors.join(" | ") || "Upload failed" }, 502)
})
