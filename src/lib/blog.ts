// src/lib/blog.ts
// One place that decides where a blog post belongs on the page.
//
// A post carries an ISO `publishedAt` timestamp. Everything else derives from
// it: the order on /blog, the order of the homepage block, the "Latest" lead
// story, and whether the post is live yet. Setting a future timestamp therefore
// schedules the post — it appears on its own the moment that time passes,
// with no manual sorting or re-deploying.

import type { BlogPost } from "./data"

/** Milliseconds for a post; falls back to the legacy `date` field. */
export function postTime(post: BlogPost): number {
  const iso = post.publishedAt || post.date
  if (!iso) return 0
  const t = Date.parse(iso.length <= 10 ? `${iso}T00:00:00` : iso)
  return Number.isNaN(t) ? 0 : t
}

/** Newest first. Stable, so equal timestamps keep the order they were saved in. */
export function sortPosts(posts: BlogPost[]): BlogPost[] {
  return posts
    .map((post, index) => ({ post, index, time: postTime(post) }))
    .sort((a, b) => (b.time - a.time) || (a.index - b.index))
    .map((entry) => entry.post)
}

/** Live = not a draft and its publish time has arrived. */
export function isLive(post: BlogPost, now: number = Date.now()): boolean {
  if (post.draft) return false
  return postTime(post) <= now
}

/** The only list the public site should ever render. */
export function livePosts(posts: BlogPost[], now: number = Date.now()): BlogPost[] {
  return sortPosts(posts.filter((post) => isLive(post, now)))
}

export type PostStatus = "published" | "scheduled" | "draft"

export function postStatus(post: BlogPost, now: number = Date.now()): PostStatus {
  if (post.draft) return "draft"
  return postTime(post) > now ? "scheduled" : "published"
}

/** YYYY-MM-DDTHH:mm in the visitor's own timezone (for <input type="datetime-local">). */
export function toDateTimeInput(value?: string): string {
  const t = value ? postTime({ date: value } as BlogPost) : Date.now()
  const d = new Date(t || Date.now())
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** datetime-local value → ISO string. */
export function fromDateTimeInput(value: string): string {
  const t = Date.parse(value)
  return Number.isNaN(t) ? new Date().toISOString() : new Date(t).toISOString()
}

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const MONTHS_BN = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"]

/** "12 Nov 2026" / "১২ নভেম্বর ২০২৬" */
export function formatPostDate(post: BlogPost, lang: string): string {
  const t = postTime(post)
  if (!t) return post.date || ""
  const d = new Date(t)
  const day = d.getDate()
  const month = lang === "bn" ? MONTHS_BN[d.getMonth()] : MONTHS_EN[d.getMonth()]
  const year = d.getFullYear()
  if (lang === "bn") {
    const bnDigits = (n: number) => String(n).replace(/\d/g, (x) => "০১২৩৪৫৬৭৮৯"[Number(x)])
    return `${bnDigits(day)} ${month} ${bnDigits(year)}`
  }
  return `${day} ${month} ${year}`
}

/** "12 Nov 2026 · 14:30" — used in the admin list to show a scheduled slot. */
export function formatPostDateTime(post: BlogPost, lang: string): string {
  const t = postTime(post)
  if (!t) return "—"
  const d = new Date(t)
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
  return `${formatPostDate(post, lang)} · ${time}`
}

/** Month bucket used for the newspaper-style dividers, e.g. "November 2026". */
export function monthKey(post: BlogPost): string {
  const t = postTime(post)
  if (!t) return "older"
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

export function monthLabel(post: BlogPost, lang: string): string {
  const t = postTime(post)
  if (!t) return lang === "bn" ? "পুরোনো" : "Older"
  const d = new Date(t)
  return `${lang === "bn" ? MONTHS_BN[d.getMonth()] : MONTHS_EN[d.getMonth()]} ${d.getFullYear()}`
}

/** Rough reading time, so the admin does not have to type it. */
export function readingTime(post: BlogPost): string {
  const text = [
    post.content?.en, post.content?.bn, post.excerpt?.en, post.excerpt?.bn,
  ].filter(Boolean).join(" ")
  const words = text.trim().split(/\s+/).filter(Boolean).length
  const minutes = Math.max(1, Math.round(words / 200))
  return `${minutes} min read`
}
