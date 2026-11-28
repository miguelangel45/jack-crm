"use client";

import { useEffect, useState } from "react";
import { salesSellers } from "@/domain/sales";
import { createEmptySupervisorSalesState } from "@/domain/supervisor-sales";
import { demoSupervisors } from "@/lib/auth";
import {
  SUPERVISOR_SALES_STORAGE_KEY,
  readSupervisorSalesState,
  writeSupervisorSalesState,
} from "@/lib/supervisor-sales-storage";

export function ManagerBudgetDashboard({ monthKey }: { monthKey: string }) {
  const [state, setState] = useState(createEmptySupervisorSalesState);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const monthBudgets = state.monthlySupervisorBudgets[monthKey] ?? {};
  const monthSellerBudgets = state.monthlySellerBudgets[monthKey] ?? {};
  const supervisorBudgets = demoSupervisors.map((supervisor) => {
    const assignedToSellers = salesSellers
      .filter((seller) => state.assignments[seller] === supervisor.username)
      .reduce((total, seller) => total + (monthSellerBudgets[seller] ?? 0), 0);

    return {
      ...supervisor,
      budget: monthBudgets[supervisor.username] ?? 0,
      assignedToSellers,
    };
  });
  const totalBudget = supervisorBudgets.reduce((total, supervisor) => total + supervisor.budget, 0);

  useEffect(() => {
    function syncState() {
      try {
        const nextState = readSupervisorSalesState();
        setState(nextState);
        setDrafts(Object.fromEntries(
          demoSupervisors.map((supervisor) => [
            supervisor.username,
            String(nextState.monthlySupervisorBudgets[monthKey]?.[supervisor.username] ?? ""),
          ]),
        ));
        setError(null);
        setIsLoaded(true);
      } catch (loadError) {
        console.error("No se pudieron leer los presupuestos de supervisión.", loadError);
        setError("No se pudieron cargar los presupuestos. Revisa el almacenamiento local del navegador.");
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

  function saveSupervisorBudget(supervisorUsername: string) {
    try {
      const latestState = readSupervisorSalesState();
      const rawAmount = drafts[supervisorUsername] ?? "";
      const amount = Number(rawAmount);
      if (!rawAmount || !Number.isSafeInteger(amount) || amount < 0) {
        setError("Ingresa un presupuesto mensual entero y mayor o igual a cero.");
        return;
      }

      const sellerBudgets = latestState.monthlySellerBudgets[monthKey] ?? {};
      const assignedAmount = salesSellers
        .filter((seller) => latestState.assignments[seller] === supervisorUsername)
        .reduce((total, seller) => total + (sellerBudgets[seller] ?? 0), 0);
      if (amount < assignedAmount) {
        setError(`El presupuesto no puede ser menor a los ${assignedAmount.toLocaleString("es-CO")} ya distribuidos a vendedores.`);
        return;
      }

      const monthlySupervisorBudgets = {
        ...latestState.monthlySupervisorBudgets,
        [monthKey]: {
          ...latestState.monthlySupervisorBudgets[monthKey],
          [supervisorUsername]: amount,
        },
      };
      const nextState = { ...latestState, monthlySupervisorBudgets };
      writeSupervisorSalesState(nextState);
      setState(nextState);
      setError(null);
      setMessage(`Presupuesto mensual de ${supervisorUsername} actualizado.`);
    } catch (saveError) {
      console.error("No se pudo guardar el presupuesto mensual del supervisor.", saveError);
      setError("No se pudo guardar el presupuesto. Revisa el almacenamiento local del navegador e inténtalo de nuevo.");
    }
  }

  return (
    <section className="mt-8 panel" aria-labelledby="manager-team-budget-title">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="manager-team-budget-title" className="text-xl font-semibold text-slate-900">Presupuestos mensuales de supervisión</h2>
          <p className="mt-1 text-sm text-slate-600">Define el total de cada supervisor para {monthKey} y revisa cómo se distribuyó al equipo.</p>
        </div>
        <article className="metric-card min-w-56">
          <p className="text-sm text-slate-500">Presupuesto total neto asignado</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {`$ ${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(totalBudget)}`}
          </p>
        </article>
      </header>

      {error && <p role="alert" className="mb-4 text-sm text-rose-700">{error}</p>}
      {message && <p role="status" className="mb-4 text-sm text-emerald-700">{message}</p>}

      <div className="overflow-x-auto rounded-2xl border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Supervisor</th>
              <th scope="col" className="px-4 py-3 font-medium">Presupuesto mensual</th>
              <th scope="col" className="px-4 py-3 font-medium">Distribuido a vendedores</th>
              <th scope="col" className="px-4 py-3 font-medium">Saldo disponible</th>
              <th scope="col" className="px-4 py-3 font-medium">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {supervisorBudgets.map((supervisor) => (
              <tr key={supervisor.username}>
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">{supervisor.name}</td>
                <td className="px-4 py-3">
                  <label className="sr-only" htmlFor={`budget-${supervisor.username}`}>Presupuesto de {supervisor.name}</label>
                  <input
                    id={`budget-${supervisor.username}`}
                    type="number"
                    min="0"
                    step="1"
                    value={drafts[supervisor.username] ?? ""}
                    onChange={(event) => {
                      setDrafts((current) => ({ ...current, [supervisor.username]: event.target.value }));
                      setMessage(null);
                    }}
                    disabled={!isLoaded}
                    className="w-48 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 disabled:opacity-50"
                  />
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                  {`$ ${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(supervisor.assignedToSellers)}`}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                  {`$ ${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(supervisor.budget - supervisor.assignedToSellers)}`}
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    disabled={!isLoaded}
                    onClick={() => saveSupervisorBudget(supervisor.username)}
                    className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Guardar total
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
