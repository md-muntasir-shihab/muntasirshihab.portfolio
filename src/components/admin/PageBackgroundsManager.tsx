import { useState } from "react"
import { useStore } from "../../lib/store"
import { type Lang } from "../../lib/data"
import type { BGType } from "../backgrounds"
import { toast } from "sonner"
import { Check } from "lucide-react"

const t = (en: string, bn: string, lang: Lang) => (lang === "bn" ? bn : en)

// Only the keys the pages actually read (PageShell bg={bgMap["..."]}).
const ROUTES: { path: string; en: string; bn: string }[] = [
  { path: "/", en: "Home", bn: "হোম" },
  { path: "/about", en: "About", bn: "আমার সম্পর্কে" },
  { path: "/experience", en: "Experience", bn: "অভিজ্ঞতা" },
  { path: "/skills", en: "Skills", bn: "দক্ষতা" },
  { path: "/projects", en: "Projects", bn: "প্রজেক্ট" },
  { path: "/blog", en: "Blog (also article pages)", bn: "ব্লগ (আর্টিকেল পেজসহ)" },
  { path: "/testimonials", en: "Testimonials", bn: "প্রশংসাপত্র" },
  { path: "/recommendations", en: "Recommendations", bn: "সুপারিশ" },
  { path: "/contact", en: "Contact", bn: "যোগাযোগ" },
  { path: "/cv", en: "CV", bn: "সিভি" },
]

const OPTIONS: BGType[] = [
  "beamsGold", "floatingSpot", "dnaHelix", "geoBoxes", "galaxyBeams",
  "quantumAurora", "starGlow", "cosmicNoise", "neonSpot", "neuralWavy", "particleGrid",
]

export default function PageBackgroundsManager({ lang }: { lang: Lang }) {
  const { pageBackgroundMap, updatePageBackgroundMap } = useStore()
  const [map, setMap] = useState<Record<string, BGType>>({ ...pageBackgroundMap })
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    try {
      await updatePageBackgroundMap(map)
      toast.success(t("Background map saved", "ব্যাকগ্রাউন্ড ম্যাপ সেভ হয়েছে", lang))
    } catch {
      toast.error(t("Could not save the background map", "ব্যাকগ্রাউন্ড ম্যাপ সেভ করা যায়নি", lang))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h2 className="text-[26px] font-[720] tracking-[-0.015em]">{t("Page Backgrounds", "পেজ ব্যাকগ্রাউন্ড", lang)}</h2>
        <p className="text-[13.5px] text-[#7e8391] mt-1.5">
          {t(
            "The animated background used behind each public page. These are the only pages that render a background.",
            "প্রতিটি পাবলিক পেজের পেছনের অ্যানিমেটেড ব্যাকগ্রাউন্ড। শুধু এই পেজগুলোতেই ব্যাকগ্রাউন্ড ব্যবহৃত হয়।",
            lang
          )}
        </p>
      </div>

      <div className="glass rounded-[16px] p-4 divide-y divide-white/[0.05]">
        {ROUTES.map((r) => (
          <div key={r.path} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2.5">
            <div className="min-w-0">
              <div className="text-[13px] text-[#e8e9ef]">{t(r.en, r.bn, lang)}</div>
              <div className="text-[11px] font-mono text-[#6f7480]">{r.path}</div>
            </div>
            <select
              aria-label={`${t("Background for", "ব্যাকগ্রাউন্ড:", lang)} ${r.en}`}
              value={map[r.path] || "beamsGold"}
              onChange={(e) => setMap((prev) => ({ ...prev, [r.path]: e.target.value as BGType }))}
              className="h-9 px-2.5 rounded-[8px] bg-black/30 border border-white/[0.10] text-[12.5px] text-[#e2e4ea] outline-none cursor-pointer"
            >
              {OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
        ))}
      </div>

      <button
        onClick={save}
        disabled={busy}
        className="px-6 h-10 rounded-full bg-[#e7b84b] text-[#15121a] font-[650] text-[13.5px] hover:brightness-110 transition cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
      >
        <Check size={16} /> {busy ? t("Saving…", "সেভ হচ্ছে…", lang) : t("Save backgrounds", "ব্যাকগ্রাউন্ড সেভ করুন", lang)}
      </button>
    </div>
  )
}
