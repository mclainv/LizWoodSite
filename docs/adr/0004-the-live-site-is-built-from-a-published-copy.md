---
status: accepted
---

# The live site is built from a published copy, never from the Draft

The database tables hold only the Draft. Each time Liz publishes, the whole site is saved as one numbered JSON document, the published copy, and every build reads the newest copy and nothing else. We chose this because the site is also rebuilt whenever the code changes, and such a rebuild must never send out a half-finished Draft.

## Considered options

- **A second set of tables for the live site.** Publishing would copy the Draft's tables into them. Rejected because every change to the tables has to be made twice, and there is no history to go back to.
- **A draft or live mark on every row.** Rejected because every query would have to remember it, and a forgotten one shows visitors unpublished work.
- **A second database.** Rejected because one transaction cannot cover two databases, so a publish could be left half done.

## Consequences

- Publishing and "discard changes" each run as one database transaction, so they happen completely or not at all. The copying is done in SQL, not in the Worker, which has 10 milliseconds of processing per request.
- Liz's current site makes a copy of about 230 KB. One value in D1 can hold 2,000 KB, so the limit is about eight times today's content.
- A copy carries a number for its shape. A change to the stored form needs a step that reads the shape before it, because the newest copy may be older than the code.
- Unfinished Projects are left out of a copy, along with the Items and Labels that open them. Discarding keeps them in the Draft.
- A file in R2 is never overwritten and its address is never reused. Replacing a picture adds a new file, so the Draft cannot change what visitors see.
- A file is deleted only when nothing has used it for 30 days: not the Draft, not the recently removed list, and no copy that was live in that time. Going back to a copy older than that would leave pictures missing, so older copies are deleted too.
- An Item or Label points at a Project, not at its address, so moving a Project breaks no link.
- Database migrations run just before each deploy and may only add to the tables. Removing something waits for a later deploy, so a failed deploy cannot break the running site.
