// send-email — server-side Resend delivery for the portfolio.
//
// Why this exists: api.resend.com does not send CORS headers, so the browser
// used to route requests through public CORS proxies (corsproxy.io, allorigins,
// cors.sh) — those are now dead or paywalled, so every "email" silently failed.
// This function calls Resend from the server, where no proxy is needed.
//
// The Resend key is read from the admin settings row (`portfolio_content` →
// `emailSettings.resendApiKey`) or from the `RESEND_API_KEY` secret, so it never
// has to travel through the browser.
//
// Public on purpose (the contact form is public), therefore:
//   * per-IP rate limit via public.email_rate_check()
//   * every attempt is written to public.email_send_log (ok / Resend error)

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } })

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Current secret key if the platform exposes the new key set, else the legacy env. */
function resolveSecretKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS")
  if (raw) {
    try {
      const map = JSON.parse(raw) as Record<string, string>
      const first = map.default ?? Object.values(map)[0]
      if (typeof first === "string" && first.length > 0) return first
    } catch {
      /* fall through */
    }
  }
  return Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
}

function adminHeaders(key: string): Record<string, string> {
  // The new `sb_secret_…` keys are not JWTs: `apikey` only, never `Authorization`.
  return { apikey: key, "Content-Type": "application/json", Accept: "application/json" }
}

async function loadSettings(url: string, key: string): Promise<Record<string, any>> {
  try {
    const res = await fetch(
      `${url}/rest/v1/portfolio_content?select=key,value&key=in.(emailSettings,hireMe)`,
      { headers: adminHeaders(key) },
    )
    if (!res.ok) return {}
    const rows = (await res.json()) as Array<{ key: string; value: any }>
    const out: Record<string, any> = {}
    for (const row of rows) out[row.key] = row.value ?? {}
    return out
  } catch {
    return {}
  }
}

async function logAttempt(
  url: string,
  key: string,
  entry: { ip: string; recipients: string; subject: string; ok: boolean; error?: string | null },
) {
  try {
    await fetch(`${url}/rest/v1/email_send_log`, {
      method: "POST",
      headers: { ...adminHeaders(key), Prefer: "return=minimal" },
      body: JSON.stringify({
        ip: entry.ip,
        recipients: entry.recipients.slice(0, 400),
        subject: entry.subject.slice(0, 300),
        ok: entry.ok,
        error: entry.error ? entry.error.slice(0, 900) : null,
      }),
    })
  } catch {
    /* logging must never break delivery */
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS })
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405)

  const url = Deno.env.get("SUPABASE_URL")
  const secret = resolveSecretKey()
  if (!url || !secret) return json({ error: "Server is not configured" }, 500)

  // The browser posts JSON as `text/plain` so the request stays a CORS "simple
  // request" (no preflight — the platform's gateway is not involved).
  let body: any
  try {
    const raw = await req.text()
    body = raw ? JSON.parse(raw) : null
  } catch {
    return json({ error: "Expected a JSON body" }, 400)
  }
  if (!body || typeof body !== "object") return json({ error: "Expected a JSON body" }, 400)

  const to: string[] = (Array.isArray(body?.to) ? body.to : [body?.to])
    .map((v: unknown) => String(v ?? "").trim())
    .filter(Boolean)
  if (to.length === 0 || to.length > 5 || to.some((addr) => !EMAIL_RE.test(addr))) {
    return json({ error: "Invalid recipient" }, 400)
  }

  const subject = String(body?.subject ?? "").trim().slice(0, 300)
  const html = String(body?.html ?? "")
  if (!subject || !html) return json({ error: "Missing subject or html" }, 400)
  if (html.length > 200_000) return json({ error: "Message too large" }, 413)

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown"
  const recipients = to.join(", ")

  // Rate limit (fail-open: a broken limiter must not stop real mail).
  try {
    const gate = await fetch(`${url}/rest/v1/rpc/email_rate_check`, {
      method: "POST",
      headers: adminHeaders(secret),
      body: JSON.stringify({ p_ip: ip, p_max: 40 }),
    })
    if (gate.ok) {
      const allowed = await gate.json().catch(() => true)
      if (allowed === false) {
        await logAttempt(url, secret, { ip, recipients, subject, ok: false, error: "rate_limited" })
        return json({ error: "rate_limited" }, 429)
      }
    }
  } catch {
    /* continue */
  }

  const settings = await loadSettings(url, secret)
  const emailSettings = settings.emailSettings ?? {}
  const hireMe = settings.hireMe ?? {}

  const apiKey =
    Deno.env.get("RESEND_API_KEY") ||
    String(emailSettings.resendApiKey || hireMe.resendApiKey || "")
  if (!apiKey) {
    await logAttempt(url, secret, { ip, recipients, subject, ok: false, error: "no_resend_key" })
    return json({ error: "no_resend_key" }, 500)
  }

  const fromEmail = String(body?.from || emailSettings.fromEmail || "onboarding@resend.dev").trim()
  const fromName = String(emailSettings.fromName || "").trim()
  const from = fromName && fromEmail.includes("@") ? `${fromName} <${fromEmail}>` : fromEmail
  const replyTo = String(body?.reply_to || emailSettings.replyTo || "").trim() || null

  const payload: Record<string, unknown> = { from, to, subject, html }
  if (replyTo) payload.reply_to = replyTo

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const text = await res.text()

    if (!res.ok) {
      await logAttempt(url, secret, { ip, recipients, subject, ok: false, error: `${res.status} ${text}` })
      return json({ error: "resend_failed", status: res.status, detail: text.slice(0, 900) }, 502)
    }

    await logAttempt(url, secret, { ip, recipients, subject, ok: true })
    return json({ ok: true, id: (() => { try { return JSON.parse(text)?.id ?? null } catch { return null } })() })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    await logAttempt(url, secret, { ip, recipients, subject, ok: false, error: message })
    return json({ error: "network", detail: message }, 502)
  }
})
