import {
  createEmptySupervisorSalesState,
  parseSupervisorSalesState,
  type SupervisorSalesState,
} from "@/domain/supervisor-sales";

export const SUPERVISOR_SALES_STORAGE_KEY = "crm-supervisor-sales-state";

export function readSupervisorSalesState(): SupervisorSalesState {
  if (typeof window === "undefined") return createEmptySupervisorSalesState();

  const storedState = window.localStorage.getItem(SUPERVISOR_SALES_STORAGE_KEY);
  if (!storedState) return createEmptySupervisorSalesState();
  return parseSupervisorSalesState(JSON.parse(storedState) as unknown);
}

export function writeSupervisorSalesState(state: SupervisorSalesState) {
  if (typeof window === "undefined") {
    throw new Error("No se puede guardar el equipo de supervisión fuera del navegador.");
  }

  window.localStorage.setItem(SUPERVISOR_SALES_STORAGE_KEY, JSON.stringify(state));
}
