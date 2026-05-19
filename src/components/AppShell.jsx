import { useMemo, useState, useEffect, useRef, useLayoutEffect, useCallback } from "react";
import { twMerge } from "tailwind-merge";
import { Link, useLocation } from "react-router-dom";
import { LogOut, Home, User, FileText, Calendar, MessageSquare, BarChart2, ShieldCheck, History, Settings, ChevronLeft, ChevronRight, UserCircle, Shield, Clock, Menu, X, Search, LayoutGrid, Users, HeartPulse, ListOrdered } from "lucide-react";
import { useAuth } from "../context/useAuth.js";
import { redirectToNextjsLogin } from "../utils/nextjsAuth.js";
import { NotificationCenter } from "./NotificationCenter.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";

function roleLabel(role) {
  const r = String(role || "").toLowerCase();
  if (r === "patient") return "appShellRolePatient";
  if (r === "doctor") return "appShellRoleDoctor";
  return role ? String(role) : "";
}

/** Inactive row base — hover uses lighter violet than active pill */
const SIDEBAR_LINK_BASE =
  "rounded-xl px-3 py-2.5 text-[15px] font-medium text-slate-600 transition-colors duration-200";

const SIDEBAR_LINK_HOVER_INACTIVE =
  "hover:bg-gradient-to-r hover:from-violet-100 hover:via-indigo-50 hover:to-violet-100 hover:text-violet-950";

const SIDEBAR_LINK_ACTIVE = "font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]";

const SIDEBAR_MENUS = {
  doctor: [
    { label: "dashboard", icon: Home, path: "/doctor/stats" },
    { label: "analytics", icon: BarChart2, path: "/doctor/analytics" },
    { label: "availability", icon: Clock, path: "/doctor/availability" },
    { label: "patients", icon: User, path: "/doctor/patients" },
    { label: "appointments", icon: Calendar, path: "/doctor/appointments" },
    { label: "queue", icon: ListOrdered, path: "/doctor/queue" },
    { label: "records", icon: FileText, path: "/doctor/records" },
    { label: "messaging", icon: MessageSquare, path: "/doctor/messaging" },
    { label: "settings", icon: Settings, path: "/doctor/profile" },
    { label: "notifications", icon: Shield, path: "/settings/notifications" },
  ],
  patient: [
    { label: "home", icon: Home, path: "/patient/home" },
    { label: "profile", icon: UserCircle, path: "/patient/profile" },
    { label: "records", icon: FileText, path: "/patient/records" },
    { label: "appointments", icon: Calendar, path: "/patient/appointments" },
    { label: "carePlans", icon: HeartPulse, path: "/patient/care-plans" },
    { label: "family", icon: Users, path: "/patient/family" },
    { label: "doctors", icon: User, path: "/patient/doctors" },
    { label: "manageAccess", icon: ShieldCheck, path: "/patient/access" },
    { label: "history", icon: History, path: "/patient/access-history" },
    { label: "messaging", icon: MessageSquare, path: "/patient/messaging" },
    {
      label: "notifications",
      icon: Shield,
      path: "/settings/notifications",
      matchPaths: ["/settings/notifications", "/patient/notifications"],
    },
  ],
};

function sidebarItemMatches(item, pathname) {
  const paths = item.matchPaths?.length ? item.matchPaths : [item.path];
  for (const p of paths) {
    if (pathname === p) return true;
    if (pathname.startsWith(p) && pathname[p.length] === "/") return true;
  }
  return false;
}

function prefersReducedMotion() {
  try {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function measurePillRect(navEl, activeEl) {
  if (!navEl || !activeEl) return null;
  const st = navEl.scrollTop;
  const sl = navEl.scrollLeft;
  const nr = navEl.getBoundingClientRect();
  const er = activeEl.getBoundingClientRect();
  const cs = getComputedStyle(navEl);
  const padL = parseFloat(cs.paddingLeft) || 0;
  const padR = parseFloat(cs.paddingRight) || 0;
  const navInnerW = navEl.clientWidth - padL - padR;
  const rail = navEl.closest("aside");
  let railInnerW = navInnerW;
  if (rail) {
    const rcs = getComputedStyle(rail);
    const rpL = parseFloat(rcs.paddingLeft) || 0;
    const rpR = parseFloat(rcs.paddingRight) || 0;
    railInnerW = rail.clientWidth - rpL - rpR;
  }
  const innerW = Math.max(40, Math.floor(Math.min(navInnerW, railInnerW)));
  return {
    x: Math.round(padL + sl),
    y: Math.round(er.top - nr.top + st),
    w: innerW,
    h: Math.max(40, Math.round(er.height)),
  };
}

/** Mid-flight route changes / resize: align ref with actual pill frame before cancelling WAAPI */
function readLivePillRect(pillEl) {
  if (!pillEl) return null;
  const cs = getComputedStyle(pillEl);
  const top = parseFloat(cs.top);
  const left = parseFloat(cs.left);
  const width = parseFloat(cs.width);
  const height = parseFloat(cs.height);
  if ([top, left, width, height].some(Number.isNaN)) return null;
  return { x: Math.round(left), y: Math.round(top), w: Math.round(width), h: Math.round(height) };
}

/** Spring easing — limited overshoot (“bounce”) for active pill between routes */
const PILL_SPRING_EASING = "cubic-bezier(0.34, 1.56, 0.64, 1)";
const PILL_ROUTE_ANIM_MS = 560;

function NavLinks({ items, pathname, t, collapsed = false, textOnly = false, onNavigate }) {
  const navRef = useRef(null);
  const pillRef = useRef(null);
  const linkRefs = useRef(new Map());
  const lastRectRef = useRef(null);
  const prevPathnameRef = useRef(null);
  const roRafRef = useRef(null);

  const updatePillPosition = useCallback(
    ({ animateRoute = false } = {}) => {
      const navEl = navRef.current;
      const pillEl = pillRef.current;
      if (!navEl || !pillEl) return;

      const activeItem = items.find((it) => sidebarItemMatches(it, pathname)) || null;
      const activeEl = activeItem ? linkRefs.current.get(activeItem.path) : null;
      if (!activeEl) {
        pillEl.style.opacity = "0";
        return;
      }

      pillEl.style.opacity = "1";

      const rect = measurePillRect(navEl, activeEl);
      if (!rect) return;

      const runningAnims = pillEl.getAnimations?.() ?? [];
      if (runningAnims.length > 0 && pillEl.style.opacity !== "0") {
        const live = readLivePillRect(pillEl);
        if (live) lastRectRef.current = live;
      }
      runningAnims.forEach((a) => a.cancel());

      const reduceMotion = prefersReducedMotion();

      const applyRect = (r) => {
        pillEl.style.top = `${r.y}px`;
        pillEl.style.left = `${r.x}px`;
        pillEl.style.width = `${r.w}px`;
        pillEl.style.height = `${r.h}px`;
      };

      if (reduceMotion) {
        pillEl.classList.add("hb-sidebar-pill--instant");
        applyRect(rect);
        lastRectRef.current = rect;
        return;
      }

      // Baseline first paint — no animation from “empty” geometry
      if (!lastRectRef.current) {
        pillEl.classList.add("hb-sidebar-pill--instant");
        applyRect(rect);
        lastRectRef.current = rect;
        window.requestAnimationFrame(() => pillEl.classList.remove("hb-sidebar-pill--instant"));
        return;
      }

      // Route change: spring move between items (patient + doctor menus)
      if (animateRoute) {
        const from = lastRectRef.current;
        pillEl.classList.add("hb-sidebar-pill--instant");
        applyRect(from);
        try {
          const anim = pillEl.animate(
            [
              { top: `${from.y}px`, left: `${from.x}px`, width: `${from.w}px`, height: `${from.h}px` },
              { top: `${rect.y}px`, left: `${rect.x}px`, width: `${rect.w}px`, height: `${rect.h}px` },
            ],
            { duration: PILL_ROUTE_ANIM_MS, easing: PILL_SPRING_EASING, fill: "forwards" },
          );
          anim.onfinish = () => {
            applyRect(rect);
            lastRectRef.current = rect;
            pillEl.classList.remove("hb-sidebar-pill--instant");
          };
        } catch {
          pillEl.classList.remove("hb-sidebar-pill--instant");
          applyRect(rect);
          lastRectRef.current = rect;
        }
        return;
      }

      // Resize / sidebar width / collapse / language reflow — CSS transitions stay in sync
      pillEl.classList.remove("hb-sidebar-pill--instant");
      applyRect(rect);
      lastRectRef.current = rect;
    },
    [items, pathname, collapsed],
  );

  useLayoutEffect(() => {
    const pathnameChanged = prevPathnameRef.current !== null && prevPathnameRef.current !== pathname;
    prevPathnameRef.current = pathname;
    updatePillPosition({ animateRoute: pathnameChanged });
  }, [pathname, collapsed, items, updatePillPosition]);

  useLayoutEffect(() => {
    const navEl = navRef.current;
    const rail = navEl?.closest("aside.hb-sidebar-aside");
    if (!navEl || typeof ResizeObserver === "undefined") return;

    let widthSyncRaf = null;
    const cancelWidthSyncLoop = () => {
      if (widthSyncRaf != null) {
        cancelAnimationFrame(widthSyncRaf);
        widthSyncRaf = null;
      }
    };

    const tickWidthSync = () => {
      updatePillPosition({ animateRoute: false });
      widthSyncRaf = requestAnimationFrame(tickWidthSync);
    };

    const scheduleSnap = () => {
      if (roRafRef.current != null) return;
      roRafRef.current = window.requestAnimationFrame(() => {
        roRafRef.current = null;
        updatePillPosition({ animateRoute: false });
      });
    };

    const ro = new ResizeObserver(scheduleSnap);
    ro.observe(navEl);
    if (rail) ro.observe(rail);

    const onRailTransitionStart = (e) => {
      if (e.target !== rail) return;
      if (e.propertyName !== "width") return;
      cancelWidthSyncLoop();
      widthSyncRaf = requestAnimationFrame(tickWidthSync);
    };

    const onRailTransitionEnd = (e) => {
      if (e.target !== rail) return;
      if (e.propertyName !== "width") return;
      cancelWidthSyncLoop();
      updatePillPosition({ animateRoute: false });
    };

    rail?.addEventListener("transitionstart", onRailTransitionStart);
    rail?.addEventListener("transitionend", onRailTransitionEnd);

    return () => {
      cancelWidthSyncLoop();
      ro.disconnect();
      rail?.removeEventListener("transitionstart", onRailTransitionStart);
      rail?.removeEventListener("transitionend", onRailTransitionEnd);
      if (roRafRef.current != null) window.cancelAnimationFrame(roRafRef.current);
    };
  }, [updatePillPosition]);

  return (
    <nav
      ref={navRef}
      className={[
        "relative min-h-0 flex-1 overflow-y-auto py-4 sidebar-scroll sm:py-5",
        collapsed ? "flex flex-col items-center space-y-1.5 px-2" : "space-y-1 px-2",
      ].join(" ")}
    >
      <div ref={pillRef} className="hb-sidebar-pill opacity-0" aria-hidden />

      {items.map((item) => {
        const isActive = sidebarItemMatches(item, pathname);
        const Icon = item.icon;
        const label = t(item.label);

        if (collapsed) {
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => onNavigate?.()}
              title={label}
              aria-current={isActive ? "page" : undefined}
              ref={(el) => {
                if (el) linkRefs.current.set(item.path, el);
                else linkRefs.current.delete(item.path);
              }}
              className={[
                "relative z-[1] flex h-11 min-h-[44px] w-11 items-center justify-center rounded-xl transition-colors duration-200",
                isActive ? SIDEBAR_LINK_ACTIVE : "text-slate-600 hover:bg-violet-50/90 hover:text-violet-900",
              ].join(" ")}
            >
              <Icon className={`h-[18px] w-[18px] shrink-0 text-current ${isActive ? "" : "opacity-90"}`} strokeWidth={2} />
            </Link>
          );
        }

        return (
          <Link
            key={item.path}
            to={item.path}
            onClick={() => onNavigate?.()}
            aria-current={isActive ? "page" : undefined}
            ref={(el) => {
              if (el) linkRefs.current.set(item.path, el);
              else linkRefs.current.delete(item.path);
            }}
            className={[
              "relative z-[1] flex min-h-[44px] w-full items-center rounded-xl px-3 py-2.5 text-[15px] font-medium text-slate-600",
              textOnly ? "gap-0" : "gap-2.5",
              SIDEBAR_LINK_BASE,
              isActive ? SIDEBAR_LINK_ACTIVE : SIDEBAR_LINK_HOVER_INACTIVE,
            ].join(" ")}
          >
            {!textOnly ? (
              <Icon
                className={`h-[18px] w-[18px] shrink-0 text-current ${isActive ? "opacity-100" : "opacity-90"}`}
                strokeWidth={2}
                aria-hidden
              />
            ) : null}
            <span className="min-w-0 truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Purple tile + white grid — matches marketing dashboard mock */
function WorkspaceMark({ className = "" }) {
  return (
    <div
      className={twMerge(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-700 shadow-md shadow-violet-600/25",
        className
      )}
      aria-hidden
    >
      <LayoutGrid className="h-5 w-5 text-white" strokeWidth={2.25} />
    </div>
  );
}

function MobileBottomNav({ role, pathname, t }) {
  const tabs = role === "doctor" ? [
    { label: "dashboard", icon: Home, path: "/doctor/stats" },
    { label: "appointments", icon: Calendar, path: "/doctor/appointments" },
    { label: "patients", icon: User, path: "/doctor/patients" },
    { label: "messaging", icon: MessageSquare, path: "/doctor/messaging" },
    { label: "settings", icon: Settings, path: "/doctor/profile" },
  ] : [
    { label: "home", icon: Home, path: "/patient/home" },
    { label: "appointments", icon: Calendar, path: "/patient/appointments" },
    { label: "records", icon: FileText, path: "/patient/records" },
    { label: "messaging", icon: MessageSquare, path: "/patient/messaging" },
    { label: "profile", icon: UserCircle, path: "/patient/profile" },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-[120] bg-white/85 backdrop-blur-lg border-t border-slate-200/80 px-2 py-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-around shadow-[0_-8px_30px_rgba(0,0,0,0.08)] lg:hidden">
      {tabs.map((tab) => {
        const isActive = sidebarItemMatches(tab, pathname);
        const Icon = tab.icon;
        const label = t(tab.label);
        return (
          <Link
            key={tab.path}
            to={tab.path}
            className={`flex flex-col items-center justify-center min-w-[56px] min-h-[44px] rounded-2xl py-1 px-2 transition-all duration-200 ${
              isActive ? "text-indigo-600 bg-indigo-50/90 font-black scale-105 shadow-sm" : "text-slate-500 hover:text-slate-800 font-semibold"
            }`}
          >
            <Icon className={`h-5 w-5 ${isActive ? "stroke-[2.5]" : "stroke-2"}`} />
            <span className="text-[10px] mt-0.5 tracking-tight truncate max-w-[64px]">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { lang, changeLanguage, t } = useLanguage();
  const location = useLocation();
  const [isCollapsed, setIsCollapsed] = useState(() => localStorage.getItem("sidebar-collapsed") === "true");
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isMobileSidebarClosing, setIsMobileSidebarClosing] = useState(false);
  const profileRef = useRef(null);
  const mainScrollRef = useRef(null);

  useEffect(() => {
    const el = mainScrollRef.current;
    if (el) el.scrollTop = 0;
  }, [location.pathname]);

  const role = user?.role?.toLowerCase() || "patient";
  const menu = useMemo(() => SIDEBAR_MENUS[role] || [], [role]);

  useEffect(() => {
    localStorage.setItem("sidebar-collapsed", isCollapsed);
  }, [isCollapsed]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) setIsProfileOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isProfileOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setIsProfileOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isProfileOpen]);

  const onLogout = async () => {
    await logout();
    redirectToNextjsLogin();
  };

  const searchPath = role === "doctor" ? "/doctor/patients" : "/patient/doctors";
  const searchPlaceholder = role === "doctor" ? t("appShellSearchPatients") : t("appShellSearchDoctors");

  const pageTitle = useMemo(() => {
    const p = String(location.pathname || "");
    const current = menu.find((item) => sidebarItemMatches(item, p));
    if (current?.label) return t(current.label);
    if (p.startsWith("/doctor")) return t("appShellRoleDoctor");
    if (p.startsWith("/patient")) return t("appShellRolePatient");
    return t("dashboard");
  }, [location.pathname, menu, t]);

  const sidebarWidth = isCollapsed ? "w-[92px]" : "w-[264px]";

  const headerInner = (
    <div className="flex w-full items-center justify-between gap-3 lg:gap-6">
      {/* Left side: Hamburger (on mobile) & Title */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-4">
        <button
          type="button"
          onClick={() => setIsMobileSidebarOpen(true)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-sm hover:bg-slate-50 active:bg-slate-100 lg:hidden"
          aria-label={t("appShellOpenNavigation")}
        >
          <Menu className="h-5 w-5 text-slate-700" />
        </button>

        {/* Workspace Logo Mark: hidden on mobile, shown on desktop */}
        <WorkspaceMark className="hidden sm:flex" />

        <div className="min-w-0">
          <p className="hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 sm:block">
            {t("appShellWorkspace")}
          </p>
          <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base lg:text-[17px]">
            <span className="text-slate-900">HealthBook</span>
            <span className="font-semibold text-slate-400"> · </span>
            <span className="font-semibold text-slate-800">{pageTitle}</span>
          </h1>
        </div>
      </div>

      {/* Right side: Search, Language switcher, Notifications, Profile */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-3 lg:flex-1 lg:justify-end lg:gap-4">
        {/* Search input: full search on tablet/desktop, compact icon on mobile */}
        <Link
          to={searchPath}
          className="hidden min-h-10 w-full min-w-0 flex-1 items-center gap-2.5 rounded-full border border-slate-200/90 bg-slate-50/90 px-4 py-2.5 text-sm text-slate-500 shadow-inner shadow-slate-900/[0.03] transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-700 sm:flex lg:max-w-xs xl:max-w-sm"
        >
          <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          <span className="truncate">{searchPlaceholder}</span>
        </Link>

        {/* Compact search icon button for mobile only */}
        <Link
          to={searchPath}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-50 active:bg-slate-100 sm:hidden"
          title={searchPlaceholder}
        >
          <Search className="h-4 w-4" />
        </Link>

        {/* Language switcher: desktop only. Mobile is inside the drawer sidebar */}
        <div className="hidden items-center rounded-full border border-slate-200/90 bg-white p-0.5 shadow-sm lg:flex">
          <button
            type="button"
            onClick={() => changeLanguage("en")}
            className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors sm:text-xs ${lang === "en" ? "bg-violet-100 font-semibold text-violet-900" : "text-slate-600 hover:bg-slate-50 hover:text-violet-800"}`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => changeLanguage("hi")}
            className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors sm:text-xs ${lang === "hi" ? "bg-violet-100 font-semibold text-violet-900" : "text-slate-600 hover:bg-slate-50 hover:text-violet-800"}`}
          >
            हिन्दी
          </button>
        </div>

        <NotificationCenter />

        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => setIsProfileOpen(!isProfileOpen)}
            className="flex min-h-[40px] items-center gap-2 rounded-xl px-1 py-1 transition-colors hover:bg-violet-50/80 sm:gap-2.5 sm:px-2"
          >
            <div className="hidden text-right sm:block">
              <div className="max-w-[130px] truncate text-sm font-semibold text-slate-900">{user?.name}</div>
              <div className="text-xs font-medium capitalize text-slate-500">{t(roleLabel(user?.role))}</div>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-indigo-700 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 ring-2 ring-white">
              {user?.name?.[0]?.toUpperCase()}
            </div>
          </button>

          {isProfileOpen ? (
            <div className="absolute right-0 z-[1000] mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200/90 bg-white px-1 py-2 shadow-card animate-fade-in sm:w-64">
              <div className="mb-2 border-b border-slate-100 px-3 py-2">
                <div className="text-xs font-medium text-slate-500">{t("signedInAs")}</div>
                <div className="truncate text-sm font-semibold text-slate-900">{user?.name}</div>
              </div>

              <Link
                to={`/${role}/profile`}
                className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-violet-50 hover:text-violet-900"
              >
                <UserCircle className="h-4 w-4" /> {t("profile")}
              </Link>
              <Link
                to={`/${role}/access`}
                className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-violet-50 hover:text-violet-900"
              >
                <Shield className="h-4 w-4" /> {t("appShellSecurity")}
              </Link>

              <div className="my-2 h-px bg-slate-100" />

              <button
                onClick={onLogout}
                className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-hb-danger transition-colors hover:bg-hb-danger-subtle"
              >
                <LogOut className="h-4 w-4" /> {t("logout")}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <div className="hb-app-root flex h-[100dvh] flex-col overflow-hidden">
      <MobileBottomNav role={role} pathname={location.pathname} t={t} />

      {isMobileSidebarOpen ? (
        <div className="fixed inset-0 z-[140] lg:hidden">
          <button
            type="button"
            onClick={() => {
              setIsMobileSidebarClosing(true);
              window.setTimeout(() => {
                setIsMobileSidebarOpen(false);
                setIsMobileSidebarClosing(false);
              }, 260);
            }}
            className={`absolute inset-0 bg-slate-900/45 backdrop-blur-[6px] transition-opacity duration-300 ${
              isMobileSidebarClosing ? "opacity-0" : "opacity-100"
            }`}
            aria-label={t("appShellCloseNavigation")}
          />
          <aside
            className={[
              "absolute left-0 top-0 flex h-full max-h-[100dvh] w-[min(100vw-2rem,19rem)] flex-col rounded-r-3xl border border-slate-100 bg-white shadow-2xl shadow-slate-900/15",
              isMobileSidebarClosing ? "animate-hb-drawer-exit" : "animate-hb-drawer",
            ].join(" ")}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4 pt-[max(1rem,env(safe-area-inset-top))]">
              <div className="flex items-center gap-2.5">
                <WorkspaceMark className="h-9 w-9 [&_svg]:!h-[18px] [&_svg]:!w-[18px]" />
                <span className="text-base font-bold text-slate-900">HealthBook</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarClosing(true);
                  window.setTimeout(() => {
                    setIsMobileSidebarOpen(false);
                    setIsMobileSidebarClosing(false);
                  }, 260);
                }}
                className="flex h-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50"
              >
                <X className="h-5 w-5 text-slate-700" />
              </button>
            </div>
            <NavLinks
              items={menu}
              pathname={location.pathname}
              t={t}
              textOnly={false}
              collapsed={false}
              onNavigate={() => {
                setIsMobileSidebarClosing(true);
                window.setTimeout(() => {
                  setIsMobileSidebarOpen(false);
                  setIsMobileSidebarClosing(false);
                }, 260);
              }}
            />
            <div className="mt-auto shrink-0 border-t border-slate-100 p-4 space-y-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {/* Language Switcher inside Mobile Sidebar Drawer */}
              <div className="flex items-center justify-between gap-3 px-1">
                <span className="text-xs font-bold text-slate-500">Language / भाषा</span>
                <div className="flex items-center rounded-full border border-slate-200/90 bg-slate-50 p-0.5 shadow-sm">
                  <button
                    type="button"
                    onClick={() => changeLanguage("en")}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${lang === "en" ? "bg-violet-100 font-bold text-violet-950" : "text-slate-600 hover:bg-slate-50 hover:text-violet-850"}`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => changeLanguage("hi")}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${lang === "hi" ? "bg-violet-100 font-bold text-violet-950" : "text-slate-600 hover:bg-slate-50 hover:text-violet-850"}`}
                  >
                    हिन्दी
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-hb-danger hover:bg-hb-danger-subtle"
              >
                <LogOut className="h-5 w-5 shrink-0" />
                <span>{t("logout")}</span>
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Full-width workspace; lg locks height — sidebar stretches full column; only main scrolls */}
      <div className="flex min-h-0 w-full max-w-none flex-1 flex-col px-3 pb-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4 lg:min-h-0 lg:flex-row lg:gap-5 lg:px-6 lg:pb-6 lg:pt-6">
        <aside
          className={`hb-sidebar-aside relative mb-4 hidden min-h-0 shrink-0 flex-col overflow-visible rounded-3xl border border-slate-100/90 bg-white pt-3 shadow-[0_8px_40px_-12px_rgba(99,102,241,0.12)] lg:mb-0 lg:flex lg:h-full lg:min-h-0 lg:self-stretch ${sidebarWidth}`}
        >
          {!isCollapsed ? (
            <div className="pointer-events-none relative z-[130] h-0 shrink-0">
              <button
                type="button"
                onClick={() => setIsCollapsed(true)}
                className="pointer-events-auto absolute -right-3 top-0 flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-md hover:border-violet-200 hover:text-violet-700"
                aria-label="Collapse sidebar"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsCollapsed(false)}
              className="absolute -right-3 top-8 z-[130] flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-md hover:border-violet-200 hover:text-violet-700"
              aria-label="Expand sidebar"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}

          <NavLinks
            items={menu}
            pathname={location.pathname}
            t={t}
            collapsed={isCollapsed}
            textOnly={!isCollapsed}
          />

          <div className={`mt-auto shrink-0 border-t border-slate-100 p-3 ${isCollapsed ? "flex justify-center px-0" : ""}`}>
            <button
              type="button"
              onClick={onLogout}
              className={`flex items-center rounded-xl text-sm font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700 ${
                isCollapsed ? "h-11 w-11 justify-center p-0" : "w-full gap-3 px-3 py-3"
              }`}
            >
              <LogOut className="h-5 w-5 shrink-0" />
              {!isCollapsed ? <span>{t("logout")}</span> : null}
            </button>
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 lg:min-h-0 lg:gap-5">
          <header className="z-[100] shrink-0 rounded-3xl border border-slate-100/90 bg-white px-4 py-3.5 shadow-[0_8px_30px_-14px_rgba(15,23,42,0.08)] sm:px-6 sm:py-4">
            {headerInner}
          </header>

          <main
            ref={mainScrollRef}
            className="hb-scrollbar-hide min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain scroll-smooth lg:min-h-0 pb-24 lg:pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <div key={location.pathname} className="hb-shell-page-enter">
              <div className="hb-dashboard-surface shadow-panel overflow-hidden rounded-3xl">
                <div className="px-4 py-5 sm:px-6 sm:py-8">{children}</div>
              </div>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
