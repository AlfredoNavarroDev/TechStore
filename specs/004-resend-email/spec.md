# Feature Specification: Transactional Email (Resend)

**Feature Branch**: `worktree-resend-email` (merged via PR #5)

**Created**: 2026-12-24

**Status**: Implemented (retroactive spec — written after shipping, to document what was built)

**Input**: Retroactive spec. Source feature already merged to `main`; documented here from the shipped code and from `docs/superpowers/specs/2026-12-23-resend-email-design.md` / `docs/superpowers/plans/2026-12-23-resend-email.md`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Customer forgot their password and needs to reset it (Priority: P1)

A customer who can't remember their password can request a reset link by email and set a new password, without needing an admin or support to intervene.

**Why this priority**: The only one of the four triggers that is a brand-new capability (not just a notification for something that already worked) — without it, a locked-out customer has no self-service path back into their account.

**Independent Test**: Request a password reset for a known email, receive the reset email, follow the link, set a new password, and confirm login works with the new password (and old sessions are logged out).

**Acceptance Scenarios**:

1. **Given** a registered customer who forgot their password, **When** they request a reset for their email address, **Then** they receive an email with a reset link, and the response to the request looks identical regardless of whether that email exists (no indication of which accounts exist).
2. **Given** a valid, unused, not-yet-expired reset link, **When** the customer submits a new password through it, **Then** their password is updated and all of their existing sessions (refresh tokens) are invalidated, forcing re-login everywhere.
3. **Given** a reset link that has expired, was already used, or doesn't match any request, **When** the customer tries to use it, **Then** the password reset is rejected.

---

### User Story 2 - Customer gets confirmation that their order went through (Priority: P2)

Right after paying, a customer receives an email confirming the order so they have a record outside the app and reassurance the purchase succeeded.

**Why this priority**: High-frequency trigger (every paid order) with clear customer-trust value, and does not depend on the password-reset capability.

**Independent Test**: Complete a checkout and confirm an order-confirmation email arrives shortly after payment is confirmed.

**Acceptance Scenarios**:

1. **Given** a Stripe checkout session that gets confirmed, **When** the payment confirmation completes, **Then** the customer receives an order confirmation email, and a failure to send that email never blocks or reverses the already-confirmed order.

---

### User Story 3 - Customer is notified when their delivery is on its way or arrives (Priority: P3)

A customer with a delivery order gets emailed when the order goes out for delivery and again when it's marked delivered, so they don't have to keep checking the app.

**Why this priority**: Useful status visibility, but lower urgency than payment confirmation or account recovery, and only applies to delivery (not pickup) orders.

**Independent Test**: Move a delivery order through `OUT_FOR_DELIVERY` and then `DELIVERED` and confirm one email arrives at each transition.

**Acceptance Scenarios**:

1. **Given** an order fulfilled by delivery, **When** an admin/driver marks it `OUT_FOR_DELIVERY`, **Then** the customer receives an email saying it's on the way.
2. **Given** that same order, **When** it is marked `DELIVERED`, **Then** the customer receives a second email confirming delivery.
3. **Given** an order fulfilled by in-store pickup, **When** its status changes, **Then** no delivery-status email is sent for it (pickup orders never reach those statuses).

---

### User Story 4 - New customer gets a welcome email (Priority: P4)

A customer who just created an account receives a welcome email, once, to confirm the account exists and start the relationship.

**Why this priority**: Lowest business impact of the four — a nice-to-have first impression rather than something customers rely on to complete a task.

**Independent Test**: Register a new account (both via the registration form and via first-time Google sign-in) and confirm exactly one welcome email arrives; logging in again afterward sends nothing further.

**Acceptance Scenarios**:

1. **Given** a brand-new account created through registration or first-time Google sign-in, **When** the account is created, **Then** the customer receives one welcome email.
2. **Given** an existing customer, **When** they log in again later, **Then** no additional welcome email is sent.

---

### Edge Cases

- The email provider is slow, erroring, or unreachable → the triggering action (payment confirmation, order status update, registration, password reset request) MUST still succeed; the email failure is only logged, never surfaced as a failure of that action.
- A password-reset is requested for an email that doesn't exist in the system → the request still returns the same response as a real account, so the feature can't be used to discover which emails are registered.
- A password-reset link is reused after already being consumed once → rejected, same as an expired one.
- In the development environment, the sending domain isn't verified → email only actually delivers to the developer/account-owner's own address; this is a known, accepted limitation of the current setup, not a defect.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST let a customer request a password-reset email by submitting their email address, and MUST respond the same way whether or not that email belongs to an existing account.
- **FR-002**: System MUST let a customer set a new password using a valid, unexpired, unused reset link, and MUST reject the attempt if the link is invalid, expired, or already used.
- **FR-003**: Completing a password reset MUST invalidate all of that customer's existing login sessions, requiring them to sign in again everywhere.
- **FR-004**: System MUST send an order confirmation email to the customer once their payment is confirmed.
- **FR-005**: System MUST send a delivery-status email to the customer when a delivery-fulfilled order is marked "out for delivery," and another when it is marked "delivered." Pickup orders MUST NOT trigger these emails.
- **FR-006**: System MUST send a one-time welcome email when a new customer account is created (via registration form or first-time Google sign-in), and MUST NOT send it again on subsequent logins.
- **FR-007**: A failure to send any of the four emails MUST NOT cause the triggering action (payment confirmation, status update, registration, password-reset request) to fail or roll back.
- **FR-008**: Every email sent MUST carry the store's brand mark and be legible in mainstream email clients (no content that depends on external images or fonts loading).

### Key Entities

- **Password reset request**: a time-limited, single-use token tied to one customer account, created when a reset is requested and consumed when the new password is submitted.
- **Transactional email**: one of four kinds (order confirmation, delivery status, password reset, welcome), each tied to a specific triggering event and sent to the customer's account email.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A customer who forgets their password can regain access to their account entirely by themselves, with no support/admin intervention required.
- **SC-002**: 100% of confirmed payments result in an attempted order-confirmation email send, and a failed send never reverses or blocks the order.
- **SC-003**: A delivery customer receives exactly two status emails per order (out-for-delivery, delivered); a pickup customer receives zero.
- **SC-004**: A new account triggers exactly one welcome email, never more than one regardless of how many times the customer subsequently logs in.
- **SC-005**: No email-sending failure, of any of the four kinds, ever appears to the customer as a failed checkout, failed status update, or failed registration.

## Assumptions

- Transactional email only — marketing/newsletter email is explicitly out of scope.
- Email delivery is treated as a best-effort notification, not a record of truth: unlike the audit log, a lost email is an acceptable, low-stakes loss (the customer can always see current order/account state in-app), so no retry/outbox durability is required.
- Automating sending-domain verification with the email provider is out of scope; using a non-production-verified default sender in development is an accepted limitation until a real domain is verified manually.
- Password-reset links are valid for a short, fixed window (not indefinitely) after being requested.
