# `packages`, `invoices` and `membership` modules (member-service)

> **As built:** not a separate service. Packages, invoices, payment proofs and membership periods live in the member-service modules `packages` (`paket`, `harga_paket`), `invoices` (`tagihan`, `bukti_pembayaran`; `status_tagihan`, `status_bukti`) and `membership` (`periode_membership`, active by its `mulai`–`berakhir` dates, no status column). A Hub Admin verifies payment proofs; no route grants `FINANCE` yet. Verifying a proof marks the invoice `LUNAS` and creates the membership period and the `paspor_sehat` in one transaction. Routes and columns: [member-service](../services/member-service.md); flow: [golden-path D](../golden-path.md#d-package--invoice--payment--membership-flow-04). The rest of this document is the target design. It stays in these three member-service modules ([ADR-002](../README.md#adr-002-two-services-notification-is-the-only-planned-split)); entity names are design names.

|                     |                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| **Bounded context** | Membership & dues (Membership & Iuran)                                                                        |
| **Location**        | `services/member-service/src/modules/{packages,invoices,membership}`                                          |
| **Database**        | `member_db`                                                                                                   |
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

### Activation gate (evaluated when a payment is verified, a screening is decided, or on manual retry)

1. `profil_member.status = TERVERIFIKASI`
2. Invoice for the period is `PAID`. **Pending ≠ paid.**
3. Clinical policy check against the latest `screening` decision (**to be confirmed by PO**). Proposed default:
   - `HIJAU` → allowed
   - `KUNING` → allowed; restrictions flow downstream
   - `MERAH` → **blocked**; needs a new doctor decision
   - `PENDING` → blocked
4. No overlapping ACTIVE period.

All gates are read in the same transaction as the activation. If any gate fails, the period stays `PENDING_ACTIVATION` and the API returns the list of unmet gates, which the app shows in the action center.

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

## Module boundaries

- **Reads** `registration` (`profil_member`) and `screening` (latest decision) for the activation gate.
- **Read by** `passport`, `program` and `community`, which check for an active period directly.
- **Notifies** through `notify()`: invoice issued or overdue, payment to verify (hub staff), payment approved or rejected, membership active.

## Business rules & invariants

- Only `FINANCE` can verify or reject payments. A finance user cannot verify a payment they submitted themselves (segregation of duties).
- Money is stored as **integer IDR**. No floats.
- Payment status and membership status are separate fields and separate state machines (PO W3 test).
- Any invoice/payment change writes to `finance_log` and `log_audit`.
- Jobs (Cloud Scheduler → member-service `/internal/jobs/*`, daily 00:05 WIB): mark overdue invoices, expire periods, send renewal reminders through `notify()`.

## Dependencies

- Storage: `membership/{hubId}/{memberId}/proofs/…`

## Gate (W3/W4)

The chain from screening to membership status to manual payment can be traced. Finance verifies transactions. Change history is shown. Membership + manual dues + access are working.

## Open questions

- Package catalogue, pricing, discounts, and payment tolerance (under/over-payment).
- Activation policy for KUNING/MERAH (see gate step 3).
- Is an invoice generated as a PDF document, or just an in-app record?
- Renewal rules and grace period.
