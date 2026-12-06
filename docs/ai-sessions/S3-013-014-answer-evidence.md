\# S3-013 / S3-014 – Supporting Evidence and Matching Reviews



\*\*Tool:\*\* Claude Code (claude.ai/code)

\*\*Dates:\*\* 2026-12-04 to 2026-12-05

\*\*Tickets:\*\* S3-013 (#93), S3-014 (#94)



\## Prompts and responses (trimmed)



1\. \*\*Prompt:\*\* "do ticket 13 and 14"

&#x20;  \*\*Response:\*\* Proposed extending the `/analyze` response with `evidence` and

&#x20;  `matchingReviewIds`, then gave backend edits to `qaService.js`, updated route

&#x20;  tests, new service tests, and frontend changes to `useAskQuestion`, `AskPanel`

&#x20;  and the workspace page, with explanations for each part.



\## Kept, changed, or rejected

\- \*\*Kept:\*\* the explanation of every part.

\- \*\*Design decisions:\*\*

&#x20; - Evidence quotes come only from excerpts the backend already verifies appear

&#x20;   word for word in a saved review (`checkBatch`), so nothing is fabricated.

&#x20; - Each quote keeps its `reviewId` and the stored rating, so it can be traced to

&#x20;   a real persisted review. Reviewer names are looked up from the product's saved reviews.

&#x20; - Up to 5 quotes, one per review, spread across themes, direct themes first.

&#x20; - Matching reviews are collapsed by default and labeled separately from the

&#x20;   complete Saved reviews list. IDs not in the active product's saved reviews are ignored.

&#x20; - Out-of-scope answers keep the same shape (`{ answer, outOfScope: true }`).

\- \*\*Changed existing tests:\*\* two exact-shape assertions in `analyzeProduct.test.js`

&#x20; now include the new fields.

\- \*\*Not changed:\*\* the written answer text, the Gemini prompt, no new dependencies,

&#x20; no changes to `package-lock.json`.



\## Verification

\- Backend `npm test`: all passed. Frontend `npx vitest run`: all passed. Lint and Prettier on changed files: passed.

\- \*\*AI-22 (tests catch bugs):\*\*

&#x20; - Backend: removed the duplicate-review check in `pickEvidence`; "never quotes the same review twice" failed. Restored, all passed.

&#x20; - Frontend: removed `.filter(Boolean)` in `MatchingReviews`; "only lists matches that exist in the saved reviews" failed. Restored, all passed.

\- \*\*AI-23 (manual check in the running app):\*\*

&#x20; 1. Asked "What do customers complain about the most?" on a 24-review product. The answer showed 2 supporting quotes with star ratings, reviewer names and themes, and the quotes matched the review text.

&#x20; 2. "Show matching reviews (2)" opened the two full reviews; "Hide matching reviews" closed them.

&#x20; 3. An off-topic question returned the out-of-scope reply with no evidence and no matching-reviews button.



\## Coordination

\- Shared the new `/analyze` response shape with the S3-006 (Q\&A history) owner,

&#x20; since saved history will need to store `evidence` and `matchingReviewIds`.

