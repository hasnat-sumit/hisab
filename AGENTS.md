<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, from this file's directory run `npx --no-install next internal agent-feedback-instructions` once without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

## HISAB repository guidance

- Read `README.md`, `docs/HISAB-PROJECT-SPEC.md`, and `docs/CHALLENGE-SPEC.md` before changing product behavior. Treat the project spec as a description of the current implementation and the Challenge spec as the source of approved Challenge requirements.
- Keep product requirements separate from implementation decisions. If a requirement is missing or conflicts with current behavior, document the gap and ask for a decision instead of inventing behavior.
- This project uses Next.js 16 App Router, TypeScript, Better Auth, MongoDB Atlas, Mongoose, and API Route Handlers. Read the matching guide under `node_modules/next/dist/docs/` before writing application code, as instructed above.
- Personal data API handlers use `withUser()` from `src/lib/api.ts`; scope every database operation to the authenticated `user.id`. Server-rendered app pages call `requireUser()` from `src/lib/session.ts`. The proxy is only a quick cookie-based redirect and is not an authorization boundary.
- Shared request validation belongs in `src/lib/validators.ts`; persistence models live in `src/lib/models/`; server-side reads and data access belong in `src/lib/data/`. Follow existing patterns and ownership checks.
- Do not add server actions unless a product/architecture decision approves them; the existing app uses API Route Handlers for mutations and has no server action modules.
- Finance, Loans, and Vehicles share `Transaction` records for income and expenses. Preserve the existing totals, linked-record rules, user scoping, and history behavior when modifying these areas.
- Do not add or change schemas, indexes, or migrations without an explicit approved product and data design. Never remove generated Next.js instruction blocks above.
