# Challenge Module Specification

## Status and source of truth

This document records confirmed product requirements and the technical architecture for HISAB Challenges. The module is implemented. The decisions taken for it, which settle most of the open questions below, are in [Implemented decisions](#implemented-decisions-2026-11-28).

The project is a universal personal goal-tracking system. Users can create any number of challenges for goals such as fitness, study, reading, language learning, personal development, financial goals, productivity, or other personal goals. A Challenge is logically independent of Finance, Loans, and Vehicles and must follow HISAB's existing authentication and user-isolation patterns.

## Confirmed product requirements

### Requirements defined well enough to guide product behavior

The following are established requirements: Challenges are personal goals with unlimited user-created instances; each Activity independently selects daily numerical, completion-based, or cumulative tracking; one Challenge may mix tracking types and schedules across activities; activities have independent user-defined units, targets, actual achievements, and results; daily records are optional and historical entries are editable while history exists; missing records differ from explicit zero; percentages are uncapped and based on recorded detail; completed and abandoned attempts retain summaries; daily-history deletion is permanent but preserves the challenge and summary; permanent deletion verifies server-side ownership; and restart creates a fresh related attempt. The required mobile-first visual direction and use of HISAB authentication/user-isolation patterns are also established.

These product requirements do not settle every calculation edge case or persistence choice. Those items remain listed as unresolved below.

### Activity tracking types

Each Activity independently uses one of three tracking types. A Challenge may contain activities with different types:

1. **Daily numerical target:** A user records actual achievement for a scheduled day against a daily target (for example, 30 push-ups). Achievement is `(actual / target) × 100`. Percentages can exceed 100%; the target is not raised when the user exceeds it.
2. **Completion-based target:** A user records whether the scheduled activity was completed (for example, avoiding sugary drinks, reading, or practicing a habit).
3. **Cumulative target:** A user records actual progress toward a total target over the challenge period, without a fixed daily target (for example, 1,000 pages in 30 days).

Zero targets must be handled safely. The requirements do not define how a zero target is represented or what percentage it produces; see open decisions.

### Multiple activities and units

A challenge can contain one or more activities. Each activity has independent names, measurement units, targets, actual achievements, and progress percentages. Users can define their own units. Percentages and progress from unlike units must never be combined.

Examples include a fitness challenge with separate daily push-up, walking-distance, and exercise-duration activities. Each activity's totals and result must remain independently visible.

### Challenge setup and interaction

Users can create as many challenges as they want and can add, edit, abandon, restart, and permanently delete them. Setup includes:

- Challenge name and optional description.
- Category.
- One or multiple activities, each with its tracking type, target, measurement unit, and schedule.
- Start date and either an end date or duration.

The interface should be mobile-first, minimal, easy to understand, consistent with HISAB, and avoid unnecessary cards and animations. The main page should show active challenges, progress percentages, and completed/abandoned history.

Users can enter daily actual achievement, edit existing entries, update previous dates, view historical progress, see achievement percentages, and explicitly record zero where appropriate. Daily progress entry is optional. An unrecorded day is not zero and must remain distinguishable from a recorded zero. Completion-based activities distinguish completed, explicitly not completed, and unrecorded days. Their completion rate is completed days divided by recorded days; recording coverage is recorded days divided by scheduled days. If recorded days are zero, completion rate is N/A.

### Calculation and history

- Detailed progress records are the source used to calculate percentages dynamically; percentages are not the primary source of truth.
- Store actual achievements and the target applicable to each date so later target changes do not rewrite prior results.
- Support percentages greater than 100% and handle zero targets safely.
- Preserve historical information when the challenge name or description changes.
- For daily numerical and cumulative challenges, show total achievement against the relevant target.
- For cumulative challenges, graph cumulative progress over time.
- Each challenge has progress visualization for daily actual achievement, applicable target, achievement percentage, values above 100%, and historical performance.
- If daily records are deleted, their original day-by-day graph cannot be reconstructed.
- Never combine values or percentages across different measurement units.

Keep each activity's result separate. Activity schedules are independent; exact supported frequency rules and calendar boundaries remain pending.

### Status, achievement summary, and history retention

The primary statuses are **Active**, **Completed**, and **Abandoned**. Completed and abandoned challenges remain in history and remain editable while daily history exists. Abandoning does not delete data. Neither completion nor abandonment automatically deletes daily history. Historical Progress corrections recalculate the achievement summary.

When a challenge is completed or abandoned, preserve an achievement summary containing:

- Challenge name and category.
- Start and end dates, final status, and completion or abandonment date.
- Each activity's name, tracking type, measurement unit, target, total actual achievement, and achievement percentage.
- Number of recorded days.

Results are retained separately for each activity. The summary must survive later deletion of detailed daily history.

### Daily history deletion

Users have a separate **Delete Daily History** action. It permanently deletes detailed daily progress records from MongoDB, has no recovery, and:

- Preserves the challenge and its achievement summary.
- Preserves individual activity results.
- Marks the daily history as deleted.
- Is never triggered automatically by completion or abandonment.
- Makes detailed Progress editing unavailable; the preserved summary becomes the surviving historical source.

The original daily graph cannot be reconstructed after this deletion.

### Permanent challenge deletion

Users have a separate permanent-delete option. It deletes the challenge, associated activities, daily progress, achievement summary, and other Challenge-specific records. The server must verify ownership before deletion. Use appropriate database consistency measures, including transactions where supported.

### Restarting

Users can restart an abandoned challenge. Restart creates a new attempt with a new start date and fresh progress, preserves the previous attempt, reuses its configuration as editable defaults, and maintains a relationship to the previous attempt. It must not overwrite the previous attempt. Users can also create an entirely new challenge.

### Architecture and scope constraints

- Follow the existing HISAB architecture, authentication, and user-isolation patterns; do not introduce separate authentication.
- Keep Challenge logically independent and do not interfere with Finance, Loans, or Vehicles.
- Do not introduce unnecessary dependencies.
- Challenge financial goals are an allowed goal category. No requirement authorizes changing Finance totals or creating financial transactions for Challenge progress.

## Decision status

### Approved architecture direction

The approved direction is:

- Challenge documents are the primary records.
- Activities are embedded in Challenge documents.
- Daily progress is stored separately.
- Achievement summaries are embedded in Challenge documents.

This approves the direction, not exact fields, Mongoose schemas, or indexes.

### Decision-status table

| Decision | Status | Current rule or remaining approval |
| --- | --- | --- |
| Challenge documents; embedded Activities and summaries; separate Progress collection | Approved architecture direction | Continue design on this basis; exact Mongoose schemas/indexes are not final. |
| Tracking type | Confirmed | Each Activity has its own type; one Challenge may mix daily numerical, completion-based, and cumulative Activities. No authoritative Challenge-level type. |
| Schedule ownership | Confirmed | Each Activity has an independent schedule. Exact supported frequency patterns and date calculations remain open. |
| Effective-dated target revisions | Confirmed architecture/product direction | Revisions are Activity-specific and preserve targets for scheduled dates without Progress records. Whether revisions can be retroactive or edited remains open. |
| Completion rate and recording coverage | Confirmed | Completion rate = completed days ÷ recorded days × 100; coverage = recorded days ÷ scheduled days × 100. Zero recorded days gives completion rate N/A. The three day states remain distinct. |
| `goalAchieved` | Open | Keep distinct from lifecycle status if adopted; criteria across mixed Activity types and evaluation timing remain undecided. |
| Terminal editing | Confirmed | Completed and abandoned Challenges remain editable while daily history exists. Historical Progress corrections recalculate the summary. After history deletion, detailed editing is unavailable and the summary is the surviving historical source. |
| Daily-history deletion eligibility | Open | Restricting it to completed/abandoned Challenges remains only a proposal. Deletion itself remains user-triggered and permanent. |
| Cumulative input | Open | Daily increments are a proposal; one editable daily total versus multiple same-day entries, and correction rules, need approval. |
| Date boundary/timezone | Open | Existing UTC-midnight date storage is reusable. Exact inclusivity and schedule boundaries are open; initial Challenge timezone has not been confirmed. |
| Restart lineage and attempt deletion | Confirmed | `seriesId` groups attempts; `previousAttemptId` identifies the preceding attempt. Delete one attempt, preserve others and their `seriesId`, and null surviving direct-child references where needed. |
| Ownership and deletion consistency | Confirmed architecture direction | Verify ownership server-side and use transaction-based deletion. Failure handling is proposed as fail-closed. |
| Other product details | Open | Category vocabulary, goal completion criteria, zero-target behavior, target-editing rules, numerical missing-day aggregates, and remaining transition/summary details need approval. |

## Proposed persistence design (draft; not final schemas)

The fields below are conceptual. Date-only values should follow the existing HISAB storage convention: accept valid `YYYY-MM-DD` values and store them at UTC midnight. The timezone and exact date boundaries for Challenge scheduling remain pending. Each Activity independently owns its tracking type, schedule, and target history. One Challenge can contain mixed Activity types and schedules.

### Challenge primary record

One document represents one attempt. Proposed field groups:

| Field group | Conceptual contents | Notes |
| --- | --- | --- |
| Identity and ownership | MongoDB `_id`; required Better Auth `userId` string | Every operation must scope by both the Challenge ID and owner. |
| Description | `name`, optional `description`, `category` | Category vocabulary and editing behavior remain open. There is no Challenge-level tracking type. |
| Lifecycle | `status` (`active`, `completed`, `abandoned`); terminal event date | `goalAchieved` is a distinct outcome, not another lifecycle status. Its completion criteria remain open. |
| Calendar | Date-only `startDate`, normalized `endDate` | Range inclusivity and timezone remain open. Frequency is stored per Activity, not on Challenge. |
| Activities | Embedded activity subdocuments described below | Stable activity IDs are needed because separate progress documents refer to them. |
| Achievement summary | Embedded snapshot described below, created when completed or abandoned and recalculated after allowed edits | Store per-Activity raw totals/counts and derived completion/coverage figures. The summary is authoritative after daily history deletion. |
| History retention | Optional daily-history-deleted timestamp/marker | Only set after the summary is durably preserved and progress is deleted. |
| Attempt lineage | `seriesId` plus optional `previousAttemptId` ObjectIds | The series ID remains on attempts if a related attempt is deleted. On deletion, null the `previousAttemptId` of surviving direct children. |
| Audit fields | Mongoose timestamps; terminal timestamp(s) as needed | The summary also preserves the required historical dates and final status. Avoid duplicate fields without a defined source. |

### Embedded Activity

Each Activity has a stable subdocument ID, its own tracking type, schedule, name, and unit where a unit applies. Proposed fields:

| Field group | Conceptual contents | Notes |
| --- | --- | --- |
| Identity | Stable embedded activity ID | Referenced by every associated progress entry and summary row. |
| Definition | Activity tracking type (`dailyNumerical`, `completionBased`, `cumulative`); name; optional/free-form measurement unit | Completion-based activities may not need a physical unit; whether to use a label such as “days” remains open. |
| Schedule | Activity-specific frequency configuration | Supports different schedules within one Challenge. Exact frequency values and date-boundary rules remain pending. |
| Target history | Ordered revisions, each with its own stable ID, effective-from date, and target value | Effective-dated target revisions are retained independently for each Activity. For daily numerical activities, resolve the applicable target for every scheduled date, even without progress. Cumulative target revision semantics remain open. |
| Activity retention | No hard deletion once progress exists; possibly a retired marker | Product decision needed on removing or replacing an activity while retaining historical progress. |

For a daily numerical Activity, the effective target on a scheduled date is the latest revision whose effective-from date is on or before that date. Revision ranges are derived from adjacent start dates, avoiding overlapping stored intervals. Revisions should be append-only once effective unless retroactive correction is approved. A target revision on one Activity does not change another Activity's schedule or targets.

For cumulative Activities, the target is a total target rather than a daily target; how effective-dated revisions change the overall denominator remains open. Completion-based Activities have no numeric target unless separately decided.

Because target revisions are embedded array elements, a MongoDB unique multikey index cannot enforce unique effective dates among elements of the same parent document. Application validation must reject duplicate dates, and concurrent edits must be protected by a parent-document version/optimistic-concurrency rule. If database-enforced revision uniqueness becomes mandatory, target revisions would need a separate collection, changing the approved embedding direction. [MongoDB multikey index behavior](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-multikey/)

### Separate daily Progress record

One record represents one activity’s entry for one calendar date. Proposed fields:

| Field | Conceptual contents | Notes |
| --- | --- | --- |
| `_id` | Progress document ID | Standard MongoDB identity. |
| `userId` | Required owner ID | Supports explicit user isolation at every query. |
| `challengeId` | Required parent attempt ID | Query and verify the parent with the same `userId`. |
| `activityId` | Required embedded Activity ID | Verify that this activity belongs to the owned Challenge. |
| `date` | Date-only UTC-midnight date | Must be within the attempt date range; whether unscheduled dates are allowed is open. |
| Numeric value | Actual daily achievement for a daily numerical Activity; proposed daily increment for a cumulative Activity | Zero is a valid recorded value. Increment convention, negative-value behavior, and precision limits need approval. |
| Completion value | `completed` or `notCompleted` for a completion-based Activity | No document means unrecorded; do not persist a synthetic row for every scheduled date. |
| Target revision reference | Applicable embedded target-revision ID where a numeric target applies | Links the record to its Activity's effective target without duplicating an independently editable value. The revision timeline also supplies scheduled targets for dates with no entry. |
| Timestamps | Created/updated timestamps | Edits replace the daily value rather than silently appending duplicates if one-entry-per-day is approved. |

One Progress record per `(userId, challengeId, activityId, date)` is a candidate uniqueness rule, not an approved product decision. If adopted, a cumulative record would contain that day's editable total increment. If multiple same-day logs are required, use an event-level design or separate daily aggregate and approve its deduplication behavior first.

### Conceptual data relationships

```text
Better Auth User
  └─ 1-to-many Challenge attempts (owned by userId)
       ├─ seriesId groups attempts in one restart series
       ├─ previousAttemptId links to the preceding attempt
       ├─ embeds 1-to-many Activities
       │    ├─ each Activity owns its trackingType and schedule
       │    └─ each Activity embeds its effective-dated target revisions
       ├─ embeds its achievement summary
       └─ 1-to-many separate Progress records (owner-scoped by userId)
            └─ each Progress points to one embedded activityId and date
```

There is no separate Series collection in this proposal. The initial attempt creates a `seriesId`; restarted attempts reuse it and set `previousAttemptId` to the immediately preceding attempt. Deleting an attempt removes its Progress and Challenge, nulls that attempt ID on surviving direct children, and leaves all surviving attempts' `seriesId` unchanged. Summary activity rows retain the stable `activityId` plus historical name/type/unit snapshots.

## Proposed indexes, validation, and ownership rules

These are index and rule candidates to validate against final queries; they are not final index declarations.

### Index candidates

- Challenge listing: compound owner/status and recent-update ordering, to serve the active list and history views.
- Attempt lineage lookup: owner plus `seriesId` for the series view; owner plus `previousAttemptId` to find direct children during deletion.
- Progress uniqueness: unique compound owner, challenge, activity, date index, if one daily entry per activity is approved. A unique database index is required; a form-side duplicate check alone cannot prevent racing inserts. MongoDB unique compound indexes enforce uniqueness across documents. [MongoDB unique indexes](https://www.mongodb.com/docs/manual/core/index-unique/)
- Progress history reads: owner, challenge, date ordering for graphs and per-attempt summaries. A second index may be justified because the uniqueness index’s activity-before-date ordering may not efficiently serve date-sorted reads across activities.

Avoid indexing summary fields or every embedded target field before real query patterns are known. For uniqueness of embedded target revision dates, use owner-scoped atomic application validation/version checks; a unique multikey index is not sufficient for repeated array keys within one document.

### Validation rules

- Mirror HISAB conventions: typed TypeScript document/domain types; Zod schemas shared by forms and API handlers; Mongoose validation for persisted shape.
- Validate each Activity's discriminated tracking type and schedule independently. Daily numerical and cumulative entries require a finite numeric value; completion entries require one of the two explicit recorded states. Keep an absent record distinct from numeric zero.
- Validate ISO calendar dates with the existing date utility pattern and normalize date-only values to UTC midnight. Do not fix Challenge weekday/date evaluation to a timezone until that product decision is approved.
- Validate `startDate <= endDate`, each Activity's allowed frequency/weekday values, and progress dates against the attempt range and that Activity's schedule, once inclusivity and unscheduled-entry rules are decided.
- Validate activity-specific units and target revisions; enforce one unambiguous applicable revision per scheduled day. Do not silently rewrite prior effective targets.
- Define numeric precision, maximums, negative corrections, zero-target behavior, and whether goals can be exceeded before selecting final validators.
- Calculate achievement percentages from actuals and applicable targets; do not accept client-submitted percentages as authoritative values.

### Ownership rules

- Route Handlers should use the existing `withUser()` wrapper. It authenticates and supplies `user.id`, but does not apply ownership filters automatically.
- Challenge reads and mutations query the parent with `{ _id, userId }`.
- Progress operations query with owner, challenge, and progress identity; verify that the Challenge is owned, eligible for writes, and contains the referenced activity and target revision.
- A client-supplied ObjectId never proves ownership. Apply owner checks to history reads, edits, history deletion, permanent deletion, and attempt-link validation.
- Keep Challenge records separate from Finance, Loans, and Vehicles unless future product approval explicitly adds a relationship.

## Achievement summary calculations

Calculate per activity; never combine unlike units. Store the numerator/denominator inputs and counts needed for a retained summary. Derive percentages at read time.

| Activity tracking type | Calculation | Key unresolved point |
| --- | --- | --- |
| Daily numerical | Per Activity, sum effective targets for every scheduled date, including dates without Progress. Sum actual values for recorded dates. Achievement percentage = actual total ÷ scheduled target total × 100, uncapped. | Unrecorded dates remain visibly unrecorded but contribute no recorded actual. Whether the aggregate denominator includes all scheduled targets is still pending. Zero-target behavior and a zero denominator are pending. |
| Cumulative | Per Activity, sum recorded daily increments; percentage = cumulative actual ÷ total target × 100, uncapped. The graph plots the running sum over that Activity's schedule/calendar. | Daily increments are still a proposal. Define zero-target behavior, correction/negative-entry rules, target revisions, and the effect of missing dates. |
| Completion-based | **Completion rate** = completed days ÷ recorded days × 100. **Recording coverage** = recorded days ÷ scheduled days × 100. Recorded days are completed plus explicitly not completed; unrecorded days have no Progress record and are not included in recorded days. If recorded days are zero, completion rate is **N/A**. | If there are zero scheduled days, recording coverage has a zero denominator; display behavior remains open. `goalAchieved` criteria across completed, not-completed, and unrecorded days remain open. |

Calculate and summarize each Activity independently using its own type, schedule, unit, target history, and Progress records. Do not combine results across activities. A Challenge-level `goalAchieved` outcome needs approved criteria for heterogeneous activities, including whether all activities must meet their goals and the evaluation date.

## Summary lifecycle and source of truth

The summary is a materialized snapshot inside the Challenge document, not an independently edited record:

1. While detailed Progress exists, it and the effective target/schedule history are authoritative. Completed and abandoned Challenges remain editable. Recalculate the embedded achievement summary after historical Progress corrections and any allowed change that affects its calculation.
2. At completion or abandonment, capture the required historical labels, dates, final status, and per-activity aggregates. Preserve actual totals, target totals, scheduled/recorded counts, and completion-state counts so percentages can be derived rather than treated as primary data.
3. Terminal Progress edits are allowed while daily history exists. Every historical correction recalculates the summary. Exact `goalAchieved` criteria remain pending.
4. On daily-history deletion, in one transaction recompute the final summary from detail, persist the summary and history-deleted marker, and delete that attempt’s Progress records. Once detail is gone, the preserved summary becomes the surviving historical source; detailed editing is unavailable and daily graphs cannot be reconstructed.

The summary should include the Challenge name, category, start/end dates, final lifecycle status, terminal date, final `goalAchieved` outcome, and per-activity name, tracking type, schedule snapshot, unit, target/actual totals, recorded/scheduled counts, and derivable percentages. For completion-based activities, retain completed, explicitly not completed, and unrecorded counts, completion rate, and recording coverage. Preserve planned end date separately from the terminal date if both must be shown.

## Concurrency, history deletion, and permanent deletion

### Concurrent progress writes

- Use the proposed unique Progress index to make duplicate activity/date records impossible across concurrent inserts, if one entry per day is confirmed.
- Define edits as replacement of a daily value or as additive events. Do not assume that two simultaneous numeric increments can safely use last-write-wins.
- For edits, follow the existing Loan pattern: use optimistic concurrency or an expected-version condition and return a conflict when another request changed the same record.
- Every Progress write must coordinate with the parent Challenge’s lifecycle/history-deletion state. A shared parent version/state check or equivalent serialization point is needed so a write cannot race past history deletion. A unique index alone does not coordinate deletion with inserts.

### Daily-history deletion

Eligibility is unresolved: restricting deletion to completed or abandoned Challenges remains an unapproved proposal. Whenever deletion is permitted, use a transaction to owner-scope the Challenge, verify it is not already deleted, compute the final summary, update the summary/history marker, and delete matching Progress. Coordinate concurrent writes against the parent state/version in the same consistency design. Treat a repeated delete as an idempotent “already deleted” result. Do not begin destructive operations outside a transaction and then try to recover by recomputing a potentially incomplete summary.

### Permanent deletion of one attempt

With embedded activities and summary, delete the owned parent Challenge and its separate Progress records for that attempt in one transaction. Preserve all other attempts and their `seriesId`. In that transaction, set `previousAttemptId` to null on surviving direct children that reference the deleted attempt. Do not cascade deletion through the series.

MongoDB guarantees atomic writes per document, but multi-document operations such as deleting many Progress records are not atomic as a whole; use a multi-document transaction for the parent-plus-progress operation. Transactions require a replica set or sharded cluster, consistent with the project README’s existing replica-set requirement for signup. [MongoDB atomicity and transactions](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/)

If a transaction is unavailable or fails, the synchronous deletion recommendation is **fail closed**: leave data unchanged and tell the user to retry or contact support. Never silently fall back to a partial non-transactional cascade. MongoDB callback transaction APIs retry certain transient transaction and unknown-commit errors, but other failure cases require explicit handling, and transactions that exceed server limits can still fail. [MongoDB transaction error handling](https://www.mongodb.com/docs/manual/core/transactions-in-applications/), [MongoDB transaction limits](https://www.mongodb.com/docs/manual/reference/limits/)

A tombstoned, idempotent, batched cleanup process could support very large histories or transaction-unavailable deployments, but physical deletion would become asynchronous and the current repository has no durable Challenge cleanup worker. That strategy needs separate approval and operational design.

## Remaining architectural risks

- **Unapproved product semantics:** exact frequency/date rules, zero-target behavior, target corrections, cumulative input, numerical missing-day aggregates, deletion eligibility, and `goalAchieved` criteria remain open. Do not treat them as approved.
- **Embedded document growth:** activities and target revisions grow the Challenge document. MongoDB’s maximum BSON document size is 16 MiB; excessive revision history could eventually exceed it. [MongoDB document limits](https://www.mongodb.com/docs/manual/core/document/)
- **Embedded concurrency:** activity and target-history updates share one parent document. Concurrent edits need version checks; one embedded target revision cannot be protected from duplicate effective dates by a unique multikey index.
- **Progress deletion volume:** large attempts can make a full permanent-delete transaction exceed runtime/cache limits. A batched tombstone design changes deletion timing and needs durable cleanup infrastructure.
- **Summary correctness:** terminal edits, target revisions, status changes, and history deletion must all use the same calculation implementation. Otherwise the embedded summary can drift from retained details.
- **Attempt links:** the approved unlinking rule preserves series membership but removes direct predecessor information for children of a deleted attempt. UI ordering must rely on surviving dates/series data after such deletion.
- **Activity-specific scheduling:** each activity can have a different scheduled-date set. Summary denominators, coverage, validation, graphs, and target resolution must use that Activity's schedule, never a Challenge-wide schedule.
- **Schedule history:** changing an Activity schedule after start can alter historical scheduled-day counts and recording coverage, much like retroactive target edits. The spec does not yet define effective-dated schedule revisions or whether schedules become immutable after starting.
- **Mixed tracking types:** validation, graph series, and summary calculations must branch on each Activity's tracking type. Challenge-level rollups cannot assume one formula or unit.
- **Index deployment:** Mongoose index creation behavior and rollout on existing deployments must be reviewed before adding unique indexes; duplicate data would prevent index creation.
- **Financial goal boundary:** financial goals are permitted, but linkage to Finance transactions and effects on totals remain unspecified.

## Unresolved product decisions

These are intentionally unanswered because the requirements do not specify them:

1. **Category values:** Are there predefined categories, editable categories, or both? Is "Other" required?
2. **Activity frequency:** Independent per-Activity schedules are confirmed. Which exact frequency patterns are supported (every day, selected weekdays, or others)? How do weekdays map to dates, what happens when a schedule changes after progress, and is logging on an unscheduled day allowed?
3. **Date boundaries and timezone:** Are start and end dates inclusive? Which timezone determines a scheduled date and weekday? Is `Asia/Dhaka` the initial Challenge timezone? Can users backdate/future-date progress, and what dates are valid relative to an attempt?
4. **Activity configuration edits:** Can an Activity's tracking type, schedule, unit, or targets change after progress exists? How should removing/replacing an Activity preserve its history? Completed/abandoned attempts are editable while daily history exists; define any restrictions on those edits beyond the approved summary recalculation.
5. **Target changes:** Effective-dated Activity-specific revisions are confirmed, including target history for scheduled dates without progress. Can revisions be retroactive or edited after becoming effective? How do revisions work for cumulative total targets?
6. **Zero targets:** Are zero targets allowed? If so, what percentage and graph behavior applies when target and actual are both zero, or actual is positive?
7. **Cumulative logging:** Daily increments remain a proposal. Is there one editable daily total per Activity or multiple same-day entries? How are corrections and negative adjustments handled?
8. **`goalAchieved` criteria:** Is this outcome stored only in the terminal summary or derived while the Challenge is active? What conditions satisfy it across Activities with different tracking types and schedules, and when is it evaluated?
9. **Daily numerical aggregates:** How do unrecorded scheduled days affect aggregate percentage? The approved target history includes scheduled days without Progress, but confirm whether the denominator includes their targets and whether coverage is shown alongside achievement. No challenge-level roll-up across unlike Activities is allowed.
10. **Completion and lifecycle transitions:** What action/criteria marks a Challenge Completed? Can completed Challenges be reopened or abandoned, and can abandoned Challenges be edited or completed? Terminal editing while history exists is confirmed.
11. **Summary after history deletion:** What if history deletion is permitted before completion/abandonment? Which descriptive or configuration edits remain available after deletion, and how are historical snapshots protected?
12. **Restart defaults:** Restarting an abandoned attempt creates a linked new attempt. Does it copy the original or latest edited configuration? Can completed attempts also be restarted?
13. **Daily-history deletion availability:** Is deletion initially restricted to completed/abandoned Challenges, or may it be available while active? This remains unapproved.
14. **Permanent deletion and retention:** Unlinking is confirmed: delete one attempt, preserve others and `seriesId`, null surviving direct-child `previousAttemptId` references. What confirmation and retention rules apply to backups or logs?
15. **Financial goals:** Are these informational goals only, or can they link to Finance records? If linked, how are double-counting and ownership handled?
16. **Module visibility and navigation:** Should Challenge have a Settings toggle, and should it appear on Home, the primary navigation, or both? The main Challenge page overview is required; placement is not specified.
17. **Notifications/offline:** Are reminders or notifications needed? Should progress entry or viewing work offline? The current README says financial records require network access, but Challenge-specific behavior is not stated.
18. **Privacy and sharing:** The requirements describe personal goals and user isolation but do not explicitly define whether all challenges are private to their owner or whether sharing/inviting participants is in scope.
19. **Summary fields:** The required summary says start and end dates, but an abandoned challenge may end before its configured end date. Confirm whether both planned end and actual completion/abandonment date should be retained and shown.

## Architectural review of the ten questions in the project spec

The earlier project analysis listed ten questions. This section records how the provided requirements affect them; unresolved details remain open above.

| # | Earlier question | What the requirements decide | Remaining decision |
| --- | --- | --- | --- |
| 1 | Exact requirements and source of truth | The product requirements in this document are now the working source of truth. | Confirm this document is authoritative if later discussion changes it; record revisions here. |
| 2 | Private, shared, or both; invitations and authorization | Challenges are personal goals, must use HISAB authentication and user isolation, and have no separate auth. | Whether sharing is excluded or future/in-scope; participant/invitation rules if sharing is allowed. |
| 3 | Entity, lifecycle, states, and transitions | Active, Completed, and Abandoned statuses; terminal attempts remain editable while history exists; edits recalculate summaries; attempt deletion unlinks children. | Completion criteria, remaining state transitions, and exact restart configuration defaults. |
| 4 | Measures, periods, progress, ties, missed periods, corrections | Each Activity has its own tracking type and schedule. Completion rate and recording coverage formulas and the N/A zero-recorded case are defined. | Exact frequency/date rules, zero-target behavior, daily numerical missing-day aggregation, cumulative input, `goalAchieved` criteria, and tie handling if applicable. |
| 5 | Finance effects | Financial goals are allowed, and the module must not interfere with Finance. | Whether financial goals can link to financial records or remain informational only. |
| 6 | Home and Settings visibility | A Challenge main page with active overview and completed/abandoned history is required. | Navigation placement, Home integration, and Settings module toggle. |
| 7 | Notifications, timezone, offline | Exact timezone/date-boundary rules remain open; no Challenge-specific notification or offline requirement is given. | Approve initial timezone and date boundaries; reminder behavior and offline behavior. |
| 8 | Retention, deletion, privacy, audit/history | History deletion preserves the summary and disables detailed editing; attempt deletion preserves other series members and nulls direct-child predecessor links. | History-deletion eligibility, sharing/privacy specifics, export/audit requirements, and edits after history deletion. |
| 9 | Models, indexes, transactions, concurrency | Challenge documents, embedded Activities and summaries, separate Progress, effective-dated target revisions, and transaction-based deletion are approved architecture direction. | Exact persistence shape, unique constraints, transaction fallback behavior, concurrency policy, schedule-history policy, and scalability strategy. |
| 10 | Authorization and API interaction pattern | Use existing authentication and user isolation; do not create separate auth. Existing HISAB data APIs use `withUser()`. | Confirm operation endpoints and all authorization rules for any future shared scope. |

## Additional database design challenges

- **Target history:** The current proposal uses activity-embedded effective-dated revisions, so scheduled targets remain available even when progress is absent. Retroactive correction and revision edit rules still need approval.
- **Multiple activities:** Progress, units, target, and summaries are per activity. Data and queries must preserve this boundary and avoid invalid cross-unit totals.
- **Three progress shapes:** Daily quantities, completion states, and cumulative values have different validation and aggregation behavior. Cumulative daily increments remain a proposal; the completion-state meanings and summary formulas are confirmed.
- **Recorded zero vs missing record:** A zero achievement is a real user entry, while no record is unknown/unrecorded. Queries and summaries must preserve this distinction. For completion-based activity, explicitly not completed also differs from an absent record.
- **Summary durability:** Completion/abandonment summaries must survive permanent deletion of daily details and report per-activity results. Terminal editability and summary recalculation are confirmed while detail remains; goal completion criteria remain open.
- **Two deletion scopes:** Deleting daily history must retain challenge, summary, activities/results, and a deletion marker; permanent deletion removes one attempt and its Progress, while preserving other attempts and their series IDs. The latter may span many records and requires transaction handling.
- **Restart lineage:** `seriesId` preserves series grouping; deleting an attempt nulls surviving direct-child predecessor references. The series view must not depend on a predecessor record remaining present.
- **Concurrency and uniqueness:** Concurrent writes could create multiple records for the same activity and scheduled date or race with history deletion. Whether one entry per activity/day is required, and what edits/merge behavior apply, must be decided.
- **Transaction support and scale:** The README states signup uses a MongoDB transaction and requires a replica set. Challenge multi-record deletion should account for replica-set availability, transaction size, and potentially large histories; exact fallback behavior is unspecified.
- **Ownership enforcement:** IDs supplied by a client must not confer access. All reads, mutations, and cascaded deletes need server-side owner scoping, including activities, progress, summaries, and attempts.
- **Graph retention:** Once detail history is deleted, the daily graph cannot be rebuilt; remaining summary and cumulative information must be sufficient only for the specifically promised retained results.

## Implemented decisions (2026-11-28)

The product owner answered the open questions below, and the module was built to them. Where this section differs from the draft sections above, this section is authoritative.

| # | Question | Decision |
| --- | --- | --- |
| 1 | Categories | Free text (max 40 characters), with suggestions from used categories and a built-in list. No category management. |
| 2 | Frequency | Each activity runs every day or on chosen weekdays. Progress can only be recorded on scheduled days. |
| 3 | Dates and timezone | Start and end dates are inclusive. "Today" and weekdays follow `Asia/Dhaka`, like the rest of HISAB. Progress can be recorded from the start date to today (or the day the challenge ended); never for future days. |
| 4, 5 | Target and activity changes | **Targets are fixed once progress is recorded** (product owner: the goal stays at 30; doing 40 shows 133%, above target). Before any progress, activities can be edited freely. After that, only activity names can change; restart to change targets, units, types or schedules. So each activity stores one `target` and there are no effective-dated revisions. Ended challenges allow name, description and category edits only. |
| 6 | Zero targets | Not allowed: targets must be above 0. Done-or-not activities have no target. |
| 7 | Cumulative logging | One editable amount per activity per day (the day's increment). The unique progress index enforces this. |
| 8 | `goalAchieved` | Not adopted. Results are shown per activity only. |
| 9 | Daily numerical aggregate | Denominator = target × scheduled days so far (unrecorded days included), uncapped. Recording coverage is shown beside it. |
| 10 | Completion | The user can complete or abandon an active challenge at any time. A challenge with an end date counts as completed the day after its end date; this is saved, with its summary, the next time anything changes it. Ended challenges cannot be reopened. Challenges can be open-ended (no end date). |
| 11, 13 | History deletion | Only for completed or abandoned challenges. Afterwards only names can change and the summary is the source. |
| 12 | Restart | Completed and abandoned attempts can be restarted. The form is prefilled from that attempt's configuration (same length, new start date today) and is editable. |
| 14 | Permanent deletion | Confirmed in the UI. A transaction deletes the attempt and its progress, and unsets `previousAttemptId` on direct children. Fails closed. |
| 15 | Financial goals | Informational only; no link to Finance. |
| 16 | Visibility | Settings toggle `modules.challenges`, on by default; a navigation tab and a Home summary. |
| 17 | Notifications/offline | None; records need the network like the rest of HISAB. |
| 18 | Sharing | Private to the owner. |
| 19 | Summary dates | The summary keeps the planned end date and the actual `endedOn` date. |
| 20 | Creation popup (2026-11-29) | Minimal by product owner request: name, category, target per day, unit, start date and length. No description, no activity list, no done-or-not option. It creates one every-day `dailyNumerical` activity named after the challenge. Edit and restart use the same popup. Existing descriptions and multi-activity challenges are kept unchanged when edited. The API and data model still accept the full shape. |

### Where it lives

- Models: `src/lib/models/challenge.ts` and `src/lib/models/challenge-progress.ts`.
- Calculations: `src/lib/challenges.ts` (tested in `src/lib/challenges.test.ts`). Pages, API routes and summaries all use it.
- Data access and transactions: `src/lib/data/challenges.ts`. Every mutation runs in a MongoDB transaction that loads the owned challenge, saves an end-date completion first, and saves the challenge again with an optimistic-concurrency check. So a progress write cannot race past a history deletion.
- API: `/api/challenges`, `/api/challenges/[id]`, `.../status`, `.../progress`, `.../history`, all wrapped in `withUser()` and scoped to `user.id`.
- Pages: `/challenges` and `/challenges/[id]`.

Transactions need a replica set, which the README already requires.
