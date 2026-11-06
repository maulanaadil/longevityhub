# membership-service

> **As built:** not a separate service. Packages, invoices, payment proofs and membership periods live in the member-service modules `packages` (`paket`, `harga_paket`), `invoices` (`tagihan`, `bukti_pembayaran`; `status_tagihan`, `status_bukti`) and `membership` (`periode_membership`, active by its `mulai`–`berakhir` dates, no status column). A Hub Admin verifies payment proofs; no route grants `FINANCE` yet. Verifying a proof marks the invoice `LUNAS` and creates the membership period and the `paspor_sehat` in one transaction. Routes and columns: [member-service](./member-service.md); flow: [golden-path D](../golden-path.md#d-package--invoice--payment--membership-flow-04). The rest of this document is the target design for when membership becomes its own service.

|                     |                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| **Bounded context** | Membership & dues (Membership & Iuran)                                                                        |
| **Location**        | `services/membership-service`                                                                                 |
| **Database**        | `membership_db`                                                                                               |
| **Owned status**    | **membership_status** and, separately, **invoice/payment status**                                             |
| **Flow / SRS**      | 04 Member/Membership · **M2**                                                                                 |
| **Build weeks**     | W2 (packages, hub relation), W3 (invoice, manual payment, Finance verification), W4 (activation gate, access) |

## Purpose

Defines what a member buys (package, hub, period), bills it, records **manual** payments (bank transfer proof), and lets **Finance** verify them. Membership is activated only when every activation gate passes.

## Owned entities

| Entity              | Key fields                                                                                                                                       | Constraints                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| `package`           | id, code, name, durationMonths, price (IDR, integer), includesProgram (bool), active, hubIds[]                                                   | unique(code)                              |
| `member_hub`        | id, memberId, hubId, isHome, from, to                                                                                                            | one home hub per member at a time         |
| `membership_period` | id, memberId, hubId, packageId, status, startDate, endDate, activatedAt, activatedBy, version                                                    | no overlapping ACTIVE periods per member  |
| `invoice`           | id, invoiceNumber, memberId, periodId, amount, discount, total, dueDate, status, issuedBy                                                        | unique(invoiceNumber) `INV-{YYYY}-{SEQ5}` |
| `payment`           | id, invoiceId, amount, method (BANK_TRANSFER, CASH, OTHER), paidAt, proofObjectKey, submittedBy, status, verifiedBy, verifiedAt, rejectionReason |                                           |
| `finance_log`       | id, paymentId, action, byUserId, at, note                                                                                                        | append-only                               |
| `member_projection` | memberId, hubId, registrationStatus, clinicalStatus, clinicalVersion, hasRestrictions                                                            | from member/screening events              |

## State machines

```mermaid
stateDiagram-v2
  direction LR
  [*] --> ISSUED
  ISSUED --> PARTIALLY_PAID: verified payment < total
  ISSUED --> PAID: verified payments ≥ total
  PARTIALLY_PAID --> PAID
  ISSUED --> OVERDUE: dueDate passed (job)
  OVERDUE --> PAID
  ISSUED --> VOID
```

```mermaid
stateDiagram-v2
  direction LR
  [*] --> SUBMITTED: member/admin uploads proof
  SUBMITTED --> VERIFIED: FINANCE approves
  SUBMITTED --> REJECTED: FINANCE rejects (reason)
```

```mermaid
stateDiagram-v2
  [*] --> PENDING_ACTIVATION: period created + invoice issued
  PENDING_ACTIVATION --> ACTIVE: all gates pass
  ACTIVE --> SUSPENDED: admin (reason) / clinical policy
  SUSPENDED --> ACTIVE
  ACTIVE --> EXPIRED: endDate passed (job)
  PENDING_ACTIVATION --> CANCELLED
  ACTIVE --> CANCELLED
```

### Activation gate (evaluated on `payment.verified`, `screening.decided`, or manual retry)

1. `registrationStatus = VERIFIED` (projection)
2. Invoice for the period is `PAID`. **Pending ≠ paid.**
3. Clinical policy check against the projection (**to be confirmed by PO**). Proposed default:
   - `HIJAU` → allowed
   - `KUNING` → allowed; restrictions flow downstream
   - `MERAH` → **blocked**; needs a new doctor decision
   - `PENDING` → blocked
4. No overlapping ACTIVE period.

If any gate fails, the period stays `PENDING_ACTIVATION` and the API returns the list of unmet gates, which the app shows in the action center.

## API

| Method     | Path                                                | Roles                             | Notes                                                              |
| ---------- | --------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------ |
| GET        | `/v1/packages`                                      | any                               |                                                                    |
| POST/PATCH | `/v1/packages`                                      | SUPER_ADMIN_IT                    |                                                                    |
| POST       | `/v1/memberships`                                   | ADMIN_CRM                         | key; create period + issue invoice                                 |
| GET        | `/v1/memberships?memberId=`                         | staff, MEMBER (self)              | includes `gates[]`                                                 |
| POST       | `/v1/memberships/:id/activate`                      | ADMIN_CRM                         | re-evaluates gates (idempotent)                                    |
| POST       | `/v1/memberships/:id/suspend` / `resume` / `cancel` | ADMIN_CRM                         | reason required                                                    |
| GET        | `/v1/invoices`                                      | FINANCE, ADMIN_CRM, MEMBER (self) |                                                                    |
| POST       | `/v1/invoices/:id/void`                             | FINANCE                           | reason                                                             |
| POST       | `/v1/invoices/:id/payments`                         | MEMBER (self), ADMIN_CRM          | key; proof upload URL returned                                     |
| GET        | `/v1/payments?status=SUBMITTED`                     | FINANCE                           | verification queue                                                 |
| POST       | `/v1/payments/:id/verify`                           | **FINANCE**                       | key; body `{ result, reason? }`, result = `APPROVED` or `REJECTED` |
| GET        | `/internal/members/:id/membership-status`           | internal                          | for passport/program gates                                         |

## Events

**Publishes:** `invoice.issued.v1`, `invoice.overdue.v1`, `payment.submitted.v1`, `payment.verified.v1`, `membership.activated.v1`, `membership.suspended.v1`, `membership.expired.v1`, `membership.cancelled.v1`, `audit.recorded.v1`
**Consumes:** `member.verified.v1`, `screening.decided.v1` (projection + re-check gates)

## Business rules & invariants

- Only `FINANCE` can verify or reject payments. A finance user cannot verify a payment they submitted themselves (segregation of duties).
- Money is stored as **integer IDR**. No floats.
- Payment status and membership status are separate fields and separate state machines (PO W3 test).
- Any invoice/payment change writes to `finance_log` and emits an audit record.
- Jobs (Cloud Scheduler, daily 00:05 WIB): mark overdue invoices, expire periods, send renewal reminders (via events).

## Dependencies

- Sync: none on the write path (works from projections).
- Storage: `membership/{hubId}/{memberId}/proofs/…`

## Gate (W3/W4)

The chain from screening to membership status to manual payment can be traced. Finance verifies transactions. Change history is shown. Membership + manual dues + access are working.

## Open questions

- Package catalogue, pricing, discounts, and payment tolerance (under/over-payment).
- Activation policy for KUNING/MERAH (see gate step 3).
- Is an invoice generated as a PDF document, or just an in-app record?
- Renewal rules and grace period.
