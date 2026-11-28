import { useState } from "react"
import { useStore } from "../../lib/store"
import { uploadImage } from "../../lib/supabase"
import { type Lang } from "../../lib/data"
import { sortPosts, postStatus, formatPostDateTime, toDateTimeInput, fromDateTimeInput, readingTime } from "../../lib/blog"
import { Plus, Trash2, Edit2, Check, X, Upload, Loader, CalendarClock, Globe } from "lucide-react"
import { toast } from "sonner"

const t = (en: string, bn: string, lang: Lang) => (lang === "bn" ? bn : en)

interface BlogPost {
  slug: string
  date: string
  publishedAt?: string
  draft?: boolean
  read: string
  title: { en: string; bn: string }
  excerpt: { en: string; bn: string }
  content?: { en: string; bn: string }
  tags: string[]
  image?: string
  images?: string[]
}

export default function BlogManager({ lang }: { lang: Lang }) {
  const { blogPosts, updateBlogPosts } = useStore()
  const [editingIdx, setEditingIdx] = useState<number | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [currentItem, setCurrentItem] = useState<BlogPost>({
    slug: "",
    date: new Date().toISOString().split("T")[0],
    publishedAt: new Date().toISOString(),
    draft: false,
    read: "",
    title: { en: "", bn: "" },
    excerpt: { en: "", bn: "" },
    content: { en: "", bn: "" },
    tags: [],
    image: "",
    images: [],
  })

  const [newTag, setNewTag] = useState("")
  const [uploadingImageState, setUploadingImageState] = useState(false)
  const [uploadingGallery, setUploadingGallery] = useState(false)
  const [galleryUrlInput, setGalleryUrlInput] = useState("")

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    setUploadingImageState(true)
    try {
      // First file → cover image
      const firstResult = await uploadImage(files[0], "blog")
      setCurrentItem((prev) => ({ ...prev, image: firstResult.url }))
      // Remaining files → gallery
      if (files.length > 1) {
        const galleryUrls: string[] = []
        for (let i = 1; i < files.length; i++) {
          const r = await uploadImage(files[i], "blog")
          galleryUrls.push(r.url)
        }
        setCurrentItem((prev) => ({ ...prev, images: [...(prev.images || []), ...galleryUrls] }))
      }
    } catch (err: any) {
      toast.error(t("Upload failed: ", "আপলোড ব্যর্থ হয়েছে: ", lang) + err.message)
    } finally {
      setUploadingImageState(false)
    }
  }

  const handleUploadGalleryImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    setUploadingGallery(true)
    try {
      const urls: string[] = []
      for (let i = 0; i < files.length; i++) {
        const result = await uploadImage(files[i], "blog")
        urls.push(result.url)
      }
      const currentGallery = currentItem.images || []
      setCurrentItem((prev) => ({ ...prev, images: [...currentGallery, ...urls] }))
    } catch (err: any) {
      toast.error(t("Upload failed: ", "আপলোড ব্যর্থ হয়েছে: ", lang) + err.message)
    } finally {
      setUploadingGallery(false)
    }
  }

  const addGalleryUrl = () => {
    const url = galleryUrlInput.trim()
    if (!url) return
    const currentGallery = currentItem.images || []
    setCurrentItem((prev) => ({ ...prev, images: [...currentGallery, url] }))
    setGalleryUrlInput("")
  }

  const removeGalleryImage = (index: number) => {
    const currentGallery = currentItem.images || []
    setCurrentItem((prev) => ({
      ...prev,
      images: currentGallery.filter((_, i) => i !== index)
    }))
  }

  const handleStartEdit = (index: number) => {
    setEditingIdx(index)
    setIsNew(false)
    const base = blogPosts[index]
    setCurrentItem({
      slug: base.slug || "",
      date: base.date || "",
      publishedAt: base.publishedAt || (base.date ? new Date(`${base.date}T09:00:00`).toISOString() : new Date().toISOString()),
      draft: base.draft === true,
      read: base.read || "",
      title: base.title ? { ...base.title } : { en: "", bn: "" },
      excerpt: base.excerpt ? { ...base.excerpt } : { en: "", bn: "" },
      content: base.content ? { ...base.content } : { en: "", bn: "" },
      tags: base.tags ? [...base.tags] : [],
      image: base.image || "",
      images: base.images || [],
    })
  }

  const handleStartAdd = () => {
    setEditingIdx(-1)
    setIsNew(true)
    setCurrentItem({
      slug: "",
      date: new Date().toISOString().split("T")[0],
      publishedAt: new Date().toISOString(),
      draft: false,
      read: "",
      title: { en: "", bn: "" },
      excerpt: { en: "", bn: "" },
      content: { en: "", bn: "" },
      tags: [],
      image: "",
      images: [],
    })
  }

  const handleSaveItem = async () => {
    if (!currentItem.title.en.trim() || !currentItem.slug.trim()) {
      toast.error(t("Title and Slug are required!", "শিরোনাম এবং স্ল্যাগ পূরণ করা আবশ্যক!", lang))
      return
    }

    // Slug formatting: lowercase, dash separated
    const formattedSlug = currentItem.slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9 -]/g, "")
      .replace(/\s+/g, "-")

    // The publish timestamp is the source of truth: the human date and the
    // reading time are derived from it, so nothing has to be kept in sync by hand.
    const itemToSave: BlogPost = {
      ...currentItem,
      slug: formattedSlug,
      publishedAt: currentItem.publishedAt || new Date().toISOString(),
      date: (currentItem.publishedAt || new Date().toISOString()).slice(0, 10),
      read: currentItem.read?.trim() || readingTime(currentItem as any),
    }

    let updatedList = [...blogPosts]
    if (isNew) {
      // Check for duplicate slugs
      if (updatedList.some((b) => b.slug === formattedSlug)) {
        toast.error(t("Slug already exists! Please use a unique slug.", "স্ল্যাগ ইতিমধ্যে রয়েছে! অনুগ্রহ করে একটি ইউনিক স্ল্যাগ ব্যবহার করুন।", lang))
        return
      }
      updatedList.push(itemToSave)
    } else if (editingIdx !== null && editingIdx >= 0) {
      if (updatedList.some((b, idx) => b.slug === formattedSlug && idx !== editingIdx)) {
        toast.error(t("Slug already exists! Please use a unique slug.", "স্ল্যাগ ইতিমধ্যে রয়েছে! অনুগ্রহ করে একটি ইউনিক স্ল্যাগ ব্যবহার করুন।", lang))
        return
      }
      updatedList[editingIdx] = itemToSave
    }

    await updateBlogPosts(updatedList)
    setEditingIdx(null)
    setIsNew(false)
  }

  const handleDeleteItem = async (index: number) => {
    if (!confirm(t("Are you sure you want to delete this blog post?", "আপনি কি নিশ্চিত যে আপনি এই ব্লগটি মুছতে চান?", lang))) return
    const updatedList = blogPosts.filter((_, i) => i !== index)
    await updateBlogPosts(updatedList)
  }

  const addTag = () => {
    const val = newTag.trim()
    if (!val) return
    if (currentItem.tags.includes(val)) return
    setCurrentItem({ ...currentItem, tags: [...currentItem.tags, val] })
    setNewTag("")
  }

  const removeTag = (idx: number) => {
    setCurrentItem({
      ...currentItem,
      tags: currentItem.tags.filter((_, i) => i !== idx),
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="text-[26px] font-[720] tracking-[-0.015em]">{t("Blog Posts Creator", "ব্লগ ও পোস্টসমূহ", lang)}</div>
        {editingIdx === null && (
          <button
            onClick={handleStartAdd}
            className="px-4 h-9 rounded-full bg-[#e7b84b] text-[#1a1410] font-[650] text-[13px] flex items-center gap-1 cursor-pointer transition hover:brightness-110"
          >
            <Plus size={15} /> {t("Create New", "নতুন ব্লগ তৈরি করুন", lang)}
          </button>
        )}
      </div>

      {editingIdx !== null ? (
        // Editor Panel
        <div className="glass rounded-[18px] p-6 space-y-5 max-w-3xl">
          <div className="text-[17px] font-[700] text-[#e7b84b]">
            {isNew ? t("Create New Blog Post", "নতুন ব্লগ পোস্ট লিখুন", lang) : t("Edit Blog Post", "ব্লগ পোস্ট সংশোধন করুন", lang)}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="text-[12px] text-[#9aa0ad] font-[600]">{t("Blog Title (English)", "ব্লগ টাইটেল (ইংরেজি)", lang)}</label>
              <input
                title={t("Blog Title (English)", "ব্লগ টাইটেল (ইংরেজি)", lang)}
                value={currentItem.title.en}
                onChange={(e) => setCurrentItem({ ...currentItem, title: { ...currentItem.title, en: e.target.value } })}
                className="w-full mt-[6px] px-3 h-[40px] rounded-[9px] bg-black/25 border border-white/[0.12] outline-none text-[#e8e9ef] text-[13.5px]"
              />
            </div>
            <div>
              <label className="text-[12px] text-[#9aa0ad] font-[600]">{t("Blog Title (Bangla)", "ব্লগ টাইটেল (বাংলা)", lang)}</label>
              <input
                title={t("Blog Title (Bangla)", "ব্লগ টাইটেল (বাংলা)", lang)}
                value={currentItem.title.bn}
                onChange={(e) => setCurrentItem({ ...currentItem, title: { ...currentItem.title, bn: e.target.value } })}
                className="w-full mt-[6px] px-3 h-[40px] rounded-[9px] bg-black/25 border border-white/[0.12] outline-none text-[#e8e9ef] text-[13.5px]"
              />
            </div>

            {/* Blog Post Cover Image */}
            <div className="md:col-span-2 space-y-2">
              <label className="text-[12px] text-[#9aa0ad] font-[600]">{t("Blog Post Cover Image", "ব্লগ পোস্ট কভার ছবি", lang)}</label>
              <div className="flex flex-col sm:flex-row gap-4 items-center p-4 rounded-[14px] bg-black/20 border border-white/[0.08]">
                {currentItem.image ? (
                  <div className="relative group w-36 h-20 rounded-lg overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center shrink-0">
                    <img src={currentItem.image} alt="Blog Cover" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setCurrentItem({ ...currentItem, image: "" })}
                      className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-red-400 transition"
                      title={t("Remove Image", "ছবি সরান", lang)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ) : (
                  <div className="w-36 h-20 rounded-lg border border-dashed border-white/20 bg-black/20 flex flex-col items-center justify-center text-[#7e8391] shrink-0">
                    <span className="text-[10px] font-mono">NO IMAGE</span>
                  </div>
                )}

                <div className="flex-1 space-y-1.5 text-center sm:text-left">
                  <label className="inline-flex px-4 h-9 rounded-lg bg-[#e7b84b]/10 border border-[#e7b84b]/30 hover:bg-[#e7b84b]/20 text-[#e7b84b] items-center justify-center gap-2 cursor-pointer transition text-[12.5px] font-[600]">
                    {uploadingImageState ? <Loader size={14} className="animate-spin" /> : <Upload size={14} />}
                    {t("Upload Cover Image", "কভার ছবি আপলোড", lang)}
                    <input type="file" accept="image/*" multiple onChange={handleImageUpload} className="hidden" />
                  </label>
                  <p className="text-[11px] text-[#7e8391]">{t("Landscape banner format recommended (max 3MB)", "ল্যান্ডস্কেপ ব্যানার ফরম্যাট সাজেস্টেড (সর্বোচ্চ ৩MB)", lang)}</p>
                </div>
              </div>
            </div>

            {/* Blog Gallery */}
            <div className="md:col-span-2 space-y-2">
              <label className="text-[12px] text-[#9aa0ad] font-[600]">{t("Blog Post Gallery / Additional Images", "ব্লগ গ্যালারি / অতিরিক্ত ছবিসমূহ", lang)}</label>
              <div className="flex gap-2">
                <input
                  title={t("Image URL", "ছবি URL", lang)}
                  placeholder={t("Paste image URL here...", "এখানে ছবি URL পেস্ট করুন...", lang)}
                  value={galleryUrlInput}
                  onChange={(e) => setGalleryUrlInput(e.target.value)}
                  className="flex-1 px-3 h-[40px] rounded-[9px] bg-black/25 border border-white/[0.12] outline-none text-[#e8e9ef] text-[13.5px]"
                />
                <button
                  type="button"
                  onClick={addGalleryUrl}
                  className="px-4 h-[40px] rounded-[9px] bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.08] text-[#e8e9ef] font-[600] text-[13px] cursor-pointer"
                >
                  {t("Add URL", "URL যোগ করুন", lang)}
                </button>
                <label className="px-4 h-[40px] rounded-[9px] bg-[#e7b84b]/10 border border-[#e7b84b]/30 hover:bg-[#e7b84b]/20 text-[#e7b84b] flex items-center justify-center gap-2 cursor-pointer transition text-[13.5px] font-[600]">
                  {uploadingGallery ? <Loader size={15} className="animate-spin" /> : <Upload size={15} />}
                  {t("Upload Images", "ছবি আপলোড", lang)}
                  <input type="file" accept="image/*" multiple onChange={handleUploadGalleryImage} className="hidden" />
                </label>
              </div>

              {currentItem.images && currentItem.images.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 mt-3">
                  {currentItem.images.map((imgUrl, gIdx) => (
                    <div key={gIdx} className="relative group aspect-[4/3] rounded-lg overflow-hidden border border-white/10 bg-black/40">
                      <img src={imgUrl} alt={`Gallery ${gIdx}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removeGalleryImage(gIdx)}
                        className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-red-400 transition"
                        title={t("Remove Image", "ছবি সরান", lang)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="text-[12px] text-[#9aa0ad] font-[600]">{t("Slug (URL Path)", "স্ল্যাগ (URL পাথ)", lang)}</label>
              <input
                title={t("Slug (URL Path)", "স্ল্যাগ (URL পাথ)", lang)}
                value={currentItem.slug}
                onChange={(e) => setCurrentItem({ ...currentItem, slug: e.target.value })}
                placeholder="e.g. my-first-blog"
                className="w-full mt-[6px] px-3 h-[40px] rounded-[9px] bg-black/25 border border-white/[0.12] outline-none text-[#e8e9ef] text-[13.5px] font-mono"
              />
            </div>

            <div className="md:col-span-2 grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="blog-publish-at" className="text-[12px] text-[#9aa0ad] font-[600]">
                  {t("Publish date & time", "প্রকাশের তারিখ ও সময়", lang)}
                </label>
                <input
                  id="blog-publish-at"
                  type="datetime-local"
                  value={toDateTimeInput(currentItem.publishedAt)}
                  onChange={(e) => setCurrentItem({ ...currentItem, publishedAt: fromDateTimeInput(e.target.value) })}
                  className="w-full mt-[6px] px-3 h-[40px] rounded-[9px] bg-[#1a1a24] border border-white/[0.12] outline-none text-[#e8e9ef] text-[13px]"
                />
                <p className="text-[11px] text-[#7e8391] mt-1.5 leading-relaxed">
                  {postStatus(currentItem as any) === "scheduled"
                    ? t(`Scheduled — goes live automatically on ${formatPostDateTime(currentItem as any, lang)}.`, `${formatPostDateTime(currentItem as any, lang)}-এ স্বয়ংক্রিয়ভাবে লাইভ হবে।`, lang)
                    : t("Posts are ordered newest-first automatically. Pick a future time to schedule.", "পোস্টগুলো স্বয়ংক্রিয়ভাবে নতুন-থেকে-পুরোনো সাজানো হয়। ভবিষ্যতের সময় দিলে শিডিউল হয়ে যাবে।", lang)}
                </p>
                <div className="flex gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() => setCurrentItem({ ...currentItem, publishedAt: new Date().toISOString(), draft: false })}
                    className="px-2.5 h-[26px] rounded-full bg-white/[0.05] border border-white/10 hover:bg-white/[0.09] text-[11px] text-[#d2d5de] cursor-pointer"
                  >
                    {t("Now", "এখন", lang)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentItem({ ...currentItem, publishedAt: new Date(Date.now() + 86400000).toISOString() })}
                    className="px-2.5 h-[26px] rounded-full bg-white/[0.05] border border-white/10 hover:bg-white/[0.09] text-[11px] text-[#d2d5de] cursor-pointer"
                  >
                    {t("Tomorrow", "আগামীকাল", lang)}
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[12px] text-[#9aa0ad] font-[600]">{t("Visibility", "দৃশ্যমানতা", lang)}</label>
                  <label className="mt-[6px] flex items-center gap-2.5 px-3 h-[40px] rounded-[9px] bg-black/25 border border-white/[0.12] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentItem.draft === true}
                      onChange={(e) => setCurrentItem({ ...currentItem, draft: e.target.checked })}
                      className="w-4 h-4 rounded accent-[#e7b84b] cursor-pointer"
                    />
                    <span className="text-[12.5px] text-[#c9ccd6]">
                      {currentItem.draft ? t("Draft — hidden from the site", "ড্রাফট — সাইটে দেখাবে না", lang) : t("Published", "প্রকাশিত", lang)}
                    </span>
                  </label>
                </div>
                <div>
                  <label htmlFor="blog-read" className="text-[12px] text-[#9aa0ad] font-[600]">{t("Read Time", "পড়ার সময়কাল", lang)}</label>
                  <input
                    id="blog-read"
                    value={currentItem.read}
                    onChange={(e) => setCurrentItem({ ...currentItem, read: e.target.value })}
                    placeholder={t("auto", "স্বয়ংক্রিয়", lang)}
                    className="w-full mt-[6px] px-3 h-[40px] rounded-[9px] bg-black/25 border border-white/[0.12] outline-none text-[#e8e9ef] text-[13.5px]"
                  />
                  <p className="text-[11px] text-[#7e8391] mt-1.5">{t("Leave empty to calculate from the content.", "খালি রাখলে কনটেন্ট থেকে হিসাব হবে।", lang)}</p>
                </div>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="text-[12px] text-[#9aa0ad] font-[600]">{t("Tags", "ট্যাগসমূহ", lang)}</label>
              <div className="flex gap-2 mt-[6px]">
                <input
                  title={t("Tags", "ট্যাগসমূহ", lang)}
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="e.g. Design"
                  className="flex-1 px-3 h-[36px] rounded-[8px] bg-black/20 border border-white/[0.1] text-[13.5px]"
                />
                <button
                  type="button"
                  onClick={addTag}
                  className="px-3 h-[36px] rounded-[8px] bg-white/[0.04] border border-white/[0.08] text-[#e8e9ef] font-[600] text-[12.5px] cursor-pointer"
                >
                  {t("Add", "যোগ", lang)}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {currentItem.tags.map((tg, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-1 px-2.5 py-0.5 rounded bg-white/5 border border-white/10 text-[11.5px] text-[#d2d5de]"
                  >
                    <span>{tg}</span>
                    <button type="button" onClick={() => removeTag(idx)} className="text-red-400 font-[700] ml-1">✕</button>
                  </div>
                ))}
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="text-[12px] text-[#9aa0ad] font-[600]">{t("Excerpt / Summary (English)", "সংক্ষিপ্ত সারমর্ম (ইংরেজি)", lang)}</label>
              <textarea
                title={t("Excerpt / Summary (English)", "সংক্ষিপ্ত সারমর্ম (ইংরেজি)", lang)}
                value={currentItem.excerpt.en}
                onChange={(e) => setCurrentItem({ ...currentItem, excerpt: { ...currentItem.excerpt, en: e.target.value } })}
                rows={2}
                className="w-full mt-[6px] p-3 rounded-[9px] bg-black/25 border border-white/[0.12] outline-none text-[#e8e9ef] text-[13.5px]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-[12px] text-[#9aa0ad] font-[600]">{t("Excerpt / Summary (Bangla)", "সংক্ষিপ্ত সারমর্ম (বাংলা)", lang)}</label>
              <textarea
                title={t("Excerpt / Summary (Bangla)", "সংক্ষিপ্ত সারমর্ম (বাংলা)", lang)}
                value={currentItem.excerpt.bn}
                onChange={(e) => setCurrentItem({ ...currentItem, excerpt: { ...currentItem.excerpt, bn: e.target.value } })}
                rows={2}
                className="w-full mt-[6px] p-3 rounded-[9px] bg-black/25 border border-white/[0.12] outline-none text-[#e8e9ef] text-[13.5px]"
              />
            </div>

            <div className="md:col-span-2">
              <label className="text-[12px] text-[#9aa0ad] font-[600]">{t("Full Article Content (English - Markdown/Text)", "মূল লেখা (ইংরেজি)", lang)}</label>
              <textarea
                title={t("Full Article Content (English - Markdown/Text)", "মূল লেখা (ইংরেজি)", lang)}
                value={currentItem.content?.en || ""}
                onChange={(e) => setCurrentItem({ ...currentItem, content: { ...currentItem.content!, en: e.target.value } })}
                rows={6}
                className="w-full mt-[6px] p-3 rounded-[9px] bg-black/25 border border-white/[0.12] outline-none text-[#e8e9ef] text-[13.5px] font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-[12px] text-[#9aa0ad] font-[600]">{t("Full Article Content (Bangla - Markdown/Text)", "মূল লেখা (বাংলা)", lang)}</label>
              <textarea
                title={t("Full Article Content (Bangla - Markdown/Text)", "মূল লেখা (বাংলা)", lang)}
                value={currentItem.content?.bn || ""}
                onChange={(e) => setCurrentItem({ ...currentItem, content: { ...currentItem.content!, bn: e.target.value } })}
                rows={6}
                className="w-full mt-[6px] p-3 rounded-[9px] bg-black/25 border border-white/[0.12] outline-none text-[#e8e9ef] text-[13.5px] font-mono"
              />
            </div>
          </div>

          {/* Action buttons */}
          <div className="pt-4 border-t border-white/[0.08] flex gap-3">
            <button
              onClick={handleSaveItem}
              className="px-5 h-[38px] rounded-full bg-[#e7b84b] text-[#1a1410] font-[650] text-[13.5px] hover:brightness-110 transition flex items-center gap-1 cursor-pointer"
            >
              <Check size={15} /> {t("Save", "সংরক্ষণ", lang)}
            </button>
            <button
              onClick={() => {
                setEditingIdx(null)
                setIsNew(false)
              }}
              className="px-5 h-[38px] rounded-full bg-white/[0.06] hover:bg-white/[0.1] text-[#d2d5de] font-[650] text-[13.5px] flex items-center gap-1 cursor-pointer transition"
            >
              <X size={15} /> {t("Cancel", "বাতিল", lang)}
            </button>
          </div>
        </div>
      ) : (
        // List View — always ordered by publish time, newest first
        <div className="space-y-3">
          <div className="flex items-start gap-2 px-1 text-[11.5px] text-[#7e8391] leading-relaxed">
            <CalendarClock size={13} className="mt-[2px] shrink-0 text-[#e7c879]" />
            <span>
              {t("Ordered automatically by publish time — the newest post always leads the blog page. A future time schedules the post, a draft stays hidden.",
                 "প্রকাশের সময় অনুযায়ী স্বয়ংক্রিয়ভাবে সাজানো — সবচেয়ে নতুন লেখা সবসময় ব্লগের শীর্ষে থাকবে। ভবিষ্যতের সময় দিলে শিডিউল হয়, ড্রাফট লুকানো থাকে।", lang)}
            </span>
          </div>
        <div className="glass rounded-[18px] p-4 space-y-3">
          {blogPosts.length === 0 ? (
            <div className="text-center py-6 text-[13.5px] text-[#7e8391]">
              {t("No blog posts created yet. Click 'Create New' to begin.", "এখনো কোনো ব্লগ পোস্ট তৈরি করা হয়নি। শুরু করতে 'নতুন ব্লগ তৈরি করুন' এ ক্লিক করুন।", lang)}
            </div>
          ) : (
            sortPosts(blogPosts as any).map((post: any) => {
              const idx = blogPosts.findIndex((b: any) => b.slug === post.slug)
              const status = postStatus(post)
              return (
              <div
                key={post.slug}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-[12px] bg-white/[0.02] border border-white/[0.05] hover:border-white/[0.1] transition"
              >
                <div className="min-w-0">
                  <div className="font-[650] text-[14.5px] text-[#e8e9ef] flex items-center gap-2 flex-wrap">
                    {post.title[lang]}
                    {status === "scheduled" && (
                      <span className="text-[10px] px-2 py-[2px] rounded-full bg-[#e7b84b]/12 text-[#e7c879] border border-[#e7b84b]/25 inline-flex items-center gap-1">
                        <CalendarClock size={10}/> {t("Scheduled","শিডিউলড",lang)}
                      </span>
                    )}
                    {status === "draft" && (
                      <span className="text-[10px] px-2 py-[2px] rounded-full bg-white/[0.06] text-[#9aa0ad] border border-white/10">
                        {t("Draft","ড্রাফট",lang)}
                      </span>
                    )}
                    {status === "published" && (
                      <span className="text-[10px] px-2 py-[2px] rounded-full bg-[#5a8a3a]/15 text-[#8fcf6a] border border-[#5a8a3a]/25 inline-flex items-center gap-1">
                        <Globe size={10}/> {t("Live","লাইভ",lang)}
                      </span>
                    )}
                  </div>
                  <div className="text-[12px] text-[#7e8391] mt-[3px] truncate">/{post.slug} · {formatPostDateTime(post, lang)} · {post.read}</div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleStartEdit(idx)}
                    className="px-3 py-[5px] rounded-full glass hover:bg-white/[0.06] text-[12px] font-[550] flex items-center gap-1 cursor-pointer transition text-[#e7c879]"
                  >
                    <Edit2 size={12} /> {t("Edit", "এডিট", lang)}
                  </button>
                  {status !== "published" && (
                    <button
                      onClick={async () => {
                        const next = [...blogPosts] as any[]
                        next[idx] = { ...next[idx], draft: false, publishedAt: new Date().toISOString(), date: new Date().toISOString().slice(0, 10) }
                        await updateBlogPosts(next)
                        toast.success(t("Published now", "এখনই প্রকাশিত হলো", lang))
                      }}
                      title={t("Publish now", "এখনই প্রকাশ করুন", lang)}
                      className="px-3 py-[5px] rounded-full bg-[#e7b84b]/12 border border-[#e7b84b]/30 hover:bg-[#e7b84b]/20 text-[12px] font-[550] text-[#e7c879] flex items-center gap-1 cursor-pointer transition"
                    >
                      <Globe size={12} /> {t("Publish now", "প্রকাশ করুন", lang)}
                    </button>
                  )}
                  <button
                    onClick={() => handleDeleteItem(idx)}
                    className="px-3 py-[5px] rounded-full bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 text-[12px] font-[550] text-red-400 cursor-pointer transition"
                  >
                    <Trash2 size={12} /> {t("Delete", "মুছুন", lang)}
                  </button>
                </div>
              </div>
              )
            })
          )}
        </div>
        </div>
      )}
    </div>
  )
}
