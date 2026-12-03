# S3-003: Save As a Separate Analysis

- **Tool:** OpenAI Codex / ChatGPT
- **Date:** 2026-12-03
- **Ticket:** S3-003
- **Branch:** `feature/S3-003-save-as-separate-analysis`

## Prompts and responses (trimmed)

1. **Prompt:** Read S3-003 in `Sprint3Issues.csv`, including its outcome and technical guidance, and brainstorm Save As. **Response:** Reviewed the current AnalysisTarget and shared ASIN review-cache model and proposed ways to give copies independent reviews.
2. **Prompt:** Use separate dataset snapshots so re-ingesting a copy cannot affect the original; choose the easier implementation. **Response:** Proposed a private saved review dataset per analysis. Save As copies the source's current imported reviews, while the shared cache can still supply reviews during import.
3. **Prompt:** Confirm that a copy is allowed only when reviews have already been imported. **Response:** Added a ready, complete dataset requirement. A missing, incomplete, expired, or foreign source cannot create a copy. The copy keeps the source dataset's original expiry time; Q&A history is omitted because it is not persisted.
4. **Prompt:** Read the `docs/` guidance, avoid overengineering, and keep the work local. Then execute the approved plan with native execution. **Response:** Implemented private review generations, a protected Save As API, and the workspace dialog. Kept the existing product identity and response conventions, used bounded writes, and added ownership and failure-path tests. No dependency or configuration changes were made.
5. **Review response:** A separate code review identified races between source rows and metadata, lost commit acknowledgements, private ingestion success before dataset publication, cleanup errors after successful publication, and an incomplete batch-failure test. **Response:** Fixed these issues and extended the tests. Dialog focus trapping and focus restoration remain open for review.

## What was kept, changed, or rejected

- **Kept:** Per-analysis private review snapshots, source and copy isolation during refresh and deletion, server-side ownership checks, Save As only for a ready imported dataset, and the existing 14-day expiry.
- **Changed:** The implementation uses a top-level `analysisReviews` collection keyed by product and dataset generation instead of nested review subcollections, avoiding new index or test-double configuration. Private re-imports fetch provider reviews, which adds a provider call but allows the new dataset and successful run to publish together.
- **Omitted:** Q&A history, since the app does not persist it. A general snapshot framework and unrelated migrations were not added.
- **Open:** The Save As dialog does not trap or restore keyboard focus. Manual browser testing remains to be done.

## Verification and review

- Backend: 18 suites and 274 tests passed; lint passed.
- Frontend: 28 files and 186 tests passed; lint and build passed. The API request test was confirmed to fail with an intentionally wrong endpoint and pass when restored.
- Frontend `format:check` still reports 43 pre-existing files outside S3-003. Changed frontend files were formatted.
- Firestore data access and ownership changes require two human security reviews before merge. No real user data, secrets, tokens, live database writes, or external messages were used in this session.
