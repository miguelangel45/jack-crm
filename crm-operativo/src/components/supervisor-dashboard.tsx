"use client";

import { useEffect, useState } from "react";
import {
  salesSellers,
  type SalesQuote,
} from "@/domain/sales";
import {
  createEmptySupervisorSalesState,
  type SupervisorSalesState,
  type SupervisorTransferRequest,
} from "@/domain/supervisor-sales";
import { demoSupervisors } from "@/lib/auth";
import {
  SUPERVISOR_SALES_STORAGE_KEY,
  readSupervisorSalesState,
  writeSupervisorSalesState,
} from "@/lib/supervisor-sales-storage";

const QUOTE_DELAY_ALERT_DAYS = 7;

type Props = {
  quotes: SalesQuote[];
  today: string;
  supervisorUsername: string;
  supervisorName: string;
  isDemo: boolean;
};

type SellerTiming = {
  averageGapDays: number | null;
  alerts: { days: number; from: string; to: string }[];
};

function getDayNumber(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function formatCurrency(value: number) {
  return `$ ${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(value)}`;
}

function formatDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

function getSupervisorName(username: string, fallback = username) {
  return demoSupervisors.find((supervisor) => supervisor.username === username)?.name ?? fallback;
}

function getSellerTiming(quotes: SalesQuote[], today: string): SellerTiming {
  const orderedQuotes = [...quotes].sort((first, second) => first.date.localeCompare(second.date));
  const intervals = orderedQuotes.slice(1).map((quote, index) => ({
    from: orderedQuotes[index].date,
    to: quote.date,
    days: getDayNumber(quote.date) - getDayNumber(orderedQuotes[index].date),
  }));
  const alerts = intervals
    .filter((interval) => interval.days > QUOTE_DELAY_ALERT_DAYS)
    .map((interval) => ({ days: interval.days, from: interval.from, to: interval.to }));

  const latestQuote = orderedQuotes[orderedQuotes.length - 1];
  if (latestQuote) {
    const daysSinceLatest = getDayNumber(today) - getDayNumber(latestQuote.date);
    if (daysSinceLatest > QUOTE_DELAY_ALERT_DAYS) {
      alerts.push({ days: daysSinceLatest, from: latestQuote.date, to: today });
    }
  }

  return {
    averageGapDays: intervals.length
      ? intervals.reduce((total, interval) => total + interval.days, 0) / intervals.length
      : null,
    alerts,
  };
}

export function SupervisorDashboard({ quotes, today, supervisorUsername, supervisorName, isDemo }: Props) {
  const [state, setState] = useState<SupervisorSalesState>(createEmptySupervisorSalesState);
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [sellerToAdd, setSellerToAdd] = useState<(typeof salesSellers)[number] | "">("");
  const [targetBySeller, setTargetBySeller] = useState<Record<string, string>>({});
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, string>>({});
  const [demoSupervisorUsername, setDemoSupervisorUsername] = useState(supervisorUsername);

  const activeSupervisorUsername = isDemo ? demoSupervisorUsername : supervisorUsername;
  const activeSupervisorName = getSupervisorName(activeSupervisorUsername, supervisorName);
  const availableTargets = demoSupervisors.filter((supervisor) => supervisor.username !== activeSupervisorUsername);
  const monthKey = today.slice(0, 7);
  const managerBudget = state.monthlySupervisorBudgets[monthKey]?.[activeSupervisorUsername] ?? 0;
  const monthSellerBudgets = state.monthlySellerBudgets[monthKey] ?? {};
  const teamSellers = salesSellers.filter((seller) => state.assignments[seller] === activeSupervisorUsername);
  const unassignedSellers = salesSellers.filter((seller) => !state.assignments[seller]);
  const incomingRequests = state.transferRequests.filter(
    (request) => request.toSupervisor === activeSupervisorUsername && request.status === "pending",
  );
  const outgoingRequests = state.transferRequests.filter(
    (request) => request.fromSupervisor === activeSupervisorUsername && request.status === "pending",
  );
  const sellerStats = teamSellers.map((seller) => {
    const sellerQuotes = quotes.filter((quote) => quote.seller === seller);
    const monthQuotes = sellerQuotes.filter((quote) => quote.date.startsWith(monthKey));
    const salesThisMonth = sellerQuotes
      .filter((quote) => (
        quote.status === "Venta realizada"
        && (quote.saleDate ?? quote.date).startsWith(monthKey)
      ))
      .reduce((total, quote) => total + quote.amount, 0);

    return {
      seller,
      monthQuotes,
      salesThisMonth,
      budget: monthSellerBudgets[seller] ?? 0,
      acceptedCount: monthQuotes.filter((quote) => quote.status === "Venta realizada").length,
      rejectedCount: monthQuotes.filter((quote) => quote.status === "Venta rechazada").length,
      timing: getSellerTiming(monthQuotes, today),
    };
  });
  const monthlyQuoteCount = sellerStats.reduce((total, stats) => total + stats.monthQuotes.length, 0);
  const acceptedCount = sellerStats.reduce((total, stats) => total + stats.acceptedCount, 0);
  const rejectedCount = sellerStats.reduce((total, stats) => total + stats.rejectedCount, 0);
  const teamSales = sellerStats.reduce((total, stats) => total + stats.salesThisMonth, 0);
  const distributedBudget = sellerStats.reduce((total, stats) => total + stats.budget, 0);
  const availableBudget = managerBudget - distributedBudget;
  const averageQuotesPerSeller = teamSellers.length ? monthlyQuoteCount / teamSellers.length : 0;
  const sellerAverages = sellerStats
    .map((stats) => stats.timing.averageGapDays)
    .filter((average): average is number => average !== null);
  const teamAverageGap = sellerAverages.length
    ? sellerAverages.reduce((total, average) => total + average, 0) / sellerAverages.length
    : null;
  const timingAlerts = sellerStats.flatMap((stats) => stats.timing.alerts.map((alert) => ({
    ...alert,
    seller: stats.seller,
  })));

  useEffect(() => {
    function syncState() {
      try {
        const nextState = readSupervisorSalesState();
        setState(nextState);
        setBudgetDrafts(Object.fromEntries(
          salesSellers.map((seller) => [
            seller,
            String(nextState.monthlySellerBudgets[monthKey]?.[seller] ?? ""),
          ]),
        ));
        setError(null);
        setIsLoaded(true);
      } catch (loadError) {
        console.error("No se pudieron leer los equipos y solicitudes de supervisión.", loadError);
        setError("No se pudieron cargar los equipos. Revisa el almacenamiento local del navegador.");
        setIsLoaded(false);
      }
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === SUPERVISOR_SALES_STORAGE_KEY || event.key === null) syncState();
    };

    syncState();
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [monthKey]);

  function readLatestState() {
    try {
      return readSupervisorSalesState();
    } catch (loadError) {
      console.error("No se pudieron leer los equipos y solicitudes de supervisión.", loadError);
      setError("No se pudieron actualizar los equipos. Recarga la página e inténtalo de nuevo.");
      setIsLoaded(false);
      return null;
    }
  }

  function saveState(nextState: SupervisorSalesState, successMessage: string) {
    try {
      writeSupervisorSalesState(nextState);
      setState(nextState);
      setError(null);
      setMessage(successMessage);
      return true;
    } catch (saveError) {
      console.error("No se pudo guardar el equipo de supervisión.", saveError);
      setError("No se pudo guardar el cambio. Revisa el almacenamiento local del navegador e inténtalo de nuevo.");
      return false;
    }
  }

  function assignSeller(seller: (typeof salesSellers)[number]) {
    const latestState = readLatestState();
    if (!latestState) return;

    const owner = latestState.assignments[seller];
    if (owner) {
      setError(`${seller} ya está asignado a ${getSupervisorName(owner)}.`);
      return;
    }

    const hasPendingRequest = latestState.transferRequests.some(
      (request) => request.seller === seller && request.status === "pending",
    );
    if (hasPendingRequest) {
      setError(`${seller} tiene una solicitud de traslado pendiente y no se puede asignar todavía.`);
      return;
    }

    const monthSellerBudgets = { ...latestState.monthlySellerBudgets[monthKey] };
    delete monthSellerBudgets[seller];
    if (saveState({
      ...latestState,
      assignments: { ...latestState.assignments, [seller]: activeSupervisorUsername },
      monthlySellerBudgets: { ...latestState.monthlySellerBudgets, [monthKey]: monthSellerBudgets },
    }, `${seller} fue agregado a tu equipo.`)) {
      setSellerToAdd("");
      setBudgetDrafts((current) => ({ ...current, [seller]: "" }));
    }
  }

  function saveSellerBudget(seller: (typeof salesSellers)[number]) {
    const latestState = readLatestState();
    if (!latestState) return;
    if (latestState.assignments[seller] !== activeSupervisorUsername) {
      setError(`${seller} ya no pertenece a tu equipo. Actualiza la vista e inténtalo de nuevo.`);
      return;
    }

    const rawAmount = budgetDrafts[seller] ?? "";
    const amount = Number(rawAmount);
    if (!rawAmount || !Number.isSafeInteger(amount) || amount < 0) {
      setError("Ingresa un presupuesto individual entero y mayor o igual a cero.");
      return;
    }

    const supervisorBudget = latestState.monthlySupervisorBudgets[monthKey]?.[activeSupervisorUsername] ?? 0;
    const sellerBudgets = latestState.monthlySellerBudgets[monthKey] ?? {};
    const assignedToOtherSellers = salesSellers
      .filter((otherSeller) => (
        otherSeller !== seller && latestState.assignments[otherSeller] === activeSupervisorUsername
      ))
      .reduce((total, otherSeller) => total + (sellerBudgets[otherSeller] ?? 0), 0);
    if (assignedToOtherSellers + amount > supervisorBudget) {
      setError(`El monto supera el saldo disponible de ${Math.max(supervisorBudget - assignedToOtherSellers, 0).toLocaleString("es-CO")}.`);
      return;
    }

    saveState({
      ...latestState,
      monthlySellerBudgets: {
        ...latestState.monthlySellerBudgets,
        [monthKey]: { ...sellerBudgets, [seller]: amount },
      },
    }, `Presupuesto de ${seller} actualizado.`);
  }

  function removeSeller(seller: (typeof salesSellers)[number]) {
    const latestState = readLatestState();
    if (!latestState) return;
    if (latestState.assignments[seller] !== activeSupervisorUsername) {
      setError(`${seller} ya no pertenece a tu equipo. Actualiza la vista e inténtalo de nuevo.`);
      return;
    }
    if (latestState.transferRequests.some((request) => request.seller === seller && request.status === "pending")) {
      setError(`${seller} tiene un traslado pendiente. Resuelve la solicitud antes de quitarlo del equipo.`);
      return;
    }

    const assignments = { ...latestState.assignments };
    delete assignments[seller];
    const monthSellerBudgets = { ...latestState.monthlySellerBudgets[monthKey] };
    delete monthSellerBudgets[seller];
    if (saveState({
      ...latestState,
      assignments,
      monthlySellerBudgets: { ...latestState.monthlySellerBudgets, [monthKey]: monthSellerBudgets },
    }, `${seller} fue quitado de tu equipo.`)) {
      setBudgetDrafts((current) => ({ ...current, [seller]: "" }));
    }
  }

  function requestTransfer(seller: (typeof salesSellers)[number]) {
    const latestState = readLatestState();
    if (!latestState) return;
    const targetSupervisor = targetBySeller[seller];
    if (!targetSupervisor || !availableTargets.some((target) => target.username === targetSupervisor)) {
      setError("Selecciona el supervisor que recibirá la solicitud.");
      return;
    }
    if (latestState.assignments[seller] !== activeSupervisorUsername) {
      setError(`${seller} ya no pertenece a tu equipo. Actualiza la vista e inténtalo de nuevo.`);
      return;
    }
    if (latestState.transferRequests.some((request) => request.seller === seller && request.status === "pending")) {
      setError(`${seller} ya tiene una solicitud de traslado pendiente.`);
      return;
    }

    const request: SupervisorTransferRequest = {
      id: window.crypto.randomUUID(),
      seller,
      fromSupervisor: activeSupervisorUsername,
      toSupervisor: targetSupervisor,
      createdAt: new Date().toISOString(),
      status: "pending",
    };
    if (saveState({
      ...latestState,
      transferRequests: [...latestState.transferRequests, request],
    }, `La solicitud para trasladar a ${seller} fue enviada a ${getSupervisorName(targetSupervisor)}.`)) {
      setTargetBySeller((current) => ({ ...current, [seller]: "" }));
    }
  }

  function respondToTransfer(requestId: string, accept: boolean) {
    const latestState = readLatestState();
    if (!latestState) return;
    const request = latestState.transferRequests.find(
      (item) => item.id === requestId && item.status === "pending" && item.toSupervisor === activeSupervisorUsername,
    );
    if (!request) {
      setError("La solicitud ya fue atendida o dejó de estar disponible. Actualiza la vista.");
      return;
    }

    const resolvedAt = new Date().toISOString();
    if (accept && latestState.assignments[request.seller] !== request.fromSupervisor) {
      setError("La asignación del vendedor cambió. No es posible aceptar esta solicitud.");
      return;
    }

    const transferRequests = latestState.transferRequests.map((item) => (
      item.id === requestId
        ? { ...item, status: accept ? "accepted" as const : "rejected" as const, resolvedAt }
        : item
    ));
    const assignments = accept
      ? { ...latestState.assignments, [request.seller]: activeSupervisorUsername }
      : latestState.assignments;
    const monthlySellerBudgets = { ...latestState.monthlySellerBudgets };
    if (accept) {
      const currentMonthBudgets = { ...monthlySellerBudgets[monthKey] };
      delete currentMonthBudgets[request.seller];
      monthlySellerBudgets[monthKey] = currentMonthBudgets;
    }
    saveState(
      { ...latestState, assignments, transferRequests, monthlySellerBudgets },
      accept
        ? `${request.seller} fue trasladado a tu equipo.`
        : `Se rechazó la solicitud de traslado de ${request.seller}.`,
    );
  }

  return (
    <div className="mt-8 space-y-6">
      <section className="panel" aria-labelledby="supervisor-sales-title">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="supervisor-sales-title" className="text-xl font-semibold text-slate-900">Presupuesto y ventas del equipo</h2>
            <p className="mt-1 text-sm text-slate-600">Resumen mensual de vendedores asignados · {monthKey}</p>
          </div>
          <div className="flex flex-col gap-1">
            {isDemo && (
              <>
                <label htmlFor="demo-supervisor" className="text-xs font-medium text-slate-600">Vista demo de supervisor</label>
                <select
                  id="demo-supervisor"
                  value={demoSupervisorUsername}
                  onChange={(event) => {
                    setDemoSupervisorUsername(event.target.value);
                    setMessage(null);
                    setError(null);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
                >
                  {demoSupervisors.map((supervisor) => (
                    <option key={supervisor.username} value={supervisor.username}>{supervisor.name}</option>
                  ))}
                </select>
              </>
            )}
            <span className="text-xs text-slate-500">{activeSupervisorName}</span>
          </div>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Total asignado por Gerencia", value: formatCurrency(managerBudget) },
            { label: "Distribuido a vendedores", value: formatCurrency(distributedBudget) },
            { label: "Saldo sin asignar", value: formatCurrency(availableBudget) },
            { label: "Ventas aceptadas", value: formatCurrency(teamSales) },
            { label: "Cotizaciones del mes", value: String(monthlyQuoteCount) },
            { label: "Promedio entre cotizaciones", value: teamAverageGap === null ? "Sin datos" : `${teamAverageGap.toFixed(1)} días` },
          ].map((item) => (
            <article key={item.label} className="metric-card">
              <p className="text-sm text-slate-500">{item.label}</p>
              <p className="mt-3 text-2xl font-bold text-slate-900">{item.value}</p>
            </article>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-600">
          <span>{acceptedCount} aceptadas</span>
          <span>{rejectedCount} rechazadas</span>
          <span>Promedio mensual: {averageQuotesPerSeller.toFixed(1)} cotizaciones por vendedor</span>
          <span>Alerta de intervalo mayor a {QUOTE_DELAY_ALERT_DAYS} días</span>
        </div>
        {managerBudget === 0 && (
          <p className="mt-3 text-sm text-amber-800">Gerencia aún no asigna un presupuesto mensual para este equipo.</p>
        )}

        {error && <p role="alert" className="mt-4 text-sm text-rose-700">{error}</p>}
        {message && <p role="status" className="mt-4 text-sm text-emerald-700">{message}</p>}

        {timingAlerts.length > 0 && (
          <section className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4" aria-labelledby="quote-delay-alerts-title">
            <h3 id="quote-delay-alerts-title" className="font-semibold text-amber-950">Alertas de tiempo entre cotizaciones</h3>
            <ul className="mt-2 space-y-2 text-sm text-amber-900">
              {timingAlerts.map((alert, index) => (
                <li key={`${alert.seller}-${alert.from}-${alert.to}-${index}`}>
                  {alert.seller}: {alert.days} días entre cotizaciones ({formatDate(alert.from)} – {formatDate(alert.to)}).
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="seller-to-add" className="mb-1.5 block text-sm font-medium text-slate-700">Agregar vendedor disponible</label>
            <select
              id="seller-to-add"
              value={sellerToAdd}
              onChange={(event) => {
                const seller = salesSellers.find((item) => item === event.target.value);
                setSellerToAdd(seller ?? "");
              }}
              disabled={!isLoaded || unassignedSellers.length === 0}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 disabled:opacity-50"
            >
              <option value="">{unassignedSellers.length ? "Selecciona un vendedor" : "No hay vendedores disponibles"}</option>
              {unassignedSellers.map((seller) => <option key={seller} value={seller}>{seller}</option>)}
            </select>
          </div>
          <button
            type="button"
            disabled={!isLoaded || !sellerToAdd}
            onClick={() => sellerToAdd && assignSeller(sellerToAdd)}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Agregar al equipo
          </button>
        </div>

        <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Vendedor</th>
                <th scope="col" className="px-4 py-3 font-medium">Presupuesto asignado</th>
                <th scope="col" className="px-4 py-3 font-medium">Cotizaciones</th>
                <th scope="col" className="px-4 py-3 font-medium">Aceptadas</th>
                <th scope="col" className="px-4 py-3 font-medium">Rechazadas</th>
                <th scope="col" className="px-4 py-3 font-medium">Promedio entre cotizaciones</th>
                <th scope="col" className="px-4 py-3 font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {!isLoaded ? (
                <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">Cargando equipo...</td></tr>
              ) : sellerStats.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">Agrega vendedores disponibles para ver su rendimiento.</td></tr>
              ) : sellerStats.map((stats) => {
                const pendingRequest = outgoingRequests.find((request) => request.seller === stats.seller);
                const progress = stats.budget
                  ? Math.min(Math.round((stats.salesThisMonth / stats.budget) * 100), 100)
                  : 0;

                return (
                  <tr key={stats.seller}>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">{stats.seller}</td>
                    <td className="min-w-64 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <label className="sr-only" htmlFor={`seller-budget-${stats.seller.replace(/ /g, "-")}`}>
                          Presupuesto mensual de {stats.seller}
                        </label>
                        <input
                          id={`seller-budget-${stats.seller.replace(/ /g, "-")}`}
                          type="number"
                          min="0"
                          step="1"
                          value={budgetDrafts[stats.seller] ?? ""}
                          onChange={(event) => {
                            setBudgetDrafts((current) => ({ ...current, [stats.seller]: event.target.value }));
                            setError(null);
                          }}
                          disabled={!isLoaded || managerBudget === 0}
                          className="w-36 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 disabled:opacity-50"
                        />
                        <button
                          type="button"
                          disabled={!isLoaded || managerBudget === 0}
                          onClick={() => saveSellerBudget(stats.seller)}
                          className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Guardar
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{formatCurrency(stats.budget)} asignados</p>
                      <p className="mt-1 text-xs text-slate-500">{formatCurrency(stats.salesThisMonth)} · {progress}% alcanzado</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{stats.monthQuotes.length}</td>
                    <td className="px-4 py-3 text-slate-700">{stats.acceptedCount}</td>
                    <td className="px-4 py-3 text-slate-700">{stats.rejectedCount}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {stats.timing.averageGapDays === null ? "Sin intervalos" : `${stats.timing.averageGapDays.toFixed(1)} días`}
                    </td>
                    <td className="min-w-72 px-4 py-3">
                      {pendingRequest ? (
                        <p className="text-xs text-amber-800">
                          Solicitud pendiente para {getSupervisorName(pendingRequest.toSupervisor)}.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {availableTargets.length > 0 && (
                            <>
                              <select
                                aria-label={`Supervisor destino para ${stats.seller}`}
                                value={targetBySeller[stats.seller] ?? ""}
                                onChange={(event) => setTargetBySeller((current) => ({
                                  ...current,
                                  [stats.seller]: event.target.value,
                                }))}
                                disabled={!isLoaded}
                                className="max-w-40 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                              >
                                <option value="">Trasladar a...</option>
                                {availableTargets.map((target) => (
                                  <option key={target.username} value={target.username}>{target.name}</option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={!targetBySeller[stats.seller] || !isLoaded}
                                onClick={() => requestTransfer(stats.seller)}
                                className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Solicitar traslado
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={!isLoaded}
                            onClick={() => removeSeller(stats.seller)}
                            className="rounded-lg border border-rose-200 px-2 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-50"
                          >
                            Quitar
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="panel">
          <h2 className="text-lg font-semibold text-slate-900">Solicitudes de traslado recibidas</h2>
          {incomingRequests.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600">No tienes solicitudes pendientes.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {incomingRequests.map((request) => (
                <li key={request.id} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-sm font-semibold text-slate-800">{request.seller} · de {getSupervisorName(request.fromSupervisor)}</p>
                  <p className="mt-1 text-xs text-slate-500">Solicitud recibida {formatDate(request.createdAt)}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!isLoaded}
                      onClick={() => respondToTransfer(request.id, true)}
                      className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Aceptar traslado
                    </button>
                    <button
                      type="button"
                      disabled={!isLoaded}
                      onClick={() => respondToTransfer(request.id, false)}
                      className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 disabled:opacity-50"
                    >
                      Rechazar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel">
          <h2 className="text-lg font-semibold text-slate-900">Solicitudes enviadas</h2>
          {state.transferRequests.filter((request) => request.fromSupervisor === activeSupervisorUsername).length === 0 ? (
            <p className="mt-3 text-sm text-slate-600">Todavía no has solicitado traslados.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {state.transferRequests
                .filter((request) => request.fromSupervisor === activeSupervisorUsername)
                .map((request) => (
                  <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm">
                    <span className="text-slate-700">{request.seller} · {getSupervisorName(request.toSupervisor)}</span>
                    <span className={`text-xs font-semibold ${
                      request.status === "pending" ? "text-amber-700" : request.status === "accepted" ? "text-emerald-700" : "text-rose-700"
                    }`}>
                      {request.status === "pending" ? "Pendiente" : request.status === "accepted" ? "Aceptada" : "Rechazada"}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
