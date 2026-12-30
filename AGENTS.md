# AGENTS.md

## Project identity

Web MVP for an iPhone-first gym training log: build a plan by hand, log every set with weight, reps, RIR and pain, and read progress back per muscle group.

**There is no AI in the product, and that is deliberate** — AI plan generation was evaluated and dropped (milestone M3, 2026-07-31). Plans come from a template catalog or the manual builder. Do not reintroduce AI-generated plans or AI-derived insight on any screen unless the user asks. Start at `docs/product/project-status.md` for where things stand and what constrains a new feature.

## Product rules

1. Keep MVP scope narrow: profile, baseline, plan generation, session execution, progression, measurements.
2. Spanish is the default UX language; English must remain supported.
3. Optimize active workout screens for iPhone first.
4. Do not add Apple Watch/native/offline features until explicitly prioritized.
5. Do not treat users as beginners; testers are intermediate recreational lifters.
6. Pain-aware progression is mandatory. Aggressive progression must not ignore pain.
7. Every set log must preserve kg, reps, RIR, pain score, and optional notes.

## Engineering rules

1. Use TypeScript strict mode.
2. Add tests for behavior changes.
3. Keep changes vertical and small.
4. Prefer deterministic validation/guardrails around AI output.
5. Never commit secrets or `.env*` files.
6. Use conventional commits.
7. **Code lands through a pull request, never straight to `main`.** Branch as
   `<type>/<short-kebab-summary>`, run `lint && typecheck && test && build`
   before committing, and open the PR with `/pr`. Docs-only changes are the
   exception and go direct.
8. **Merging to `main` deploys to production automatically.** Treat a merge as
   a deploy: never merge a PR you were not asked to merge, and never merge
   while a workout session may be in progress (`status = 'active'`).
9. Every PR gets a Vercel preview URL. Report it alongside the PR link — it is
   the only way the work can be checked on a real iPhone, and this project has
   shipped a bug that every local check passed and a device caught in minutes.
10. Express domain rules in intention-revealing functions. Before adding a
    comment to explain a block, extract the operation or predicate and name
    it for the decision it makes. Keep simple expressions inline when clear.
    Use tests to demonstrate edge cases. Reserve comments for non-obvious
    constraints or tradeoffs that names and tests cannot convey.
11. Record durable decisions and lessons in `docs/product/implementation-log.md`
    only when they will inform a future change. Explain the problem, why the
    choice matters, and what could change it. Keep routine validation, merge
    details and device lists in the PR.

## Review

- For each new explanatory comment, check whether a named function or clearer
  variable would make it redundant. Refactor before merging when it would.
- Skip documentation updates when the change teaches no new lesson and
  leaves existing guidance accurate.
