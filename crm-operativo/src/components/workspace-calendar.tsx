import type { SalesQuote } from "@/domain/sales";

export function WorkspaceCalendar({ quotes, today }: { quotes: SalesQuote[]; today: string }) {
  const [year, month] = today.slice(0, 7).split("-").map(Number);
  const firstDayOffset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthLabel = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric" })
    .format(new Date(year, month - 1, 1));
  const monthQuotes = quotes.filter((quote) => quote.date.startsWith(today.slice(0, 7)));
  const weekdays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

  return (
    <section className="panel" aria-labelledby="workspace-calendar-title">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="workspace-calendar-title" className="text-lg font-semibold text-slate-900">Calendario comercial</h2>
          <p className="mt-1 text-sm capitalize text-slate-600">{monthLabel}</p>
        </div>
        <p className="text-xs text-slate-500">Cotizaciones del mes</p>
      </header>
      <div className="grid grid-cols-7 gap-1">
        {weekdays.map((weekday) => (
          <div key={weekday} className="px-1 py-1 text-center text-[10px] font-semibold text-slate-500">{weekday}</div>
        ))}
        {Array.from({ length: firstDayOffset }, (_, index) => (
          <div key={`empty-${index}`} aria-hidden="true" />
        ))}
        {Array.from({ length: daysInMonth }, (_, index) => {
          const day = index + 1;
          const date = `${today.slice(0, 7)}-${String(day).padStart(2, "0")}`;
          const dayQuotes = monthQuotes.filter((quote) => quote.date === date);

          return (
            <div
              key={date}
              aria-label={`${day} de ${monthLabel}${dayQuotes.length ? `, ${dayQuotes.length} cotizaciones` : ""}`}
              className={`min-h-11 rounded-lg border p-1 ${
                date === today ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-slate-200 bg-slate-50"
              }`}
            >
              <span className={`text-[10px] font-semibold ${date === today ? "text-brand-700" : "text-slate-700"}`}>
                {day}
              </span>
              <div className="mt-0.5 space-y-0.5">
                {dayQuotes.slice(0, 1).map((quote) => (
                  <span
                    key={quote.id}
                    title={`${quote.id} · ${quote.customer}`}
                    className={`block truncate rounded px-0.5 py-0.5 text-[8px] font-medium ${
                      quote.status === "Venta realizada"
                        ? "bg-emerald-100 text-emerald-800"
                        : quote.status === "Venta rechazada"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {quote.id}
                  </span>
                ))}
                {dayQuotes.length > 1 && <span className="block text-[8px] text-slate-500">+{dayQuotes.length - 1}</span>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-[10px] text-slate-600" aria-label="Estados de cotización">
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" /> En seguimiento</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Venta realizada</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" /> Venta rechazada</span>
      </div>
    </section>
  );
}
