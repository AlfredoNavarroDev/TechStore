# Feature Specification: Customer Phone & Store Branding

**Feature Branch**: `feat/phone-and-brand` (merged via PR #4)

**Created**: 2026-12-24

**Status**: Implemented (retroactive spec — written after shipping, to document what was built)

**Input**: Retroactive spec. Source feature already merged to `main`; documented here from the shipped code (`RegisterDto.phone`, `UserPhone` migration, `OrdersService.toView` → `customerPhone`, and the Cajito mascot branding commit).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Delivery driver can contact the customer (Priority: P1)

A delivery driver assigned to an order needs a way to reach the customer directly (e.g. can't find the address, needs to coordinate drop-off), which wasn't possible before because the store never collected a phone number.

**Why this priority**: Directly unblocks the delivery flow — without a contact number, a driver with a delivery problem has no way to resolve it.

**Independent Test**: Register a new account, place an order, assign it for delivery, and confirm the delivery/admin order view shows the customer's phone number.

**Acceptance Scenarios**:

1. **Given** a new customer registering an account, **When** they submit the registration form without a phone number, **Then** registration is rejected with a clear "el teléfono es obligatorio" message.
2. **Given** a registered customer with a phone number on file, **When** a delivery driver or admin opens one of that customer's orders, **Then** the customer's phone number is visible on that order.

---

### User Story 2 - Store has a consistent, recognizable brand mark (Priority: P2)

A visitor should see the same store mascot/mark consistently across the browser tab icon, site header/footer, and empty states (empty cart, empty orders, 404 page), instead of a generic or missing icon.

**Why this priority**: Visual polish and brand consistency — valuable, but doesn't block any transaction the way the phone requirement does.

**Independent Test**: Load the site and confirm the same mascot mark appears as the favicon, in the header/footer, and on at least one empty state (empty cart, empty orders, or not-found page).

**Acceptance Scenarios**:

1. **Given** any page of the site, **When** the browser tab is viewed, **Then** the tab icon is the store's mascot mark (not a generic/default icon).
2. **Given** a page with no content to show (empty cart, empty order list, or an unmatched route), **When** the visitor lands there, **Then** the mascot mark is shown as part of that empty/not-found state instead of a bare text message.

---

### Edge Cases

- An existing account created before the phone requirement existed has no phone on file → order views showing `customerPhone` must handle a missing phone gracefully (shown as absent, not as an error) rather than assuming every user has one.
- A customer registers via Google sign-in (no registration form submitted) → phone collection for that path is not covered by this feature (known gap, not required for v1).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST require a phone number when a customer registers a new account via the registration form; registration MUST be rejected if it's missing.
- **FR-002**: System MUST store the customer's phone number as part of their account.
- **FR-003**: System MUST expose the order's customer phone number on order views used by admins/delivery staff, so a driver can contact the customer.
- **FR-004**: System MUST display a single consistent mascot brand mark as the site's favicon.
- **FR-005**: System MUST display the mascot brand mark in the site header and footer.
- **FR-006**: System MUST display the mascot brand mark as part of empty-state screens (at minimum: empty cart, empty order history, and the not-found/404 page).

### Key Entities

- **Customer phone number**: a contact number attached to a user account, collected at registration, surfaced on that customer's orders for delivery contact purposes.
- **Brand mark (mascot)**: a single visual identity element ("Cajito") reused across the favicon, header/footer logo placement, and empty-state illustrations.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of new account registrations include a phone number — none can complete without one.
- **SC-002**: A delivery driver can find the customer's phone number on any assigned order without leaving the order view.
- **SC-003**: The same brand mark is visually identifiable across the browser tab, header/footer, and empty states — a visitor recognizes it as the same mark in every placement.

## Assumptions

- Accounts created via Google sign-in and accounts created before this feature shipped may legitimately have no phone on file; this is treated as an acceptable gap, not a data-migration requirement.
- No phone number validation/format enforcement (e.g. country code, SMS verification) is required for v1 — any non-empty value is accepted.
- The mascot mark is a static visual asset; no theming/customization of the brand mark itself is in scope.
