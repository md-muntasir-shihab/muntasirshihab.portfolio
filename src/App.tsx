import { BrowserRouter, Routes, Route, useLocation, Link, useParams, Navigate } from "react-router-dom"
import { useEffect, useState, useMemo, useContext, useRef, lazy, Suspense, Fragment } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { PageShell, PageTransition, MagicCard, ShimmerButton, SectionHeading, StatTicker, ThemeProvider, ThemeCtx, Navbar, Footer, ScrollProgress, BackToTop } from "./components/ui-kit"
import { type Lang, ADMIN_SLUG } from "./lib/data"
import { livePosts, sortPosts, isLive, formatPostDate, monthKey, monthLabel } from "./lib/blog"
import { StoreProvider, useStore, sanitize, ADMIN_2FA_PASSPHRASE } from "./lib/store"
import { supabase } from "./lib/supabase"
import { useAuth, AuthProvider, ADMIN_RECOVERY_DONE_KEY } from "./hooks/useAuth"
import { verifyTOTP, generateSecret, getOTPAuthURI, encryptSecret, decryptSecret } from "./lib/totp"

import { sendContactNotification, sendVisitorConfirmation, sendCvDownloadNotification } from "./lib/email"
import { toast, Toaster } from "sonner"
import { incrementCvDownload, getCvDownloadCount, incrementVisitorCount } from "./lib/upstash"

// ---- Code splitting -------------------------------------------------------
// Everything below is only needed on a specific screen. Loading these lazily
// keeps the first paint bundle small (previously >2 MB of JS on every page).
const GitHubLiveStats = lazy(() =>
  import("./components/GitHubLiveStats").then(m => ({ default: m.GitHubLiveStats }))
)
const AtsCvModal = lazy(() => import("./components/AtsCvModal"))
const ProfileEditor = lazy(() => import("./components/admin/ProfileEditor"))
const ExperienceManager = lazy(() => import("./components/admin/ExperienceManager"))
const EducationManager = lazy(() => import("./components/admin/EducationManager"))
const SkillsManager = lazy(() => import("./components/admin/SkillsManager"))
const ProjectsManager = lazy(() => import("./components/admin/ProjectsManager"))
const AchievementsManager = lazy(() => import("./components/admin/AchievementsManager"))
const ServicesManager = lazy(() => import("./components/admin/ServicesManager"))
const PageBackgroundsManager = lazy(() => import("./components/admin/PageBackgroundsManager"))
const SectionsManager = lazy(() => import("./components/admin/SectionsManager"))
const TestimonialsManager = lazy(() => import("./components/admin/TestimonialsManager"))
const ContactHireManager = lazy(() => import("./components/admin/ContactHireManager"))
const BlogManager = lazy(() => import("./components/admin/BlogManager"))
const CVManager = lazy(() => import("./components/admin/CVManager"))
const MediaManager = lazy(() => import("./components/admin/MediaManager"))
const AnalyticsDashboard = lazy(() => import("./components/admin/AnalyticsDashboard"))
const EmailManager = lazy(() => import("./components/admin/EmailManager"))
import { trackVisitor, sendDuration, trackCvDownload, getGeo } from "./lib/analytics"
import confetti from "canvas-confetti"
import {
  ArrowUpRight, Code2, Star, Calendar, Send, MapPin, Clock,
  ShieldCheck, Lock, UserCheck, Phone, Mail, MessageCircle, Menu, Bell, ChevronRight, ChevronDown, AlertTriangle,
  X, ChevronLeft, Globe, GraduationCap, Award, Download, FileText, Eye
} from "lucide-react"

// Social brand icons (inline SVG - brand-colored)
// If customLogo URL is provided, use the uploaded image instead.
function SocialIcon({name, size=20, customLogo}:{name:string, size?:number, customLogo?:string}){
  if(customLogo){
    return <img src={customLogo} alt={name} width={size} height={size} style={{width:size, height:size, objectFit:"contain"}} />
  }
  const s = {width:size, height:size, viewBox:"0 0 24 24", fill:"currentColor" as const}
  switch(name){
    case "GitHub": return <svg {...s}><path d="M12 .5C5.73.5.5 5.73.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55v-2.1c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.27-1.68-1.27-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.02 1.75 2.68 1.24 3.34.95.1-.74.4-1.24.72-1.53-2.56-.29-5.25-1.28-5.25-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.07 0 0 .97-.31 3.18 1.18.92-.26 1.92-.39 2.91-.39 1 0 1.99.13 2.92.39 2.2-1.49 3.17-1.18 3.17-1.18.63 1.6.23 2.78.11 3.07.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.41-5.27 5.69.41.36.78 1.07.78 2.16v3.2c0 .31.21.67.79.55C20.22 21.38 23.5 17.08 23.5 12 23.5 5.73 18.27.5 12 .5z"/></svg>
    case "LinkedIn": return <svg {...s}><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.15 1.45-2.15 2.95v5.66H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.38-1.85 3.61 0 4.28 2.38 4.28 5.47v6.27zM5.34 7.43a2.06 2.06 0 11-.01-4.12 2.06 2.06 0 01.01 4.12zm1.78 13.02H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.72V1.72C24 .77 23.2 0 22.22 0z"/></svg>
    case "Facebook": return <svg {...s}><path d="M24 12.07C24 5.4 18.62 0 12 0S0 5.4 0 12.07c0 6 4.39 10.98 10.13 11.85v-8.38H7.08v-3.47h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.97h-1.51c-1.49 0-1.95.93-1.95 1.88v2.26h3.32l-.53 3.47h-2.79v8.38C19.61 23.05 24 18.06 24 12.07z"/></svg>
    case "Instagram": return <svg {...s}><path d="M12 2.16c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.23.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.42.36 1.06.41 2.23.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.23-.22.56-.48.96-.9 1.38-.42.42-.82.68-1.38.9-.42.16-1.06.36-2.23.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.23-.41a3.72 3.72 0 01-1.38-.9 3.72 3.72 0 01-.9-1.38c-.16-.42-.36-1.06-.41-2.23C2.17 15.58 2.16 15.2 2.16 12s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.23.22-.56.48-.96.9-1.38.42-.42.82-.68 1.38-.9.42-.16 1.06-.36 2.23-.41C8.42 2.18 8.8 2.16 12 2.16zm0 1.62c-3.15 0-3.51.01-4.75.07-1 .05-1.54.21-1.9.35-.48.19-.82.41-1.18.77-.36.36-.58.7-.77 1.18-.14.36-.3.91-.35 1.9-.06 1.24-.07 1.6-.07 4.75s.01 3.51.07 4.75c.05 1 .21 1.54.35 1.9.19.48.41.82.77 1.18.36.36.7.58 1.18.77.36.14.91.3 1.9.35 1.24.06 1.6.07 4.75.07s3.51-.01 4.75-.07c1-.05 1.54-.21 1.9-.35.48-.19.82-.41 1.18-.77.36-.36.58-.7.77-1.18.14-.36.3-.91.35-1.9.06-1.24.07-1.6.07-4.75s-.01-3.51-.07-4.75c-.05-1-.21-1.54-.35-1.9a3.19 3.19 0 00-.77-1.18 3.19 3.19 0 00-1.18-.77c-.36-.14-.91-.3-1.9-.35-1.24-.06-1.6-.07-4.75-.07zm0 2.76a5.46 5.46 0 110 10.92 5.46 5.46 0 010-10.92zm0 1.62a3.84 3.84 0 100 7.68 3.84 3.84 0 000-7.68zm5.64-2.8a1.28 1.28 0 110 2.56 1.28 1.28 0 010-2.56z"/></svg>
    case "X": return <svg {...s}><path d="M18.24 2.25h3.3l-7.21 8.24 8.48 11.26h-6.64l-5.2-6.8-5.95 6.8H1.72l7.72-8.82L1.26 2.25h6.8l4.7 6.21 5.48-6.21zm-1.16 17.52h1.83L7.01 4.12H5.07l12.01 15.65z"/></svg>
    case "YouTube": return <svg {...s}><path d="M23.5 6.2a3.02 3.02 0 00-2.12-2.14C19.53 3.5 12 3.5 12 3.5s-7.53 0-9.38.56A3.02 3.02 0 00.5 6.2C0 8.07 0 12 0 12s0 3.93.5 5.8a3.02 3.02 0 002.12 2.14C4.47 20.5 12 20.5 12 20.5s7.53 0 9.38-.56a3.02 3.02 0 002.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.8zM9.6 15.6V8.4l6.24 3.6-6.24 3.6z"/></svg>
    case "Pinterest": return <svg {...s}><path d="M12 0C5.37 0 0 5.37 0 12c0 5.08 3.16 9.38 7.63 11.1-.1-.94-.2-2.38.04-3.41.22-.93 1.4-5.95 1.4-5.95s-.36-.72-.36-1.78c0-1.66.96-2.9 2.17-2.9 1.02 0 1.52.77 1.52 1.69 0 1.03-.66 2.58-1 4.01-.28 1.2.6 2.17 1.79 2.17 2.14 0 3.79-2.26 3.79-5.53 0-2.89-2.08-4.92-5.05-4.92-3.44 0-5.46 2.58-5.46 5.24 0 1.04.4 2.15.9 2.76.1.12.11.23.08.35l-.33 1.35c-.05.22-.18.27-.41.16-1.52-.71-2.47-2.93-2.47-4.72 0-3.85 2.8-7.38 8.07-7.38 4.24 0 7.53 3.02 7.53 7.04 0 4.21-2.66 7.61-6.34 7.61-1.24 0-2.4-.64-2.8-1.4l-.76 2.9c-.28 1.06-1.02 2.39-1.52 3.2C8.55 23.76 10.22 24 12 24c6.63 0 12-5.37 12-12S18.63 0 12 0z"/></svg>
    case "Behance": return <svg {...s}><path d="M22 7h-7V5h7v2zm1.7 9c-.3 1.7-1.3 2.9-3 3.5-1.5.5-3.3.3-4.6-.6-1.3-.9-2.1-2.4-2.1-4.3 0-1.9.7-3.4 2-4.4 1.2-.9 2.7-1.3 4.3-1.1 2.3.2 4 1.6 4.5 3.9.1.4.1.9.1 1.4H17c0 .7.3 1.2.8 1.6.5.3 1.1.4 1.7.3.5-.1.9-.3 1.2-.7h2.2l-.01-.01.01.01-.01-.01c-.1.2-.1.3-.2.4zM20 12.5c-.2-.6-.6-1-1.1-1.1-.6-.1-1.2-.1-1.7.3-.5.3-.8.8-.8 1.4h3.9c0-.2-.1-.4-.3-.6zM7.7 6H2v12h6.2c2.4 0 4.3-1 4.9-2.9.4-1.2.2-2.4-.4-3.3-.6-.8-1.6-1.3-2.8-1.3 1-.4 1.6-1.2 1.7-2.3.1-1.2-.6-2.1-1.7-2.4l-2.2-.2zm-2.8 2h2.8c.7 0 1.2.1 1.5.5.2.3.3.8.2 1.2-.1.4-.4.7-.8.9-.4.1-.9.2-1.5.2H4.9V8zm3.4 6.9c-.5.3-1.1.4-1.9.4H4.9V12h2.3c.9 0 1.5.2 1.9.6.3.3.5.8.5 1.3 0 .4-.1.8-.4 1z"/></svg>
    case "Dribbble": return <svg {...s}><path d="M12 0C5.37 0 0 5.37 0 12s5.37 12 12 12 12-5.37 12-12S18.63 0 12 0zm7.9 5.5c1.2 1.5 1.9 3.4 2 5.4-.3-.1-3.3-.7-6.3-.3-.1-.2-.1-.3-.2-.5-.2-.4-.4-.8-.6-1.3 3.3-1.4 4.8-3.3 5.1-3.3zm-1.4-1.2c-.2.3-1.6 2.1-4.8 3.3-1.5-2.7-3.1-5-3.3-5.3C11.5 2 12.7 2 13.9 2.3c1.7.4 3.3 1.1 4.6 2.1zm-7.7-1.6c.3.4 1.8 2.6 3.3 5.3-4.2 1.1-7.9 1.1-8.3 1.1.6-2.9 2.5-5.3 5-6.4zM2 12v-.3c.4 0 4.8.1 9.2-1.3.3.5.5 1 .7 1.5-.1 0-.2.1-.4.1-4.5 1.5-6.9 5.4-7.1 5.8C2.9 16.2 2 14.2 2 12zm3.3 6.8c.2-.4 2.6-4.2 7.1-5.7l.01-.01 1.9 5.2-7.1 5.2z"/></svg>
    case "Reddit": return <svg {...s}><path d="M12 0C5.38 0 0 5.38 0 12s5.38 12 12 12 12-5.38 12-12S18.62 0 12 0zm5.7 12.9c0 .3-.2.6-.6.6-.3 0-.6-.3-.6-.6 0-.3.3-.6.6-.6.3 0 .6.2.6.6zm-2.4-3.3c.4-.5 1-.7 1.6-.7 1.2 0 2.2 1 2.2 2.2 0 .7-.3 1.3-.9 1.7 0 .2.1.5.1.8 0 2.6-3 4.6-6.7 4.6s-6.7-2-6.7-4.6c0-.3 0-.5.1-.8-.5-.4-.9-1-.9-1.7 0-1.2 1-2.2 2.2-2.2.7 0 1.3.3 1.7.7.9-.6 2.1-1 3.5-1l.8-3.6c.1-.4.4-.6.8-.5l2.4.5c.2-.4.6-.7 1-.7.6 0 1.1.5 1.1 1.1s-.5 1.1-1.1 1.1c-.6 0-1.1-.4-1.1-.9l-2.2-.5-.7 3.3c1.4.1 2.5.4 3.4 1z"/></svg>
    case "WhatsApp": return <svg {...s}><path d="M17.5 14.4c-.3-.1-1.7-.8-1.9-.9-.3-.1-.5-.1-.7.1-.2.3-.7.9-.9 1.1-.2.2-.3.2-.6.1-.3-.1-1.2-.5-2.4-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6.1-.1.3-.3.4-.5.1-.2.2-.3.3-.5.1-.2 0-.4 0-.6-.1-.2-.7-1.6-.9-2.2-.2-.5-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4s-1 1-1 2.5c0 1.4 1 2.9 1.2 3.1.1.2 2 3 4.7 4.2.7.3 1.2.5 1.6.6.7.2 1.3.2 1.8.1.6-.1 1.7-.7 1.9-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.3zM12 2C6.5 2 2 6.5 2 12c0 1.8.5 3.5 1.4 5L2 22l5.1-1.4c1.4.8 3.1 1.2 4.9 1.2 5.5 0 10-4.5 10-10S17.5 2 12 2z"/></svg>
    case "Telegram": return <svg {...s}><path d="M11.9 20.3l3-4.1 6.3 4.6 1.6-18.6-20.6 7.7 6.6 2.4 1.7 5.5 1.4-3.9zm-.2-6.4l7.5-6.8-8.5 7.9-.1.01 1 3.1.1-4.2z"/></svg>
    case "Threads": return <svg {...s}><path d="M12 2.4c2.6 0 4.7.6 6.3 1.8 1.7 1.3 2.6 3.1 2.9 5.2-1.4-.5-3-.7-4.8-.5 0-.3-.1-.6-.3-.8-.4-.4-1-.6-1.7-.6-.9 0-1.6.3-2 .9-.5.6-.7 1.5-.7 2.6s.2 2 .7 2.6c.5.6 1.2.9 2.2.9 1.1 0 2-.2 2.7-.7.7-.4 1.2-1 1.6-1.8.3-.7.5-1.6.5-2.7h2c0 1.4-.3 2.5-.8 3.5-.5 1-1.3 1.8-2.3 2.4-1 .6-2.3.9-3.8.9-.8 0-1.5-.1-2.2-.3l.7 2.4c.5.2 1 .2 1.5.2 1.8 0 3.2-.4 4.2-1.3 1-.9 1.5-2.3 1.5-4.1h1.8c0 2.2-.7 4-2.2 5.3-1.4 1.3-3.2 1.9-5.5 1.9-.8 0-1.5-.1-2.3-.3C7 19.2 5.2 17.8 4.4 15.6 4 14.4 3.8 13.3 3.8 12S4 9.6 4.4 8.4c.8-2.2 2.6-3.6 5.3-4.1.8-.1 1.6-.2 2.3-.2zm0 1.8c-3.3 0-5.7 1.2-6.5 3.6-.4 1-.6 2.2-.6 4.2s.2 3.2.6 4.2c.8 2.4 3.2 3.6 6.5 3.6l.7-.1-.7-1.8c-.2 0-.4 0-.7 0-1.9 0-3.3-.8-4-2.3-.5-1-.7-2.2-.7-3.6s.2-2.6.7-3.6c.7-1.5 2.1-2.3 4-2.3 1.3 0 2.3.4 3 1.1.6.7.9 1.6 1 2.7-1.5-.1-2.8.1-3.8.7-1 .6-1.6 1.5-1.9 2.7-.2 1-.1 2 .3 2.8.4.8 1.1 1.4 2.1 1.8.7.2 1.5.3 2.3.2.6-.1 1.3-.3 1.8-.7-.3.4-.6.7-1 1-.6.4-1.4.6-2.4.6-1.3 0-2.3-.4-2.9-1.1-.6-.7-.8-1.7-.7-2.8.1-.7.3-1.3.8-1.7.4-.5 1.1-.7 1.8-.7s1.3.2 1.7.6c.4.4.7.9.8 1.5h.1c0-.8-.2-1.5-.5-2-.4-.6-1-1-2-1z"/></svg>
    case "Email": return <Mail size={size} />
    case "Phone": return <Phone size={size} />
    case "Upwork": return <svg {...s}><path d="M18.6 13c-.6 0-1.3-.1-2-.3v-6h1.6c.2 0 .3.1.4.2v3.9c.5.2.9.3 1.3.3.8 0 1.3-.4 1.3-1.2V6.7h1.6v5.8c0 1.6-.9 2.7-2.5 2.7-1 0-1.7-.4-2-1zM13.5 2.6v9.6c0 1-.4 1.5-1.2 1.5s-1.2-.5-1.2-1.5V2.6H9.4v9.6c0 .9.1 1.5.4 2-.5.2-1.1.4-1.8.4-2 0-3.4-1.6-3.4-4.1V6.7h1.6v3.8c0 1.7.9 2.6 2.2 2.6.8 0 1.4-.3 1.8-.8v-1.5h.1c.2.6.5 1 .9 1.4.3.3.7.5 1.1.6.4.1.8.2 1.2.2.2 0 .4 0 .6-.1.5 3 2.5 4.4 4.8 4.4.8 0 1.6-.2 2.2-.5l-.5-1.5c-.5.3-1.1.4-1.8.4-1.4 0-2.4-1.1-2.4-3.3V2.6h-2.5z"/></svg>
    case "Fiverr": return <svg {...s}><path d="M21 14.4c-.2 0-.5-.1-.7-.1-.6-.1-1.3-.2-1.8.1-.3.2-.4.5-.4 1v2.7h-3v-5.8h3.2c.4 0 .8 0 1.1.2.2.1.5.2.6.4.3.3.4.7.4 1.1 0 .6-.2 1-.8 1.2.5.2.8.7.8 1.3 0 .6-.3 1-1 1-.3 0-.5 0-.8-.2 0 .2-.1.4-.1.5v.4c-.1.8-.7 1.2-1.5 1.2-.9 0-1.5-.5-1.5-1.3v-3.6h-1.9v7H12v-7h-2v7h-3v-7H5.5v7h-3V8h2.6V4.8h3V8H10V4h3v4h3.8v1.7h-3.8v2.8h2.1c.6-1.8 2-2.6 3.9-2.6.8 0 1.5.1 2.1.3.5.2.9.4 1.3.8l-1.3 1.4c-.2-.2-.4-.3-.6-.4-.4-.2-.8-.2-1.2-.2-.7 0-1.2.2-1.6.8h2.3l-.1 2.1h.2c.3-.4.7-.6 1.2-.6.7 0 1.3.4 1.3 1.2 0 .5-.2.9-.5 1.1.4.3.6.7.6 1.2 0 .4-.2.7-.5 1z"/></svg>
    case "Freelancer": return <svg {...s}><path d="M3 15v4l3-3 3 3 5-5 4 4h3v-6l-3 3-4-4-4 4-3-3-4 4zm0-3v-3h2.3l2.6 2.6L5.4 12H3zm8.7-1.6l3 3L21 8l-3-3-6.3 6.2-3-3-2.3 2.3L9 13.3l2.7-2.9z"/></svg>
    case "Toptal": return <svg {...s}><path d="M20.3 11l-1.2-1.2c-.2-.2-.5-.3-.8-.3s-.6.1-.8.3l-2.6 2.6-1.2-1.2 2.6-2.6c.2-.2.3-.5.3-.8s-.1-.6-.3-.8L15.1 5.6c-.2-.2-.5-.3-.8-.3s-.6.1-.8.3l-2.6 2.6-5.8 5.8c-.2.2-.3.5-.3.8s.1.6.3.8l1.2 1.2c.2.2.5.3.8.3s.6-.1.8-.3l5.8-5.8 2.6-2.6c.2-.2.3-.5.3-.8zm-12 4.7l-1.2 1.2 1.3 1.3 1.2-1.2-1.3-1.3zm5.2-8.3l1.3 1.3 1.2-1.2-1.3-1.3-1.2 1.2z"/></svg>
    default: return <MessageCircle size={size}/>
  }
}

const t = (en:string, bn:string, lang:Lang)=> lang==='bn' ? bn : en

const SectionWrapper = ({ enabled, data, children }: { enabled: boolean, data?: any[], children: React.ReactNode }) => {
  if (!enabled || (data && data.length === 0)) return null
  return <>{children}</>
}

export default function App(){
  const [lang, setLang] = useState<Lang>(()=> (localStorage.getItem("rm_lang") as Lang) || "en")
  useEffect(()=>{ localStorage.setItem("rm_lang", lang); document.documentElement.lang = lang }, [lang])
  useEffect(()=>{
    // Analytics must never compete with the first paint. Wait until the
    // browser is idle (or 2.5s, whichever comes first) before firing the
    // visitor counter + geo lookup.
    let cancelled = false
    const start = () => {
      if (cancelled) return
      incrementVisitorCount().catch(err => console.warn("[Analytics] visitor count failed:", err))
      trackVisitor()
    }
    const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    let idleId: number | undefined
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    if (typeof w.requestIdleCallback === "function") {
      idleId = w.requestIdleCallback(start, { timeout: 2500 })
    } else {
      timeoutId = setTimeout(start, 2500)
    }

    window.addEventListener("beforeunload", sendDuration)
    window.addEventListener("pagehide", sendDuration)
    return () => {
      cancelled = true
      if (idleId !== undefined && typeof w.cancelIdleCallback === "function") w.cancelIdleCallback(idleId)
      if (timeoutId !== undefined) clearTimeout(timeoutId)
      window.removeEventListener("beforeunload", sendDuration)
      window.removeEventListener("pagehide", sendDuration)
    }
  }, [])
  return (
    <ThemeProvider>
      <AuthProvider>
        <StoreProvider>
          <MainContent lang={lang} setLang={setLang} />
          <Toaster
            position="top-right"
            richColors
            closeButton
            toastOptions={{
              style: { background: "#1a1a2e", color: "#e8e9ef", border: "1px solid rgba(255,255,255,0.08)" },
            }}
          />
        </StoreProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}

function MainContent({ lang, setLang }:{ lang:Lang, setLang:(l:Lang)=>void }){
  const { loading: storeLoading, profile } = useStore()

  useEffect(() => {
    if (!storeLoading && profile?.favicon) {
      const links = document.querySelectorAll("link[rel*='icon']")
      links.forEach(link => {
        link.setAttribute("href", profile.favicon || "")
      })
    }
  }, [storeLoading, profile?.favicon])

  // PERF: the public site renders instantly with the bundled defaults and
  // hydrates from Supabase in the background. Only the admin panel (which
  // edits that data) waits for the fetch, so it never edits stale values.

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/*" element={<PublicApp lang={lang} setLang={setLang} />} />
        <Route path={`/${ADMIN_SLUG}/*`} element={<AdminApp lang={lang} setLang={setLang} />} />
      </Routes>
    </BrowserRouter>
  )
}

function PanelFallback({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="min-h-[220px] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-[var(--muted)]">
        <span className="w-7 h-7 border-2 border-[var(--line)] border-t-[#e7b84b] rounded-full animate-spin" />
        <span className="text-[12px] font-mono">{label}</span>
      </div>
    </div>
  )
}

function ImageCarousel({ images }: { images: string[] }) {
  const [active, setActive] = useState(0)
  if (images.length === 0) {
    return (
      <div className="w-full aspect-[16/10] rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface-2)] flex flex-col items-center justify-center text-[var(--muted)]">
        <span className="text-[11px] font-mono">NO IMAGE AVAILABLE</span>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3 w-full">
      <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden border border-[var(--line)] bg-[var(--surface-2)] group">
        <img
          src={images[active]}
          alt={`Slide ${active}`}
          className="w-full h-full object-cover transition duration-300"
        />
        
        {images.length > 1 && (
          <>
            <button
              onClick={() => setActive((active - 1 + images.length) % images.length)}
              className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-8 sm:h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm border border-[var(--line)] transition opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer z-10"
              title="Previous Image"
              aria-label="Previous Image"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              onClick={() => setActive((active + 1) % images.length)}
              className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-8 sm:h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm border border-[var(--line)] transition opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer z-10"
              title="Next Image"
              aria-label="Next Image"
            >
              <ChevronRight size={18} />
            </button>
            <div className="absolute bottom-2.5 inset-x-0 flex items-center justify-center gap-2 z-10 py-2">
              {images.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setActive(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    active === idx ? "bg-[var(--ink)] w-5" : "w-3.5 bg-white/45 hover:bg-white/70"
                  }`}
                  title={`Go to image ${idx + 1}`}
                  aria-label={`Go to image ${idx + 1}`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto py-1 scrollbar-none">
          {images.map((img, idx) => (
            <button
              key={idx}
              onClick={() => setActive(idx)}
              className={`relative w-16 sm:w-20 aspect-[16/10] rounded-lg overflow-hidden border transition shrink-0 cursor-pointer ${
                active === idx ? "border-[var(--accent)] scale-[1.03] shadow-md shadow-none" : "border-[var(--line)] opacity-60 hover:opacity-100"
              }`}
            >
              <img src={img} alt={`Thumbnail ${idx}`} loading="lazy" decoding="async" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function ProjectModal({ project, onClose, lang }: { project: any; onClose: () => void; lang: Lang }) {
  const { theme } = useContext(ThemeCtx)
  const lt = theme === "light"
  const allImages = [project.img, ...(project.images || [])].filter(Boolean)

  useEffect(() => {
    document.body.style.overflow = "hidden"
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", onKey) }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-6 md:p-10">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/80 backdrop-blur-md"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ type: "spring", duration: 0.5 }}
        className={`overlay-scroll relative w-full max-w-4xl max-h-[92dvh] sm:max-h-[90dvh] overflow-y-auto rounded-[18px] sm:rounded-[24px] p-4 sm:p-7 md:p-9 shadow-2xl z-10 ${
          lt ? "bg-[var(--surface)] border border-[var(--line)] text-[var(--ink-2)]" : "bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)]"
        }`}
      >
        <button
          onClick={onClose}
          className={`absolute top-4 right-4 w-9 h-9 rounded-full flex items-center justify-center border transition cursor-pointer z-20 ${
            lt ? "border-[var(--line)] hover:opacity-85/20 text-[var(--muted)]" : "border-[var(--line)] hover:bg-[var(--surface-2)] text-[var(--muted)]"
          }`}
          title={t("Close", "বন্ধ করুন", lang)}
        >
          <X size={18} />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 mt-4">
          <div className="md:col-span-7 flex flex-col gap-4">
            <ImageCarousel images={allImages} />
          </div>

          <div className="md:col-span-5 flex flex-col justify-between h-full space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className={`text-[12px] font-mono px-2.5 py-[5px] rounded-full ${
                  lt ? "bg-[var(--surface-2)] text-[var(--accent)] border border-[var(--line)]" : "bg-[var(--surface-2)] border border-[var(--line)] text-[var(--accent)]"
                }`}>
                  {project.year}
                </span>
                <span className={`text-[12px] font-mono ${lt ? "text-[var(--muted)]" : "text-[var(--muted)]"}`}>
                  {project.featured ? t("Featured Project", "ফিচারড প্রজেক্ট", lang) : ""}
                </span>
              </div>

              <h2 className="text-[22px] sm:text-[26px] font-[750] tracking-[-0.015em] leading-tight">
                {project.title[lang]}
              </h2>

              <p className={`text-[14.5px] leading-relaxed font-[550] ${lt ? "text-[var(--muted)]" : "text-[var(--muted)]"}`}>
                {project.blurb[lang]}
              </p>

              {project.desc && (
                <div className={`text-[14px] leading-relaxed pt-2 border-t whitespace-pre-wrap ${
                  lt ? "border-[var(--line)]/30 text-[var(--muted)]" : "border-[var(--line)] text-[var(--muted)]"
                }`}>
                  {project.desc[lang]}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 pt-2">
                {(project.tags || []).map((tg: string) => (
                  <span
                    key={tg}
                    className={`text-[11px] px-2.5 py-[4px] rounded-full font-mono ${
                      lt ? "bg-[var(--surface-2)] text-[var(--accent)] border border-[var(--line)]" : "bg-[var(--surface-2)] border border-[var(--line)] text-[var(--accent)]"
                    }`}
                  >
                    {tg}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-4 border-t border-[var(--line)] sm:flex-nowrap">
              {project.link && (
                <a
                  href={project.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-[120px] px-4 h-10 rounded-xl bg-[var(--ink)] hover:opacity-85 text-black font-[650] text-[13.5px] flex items-center justify-center gap-1.5 transition shadow-lg shadow-none cursor-pointer"
                >
                  <Globe size={15} />
                  {t("Live Demo", "লাইভ ডেমো", lang)}
                </a>
              )}
              {project.github && (
                <a
                  href={project.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex-1 min-w-[120px] px-4 h-10 rounded-xl border font-[650] text-[13.5px] flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    lt ? "border-[var(--line)] hover:bg-[var(--surface-2)] text-[var(--accent)]" : "border-[var(--line-strong)] hover:bg-[var(--surface-2)] text-[var(--ink)]"
                  }`}
                >
                  <SocialIcon name="GitHub" size={15} />
                  {t("Source Code", "সোর্স কোড", lang)}
                </a>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  )
}

function BlogModal({ post, onClose, lang }: { post: any; onClose: () => void; lang: Lang }) {
  const { theme } = useContext(ThemeCtx)
  const lt = theme === "light"
  const allImages = [post.image, ...(post.images || [])].filter(Boolean)

  useEffect(() => {
    document.body.style.overflow = "hidden"
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", onKey) }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-6 md:p-10">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/80 backdrop-blur-md"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ type: "spring", duration: 0.5 }}
        className={`overlay-scroll relative w-full max-w-4xl max-h-[92dvh] sm:max-h-[90dvh] overflow-y-auto rounded-[18px] sm:rounded-[24px] p-4 sm:p-7 md:p-9 shadow-2xl z-10 ${
          lt ? "bg-[var(--surface)] border border-[var(--line)] text-[var(--ink-2)]" : "bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)]"
        }`}
      >
        <button
          onClick={onClose}
          className={`absolute top-4 right-4 w-9 h-9 rounded-full flex items-center justify-center border transition cursor-pointer z-20 ${
            lt ? "border-[var(--line)] hover:opacity-85/20 text-[var(--muted)]" : "border-[var(--line)] hover:bg-[var(--surface-2)] text-[var(--muted)]"
          }`}
          title={t("Close", "বন্ধ করুন", lang)}
        >
          <X size={18} />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 mt-4">
          <div className="md:col-span-7 flex flex-col gap-4">
            <ImageCarousel images={allImages} />
          </div>

          <div className="md:col-span-5 flex flex-col justify-between h-full space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className={`text-[12px] font-mono px-2.5 py-[5px] rounded-full ${
                  lt ? "bg-[var(--surface-2)] text-[var(--accent)] border border-[var(--line)]" : "bg-[var(--surface-2)] border border-[var(--line)] text-[var(--accent)]"
                }`}>
                  {post.date}
                </span>
                <span className={`text-[12px] font-mono ${lt ? "text-[var(--muted)]" : "text-[var(--muted)]"}`}>
                  {post.read}
                </span>
              </div>

              <h2 className="text-[22px] sm:text-[26px] font-[750] tracking-[-0.015em] leading-tight">
                {post.title[lang]}
              </h2>

              <p className={`text-[14.5px] leading-relaxed font-[550] ${lt ? "text-[var(--muted)]" : "text-[var(--muted)]"}`}>
                {post.excerpt[lang]}
              </p>

              {post.content && (
                <div className={`text-[14px] leading-relaxed pt-2 border-t whitespace-pre-wrap max-h-[300px] overflow-y-auto pr-2 ${
                  lt ? "border-[var(--line)]/30 text-[var(--muted)]" : "border-[var(--line)] text-[var(--muted)]"
                }`}>
                  {post.content[lang]}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 pt-2">
                {(post.tags || []).map((tg: string) => (
                  <span
                    key={tg}
                    className={`text-[11px] px-2.5 py-[4px] rounded-full font-mono ${
                      lt ? "bg-[var(--surface-2)] text-[var(--accent)] border border-[var(--line)]" : "bg-[var(--surface-2)] border border-[var(--line)] text-[var(--accent)]"
                    }`}
                  >
                    {tg}
                  </span>
                ))}
              </div>
            </div>
            
            <div className="pt-4 border-t border-[var(--line)] text-right">
              <Link
                to={`/blog/${post.slug}`}
                onClick={onClose}
                className="inline-flex px-5 h-10 rounded-xl bg-[var(--ink)] hover:opacity-85 text-black font-[650] text-[13.5px] items-center justify-center gap-1.5 transition shadow-lg shadow-none cursor-pointer"
              >
                {t("Read Full Post", "পুরো পোস্ট পড়ুন", lang)}
                <ArrowUpRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  )
}

function PublicApp({ lang, setLang }:{ lang:Lang, setLang:(l:Lang)=>void }){
  const location = useLocation()
  const [selectedProject, setSelectedProject] = useState<any | null>(null)
  const [selectedBlog, setSelectedBlog] = useState<any | null>(null)
  const { visibility } = useStore()

  // A section switched off in Admin → Site → Page Sections disappears from the
  // navbar (see Navbar) *and* from its own URL, so the toggle really means
  // "hidden", not just "hidden from the homepage".
  const gate = (key: keyof typeof visibility, node: React.ReactNode) =>
    visibility[key] === false ? <Navigate to="/" replace /> : node

  return (
    <div className="relative min-h-screen">
      <Navbar lang={lang} setLang={setLang} />
      
      <PageTransition>
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<HomePage lang={lang} setLang={setLang} onSelectProject={setSelectedProject} />} />
          <Route path="/about" element={<AboutPage lang={lang} setLang={setLang} />} />
          <Route path="/experience" element={gate("experience", <ExperiencePage lang={lang} setLang={setLang} />)} />
          <Route path="/skills" element={gate("skills", <SkillsPage lang={lang} setLang={setLang} />)} />
          <Route path="/projects" element={gate("projects", <ProjectsPage lang={lang} setLang={setLang} onSelectProject={setSelectedProject} />)} />
          <Route path="/blog" element={gate("blog", <BlogPage lang={lang} setLang={setLang} onSelectBlog={setSelectedBlog} />)} />
          <Route path="/blog/:slug" element={gate("blog", <BlogDetail lang={lang} setLang={setLang} />)} />
          <Route path="/testimonials" element={gate("testimonials", <TestimonialsPage lang={lang} setLang={setLang} />)} />
          <Route path="/recommendations" element={gate("recommendations", <RecommendationsPage lang={lang} setLang={setLang} />)} />
          <Route path="/hire-me" element={<Navigate to="/contact" replace />} />
          <Route path="/contact" element={<ContactPage lang={lang} setLang={setLang} />} />
          <Route path="/cv" element={<CvPage lang={lang} setLang={setLang} />} />
          <Route path="/cv/ats" element={<Suspense fallback={<PanelFallback label="Loading CV…" />}><AtsCvModal standalone={true} initialLang={lang} /></Suspense>} />
          <Route path="*" element={<NotFoundPage lang={lang} setLang={setLang} />} />
        </Routes>
      </PageTransition>
      
      <Footer lang={lang} />
      <ScrollProgress />
      <BackToTop />

      <AnimatePresence>
        {selectedProject && (
          <ProjectModal project={selectedProject} onClose={() => setSelectedProject(null)} lang={lang} />
        )}
        {selectedBlog && (
          <BlogModal post={selectedBlog} onClose={() => setSelectedBlog(null)} lang={lang} />
        )}
      </AnimatePresence>
    </div>
  )
}

/** Re-renders on an interval so a scheduled post appears by itself. */
function useNow(intervalMs = 60000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

// ================== HOME ==================
function HomePage({ lang, setLang, onSelectProject }:{lang:Lang,setLang:(l:Lang)=>void,onSelectProject:(p:any)=>void}){
  const {theme}=useContext(ThemeCtx); const lt=theme==="light"
  const { profile, hireMe, projects, tools, testimonials, visibility, pageBackgroundMap: bgMap } = useStore()
  return (
    <PageShell bg={bgMap["/"]} lang={lang} setLang={setLang}>
      <div className="overflow-x-hidden w-full">
        <section className="max-w-5xl mx-auto px-4 sm:px-5 md:px-8 pt-12 md:pt-16">
          <div className="grid lg:grid-cols-[1.3fr_.7fr] gap-10 lg:gap-14 items-start">
            <div>
              <div className="inline-flex items-center gap-2 text-[10.5px] font-mono uppercase tracking-[0.16em] text-[var(--muted)]">
                <span className={`w-1.5 h-1.5 rounded-full ${hireMe.available === false ? "bg-[#b9a06a]" : "bg-[#3f9d5a]"}` } />
                {hireMe.available === false
                  ? t("Not taking new work right now", "এই মুহূর্তে নতুন কাজ নিচ্ছি না", lang)
                  : t(hireMe.status.en, hireMe.status.bn, lang)}
              </div>

              <h1 className="mt-6 h-display text-[40px] sm:text-[52px] md:text-[60px] text-[var(--ink)]">
                {profile.firstName} {profile.lastName}
              </h1>

              <div className="mt-4 text-[15.5px] md:text-[17px] text-[var(--muted)]">
                <Typewriter lines={profile.roleLines[lang]} />
              </div>

              <p className="mt-6 max-w-[540px] text-[14.5px] md:text-[15px] leading-[1.8] text-[var(--muted)]">
                {profile.bioShort[lang]}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-2.5">
                <Link to="/cv"><ShimmerButton><Download size={15}/> {t("Download CV","CV ডাউনলোড",lang)}</ShimmerButton></Link>
                <Link to="/projects" className="inline-flex items-center gap-2 h-10 px-4 rounded-[6px] border border-[var(--line-strong)] text-[13.5px] text-[var(--ink)] hover:border-[var(--ink)] transition-colors">
                  {t("View work","কাজ দেখুন",lang)} <ArrowUpRight size={15}/>
                </Link>
                <Link to="/contact" className="inline-flex items-center gap-1.5 h-10 px-2 text-[13.5px] text-[var(--muted)] hover:text-[var(--ink)] transition-colors">
                  {t("Hire me","নিয়োগ করুন",lang)}
                </Link>
              </div>

              <div className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-[12.5px] text-[var(--muted)]">
                <span className="flex items-center gap-1.5"><MapPin size={13}/> {profile.location[lang]}</span>
                <span className="flex items-center gap-1.5"><Clock size={13}/> GMT+6</span>
                <span className="flex items-center gap-1.5"><Code2 size={13}/> {t("Graphics & Web","গ্রাফিক্স ও ওয়েব",lang)}</span>
              </div>
            </div>

            <div>
              <div className="aspect-[4/5] rounded-[12px] border border-[var(--line)] bg-[var(--surface-2)] overflow-hidden">
                {profile.avatar ? (
                  <img src={profile.avatar} alt={profile.name.en} decoding="async" fetchPriority="high" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <span className="text-[64px] font-semibold tracking-tight text-[var(--line-strong)]">MS</span>
                  </div>
                )}
              </div>
              <div className="mt-4 text-[12.5px] leading-relaxed text-[var(--muted)]">
                {t("Currently studying: ","বর্তমানে অধ্যয়নরত: ",lang)}
                <span className="text-[var(--ink)]">{profile.currentlyWorkingOn[lang]}</span>
              </div>
            </div>
          </div>
        </section>
        <section className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 mt-14">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            {profile.stats.map((s,i)=> <StatTicker key={i} value={s.value} label={s.label[lang]} />)}
          </div>
        </section>
        <SectionWrapper enabled={visibility.projects} data={projects.filter(p=>p.featured)}>
          <section className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 mt-16">
            <SectionHeading kicker={t("Selected work","নির্বাচিত কাজ",lang)} title={t("Featured Projects","ফিচারড প্রজেক্ট",lang)} right={<Link to="/projects" className={`text-[13px] flex items-center gap-1 ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{t("View all","সবগুলো দেখুন",lang)} <ArrowUpRight size={15}/></Link>} />
            <div className="grid md:grid-cols-3 gap-5">
              {projects.filter(p=>p.featured).map(pr=>(
                <div key={pr.id} className="cursor-pointer" onClick={() => onSelectProject(pr)}>
                  <MagicCard>
                    <div className={`text-[11px] font-mono ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{pr.year}</div>
                    <div className={`text-[18px] font-[660] mt-2 tracking-[-0.012em] ${lt?"text-[var(--ink)]":""}`}>{pr.title[lang]}</div>
                    <div className={`text-[13.6px] mt-2 leading-relaxed ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{pr.blurb[lang]}</div>
                    <div className="flex flex-wrap gap-[8px] mt-4 text-[11px]">
                      {pr.tags.map(tg=><span key={tg} className={`px-[10px] py-[5px] rounded-full ${lt?"bg-[var(--surface-2)] text-[var(--accent)] border border-[var(--line)]":"bg-[var(--surface-2)] border border-[var(--line)] text-[var(--accent)]"}`}>{tg}</span>)}
                    </div>
                  </MagicCard>
                </div>
              ))}
            </div>
          </section>
        </SectionWrapper>
        <section className={`mt-16 overflow-hidden border-y py-6 ${lt?"border-[var(--line)] bg-[var(--surface-2)]":"border-white/[0.065] bg-[var(--surface)]"}`}>
          <div className="marquee-track flex gap-10 whitespace-nowrap will-change-transform" style={{width:"200%"}}>
            {[...tools,...tools].map((tl,i)=>(<span key={i} className={`text-[13.6px] font-mono ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>&#9670; {tl}</span>))}
          </div>
        </section>
        <SectionWrapper enabled={visibility.testimonials} data={testimonials}>
          <section className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 mt-16">
            <SectionHeading kicker={t("Feedback","প্রতিক্রিয়া",lang)} title={t("What people say","মানুষ যা বলে",lang)} />
            <div className="grid md:grid-cols-2 gap-5">
              {testimonials.map((tm,idx)=>(
                <MagicCard key={idx}>
                  <div className="flex items-center gap-1 text-[var(--accent)] mb-3">{Array.from({length:5}).map((_,i)=><Star key={i} size={13} className="text-[var(--accent)]" fill="currentColor"/>)}</div>
                  <div className={`text-[15.3px] leading-relaxed ${lt?"text-[var(--ink-2)]":"text-[var(--muted)]"}`}>"{tm.text[lang]}"</div>
                  <div className={`mt-4 text-[13px] ${lt?"text-[var(--muted)]":"text-[#a6adbd]"}`}>— {tm.name}, <span className={lt?"text-[var(--accent)]":"text-[var(--accent)]"}>{tm.role[lang]}</span></div>
                </MagicCard>
              ))}
            </div>
            <div className="text-center mt-7">
              <Link to="/testimonials" className={`inline-flex items-center gap-2 text-[13.5px] ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{t("See all testimonials","সকল প্রশংসাপত্র দেখুন",lang)} <ArrowUpRight size={15}/></Link>
            </div>
          </section>
        </SectionWrapper>
      </div>
    </PageShell>
  )
}

function Typewriter({ lines }:{lines:string[]}){
  const [idx,setIdx]=useState(0)
  const [sub,setSub]=useState(0)
  const [del,setDel]=useState(false)
  useEffect(()=>{
    const current = lines[idx % lines.length]
    const timeout = setTimeout(()=>{
      if(!del){ if(sub < current.length) setSub(sub+1); else setTimeout(()=>setDel(true), 1250) }
      else { if(sub>0) setSub(sub-1); else { setDel(false); setIdx((idx+1)%lines.length) } }
    }, del ? 24 : 42)
    return ()=>clearTimeout(timeout)
  }, [sub,del,idx,lines])
  return <span className="font-mono">{lines[idx % lines.length].slice(0,sub)}<span className="text-[var(--accent)] animate-pulse">|</span></span>
}
// ============ ABOUT ============
function AboutPage({lang,setLang}:{lang:Lang,setLang:(l:Lang)=>void}){
  const {theme}=useContext(ThemeCtx); const lt=theme==="light"
  const { profile, education, achievements, visibility: sectionVisibility, pageBackgroundMap: bgMap } = useStore()
  return (
    <PageShell bg={bgMap["/about"]} lang={lang} setLang={setLang} title={t("About Me","আমার সম্পর্কে",lang)} subtitle={t("MD MUNTASIR SHIHAB | Panchagarh","মোঃ মুনতাসির শিহাব | পঞ্চগড়",lang)}>
      <div className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 mt-8 grid lg:grid-cols-[1.05fr_.95fr] gap-10">
        <div className="space-y-6">
          <MagicCard>
            <div className={`text-[12px] font-mono mb-3 ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{t("BIO","পরিচিতি",lang)}</div>
            <p className={`text-[16.6px] leading-relaxed ${lt?"text-[var(--ink-2)]":"text-[var(--muted)]"}`}>{profile.bioLong[lang]}</p>
            <div className="grid sm:grid-cols-3 gap-4 mt-7 text-[13px]">
              <div><div className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Location","লোকেশন",lang)}</div><div className={`mt-1 ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{profile.location[lang]}</div></div>
              <div><div className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Email","ইমেইল",lang)}</div><div className={`mt-1 ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{profile.email}</div></div>
              <div><div className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Languages","ভাষা",lang)}</div><div className={`mt-1 ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{t("Bangla & English","বাংলা ও ইংরেজি",lang)}</div></div>
            </div>
          </MagicCard>
          <MagicCard>
            <div className={`text-[12px] font-mono mb-4 ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{t("PERSONAL DETAILS","ব্যক্তিগত তথ্য",lang)}</div>
            <div className={`grid sm:grid-cols-2 gap-x-6 gap-y-3 text-[13.5px] ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>
              <div><span className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Date of Birth:","জন্ম তারিখ:",lang)}</span> <strong className={lt?"text-[var(--accent)]":"text-[var(--accent)]"}>{profile.personalDetails.dob[lang]}</strong></div>
              <div><span className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Blood Group:","রক্তের গ্রুপ:",lang)}</span> <strong className={lt?"text-[var(--accent)]":"text-[var(--accent)]"}>{profile.personalDetails.bloodGroup}</strong></div>
              <div><span className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Gender:","লিঙ্গ:",lang)}</span> {profile.personalDetails.gender[lang]}</div>
              <div><span className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Nationality:","জাতীয়তা:",lang)}</span> {profile.personalDetails.nationality[lang]}</div>
              <div><span className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Religion:","ধর্ম:",lang)}</span> {profile.personalDetails.religion[lang]}</div>
              <div><span className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Marital Status:","বৈবাহিক অবস্থা:",lang)}</span> {profile.personalDetails.maritalStatus[lang]}</div>
              <div><span className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Birth Place:","জন্মস্থান:",lang)}</span> {profile.personalDetails.placeOfBirth[lang]}</div>
              <div><span className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Occupation:","বর্তমান পেশা:",lang)}</span> {profile.personalDetails.occupation[lang]}</div>
            </div>
            <div className={`mt-5 pt-4 border-t text-[13px] space-y-3 ${lt?"border-[var(--line)]":"border-[var(--line)]"}`}>
              <div><div className={`font-mono text-[11.5px] uppercase ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{t("Academic Info:","একাডেমিক তথ্য:",lang)}</div><div className={`mt-1 ${lt?"text-[var(--ink-2)]":"text-[var(--muted)]"}`}>{profile.personalDetails.academicStatus[lang]} ({profile.personalDetails.department[lang]} Dept, {profile.personalDetails.university[lang]})</div></div>
              <div><div className={`font-mono text-[11.5px] uppercase ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{t("Present Address:","বর্তমান ঠিকানা:",lang)}</div><div className={`mt-1 ${lt?"text-[var(--ink-2)]":"text-[var(--muted)]"}`}>{profile.personalDetails.presentAddress[lang]}</div></div>
              <div><div className={`font-mono text-[11.5px] uppercase ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{t("Permanent Address:","স্থায়ী ঠিকানা:",lang)}</div><div className={`mt-1 ${lt?"text-[var(--ink-2)]":"text-[var(--muted)]"}`}>{profile.personalDetails.permanentAddress[lang]}</div></div>
            </div>
          </MagicCard>
        </div>
        <div className="space-y-6">
          {/* Education Section */}
          <div className={`p-6 rounded-[22px] border relative overflow-hidden transition-all duration-300 ${
            lt ? "bg-white/40 border-[var(--line)] shadow-sm" : "bg-black/30 border-[var(--line)] backdrop-blur-md"
          }`}>
            <div className="flex items-center gap-2.5 mb-6">
              <div className={`p-2 rounded-lg ${lt ? "bg-[var(--ink)]/10 text-[var(--accent)]" : "bg-[var(--ink)]/20 text-[var(--accent)]"}`}>
                <GraduationCap size={20} />
              </div>
              <div className={`text-[13px] font-mono tracking-wider uppercase ${lt ? "text-[var(--accent)]" : "text-[var(--accent)]"}`}>
                {t("EDUCATION", "শিক্ষাগত যোগ্যতা", lang)}
              </div>
            </div>

            <div className="relative pl-5 border-l-2 border-dashed border-[var(--accent)]/30 space-y-6 ml-3">
              {education.map((ed, idx) => (
                <motion.div
                  key={`${ed.school}-${ed.period}`}
                  initial={{ opacity: 0, x: -15 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: idx * 0.1 }}
                  className="relative group"
                >
                  {/* Outer dot indicator */}
                  <div className={`absolute -left-[30px] top-1.5 w-4.5 h-4.5 rounded-full border-2 transition-all duration-300 flex items-center justify-center ${
                    lt 
                      ? "bg-white border-[var(--accent)] group-hover:bg-[var(--accent)]" 
                      : "bg-[var(--surface)] border-[#e4c274] group-hover:bg-[#e4c274]"
                  }`}>
                    <div className="w-1.5 h-1.5 rounded-full bg-current opacity-60" />
                  </div>

                  <div className={`p-4 rounded-[14px] border transition-all duration-300 ${
                    lt 
                      ? "bg-white/60 border-[var(--line)]/60 group-hover:border-[var(--accent)]/40 group-hover:shadow-md" 
                      : "bg-white/[0.02] border-white/[0.04] group-hover:border-[var(--line-strong)] group-hover:bg-[var(--surface-2)] group-hover:shadow-[0_8px_30px_rgb(0,0,0,0.2)]"
                  }`}>
                    <div className={`text-[16px] font-[650] tracking-tight leading-snug transition-colors duration-300 ${
                      lt ? "text-[var(--ink)] group-hover:text-[var(--accent)]" : "text-[var(--ink)] group-hover:text-[var(--accent)]"
                    }`}>
                      {ed.degree[lang]}
                    </div>
                    <div className={`text-[13.5px] font-[550] mt-1 ${lt ? "text-[var(--accent)]" : "text-[var(--accent)]"}`}>
                      {ed.school}
                    </div>
                    <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 mt-2 text-[12.5px] ${lt ? "text-[var(--muted)]" : "text-[var(--muted)]"}`}>
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-[600] ${
                        lt ? "bg-black/5 text-[var(--muted)]" : "bg-[var(--surface-2)] text-[var(--muted)]"
                      }`}>
                        {ed.period}
                      </span>
                      {ed.note && ed.note[lang] && (
                        <>
                          <span className="opacity-40">•</span>
                          <span>{ed.note[lang]}</span>
                        </>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          {/* Achievements Section */}
          <SectionWrapper enabled={sectionVisibility.achievements} data={achievements}>
            <div className={`p-6 rounded-[22px] border relative overflow-hidden transition-all duration-300 ${
              lt ? "bg-white/40 border-[var(--line)] shadow-sm" : "bg-black/30 border-[var(--line)] backdrop-blur-md"
            }`}>
              <div className="flex items-center gap-2.5 mb-6">
                <div className={`p-2 rounded-lg ${lt ? "bg-[var(--ink)]/10 text-[var(--accent)]" : "bg-[var(--ink)]/20 text-[var(--accent)]"}`}>
                  <Award size={20} />
                </div>
                <div className={`text-[13px] font-mono tracking-wider uppercase ${lt ? "text-[var(--accent)]" : "text-[var(--accent)]"}`}>
                  {t("ACHIEVEMENTS", "অর্জনসমূহ", lang)}
                </div>
              </div>

              <div className="grid gap-3.5">
                {achievements.map((a, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.4, delay: idx * 0.08 }}
                    whileHover={{ scale: 1.015, x: 4 }}
                    className={`flex items-start gap-3.5 p-4 rounded-[14px] border transition-all duration-300 cursor-default group ${
                      lt
                        ? "bg-white/60 border-[var(--line)]/60 hover:border-[var(--accent)]/40 hover:bg-white hover:shadow-sm"
                        : "bg-white/[0.02] border-white/[0.04] hover:border-[var(--line-strong)] hover:bg-[var(--surface-2)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.15)]"
                    }`}
                  >
                    <div className={`p-2 rounded-lg transition-transform duration-300 group-hover:rotate-12 ${
                      lt ? "bg-[var(--ink)]/8 text-[var(--accent)]" : "bg-[var(--ink)]/12 text-[var(--accent)]"
                    }`}>
                      <Star size={16} className="fill-current" />
                    </div>
                    <div className={`text-[14px] leading-relaxed transition-colors duration-300 ${
                      lt ? "text-[var(--ink-2)] group-hover:text-[var(--ink)]" : "text-[var(--muted)] group-hover:text-[var(--ink)]"
                    }`}>
                      {a[lang]}
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </SectionWrapper>

          {/* Open to Work status pill */}
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className={`rounded-[18px] px-5 py-4 flex items-center gap-3 border transition-all duration-300 ${
              lt 
                ? "bg-[#e8f5e8] border-[#c5e3c5] hover:shadow-sm" 
                : "bg-emerald-500/5 border-emerald-500/10 hover:border-emerald-500/20"
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-[#3f9d5a] shadow-[0_0_14px_rgba(91,208,122,.6)] animate-pulse" />
            <span className={`text-[13.5px] font-[550] ${lt ? "text-[#3d7a3d]" : "text-[#c5d9c7]"}`}>
              {t("Open to work | Remote / Hybrid | GMT+6", "কাজের জন্য উন্মুক্ত | রিমোট / হাইব্রিড | GMT+6", lang)}
            </span>
          </motion.div>
        </div>
      </div>
    </PageShell>
  )
}

// ============ EXPERIENCE ============
function ExperiencePage({lang,setLang}:{lang:Lang,setLang:(l:Lang)=>void}){
  const { experience, pageBackgroundMap: bgMap } = useStore()
  return (
    <PageShell bg={bgMap["/experience"]} lang={lang} setLang={setLang} title={t("Experience","অভিজ্ঞতা",lang)} subtitle="2022 — Present">
      <div className="max-w-4xl mx-auto px-4 sm:px-5 md:px-8 mt-10 relative">
        <div className="absolute left-[18px] md:left-1/2 top-0 bottom-0 w-[2px] bg-gradient-to-b from-yellow-500/40 via-yellow-500/14 to-transparent -translate-x-1/2" />
        <div className="space-y-10">
          {experience.map((ex,i)=>(
            <motion.div key={ex.id} initial={{opacity:0, y:18}} whileInView={{opacity:1, y:0}} viewport={{once:true}} transition={{duration:.44, delay:i*0.07}}
              className={`relative md:w-[calc(50%-34px)] ${i%2===0 ? 'md:mr-auto' : 'md:ml-auto'}`}>
              <MagicCard>
                <div className="text-[11.5px] font-mono text-[var(--accent)]">{ex.period} | {ex.location}</div>
                <div className="text-[18.5px] font-[700] mt-[6px]">{ex.role[lang]}</div>
                <div className="text-[14px] text-[var(--accent)]">{ex.company}</div>
                <ul className="mt-3 space-y-[7px] text-[13.8px] list-disc pl-5">{ex.bullets[lang].map((b:string, bi:number)=><li key={bi}>{b}</li>)}</ul>
                <div className="flex flex-wrap gap-2 mt-4">{(ex.tags || []).map(tg=> <span key={tg} className="text-[11px] px-[10px] py-[4px] rounded-full bg-[var(--surface-2)] border border-[var(--line)] text-[var(--accent)]">{tg}</span>)}</div>
              </MagicCard>
            </motion.div>
          ))}
        </div>
      </div>
    </PageShell>
  )
}

// ============ SKILLS ============
function SkillsPage({lang,setLang}:{lang:Lang,setLang:(l:Lang)=>void}){
  const {theme}=useContext(ThemeCtx); const lt=theme==="light"
  const { skills, tools, pageBackgroundMap: bgMap } = useStore()
  const [cat,setCat]=useState<"all"|"dev"|"design">("all")
  const filtered = useMemo(()=> cat==="all" ? skills : skills.filter(s=>s.cat===cat), [skills, cat])
  return (
    <PageShell bg={bgMap["/skills"]} lang={lang} setLang={setLang} title={t("Skills & Technologies","দক্ষতা ও টেকনোলজি",lang)} subtitle={t("Design | Statistics | Web","ডিজাইন | পরিসংখ্যান | ওয়েব",lang)}>
      <div className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 mt-8">
        <div className="flex gap-2 mb-7 text-[13px]">
          {([["all",t("All","সব",lang)],["dev",t("Technical","টেকনিক্যাল",lang)],["design",t("Design","ডিজাইন",lang)]] as const).map(([k,label])=>(
            <button key={k} onClick={()=>setCat(k as any)} className={`px-4 py-[9px] rounded-full border ${cat===k?(lt?"border-[var(--line)] bg-[var(--surface-2)] text-[var(--accent)]":"border-yellow-500/50 bg-yellow-500/7 text-[var(--accent)]"):(lt?"border-[var(--line)] text-[var(--muted)]":"border-[var(--line)] text-[#b9beca]")}`}>{label}</button>
          ))}
        </div>
        <div className="grid md:grid-cols-2 gap-5">
          {filtered.map(s=>(
            <div key={s.name} className={`rounded-[16px] px-5 py-4 ${lt?"bg-[var(--surface)] border border-[var(--line)]":"glass"}`}>
              <div className="flex items-center justify-between text-[14px]"><div className="font-[550]">{s.name}</div><div className={`font-mono text-[12.5px] ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{s.level}%</div></div>
              <div className={`h-[8px] rounded-full mt-3 overflow-hidden ${lt?"bg-[var(--line)]":"bg-white/[0.07]"}`}>
                <motion.div initial={{width:0}} whileInView={{width: `${s.level}%`}} viewport={{once:true}} transition={{duration:1.1, ease:"easeOut"}}
                  className="h-full rounded-full" style={{background:"linear-gradient(90deg,#f7d98a,#d9a43d)"}}/>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-10">
          <div className={`text-[12px] font-mono mb-3 ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{t("TOOLBELT","টুলসমূহ",lang)}</div>
          <div className="flex flex-wrap gap-[10px]">
            {tools.map(tl=> <span key={tl} className={`px-[13px] py-[8px] rounded-full text-[12.8px] transition-colors ${lt?"bg-[var(--surface-2)] text-[var(--accent)] border border-[var(--line)]":"glass text-[var(--muted)] hover:border-yellow-500/30"}`}>{tl}</span>)}
          </div>
        </div>
      </div>
    </PageShell>
  )
}

// ============ PROJECTS + GITHUB (merged) ============
function ProjectsPage({lang,setLang,onSelectProject}:{lang:Lang,setLang:(l:Lang)=>void,onSelectProject:(p:any)=>void}){
  const {theme}=useContext(ThemeCtx); const lt=theme==="light"
  const { projects, pageBackgroundMap: bgMap } = useStore()
  const [tab, setTab] = useState<"projects"|"github">("projects")
  return (
    <PageShell bg={bgMap["/projects"]} lang={lang} setLang={setLang} title={t("Projects","প্রজেক্ট",lang)} subtitle={t("Portfolio | Open Source","পোর্টফোলিও | ওপেন সোর্স",lang)}>
      <div className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 mt-6">
        <div className="flex gap-2 mb-7 text-[13.5px]">
          <button onClick={()=>setTab("projects")} className={`px-5 py-[9px] rounded-full border font-[550] ${tab==="projects"?(lt?"border-[var(--line)] bg-[var(--surface-2)] text-[var(--accent)]":"border-yellow-500/50 bg-yellow-500/7 text-[var(--accent)]"):(lt?"border-[var(--line)] text-[var(--muted)]":"border-[var(--line)] text-[var(--muted)]")}`}>{t("Projects","প্রজেক্ট",lang)}</button>
          <button onClick={()=>setTab("github")} className={`px-5 py-[9px] rounded-full border font-[550] ${tab==="github"?(lt?"border-[var(--line)] bg-[var(--surface-2)] text-[var(--accent)]":"border-yellow-500/50 bg-yellow-500/7 text-[var(--accent)]"):(lt?"border-[var(--line)] text-[var(--muted)]":"border-[var(--line)] text-[var(--muted)]")}`}>{t("GitHub Stats","গিটহাব পরিসংখ্যান",lang)}</button>
        </div>
        {tab==="projects" && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {projects.map(pr=>(
              <div key={pr.id} className="cursor-pointer" onClick={() => onSelectProject(pr)}>
                <MagicCard className="group h-full">
                  <div className={`aspect-[16/9.7] rounded-[14px] relative overflow-hidden ${lt?"bg-[var(--surface-2)] border border-[var(--line)]":"bg-[var(--surface)] border border-[var(--line)]"}`}>
                    {pr.img && <img src={pr.img} alt={pr.title[lang]} loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover transition-transform group-hover:scale-105" />}
                    <div className="absolute inset-0 opacity-[.28]" style={{background:"linear-gradient(125deg, rgba(231,184,75,.22), transparent 55%)"}}/>
                    <div className={`absolute top-3 left-3 text-[11px] font-mono px-2 py-[4px] rounded-full ${lt?"bg-white/60 border border-[var(--line)] text-[var(--accent)]":"bg-[var(--surface-2)] border border-[var(--line)] text-[var(--accent)]"}`}>{pr.year}</div>
                    <div className="absolute bottom-3 right-3"><ArrowUpRight size={17} className="text-[var(--accent)] opacity-80 group-hover:translate-x-[2px] group-hover:-translate-y-[2px] transition-transform"/></div>
                  </div>
                  <div className="mt-[14px] text-[17px] font-[650] tracking-[-0.011em]">{pr.title[lang]}</div>
                  <div className={`text-[13.5px] mt-[6px] leading-relaxed ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{pr.blurb[lang]}</div>
                  <div className="flex flex-wrap gap-[7px] mt-[12px]">{(pr.tags || []).map(tag=><span key={tag} className={`text-[11px] px-[9px] py-[4px] rounded-full ${lt?"bg-[var(--surface-2)] text-[var(--accent)] border border-[var(--line)]":"bg-[var(--surface-2)] border border-white/[0.076] text-[var(--accent)]"}`}>{tag}</span>)}</div>
                </MagicCard>
              </div>
            ))}
          </div>
        )}
        {tab==="github" && (
          <Suspense fallback={<div className="glass rounded-[18px] p-8 text-center text-[13px] text-[var(--muted)]">Loading GitHub stats…</div>}>
            <GitHubLiveStats lang={lang} light={lt} />
          </Suspense>
        )}
      </div>
    </PageShell>
  )
}

// ============ BLOG ============
function BlogPage({lang,setLang,onSelectBlog}:{lang:Lang,setLang:(l:Lang)=>void,onSelectBlog:(b:any)=>void}){
  const { blogPosts, pageBackgroundMap: bgMap } = useStore()
  // Sorting, "is it live yet?" and the newspaper lead story all come from the
  // post's publish timestamp — nothing has to be arranged by hand.
  const now = useNow(60000)
  const posts = livePosts(blogPosts, now)
  const [lead, ...rest] = posts

  // group the remaining stories by month so the page reads like a paper
  const groups: { key: string; label: string; posts: typeof rest }[] = []
  for (const post of rest) {
    const key = monthKey(post)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.posts.push(post)
    else groups.push({ key, label: monthLabel(post, lang), posts: [post] })
  }

  const today = new Date(now).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric" })

  return (
    <PageShell bg={bgMap["/blog"]} lang={lang} setLang={setLang} title={t("Blog","ব্লগ",lang)} subtitle={t("Articles & Notes","লেখালেখি ও নোটস",lang)}>
      <div className="max-w-5xl mx-auto px-4 sm:px-5 md:px-8 mt-8">
        {/* masthead — newest story is always in the top slot */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <div className="kicker">{t("JOURNAL","জার্নাল",lang)}</div>
          <div className="text-[11px] font-mono text-[var(--muted)]">{today}</div>
        </div>

        {posts.length === 0 ? (
          <div className="glass rounded-[14px] px-6 py-16 text-center mt-8">
            <div className="text-[16px] font-[600] text-[var(--ink)]">{t("No articles published yet.","এখনো কোনো লেখা প্রকাশিত হয়নি।",lang)}</div>
            <div className="text-[13px] text-[var(--muted)] mt-2">{t("Published posts appear here automatically, newest first.","প্রকাশিত লেখা এখানে স্বয়ংক্রিয়ভাবে নতুন থেকে পুরোনো ক্রমে আসবে।",lang)}</div>
          </div>
        ) : (
          <>
            {/* LEAD STORY */}
            <article
              onClick={() => onSelectBlog(lead)}
              className="group grid lg:grid-cols-[1.3fr_1fr] gap-6 lg:gap-10 items-start mt-7 cursor-pointer"
            >
              {lead.image ? (
                <div className="aspect-[16/10] w-full overflow-hidden rounded-[14px] border border-[var(--line)] bg-[var(--surface-2)]">
                  <img src={lead.image} alt={lead.title[lang]} decoding="async" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]" />
                </div>
              ) : (
                <div className="aspect-[16/10] w-full rounded-[14px] border border-dashed border-[var(--line-strong)] bg-[var(--surface-2)] flex items-center justify-center">
                  <span className="text-[11px] font-mono text-[var(--muted)]">MS</span>
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-[0.16em] px-2 py-[3px] rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--line)]">
                    {t("Latest","সর্বশেষ",lang)}
                  </span>
                  <span className="text-[11px] font-mono text-[var(--muted)]">{formatPostDate(lead, lang)}</span>
                </div>
                <h2 className="h-display text-[26px] sm:text-[30px] md:text-[34px] leading-[1.1] mt-3 text-[var(--ink)]">
                  {lead.title[lang]}
                </h2>
                <p className="text-[14.5px] leading-relaxed text-[var(--muted)] mt-3 line-clamp-4">{lead.excerpt[lang]}</p>
                <div className="flex items-center gap-3 mt-4 text-[12px] text-[var(--muted)]">
                  <span>{lead.read}</span>
                  <span className="w-1 h-1 rounded-full bg-[var(--line-strong)]" />
                  <span className="text-[var(--accent)] inline-flex items-center gap-1">{t("Read article","লেখাটি পড়ুন",lang)} <ArrowUpRight size={13}/></span>
                </div>
                {(lead.tags || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-4">
                    {lead.tags.map(tg=><span key={tg} className="text-[10.5px] px-2.5 py-[3px] rounded-full bg-[var(--surface-2)] border border-[var(--line)] text-[var(--accent)]">{tg}</span>)}
                  </div>
                )}
              </div>
            </article>

            {rest.length > 0 && (
              <section className="mt-12">
                <div className="flex items-end justify-between gap-3 border-b border-[var(--line)] pb-3 mb-6">
                  <h3 className="text-[15px] font-[600] text-[var(--ink)]">{t("All articles","সব লেখা",lang)}</h3>
                  <span className="text-[11px] font-mono text-[var(--muted)]">{rest.length} {t("more","আরও",lang)}</span>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
                  {groups.map(group => (
                    <Fragment key={group.key}>
                      <div className="col-span-full flex items-center gap-3 pt-1">
                        <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-[var(--muted)]">{group.label}</span>
                        <span className="flex-1 h-px bg-[var(--line)]" />
                      </div>
                      {group.posts.map(post => (
                        <article key={post.slug} onClick={() => onSelectBlog(post)} className="group cursor-pointer min-w-0">
                          {post.image && (
                            <div className="aspect-[16/10] w-full overflow-hidden rounded-[10px] border border-[var(--line)] mb-3 bg-[var(--surface-2)]">
                              <img src={post.image} alt={post.title[lang]} loading="lazy" decoding="async" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                            </div>
                          )}
                          <div className="text-[11px] font-mono text-[var(--accent)]">{formatPostDate(post, lang)} · {post.read}</div>
                          <h4 className="text-[16.5px] font-[600] leading-snug tracking-[-0.01em] mt-1.5 text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">{post.title[lang]}</h4>
                          <p className="text-[13px] text-[var(--muted)] mt-1.5 line-clamp-3">{post.excerpt[lang]}</p>
                        </article>
                      ))}
                    </Fragment>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </PageShell>
  )
}

function BlogDetail({lang,setLang}:{lang:Lang,setLang:(l:Lang)=>void}){
  const {slug}=useParams()
  const { blogPosts, loading } = useStore()
  const now = useNow(60000)
  const post = sortPosts(blogPosts).find(b=>b.slug===slug)
  // While the store is still hydrating we cannot know whether the slug exists —
  // bouncing to /blog here would break every deep link on a cold load.
  if (loading && !post) {
    return (
      <PageShell bg="starGlow" lang={lang} setLang={setLang} title={t("Blog","ব্লগ",lang)}>
        <div className="max-w-3xl mx-auto px-4 sm:px-5 md:px-8 mt-16 text-center text-[13px] text-[var(--muted)]">
          {t("Loading article…","লেখাটি লোড হচ্ছে…",lang)}
        </div>
      </PageShell>
    )
  }
  // a draft or a not-yet-due scheduled post has no public URL
  if(!post || !isLive(post, now)) return <Navigate to="/blog" replace />
  return (
    <PageShell bg="starGlow" lang={lang} setLang={setLang} title={post.title[lang]} subtitle={`${formatPostDate(post, lang)} | ${post.read}`} description={post.excerpt[lang]}>
      <article className="max-w-3xl mx-auto px-4 sm:px-5 md:px-8 mt-8">
        <MagicCard>
          {post.image && (
            <div className="aspect-[16/9] w-full overflow-hidden rounded-[14px] border border-[var(--line)] mb-6 bg-[var(--surface-2)]">
              <img src={post.image} alt={post.title[lang]} decoding="async" className="w-full h-full object-cover" />
            </div>
          )}
          <div className="text-[15.5px] leading-relaxed whitespace-pre-wrap space-y-4">
            {post.content ? post.content[lang] : post.excerpt[lang]}
          </div>
          <div className="flex flex-wrap gap-2 mt-6 text-[11.5px]">{(post.tags || []).map(tg=><span key={tg} className="px-3 py-[5px] rounded-full bg-[var(--surface-2)] border border-[var(--line)] text-[var(--accent)]">{tg}</span>)}</div>
        </MagicCard>
        <div className="mt-5 text-[13px]"><Link to="/blog" className="hover:text-[var(--accent)]">{t("Back to blog","ব্লগে ফিরুন",lang)}</Link></div>
      </article>
    </PageShell>
  )
}

// ============ TESTIMONIALS ============
function TestimonialsPage({lang,setLang}:{lang:Lang,setLang:(l:Lang)=>void}){
  const {theme}=useContext(ThemeCtx); const lt=theme==="light"
  const { testimonials, recommendations, pageBackgroundMap: bgMap } = useStore()
  return (
    <PageShell bg={bgMap["/testimonials"]} lang={lang} setLang={setLang} title={t("Testimonials","প্রশংসাপত্র",lang)} subtitle={t("Reviews & Recommendations","রিভিউ ও সুপারিশ",lang)}>
      <div className="max-w-5xl mx-auto px-4 sm:px-5 md:px-8 mt-8">
        {/* Testimonials */}
        <SectionHeading kicker={t("Client Reviews","ক্লায়েন্ট রিভিউ",lang)} title={t("What people say about me","আমার সম্পর্কে মানুষ যা বলে",lang)} />
        <div className="grid md:grid-cols-2 gap-5">
          {testimonials.map((tm,i)=>(
            <MagicCard key={i}>
              <div className="flex gap-1 text-[var(--accent)] mb-3">{Array.from({length:5}).map((_,k)=><Star key={k} size={14} fill="#f1ce7b"/>)}</div>
              <div className="text-[15.4px] leading-relaxed">"{tm.text[lang]}"</div>
              <div className={`mt-4 text-[13.4px] ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{tm.name} — <span className={lt?"text-[var(--accent)]":"text-[var(--accent)]"}>{tm.role[lang]}</span></div>
            </MagicCard>
          ))}
        </div>
        {/* Recommendations */}
        {recommendations.length > 0 && (
          <div className="mt-14">
            <SectionHeading kicker={t("Recommendations","সুপারিশ",lang)} title={t("Verified Recommendations","যাচাইকৃত সুপারিশ",lang)} />
            <div className="grid md:grid-cols-2 gap-5">
              {recommendations.map((r)=>(
                <div key={r.name} className="rounded-[20px]">
                  <div className={`rounded-[20px] p-[20px] ${lt?"bg-[var(--surface)] border border-[var(--line)]":"glass"}`}>
                    <div className="flex items-center gap-3">
                      {r.avatar ? (
                        <img src={r.avatar} alt={r.name} loading="lazy" decoding="async" className="w-12 h-12 rounded-full object-cover border border-[var(--accent)]/30" />
                      ) : (
                        <div className={`w-12 h-12 rounded-full flex items-center justify-center text-[13px] font-[700] ${lt?"bg-[var(--surface-2)] border border-[var(--line)] text-[var(--accent)]":"gold-ring bg-[#14141f]"}`}>
                          {r.name.split(" ").map(n=>n[0]).join("").slice(0,2)}
                        </div>
                      )}
                      <div><div className="font-[610]">{r.name}</div><div className={`text-[12.5px] ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{r.designation} | {r.company}</div></div>
                    </div>
                    <div className={`text-[11.7px] mt-3 ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{r.relationship[lang]} | {r.date}</div>
                    <div className="text-[14.3px] leading-relaxed mt-3">"{r.text[lang]}"</div>
                    <div className="flex items-center justify-between mt-4 text-[12.4px]">
                      <div className="flex gap-[3px] text-[var(--accent)]">{Array.from({length:r.rating}).map((_,i)=><Star key={i} size={13} fill="#f1ce7b"/>)}</div>
                      <a href={r.linkedin} target="_blank" rel="noreferrer" className={`flex items-center gap-1 ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{t("Verify","যাচাই",lang)} <ArrowUpRight size={13}/></a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </PageShell>
  )
}

// ============ RECOMMENDATIONS (redirect) ============
function RecommendationsPage(_p:{lang:Lang,setLang:(l:Lang)=>void}){
  return <Navigate to="/testimonials" replace />
}

// ============ CONTACT (Merged: Social + Hire Me + Form) ============
function ContactPage({lang,setLang}:{lang:Lang,setLang:(l:Lang)=>void}){
  const {theme}=useContext(ThemeCtx); const lt=theme==="light"
  const { profile, hireMe, services, visibility: sectionVisibility, pageBackgroundMap: bgMap, addMessage, contacts, updateContacts, emailLogs, updateEmailLogs, emailSettings, emailTemplates } = useStore()
  const [sent,setSent]=useState(false)
  const [rateLimited,setRateLimited]=useState(false)
  const [sending,setSending] = useState(false)
  const [form,setForm]=useState({name:"",email:"",phone:"",subject:"",message:""})
  const handleChange=(field:string,val:string)=>setForm(p=>({...p,[field]:val}))
  const submit=async()=>{
    setSending(true)
    // Client-side rate limit: max 5 submissions / hour
    const now=Date.now()
    let hits:number[]=[]
    try{ hits = JSON.parse(localStorage.getItem("rm_contact_hits")||"[]") }catch{ hits=[] }
    hits = hits.filter(h=> now-h < 3600_000)
    if(hits.length>=5){ setRateLimited(true); setSending(false); return }
    hits.push(now); localStorage.setItem("rm_contact_hits", JSON.stringify(hits))

    // Sanitize data
    const cleanName = sanitize(form.name)
    const cleanEmail = sanitize(form.email)
    const cleanPhone = sanitize(form.phone)
    const cleanSubject = sanitize(form.subject || "No Subject")
    const cleanMessage = sanitize(form.message)
    const timestamp = new Date().toISOString()

    // Store in the admin inbox. `addMessage` now writes to Supabase through the
    // append-only RPC, so this is the source of truth (it used to be state-only).
    const saved = await addMessage({
      name: cleanName, email: cleanEmail,
      phone: cleanPhone, message: cleanMessage,
    })
    if (!saved.ok) {
      toast.error(t("Could not save your message. Please try again.", "মেসেজ সেভ করা যায়নি। আবার চেষ্টা করুন।", lang))
      setSending(false)
      return
    }

    // Auto-save lead to Contacts CRM
    const exists = contacts.some((c) => c.email.toLowerCase() === cleanEmail.toLowerCase())
    const nextContacts = [...contacts]
    if (!exists) {
      nextContacts.unshift({
        id: Math.random().toString(36).slice(2, 11),
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        company: "",
        source: "Contact Form",
        tags: ["lead"],
        notes: `[Contact Form Message]\nSubject: ${cleanSubject}\nMessage: ${cleanMessage}`,
        isStarred: false,
        lastContact: timestamp,
      })
    } else {
      const idx = nextContacts.findIndex((c) => c.email.toLowerCase() === cleanEmail.toLowerCase())
      if (idx !== -1) {
        nextContacts[idx] = {
          ...nextContacts[idx],
          lastContact: timestamp,
          notes: nextContacts[idx].notes + `\n\n[${new Date().toLocaleDateString()}] New Message:\nSubject: ${cleanSubject}\n${cleanMessage}`
        }
      }
    }
    await updateContacts(nextContacts)

    // Success UI Feedback immediately!
    toast.success(t("Message sent successfully!", "মেসেজ সফলভাবে পাঠানো হয়েছে!", lang))
    setSent(true)
    setSending(false)

    // Process Emails Asynchronously in the Background
    const runAdminEmail = emailSettings.sendAdminNotify !== false
    const runVisitorEmail = emailSettings.sendAutoReply !== false
    const emailCfg = {
      resendApiKey: emailSettings.resendApiKey || hireMe.resendApiKey || undefined,
      emailFrom: emailSettings.fromEmail || hireMe.emailFrom || undefined,
      emailTo: emailSettings.adminEmail || hireMe.emailTo || undefined,
      // These were editable in the admin panel but never used before.
      fromName: emailSettings.fromName || undefined,
      replyTo: emailSettings.replyTo || undefined,
      footerText: emailSettings.footerText || undefined,
      signatureHtml: emailSettings.signatureHtml || undefined,
    }

    const compileTemplate = (subjectTpl: string, bodyTpl: string, vars: Record<string, string>) => {
      let s = subjectTpl
      let h = bodyTpl
      for (const [key, val] of Object.entries(vars)) {
        const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g')
        s = s.replace(regex, val || '')
        h = h.replace(regex, val || '')
      }
      return { subject: s, html: h }
    }

    const templateVars = {
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      subject: cleanSubject,
      message: cleanMessage,
      date: new Date(timestamp).toLocaleString()
    }

    const autoReplyTemplate = emailTemplates?.find(t => t.id === "auto_reply")
    const adminNotifyTemplate = emailTemplates?.find(t => t.id === "admin_notify")

    let visitorSubject: string | undefined
    let visitorHtml: string | undefined
    if (autoReplyTemplate) {
      const compiled = compileTemplate(autoReplyTemplate.subject, autoReplyTemplate.bodyHtml, templateVars)
      visitorSubject = compiled.subject
      visitorHtml = compiled.html
    }

    let adminSubject: string | undefined
    let adminHtml: string | undefined
    if (adminNotifyTemplate) {
      const compiled = compileTemplate(adminNotifyTemplate.subject, adminNotifyTemplate.bodyHtml, templateVars)
      adminSubject = compiled.subject
      adminHtml = compiled.html
    }

    const emailPromises: Promise<boolean>[] = []

    if (runAdminEmail) {
      emailPromises.push(sendContactNotification({ 
        name: cleanName, email: cleanEmail, phone: cleanPhone, message: cleanMessage, 
        timestamp, subject: adminSubject, html: adminHtml
      }, emailCfg))
    } else {
      emailPromises.push(Promise.resolve(false))
    }

    if (runVisitorEmail) {
      emailPromises.push(sendVisitorConfirmation(cleanName, cleanEmail, cleanMessage, {
        ...emailCfg, subject: visitorSubject, html: visitorHtml
      }))
    } else {
      emailPromises.push(Promise.resolve(false))
    }

    Promise.allSettled(emailPromises).then(async ([adminEmailResult, visitorEmailResult]) => {
      const nextLogs = [...emailLogs]
      if (runAdminEmail) {
        const success = adminEmailResult.status === 'fulfilled' && adminEmailResult.value
        nextLogs.push({
          id: Math.random().toString(36).slice(2, 11),
          toEmail: emailCfg.emailTo || "admin",
          subject: adminSubject || `[Contact Form Alert] ${cleanSubject}`,
          status: success ? "success" : "failed",
          sentAt: timestamp,
          type: "admin-notify",
          recipientName: cleanName,
          senderPhone: cleanPhone,
          visitorMessage: cleanMessage,
          messageBody: adminHtml,
        })
        if (success) console.log('[Contact] Admin email notification sent successfully')
        else console.error('[Contact] Admin email notification failed')
      }

      if (runVisitorEmail) {
        const success = visitorEmailResult.status === 'fulfilled' && visitorEmailResult.value
        nextLogs.push({
          id: Math.random().toString(36).slice(2, 11),
          toEmail: cleanEmail,
          subject: visitorSubject || `Thank you for contacting me!`,
          status: success ? "success" : "failed",
          sentAt: timestamp,
          type: "auto-reply",
          recipientName: cleanName,
          visitorMessage: cleanMessage,
          messageBody: visitorHtml,
        })
        if (success) console.log('[Contact] Visitor confirmation email sent successfully')
        else console.error('[Contact] Visitor confirmation email failed')
      }

      if (nextLogs.length > emailLogs.length) {
        await updateEmailLogs(nextLogs)
      }
    })
  }
  const inputCls = `w-full mt-[6px] px-4 h-[46px] rounded-[12px] outline-none cursor-text ${lt?"bg-[var(--surface-2)] border border-[var(--line)] focus:border-[var(--line)] text-[var(--ink)] caret-amber-600":"bg-[var(--surface)] border border-[var(--line)] focus:border-yellow-500/40 text-[var(--ink)] caret-[#e7b84b]"}`
  return (
    <PageShell bg={bgMap["/contact"]} lang={lang} setLang={setLang} title={t("Contact","যোগাযোগ",lang)} subtitle={t("Get in Touch | Hire Me | Send a Message","যোগাযোগ করুন | নিয়োগ | মেসেজ পাঠান",lang)}>
      <div className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 mt-8">

        {/* Social & Quick Contact - Category-wise Animated Grid */}
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-[1px] flex-1 bg-[var(--surface-2)]"/>
            <div className={`text-[12px] font-mono tracking-widest ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{t("CONNECT WITH ME","আমার সাথে সংযোগ করুন",lang)}</div>
            <div className="h-[1px] flex-1 bg-[var(--surface-2)]"/>
          </div>

          {/* Category-wise social links — fast hover, lightweight */}
          {(() => {
            const active = profile.socials.filter(s => s.enabled !== false && s.url && s.url.trim() !== "")
            const cats: { key: string; en: string; bn: string; icon: any }[] = [
              { key: "social", en: "Social", bn: "সোশ্যাল", icon: MessageCircle },
              { key: "professional", en: "Professional", bn: "প্রফেশনাল", icon: ArrowUpRight },
              { key: "design", en: "Design & Creative", bn: "ডিজাইন ও ক্রিয়েটিভ", icon: Code2 },
            ]
            const catLabel = (c: typeof cats[number]) => lang === "bn" ? c.bn : c.en
            return (
              <div className="space-y-6">
                {cats.map(cat => {
                  const items = active.filter(s => {
                    const catKey = (s as any).category || "social"
                    return catKey === cat.key
                  })
                  if (items.length === 0) return null
                  const Icon = cat.icon
                  return (
                    <div key={cat.key}>
                      <div className="flex items-center gap-2 mb-3">
                        <Icon size={13} className={lt ? "text-[var(--accent)]" : "text-[var(--accent)]"}/>
                        <span className={`text-[11.5px] font-[620] tracking-wide uppercase ${lt ? "text-[var(--muted)]" : "text-[var(--muted)]"}`}>{catLabel(cat)}</span>
                        <div className={`flex-1 h-[1px] ${lt ? "bg-[var(--line)]/60" : "bg-[var(--surface-2)]"}`}/>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
                        {items.map((s, idx) => (
                          <motion.a
                            key={s.name}
                            href={s.url}
                            target="_blank"
                            rel="noreferrer"
                            initial={{ opacity: 0, y: 12 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.35, delay: idx * 0.04 }}
                            whileHover={{ y: -6, scale: 1.08, rotate: Math.sin(idx) * 2 }}
                            whileTap={{ scale: 0.96 }}
                            title={`${s.name}: ${s.handle}`}
                            className={`group relative flex flex-col items-center justify-center gap-1.5 py-4 px-2 rounded-[16px] cursor-pointer transition-[border-color] duration-200 ${lt?"bg-white border border-[var(--line)] hover:border-[var(--line)]":"glass hover:border-yellow-500/30"}`}
                          >
                            <div
                              className={`w-11 h-11 rounded-full flex items-center justify-center transition-transform duration-200 group-hover:scale-110 overflow-hidden ${lt?"bg-[var(--surface-2)]":"bg-[var(--surface-2)]"}`}
                              style={{color: s.color || "#e7b84b"}}
                            >
                              <SocialIcon name={s.name} size={20} customLogo={s.customLogo}/>
                            </div>
                            <div className={`text-[10.5px] font-[600] tracking-wide text-center ${lt?"text-[var(--muted)] group-hover:text-[var(--accent)]":"text-[var(--muted)] group-hover:text-white"}`}>{s.name}</div>
                          </motion.a>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })()}
          {/* Email & Phone quick row (hidden if empty) */}
          {(profile.email || profile.phone) && (
            <div className={`grid gap-4 mt-5 ${profile.email && profile.phone ? "sm:grid-cols-2" : "sm:grid-cols-1"}`}>
              {profile.email && profile.email.trim() && (
                <a href={`mailto:${profile.email}`} className={`flex items-center gap-3 px-5 py-4 rounded-[16px] transition hover:scale-[1.01] ${lt?"bg-white border border-[var(--line)]":"glass"}`}>
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${lt?"bg-[var(--surface-2)] text-[var(--accent)]":"bg-yellow-500/10 text-[var(--accent)]"}`}><Mail size={18}/></div>
                  <div>
                    <div className={`text-[11px] ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{t("Send an Email","ইমেইল পাঠান",lang)}</div>
                    <div className="text-[13.5px] font-[550] break-anywhere">{profile.email}</div>
                  </div>
                </a>
              )}
              {profile.phone && profile.phone.trim() && (
                <a href={`tel:${profile.phone}`} className={`flex items-center gap-3 px-5 py-4 rounded-[16px] transition hover:scale-[1.01] ${lt?"bg-white border border-[var(--line)]":"glass"}`}>
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${lt?"bg-[var(--surface-2)] text-[var(--accent)]":"bg-yellow-500/10 text-[var(--accent)]"}`}><Phone size={18}/></div>
                  <div>
                    <div className={`text-[11px] ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{t("Call Now","কল করুন",lang)}</div>
                    <div className="text-[13.5px] font-[550] break-anywhere">{profile.phone}</div>
                  </div>
                </a>
              )}
            </div>
          )}
        </div>

        {/* Availability + Services + Form */}
        <div className="grid lg:grid-cols-[1fr_1fr] gap-8">
          {/* Left: Hire Me Info + Services */}
          <div className="space-y-6">
            <MagicCard>
              <div className="flex items-center gap-3 mb-4">
                <span className="relative flex h-3 w-3">
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${hireMe.available === false ? "bg-[#b9a06a]" : "bg-[#3f9d5a]"} opacity-75`}></span>
                  <span className={`relative inline-flex rounded-full h-3 w-3 ${hireMe.available === false ? "bg-[#b9a06a]" : "bg-[#3f9d5a]"}`}></span>
                </span>
                <div className={`text-[15.7px] font-[610] ${hireMe.available === false ? "text-[#8a7a52]" : "text-[#3f9d5a]"}`}>
                  {hireMe.available === false ? t("Currently unavailable", "এই মুহূর্তে অনুপলব্ধ", lang) : hireMe.status[lang]}
                </div>
              </div>
              <div className={`grid sm:grid-cols-2 gap-4 text-[13.4px] ${lt?"text-[var(--muted)]":"text-[#c2c6d3]"}`}>
                {hireMe.workType?.length ? <div><div className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Work Type","কাজের ধরন",lang)}</div><div className="mt-1">{hireMe.workType.join(" | ")}</div></div> : null}
                {hireMe.workMode?.length ? <div><div className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Mode","মোড",lang)}</div><div className="mt-1">{hireMe.workMode.join(" | ")}</div></div> : null}
                {hireMe.notice?.[lang] ? <div><div className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Notice","নোটিশ",lang)}</div><div className="mt-1">{hireMe.notice[lang]}</div></div> : null}
                {hireMe.timezone ? <div><div className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Timezone","টাইমজোন",lang)}</div><div className="mt-1">{hireMe.timezone}</div></div> : null}
                {hireMe.hours ? <div><div className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Working Hours","কাজের সময়",lang)}</div><div className="mt-1">{hireMe.hours}</div></div> : null}
                {hireMe.salary?.show && hireMe.salary?.range ? <div><div className={lt?"text-[var(--muted)]":"text-[var(--muted)]"}>{t("Expected Salary","প্রত্যাশিত বেতন",lang)}</div><div className="mt-1">{hireMe.salary.range}</div></div> : null}
              </div>
              <div className="flex flex-wrap gap-2 mt-5">
                {hireMe.stack.map(s=><span key={s} className={`text-[11.7px] px-[10px] py-[5px] rounded-full ${lt?"bg-[var(--surface-2)] text-[var(--accent)] border border-[var(--line)]":"bg-white/[.05] border border-white/[.08] text-[var(--accent)]"}`}>{s}</span>)}
              </div>
            </MagicCard>
            <SectionWrapper enabled={sectionVisibility.services} data={services}>
              <div className="grid md:grid-cols-2 gap-4">
                {services.map(sv=>(
                  <MagicCard key={sv.title.en}>
                    <div className={`text-[12px] font-mono ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{sv.time}</div>
                    <div className="text-[16px] font-[650] mt-1">{sv.title[lang]}</div>
                    <div className={`text-[13px] mt-2 ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{sv.desc[lang]}</div>
                    <div className={`mt-3 text-[13px] ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{sv.price}</div>
                  </MagicCard>
                ))}
              </div>
            </SectionWrapper>
            <MagicCard>
              <div className={`text-[12px] font-mono mb-3 ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{t("QUICK ACTIONS","দ্রুত যোগাযোগ",lang)}</div>
              <div className="space-y-3 text-[14px]">
                {hireMe.calendly ? (
                  <a href={hireMe.calendly} target="_blank" rel="noreferrer" className="flex items-center justify-between w-full px-4 py-[12px] rounded-[13px] bg-[var(--ink)] text-[var(--ink)] font-[630]"><span className="flex items-center gap-2"><Calendar size={16}/> {t("Schedule a Call","কল শিডিউল করুন",lang)}</span><ArrowUpRight size={16}/></a>
                ) : null}
                {hireMe.whatsapp ? (
                  <a href={`https://wa.me/${String(hireMe.whatsapp).replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer" className={`flex items-center justify-between w-full px-4 py-[12px] rounded-[13px] ${lt?"bg-white border border-[var(--line)]":"glass"}`}><span className="flex items-center gap-2"><MessageCircle size={16}/> {t("WhatsApp Now","হোয়াটসঅ্যাপ করুন",lang)}</span> <ArrowUpRight size={16}/></a>
                ) : null}
                {!hireMe.calendly && !hireMe.whatsapp && (
                  <a href={`mailto:${profile.email}`} className={`flex items-center justify-between w-full px-4 py-[12px] rounded-[13px] ${lt?"bg-white border border-[var(--line)]":"glass"}`}>{t("Email Me","ইমেইল করুন",lang)} <ArrowUpRight size={16}/></a>
                )}
              </div>
            </MagicCard>
          </div>
          {/* Right: Message Form */}
          <div>
            <MagicCard>
              <div className={`text-[12px] font-mono mb-5 ${lt?"text-[var(--accent)]":"text-[var(--accent)]"}`}>{t("SEND A MESSAGE","মেসেজ পাঠান",lang)}</div>
              {rateLimited ? (
                <div className="py-10 text-center">
                  <div className="text-[22px] font-[700] text-[#b45454]">{t("Too many messages","অনেক বেশি মেসেজ",lang)}</div>
                  <div className={`mt-2 text-[14px] ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{t("You can send up to 5 messages per hour. Please try later.","ঘণ্টায় সর্বোচ্চ ৫টি মেসেজ পাঠানো যায়। পরে চেষ্টা করুন।",lang)}</div>
                </div>
              ) : !sent ? (
                <form onSubmit={e=>{ e.preventDefault(); submit() }} className="space-y-4">
                  <div>
                    <label className={`text-[12px] ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{t("Full Name","সম্পূর্ণ নাম",lang)} *</label>
                    <input required value={form.name} onChange={e=>handleChange("name",e.target.value)} className={inputCls} placeholder={t("Your full name","আপনার সম্পূর্ণ নাম",lang)} />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className={`text-[12px] ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{t("Email","ইমেইল",lang)} *</label>
                      <input type="email" required value={form.email} onChange={e=>handleChange("email",e.target.value)} className={inputCls} placeholder={t("your@email.com","আপনার@ইমেইল.কম",lang)} />
                    </div>
                    <div>
                      <label className={`text-[12px] ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{t("Phone Number","ফোন নম্বর",lang)}</label>
                      <input type="tel" value={form.phone} onChange={e=>handleChange("phone",e.target.value)} className={inputCls} placeholder="+880 1X XXX XXXXX" />
                    </div>
                  </div>
                  <div>
                    <label className={`text-[12px] ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{t("Subject","বিষয়",lang)} *</label>
                    <input required value={form.subject} onChange={e=>handleChange("subject",e.target.value)} className={inputCls} placeholder={t("Subject of your message","আপনার মেসেজের বিষয়",lang)} />
                  </div>
                  <div>
                    <label className={`text-[12px] ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{t("Message","মেসেজ",lang)} *</label>
                    <textarea required rows={5} value={form.message} onChange={e=>handleChange("message",e.target.value)}
                      className={`w-full mt-[6px] px-4 py-3 rounded-[12px] outline-none cursor-text ${lt?"bg-[var(--surface-2)] border border-[var(--line)] focus:border-[var(--line)] text-[var(--ink)] caret-amber-600":"bg-[var(--surface)] border border-[var(--line)] focus:border-yellow-500/40 text-[var(--ink)] caret-[#e7b84b]"}`}
                      placeholder={t("Write your message here...","আপনার মেসেজ লিখুন...",lang)} />
                  </div>
                  <ShimmerButton className="w-full justify-center" onClick={undefined}>{sending ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin"/> : <Send size={15}/>} {sending ? t("Sending...","পাঠানো হচ্ছে...",lang) : t("Send Message","মেসেজ পাঠান",lang)}</ShimmerButton>
                </form>
              ) : (
                <div className="py-10 text-center">
                  <div className="text-[24px] font-[700] gold-text">{t("Message sent!","মেসেজ পাঠানো হয়েছে!",lang)}</div>
                  <div className={`mt-2 text-[14px] ${lt?"text-[var(--muted)]":"text-[var(--muted)]"}`}>{t("I usually reply within 6-12 hours.","সাধারণত ৬-১২ ঘণ্টার মধ্যে উত্তর দিই।",lang)}</div>
                  <button onClick={()=>{setSent(false);setForm({name:"",email:"",phone:"",subject:"",message:""})}} className={`mt-5 px-5 py-2 rounded-full text-[13px] ${lt?"bg-[var(--surface-2)] text-[var(--accent)] border border-[var(--line)]":"glass text-[var(--accent)]"}`}>{t("Send another","আরেকটি পাঠান",lang)}</button>
                </div>
              )}
            </MagicCard>
          </div>
        </div>
      </div>
    </PageShell>
  )
}

// ============ CV ============
function generateCV(
  profile: any,
  education: any[],
  experience: any[],
  skills: any[],
  tools: string[],
  achievements: any[],
  services: any[]
){
  const cvText = `MD MUNTASIR SHIHAB — CV 2026
================================
${profile.title.en}
Email: ${profile.email} | Phone: ${profile.phone}
Location: ${profile.location.en}

EDUCATION
---------
${education.map(e=>`${e.degree.en}\n${e.school}\n${e.period} | ${e.note.en}`).join('\n\n')}

EXPERIENCE
----------
${experience.map(e=>`${e.role.en} — ${e.company}\n${e.period} | ${e.location}\n${e.bullets.en.map((b: string)=>`  - ${b}`).join('\n')}`).join('\n\n')}

SKILLS
------
${skills.map(s=>`${s.name} (${s.level}%)`).join(' | ')}

TOOLS
-----
${tools.join(' | ')}

ACHIEVEMENTS
------------
${achievements.map(a=>a.en).join('\n')}

SERVICES
--------
${services.map(s=>`${s.title.en} — ${s.desc.en} (${s.time})`).join('\n')}
`
  const blob = new Blob([cvText], {type:'text/plain;charset=utf-8'})
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'MD_MUNTASIR_SHIHAB_CV_2026.txt'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // revoking too early cancels the download in Safari/Firefox
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

function CvPage({lang,setLang}:{lang:Lang,setLang:(l:Lang)=>void}){
  const { profile, education, experience, skills, tools, achievements, services, cvCount, incCv, pageBackgroundMap: bgMap, hireMe, emailSettings, emailLogs, updateEmailLogs } = useStore()
  const [liveCount, setLiveCount] = useState<number|null>(null)
  const [showAtsModal, setShowAtsModal] = useState(false)
  useEffect(()=>{ getCvDownloadCount().then(setLiveCount) }, [])
  
  // BUGFIX: the CV download used to sit behind `await getGeo()` + Resend email
  // + Upstash counters, so on a slow connection the button felt dead for
  // several seconds. The file now opens instantly and all tracking runs in the
  // background.
  const handleDownload = (type: "designed" | "ats" = "designed") => {
    const pdfUrl = type === "designed" ? profile.cvUrl : profile.atsCvUrl
    if (pdfUrl) {
      const a = document.createElement("a")
      a.href = pdfUrl
      a.target = "_blank"
      a.rel = "noopener noreferrer"
      a.download = type === "designed" ? "MD_MUNTASIR_SHIHAB_CV.pdf" : "MD_MUNTASIR_SHIHAB_ATS_CV.pdf"
      document.body.appendChild(a)
      a.click()
      a.remove()
    } else if (type === "ats") {
      setShowAtsModal(true)
    } else {
      generateCV(profile, education, experience, skills, tools, achievements, services)
    }

    // ---- everything below is fire-and-forget analytics/notification ----
    void (async () => {
      try {
        incCv()
        const newCount = await incrementCvDownload()
        if (newCount > 0) setLiveCount(newCount)
      } catch { /* counter is best-effort */ }

      try {
        confetti({
          particleCount: 90, spread: 70, origin: { y: 0.7 },
          colors: ["#e7b84b", "#f0d78a", "#ffffff", "#22d3ee"],
          scalar: 0.9,
        })
      } catch { /* ignore */ }

      let ip = "", country = ""
      try {
        const geo = await getGeo()
        ip = geo.ip; country = geo.country
      } catch { /* ignore */ }

      trackCvDownload().catch(() => {})

      const runCvEmail = emailSettings.sendCvNotify !== false
      const emailCfg = {
        resendApiKey: emailSettings.resendApiKey || hireMe.resendApiKey || undefined,
        emailFrom: emailSettings.fromEmail || hireMe.emailFrom || undefined,
        emailTo: emailSettings.adminEmail || hireMe.emailTo || undefined,
        // These were editable in the admin panel but never used before.
        fromName: emailSettings.fromName || undefined,
        replyTo: emailSettings.replyTo || undefined,
        footerText: emailSettings.footerText || undefined,
        signatureHtml: emailSettings.signatureHtml || undefined,
      }

      if (runCvEmail) {
        try {
          const success = await sendCvDownloadNotification(ip || "Unknown", country || "Unknown", emailCfg)
          const nextLogs = [...emailLogs]
          nextLogs.push({
            id: Math.random().toString(36).slice(2, 11),
            toEmail: emailCfg.emailTo || "admin",
            subject: `CV Downloaded: Type ${type} (IP: ${ip || "Unknown"}, Location: ${country || "Unknown"})`,
            status: success ? "success" : "failed",
            sentAt: new Date().toISOString(),
            type: "cv-download",
            cvIp: ip || "Unknown",
            cvCountry: country || "Unknown",
          })
          await updateEmailLogs(nextLogs)
        } catch (e) {
          console.warn("Failed to send CV download email notification:", e)
        }
      }
    })()
  }

  // Live count থাকলে সেটা দেখাও, না হলে local count
  const count = liveCount ?? cvCount
  return (
    <PageShell bg={bgMap["/cv"]} lang={lang} setLang={setLang} title={t("CV / Resume","সিভি / রেজুমে",lang)} subtitle="PDF">
      <div className="max-w-5xl mx-auto px-4 sm:px-5 md:px-8 mt-8 grid lg:grid-cols-[1.18fr_.82fr] gap-7">
        <MagicCard>
          <div className="text-[20px] font-[700]">{profile.name[lang]} — CV 2026</div>
          <div className={`text-[13.3px] mt-1`}>{profile.title[lang]}</div>
          {count>0 && <div className="text-[12px] text-[var(--accent)] font-mono mt-2">{count} {t("downloaded","বার ডাউনলোড হয়েছে",lang)}</div>}
          <div className="mt-6 grid sm:grid-cols-2 gap-3 text-[13.4px]">
            <div>• {t("B.Sc. Statistics — Khulna University","বি.এস.সি. পরিসংখ্যান — খুলনা বিশ্ববিদ্যালয়",lang)}</div>
            <div>• {t("Graphic & Brand Identity Designer","গ্রাফিক ও ব্র্যান্ড ডিজাইনার",lang)}</div>
            <div>• {t("President — Rongdhonu Foundation","সভাপতি — রংধনু ফাউন্ডেশন",lang)}</div>
            <div>• {t("HSC GPA 4.92 | SSC Golden GPA 5.00","HSC জিপিএ ৪.৯২ | SSC গোল্ডেন ৫.০০",lang)}</div>
          </div>
          <div className="flex flex-wrap gap-3 mt-6">
            <ShimmerButton onClick={() => handleDownload("designed")}>{t("Download CV","CV ডাউনলোড",lang)}</ShimmerButton>
            <button onClick={() => handleDownload("ats")} className="px-4 h-10 rounded-full glass text-[13.4px] transition hover:bg-[var(--surface-2)]">{t("Download ATS CV","ATS সিভি ডাউনলোড",lang)}</button>
            <button onClick={() => setShowAtsModal(true)} className="px-4 h-10 rounded-full text-[13.4px] border border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-2)] transition text-[var(--muted)]">{t("Preview Live ATS CV","ATS লাইভ প্রিভিউ",lang)}</button>
          </div>
        </MagicCard>
        <MagicCard>
          <div className="text-[12px] font-mono text-[var(--accent)]">{t("SKILLS SNAPSHOT","দক্ষতার সংক্ষিপ্তসার",lang)}</div>
          <div className="flex flex-wrap gap-[8px] mt-3 text-[12px]">
            {tools.slice(0,10).map(tl=><span key={tl} className="px-[10px] py-[5px] rounded-full bg-[var(--surface-2)] border border-[var(--line)] text-[var(--accent)]">{tl}</span>)}
          </div>
          <div className="mt-5 text-[13px]">{t("Email","ইমেইল",lang)}: {profile.email}<br/>{profile.location[lang]}</div>
        </MagicCard>
      </div>

      {showAtsModal && (
        <Suspense fallback={null}>
          <AtsCvModal onClose={() => setShowAtsModal(false)} initialLang={lang} />
        </Suspense>
      )}
    </PageShell>
  )
}

// ============ 404 ============
function NotFoundPage({lang,setLang}:{lang:Lang,setLang:(l:Lang)=>void}){
  return (
    <PageShell bg="starGlow" lang={lang} setLang={setLang} title={t("404 — Page Not Found","৪০৪ — পেজ পাওয়া যায়নি",lang)}>
      <div className="max-w-3xl mx-auto px-4 sm:px-5 md:px-8 mt-10 text-center">
        <div className="text-[16px]">{t("The page you are looking for does not exist.","আপনি যে পেজটি খুঁজছেন তা বিদ্যমান নেই।",lang)}</div>
        <div className="mt-6"><Link to="/"><ShimmerButton>{t("Back Home","হোমে ফিরুন",lang)}</ShimmerButton></Link></div>
      </div>
    </PageShell>
  )
}

// ============ ADMIN ============
const ADMIN_MENU: { key: string; to: string; label: string; children?: { key: string; to: string; label: string }[] }[] = [
  { key: "dashboard", to: "/", label: "Dashboard|ড্যাশবোর্ড" },
  { key: "profile", to: "/profile", label: "Profile|প্রোফাইল", children: [
    { key: "profile", to: "/profile", label: "Profile Editor|প্রোফাইল এডিটর" },
    { key: "experience", to: "/experience", label: "Experience|অভিজ্ঞতা" },
    { key: "education", to: "/education", label: "Education|শিক্ষা" },
    { key: "skills", to: "/skills", label: "Skills & Tools|দক্ষতা ও টুলস" },
    { key: "achievements", to: "/achievements", label: "Achievements|অর্জনসমূহ" },
    { key: "cv", to: "/cv", label: "CV Files|সিভি ফাইল" },
  ]},
  { key: "content", to: "/projects", label: "Content|কনটেন্ট", children: [
    { key: "projects", to: "/projects", label: "Projects|প্রজেক্ট" },
    { key: "blog", to: "/blog", label: "Blog|ব্লগ" },
    { key: "services", to: "/services", label: "Services|সার্ভিস" },
    { key: "recs", to: "/recs", label: "Testimonials|প্রশংসাপত্র" },
  ]},
  { key: "messages", to: "/messages", label: "Messages|মেসেজসমূহ" },
  { key: "email", to: "/email/settings", label: "Email|ইমেইল", children: [
    { key: "email/settings", to: "/email/settings", label: "Settings & API Key|সেটিংস ও API কী" },
    { key: "email/templates", to: "/email/templates", label: "Templates|টেমপ্লেটসমূহ" },
    { key: "email/logs", to: "/email/logs", label: "Sent Log|পাঠানো লগ" },
    { key: "email/contacts", to: "/email/contacts", label: "Contacts CRM|কনট্যাক্টস" },
    { key: "email/compose", to: "/email/compose", label: "Compose|কম্পোজ" },
  ]},
  { key: "site", to: "/sections", label: "Site|সাইট", children: [
    { key: "sections", to: "/sections", label: "Page Sections|পেজ সেকশন" },
    { key: "contact", to: "/contact", label: "Contact & Hire|যোগাযোগ ও নিয়োগ" },
    { key: "backgrounds", to: "/backgrounds", label: "Page Backgrounds|পেজ ব্যাকগ্রাউন্ড" },
    { key: "media", to: "/media", label: "Media Library|মিডিয়া গ্যালারি" },
    { key: "analytics", to: "/analytics", label: "Analytics|অ্যানালিটিক্স" },
    { key: "security", to: "/security", label: "Security|সিকিউরিটি" },
    { key: "cache", to: "/cache", label: "Cache|ক্যাশ" },
  ]},
]

function AdminApp({ lang, setLang }:{lang:Lang, setLang:(l:Lang)=>void}){
  const location = useLocation()
  const { user, loading, logout: authLogout, recovery, cancelRecovery } = useAuth()
  const [tfa, setTfa] = useState<boolean>(()=> sessionStorage.getItem("rm_admin_2fa")==="1")
  const [menuOpen, setMenuOpen] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    // Auto-expand the group that contains the current active key
    const sub = location.pathname.replace(`/${ADMIN_SLUG}`, "").replace(/^\//, "") || ""
    const activeKey = sub || "dashboard"
    for (const item of ADMIN_MENU) {
      if (item.children?.some(c => c.key === activeKey)) return new Set([item.key])
    }
    return new Set()
  })

  const { admin_2fa, messages, updateMessages } = useStore()
  const tfaEnabled = (admin_2fa?.enabled && import.meta.env.PROD) || false
  const unreadCount = messages.filter(m => !m.read).length

  useEffect(() => {
    const channel = supabase.channel('admin-messages-listener')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'portfolio_content', filter: 'key=eq.messages' }, (payload) => {
        const msgs = payload.new.value || []
        updateMessages(msgs)
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [updateMessages])

  // Toast notification on new messages
  const prevMsgCountRef = useRef(messages.length)
  useEffect(() => {
    if (messages.length > prevMsgCountRef.current && prevMsgCountRef.current > 0) {
      const latest = messages[0]
      if (!latest?.read) {
        toast.info(t(`📨 New message from ${latest?.name || "Unknown"}`, `📨 ${latest?.name || "অজানা"} এর নতুন মেসেজ`, lang), {
          description: latest?.message?.slice(0, 80) + (latest?.message?.length > 80 ? "..." : ""),
          duration: 6000,
          action: {
            label: t("View", "দেখুন", lang),
            onClick: () => window.location.assign(`/${ADMIN_SLUG}/messages`)
          }
        })
      }
    }
    prevMsgCountRef.current = messages.length
  }, [messages.length, lang])


  // BUG-001 fix: determine active panel from the URL (after the secret slug)
  const sub = location.pathname.replace(`/${ADMIN_SLUG}`, "").replace(/^\//, "") || ""
  const activeKey = sub || "dashboard"

  // Auto-expand the group containing the active route whenever URL changes
  useEffect(() => {
    for (const item of ADMIN_MENU) {
      if (item.children?.some(c => c.key === activeKey)) {
        setExpanded(prev => { const s = new Set(prev); s.add(item.key); return s })
      }
    }
  }, [activeKey])

  const { loading: storeLoading } = useStore()

  const Spinner = (
    <div className="force-dark min-h-[100dvh] bg-[#07070b] flex items-center justify-center cursor-default">
      <div className="w-9 h-9 border-2 border-white/15 border-t-[#e7b84b] rounded-full animate-spin" aria-label={t("Loading","লোড হচ্ছে",lang)} />
    </div>
  )

  // Auth first: the login form must appear immediately, even when Supabase is
  // slow (the store only matters once somebody is signed in).
  if (loading) return Spinner
  // Someone arrived from a password-recovery mail: ask for a new password
  // before anything else (they hold a valid session at this point).
  if (recovery.active) return <AdminPasswordReset lang={lang} onCancel={cancelRecovery} />
  if (!user) return <AdminLogin lang={lang} linkError={recovery.error} />
  if (storeLoading) return Spinner
  if(tfaEnabled && !tfa) return <Admin2FA onVerify={()=>{ setTfa(true); sessionStorage.setItem("rm_admin_2fa","1") }} />

  const logout = ()=>{ authLogout() }
  const label = (raw:string)=> raw.split("|")[lang==="bn"?1:0]

  const SidebarNav = ({onNav}:{onNav?:()=>void}) => (
    <nav className="p-3 text-[13.6px] space-y-[2px] text-[#bcc1ce]">
      {ADMIN_MENU.map(item => {
        const isLeaf = !item.children
        const isActive = isLeaf && activeKey === item.key
        const hasActive = item.children?.some(c => c.key === activeKey)
        const isOpen = expanded.has(item.key)
        return isLeaf ? (
          <Link key={item.key} to={`/${ADMIN_SLUG}${item.to}`} onClick={onNav}
            className={`flex items-center justify-between px-3 py-[9px] rounded-[10px] hover:bg-white/[0.045] cursor-pointer transition-colors ${isActive ? "bg-white/[0.06] text-[#f4d386]" : ""}`}>
            <span>{label(item.label)}</span>
            {item.key === "messages" && unreadCount > 0 && (
              <span className="min-w-[20px] h-[20px] flex items-center justify-center rounded-full bg-[#e7b84b] text-[#1a1410] text-[10.5px] font-[700] px-1.5">{unreadCount > 99 ? "99+" : unreadCount}</span>
            )}
          </Link>
        ) : (
          <div key={item.key}>
            <button onClick={() => {
                setExpanded(prev => { const s = new Set(prev); if (s.has(item.key)) s.delete(item.key); else s.add(item.key); return s })
              }}
              className={`w-full flex items-center justify-between px-3 py-[9px] rounded-[10px] hover:bg-white/[0.045] cursor-pointer transition-colors ${hasActive ? "text-[#f4d386]" : ""}`}>
              <span>{label(item.label)}</span>
              <span className="transition-transform duration-200">{isOpen ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}</span>
            </button>
            {isOpen && item.children && (
              <div className="mt-[2px] ml-3 pl-3 border-l border-white/[0.06] space-y-[2px]">
                {item.children.map(child => {
                  const isMsg = child.key === "messages"
                  const childActive = activeKey === child.key
                  return (
                    <Link key={child.key} to={`/${ADMIN_SLUG}${child.to}`} onClick={onNav}
                      className={`flex items-center justify-between px-3 py-[8px] rounded-[9px] hover:bg-white/[0.045] cursor-pointer transition-colors text-[13px] ${childActive ? "bg-white/[0.06] text-[#f4d386]" : ""}`}>
                      <span>{label(child.label)}</span>
                      {isMsg && unreadCount > 0 && (
                        <span className="min-w-[20px] h-[20px] flex items-center justify-center rounded-full bg-[#e7b84b] text-[#1a1410] text-[10.5px] font-[700] px-1.5">{unreadCount > 99 ? "99+" : unreadCount}</span>
                      )}
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
      <div className="flex gap-2 mt-3">
        <button onClick={()=>setLang(lang==="en"?"bn":"en")} className="flex-1 px-3 py-[9px] rounded-[10px] glass text-[12px] font-[600] cursor-pointer hover:bg-white/[0.06] transition">{lang==="en"?"বাংলা":"EN"}</button>
      </div>
      <button onClick={logout} className="w-full text-left px-3 py-[9px] rounded-[10px] hover:bg-white/[0.045] text-[#f29696] mt-1 cursor-pointer transition">{t("Logout","লগআউট",lang)}</button>
    </nav>
  )

  return (
    <div className="force-dark min-h-[100dvh] bg-[#08080f] text-[#e8e9ef] cursor-default">
      <div className="flex">
        {/* Desktop sidebar */}
        <aside className="w-[270px] shrink-0 hidden lg:flex lg:flex-col border-r border-white/[0.07] h-[100dvh] sticky top-0 overflow-y-auto no-scrollbar">
          <div className="p-5 border-b border-white/[0.07]"><div className="text-[13px] font-mono text-[#e7c66f]">ADMIN PORTAL</div><div className="text-[11.5px] text-[#8d919e] mt-1">/{ADMIN_SLUG}</div></div>
          <SidebarNav/>
        </aside>

        {/* Mobile drawer (BUG-002 fix: admin was inaccessible on mobile) */}
        {menuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div className="w-[270px] max-w-[85vw] h-full bg-[#0c0c14] border-r border-white/[0.08] overflow-y-auto overscroll-contain" onClick={e=>e.stopPropagation()}>
              <div className="p-5 border-b border-white/[0.07] flex items-center justify-between">
                <div className="text-[13px] font-mono text-[#e7c66f]">ADMIN</div>
                <button onClick={()=>setMenuOpen(false)} aria-label="Close menu" className="w-10 h-10 -mr-1 rounded-[10px] flex items-center justify-center text-[#9aa0ad] hover:bg-white/[0.06] transition"><X size={18}/></button>
              </div>
              <SidebarNav onNav={()=>setMenuOpen(false)}/>
            </div>
            <div className="flex-1 bg-black/60" onClick={()=>setMenuOpen(false)}/>
          </div>
        )}

        <main className="flex-1 min-w-0">
          <div className="border-b border-white/[0.07] px-3 sm:px-5 md:px-8 min-h-[64px] py-2 flex items-center justify-between gap-2 sm:gap-3 sticky top-0 z-20 bg-[#08080f]/95 backdrop-blur">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button onClick={()=>setMenuOpen(true)} aria-label="Open menu" className="lg:hidden w-10 h-10 shrink-0 rounded-[10px] glass flex items-center justify-center cursor-pointer"><Menu size={17}/></button>
              <div className="text-[14px] sm:text-[14.5px] truncate">{t("Portfolio Admin","পোর্টফোলিও অ্যাডমিন",lang)}</div>
            </div>
            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
              <div className="hidden sm:block"><SyncBadge lang={lang}/></div>
              <Link to={`/${ADMIN_SLUG}/messages`} aria-label={t("Messages","মেসেজ",lang)} className="relative flex items-center justify-center w-10 h-10 sm:w-auto sm:h-auto cursor-pointer group">
                <Bell size={17} className="text-[#8f94a2] group-hover:text-[#e7b84b] transition"/>
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 sm:-top-1 sm:-right-1.5 min-w-[16px] h-[16px] flex items-center justify-center rounded-full bg-[#e7b84b] text-[#1a1410] text-[9px] font-[700] px-1 leading-none">{unreadCount > 99 ? "99+" : unreadCount}</span>
                )}
              </Link>
              <div className={`hidden md:flex text-[11.5px] items-center gap-2 ${tfaEnabled?"text-[#8f94a2]":"text-[#7e8391]"}`}><ShieldCheck size={14}/> {tfaEnabled ? t("2FA Enabled","2FA সক্রিয়",lang) : t("2FA Disabled","2FA নিষ্ক্রিয়",lang)}</div>
              <Link to={`/${ADMIN_SLUG}/security`} className="text-[11px] text-[#d5b96f] hover:underline cursor-pointer px-1">{t("Manage","ম্যানেজ",lang)}</Link>
            </div>
          </div>
          <div className="p-3 sm:p-5 md:p-8">
            <Suspense fallback={<PanelFallback />}>
              <AdminPanel activeKey={activeKey} lang={lang}/>
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}

function SyncBadge({lang}:{lang:Lang}){
  const { syncState, lastSavedAt } = useStore()
  const label =
    syncState === "saving" ? t("Saving…","সেভ হচ্ছে…",lang) :
    syncState === "local"  ? t("Saved on this device","এই ডিভাইসে সেভ",lang) :
    syncState === "saved"  ? t("Saved to database","ডাটাবেসে সেভ",lang) :
                             t("Ready","প্রস্তুত",lang)
  const tone =
    syncState === "local" ? "text-[#e3b83f] border-[#e3b83f]/35 bg-[#e3b83f]/8" :
    syncState === "saved" ? "text-[#79c98e] border-[#79c98e]/30 bg-[#79c98e]/8" :
                            "text-[#8f94a2] border-white/[0.12]"
  const dot =
    syncState === "local" ? "bg-[#e3b83f]" :
    syncState === "saved" ? "bg-[#79c98e]" : "bg-[#8f94a2] animate-pulse"

  return (
    <span
      className={`hidden md:inline-flex items-center gap-1.5 h-6 px-2 rounded-full border text-[10.5px] font-mono ${tone}`}
      title={
        syncState === "local"
          ? t("Supabase is unreachable — changes are stored in this browser and retried automatically.",
              "Supabase-এ পৌঁছানো যাচ্ছে না — পরিবর্তন এই ব্রাউজারে রাখা আছে, পরে আবার পাঠানো হবে।", lang)
          : lastSavedAt ? new Date(lastSavedAt).toLocaleTimeString() : ""
      }
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  )
}

// BUG-001 fix: route-driven panel renderer (previously always showed Dashboard)
function AdminPanel({activeKey, lang}:{activeKey:string, lang:Lang}){
  switch(activeKey){
    case "dashboard": return <AdminDash lang={lang}/>
    case "profile": return <ProfileEditor lang={lang}/>
    case "sections": return <SectionsManager lang={lang}/>
    case "services": return <ServicesManager lang={lang}/>
    case "backgrounds": return <PageBackgroundsManager lang={lang}/>
    case "experience": return <ExperienceManager lang={lang}/>
    case "education": return <EducationManager lang={lang}/>
    case "skills": return <SkillsManager lang={lang}/>
    case "projects": return <ProjectsManager lang={lang}/>
    case "achievements": return <AchievementsManager lang={lang}/>
    case "contact": return <ContactHireManager lang={lang}/>
    case "recs": return <TestimonialsManager lang={lang}/>
    case "blog": return <BlogManager lang={lang}/>
    case "messages": return <AdminMessages lang={lang}/>
    case "media": return <MediaManager lang={lang}/>
    case "analytics": return <AdminAnalytics lang={lang}/>
    case "email":
    case "email/contacts":
    case "email/compose":
    case "email/templates":
    case "email/logs":
    case "email/settings":
      return <EmailManager key={activeKey} lang={lang} initialTab={activeKey}/>
    case "cv": return <CVManager lang={lang}/>
    case "security": return <AdminSecurity lang={lang}/>
    case "cache": return <AdminCache lang={lang}/>
    default: return <AdminDash lang={lang}/>
  }
}





function AdminMessages({lang}:{lang:Lang}){
  const { messages, markRead, deleteMessage, contacts, updateContacts } = useStore()
  const fmt=(iso:string)=>{ try{ return new Date(iso).toLocaleString() }catch{ return iso } }

  const copyToClipboard = (text: string, type: "email" | "phone") => {
    navigator.clipboard.writeText(text)
    toast.success(type === "email" ? t("Email copied!", "ইমেইল কপি করা হয়েছে!", lang) : t("Phone number copied!", "ফোন নাম্বার কপি করা হয়েছে!", lang))
  }

  const handleUpdateContactType = async (msg: any, type: string) => {
    const nextContacts = [...contacts]
    const idx = nextContacts.findIndex((c) => c.email.toLowerCase() === msg.email.toLowerCase())

    if (type === "none") {
      if (idx !== -1) {
        nextContacts[idx] = { ...nextContacts[idx], tags: [] }
        await updateContacts(nextContacts)
        toast.success(t("Contact type cleared", "কন্ট্যাক্ট টাইপ সরানো হয়েছে", lang))
      }
      return
    }

    if (idx !== -1) {
      nextContacts[idx] = {
        ...nextContacts[idx],
        tags: [type]
      }
      await updateContacts(nextContacts)
      toast.success(t(`Updated to ${type.toUpperCase()}`, `কন্ট্যাক্ট টাইপ ${type} করা হয়েছে`, lang))
    } else {
      nextContacts.unshift({
        id: Math.random().toString(36).slice(2, 11),
        name: msg.name,
        email: msg.email,
        phone: msg.phone || "",
        company: "",
        source: "Contact Form",
        tags: [type],
        notes: `[Created from Message Inbox]\nMessage: ${msg.message}`,
        isStarred: false,
        lastContact: new Date().toISOString()
      })
      await updateContacts(nextContacts)
      toast.success(t(`Saved in CRM as ${type.toUpperCase()}`, `CRM-এ ${type} হিসেবে সেভ করা হয়েছে`, lang))
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="text-[24px] font-[720]">{t("Messages Inbox","মেসেজ ইনবক্স",lang)}</div>
        <span className="text-[12px] text-[#8a8f9c]">{messages.filter(m=>!m.read).length} {t("unread","অপঠিত",lang)} / {messages.length}</span>
      </div>
      {messages.length===0 ? (
        <div className="glass rounded-[18px] p-8 text-center text-[13.5px] text-[#8a8f9c]">
          {t("No messages yet. Submissions from the Contact form appear here live.","এখনো কোনো মেসেজ নেই। Contact ফর্মের মেসেজ এখানে লাইভ দেখাবে।",lang)}
        </div>
      ) : (
        <div className="glass rounded-[18px] p-4 space-y-2">
          {messages.map(d=>(
            <div key={d.id} className={`px-4 py-3 rounded-[12px] border ${d.read?"bg-white/[0.02] border-white/[0.05]":"bg-yellow-500/[0.04] border-yellow-500/20"}`}>
              <div className="flex flex-wrap justify-between gap-1 text-[13px]">
                <b className="flex items-center gap-2">{!d.read && <span className="w-2 h-2 rounded-full bg-[#e7b84b]"/>}{d.name}</b>
                <span className="text-[#8a8f9c] text-[11px]">{fmt(d.date)}</span>
              </div>
              
              <div className="text-[12px] text-[#9aa0ad] flex items-center flex-wrap gap-2 mt-1">
                <span className="flex items-center gap-1 bg-white/[0.02] border border-white/5 py-0.5 px-2 rounded-md">
                  <span>{d.email}</span>
                  <button onClick={() => copyToClipboard(d.email, "email")} className="p-0.5 hover:bg-white/10 rounded text-gold hover:text-white transition cursor-pointer" title={t("Copy Email", "ইমেইল কপি করুন", lang)}>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"/></svg>
                  </button>
                </span>
                {d.phone && (
                  <span className="flex items-center gap-1 bg-white/[0.02] border border-white/5 py-0.5 px-2 rounded-md">
                    <span>{d.phone}</span>
                    <button onClick={() => copyToClipboard(d.phone, "phone")} className="p-0.5 hover:bg-white/10 rounded text-gold hover:text-white transition cursor-pointer" title={t("Copy Phone", "ফোন কপি করুন", lang)}>
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"/></svg>
                    </button>
                  </span>
                )}
              </div>

              <div className="text-[13.5px] mt-2.5 break-words bg-black/[0.15] border border-white/[0.03] p-3 rounded-lg text-[#cbd0df]">{d.message}</div>
              
              <div className="mt-3 pt-3 border-t border-white/[0.03] flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11.5px] text-[#7e8391]">{t("CRM Contact Type:", "কন্ট্যাক্ট টাইপ:", lang)}</span>
                  <select
                    value={contacts.find(c => c.email.toLowerCase() === d.email.toLowerCase())?.tags[0] || "none"}
                    onChange={(e) => handleUpdateContactType(d, e.target.value)}
                    className="text-[11px] px-2.5 py-1 rounded-md bg-black/45 border border-white/10 outline-none cursor-pointer text-[#cbd0df] hover:border-gold/30 hover:bg-black/60 transition"
                    title={t("CRM Contact Type", "কন্ট্যাক্ট টাইপ", lang)}
                    aria-label={t("CRM Contact Type", "কন্ট্যাক্ট টাইপ", lang)}
                  >
                    <option value="none">{t("Not Classified", "শ্রেণীবিন্যাস ছাড়া", lang)}</option>
                    <option value="lead">{t("Lead", "লিড (সম্ভাব্য)", lang)}</option>
                    <option value="client">{t("Client", "ক্লায়েন্ট", lang)}</option>
                    <option value="partner">{t("Partner", "পার্টনার", lang)}</option>
                    <option value="spam">{t("Spam", "স্প্যাম (বাতিল)", lang)}</option>
                  </select>
                </div>

                <div className="flex flex-wrap gap-2 text-[12px]">
                  {!d.read && (
                    <button
                      onClick={()=>markRead(d.id)}
                      className="flex items-center gap-1.5 px-3 py-[6px] rounded-full glass cursor-pointer hover:bg-white/[0.07] transition active:scale-95 text-[#a8b4c8]"
                    >
                      <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>
                      <span>{t("Mark read","পঠিত",lang)}</span>
                    </button>
                  )}
                  <a
                    href={`/${ADMIN_SLUG}/email?to=${encodeURIComponent(d.email)}&name=${encodeURIComponent(d.name)}&subject=${encodeURIComponent("Re: " + (d.subject || "Your Message"))}`}
                    className="flex items-center gap-1.5 px-3 py-[6px] rounded-full glass cursor-pointer hover:bg-blue-500/[0.12] text-[#7eb8f7] transition active:scale-95"
                  >
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
                    <span>{t("Reply","উত্তর দিন",lang)}</span>
                  </a>
                  <button
                    onClick={()=>deleteMessage(d.id)}
                    className="flex items-center gap-1.5 px-3 py-[6px] rounded-full glass text-[#f29696] cursor-pointer hover:bg-red-500/[0.12] transition active:scale-95"
                  >
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path strokeLinecap="round" strokeLinejoin="round" d="M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>
                    <span>{t("Delete","মুছুন",lang)}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function AdminAnalytics({lang}:{lang:Lang}){
  return <AnalyticsDashboard lang={lang} />
}


function AdminSecurity({lang}:{lang:Lang}){
  const { admin_2fa, updateAdmin2FA } = useStore()
  const tfaOn = admin_2fa?.enabled || false
  
  const [setupSecret, setSetupSecret] = useState("")
  const [code, setCode] = useState("")
  const [err, setErr] = useState("")
  const [success, setSuccess] = useState("")
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)

  // ---- Change Credentials state ----
  const { user: authUser, changeCredentials } = useAuth()
  const currentEmail = authUser?.email || "—"
  const maskedEmail = currentEmail.replace(/(.{2})(.*)(@.*)/, "$1***$3")
  const [credForm, setCredForm] = useState({ newEmail: "", currentPass: "", newPass: "", confirmPass: "" })
  const [credBusy, setCredBusy] = useState(false)
  const [credErr, setCredErr] = useState("")
  const [credSuccess, setCredSuccess] = useState("")

  const handleCredSubmit = async () => {
    setCredErr(""); setCredSuccess(""); setCredBusy(true)
    if (!credForm.currentPass) { setCredBusy(false); setCredErr(t("Current password is required.", "বর্তমান পাসওয়ার্ড আবশ্যক।", lang)); return }
    if (credForm.newPass && credForm.newPass.length < 6) { setCredBusy(false); setCredErr(t("New password must be at least 6 characters.", "নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষর হতে হবে।", lang)); return }
    if (credForm.newPass && credForm.newPass !== credForm.confirmPass) { setCredBusy(false); setCredErr(t("New passwords do not match.", "নতুন পাসওয়ার্ড মিলছে না।", lang)); return }

    const result = await changeCredentials({
      currentPassword: credForm.currentPass,
      newEmail: credForm.newEmail || undefined,
      newPassword: credForm.newPass || "",
    })
    setCredBusy(false)
    if (result.success) {
      setCredSuccess(
        credForm.newEmail
          ? t("Updated. Confirm the change from the email Supabase sends to the new address.", "আপডেট হয়েছে। নতুন ঠিকানায় Supabase-এর পাঠানো ইমেইল থেকে কনফার্ম করুন।", lang)
          : t("Password updated successfully.", "পাসওয়ার্ড সফলভাবে আপডেট হয়েছে।", lang)
      )
      setCredForm({ newEmail: "", currentPass: "", newPass: "", confirmPass: "" })
    } else {
      setCredErr(result.error || t("Failed to update.", "আপডেট করতে ব্যর্থ।", lang))
    }
  }

  const handleStartSetup = () => {
    setSetupSecret(generateSecret())
    setErr("")
    setSuccess("")
  }

  const otpauthURI = setupSecret ? getOTPAuthURI("muntasir", setupSecret) : ""
  const qrCodeUrl = setupSecret ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(otpauthURI)}` : ""

  const handleCopy = () => {
    if (setupSecret) {
      navigator.clipboard.writeText(setupSecret)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const handleVerifyAndEnable = async () => {
    if (!setupSecret) return
    setErr("")
    setSuccess("")
    setBusy(true)
    const isValid = await verifyTOTP(setupSecret, code)
    if (isValid) {
      const encrypted = encryptSecret(setupSecret, ADMIN_2FA_PASSPHRASE)
      await updateAdmin2FA({ enabled: true, encryptedSecret: encrypted })
      localStorage.setItem("rm_admin_2fa_enabled", "1")
      sessionStorage.setItem("rm_admin_2fa", "1")
      setBusy(false)
      setSuccess("Two-Factor Authentication successfully enabled!")
      setTimeout(() => {
        setSetupSecret("")
        setCode("")
      }, 1500)
    } else {
      setBusy(false)
      setErr("Invalid code. Please try again.")
    }
  }

  const handleDisable = async () => {
    setBusy(true)
    await updateAdmin2FA({ enabled: false, encryptedSecret: "" })
    localStorage.removeItem("rm_admin_2fa_enabled")
    sessionStorage.removeItem("rm_admin_2fa")
    setBusy(false)
    window.location.reload()
  }

  return (
    <div className="space-y-5">
      <div className="text-[24px] font-[720]">{t("Security & 2FA","সিকিউরিটি ও 2FA",lang)}</div>
      
      {tfaOn ? (
        <div className="glass rounded-[18px] p-5 space-y-4 max-w-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#e2f7e6]/10 flex items-center justify-center border border-[#6ad08a]/20">
              <ShieldCheck className="text-[#6ad08a]" size={20}/>
            </div>
            <div>
              <div className="text-[14.5px] font-[650] text-[#6ad08a]">{t("Two-Factor Authentication is Active","টু-ফ্যাক্টর অথেন্টিকেশন সক্রিয় আছে",lang)}</div>
              <div className="text-[11.5px] text-[#9aa0ad]">{t("Your account is secured with Google Authenticator.","আপনার অ্যাকাউন্ট গুগল অথেনটিকেটর দ্বারা সুরক্ষিত।",lang)}</div>
            </div>
          </div>
          <div className="border-t border-white/5 pt-4">
            <button onClick={handleDisable} disabled={busy} className="px-5 h-[38px] rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/25 border border-red-500/20 text-[13px] font-[600] transition cursor-pointer disabled:opacity-50">
              {t("Disable 2FA","2FA নিষ্ক্রিয় করুন",lang)}
            </button>
          </div>
        </div>
      ) : (
        <div className="glass rounded-[18px] p-6 max-w-2xl space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-yellow-500/10 flex items-center justify-center border border-yellow-500/20">
              <Lock className="text-gold" size={18}/>
            </div>
            <div>
              <div className="text-[14.5px] font-[650] text-white">{t("Enable Two-Factor Authentication","টু-ফ্যাক্টর অথেন্টিকেশন চালু করুন",lang)}</div>
              <div className="text-[11.5px] text-[#9aa0ad]">{t("Secure your admin portal access by linking Google Authenticator.","গুগল অথেনটিকেটর লিংক করে এডমিন পোর্টাল সুরক্ষিত করুন।",lang)}</div>
            </div>
          </div>

          {!setupSecret ? (
            <div className="border-t border-white/5 pt-5 text-center py-6">
              <button onClick={handleStartSetup} className="px-6 h-[44px] rounded-xl bg-gold text-[#1a1410] font-[650] text-[13.5px] hover:brightness-110 transition cursor-pointer">
                {t("Set Up Two-Factor Authentication","২-ফ্যাক্টর অথেন্টিকেশন সেটআপ করুন",lang)}
              </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-[180px_1fr] gap-6 items-start border-t border-white/5 pt-5 animate-fadeIn">
              <div className="bg-white p-2 rounded-lg inline-block mx-auto md:mx-0 shadow-md">
                <img src={qrCodeUrl} alt="2FA QR Code" className="w-[160px] h-[160px] object-contain" />
              </div>
              
              <div className="space-y-4">
                <div className="space-y-1.5 text-[12.8px] text-[#b5bac7]">
                  <p className="font-semibold text-white">1. Scan QR Code or manual enter Setup Key:</p>
                  <div className="flex items-center gap-2 mt-2">
                    <code className="bg-black/30 border border-white/10 px-3 py-1.5 rounded-[8px] text-[13px] font-mono text-gold tracking-wider select-all">{setupSecret}</code>
                    <button onClick={handleCopy} className="px-3 h-8 rounded-[8px] glass text-[11.5px] font-medium hover:bg-white/10 transition cursor-pointer">
                      {copied ? t("Copied!","কপি হয়েছে!",lang) : t("Copy","কপি করুন",lang)}
                    </button>
                  </div>
                </div>

                <div className="space-y-2 border-t border-white/5 pt-4">
                  <p className="text-[12.8px] font-semibold text-white">2. Enter 6-digit code to verify & enable:</p>
                  <div className="flex gap-2">
                    <input value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,""))} maxLength={6} placeholder="000000" disabled={busy}
                      className="w-32 text-center text-[16px] font-mono h-[38px] rounded-lg bg-black/25 border border-white/12 outline-none focus:border-yellow-500/40 text-[#e8e9ef] caret-gold"/>
                    <button onClick={handleVerifyAndEnable} disabled={code.length!==6 || busy} className="px-5 h-[38px] rounded-lg bg-gold text-[#1a1410] font-[650] text-[13px] hover:brightness-110 disabled:opacity-50 transition cursor-pointer flex items-center gap-2">
                      {busy && <span className="w-3.5 h-3.5 border-2 border-black/40 border-t-black rounded-full animate-spin"/>}
                      {t("Verify & Enable","যাচাই ও সক্রিয় করুন",lang)}
                    </button>
                  </div>
                  {err && <div className="text-[12.5px] text-[#f29696] mt-1.5">{err}</div>}
                  {success && <div className="text-[12.5px] text-[#6ad08a] mt-1.5">{success}</div>}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---- Change Credentials Card ---- */}
      <div className="glass rounded-[18px] p-6 max-w-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#e7b84b]/10 flex items-center justify-center border border-[#e7b84b]/20">
            <UserCheck className="text-[#e7b84b]" size={18}/>
          </div>
          <div>
            <div className="text-[14.5px] font-[650]">{t("Account Settings","অ্যাকাউন্ট সেটিংস",lang)}</div>
            <div className="text-[11.5px] text-[#9aa0ad]">{t("Change username/email and password","ইউজারনেম/ইমেইল ও পাসওয়ার্ড পরিবর্তন করুন",lang)}</div>
          </div>
        </div>

        <div className="border-t border-white/5 pt-4 space-y-1 text-[13px]">
          <div className="text-[#9aa0ad]">{t("Current Email","বর্তমান ইমেইল",lang)}</div>
          <div className="text-[#e8e9ef] font-mono font-[600]">{maskedEmail}</div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="text-[12px] text-[#9aa0ad] font-semibold">{t("New Email (optional)","নতুন ইমেইল (ঐচ্ছিক)",lang)}</label>
            <input value={credForm.newEmail} onChange={e => setCredForm({ ...credForm, newEmail: e.target.value })} placeholder="new@email.com" disabled={credBusy}
              className="w-full mt-[6px] px-3 h-[40px] rounded-[9px] bg-black/25 border border-white/12 outline-none text-[#e8e9ef] text-[13.5px] focus:border-[#e7b84b]/40 transition disabled:opacity-50"/>
          </div>
          <div>
            <label className="text-[12px] text-[#9aa0ad] font-semibold">{t("New Password (optional)","নতুন পাসওয়ার্ড (ঐচ্ছিক)",lang)}</label>
            <input type="password" value={credForm.newPass} onChange={e => setCredForm({ ...credForm, newPass: e.target.value })} placeholder="••••••" disabled={credBusy}
              className="w-full mt-[6px] px-3 h-[40px] rounded-[9px] bg-black/25 border border-white/12 outline-none text-[#e8e9ef] text-[13.5px] focus:border-[#e7b84b]/40 transition disabled:opacity-50"/>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="text-[12px] text-[#9aa0ad] font-semibold">{t("Confirm New Password","নতুন পাসওয়ার্ড নিশ্চিত করুন",lang)}</label>
            <input type="password" value={credForm.confirmPass} onChange={e => setCredForm({ ...credForm, confirmPass: e.target.value })} placeholder="••••••" disabled={credBusy}
              className="w-full mt-[6px] px-3 h-[40px] rounded-[9px] bg-black/25 border border-white/12 outline-none text-[#e8e9ef] text-[13.5px] focus:border-[#e7b84b]/40 transition disabled:opacity-50"/>
          </div>
          <div>
            <label className="text-[12px] text-[#f29696] font-semibold">{t("Current Password (required)","বর্তমান পাসওয়ার্ড (আবশ্যক)",lang)}</label>
            <input type="password" value={credForm.currentPass} onChange={e => setCredForm({ ...credForm, currentPass: e.target.value })} placeholder="••••••" disabled={credBusy}
              className="w-full mt-[6px] px-3 h-[40px] rounded-[9px] bg-black/25 border border-[#f29696]/20 outline-none text-[#e8e9ef] text-[13.5px] focus:border-[#f29696]/40 transition disabled:opacity-50"/>
          </div>
        </div>

        {credErr && <div className="text-[12.5px] text-[#f29696] bg-red-500/5 rounded-lg px-3 py-2 border border-red-500/15">{credErr}</div>}
        {credSuccess && <div className="text-[12.5px] text-[#6ad08a] bg-green-500/5 rounded-lg px-3 py-2 border border-green-500/15">{credSuccess}</div>}

        {tfaOn && (
          <div className="text-[11.5px] text-[#e7b84b] bg-yellow-500/5 rounded-lg px-3 py-2 border border-yellow-500/15 flex items-start gap-2">
            <AlertTriangle size={14} className="mt-0.5 shrink-0"/>
            <span>{t("Changing password will disable 2FA. You will need to set it up again after the change.","পাসওয়ার্ড পরিবর্তন করলে 2FA নিষ্ক্রিয় হবে। পরিবর্তনের পর আবার সেটআপ করতে হবে।",lang)}</span>
          </div>
        )}

        <button onClick={handleCredSubmit} disabled={credBusy || !credForm.currentPass}
          className="px-6 h-[40px] rounded-full bg-[#e7b84b] text-[#1a1410] font-[650] text-[13.8px] hover:brightness-110 transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed">
          {credBusy && <span className="w-3.5 h-3.5 border-2 border-black/40 border-t-black rounded-full animate-spin"/>}
          {t("Update Credentials","তথ্য আপডেট করুন",lang)}
        </button>
      </div>
    </div>
  )
}


function AdminCache({lang}:{lang:Lang}){
  const [entries,setEntries]=useState<{key:string; bytes:number; expiresAt?:number}[]>([])
  const [clearing,setClearing]=useState(false)

  const readCache=()=>{
    const list:{key:string; bytes:number; expiresAt?:number}[]=[]
    try{
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i)
        if(!key) continue
        const isCache = key.startsWith("cache:") || key === "rm_contact_hits"
        if(!isCache) continue
        const raw=localStorage.getItem(key)||""
        let expiresAt:number|undefined
        try{ const parsed=JSON.parse(raw); if(parsed && typeof parsed.expiresAt==="number") expiresAt=parsed.expiresAt }catch{ /* not json */ }
        list.push({key,bytes:raw.length,expiresAt})
      }
    }catch{ /* private mode */ }
    list.sort((a,b)=>a.key.localeCompare(b.key))
    setEntries(list)
  }

  useEffect(()=>{ readCache() },[])

  const handleClearCache=async()=>{
    setClearing(true)
    try{
      // Only the disposable caches: GitHub stats, contact rate-limit hits, etc.
      // The content mirror (rm_content_v1) and the admin session are never touched.
      const keys:string[]=[]
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i)
        if(key && (key.startsWith("cache:") || key==="rm_contact_hits")) keys.push(key)
      }
      keys.forEach(k=>localStorage.removeItem(k))
      readCache()
      toast.success(t("Cache cleared — content and login are untouched.","ক্যাশ পরিষ্কার হয়েছে — কনটেন্ট ও লগইন অক্ষত আছে।",lang))
    }finally{
      setClearing(false)
    }
  }

  const totalBytes=entries.reduce((n,e)=>n+e.bytes,0)
  const mirrorBytes=(()=>{ try{ return (localStorage.getItem("rm_content_v1")||"").length }catch{ return 0 } })()

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h2 className="text-[24px] font-[720]">{t("Cache","ক্যাশ",lang)}</h2>
        <p className="text-[13px] text-[#7e8391] mt-1.5">
          {t("These are disposable caches (GitHub stats, rate-limit counters). Clearing them never touches your content or your login.",
             "এগুলো অস্থায়ী ক্যাশ (GitHub স্ট্যাটস, রেট-লিমিট কাউন্টার)। পরিষ্কার করলে আপনার কনটেন্ট বা লগইন মুছবে না।",lang)}
        </p>
      </div>

      <div className="glass rounded-[16px] p-4">
        <div className="flex items-center justify-between text-[11.5px] font-mono text-[#8f94a2] pb-3 border-b border-white/[0.06]">
          <span>{t("KEY","কী",lang)}</span>
          <span>{entries.length} {t("entries","টি",lang)} · {(totalBytes/1024).toFixed(1)} KB</span>
        </div>
        {entries.length===0 ? (
          <div className="py-6 text-center text-[12.5px] text-[#7e8391]">{t("No cached entries.","কোনো ক্যাশ নেই।",lang)}</div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {entries.map(e=>(
              <div key={e.key} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-[12px] font-mono text-[#d5d8e0] truncate">{e.key}</div>
                  <div className="text-[10.5px] text-[#6f7480] font-mono mt-[2px]">
                    {(e.bytes/1024).toFixed(1)} KB
                    {e.expiresAt ? ` · ${e.expiresAt>Date.now() ? Math.ceil((e.expiresAt-Date.now())/60000)+"m"+t(" left"," বাকি",lang) : t("expired","মেয়াদোত্তীর্ণ",lang)}` : ""}
                  </div>
                </div>
                <button onClick={()=>{ localStorage.removeItem(e.key); readCache() }}
                  className="text-[11px] text-[#9aa0ad] hover:text-[#f29696] transition-colors shrink-0">
                  {t("Remove","মুছুন",lang)}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="glass rounded-[16px] p-4 flex items-center justify-between gap-4">
        <div>
          <div className="text-[12.5px] text-[#e8e9ef]">{t("Offline content copy","অফলাইন কনটেন্ট কপি",lang)}</div>
          <div className="text-[11px] text-[#7e8391] mt-[2px]">
            {t("Kept on purpose so an edit is never lost. Managed automatically.","এডিট যাতে না হারায় সেজন্য রাখা হয়। অটো ম্যানেজড।",lang)}
          </div>
        </div>
        <div className="text-[11.5px] font-mono text-[#8f94a2]">{(mirrorBytes/1024).toFixed(1)} KB</div>
      </div>

      <button
        onClick={handleClearCache}
        disabled={clearing || entries.length===0}
        className="px-5 h-10 rounded-full bg-[#e7b84b] text-[#15121a] font-[650] text-[13px] cursor-pointer hover:brightness-110 transition disabled:opacity-50 flex items-center gap-1.5"
      >
        {clearing && <span className="w-3.5 h-3.5 border-2 border-black/40 border-t-black rounded-full animate-spin"/>}
        {t("Clear cached data","ক্যাশ ডাটা পরিষ্কার করুন",lang)}
      </button>
    </div>
  )
}

function AdminLogin({lang, linkError}:{lang:Lang; linkError?: string}){
  const [email,setEmail]=useState("")
  const [pass,setPass]=useState("")
  const [err,setErr]=useState(linkError || "")
  const [info,setInfo]=useState(()=>{
    // Set right after a successful password recovery, so the admin gets a
    // "password changed" confirmation instead of a silent login form.
    try {
      if (sessionStorage.getItem(ADMIN_RECOVERY_DONE_KEY) === "1") {
        sessionStorage.removeItem(ADMIN_RECOVERY_DONE_KEY)
        return "পাসওয়ার্ড পরিবর্তন হয়েছে — নতুন পাসওয়ার্ড দিয়ে লগইন করুন। / Password updated — sign in with your new password."
      }
    } catch { /* ignore */ }
    return ""
  })
  const [busy,setBusy]=useState(false)
  const [showReset,setShowReset]=useState(false)
  const [showPw,setShowPw]=useState(false)
  const [showRescue,setShowRescue]=useState(false)
  const [rescueCode,setRescueCode]=useState("")
  const [rescuePw,setRescuePw]=useState("")
  const [rescuePw2,setRescuePw2]=useState("")
  const { login, sendPasswordReset, resetWithRecoveryCode } = useAuth()

  useEffect(()=>{ if(linkError) setErr(linkError) },[linkError])

  const submit=async()=>{
    setErr(""); setInfo(""); setBusy(true)
    const result = await login(email.trim(), pass)
    setBusy(false)
    if(!result.success){ setErr(result.error || "Login failed") }
  }

  const submitRescue=async()=>{
    setErr(""); setInfo("")
    if(rescuePw.length<8){ setErr(t("Password must be at least 8 characters.","পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।",lang)); return }
    if(rescuePw!==rescuePw2){ setErr(t("The two passwords do not match.","দুইবার লেখা পাসওয়ার্ড মিলছে না।",lang)); return }
    setBusy(true)
    const result = await resetWithRecoveryCode(email.trim(), rescueCode, rescuePw)
    setBusy(false)
    if(result.success){
      setRescueCode(""); setRescuePw(""); setRescuePw2(""); setShowRescue(false)
      setInfo(t("Password changed — sign in with your new password.","পাসওয়ার্ড বদলানো হয়েছে — নতুন পাসওয়ার্ড দিয়ে লগইন করুন।",lang))
    } else {
      setErr(result.error || "Could not change the password")
    }
  }

  const requestReset=async()=>{
    setErr(""); setInfo(""); setBusy(true)
    const result = await sendPasswordReset(email.trim() || "mm.xihab@gmail.com")
    setBusy(false)
    if (result.success) setInfo(t("Reset link sent — check your inbox.","রিসেট লিংক পাঠানো হয়েছে — ইমেইল দেখুন।",lang))
    else setErr(result.error || "Could not send the reset link")
  }

  const field = "w-full px-4 h-[46px] rounded-[10px] bg-black/25 border border-white/[0.12] outline-none focus:border-[#e7b84b]/60 disabled:opacity-50 text-[#e8e9ef] caret-[#e7b84b] cursor-text"

  return (
    <div className="force-dark min-h-[100dvh] bg-[#07070b] flex items-center justify-center px-4 sm:px-5 py-10 relative overflow-hidden cursor-default">
      <div className="absolute inset-0 opacity-40" style={{background:"radial-gradient(900px 520px at 50% -10%, rgba(231,184,75,0.10), transparent)"}}/>
      <div className="relative w-full max-w-[420px] glass-strong rounded-[16px] p-[26px]">
        <div className="flex items-center justify-between">
          <div className="text-[12px] font-mono text-[#e5c371]">ADMIN PORTAL</div>
          <div className="text-[10.5px] px-2 py-[3px] rounded-full bg-[#3a5a2a]/40 text-[#8fcf6a] border border-[#5a8a3a]/30">Supabase Auth</div>
        </div>
        <div className="text-[24px] font-[720] mt-2">{t("Admin Login","অ্যাডমিন লগইন",lang)}</div>
        <div className="text-[11.5px] text-[#7e8391] mt-1">
          {t("Sign in with your admin email and password.","অ্যাডমিন ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।",lang)}
        </div>

        <form onSubmit={e=>{e.preventDefault(); submit()}} className="mt-6 space-y-4">
          <input required type="email" id="admin_email" name="admin_email" autoComplete="username"
            value={email} onChange={e=>{setEmail(e.target.value);setErr("")}}
            placeholder={t("Email","ইমেইল",lang)} disabled={busy} className={field}/>
          <div className="relative">
            <input required type={showPw?"text":"password"} id="admin_password" name="admin_password" autoComplete="current-password"
              value={pass} onChange={e=>{setPass(e.target.value);setErr("")}}
              placeholder={t("Password","পাসওয়ার্ড",lang)} disabled={busy} className={field + " pr-12"} />
            <button type="button" tabIndex={-1} onClick={()=>setShowPw(v=>!v)}
              aria-label={showPw?"Hide password":"Show password"}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-8 px-2 rounded-[8px] text-[11px] text-[#9aa0af] hover:text-[#e5c371] cursor-pointer transition-colors">
              {showPw ? t("Hide","লুকান",lang) : t("Show","দেখান",lang)}
            </button>
          </div>
          {err && <div className="text-[12.5px] text-[#f29696] bg-[#2a1414] border border-[#f29696]/20 rounded-[10px] px-3 py-2">{err}</div>}
          {info && <div className="text-[12.5px] text-[#8fcf6a] bg-[#16240f] border border-[#8fcf6a]/25 rounded-[10px] px-3 py-2">{info}</div>}
          <button type="submit" disabled={busy} className="w-full h-[46px] rounded-[10px] bg-[#e7b84b] text-[#1a1410] font-[650] disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer hover:brightness-110 transition">
            {busy ? <span className="w-4 h-4 border-2 border-[#1a1410]/40 border-t-[#1a1410] rounded-full animate-spin"/> : null}
            {t("Login","লগইন",lang)}
          </button>
        </form>

        <div className="mt-4 text-center">
          <button type="button" onClick={()=>setShowReset(v=>!v)} className="text-[11.5px] text-[#8f94a2] hover:text-[#e5c371] transition-colors">
            {t("Forgot password?","পাসওয়ার্ড ভুলে গেছেন?",lang)}
          </button>
          {showReset && (
            <div className="mt-3 text-left">
              <button type="button" onClick={requestReset} disabled={busy}
                className="w-full h-[38px] rounded-[10px] border border-white/[0.14] text-[12.5px] text-[#d6d8e0] hover:border-[#e7b84b]/50 disabled:opacity-50 transition-colors">
                {t("Email me a reset link","রিসেট লিংক ইমেইলে পাঠান",lang)}
              </button>
            </div>
          )}
          <button type="button" onClick={()=>{setShowRescue(v=>!v);setErr("");setInfo("")}}
            className="mt-2 text-[11.5px] text-[#8f94a2] hover:text-[#e5c371] transition-colors">
            {t("No reset email? Use your recovery code","রিসেট ইমেইল আসছে না? রিকভারি কোড দিয়ে পাসওয়ার্ড বদলান",lang)}
          </button>
          {showRescue && (
            <form onSubmit={e=>{e.preventDefault(); submitRescue()}} className="mt-3 space-y-2 text-left">
              <div className="text-[11px] text-[#7e8391] leading-[1.5]">
                {t("Enter the recovery code you saved when the site was set up, plus a new password.",
                   "সাইট সেটআপের সময় যে রিকভারি কোড দেওয়া হয়েছিল সেটা আর একটি নতুন পাসওয়ার্ড দিন।",lang)}
              </div>
              <input type="text" required value={rescueCode} onChange={e=>{setRescueCode(e.target.value);setErr("")}}
                placeholder={t("Recovery code","রিকভারি কোড",lang)} disabled={busy}
                autoComplete="off" spellCheck={false}
                className="w-full px-3 h-[40px] rounded-[10px] bg-black/25 border border-white/[0.12] outline-none focus:border-[#e7b84b]/60 text-[13px] font-mono text-[#e8e9ef] caret-[#e7b84b] cursor-text"/>
              <input type="password" required value={rescuePw} onChange={e=>{setRescuePw(e.target.value);setErr("")}}
                placeholder={t("New password","নতুন পাসওয়ার্ড",lang)} disabled={busy} autoComplete="new-password"
                className="w-full px-3 h-[40px] rounded-[10px] bg-black/25 border border-white/[0.12] outline-none focus:border-[#e7b84b]/60 text-[13px] text-[#e8e9ef] caret-[#e7b84b] cursor-text"/>
              <input type="password" required value={rescuePw2} onChange={e=>{setRescuePw2(e.target.value);setErr("")}}
                placeholder={t("Repeat new password","আবার নতুন পাসওয়ার্ড",lang)} disabled={busy} autoComplete="new-password"
                className="w-full px-3 h-[40px] rounded-[10px] bg-black/25 border border-white/[0.12] outline-none focus:border-[#e7b84b]/60 text-[13px] text-[#e8e9ef] caret-[#e7b84b] cursor-text"/>
              {err && <div className="text-[12.5px] text-[#f29696] bg-[#2a1414] border border-[#f29696]/20 rounded-[10px] px-3 py-2">{err}</div>}
              <button type="submit" disabled={busy}
                className="w-full h-[38px] rounded-[10px] bg-[#e7b84b]/90 text-[#1a1410] font-[650] text-[12.5px] disabled:opacity-50 hover:brightness-110 transition">
                {busy ? t("Saving…","সেভ হচ্ছে…",lang) : t("Set new password","নতুন পাসওয়ার্ড সেট করুন",lang)}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

function AdminPasswordReset({lang, onCancel}:{lang:Lang; onCancel:()=>Promise<void>}){
  const [pw,setPw]=useState("")
  const [confirm,setConfirm]=useState("")
  const [err,setErr]=useState("")
  const [busy,setBusy]=useState(false)
  const [showPw,setShowPw]=useState(false)
  const { completeRecovery } = useAuth()

  const submit=async()=>{
    setErr("")
    if(pw.length<8){ setErr(t("Password must be at least 8 characters.","পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।",lang)); return }
    if(pw!==confirm){ setErr(t("The two passwords do not match.","দুইবার লেখা পাসওয়ার্ড মিলছে না।",lang)); return }
    setBusy(true)
    const result = await completeRecovery(pw)
    setBusy(false)
    if(!result.success) setErr(result.error || "Could not update the password")
  }

  const field = "w-full px-4 h-[46px] rounded-[10px] bg-black/25 border border-white/[0.12] outline-none focus:border-[#e7b84b]/60 disabled:opacity-50 text-[#e8e9ef] caret-[#e7b84b] cursor-text"

  return (
    <div className="force-dark min-h-[100dvh] bg-[#07070b] flex items-center justify-center px-4 sm:px-5 py-10 relative overflow-hidden cursor-default">
      <div className="absolute inset-0 opacity-40" style={{background:"radial-gradient(900px 520px at 50% -10%, rgba(231,184,75,0.10), transparent)"}}/>
      <div className="relative w-full max-w-[420px] glass-strong rounded-[16px] p-[26px]">
        <div className="flex items-center justify-between">
          <div className="text-[12px] font-mono text-[#e5c371]">ADMIN PORTAL</div>
          <div className="text-[10.5px] px-2 py-[3px] rounded-full bg-[#3a5a2a]/40 text-[#8fcf6a] border border-[#5a8a3a]/30">{t("Reset link verified","লিংক যাচাই হয়েছে",lang)}</div>
        </div>
        <div className="text-[24px] font-[720] mt-2">{t("Set a new password","নতুন পাসওয়ার্ড দিন",lang)}</div>
        <div className="text-[11.5px] text-[#7e8391] mt-1">
          {t("Choose a new password for your admin account, then sign in again.","অ্যাডমিন অ্যাকাউন্টের জন্য নতুন পাসওয়ার্ড দিন, তারপর আবার লগইন করুন।",lang)}
        </div>

        <form onSubmit={e=>{e.preventDefault(); submit()}} className="mt-6 space-y-4">
          <div className="relative">
            <input required type={showPw?"text":"password"} autoComplete="new-password"
              value={pw} onChange={e=>{setPw(e.target.value);setErr("")}}
              placeholder={t("New password","নতুন পাসওয়ার্ড",lang)} disabled={busy} className={field + " pr-12"} />
            <button type="button" tabIndex={-1} onClick={()=>setShowPw(v=>!v)}
              aria-label={showPw?"Hide password":"Show password"}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-8 px-2 rounded-[8px] text-[11px] text-[#9aa0af] hover:text-[#e5c371] cursor-pointer transition-colors">
              {showPw ? t("Hide","লুকান",lang) : t("Show","দেখান",lang)}
            </button>
          </div>
          <input required type={showPw?"text":"password"} autoComplete="new-password"
            value={confirm} onChange={e=>{setConfirm(e.target.value);setErr("")}}
            placeholder={t("Repeat new password","আবার নতুন পাসওয়ার্ড",lang)} disabled={busy} className={field}/>
          {err && <div className="text-[12.5px] text-[#f29696] bg-[#2a1414] border border-[#f29696]/20 rounded-[10px] px-3 py-2">{err}</div>}
          <button type="submit" disabled={busy} className="w-full h-[46px] rounded-[10px] bg-[#e7b84b] text-[#1a1410] font-[650] disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer hover:brightness-110 transition">
            {busy ? <span className="w-4 h-4 border-2 border-[#1a1410]/40 border-t-[#1a1410] rounded-full animate-spin"/> : null}
            {t("Save new password","নতুন পাসওয়ার্ড সংরক্ষণ করুন",lang)}
          </button>
        </form>

        <div className="mt-4 text-center">
          <button type="button" onClick={()=>{ void onCancel() }} disabled={busy} className="text-[11.5px] text-[#8f94a2] hover:text-[#e5c371] transition-colors disabled:opacity-50">
            {t("Cancel and go back to login","বাতিল করে লগইনে ফিরুন",lang)}
          </button>
        </div>
      </div>
    </div>
  )
}

function Admin2FA({onVerify}:{onVerify:()=>void}){
  const [code,setCode]=useState("")
  const [err,setErr]=useState("")
  const [busy,setBusy]=useState(false)
  const { admin_2fa } = useStore()
  const verify=async()=>{
    setBusy(true)
    setErr("")
    const encryptedSecret = admin_2fa?.encryptedSecret || ""
    if(!encryptedSecret){
      // fallback if somehow enabled but no secret exists (auto-bypass or verify always true)
      setBusy(false)
      onVerify()
      return
    }
    const secret = decryptSecret(encryptedSecret, ADMIN_2FA_PASSPHRASE)
    const isValid = await verifyTOTP(secret, code)
    setBusy(false)
    if(isValid){
      onVerify()
    } else {
      setErr("Invalid 2FA code. Please verify from Google Authenticator.")
    }
  }
  return (
    <div className="force-dark min-h-[100dvh] bg-[#07070b] flex items-center justify-center px-4 sm:px-5 py-10 cursor-default">
      <div className="w-full max-w-[420px] glass-strong rounded-[22px] p-[26px] text-center">
        <div className="w-14 h-14 mx-auto rounded-[16px] bg-[#14141f] gold-ring flex items-center justify-center"><Lock size={22} className="text-[#f1cf7a]"/></div>
        <div className="text-[22px] font-[700] mt-4">Two-Factor Authentication</div>
        <div className="text-[13px] text-[#9da2af] mt-1">Enter the 6-digit code from Google Authenticator.</div>
        <input value={code} onChange={e=>{setCode(e.target.value.replace(/\D/g,""));setErr("")}} maxLength={6} placeholder="000000" disabled={busy}
          className="mt-5 w-full text-center tracking-[0.42em] text-[26px] font-mono px-4 h-[56px] rounded-[14px] bg-black/30 border border-white/[0.14] outline-none focus:border-yellow-500/50 text-[#e8e9ef] caret-[#e7b84b] cursor-text"/>
        {err && <div className="text-[12.5px] text-[#f29696] mt-3">{err}</div>}
        <button onClick={()=> code.length===6 && !busy && verify()} disabled={code.length!==6 || busy} className="mt-4 w-full h-[46px] rounded-[12px] bg-[#e7b84b] text-[#1a1410] font-[650] cursor-pointer hover:brightness-110 transition flex items-center justify-center gap-2">
          {busy ? <span className="w-4 h-4 border-2 border-[#1a1410]/40 border-t-[#1a1410] rounded-full animate-spin"/> : null}
          Verify & Enter
        </button>
      </div>
    </div>
  )
}

function AdminDash({lang}:{lang:Lang}){
  const { messages, cvCount, projects, services, blogPosts, skills, visibility, admin_2fa } = useStore()
  const { user } = useAuth()
  const tfaOn = admin_2fa?.enabled === true || localStorage.getItem("rm_admin_2fa_enabled") === "1"
  const unread = messages.filter(m=>!m.read).length
  const hiddenSections = Object.values(visibility).filter(v=>v===false).length

  const stats = [
    { label: t("Unread messages","অপঠিত মেসেজ",lang), value: unread, to: "/messages" },
    { label: t("Total messages","মোট মেসেজ",lang), value: messages.length, to: "/messages" },
    { label: t("CV downloads","CV ডাউনলোড",lang), value: cvCount, to: "/analytics" },
    { label: t("Projects","প্রজেক্ট",lang), value: projects.length, to: "/projects" },
  ]

  const shortcuts = [
    { to: "/profile", en: "Edit profile", bn: "প্রোফাইল এডিট", icon: <UserCheck size={15}/> },
    { to: "/projects", en: "Projects", bn: "প্রজেক্ট", icon: <Code2 size={15}/> },
    { to: "/blog", en: "Blog posts", bn: "ব্লগ পোস্ট", icon: <FileText size={15}/> },
    { to: "/services", en: "Services", bn: "সার্ভিস", icon: <Star size={15}/> },
    { to: "/email/settings", en: "Email settings", bn: "ইমেইল সেটিংস", icon: <Mail size={15}/> },
    { to: "/sections", en: "Page sections", bn: "পেজ সেকশন", icon: <Eye size={15}/> },
  ]

  return (
    <div className="space-y-5">
      <div className="glass rounded-[18px] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-[21px] font-[700] tracking-[-0.015em] text-white">
            {t("Welcome back","স্বাগতম",lang)}{user?.email ? `, ${user.email.split("@")[0]}` : ""}
          </div>
          <div className="text-[12.5px] text-[#9aa0ad] mt-1">
            {t("Everything you change here goes straight to the database.","এখানে যা বদলাবেন সব সরাসরি ডাটাবেসে যাবে।",lang)}
          </div>
        </div>
        <div className="flex gap-2.5">
          <Link to={`/${ADMIN_SLUG}/messages`} className="px-4 h-9 rounded-full bg-[#e7b84b] text-[#15121a] font-[650] text-[12.5px] hover:brightness-110 transition flex items-center">
            {t("Inbox","ইনবক্স",lang)}{unread?` (${unread})`:""}
          </Link>
          <Link to="/" target="_blank" className="px-4 h-9 rounded-full bg-white/[0.05] border border-white/[0.1] text-[#c5c9d5] hover:bg-white/[0.09] text-[12.5px] font-[600] transition-colors flex items-center">
            {t("View site","সাইট দেখুন",lang)}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map(st=>(
          <Link key={st.label} to={`/${ADMIN_SLUG}${st.to}`} className="glass rounded-[14px] px-4 py-4 hover:border-[#e7b84b]/30 transition-colors">
            <div className="text-[11.5px] text-[#9aa0ad] truncate">{st.label}</div>
            <div className="text-[25px] font-[700] mt-1 text-white">{st.value}</div>
          </Link>
        ))}
      </div>

      <div className="glass rounded-[16px] p-5">
        <div className="text-[12px] font-mono text-[#8f94a2] mb-3">{t("SHORTCUTS","শর্টকাট",lang)}</div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {shortcuts.map(sc=>(
            <Link key={sc.to} to={`/${ADMIN_SLUG}${sc.to}`}
              className="flex items-center gap-2 px-3 py-2.5 rounded-[10px] bg-white/[0.03] border border-white/[0.06] text-[12.5px] text-[#d5d8e0] hover:bg-white/[0.06] hover:text-white transition-colors">
              <span className="text-[#e7c66f]">{sc.icon}</span> {t(sc.en, sc.bn, lang)}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="glass rounded-[16px] p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[12px] font-mono text-[#8f94a2]">{t("SITE STATUS","সাইট স্ট্যাটাস",lang)}</span>
            <Link to={`/${ADMIN_SLUG}/sections`} className="text-[11px] text-[#e7c66f] hover:underline">{t("Manage","ম্যানেজ",lang)}</Link>
          </div>
          <div className="space-y-2 text-[12.5px] text-[#c5c9d5]">
            <div className="flex justify-between"><span>{t("Visible sections","দৃশ্যমান সেকশন",lang)}</span><b className="text-white">{Object.keys(visibility).length - hiddenSections}</b></div>
            <div className="flex justify-between"><span>{t("Hidden sections","লুকানো সেকশন",lang)}</span><b className={hiddenSections?"text-[#f0c96a]":"text-white"}>{hiddenSections}</b></div>
            <div className="flex justify-between"><span>{t("Blog posts","ব্লগ পোস্ট",lang)}</span><b className="text-white">{blogPosts.length}</b></div>
            <div className="flex justify-between"><span>{t("Services","সার্ভিস",lang)}</span><b className="text-white">{services.length}</b></div>
            <div className="flex justify-between"><span>{t("Skills","দক্ষতা",lang)}</span><b className="text-white">{skills.length}</b></div>
          </div>
        </div>

        <div className="glass rounded-[16px] p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[12px] font-mono text-[#8f94a2]">{t("SECURITY","সিকিউরিটি",lang)}</span>
            <Link to={`/${ADMIN_SLUG}/security`} className="text-[11px] text-[#e7c66f] hover:underline">{t("Manage","ম্যানেজ",lang)}</Link>
          </div>
          <div className="space-y-2 text-[12.5px] text-[#c5c9d5]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2"><UserCheck size={14} className="text-[#79c98e]"/> {t("Signed in as","লগইন আছেন",lang)}</span>
              <b className="text-white text-[12px] truncate max-w-[180px]">{user?.email || "—"}</b>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2"><ShieldCheck size={14} className={tfaOn?"text-[#79c98e]":"text-[#9aa0ad]"}/> {t("Two-factor auth","দুই-ধাপ যাচাই",lang)}</span>
              <b className={tfaOn?"text-[#79c98e]":"text-[#f0c96a]"}>{tfaOn?t("Enabled","চালু",lang):t("Off","বন্ধ",lang)}</b>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2"><Lock size={14} className="text-[#9aa0ad]"/> {t("Auth provider","অথ প্রোভাইডার",lang)}</span>
              <b className="text-white">Supabase</b>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
