"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { roleLabels, type AppRole } from "@/lib/auth";
import { clearExpiredSession, getRoutePermissionsForRole, INACTIVITY_TIMEOUT_MS, triggerSessionActivity } from "@/lib/permissions";
import { CrmIcon } from "@/components/crm-icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { isPagesDemo } from "@/lib/pages-demo";

const navItems = [
  { href: "/dashboard", label: "Panel general", group: "Operación", icon: "i-panel" },
  { href: "/kpi", label: "KPI", group: "Operación", icon: "i-kpi" },
  { href: "/ventas", label: "Ventas", group: "Operación", icon: "i-kpi" },
  { href: "/inbox", label: "Conversaciones", group: "Operación", icon: "i-conversaciones" },
  { href: "/tickets", label: "Reclamaciones", group: "Operación", icon: "i-reclamaciones" },
  { href: "/integrations", label: "Integraciones", group: "Administración", icon: "i-integraciones" },
] as const;

function NavigationIcon({ name }: { name: "collapse" | "expand" | "menu" | "close" | "logout" }) {
  const paths = {
    collapse: <><path d="m14 7-5 5 5 5" /><path d="M4 4v16" /></>,
    expand: <><path d="m10 7 5 5-5 5" /><path d="M20 4v16" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
  };

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

export function SiteNav() {
  const pathname = usePathname();
  const [session, setSession] = useState<{ email: string; role: AppRole; name: string } | null>(null);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  useEffect(() => {
    try {
      const savedPreference = localStorage.getItem("crm-sidebar-collapsed");
      setIsCollapsed(savedPreference === "true");
    } catch {
      setIsCollapsed(false);
    }
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty("--crm-sidebar-width", isCollapsed ? "76px" : "264px");
  }, [isCollapsed]);

  useEffect(() => {
    setIsMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const closeMobileMenuOnDesktop = () => {
      if (window.innerWidth >= 768) {
        setIsMobileOpen(false);
      }
    };

    window.addEventListener("resize", closeMobileMenuOnDesktop);
    return () => window.removeEventListener("resize", closeMobileMenuOnDesktop);
  }, []);

  useEffect(() => {
    if (isPagesDemo) {
      setSession({ email: "demo@crm.local", role: "admin", name: "Vista demo" });
      return;
    }

    let lastServerRefreshAt = 0;

    const syncSession = () => {
      const rawSession = localStorage.getItem("crm-session");

      if (!rawSession) {
        clearExpiredSession();
        window.location.href = "/login";
        return;
      }

      try {
        const parsed = JSON.parse(rawSession) as { email: string; role: AppRole; name: string; lastActivity?: number; expiresAt?: number };
        const now = Date.now();
        const lastActivity = parsed.lastActivity ?? now;

        if (now - lastActivity > INACTIVITY_TIMEOUT_MS) {
          clearExpiredSession();
          window.location.href = "/login";
          return;
        }

        const refreshedSession = { ...parsed, lastActivity: now, expiresAt: now + INACTIVITY_TIMEOUT_MS };
        localStorage.setItem("crm-session", JSON.stringify(refreshedSession));
        setSession({ email: refreshedSession.email, role: refreshedSession.role, name: refreshedSession.name });
      } catch {
        clearExpiredSession();
        window.location.href = "/login";
      }
    };

    syncSession();

    const activityEvents = ["click", "keydown", "mousemove", "touchstart", "scroll"] as const;
    const handleActivity = () => {
      const currentSession = triggerSessionActivity();
      if (currentSession) {
        setSession({ email: currentSession.email, role: currentSession.role, name: currentSession.name });

        const now = Date.now();
        if (now - lastServerRefreshAt >= 60000) {
          lastServerRefreshAt = now;
          void fetch("/api/auth/session", { cache: "no-store" }).catch(() => undefined);
        }
      }
    };

    const inactivityTimer = window.setInterval(() => {
      const currentSession = localStorage.getItem("crm-session");
      if (!currentSession) {
        window.location.href = "/login";
        return;
      }

      const parsed = JSON.parse(currentSession) as { lastActivity?: number; expiresAt?: number };
      if (Date.now() > (parsed.expiresAt ?? Number.MAX_SAFE_INTEGER)) {
        clearExpiredSession();
        window.location.href = "/login";
      }
    }, 30000);

    activityEvents.forEach((eventName) => {
      window.addEventListener(eventName, handleActivity, { passive: true });
    });

    return () => {
      window.clearInterval(inactivityTimer);
      activityEvents.forEach((eventName) => {
        window.removeEventListener(eventName, handleActivity);
      });
    };
  }, []);

  const permissions = session ? getRoutePermissionsForRole(session.role) : null;
  const visibleItems = navItems.filter((item) => {
    if (item.href === "/dashboard") return !!session;
    if (item.href === "/ventas") return !!permissions?.dashboard;
    if (item.href === "/kpi") return !!permissions?.kpi;
    if (item.href === "/inbox") return !!permissions?.inbox;
    if (item.href === "/tickets") return !!permissions?.tickets;
    return !!permissions?.integrations;
  });

  function toggleCollapsed() {
    setIsCollapsed((current) => {
      const next = !current;
      try {
        localStorage.setItem("crm-sidebar-collapsed", String(next));
      } catch {
        // El menú sigue funcionando durante esta sesión aunque el almacenamiento esté deshabilitado.
      }
      return next;
    });
  }

  return (
    <>
      <button
        type="button"
        className="crm-mobile-trigger"
        onClick={() => setIsMobileOpen(true)}
        aria-label="Abrir menú de navegación"
        aria-expanded={isMobileOpen}
      >
        <NavigationIcon name="menu" />
      </button>
      {isMobileOpen && <button type="button" className="crm-sidebar-backdrop" onClick={() => setIsMobileOpen(false)} aria-label="Cerrar menú" />}
      <aside className={`crm-sidebar shadow-soft${isCollapsed ? " is-collapsed" : ""}${isMobileOpen ? " is-mobile-open" : ""}`} aria-label="Navegación principal">
        <div className="crm-sidebar-header">
          <div className="crm-sidebar-brand">
            <Link href="/dashboard" className="crm-brand-mark" aria-label="CRM, ir al panel general">C</Link>
            <div className="crm-brand-copy" aria-hidden={isCollapsed}>
              <span className="crm-brand-title">CRM Operativo</span>
              <span className="crm-brand-subtitle">Portal de procesos</span>
            </div>
            <button
              type="button"
              className="crm-sidebar-toggle"
              onClick={() => (isMobileOpen ? setIsMobileOpen(false) : toggleCollapsed())}
              aria-label={isMobileOpen ? "Cerrar menú" : isCollapsed ? "Expandir menú" : "Contraer menú"}
              title={isMobileOpen ? "Cerrar menú" : isCollapsed ? "Expandir menú" : "Contraer menú"}
            >
              <span className="crm-desktop-toggle"><NavigationIcon name={isCollapsed ? "expand" : "collapse"} /></span>
              <span className="crm-mobile-close"><NavigationIcon name="close" /></span>
            </button>
          </div>

          <div className="crm-sidebar-context" aria-hidden={isCollapsed}>
            <span className="crm-context-dot" />
            <span className="crm-context-label">Espacio de trabajo</span>
          </div>
        </div>

        <nav className="crm-sidebar-nav" aria-label="Módulos del CRM">
          {(["Operación", "Administración"] as const).map((group) => {
            const groupItems = visibleItems.filter((item) => item.group === group);
            if (groupItems.length === 0) return null;

            return (
              <div className="crm-nav-group" key={group}>
                <p className="crm-nav-heading" aria-hidden={isCollapsed}>{group}</p>
                {groupItems.map((item) => {
                  const isActive = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`crm-nav-link${isActive ? " is-active" : ""}`}
                      aria-current={isActive ? "page" : undefined}
                      title={isCollapsed ? item.label : undefined}
                    >
                      <CrmIcon name={item.icon} />
                      <span className="crm-nav-label" aria-hidden={isCollapsed}>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="crm-sidebar-footer">
          <div className="crm-sidebar-theme"><ThemeToggle /></div>
          {session && (
            <div className="crm-account">
              <div className="crm-account-avatar">{session.name.trim().charAt(0).toUpperCase() || "U"}</div>
              <div className="crm-account-copy" aria-hidden={isCollapsed}>
                <span className="crm-account-name">{session.name}</span>
                <span className="crm-account-role">{isPagesDemo ? "Demo" : roleLabels[session.role]}</span>
              </div>
            </div>
          )}
          {isPagesDemo ? (
            <Link href="/" className="crm-logout" title={isCollapsed ? "Volver al inicio" : undefined}>
              <NavigationIcon name="logout" />
              <span className="crm-logout-label" aria-hidden={isCollapsed}>Volver al inicio</span>
            </Link>
          ) : (
            <button
              type="button"
              className="crm-logout"
              title={isCollapsed ? "Cerrar sesión" : undefined}
              onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
              localStorage.removeItem("crm-session");
              window.location.href = "/login";
              }}
            >
              <NavigationIcon name="logout" />
              <span className="crm-logout-label" aria-hidden={isCollapsed}>Cerrar sesión</span>
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
