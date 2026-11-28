import { useState } from "react"
import { Link } from "react-router-dom"
import { useStore } from "../../lib/store"
import { ADMIN_SLUG, type Lang } from "../../lib/data"
import { toast } from "sonner"
import { Check, Mail, ArrowUpRight, Clock, MapPin, Briefcase, Wallet } from "lucide-react"

const t = (en: string, bn: string, lang: Lang) => (lang === "bn" ? bn : en)

const splitList = (raw: string) =>
  raw.split(",").map((s) => s.trim()).filter(Boolean)

export default function ContactHireManager({ lang }: { lang: Lang }) {
  const { hireMe, updateHireMe } = useStore()

  const [form, setForm] = useState({
    available: hireMe.available !== false,
    statusEn: hireMe.status?.en || "",
    statusBn: hireMe.status?.bn || "",
    noticeEn: hireMe.notice?.en || "",
    noticeBn: hireMe.notice?.bn || "",
    whatsapp: hireMe.whatsapp || "",
    calendly: hireMe.calendly || "",
    timezone: hireMe.timezone || "",
    hours: hireMe.hours || "",
    workType: (hireMe.workType || []).join(", "),
    workMode: (hireMe.workMode || []).join(", "),
    stack: (hireMe.stack || []).join(", "),
    salaryShow: hireMe.salary?.show === true,
    salaryRange: hireMe.salary?.range || "",
  })
  const [busy, setBusy] = useState(false)

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const handleSave = async () => {
    setBusy(true)
    try {
      await updateHireMe({
        ...hireMe,
        available: form.available,
        status: { en: form.statusEn, bn: form.statusBn },
        notice: { en: form.noticeEn, bn: form.noticeBn },
        whatsapp: form.whatsapp.trim(),
        calendly: form.calendly.trim(),
        timezone: form.timezone,
        hours: form.hours,
        workType: splitList(form.workType),
        workMode: splitList(form.workMode),
        stack: splitList(form.stack),
        salary: { show: form.salaryShow, range: form.salaryRange },
      })
      toast.success(t("Hiring settings saved", "নিয়োগ সেটিংস সেভ হয়েছে", lang))
    } catch {
      toast.error(t("Could not save the settings", "সেটিংস সেভ করা যায়নি", lang))
    } finally {
      setBusy(false)
    }
  }

  const inputClass = "w-full mt-[6px] px-3 h-[40px] rounded-[8px] bg-black/25 border border-white/[0.10] outline-none text-[#e8e9ef] text-[13.5px] focus:border-[#e7b84b]/45 transition"
  const labelClass = "text-[12px] text-[#9aa0ad] font-semibold"
  const cardClass = "glass rounded-[16px] p-5 space-y-4"

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h2 className="text-[26px] font-[720] tracking-[-0.015em]">{t("Contact & Hire", "যোগাযোগ ও নিয়োগ", lang)}</h2>
        <p className="text-[13.5px] text-[#7e8391] mt-1.5">
          {t(
            "Everything shown on the public Contact page and the availability badge on the homepage. Email delivery settings live under Email → Settings.",
            "পাবলিক Contact পেজ এবং হোমপেজের অ্যাভেইলেবিলিটি ব্যাজে যা দেখানো হয়। ইমেইল পাঠানোর সেটিংস Email → Settings-এ।",
            lang
          )}
        </p>
      </div>

      {/* availability */}
      <div className={cardClass}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-[13.8px] font-[600] text-[#e8e9ef]">{t("Open to work", "কাজের জন্য উপলব্ধ", lang)}</div>
            <div className="text-[11.5px] text-[#7e8391] mt-[2px]">
              {t("Shows the green availability dot on the homepage.", "হোমপেজে সবুজ অ্যাভেইলেবিলিটি ডট দেখায়।", lang)}
            </div>
          </div>
          <button
            onClick={() => set("available", !form.available)}
            role="switch"
            aria-checked={form.available}
            className={`w-[52px] h-[28px] rounded-full p-[3px] transition-colors cursor-pointer ${form.available ? "bg-[#4f9d63]" : "bg-white/12"}`}
          >
            <div className={`w-[22px] h-[22px] rounded-full bg-white shadow-sm transition-transform ${form.available ? "translate-x-[24px]" : "translate-x-0"}`} />
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-4 pt-2">
          <div>
            <label htmlFor="status-en" className={labelClass}>{t("Status badge (English)", "স্ট্যাটাস ব্যাজ (ইংরেজি)", lang)}</label>
            <input id="status-en" value={form.statusEn} onChange={(e) => set("statusEn", e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="status-bn" className={labelClass}>{t("Status badge (Bangla)", "স্ট্যাটাস ব্যাজ (বাংলা)", lang)}</label>
            <input id="status-bn" value={form.statusBn} onChange={(e) => set("statusBn", e.target.value)} className={inputClass} />
          </div>
        </div>
      </div>

      {/* contact channels */}
      <div className={cardClass}>
        <h3 className="text-[13.5px] font-[650] text-[#e7c66f] flex items-center gap-2">
          <Mail size={14} /> {t("Contact channels", "যোগাযোগের মাধ্যম", lang)}
        </h3>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="whatsapp" className={labelClass}>{t("WhatsApp number", "হোয়াটসঅ্যাপ নম্বর", lang)}</label>
            <input id="whatsapp" value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} placeholder="+8801XXXXXXXXX" className={inputClass} />
          </div>
          <div>
            <label htmlFor="calendly" className={labelClass}>{t("Scheduling link (Calendly)", "শিডিউলিং লিংক (ক্যালেন্ডলি)", lang)}</label>
            <input id="calendly" value={form.calendly} onChange={(e) => set("calendly", e.target.value)} placeholder="https://calendly.com/…" className={inputClass} />
          </div>
        </div>
        <p className="text-[11.5px] text-[#7e8391]">
          {t("Email address and phone number are edited once, under Profile Editor.", "ইমেইল ও ফোন নম্বর একবারই সেট হয় — Profile Editor-এ।", lang)}
        </p>
      </div>

      {/* hiring details */}
      <div className={cardClass}>
        <h3 className="text-[13.5px] font-[650] text-[#e7c66f] flex items-center gap-2">
          <Briefcase size={14} /> {t("Hiring details", "নিয়োগের বিবরণ", lang)}
        </h3>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="work-type" className={labelClass}>{t("Work type (comma separated)", "কাজের ধরন (কমা দিয়ে)", lang)}</label>
            <input id="work-type" value={form.workType} onChange={(e) => set("workType", e.target.value)} placeholder="freelance, part-time, contract" className={inputClass} />
          </div>
          <div>
            <label htmlFor="work-mode" className={labelClass}>{t("Work mode", "কাজের মোড", lang)}</label>
            <input id="work-mode" value={form.workMode} onChange={(e) => set("workMode", e.target.value)} placeholder="remote, hybrid" className={inputClass} />
          </div>
          <div>
            <label htmlFor="notice-en" className={labelClass}>{t("Notice period (English)", "নোটিশ পিরিয়ড (ইংরেজি)", lang)}</label>
            <input id="notice-en" value={form.noticeEn} onChange={(e) => set("noticeEn", e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="notice-bn" className={labelClass}>{t("Notice period (Bangla)", "নোটিশ পিরিয়ড (বাংলা)", lang)}</label>
            <input id="notice-bn" value={form.noticeBn} onChange={(e) => set("noticeBn", e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="timezone" className={labelClass}><Clock size={11} className="inline mr-1" />{t("Timezone", "টাইমজোন", lang)}</label>
            <input id="timezone" value={form.timezone} onChange={(e) => set("timezone", e.target.value)} placeholder="GMT+6 • Bangladesh" className={inputClass} />
          </div>
          <div>
            <label htmlFor="hours" className={labelClass}><MapPin size={11} className="inline mr-1" />{t("Working hours", "কাজের সময়", lang)}</label>
            <input id="hours" value={form.hours} onChange={(e) => set("hours", e.target.value)} placeholder="Flexible • GMT+6" className={inputClass} />
          </div>
        </div>

        <div>
          <label htmlFor="stack" className={labelClass}>{t("Skill chips shown on the hire panel", "হায়ার প্যানেলে দেখানো স্কিল চিপ", lang)}</label>
          <input id="stack" value={form.stack} onChange={(e) => set("stack", e.target.value)} placeholder="Graphic Design, Branding, HTML/CSS" className={inputClass} />
        </div>

        <div className="pt-3 border-t border-white/[0.06] space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="text-[13px] text-[#e8e9ef] flex items-center gap-2">
              <Wallet size={13} className="text-[#e7c66f]" />
              {t("Show salary expectation", "স্যালারি এক্সপেক্টেশন দেখান", lang)}
            </div>
            <button
              onClick={() => set("salaryShow", !form.salaryShow)}
              role="switch"
              aria-checked={form.salaryShow}
              className={`w-[52px] h-[28px] rounded-full p-[3px] transition-colors cursor-pointer ${form.salaryShow ? "bg-[#4f9d63]" : "bg-white/12"}`}
            >
              <div className={`w-[22px] h-[22px] rounded-full bg-white shadow-sm transition-transform ${form.salaryShow ? "translate-x-[24px]" : "translate-x-0"}`} />
            </button>
          </div>
          {form.salaryShow && (
            <div>
              <label htmlFor="salary" className={labelClass}>{t("Salary range", "স্যালারি রেঞ্জ", lang)}</label>
              <input id="salary" value={form.salaryRange} onChange={(e) => set("salaryRange", e.target.value)} placeholder="Negotiable" className={inputClass} />
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={handleSave}
          disabled={busy}
          className="px-6 h-[40px] rounded-full bg-[#e7b84b] text-[#15121a] font-[650] text-[13.5px] hover:brightness-110 transition cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
        >
          <Check size={16} /> {busy ? t("Saving…", "সেভ হচ্ছে…", lang) : t("Save settings", "সেটিংস সংরক্ষণ", lang)}
        </button>
        <span className="text-[11.5px] text-[#7e8391]">
          {t("Saved to the database instantly.", "সাথে সাথে ডাটাবেসে সেভ হয়।", lang)}
        </span>
      </div>

      <Link
        to={`/${ADMIN_SLUG}/email/settings`}
        className="flex items-center justify-between gap-3 glass rounded-[14px] px-4 py-3 hover:border-[#e7b84b]/30 transition-colors"
      >
        <div>
          <div className="text-[13px] font-[600] text-[#e8e9ef]">{t("Email delivery (Resend key, sender, notifications)", "ইমেইল ডেলিভারি (Resend কী, প্রেরক, নোটিফিকেশন)", lang)}</div>
          <div className="text-[11.5px] text-[#7e8391] mt-[2px]">{t("Moved here so there is only one place to manage it.", "ডুপ্লিকেট এড়াতে এখন একটাই জায়গা।", lang)}</div>
        </div>
        <ArrowUpRight size={16} className="text-[#e7c66f] shrink-0" />
      </Link>
    </div>
  )
}
