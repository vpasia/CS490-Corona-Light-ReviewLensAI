# S3-008: Clear Q&A History (backend and frontend)

- **Tool:** Claude (claude.ai)
- **Date:** 2026-12-06
- **Ticket:** S3-008
- **Branch:** S3-008-clear-qa-history

## Prompts and responses (trimmed)

### 1. Checking what existed
**Prompt (summary):** Confirmed from origin/main that S3-006 and S3-007 had merged and shared the real storage shape: Q&A exchanges live in `products/{productId}/qaExchanges` (fields `userId`, `productId`, `question`, `answer`, `outOfScope`, `datasetVersion`, `createdAt`), saved by `qaHistoryService.js` and listed by `GET /api/products/:productId/qa-history`.
**Response (summary):** Claude proposed `DELETE /api/products/:productId/qa-history`. It checks ownership first, then deletes only that product's `qaExchanges` documents in batches of 400, and is safe to repeat. The product, source URL, shared reviews and import history are never touched (S3-BR-012). Because other work was in progress in my main folder, Claude had me use a separate Git worktree so nothing there was switched or overwritten.

### 2. Building it
**Prompt (summary):** Asked for complete files as paste-ready PowerShell blocks.
**Response (summary):** Claude added a `qaHistoryClearService`, a controller and a route (one anchored patch to `productRoutes.js`), with service-level and route-level tests: owner clears and gets a count, nothing else changes, another product's history is untouched, repeat is safe, another user's or a missing or being-deleted product returns the same 404 and deletes nothing, missing or invalid token, and a slash in the product ID. The frontend adds a "Clear Q&A history" action with a confirmation dialog, kept separate from "Delete product". Code omitted; see the PR files.

## What was kept, changed, or rejected
- **Kept:** all files and tests, after I read them and could explain them. I tried it by hand in the running app.
- **Changed:** nothing beyond running Prettier.
- **Rejected:** deleting anything outside `qaExchanges`, and reformatting `productRoutes.js` (it already fails Prettier on main).
- **Known limit:** if an answer is still being generated while history is cleared, it is saved just afterwards and will reappear.
- **Secrets / user data:** none included.

## Review notes
- This touches Firestore access and authorization, so it needs the AI-29 security checklist and two human approvals.