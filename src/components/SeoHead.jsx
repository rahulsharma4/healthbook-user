import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE_NAME = "HealthBook";

const DEFAULT_DESC =
  "HealthBook — secure electronic health records for patients and doctors: appointments, prescriptions, access control, and audit-ready workflows.";

function metaForPath(pathname) {
  if (pathname.startsWith("/patient/dashboard")) {
    return {
      title: "Patient dashboard",
      description:
        "View your profile, medical records, appointments, notifications, and manage which doctors can access your history.",
      robots: "noindex, nofollow",
    };
  }
  if (pathname.startsWith("/doctor/dashboard")) {
    return {
      title: "Doctor dashboard",
      description:
        "Create clinical records, manage appointments, view patient history when authorized, and generate prescriptions.",
      robots: "noindex, nofollow",
    };
  }
  if (pathname === "/login") {
    return {
      title: "Sign in",
      description: "Sign in to HealthBook to access your patient or doctor account securely.",
      robots: "index, follow",
    };
  }
  if (pathname === "/register") {
    return {
      title: "Create account",
      description: "Register as a patient or doctor on HealthBook to manage health records and care online.",
      robots: "index, follow",
    };
  }
  if (pathname === "/dashboard") {
    return {
      title: "Dashboard",
      description: "Redirecting to your HealthBook workspace.",
      robots: "noindex, nofollow",
    };
  }
  return {
    title: "Page not found",
    description: "The requested page could not be found on HealthBook.",
    robots: "noindex, follow",
  };
}

function setMetaByName(name, content) {
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setMetaByProperty(prop, content) {
  let el = document.querySelector(`meta[property="${prop}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("property", prop);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

/**
 * Updates document title and core SEO tags on SPA navigation (complements static index.html defaults).
 */
export function SeoHead() {
  const { pathname } = useLocation();

  useEffect(() => {
    const { title, description, robots } = metaForPath(pathname);
    const fullTitle = title ? `${title} | ${SITE_NAME}` : SITE_NAME;
    document.title = fullTitle;

    const origin =
      typeof import.meta.env.VITE_PUBLIC_SITE_ORIGIN === "string" && import.meta.env.VITE_PUBLIC_SITE_ORIGIN
        ? import.meta.env.VITE_PUBLIC_SITE_ORIGIN.replace(/\/$/, "")
        : typeof window !== "undefined"
          ? window.location.origin
          : "";

    const url = origin ? `${origin}${pathname}` : pathname;
    const imageUrl = origin ? `${origin}/Logo.png` : "/Logo.png";

    setMetaByName("description", description || DEFAULT_DESC);
    setMetaByName("robots", robots || "index, follow");

    setMetaByProperty("og:type", "website");
    setMetaByProperty("og:site_name", SITE_NAME);
    setMetaByProperty("og:title", fullTitle);
    setMetaByProperty("og:description", description || DEFAULT_DESC);
    setMetaByProperty("og:url", url);
    setMetaByProperty("og:image", imageUrl);
    setMetaByProperty("og:image:alt", `${SITE_NAME} logo`);
    setMetaByProperty("og:locale", "en_US");

    setMetaByName("twitter:card", "summary_large_image");
    setMetaByName("twitter:title", fullTitle);
    setMetaByName("twitter:description", description || DEFAULT_DESC);
    if (imageUrl) setMetaByName("twitter:image", imageUrl);

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", url || pathname);
  }, [pathname]);

  return null;
}
