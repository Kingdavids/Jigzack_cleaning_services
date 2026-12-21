# December 2026 invoicing audit

Audit date: 2026-12-21. Read-only: no app behaviour was changed.

## Verdict

**December 2026 was invoiced automatically for both customer types, with a handful of people who legitimately or accidentally got no invoice.** The job ran on 20 December (Lagos) and finished without errors (`error: 0` for both groups). It could not be checked against the database, so the people behind the gaps are not named here (see "What I could not verify").

Evidence: the GitHub Actions run `Daily billing` #50609748965, 2026-12-20 09:50 UTC (10:50 Lagos), logs the endpoint's JSON reply:

| Group | In scope | Created | Already existed | Skipped (reason) | Failed |
|---|---|---|---|---|---|
| Registered | 48 | 43 | 1 | 4 no-pricing | 0 |
| Unregistered (saved list) | 99 | 92 | 5 | 1 prepaid, 1 paused | 0 |

Both rows add up exactly (43+1+4 = 48; 92+5+1+1 = 99). 43 invoice emails went out, 0 failed. Later runs (21 December) correctly did not invoice again (`invoices: null`).

## How invoicing works

- **Trigger:** `.github/workflows/daily-billing.yml` calls `POST /api/cron/billing` once a day (cron `0 4 * * *` UTC; GitHub actually starts it anywhere from 04:00 to late morning UTC). The route is `app/api/cron/billing/route.ts`, guarded by `CRON_SECRET`.
- **Invoice day:** the route computes today's date in Africa/Lagos and only generates invoices when the day equals `invoiceDayFor(month)`: the 25th, or the **20th in December** (`lib/config/business.ts`). `?invoices=force` overrides this.
- **Billing month:** `billingMonthLabel()` (`lib/billing/pricing.ts`) uses Lagos time. From 20 Dec to 24 Jan it is "December 2026". This is covered by `tests/pricing.test.ts` and `tests/season.test.ts`, including the UTC/Lagos boundary.
- **Registered customers** (`lib/billing/run.ts`, `lib/billing/generate.ts`): profiles with `role = customer` and `status = approved`, whose `customers` row has `status = active` and `unit_id` null (estate units are billed through their estate). `generateInvoiceFor` returns `prepaid`, `no-pricing`, `exists` or `created` (or `error`). Duplicates are prevented by checking `payments.invoice_month` and `covered_months` for the month.
- **Unregistered customers** (`lib/billing/unregistered.ts`): everyone in `unregistered_customers` (up to 5000). Outcomes: `paused`, `registered`, `no-pricing`, `exists`, `prepaid`, `created`, `error`. They are invoiced with `customer_id = null` and a `bill_to`; they are **not emailed** (an admin shares the invoice).
- **After invoicing:** emails to registered customers (`lib/billing/notify.ts`), an admin summary email, briefing, purge of deleted customers.

## Was every customer covered?

- **Registered:** 43 of 48 billable customers now have a December invoice (the 1 "existed" one was already invoiced, so 44 have one). The remaining **4 have none** (`no-pricing`).
- **Unregistered:** 97 of 99 have a December invoice (92 created + 5 existing). **1 is paused** (deliberate, admin-set) and **1 is covered by an advance payment** (by design, no invoice is needed if that prepayment covers December).
- **Missing email does not block an invoice.** Invoice creation does not look at email for registered customers; a missing email only means no notice is sent (`notify.ts` skips them). For unregistered people email is optional.

## Gaps found

1. **4 registered customers got no December invoice (`no-pricing`).** Their saved monthly rate is empty/0 and their property details yield no priced line items. They are silently skipped, and the admin email only mentions them as a count. These need review today.
2. **No catch-up if the 20 December run had failed.** Invoices are only attempted on one calendar day. If that day's call was down, timed out or returned 5xx, nothing retries on the 21st onward (only `?invoices=force` by hand). This time it worked, but the run took 1m45s against a `--max-time 120` curl limit, so the margin is thin; the server keeps working after curl gives up, but the workflow would show a failure and nobody would be told the result.
3. **A green workflow does not mean every customer was billed.** The step succeeds on any 2xx, even when `error > 0` or `no-pricing > 0`. Alerts depend on the admin summary email.
4. **Registered customers not billed on purpose or by accident:** profiles not `approved`, `customers.status` of `inactive` or `deleted`, and rows with `unit_id` set (estate units). If one of these is a paying customer they will never be invoiced and nothing flags it.
5. **Unregistered person suppressed by a non-billable login.** `registeredEmails()` collects the email of every `role = customer` profile regardless of approval or status. An unregistered person whose email matches a pending, rejected or inactive profile is skipped as `registered` and is not billed through the account either. (The run shows `registered: 0`, so this did not happen in December.)
6. **Silent failure of the registered-emails lookup.** If that query errors, `registeredEmails` returns an empty set, so a person who now has a login could be invoiced twice. Not triggered in December.
7. **Row limits.** `approvedBillableCustomers` has no explicit `.limit()` (Supabase's default 1000-row cap applies) and passes all profile ids in one `.in(...)` URL, which fails somewhere past a few hundred ids. At 48 customers this is fine; it will fail unnoticed as the business grows (an error returns an empty list, so *nobody* would be invoiced). The unregistered duplicate check reads at most 500 invoices, and the list at most 5000.
8. **Duplicate-protection is name/phone/email matching** for unregistered people (`sameAccount`). Two different people sharing a name and property could be treated as one (one skipped as `exists`). The 5 "already existed" unregistered invoices are worth a glance to confirm they really belong to the right people.
9. **No unique database constraint** on (customer, month), so two overlapping runs could create duplicates; the check-then-insert is not atomic. Not seen in December (run happened once on the 20th).
10. **Timezone/date:** no defect found. The date gate and billing month use Lagos time consistently. 20 December invoices are generated whenever the run falls on the Lagos 20th, so a delayed GitHub start is harmless. A run that slips past midnight Lagos would be missed (see gap 2).

## Suggested fixes (not applied)

- Make the 4 no-pricing customers visible: list them by name in the admin summary email and on the dashboard; set their monthly rate or property details, then run `?invoices=force` (safe: existing invoices are never duplicated).
- Add a catch-up: run invoice generation on every day from the invoice day to month end (it is idempotent), or record a "last invoiced month" and retry if missing.
- Fail the workflow (or send an alert) when the response has `error > 0` or the reply is missing; raise `--max-time` to 300 or run it asynchronously.
- Add a unique index on payments for (customer_id, invoice_month) for auto-generated invoices, and a similar one for unregistered `bill_to` keys.
- Page the customer queries and avoid the giant `.in(...)`; check and surface query errors instead of returning empty lists, including `registeredEmails`.
- Restrict `registeredEmails` to profiles that are actually billable, or report the "registered" skips by name.
- Add a "who was not invoiced for month X" admin report (see query below).

## Query to list customers without a December invoice

Run in the Supabase SQL editor (read-only):

```sql
-- Registered customers who would be billed but have no December invoice
select p.full_name, p.email, c.monthly_rate
from profiles p
join customers c on c.profile_id = p.id
where p.role = 'customer' and p.status = 'approved'
  and c.status = 'active' and c.unit_id is null
  and not exists (
    select 1 from payments y
    where y.customer_id = p.id
      and (y.invoice_month = 'December 2026' or y.covered_months @> array['December 2026'])
  );

-- Unregistered customers (not paused) with no December invoice
select u.full_name, u.property_name, u.phone, u.email, u.monthly_rate
from unregistered_customers u
where not u.paused
  and not exists (
    select 1 from payments y
    where y.customer_id is null
      and (y.invoice_month = 'December 2026' or y.covered_months @> array['December 2026'])
      and lower(coalesce(y.bill_to->>'full_name','')) = lower(u.full_name)
  );
```

The second query matches on name only, a simplification of the app's matching, so check hits by hand.

## What I could not verify

No production database access (no Supabase credentials in this environment), so:

- **Which 4 registered customers** were skipped for no pricing, which 1 unregistered person is paused, and which 1 is prepaid.
- Whether the 5 unregistered and 1 registered "already existed" invoices belong to the right people.
- Whether there are registered customers excluded by the filters (unapproved, inactive, estate units) who should be billed, or unregistered people missing from `unregistered_customers`.
- Whether the 43 emails were actually delivered (the job only reports 0 send failures).
- Whether any December invoices have since been deleted or edited.
- Whether the 20 December run was the only one, and duplicate rows in `payments` (no constraint prevents them). Only the GitHub Actions run list and the 20 and 21 December logs were read.
