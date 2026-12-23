import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  getRelatedProducts,
  getForYouProducts,
  getCartSuggestions,
  recordProductView,
} from "../recommendations-client";
import type { Product } from "../api-client";

const sampleProduct: Product = {
  id: "p1",
  name: "Mouse",
  description: null,
  brand: null,
  category: { id: "c1", name: "Periféricos", slug: "perifericos" },
  images: [],
  variants: [],
};

describe("recommendations-client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("getRelatedProducts hace GET /recommendations/related/:id y parsea la lista", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([sampleProduct]),
    }) as unknown as typeof fetch;

    const result = await getRelatedProducts("p1", 8);

    expect(result).toEqual([sampleProduct]);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/recommendations/related/p1?limit=8"),
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("getRelatedProducts retorna [] si la respuesta no es ok (nunca rompe la sección)", async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 }) as unknown as typeof fetch;
    expect(await getRelatedProducts("p1")).toEqual([]);
  });

  it("getRelatedProducts retorna [] si fetch rechaza (conexión caída, nunca rompe la sección)", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("connection refused"));
    expect(await getRelatedProducts("p1")).toEqual([]);
  });

  it("getForYouProducts manda el header de invitado cuando el actor no está logueado", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    }) as unknown as typeof fetch;

    await getForYouProducts({ guestCartId: "g1" }, 12);

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/recommendations/for-you?limit=12"),
      expect.objectContaining({
        headers: expect.objectContaining({ "x-guest-cart-id": "g1" }),
      }),
    );
  });

  it("getForYouProducts retorna [] si fetch rechaza (conexión caída, nunca rompe la sección)", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("connection refused"));
    expect(await getForYouProducts({ guestCartId: "g1" })).toEqual([]);
  });

  it("getCartSuggestions hace GET /cart/suggestions", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    }) as unknown as typeof fetch;

    await getCartSuggestions({ accessToken: "tok" });

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/cart/suggestions"),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer tok" }),
      }),
    );
  });

  it("getCartSuggestions retorna [] si fetch rechaza (conexión caída, nunca rompe la sección)", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("connection refused"));
    expect(await getCartSuggestions({ accessToken: "tok" })).toEqual([]);
  });

  it("recordProductView hace POST /recommendations/view y traga errores de red sin lanzar", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("network down"));
    await expect(recordProductView({}, "p1")).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/recommendations/view"),
      expect.objectContaining({ method: "POST" }),
    );
  });
});
