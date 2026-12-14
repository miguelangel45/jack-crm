"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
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

const sidebarTools = [
  { id: "calendar", label: "Calendario" },
  { id: "documents", label: "Documentos" },
  { id: "chat", label: "Chat" },
] as const;

type SidebarTool = (typeof sidebarTools)[number]["id"];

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

function SidebarToolIcon({ name }: { name: SidebarTool }) {
  const paths = {
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
    documents: (
      <>
        <path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
        <path d="M14 3v5h5M9 13h7M9 17h7" />
      </>
    ),
    chat: (
      <>
        <path d="M4 4h16v13H9l-5 4z" />
        <path d="M8 9h8M8 13h5" />
      </>
    ),
  };

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

function CalendarToolContent() {
  const [displayMonth, setDisplayMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const today = new Date();
  const year = displayMonth.getFullYear();
  const month = displayMonth.getMonth();
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric" }).format(displayMonth);
  const weekdays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

  return (
    <div className="crm-tool-calendar">
      <div className="crm-tool-calendar-heading">
        <button
          type="button"
          className="crm-tool-icon-button"
          aria-label="Mes anterior"
          onClick={() => setDisplayMonth(new Date(year, month - 1, 1))}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <p className="capitalize">{monthLabel}</p>
        <button
          type="button"
          className="crm-tool-icon-button"
          aria-label="Mes siguiente"
          onClick={() => setDisplayMonth(new Date(year, month + 1, 1))}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6" /></svg>
        </button>
      </div>
      <div className="crm-tool-calendar-grid" role="group" aria-label={monthLabel}>
        {weekdays.map((weekday) => (
          <span key={weekday} className="crm-tool-weekday">{weekday}</span>
        ))}
        {Array.from({ length: firstDayOffset }, (_, index) => (
          <span key={`empty-${index}`} aria-hidden="true" />
        ))}
        {Array.from({ length: daysInMonth }, (_, index) => {
          const day = index + 1;
          const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
          return (
            <span key={day} className={`crm-tool-calendar-day${isToday ? " is-today" : ""}`} aria-current={isToday ? "date" : undefined}>
              {day}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function SidebarToolWindow({
  tool,
  onClose,
  canViewInbox,
}: {
  tool: SidebarTool;
  onClose: () => void;
  canViewInbox: boolean;
}) {
  const windowRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; left: number; top: number } | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const selectedTool = sidebarTools.find((item) => item.id === tool);

  function startDragging(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest("button"))) return;
    const bounds = windowRef.current?.getBoundingClientRect();
    if (!bounds) return;

    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: bounds.left,
      top: bounds.top,
    };
    setPosition({ left: bounds.left, top: bounds.top });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveWindow(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const bounds = windowRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const maxLeft = Math.max(12, window.innerWidth - bounds.width - 12);
    const maxTop = Math.max(12, window.innerHeight - bounds.height - 12);
    setPosition({
      left: Math.max(12, Math.min(maxLeft, drag.left + event.clientX - drag.startX)),
      top: Math.max(12, Math.min(maxTop, drag.top + event.clientY - drag.startY)),
    });
  }

  function stopDragging(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  return (
    <section
      ref={windowRef}
      className="crm-tool-window"
      role="dialog"
      aria-modal="false"
      aria-labelledby="crm-tool-window-title"
      style={position ? { left: `${position.left}px`, top: `${position.top}px`, transform: "none" } : undefined}
    >
      <div
        className="crm-tool-window-header"
        onPointerDown={startDragging}
        onPointerMove={moveWindow}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
      >
        <div className="crm-tool-window-title">
          <SidebarToolIcon name={tool} />
          <h2 id="crm-tool-window-title">{selectedTool?.label}</h2>
        </div>
        <button type="button" className="crm-tool-icon-button" onClick={onClose} aria-label={`Cerrar ${selectedTool?.label}`}>
          <NavigationIcon name="close" />
        </button>
      </div>

      <div className="crm-tool-window-content">
        {tool === "calendar" && <CalendarToolContent />}
        {tool === "documents" && (
          <div className="crm-tool-empty">
            <SidebarToolIcon name="documents" />
            <h3>No hay documentos recientes</h3>
            <p>Los documentos y reportes disponibles aparecerán aquí.</p>
          </div>
        )}
        {tool === "chat" && (
          <div className="crm-tool-empty">
            <SidebarToolIcon name="chat" />
            <h3>Conversaciones</h3>
            <p>Consulta y responde los mensajes de tus canales.</p>
            {canViewInbox ? (
              <Link href="/inbox" className="crm-tool-action" onClick={onClose}>Abrir conversaciones</Link>
            ) : (
              <p className="crm-tool-note">Tu perfil no tiene acceso a este módulo.</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export function SiteNav() {
  const pathname = usePathname();
  const [session, setSession] = useState<{ email: string; role: AppRole; name: string } | null>(null);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<SidebarTool | null>(null);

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
    if (!activeTool) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveTool(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [activeTool]);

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
            if (groupItems.length === 0 && group !== "Administración") return null;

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
                {group === "Administración" && session && sidebarTools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    className={`crm-nav-link crm-sidebar-tool${activeTool === tool.id ? " is-active" : ""}`}
                    onClick={() => setActiveTool((current) => current === tool.id ? null : tool.id)}
                    aria-expanded={activeTool === tool.id}
                    title={isCollapsed ? tool.label : undefined}
                  >
                    <SidebarToolIcon name={tool.id} />
                    <span className="crm-nav-label" aria-hidden={isCollapsed}>{tool.label}</span>
                  </button>
                ))}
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
      {activeTool && (
        <SidebarToolWindow
          key={activeTool}
          tool={activeTool}
          onClose={() => setActiveTool(null)}
          canViewInbox={!!permissions?.inbox}
        />
      )}
    </>
  );
}
