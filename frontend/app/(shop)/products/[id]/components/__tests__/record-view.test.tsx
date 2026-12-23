import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { RecordView } from "../record-view";

const useSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));
const recordProductViewMock = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/recommendations-client", () => ({
  recordProductView: (...args: unknown[]) => recordProductViewMock(...args),
}));

describe("RecordView", () => {
  it("llama recordProductView al montar, con el actor invitado si no hay sesión", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(<RecordView productId="p1" />);
    expect(recordProductViewMock).toHaveBeenCalledWith({}, "p1");
  });

  it("usa el accessToken cuando hay sesión autenticada", () => {
    useSessionMock.mockReturnValue({
      data: { accessToken: "tok" },
      status: "authenticated",
    });
    render(<RecordView productId="p1" />);
    expect(recordProductViewMock).toHaveBeenCalledWith({ accessToken: "tok" }, "p1");
  });

  it("no renderiza nada visible (componente puramente de side-effect)", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    const { container } = render(<RecordView productId="p1" />);
    expect(container).toBeEmptyDOMElement();
  });
});
