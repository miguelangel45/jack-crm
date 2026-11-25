"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CrmIcon } from "@/components/crm-icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { isPagesDemo } from "@/lib/pages-demo";
import { DASHBOARD_VIEW_STORAGE_KEY, dashboardViewOptions, type DashboardView } from "@/lib/dashboard-view";
import type { Provider } from "@/domain/integrations";

type DemoTab = "inbox" | "tickets" | "metrics";
type WelcomeMenu = "integrations" | "views" | null;

const homeDemoData = {
  channels: [
    { id: "facebook", provider: "facebook" as Provider, name: "Facebook", detail: "Mensajes y atención desde tus páginas", mark: "f", tone: "facebook" },
    { id: "instagram", provider: "instagram" as Provider, name: "Instagram", detail: "Conversaciones y consultas de clientes", mark: "◎", tone: "instagram" },
    { id: "mercadolibre", provider: "mercadolibre" as Provider, name: "Mercado Libre", detail: "Preguntas, ventas y seguimiento", mark: "ML", tone: "mercadolibre" },
    { id: "mas-canales", name: "Más integraciones", detail: "Nuevos canales para acompañar tu crecimiento", mark: "+", tone: "more" },
  ],
  conversations: [
    { initials: "MG", customer: "Marta Gálvez", channel: "Facebook", time: "hace 6 min", preview: "¿Me ayudan con el estado de mi reembolso?", unread: "3" },
    { initials: "HR", customer: "Helena Rivas", channel: "Instagram", time: "hace 18 min", preview: "El paquete llegó tarde y no veo el tracking.", unread: "1" },
    { initials: "JL", customer: "Javier León", channel: "Mercado Libre", time: "hace 23 min", preview: "Quisiera consultar por mi pedido #ML-8902.", unread: "" },
  ],
  tickets: [
    { id: "#20260001", title: "Solicitud de reembolso", customer: "Marta Gálvez", status: "En revisión", priority: "Alta" },
    { id: "#20260002", title: "Demora en la entrega", customer: "Helena Rivas", status: "Pendiente", priority: "Media" },
    { id: "#20260003", title: "Consulta sobre pedido", customer: "Javier León", status: "Nuevo", priority: "Alta" },
  ],
  metrics: [
    { label: "Conversaciones atendidas", value: "1.284", change: "+12,8%", icon: "i-conversaciones" as const },
    { label: "Tiempo de respuesta", value: "4 min", change: "−18,2%", icon: "i-kpi" as const },
    { label: "Satisfacción", value: "96,4%", change: "+4,6%", icon: "i-clientes" as const },
  ],
  tabs: [
    { id: "inbox" as DemoTab, label: "Inbox", icon: "i-inbox" as const },
    { id: "tickets" as DemoTab, label: "Tickets", icon: "i-tickets" as const },
    { id: "metrics" as DemoTab, label: "Métricas", icon: "i-kpi" as const },
  ],
};

const connectedChannelCount = homeDemoData.channels.filter((channel) => channel.id !== "mas-canales").length;
const activeTicketCount = homeDemoData.tickets.length;

function ArrowIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
      <path d="M4 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={`h-4 w-4 transition-transform duration-200${open ? " rotate-180" : ""}`}>
      <path d="m5 7.5 5 5 5-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
    </svg>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      {open ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
    </svg>
  );
}

export function WelcomePage() {
  const router = useRouter();
  const headerRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const [activeTab, setActiveTab] = useState<DemoTab>("inbox");
  const [openMenu, setOpenMenu] = useState<WelcomeMenu>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isPulsing, setIsPulsing] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    const revealElements = document.querySelectorAll<HTMLElement>(".welcome-reveal");
    if (!("IntersectionObserver" in window)) {
      revealElements.forEach((element) => element.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries, currentObserver) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            currentObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -24px 0px" },
    );

    const viewportHeight = window.innerHeight;
    revealElements.forEach((element) => {
      observer.observe(element);
      const bounds = element.getBoundingClientRect();
      if (bounds.top < viewportHeight && bounds.bottom > 0) {
        element.classList.add("is-visible");
        observer.unobserve(element);
      }
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) {
        setOpenMenu(null);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  useEffect(() => () => {
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
  }, []);

  function exploreDemo() {
    setOpenMenu(null);
    setMobileMenuOpen(false);
    setIsPulsing(true);
    panelRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "center",
    });
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setIsPulsing(false), 1800);
  }

  function selectTab(tab: DemoTab) {
    setActiveTab(tab);
    setOpenMenu(null);
    setStorageError(null);
  }

  function selectDashboardView(view: DashboardView) {
    try {
      window.sessionStorage.setItem(DASHBOARD_VIEW_STORAGE_KEY, view);
    } catch (error) {
      console.error("No se pudo guardar el modo de vista seleccionado.", error);
      setStorageError("No se pudo guardar la vista seleccionada. Inténtalo de nuevo.");
      return;
    }
    setStorageError(null);
    setOpenMenu(null);
    router.push("/dashboard");
  }

  function toggleMenu(menu: Exclude<WelcomeMenu, null>) {
    setOpenMenu((current) => current === menu ? null : menu);
  }

  return (
    <main className="welcome-page">
      <header className="welcome-header" ref={headerRef}>
        <div className="welcome-header-inner">
          <Link href="/" className="welcome-logo" aria-label="Inicio CRM">
            <span className="welcome-logo-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
                <path d="M4 18V6l8 7 8-7v12M8 18v-4m8 4v-4" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="welcome-logo-copy">
              <strong>CRM</strong>
              <span>Atención unificada</span>
            </span>
          </Link>

          <nav id="welcome-mobile-menu" className={`welcome-navigation${mobileMenuOpen ? " is-mobile-open" : ""}`} aria-label="Navegación principal">
            <div className="welcome-menu-wrap">
              <button
                type="button"
                className="welcome-nav-trigger"
                aria-expanded={openMenu === "integrations"}
                aria-controls="welcome-integrations-menu"
                onClick={() => toggleMenu("integrations")}
              >
                Integraciones <ChevronIcon open={openMenu === "integrations"} />
              </button>
              <div
                className="welcome-dropdown welcome-integrations-menu"
                id="welcome-integrations-menu"
                role="group"
                aria-label="Integraciones"
                hidden={openMenu !== "integrations"}
              >
                {homeDemoData.channels.map((channel) => (
                  <a
                    key={channel.id}
                    href={`#integracion-${channel.id}`}
                    className="welcome-dropdown-link"
                    onClick={() => {
                      setOpenMenu(null);
                      setMobileMenuOpen(false);
                    }}
                  >
                    <span className={`welcome-channel-mark is-${channel.tone}`}>{channel.mark}</span>
                    <span><strong>{channel.name}</strong><small>{channel.detail}</small></span>
                  </a>
                ))}
              </div>
            </div>

            <div className="welcome-menu-wrap">
              <button
                type="button"
                className="welcome-nav-trigger"
                aria-expanded={openMenu === "views"}
                aria-controls="welcome-views-menu"
                onClick={() => toggleMenu("views")}
              >
                Modos de vista <ChevronIcon open={openMenu === "views"} />
              </button>
              <div
                className="welcome-dropdown welcome-views-menu"
                id="welcome-views-menu"
                role="group"
                aria-label="Modos de vista"
                hidden={openMenu !== "views"}
              >
                <p className="welcome-dropdown-heading">Centro de atención</p>
                {homeDemoData.tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`welcome-view-option${activeTab === tab.id ? " is-selected" : ""}`}
                    aria-pressed={activeTab === tab.id}
                    onClick={() => selectTab(tab.id)}
                  >
                    <CrmIcon name={tab.icon} className="h-4 w-4" />
                    {tab.label}
                    {activeTab === tab.id && <span className="welcome-option-check" aria-hidden="true">✓</span>}
                  </button>
                ))}
                <div className="welcome-dropdown-divider" />
                <p className="welcome-dropdown-heading">Perfiles de panel</p>
                {dashboardViewOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className="welcome-view-option"
                    onClick={() => selectDashboardView(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
                {storageError && <p role="alert" className="welcome-storage-error">{storageError}</p>}
              </div>
            </div>
            <button type="button" className="welcome-mobile-cta" onClick={exploreDemo}>Explorar demo <ArrowIcon /></button>
          </nav>

          <div className="welcome-header-actions">
            <ThemeToggle />
            <button type="button" className="welcome-header-cta" onClick={exploreDemo}>Explorar demo <ArrowIcon /></button>
            <button
              type="button"
              className="welcome-mobile-toggle"
              aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={mobileMenuOpen}
              aria-controls="welcome-mobile-menu"
              onClick={() => {
                setMobileMenuOpen((open) => !open);
                setOpenMenu(null);
              }}
            >
              <MenuIcon open={mobileMenuOpen} />
            </button>
          </div>
        </div>
      </header>

      <div className="welcome-layout">
        <section className="welcome-hero welcome-reveal" aria-labelledby="welcome-title">
          <div className="welcome-hero-copy">
            <div className="welcome-eyebrow"><span className="welcome-live-dot" /> Tu operación, en un solo lugar</div>
            <h1 id="welcome-title">Una mejor forma de <em>atender</em> a tus clientes.</h1>
            <p className="welcome-hero-description">
              Reúne conversaciones, reclamaciones y métricas de servicio en una experiencia clara para todo tu equipo.
            </p>
            <div className="welcome-hero-actions">
              <button type="button" className="welcome-button welcome-button-primary" onClick={exploreDemo}>
                Explorar demo<ArrowIcon />
              </button>
              <a href="#integraciones" className="welcome-button welcome-button-secondary">Conocer los canales</a>
            </div>
            <div className="welcome-proof"><span className="welcome-proof-dot" /> Canales actuales y más integraciones en camino</div>
          </div>

          <section
            className={`welcome-demo-panel${isPulsing ? " is-pulsing" : ""}`}
            id="demo-panel"
            ref={panelRef}
            aria-labelledby="welcome-demo-title"
          >
            <div className="welcome-panel-heading">
              <div>
                <p className="welcome-overline">VISTA GENERAL</p>
                <h2 id="welcome-demo-title">Centro de atención</h2>
              </div>
              <span className="welcome-demo-badge"><span /> Demo</span>
            </div>
            <div className="welcome-panel-tabs" role="tablist" aria-label="Vistas del centro de atención">
              {homeDemoData.tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`welcome-tab-${tab.id}`}
                  aria-selected={activeTab === tab.id}
                  aria-controls={`welcome-tabpanel-${tab.id}`}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  className={`welcome-panel-tab${activeTab === tab.id ? " is-active" : ""}`}
                  onClick={() => selectTab(tab.id)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                      event.preventDefault();
                      const currentIndex = homeDemoData.tabs.findIndex((item) => item.id === activeTab);
                      const direction = event.key === "ArrowRight" ? 1 : -1;
                      const nextTab = homeDemoData.tabs[(currentIndex + direction + homeDemoData.tabs.length) % homeDemoData.tabs.length];
                      selectTab(nextTab.id);
                      document.getElementById(`welcome-tab-${nextTab.id}`)?.focus();
                    }
                  }}
                >
                  <CrmIcon name={tab.icon} className="h-4 w-4" />{tab.label}
                </button>
              ))}
            </div>
            <div role="tabpanel" id="welcome-tabpanel-inbox" aria-labelledby="welcome-tab-inbox" className="welcome-tabpanel" hidden={activeTab !== "inbox"}>
                <div className="welcome-list-heading"><span>Conversaciones recientes</span><span>Ver todas <ArrowIcon /></span></div>
                <div className="welcome-conversation-list">
                  {homeDemoData.conversations.map((conversation, index) => (
                    <article className="welcome-conversation" key={conversation.customer}>
                      <span className={`welcome-avatar welcome-avatar-${index + 1}`}>{conversation.initials}</span>
                      <div className="welcome-conversation-copy">
                        <div className="welcome-conversation-meta"><strong>{conversation.customer}</strong><time>{conversation.time}</time></div>
                        <p>{conversation.preview}</p>
                        <span className="welcome-channel-label"><span className={`welcome-channel-dot is-${homeDemoData.channels[index].id}`} />{conversation.channel}</span>
                      </div>
                      {conversation.unread && <span className="welcome-unread">{conversation.unread}</span>}
                    </article>
                  ))}
                </div>
                <div className="welcome-panel-foot"><span className="welcome-status-dot" /> Todo al día <span>•</span> {connectedChannelCount} {connectedChannelCount === 1 ? "canal conectado" : "canales conectados"}</div>
            </div>
            <div role="tabpanel" id="welcome-tabpanel-tickets" aria-labelledby="welcome-tab-tickets" className="welcome-tabpanel" hidden={activeTab !== "tickets"}>
                <div className="welcome-list-heading"><span>Seguimiento de casos</span><span>Ver todos <ArrowIcon /></span></div>
                <div className="welcome-ticket-list">
                  {homeDemoData.tickets.map((ticket) => (
                    <article className="welcome-ticket" key={ticket.id}>
                      <span className="welcome-ticket-icon"><CrmIcon name="i-tickets" className="h-4 w-4" /></span>
                      <div className="welcome-ticket-copy"><strong>{ticket.title}</strong><span>{ticket.id} · {ticket.customer}</span></div>
                      <span className={`welcome-ticket-status is-${ticket.priority.toLowerCase()}`}>{ticket.status}</span>
                    </article>
                  ))}
                </div>
                <div className="welcome-panel-foot"><span className="welcome-status-dot" /> Seguimiento organizado <span>•</span> {activeTicketCount} {activeTicketCount === 1 ? "caso activo" : "casos activos"}</div>
            </div>
            <div role="tabpanel" id="welcome-tabpanel-metrics" aria-labelledby="welcome-tab-metrics" className="welcome-tabpanel" hidden={activeTab !== "metrics"}>
                <div className="welcome-list-heading"><span>Rendimiento del equipo</span><span>Últimos 7 días</span></div>
                <div className="welcome-metrics-list">
                  {homeDemoData.metrics.map((metric, index) => (
                    <article className="welcome-metric" key={metric.label}>
                      <span className="welcome-metric-icon"><CrmIcon name={metric.icon} className="h-4 w-4" /></span>
                      <div className="welcome-metric-copy"><span>{metric.label}</span><strong>{metric.value}</strong></div>
                      <span className="welcome-metric-change">{metric.change}</span>
                      <span className={`welcome-metric-sparkline sparkline-${index + 1}`} aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></span>
                    </article>
                  ))}
                </div>
                <div className="welcome-panel-foot"><span className="welcome-status-dot" /> Indicadores actualizados</div>
            </div>
          </section>
          <div className="welcome-hero-orb welcome-hero-orb-one" aria-hidden="true" />
          <div className="welcome-hero-orb welcome-hero-orb-two" aria-hidden="true" />
        </section>

        <section id="integraciones" className="welcome-section welcome-channels-section" aria-labelledby="welcome-channels-title">
          <div className="welcome-section-heading welcome-reveal">
            <p className="welcome-section-kicker">Un espacio para crecer</p>
            <h2 id="welcome-channels-title">Tus canales, más cerca de tu equipo.</h2>
            <p>Comienza con las integraciones actuales y amplía la operación cuando lo necesites.</p>
          </div>
          <div className="welcome-channel-grid">
            {homeDemoData.channels.map((channel, index) => (
              <article
                className="welcome-channel-card welcome-reveal"
                id={`integracion-${channel.id}`}
                key={channel.id}
                style={{ transitionDelay: `${index * 80}ms` }}
              >
                <span className={`welcome-channel-mark is-${channel.tone}`}>{channel.mark}</span>
                <span className="welcome-channel-card-arrow" aria-hidden="true"><ArrowIcon /></span>
                <h3>{channel.name}</h3>
                <p>{channel.detail}</p>
                <span className="welcome-card-status"><span />{channel.id === "mas-canales" ? "En camino" : "Disponible"}</span>
              </article>
            ))}
          </div>
          <p className="welcome-brand-note welcome-reveal">La marca y el nombre definitivo del CRM se definirán más adelante.</p>
        </section>

        <section className="welcome-section welcome-how-section" aria-labelledby="welcome-how-title">
          <div className="welcome-section-heading welcome-reveal">
            <p className="welcome-section-kicker">Simple desde el primer día</p>
            <h2 id="welcome-how-title">Cómo funciona</h2>
            <p>Todo lo que tu equipo necesita, con una forma de trabajar más clara.</p>
          </div>
          <div className="welcome-steps">
            <article className="welcome-step welcome-reveal" style={{ transitionDelay: "0ms" }}>
              <span className="welcome-step-number">01</span>
              <span className="welcome-step-icon"><CrmIcon name="i-integraciones" className="h-5 w-5" /></span>
              <h3>Conecta tus canales</h3>
              <p>Reúne tus canales actuales en un espacio de trabajo compartido.</p>
            </article>
            <article className="welcome-step welcome-reveal" style={{ transitionDelay: "100ms" }}>
              <span className="welcome-step-number">02</span>
              <span className="welcome-step-icon"><CrmIcon name="i-inbox" className="h-5 w-5" /></span>
              <h3>Organiza cada conversación</h3>
              <p>Centraliza consultas y da seguimiento a cada caso de forma sencilla.</p>
            </article>
            <article className="welcome-step welcome-reveal" style={{ transitionDelay: "200ms" }}>
              <span className="welcome-step-number">03</span>
              <span className="welcome-step-icon"><CrmIcon name="i-kpi" className="h-5 w-5" /></span>
              <h3>Mejora con tus métricas</h3>
              <p>Visualiza el desempeño de tu equipo y encuentra nuevas oportunidades.</p>
            </article>
          </div>
        </section>

        <section className="welcome-final-cta welcome-reveal" aria-label="Explorar la demostración">
          <div>
            <p className="welcome-section-kicker">Una experiencia, todo tu equipo</p>
            <h2>Una mejor atención empieza aquí.</h2>
            <p>Explora cómo se siente trabajar con todos tus canales en un solo lugar.</p>
          </div>
          <button type="button" className="welcome-button welcome-button-primary" onClick={exploreDemo}>Explorar demo <ArrowIcon /></button>
          {!isPagesDemo && <Link href="/login" className="welcome-final-login">Acceder al CRM</Link>}
        </section>

        <footer className="welcome-footer">
          <Link href="/" className="welcome-footer-brand" aria-label="CRM, inicio">
            <span className="welcome-footer-mark">C</span>
            <span><strong>CRM</strong><small>Atención y servicio al cliente</small></span>
          </Link>
          <span className="welcome-footer-copy">Canales actuales y más integraciones en camino.</span>
          {isPagesDemo ? (
            <button type="button" className="welcome-footer-link" onClick={exploreDemo}>Explorar demo <ArrowIcon /></button>
          ) : (
            <Link href="/login" className="welcome-footer-link">Entrar a mi espacio <ArrowIcon /></Link>
          )}
        </footer>
      </div>
    </main>
  );
}
