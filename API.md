# AssetFlow API Contract (v1)

All routes are JSON over HTTP. Authenticated routes expect
`Authorization: Bearer <token>`. Errors return `{ "message": "..." }` with an
appropriate status code. In this project every endpoint is a Next.js Route Handler under `src/app/api`, served at `/api/...`.

## Auth
| Method | Route                  | Body                          | Returns            | Notes |
|--------|------------------------|-------------------------------|--------------------|-------|
| POST   | /auth/login            | { email, password }           | { token, user }    | 401 bad creds, 403 inactive |
| POST   | /auth/signup           | { name, email, password }     | { token, user }    | Always creates role=Employee |
| GET    | /auth/me               | —                             | user               | Session validation |
| POST   | /auth/forgot-password  | { email }                     | { message }        | Always 200 (no enumeration) |

## Departments (Admin-only writes)
| Method | Route              | Body |
|--------|--------------------|------|
| GET    | /departments       | — |
| POST   | /departments       | { name, headId?, parentId? } |
| PATCH  | /departments/:id   | { name?, headId?, parentId?, status? } — reject parentId === id |

## Categories (Admin-only writes)
| Method | Route            | Body |
|--------|------------------|------|
| GET    | /categories      | — |
| POST   | /categories      | { name, description?, customFields: [{key,label}] } |
| PATCH  | /categories/:id  | same, partial |

## Employees
| Method | Route           | Body | Notes |
|--------|-----------------|------|-------|
| GET    | /employees      | —    | Never include password fields |
| PATCH  | /employees/:id  | { name?, role?, departmentId?, status? } | Admin only. Roles: Employee, Department Head, Asset Manager, Admin. Block self-demotion of the acting Admin. |

## Assets
| Method | Route                | Notes |
|--------|----------------------|-------|
| GET    | /assets              | Query params: `query` (matches tag/name/serial/location, case-insensitive), `categoryId`, `status`, `shared=true` |
| GET    | /assets/:id          | Single asset |
| GET    | /assets/:id/history  | `{ allocations: [{...alloc, holderName}], maintenance: [{...req, raisedByName}] }`, newest first |
| POST   | /assets              | Admin/Asset Manager. Body: { name, categoryId, serial?, acquisitionDate?, cost?, condition?, location?, shared?, customValues?, photo? }. Server generates the AF-#### tag atomically; status starts Available. `photo` is a base64 data URL ≤1 MB. |
| PATCH  | /assets/:id          | Admin/Asset Manager. Same fields plus `status` — manual overrides for Available/Lost/Retired/Disposed; Allocated/Reserved/Under Maintenance are owned by their workflow modules. |

## Stats
`GET /stats/reports` → full analytics payload:
```json
{
  "statusBreakdown": { "Available": 3, "Allocated": 2 },
  "mostUsed":  [ { "asset": {...}, "allocations": 2, "bookings": 4, "total": 6 } ],
  "idle":      [ asset... ],
  "maintByCategory": { "Electronics": 2 },
  "maintTopAssets":  [ { "asset": {...}, "count": 2 } ],
  "attention": [ { "asset": {...}, "reasons": ["Open maintenance", "Condition: Poor", "4+ years old"] } ],
  "deptSummary": [ { "department": "Engineering", "count": 2, "value": 170000 } ],
  "heatmap": "7 (Mon..Sun) x 12 (8:00..19:00) matrix of booking counts"
}
```

`GET /stats/dashboard` →
```json
{
  "assetsAvailable": 0, "assetsAllocated": 0, "maintenanceToday": 0,
  "activeBookings": 0, "pendingTransfers": 0,
  "overdueReturns":  [ { "id", "expectedReturn", "asset": {...}, "holder": {...} } ],
  "upcomingReturns": [ ... ]
}
```
Overdue = active allocation with expectedReturn < now. Upcoming = due within 14 days.

## Notifications
| Method | Route                        | Notes |
|--------|------------------------------|-------|
| GET    | /notifications               | Authenticated user's notifications only, newest first. |
| POST   | /notifications/read-all      | Marks all of the caller's notifications read. |
| POST   | /notifications/:id/read      | Marks one (must belong to the caller). |

## Activity log
`GET /logs?limit=` → `[{ id, actorId, actorName, action, at }]`, newest first.
Admin & Asset Manager receive the full organization log; everyone else only
their own actions.

## Allocations
| Method | Route                     | Notes |
|--------|---------------------------|-------|
| GET    | /allocations              | `?status=Active|Returned`. Each item embeds `asset {id,tag,name,status}` and `holderName`. |
| POST   | /allocations              | Admin/Asset Manager. Body: { assetId, holderType: employee|department, holderId, expectedReturn? }. **409 if asset is Allocated** with message naming the current holder ("…currently held by Priya. Raise a transfer request instead."), or 409 if in any other non-Available state. On success asset → Allocated; holder notified. |
| POST   | /allocations/:id/return   | Admin/Asset Manager. Body: { checkinNotes?, condition? }. Closes allocation, asset → Available, optionally updates condition. |

## Transfers
| Method | Route                   | Notes |
|--------|-------------------------|-------|
| GET    | /transfers              | Embeds asset, fromName, toName, requestedByName. |
| POST   | /transfers              | Any authenticated user. Body: { assetId, toHolderId }. Requires an active allocation; one pending transfer per asset; Asset Managers notified. |
| POST   | /transfers/:id/approve  | Admin/Asset Manager/Department Head. Closes old allocation, creates new one (history updates automatically), notifies both parties. |
| POST   | /transfers/:id/reject   | Same roles. Notifies requester. |

## Bookings
| Method | Route                 | Notes |
|--------|-----------------------|-------|
| GET    | /bookings             | `?assetId=` and/or `?mine=true`. Status is DERIVED from time on read: Cancelled (stored) else Completed (now ≥ end), Ongoing (start ≤ now < end), Upcoming. Embeds asset + userName. |
| POST   | /bookings             | Any user. Body: { assetId, start, end, purpose? } (ISO datetimes). Rules: asset must be shared/bookable; end > start; slot not entirely past. **Overlap rule: reject iff start < existing.end AND end > existing.start** among non-cancelled bookings — back-to-back is allowed. 409 message names the clashing slot and suggests valid boundaries. |
| PATCH  | /bookings/:id         | Reschedule. Owner or Admin/Asset Manager. Re-runs overlap validation excluding itself; resets the reminder. |
| POST   | /bookings/:id/cancel  | Owner or Admin/Asset Manager. |

Reminders: the server sweeps every minute and notifies the booker once when a
slot starts within 15 minutes (`reminderSent` flag on the booking).

## Maintenance
| Method | Route                        | Notes |
|--------|------------------------------|-------|
| GET    | /maintenance                 | `?status=`. Embeds asset {id,tag,name,status} + raisedByName. |
| POST   | /maintenance                 | Any user. Body: { assetId, issue, priority?, photo? }. One open request per asset (409 otherwise); not applicable to Retired/Disposed assets. Asset Managers notified. |
| POST   | /maintenance/:id/approve     | Admin/Asset Manager. Pending → Approved; **asset → Under Maintenance**. Raiser notified. |
| POST   | /maintenance/:id/reject      | Admin/Asset Manager. Pending → Rejected. Raiser notified. |
| POST   | /maintenance/:id/assign      | Admin/Asset Manager. Approved → Technician Assigned. Body: { technician }. |
| POST   | /maintenance/:id/start       | Admin/Asset Manager. Technician Assigned → In Progress. |
| POST   | /maintenance/:id/resolve     | Admin/Asset Manager. In Progress (or Technician Assigned) → Resolved. Body: { resolutionNotes? }. **Asset → Allocated if actively held, else Available.** Raiser notified. |

Illegal transitions (e.g. approving a Resolved request) return 400. History per
asset is served by GET /assets/:id/history.

## Audits
| Method | Route                                | Notes |
|--------|--------------------------------------|-------|
| GET    | /audits                              | Admin/Asset Manager see all cycles; other users only cycles where they're an auditor. Summary shape: counts {total, verified, missing, damaged, unchecked}, auditorNames, no items. |
| GET    | /audits/:id                          | Full detail incl. items [{assetId, result, notes, checkedByName, checkedAt, asset {tag,name,location,status}}]. 403 unless manager or assigned auditor. |
| POST   | /audits                              | Admin/Asset Manager. Body: { name, scopeType: all|department|location, scopeValue?, dateFrom?, dateTo?, auditorIds[] }. Snapshots in-scope assets as items at creation (department scope = assets actively allocated to that department or its members; Disposed assets excluded). Auditors notified. |
| POST   | /audits/:id/items/:assetId/mark      | Assigned auditor or manager, only while Open. Body: { result: Verified|Missing|Damaged, notes? }. Re-marking overwrites. Non-Verified results notify Asset Managers ("Audit Discrepancy Flagged"). |
| POST   | /audits/:id/close                    | Admin/Asset Manager. Locks the cycle and applies discrepancies: Missing → asset status Lost; Damaged → condition Poor; unchecked left as-is. Auditors notified; summary logged. |
