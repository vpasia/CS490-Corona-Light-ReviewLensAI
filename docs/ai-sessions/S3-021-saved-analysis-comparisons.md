# S3-021: Saved analysis comparisons

**Tool:** OpenAI Codex  
**Date:** 2026-12-06  
**Status:** Local implementation in progress; no commit, push, or PR created.

This is a sanitized, relevant transcript of the S3-021 brainstorming and implementation direction. User messages are preserved where available; assistant responses are summarized from the agreed design rather than presented as a verbatim export.

## Ticket scope

**S3-021 outcome:** A user can select two analyses they own, create a named comparison, and reopen that comparison later.

This session was narrowed to S3-021 only. S3-022 covers reopening and inspecting useful information from both analyses. S3-023 covers ownership across the lifecycle, listing/deletion behavior, unavailable analyses, and broader lifecycle tests. The implementation plan for S3-021 keeps those later-ticket screens and operations out of scope while establishing the saved relationship they need.

## Brainstorming conversation

**User:** "THere is new ticket for this new feature for ReviewLensAI ... Example 3 - Saved Analysis Comparison ... [allow a user to select two analyses they own, create a named comparison, and reopen it later]. ... Read its Outcome and Technical Guidance and understand its goal, lets checkout to a feature/ branch named appropriately and begin $superpowers:brainstorming for this ticket."

**Assistant (summary):** Identified the requested feature as S3-021, checked the related ticket context, and began defining an appropriately scoped saved-comparison design.

**User:** "There are three tickets for this Feature, this one S3-021, S3-022, and S3-023. I will paste the outcome and technical guidance for S3-022 and 23."

**User supplied S3-022:** Reopen a previously saved comparison and inspect useful information from both analyses; retrieve both analyses, show relevant metrics/findings/insights and similarities/differences, display comparison and analysis metadata, support navigation back to analyses, and communicate when data is unavailable.

**User supplied S3-023:** Securely access, manage, and delete saved comparisons; enforce ownership and access to both analyses; prevent unauthorized creation/view/deletion; define deleted/archived/inaccessible analysis behavior; test persistence, ownership, authorization, deletion, unavailability, and retrieval results.

**Assistant (summary):** Treated these as a three-ticket feature and used the supplied descriptions to draw boundaries: S3-021 creates and saves the owned relationship; S3-022 presents/reopens it; S3-023 manages and deletes it.

**User:** "what do you mean by preserve what each analysis contained when the comparison was created"

**Assistant (summary):** Explained the alternative between storing a snapshot of each review dataset at comparison creation time and keeping references to the analyses, then resolving their current datasets when the comparison is opened.

**User:** "Yes, showing the latest available results"

**Decision:** The comparison will reference analysis IDs; it will not snapshot review content or freeze dataset versions. Reopening is expected to use each analysis’s latest available dataset, subject to later-ticket handling when unavailable.

**User:** "Lets only plan for S3-021"

**Decision:** Keep planning and implementation to S3-021. No reopen/results screen, saved-comparison listing, rename, or delete action is included here.

**User:** "I think it must have reviews"

**Assistant (summary):** Clarified that both selected analyses should have usable review data before a comparison can be saved, with the backend responsible for checking readiness.

**User:** "Yes"

**Decision:** Require both analyses to have complete, nonempty, unexpired review datasets at save time. If an analysis has no current usable reviews, do not create the comparison and tell the user to import or reimport.

**User:** "comparisions collection"

**Decision:** Store comparison records in a top-level Firestore `comparisons` collection. Each record has an owner, name, the two analysis IDs, and a creation timestamp.

**User:** "approved, make the plan also read the docs/ files , to not push commit or raise a pr, to not overengineer"

**Assistant (summary):** Recorded the approved architecture and constraints in a design and implementation plan: review the project standards/security/UI docs before changes, follow existing layers and response conventions, avoid dependencies/config changes, keep the implementation minimal, and leave everything local without commit, push, merge, or PR.

## Agreed S3-021 design

- Add a creation form near the user's owned analyses, with a comparison name and two analysis selectors.
- Accept only `name`, `firstAnalysisId`, and `secondAnalysisId` from the client. Derive identity from the verified authenticated user on the server.
- Verify ownership of both analyses before reading their datasets. Do not reveal whether a foreign analysis exists; use the established not-found behavior.
- Require both current review datasets to be complete, nonempty, and unexpired when saving.
- Store references and metadata in the owner-scoped top-level `comparisons` collection; do not copy reviews or snapshots.
- Permit repeated pairs. Keep results/reopening and management/deletion for S3-022 and S3-023.
- Test persistence, validation, readiness failures, and cross-user isolation with fake data and mocked storage.

## Implementation record

The design and task plan are in `docs/superpowers/specs/2026-12-06-s3-021-saved-analysis-comparison-design.md` and `docs/superpowers/plans/2026-12-06-s3-021-saved-analysis-comparison.md`. Implementation changes are local on `feature/S3-021-saved-analysis-comparisons`. No commit, push, or pull request has been made. Verification details should be updated here once the implementation handoff is complete and final results are confirmed.

No secrets, tokens, or real user review content are included.
