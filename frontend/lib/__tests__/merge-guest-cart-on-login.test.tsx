import { describe, expect, it, vi, beforeEach } from "vitest";

const getSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  getSession: (...args: unknown[]) => getSessionMock(...args),
}));

const mergeGuestCartMock = vi.fn();
vi.mock("@/lib/cart-client", () => ({
  mergeGuestCart: (...args: unknown[]) => mergeGuestCartMock(...args),
}));

const getGuestCartIdMock = vi.fn();
const clearGuestCartIdMock = vi.fn();
vi.mock("@/lib/guest-cart", () => ({
  getGuestCartId: () => getGuestCartIdMock(),
  clearGuestCartId: () => clearGuestCartIdMock(),
}));

import { mergeGuestCartOnLogin } from "../merge-guest-cart-on-login";

describe("mergeGuestCartOnLogin", () => {
  beforeEach(() => {
    getGuestCartIdMock.mockReset();
    getSessionMock.mockReset();
    mergeGuestCartMock.mockReset();
    clearGuestCartIdMock.mockReset();
  });

  it("does nothing if there is no stored guest cart id", async () => {
    getGuestCartIdMock.mockReturnValue(undefined);

    await mergeGuestCartOnLogin();

    expect(getSessionMock).not.toHaveBeenCalled();
    expect(mergeGuestCartMock).not.toHaveBeenCalled();
  });

  it("merges the guest cart into the authenticated cart and clears the stored id", async () => {
    getGuestCartIdMock.mockReturnValue("guest-123");
    getSessionMock.mockResolvedValue({ accessToken: "tok" });
    mergeGuestCartMock.mockResolvedValue({ id: "cart-1", guest: false, items: [] });

    await mergeGuestCartOnLogin();

    expect(mergeGuestCartMock).toHaveBeenCalledWith("tok", "guest-123");
    expect(clearGuestCartIdMock).toHaveBeenCalled();
  });

  it("does not clear the stored id if there is no session (never blocks login)", async () => {
    getGuestCartIdMock.mockReturnValue("guest-123");
    getSessionMock.mockResolvedValue(null);

    await mergeGuestCartOnLogin();

    expect(mergeGuestCartMock).not.toHaveBeenCalled();
    expect(clearGuestCartIdMock).not.toHaveBeenCalled();
  });

  it("swallows merge errors instead of throwing (best-effort, never blocks login)", async () => {
    getGuestCartIdMock.mockReturnValue("guest-123");
    getSessionMock.mockResolvedValue({ accessToken: "tok" });
    mergeGuestCartMock.mockRejectedValue(new Error("network down"));

    await expect(mergeGuestCartOnLogin()).resolves.toBeUndefined();
    expect(clearGuestCartIdMock).not.toHaveBeenCalled();
  });
});
