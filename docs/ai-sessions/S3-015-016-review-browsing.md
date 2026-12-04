\# S3-015 / S3-016 – Browse and Filter the Review Dataset



\*\*Tool:\*\* Claude Code (claude.ai/code)

\*\*Dates:\*\* 2026-12-04

\*\*Tickets:\*\* S3-015 (#95), S3-016 (#96)



\## Prompts and responses (trimmed)



1\. \*\*Prompt:\*\* "Let's start with s-015"

&#x20;  \*\*Response:\*\* Added the reviewer/display name to each saved review and a

&#x20;  "Show N more" button that shows 20 reviews at a time, with 4 new tests.



2\. \*\*Prompt:\*\* "yes lets do s-016"

&#x20;  \*\*Response:\*\* Added a rating/date filter panel (pending selections, Apply,

&#x20;  Cancel, Clear filters), a pure `reviewFilters.js` helper module, and unit,

&#x20;  component and workspace-switching tests.



3\. \*\*Prompt:\*\* "what is the purpose of the describe line?"

&#x20;  \*\*Response:\*\* Explained how `describe` groups related tests.



\## Kept, changed, or rejected

\- \*\*Kept:\*\* The explanation of every part.

\- \*\*Decisions:\*\*

&#x20; - Filtering is client-side on the reviews the backend already returns for the

&#x20;   active product, so it cannot reach other products or other users' data and

&#x20;   never changes stored reviews.

&#x20; - Filters live inside the workspace, which is re-created per product, so they

&#x20;   reset when switching products.

&#x20; - The Review summary card (totals, average, CSV export) still shows the whole

&#x20;   dataset.

\- \*\*Fixed during my review:\*\* Prettier formatting after pasting.

\- \*\*Not changed:\*\* no backend files, no new dependencies, no changes to

&#x20; `package-lock.json`. Six files already failing Prettier on `main` were left alone.



\## Verification

\- `npx vitest run`: all tests passed. `npm run lint`: 0 errors. Prettier on my changed files: passed.

\- \*\*AI-22 (tests catch bugs):\*\*

&#x20; - S3-015: changed `reviews.slice(0, visibleCount)` to `reviews`; the two paging tests failed. Restored, all passed.

&#x20; - S3-016: changed `review.rating >= min` to `review.rating > min`; 6 tests failed. Restored, all passed.

\- \*\*AI-23 (manual check in the running app):\*\*

&#x20; 1. Product with 24 reviews: reviewer names shown; "Showing 20 of 24 reviews" and "Show 4 more" revealed the rest, then the button disappeared.

&#x20; 2. Choosing a filter without pressing Apply left the list unchanged and showed the pending-changes note.

&#x20; 3. Apply filtered the list and showed "Saved reviews (X of 24)" and the active filters; Cancel discarded pending changes; Clear filters returned all 24.



\## Ticket coverage

\- \*\*S3-015:\*\* rating, text and date (already shown); reviewer name added; incremental loading added.

\- \*\*S3-016:\*\* min/max rating, start/end date (when dates exist), inclusive ranges, AND logic, Apply / Cancel / Clear, matching count, active filters shown, paging on filtered results, no-match message (not an error), filters scoped to the active product. Cross-user isolation is enforced by the backend (`reviewService.test.js`, `PRODUCT\_NOT\_FOUND`).

