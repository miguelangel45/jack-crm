import { salesSellers } from "@/domain/sales";

type SalesSeller = (typeof salesSellers)[number];

export type SupervisorTransferRequest = {
  id: string;
  seller: SalesSeller;
  fromSupervisor: string;
  toSupervisor: string;
  createdAt: string;
  status: "pending" | "accepted" | "rejected";
  resolvedAt?: string;
};

export type SupervisorSalesState = {
  assignments: Partial<Record<SalesSeller, string>>;
  transferRequests: SupervisorTransferRequest[];
};

function isSalesSeller(value: unknown): value is SalesSeller {
  return salesSellers.some((seller) => seller === value);
}

function isTransferStatus(value: unknown): value is SupervisorTransferRequest["status"] {
  return value === "pending" || value === "accepted" || value === "rejected";
}

export function createEmptySupervisorSalesState(): SupervisorSalesState {
  return { assignments: {}, transferRequests: [] };
}

export function parseSupervisorSalesState(value: unknown): SupervisorSalesState {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("El formato de equipos de supervisión no es válido.");
  }

  const parsed = value as Record<string, unknown>;
  const rawAssignments = parsed.assignments;
  const rawRequests = parsed.transferRequests;
  if (!rawAssignments || typeof rawAssignments !== "object" || Array.isArray(rawAssignments) || !Array.isArray(rawRequests)) {
    throw new Error("El formato de equipos de supervisión no es válido.");
  }

  const assignments: SupervisorSalesState["assignments"] = {};
  for (const [seller, supervisor] of Object.entries(rawAssignments)) {
    if (!isSalesSeller(seller) || typeof supervisor !== "string" || !supervisor) {
      throw new Error("La asignación de vendedores guardada no es válida.");
    }
    assignments[seller] = supervisor;
  }

  const requestIds = new Set<string>();
  const pendingSellers = new Set<string>();
  const transferRequests = rawRequests.map((rawRequest) => {
    if (!rawRequest || typeof rawRequest !== "object" || Array.isArray(rawRequest)) {
      throw new Error("Una solicitud de traslado guardada no es válida.");
    }

    const request = rawRequest as Record<string, unknown>;
    if (
      typeof request.id !== "string"
      || !request.id
      || requestIds.has(request.id)
      || !isSalesSeller(request.seller)
      || typeof request.fromSupervisor !== "string"
      || !request.fromSupervisor
      || typeof request.toSupervisor !== "string"
      || !request.toSupervisor
      || request.fromSupervisor === request.toSupervisor
      || typeof request.createdAt !== "string"
      || !isTransferStatus(request.status)
      || (request.resolvedAt !== undefined && typeof request.resolvedAt !== "string")
    ) {
      throw new Error("Una solicitud de traslado guardada no es válida.");
    }

    requestIds.add(request.id);
    if (request.status === "pending") {
      if (pendingSellers.has(request.seller)) {
        throw new Error("Hay más de una solicitud de traslado pendiente para un vendedor.");
      }
      pendingSellers.add(request.seller);
    }

    return {
      id: request.id,
      seller: request.seller,
      fromSupervisor: request.fromSupervisor,
      toSupervisor: request.toSupervisor,
      createdAt: request.createdAt,
      status: request.status,
      ...(request.resolvedAt ? { resolvedAt: request.resolvedAt } : {}),
    };
  });

  return { assignments, transferRequests };
}
