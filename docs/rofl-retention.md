# Replay retention policy

Keep completed, uploaded `.rofl` files for up to **30 days** after successful
storage and up to **5 GB per user** (5,000,000,000 bytes). At an average
**20 MB per replay**, 5 GB holds approximately **250 matches**. Quota uses
actual stored replay sizes; the estimate does not include derivatives,
replication, or storage-provider overhead.

Pinned replays and the **three newest** replays are protected from automatic
deletion, even if they expire. They still count toward quota. If those files
alone exceed quota, the planner reports the overage instead of deleting
protected data. Once storage and upload enforcement are implemented, reject
new uploads that cannot fit after eligible cleanup and let the user unpin or
explicitly delete a replay. The quota is an eviction target, not a guarantee
that protected storage stays below 5 GB.

## Cleanup

- Use the server's successful storage timestamp (UTC epoch milliseconds),
  not the match timestamp or a client-provided date. A replay expires when
  its age reaches 30 × 24 hours.
- Select from one user's completed files only. Sort by oldest timestamp
  first, then by replay ID in ascending string order for tied timestamps.
  The last three in that ordering are protected, including any pinned files.
- Select each unprotected expired file. If remaining usage still exceeds
  quota, select additional unprotected files oldest-first until usage is at or
  below quota or no eligible files remain.
- When wiring a storage worker, run cleanup daily and on projected quota
  pressure. Recheck ownership and protection against current state before each
  deletion, reconcile storage and database state idempotently, and retry
  failures. Never sweep files still uploading. Manual deletion and account
  deletion are separate flows, not automatic retention exceptions.

## Implementation

`apps/api/src/replays/replay-retention.ts` contains the deterministic planner.
Pass a single user's replay inventory with unique IDs, byte sizes, stored
timestamps, and pin flags, plus an explicit current time. The planner returns
an ordered list of IDs and indicates whether protection prevents meeting quota.
Invalid inputs fail before any IDs are returned. It does not mutate its input,
delete files, connect to a storage provider, or schedule a job.
