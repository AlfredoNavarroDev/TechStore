# Feature Specification: Product Recommendations

**Feature Branch**: `worktree-product-recommendations` (merged via PR #3)

**Created**: 2026-12-24

**Status**: Implemented (retroactive spec — written after shipping, to document what was built)

**Input**: Retroactive spec. Source feature already merged to `main`; documented here from the shipped code and from `docs/superpowers/specs/2026-12-22-product-recommendations-design.md` / `docs/superpowers/plans/2026-12-22-product-recommendations.md`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Related products on a product page (Priority: P1)

A shopper viewing a product sees a list of other products frequently bought or added to cart together with it, so they can discover complementary items without searching.

**Why this priority**: Core discovery surface — the most direct, highest-intent recommendation placement (shopper is already looking at a related product).

**Independent Test**: Open any product detail page and confirm a non-empty "Relacionados" list renders, even for a product with no purchase history yet (falls back to same-category items).

**Acceptance Scenarios**:

1. **Given** a product that has been bought alongside other products before, **When** a shopper opens its detail page, **Then** those other products appear in the "Relacionados" list, ranked by strength of association.
2. **Given** a product with no purchase/cart-pairing history, **When** a shopper opens its detail page, **Then** the list is filled with other products from the same category instead of appearing empty.

---

### User Story 2 - Personalized recommendations on the home page (Priority: P2)

A visitor (guest or logged-in) sees a "Recomendado para ti" section on the home page reflecting their own recent browsing, cart, and purchase activity.

**Why this priority**: Highest-visibility surface (home page), drives return engagement, but depends on User Story 1's underlying signal data to be useful.

**Independent Test**: Browse a few products as a guest, then load the home page and confirm the section reflects categories/brands related to what was just viewed.

**Acceptance Scenarios**:

1. **Given** a visitor who has viewed, added to cart, or purchased products before, **When** they load the home page, **Then** the "Recomendado para ti" section shows products related to that activity, excluding items they already purchased.
2. **Given** a brand-new visitor with no activity at all, **When** they load the home page, **Then** the section shows the store's most popular products instead of being empty.

---

### User Story 3 - "You might also like" in the cart (Priority: P3)

A shopper with items in their cart sees additional suggestions related to what's already in the cart, to encourage adding complementary products before checkout.

**Why this priority**: Incremental upsell on an existing flow; valuable but lower-traffic surface than the home page or product pages.

**Independent Test**: Add a product to the cart and confirm the cart page's suggestions section shows items related to the cart's contents, excluding items already in the cart.

**Acceptance Scenarios**:

1. **Given** one or more items in the cart, **When** the shopper views the cart, **Then** the suggestions section shows products related to those items, never repeating something already in the cart.

---

### User Story 4 - Related products on the order confirmation page (Priority: P4)

After completing a purchase, the shopper sees a related-products list based on what they just bought, encouraging a follow-up purchase.

**Why this priority**: Reuses the same underlying capability as User Story 1 against a different trigger (just-purchased items instead of just-viewed item); lowest priority because it's the smallest incremental surface.

**Independent Test**: Complete a checkout and confirm the confirmation page shows related products for the item(s) just bought.

**Acceptance Scenarios**:

1. **Given** a just-completed order, **When** the shopper reaches the confirmation page, **Then** related products for the purchased item(s) are shown, using the same relatedness logic as the product page.

---

### Edge Cases

- A product that has never been purchased or cart-paired with anything else → filled from its own category instead of showing an empty section.
- A brand-new guest or user with zero browsing/cart/purchase history → every personalized surface falls back to store-wide popularity rather than rendering empty.
- The underlying recommendation data store is temporarily unavailable → every surface still renders, falling back to category- or popularity-based results; the page must never error or hide the section because of this.
- A guest later logs into an account → guest and account browsing/purchase history are tracked under separate identities; there is no merge of recommendation history on login (known limitation, not required for v1).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST show a "related products" list on every product detail page, based on what other customers purchased or added to cart alongside that product.
- **FR-002**: System MUST show a personalized "Recomendado para ti" list on the home page, for both guest and logged-in visitors, based on that visitor's own recent browsing, cart, and purchase activity.
- **FR-003**: System MUST show a "you might also like" suggestions list on the cart page, based on the products currently in the visitor's cart.
- **FR-004**: System MUST show a related-products list on the order confirmation page, based on the item(s) the shopper just purchased.
- **FR-005**: Recommendations MUST work for guest visitors, not only authenticated users, using the same guest identity already used for the guest cart.
- **FR-006**: When a visitor or product has no relevant history to personalize from, the system MUST fall back to store-wide popularity or same-category items rather than showing an empty section.
- **FR-007**: Every recommendation surface MUST keep rendering (via fallback) even if the underlying recommendation data becomes temporarily unavailable — a recommendations outage must never block viewing a product, using the cart, or completing checkout.
- **FR-008**: System MUST record three signals that influence future recommendations: viewing a product, adding a product to the cart, and completing a purchase.
- **FR-009**: A completed purchase's contribution to "related products" MUST be stronger than a cart-add's contribution (a confirmed purchase is a stronger signal of real association than an abandoned cart-add).

### Key Entities

- **Related-items association**: a weighted link between two products, strengthened each time they are purchased together or added to cart together; used to answer "what goes with this product."
- **Visitor recent activity**: a short, per-visitor (guest or account) history of recently viewed/added/purchased products, used to personalize the home page.
- **Store-wide popularity ranking**: a global ranking of products by purchase volume, used as the fallback when there's no personal or pairing history to use.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of product detail pages show a non-empty related-products section, regardless of that product's purchase history.
- **SC-002**: A first-time guest with zero prior activity still sees a non-empty "Recomendado para ti" section on the home page.
- **SC-003**: A purchase made in one session is reflected in that product's "related products" the next time anyone views it, with no noticeable delay (no overnight/batch lag).
- **SC-004**: A full outage of the recommendation data store does not empty or error any of the 4 surfaces (product page, home, cart, confirmation) — they degrade to fallback content instead.

## Assumptions

- Catalog size and traffic are currently small enough that simple rule-and-counter-based recommendations are an adequate substitute for ML/embeddings; this is an explicit choice to revisit only if the catalog grows substantially.
- Showing the visitor *why* something was recommended, and an admin panel to manually curate recommendations, are explicitly out of scope for this version.
- The underlying recommendation counters are not treated as critical business records — losing them (e.g., a cache reset) is acceptable, since they rebuild naturally from new traffic, unlike order/payment data.
