// admin-media — storage writes for the portfolio admin panel.
//
// Replaces the old `admin-upload` slug: every deploy to that function ended in
// `BOOT_ERROR` ("Function failed to start") no matter what body it received, so
// the same code was published under a fresh slug. It also has no imports — it
// talks to the Storage REST API with plain fetch — so the bundle step cannot
// break it.
//
// Why this exists: `storage.objects` is owned by Supabase's storage superuser,
// so no INSERT/DELETE policy can be created from a migration and the client
// cannot upload or delete directly. This function runs with the service-role
// secret and enforces its own validation:
//   * bucket allowlist (images | pdfs | media)
//   * mime allowlist (png/jpeg/webp/gif/svg/avif/pdf)
//   * 5 MB per file cap
//
// NO `esm.sh` import on purpose: the bundled @supabase/supabase-js import made
// the function fail to boot (`BOOT_ERROR`), which the browser only saw as a
// bare "Failed to fetch". Everything below talks to the Storage REST API with
// plain `fetch`.
//
// AUTH: `verify_jwt` is OFF, because the platform's JWT gate answers the CORS
// preflight with 401 and no CORS headers. The signed-in admin's access token
// travels in the multipart `token` field (a multipart POST is a CORS "simple
// request", so no preflight is needed) and is checked against /auth/v1/user.
//
// POST multipart/form-data with `mode=upload` (default), `mode=list` or
// `mode=delete`.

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

/**
 * The new `sb_secret_…` keys are documented as `apikey`-only, but the Storage
 * gateway has historically demanded a bearer token — send both and let the
 * caller retry with the other variant when it fails.
 */
function authVariants(secret: string): Array<Record<string, string>> {
  return [
    { apikey: secret, Authorization: `Bearer ${secret}` },
    { apikey: secret },
  ]
}

const publicUrl = (url: string, bucket: string, path: string) =>
  `${url}/storage/v1/object/public/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`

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
  const secret = resolveSecretKey()
  if (!url || !secret) return json({ error: "Server is not configured" }, 500)

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return json({ error: "Expected multipart/form-data" }, 400)
  }

  const denied = await authorize(req, url, secret, form)
  if (denied) return denied

  const mode = String(form.get("mode") ?? "upload")
  const bucket = String(form.get("bucket") ?? "images")
  if (!BUCKETS.includes(bucket)) return json({ error: "Unknown bucket" }, 400)

  const errors: string[] = []
  const variants = authVariants(secret)

  if (mode === "list") {
    const folder = cleanPath(String(form.get("path") ?? ""))
    for (const auth of variants) {
      const res = await fetch(`${url}/storage/v1/object/list/${bucket}`, {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({
          prefix: folder,
          limit: 100,
          offset: 0,
          sortBy: { column: "created_at", order: "desc" },
        }),
      })
      if (!res.ok) {
        errors.push(`list ${res.status} ${await res.text().catch(() => "")}`)
        continue
      }
      const rows = (await res.json().catch(() => [])) as Array<Record<string, any>>
      const files = (Array.isArray(rows) ? rows : [])
        .filter((item) => item?.name)
        .map((item) => {
          const itemPath = folder ? `${folder}/${item.name}` : item.name
          return {
            id: item.id ?? itemPath,
            name: item.name,
            path: itemPath,
            size: Number(item?.metadata?.size ?? 0),
            createdAt: item.created_at ?? new Date().toISOString(),
            url: publicUrl(url, bucket, itemPath),
          }
        })
      return json({ files })
    }
    return json({ error: errors.join(" | ") || "List failed" }, 502)
  }

  if (mode === "delete") {
    const path = cleanPath(String(form.get("path") ?? ""))
    if (!path) return json({ error: "Invalid path" }, 400)
    for (const auth of variants) {
      const res = await fetch(`${url}/storage/v1/object/${bucket}`, {
        method: "DELETE",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: [path] }),
      })
      if (res.ok) return json({ ok: true, path })
      errors.push(`delete ${res.status} ${await res.text().catch(() => "")}`)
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

  const bytes = new Uint8Array(await file.arrayBuffer())
  const encoded = path.split("/").map(encodeURIComponent).join("/")

  for (const auth of variants) {
    const res = await fetch(`${url}/storage/v1/object/${bucket}/${encoded}`, {
      method: "POST",
      headers: {
        ...auth,
        "content-type": file.type,
        "cache-control": "max-age=3600",
        "x-upsert": "true",
      },
      body: bytes,
    })
    if (res.ok) {
      return json({ url: publicUrl(url, bucket, path), path, bucket, size: file.size })
    }
    errors.push(`upload ${res.status} ${await res.text().catch(() => "")}`)
  }

  return json({ error: errors.join(" | ") || "Upload failed" }, 502)
})
