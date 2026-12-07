# S3-006: Persist Questions and ReviewLens Responses

- **Tool:** OpenAI Codex / ChatGPT
- **Date:** 2026-12-03–04
- **Ticket:** S3-006
- **Branch:** `feature/S3-006-persist-qa-history`

## Prompts and responses (trimmed)

1. **Prompt:** Invoke `$superpowers:brainstorming` for S3-006; read `docs/`, `AGENTS.md`, and the ticket's Outcome and Technical Guidance; ask how it connects to S3-003 Save As. **Response:** Found that Q&A existed only in React state. S3-003 copied reviews but omitted history because none was persisted. S3-006 requires reopening an analysis with its earlier questions and answers.
2. **Prompt:** Prefer a Save As copy with an empty Q&A conversation. **Response:** Confirmed that the original retains its history and each copy persists its own future exchanges.
3. **Prompt:** Supplied the Sprint 3 live demo and demonstration goals, including reopening saved analyses with Q&A and switching between analyses. **Response:** Clarified that the Ask tab must restore multiple prior exchanges after logout and show history for the selected analysis only.
4. **Prompt:** Asked whether persistence means a question remains after leaving the page and logging back in. **Response:** Confirmed that both question and ReviewLens answer should reappear when that same analysis is reopened.
5. **Prompt:** Chose to keep earlier Q&A after re-ingestion. **Response:** Proposed labeling earlier answers as based on older reviews, without promising that references to replaced review rows will resolve.
6. **Prompt:** Chose a separate record per completed question/answer, and declined to retain old datasets solely to preserve links. **Response:** Recommended an owner-associated exchange record with a timestamp and dataset identity.
7. **Prompt:** Chose to keep completed “Outside these reviews” responses in history and keep history visible while reviews are expired. **Response:** Included out-of-scope responses and disabled only new questions when reviews are unavailable.
8. **Prompt:** Approved the design and requested `$superpowers:writing-plans`, including repository guidance, a simple implementation, a feature branch, and this AI session record starting from brainstorming. **Response:** Wrote the design and task plan.
9. **Prompt:** Requested pulling the latest merged `main` before creating the feature branch, and requested no commits, push, or PR; provide proposed file groups and commit messages for manual use. **Response:** Updated the plan accordingly.
10. **Prompt:** Approved `$superpowers:executing-plans`. **Response:** Fast-forwarded `main` to `240879a`, created `feature/S3-006-persist-qa-history`, and implemented owner-checked Q&A storage, history retrieval, Ask tab restoration, dataset labeling, and deletion cleanup with tests. All changes remain uncommitted.
11. **Review response:** An independent read-only review found Firestore timestamp ordering, owner-scoped deletion, repeated full-history reads, Save As import identity, and malformed-row handling problems. **Response:** Moved history to an owned product subcollection, used Firestore ordered cursor pages, scoped cleanup by owner, retained the original import identity when pinning a shared dataset, and added regression tests. Minor UI findings about unknown versions, stale requests, and failed refreshes were also fixed.

## What was kept, changed, or rejected

- **Kept:** Per-analysis ownership, independent Save As review snapshots, and the existing answer API response shape.
- **Added:** Per-exchange persisted history, including out-of-scope responses and dataset identity. Earlier answers remain visible after re-ingestion or expiry.
- **Omitted:** Copying source Q&A into a Save As copy, per-exchange deletion, review-text duplication, and retention of old review datasets solely for historical links.

## Verification and review

- Backend: 19 suites and 282 tests passed; lint passed.
- Frontend: 35 files and 229 tests passed; lint had no errors, and build passed. Changed frontend files passed Prettier check.
- Frontend `format:check` reported 46 pre-existing files outside the changed S3-006 files.
- Firestore pagination methods were checked against the official Firebase cursor documentation. No secrets, real user data, live provider requests, commits, push, or PR were used.
