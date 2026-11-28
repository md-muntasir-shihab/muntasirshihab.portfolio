import { useState } from "react"
import { useStore } from "../../lib/store"
import { type Lang } from "../../lib/data"
import { toast } from "sonner"
import { Eye, EyeOff } from "lucide-react"

const t = (en: string, bn: string, lang: Lang) => (lang === "bn" ? bn : en)

interface SectionRow {
  key: "experience" | "skills" | "services" | "projects" | "blog" | "testimonials" | "recommendations" | "achievements"
  en: string
  bn: string
  enWhere: string
  bnWhere: string
}

// Every toggle here now has a real effect:
//   * the section disappears from the homepage (where it exists),
//   * its page returns 404-style access (redirects home),
//   * its link disappears from the navbar.
const SECTIONS: SectionRow[] = [
  { key: "experience", en: "Work Experience", bn: "কাজের অভিজ্ঞতা", enWhere: "Page /experience + navbar", bnWhere: "/experience পেজ + নেভবার" },
  { key: "skills", en: "Skills & Tools", bn: "দক্ষতা ও টুলস", enWhere: "Page /skills + navbar", bnWhere: "/skills পেজ + নেভবার" },
  { key: "services", en: "Services I Offer", bn: "আমার সার্ভিসসমূহ", enWhere: "Homepage block", bnWhere: "হোমপেজের ব্লক" },
  { key: "projects", en: "Projects", bn: "প্রজেক্ট", enWhere: "Homepage block + /projects + navbar", bnWhere: "হোমপেজ + /projects + নেভবার" },
  { key: "blog", en: "Blog & Articles", bn: "লেখালেখি ও ব্লগ", enWhere: "Homepage block + /blog + navbar", bnWhere: "হোমপেজ + /blog + নেভবার" },
  { key: "testimonials", en: "Client Testimonials", bn: "ক্লায়েন্ট ফিডব্যাক", enWhere: "Homepage block + /testimonials + navbar", bnWhere: "হোমপেজ + /testimonials + নেভবার" },
  { key: "recommendations", en: "Peer Recommendations", bn: "সহকর্মী সুপারিশ", enWhere: "Page /recommendations", bnWhere: "/recommendations পেজ" },
  { key: "achievements", en: "Achievements & Awards", bn: "সাফল্য ও পুরস্কার", enWhere: "About page block", bnWhere: "About পেজের ব্লক" },
]

export default function SectionsManager({ lang }: { lang: Lang }) {
  const { visibility, setVisibility } = useStore()
  const [busy, setBusy] = useState<string | null>(null)

  const toggle = async (key: SectionRow["key"]) => {
    setBusy(key)
    try {
      await setVisibility(key, !visibility[key])
      toast.success(
        visibility[key]
          ? t("Section hidden from the site", "সেকশনটি সাইট থেকে লুকানো হলো", lang)
          : t("Section is live again", "সেকশনটি আবার চালু হলো", lang)
      )
    } catch {
      toast.error(t("Could not update the section", "সেকশন আপডেট করা যায়নি", lang))
    } finally {
      setBusy(null)
    }
  }

  const hiddenCount = SECTIONS.filter((s) => visibility[s.key] === false).length

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[26px] font-[720] tracking-[-0.015em]">{t("Page Sections", "পেজ সেকশন", lang)}</h2>
        <p className="text-[13.5px] text-[#7e8391] mt-1.5 max-w-2xl">
          {t(
            "Turn a section off and it disappears from the homepage, from the navbar and from its own URL. Changes save immediately.",
            "কোনো সেকশন বন্ধ করলে সেটি হোমপেজ, নেভবার এবং নিজের URL — তিন জায়গা থেকেই সরে যাবে। পরিবর্তন সাথে সাথে সেভ হয়।",
            lang
          )}
        </p>
      </div>

      <div className="glass rounded-[16px] p-4 max-w-2xl">
        <div className="flex items-center justify-between text-[12px] font-mono text-[#8f94a2] px-2 pb-3 border-b border-white/[0.06]">
          <span>{t("SECTION", "সেকশন", lang)}</span>
          <span>{hiddenCount ? `${hiddenCount} ${t("hidden", "লুকানো", lang)}` : t("all visible", "সব চালু", lang)}</span>
        </div>

        <div className="divide-y divide-white/[0.05]">
          {SECTIONS.map((sec) => {
            const enabled = visibility[sec.key] !== false
            return (
              <div key={sec.key} className="flex items-center justify-between gap-4 py-3 px-2">
                <div className="min-w-0">
                  <div className={`text-[13.8px] font-[600] ${enabled ? "text-[#e8e9ef]" : "text-[#7e8391]"}`}>
                    {t(sec.en, sec.bn, lang)}
                  </div>
                  <div className="text-[11px] font-mono text-[#6f7480] mt-[2px] truncate">
                    {t(sec.enWhere, sec.bnWhere, lang)}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className={`hidden sm:flex items-center gap-1 text-[11px] ${enabled ? "text-[#79c98e]" : "text-[#8f94a2]"}`}>
                    {enabled ? <Eye size={12} /> : <EyeOff size={12} />}
                    {enabled ? t("Visible", "দৃশ্যমান", lang) : t("Hidden", "লুকানো", lang)}
                  </span>
                  <button
                    onClick={() => toggle(sec.key)}
                    disabled={busy === sec.key}
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`${t("Toggle section", "সেকশন টগল করুন", lang)}: ${t(sec.en, sec.bn, lang)}`}
                    className={`w-[52px] h-[28px] rounded-full p-[3px] transition-colors cursor-pointer disabled:opacity-60 ${
                      enabled ? "bg-[#4f9d63]" : "bg-white/12"
                    }`}
                  >
                    <div
                      className={`w-[22px] h-[22px] rounded-full bg-white shadow-sm transition-transform ${
                        enabled ? "translate-x-[24px]" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
