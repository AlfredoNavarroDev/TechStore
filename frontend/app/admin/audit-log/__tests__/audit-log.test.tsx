import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AuditLogPage from "../page";

// T076 — panel admin de audit log: acceso denegado sin rol ADMIN, estado
// vacío y listado con diff expandible. Mock del endpoint GET /audit-log
// (shape `{ items, total }` verificado contra
// backend/src/audit/audit.controller.ts).
const { useSessionMock } = vi.hoisted(() => ({ useSessionMock: vi.fn() }));
vi.mock("next-auth/react", () => ({
  useSession: useSessionMock,
}));

const { getAuditLogMock } = vi.hoisted(() => ({ getAuditLogMock: vi.fn() }));
vi.mock("@/lib/api-client", () => ({
  getAuditLog: getAuditLogMock,
}));

describe("AuditLogPage", () => {
  it("muestra acceso denegado si el usuario autenticado no es ADMIN", () => {
    useSessionMock.mockReturnValue({
      data: {
        accessToken: "test-token",
        role: "USER",
        user: { id: "u1", name: "Test User", email: "test@example.com" },
        expires: "2099-01-01T00:00:00.000Z",
      },
      status: "authenticated",
    });

    render(<AuditLogPage />);

    expect(screen.getByText(/Acceso denegado/i)).toBeInTheDocument();
    expect(getAuditLogMock).not.toHaveBeenCalled();
  });

  it("muestra un estado vacío cuando no hay registros", async () => {
    useSessionMock.mockReturnValue({
      data: {
        accessToken: "test-token",
        role: "ADMIN",
        user: { id: "u1", name: "Admin User", email: "admin@example.com" },
        expires: "2099-01-01T00:00:00.000Z",
      },
      status: "authenticated",
    });
    getAuditLogMock.mockResolvedValue({ items: [], total: 0 });

    render(<AuditLogPage />);

    expect(await screen.findByTestId("audit-log-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("audit-log-row")).not.toBeInTheDocument();
  });

  it("lista los registros con su diff", async () => {
    useSessionMock.mockReturnValue({
      data: {
        accessToken: "test-token",
        role: "ADMIN",
        user: { id: "u1", name: "Admin User", email: "admin@example.com" },
        expires: "2099-01-01T00:00:00.000Z",
      },
      status: "authenticated",
    });
    getAuditLogMock.mockResolvedValue({
      items: [
        {
          id: "aaaaaaaa-1111-2222-3333-444444444444",
          actorUserId: "bbbbbbbb-1111-2222-3333-444444444444",
          entityType: "Order",
          entityId: "cccccccc-1111-2222-3333-444444444444",
          operation: "UPDATE",
          metadata: { status: { from: "PAID", to: "PREPARING" } },
          createdAt: "2026-08-01T00:00:00.000Z",
        },
      ],
      total: 1,
    });

    render(<AuditLogPage />);

    expect(await screen.findByTestId("audit-log-row")).toBeInTheDocument();
    expect(screen.getByText("Order")).toBeInTheDocument();
    expect(screen.getByText(/1 registro/)).toBeInTheDocument();
  });
});
