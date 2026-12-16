# Polar webhook fixtures (API version 2026-10)

Complete webhook bodies: `{ type, timestamp, api_version, data }`.

## Where they come from (be honest about this)

**Built from Polar's OpenAPI docs for 2026-10, NOT captured from real deliveries.** Every field Polar's schema
marks as required is present, with the right type and shape (UUID ids, 6-digit timestamps, nested
customer / product / subscription / discount, tax on top of the net amount). The VALUES (ids, names, emails,
amounts) are invented. `tests/unit/polar.contract.test.ts` checks every fixture against the schema lists in
`tests/helpers/polar/schema.ts`.

| Fixture                                                      | Notes                                                             |
| ------------------------------------------------------------ | ----------------------------------------------------------------- |
| `order.paid.one-time`                                        | $100 net + 8% tax = $108 total. Base for `buildOrder()`.          |
| `order.paid.subscription-create`                             | `billing_reason: subscription_create`, nested `subscription`      |
| `order.paid.subscription-cycle`                              | renewal                                                           |
| `order.paid.discount`                                        | 20% discount: subtotal 10000, discount 2000, net 8000             |
| `order.created.pending-renewal`                              | `status: pending`, `paid: false` → must be ignored by the handler |
| `order.created.proration-credit`                             | **ASSUMED**: negative `net_amount` (see below)                    |
| `order.refunded.partial` / `.full`                           | `status: partially_refunded` / `refunded`, `refunded_amount` set  |
| `subscription.created.trial`                                 | `status: trialing`, `trial_end` 7 days out                        |
| `discount.created.percentage` / `-repeating` / `.fixed`      | `fixed` carries both deprecated `amount`/`currency` and `amounts` |
| `discount.updated.percentage`, `discount.deleted.percentage` | full Discount object, as the docs specify                         |

## Assumptions the docs do not settle (confirm with one real sandbox capture)

1. **Downgrade credit**: the docs only say `order.created` fires for a `subscription_update` with an immediate
   proration invoice. A _negative_ `net_amount` is how the webhook handler treats credits, not something the docs state.
2. **Where checkout metadata ends up**: the docs show `metadata` on the order and on `order.subscription`, but not
   what a renewal order carries. Tests cover metadata on the order, only on the subscription, and on neither.
3. **`order.refunded`**: assumed `net_amount` stays the original amount and `refunded_amount` is cumulative.
4. **First paid order after a trial** has `billing_reason: subscription_cycle` (taken from a comment in the route).

## Replacing a fixture with a real delivery

Polar dashboard → Webhooks → your endpoint → a delivery → copy the body → remove personal data → overwrite the
file, keeping the file name. `npm test` then tells you whether the real payload still satisfies the contract
and every flow. When you change `POLAR_API_VERSION`, update `schema.ts` from the docs first.
