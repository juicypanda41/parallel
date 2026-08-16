# Parallel

Turn one real-world goal into three testable plans, compare their tradeoffs, and merge the strongest decisions.

Parallel is a decision-planning web application built for the General Innovation track of the Impact Forge Summer 2026 Hackathon. A user describes a project in ordinary language, and Parallel converts it into three comparable strategies with shared decision categories, measurable consequences, and preserved branch history.

## The problem

Planning tools usually record one chosen plan. They do not make it easy to explore several plausible approaches, understand exactly where they differ, or combine the strongest decisions without overwriting earlier work.

This matters for students, community organizers, small teams, clubs, and nonprofit projects. Their plans often change when budgets, attendance, staffing, safety, weather, or access constraints change. A list of tasks does not show how one changed assumption affects the rest of the plan.

## The approach

Parallel applies software branching ideas to real-world decisions:

- A project starts with a practical baseline.
- A cautious branch reduces exposure to risk.
- An ambitious branch pursues greater impact.
- Every branch uses the same decision categories so comparisons remain meaningful.
- Each branch preserves the decisions it started from.
- A three-way merge identifies true conflicts and lets the user select the preferred choice.

The fresh part is the combination of structured AI planning, deterministic quality scoring, and version-control-style branch history. Gemini proposes the decision matrix, but application logic controls IDs, ancestry, comparisons, metrics, validation, and merging.

## What users can do

1. Describe a real project and optionally provide a maximum budget.
2. Generate three personalized plans through the Gemini pipeline.
3. Inspect cost, reach, and risk for each branch.
4. Edit decisions without changing the branch they came from.
5. Fork any route into another alternative.
6. Compare two routes decision by decision.
7. Merge selected choices into a new branch using a three-way comparison.
8. Save several projects in the browser.
9. Share a read-only plan through a self-contained URL.
10. Export the active route as JSON.

Campus Pulse is the only built-in example. It demonstrates how an outdoor student festival can branch into indoor and hybrid alternatives when weather risk changes.

## AI and compute pipeline

Parallel does not make a single unrestricted text-generation request. It uses a staged inference pipeline:

1. **Constraint analysis:** Gemini extracts the objective, audience, constraints, success measures, risks, and non-negotiable requirements into a bounded schema.
2. **Branch synthesis:** Gemini converts that brief into baseline, cautious, and ambitious choices across five to seven shared decision categories.
3. **Deterministic quality gate:** Original server logic scores branch distinction, category uniqueness, budget compliance, cautious risk, ambitious reach, and explanation quality.
4. **Conditional correction:** If the draft score is weak, Gemini receives only the failed checks and the validated draft for one focused revision.
5. **Project construction:** The server assigns IDs, ancestry, base snapshots, and stable decision identifiers. The model never controls application identity or history.

Every model response must pass a Zod schema before it can enter application state. The final project also has to pass the deterministic acceptance threshold.

## Architecture

```mermaid
flowchart TD
    A["Project description and optional budget"] --> B["POST /api/generate-plan"]
    B --> C["Origin, header, body, and rate-limit checks"]
    C --> D["Gemini constraint analysis"]
    D --> E["Validated planning brief"]
    E --> F["Gemini branch synthesis"]
    F --> G["Validated plan matrix"]
    G --> H["Deterministic quality scoring"]
    H -->|"Score needs work"| I["Focused Gemini correction"]
    I --> H
    H -->|"Accepted"| J["Server IDs, ancestry, and snapshots"]
    J --> K["Project stored in browser"]
    K --> L["Fork, compare, merge, share, and export"]
```

### Request path

```text
Browser
  -> Next.js Route Handler
  -> request validation and hashed-IP rate limit
  -> Google Gemini through the Vercel AI SDK
  -> Zod structured-output validation
  -> deterministic quality scoring
  -> internal Project conversion
  -> browser localStorage
```

## Project structure

```text
src/
  app/
    api/generate-plan/route.ts   HTTP validation and safe responses
    share/page.tsx               Read-only shared-plan route
    layout.tsx                   Application metadata and root layout
    page.tsx                     Main application entry point
  components/
    parallel-app.tsx             Planning workspace and dialogs
    parallel-app.module.css      Main scoped interface styles
    shared-plan-viewer.tsx       Read-only shared-plan interface
  lib/
    ai/
      contracts.ts               Request and response contracts
      generate-project.ts        Multi-stage inference orchestration
      plan-quality.ts            Deterministic scoring logic
      plan-quality.test.ts       Focused quality-gate tests
      plan-schema.ts             Structured matrix and project conversion
      planning-brief.ts          Constraint-analysis schema
      prompts.ts                 Bounded prompts for each stage
    merge.ts                     Comparison and three-way merge logic
    plans.ts                     Core project, branch, and decision types
    rate-limit.ts                Local and distributed request limiting
    share.ts                     Self-contained share encoding
    use-persistent-project.ts    Versioned browser persistence
```

## Technology

| Layer | Choice | Purpose |
| --- | --- | --- |
| Web framework | Next.js 16 App Router | UI, routing, and server API |
| Interface | React 19 and CSS Modules | Interactive workspace with locally scoped styling |
| Language | TypeScript | Typed project, branch, API, and pipeline contracts |
| Inference | Google Gemini | Constraint extraction and structured plan generation |
| AI integration | Vercel AI SDK | Provider integration, structured output, retries, and timeouts |
| Validation | Zod | Request validation and model-output schemas |
| Rate limiting | Upstash Redis or local memory | Sliding-window production limits and local fallback |
| Persistence | Web Storage API | Multiple local projects without requiring an account |
| Testing | Node test runner | Deterministic quality-gate tests |

## Local setup

### Requirements

- Node.js 20 or newer
- npm
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

### 1. Install dependencies

```bash
npm install
```

If Windows PowerShell blocks `npm.ps1`, use the Windows command wrapper:

```powershell
npm.cmd install
```

### 2. Create the local environment file

Copy `.env.example` to `.env.local`.

macOS or Linux:

```bash
cp .env.example .env.local
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Add a newly created Gemini key:

```env
GEMINI_API_KEY=your_new_key
GEMINI_MODEL=gemini-3.5-flash
GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite
```

Do not prefix the key with `NEXT_PUBLIC_`. Next.js exposes variables with that prefix to browser JavaScript. Do not paste a key into chat, source code, an issue, or a commit. Revoke and replace any key that has been shared.

### 3. Start the application

```bash
npm run dev
```

On Windows systems that block PowerShell scripts:

```powershell
npm.cmd run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 4. Test generation

Select **Generate** and use this example:

> Plan a student-run system that turns unused classrooms after school into spaces for tutoring, club meetings, quiet study, and community workshops. The school has limited staff supervision and wants to serve at least 200 students per month.

Enter `3000` as the maximum budget. A successful response creates three branches with aligned decision categories.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Server-only Google Gemini credential |
| `GEMINI_MODEL` | No | Primary Gemini model identifier, defaulting to `gemini-3.5-flash` |
| `GEMINI_FALLBACK_MODEL` | No | Backup model used for provider outages, quota limits, and invalid structured output |
| `UPSTASH_REDIS_REST_URL` | No | Upstash Redis REST endpoint for distributed limits |
| `UPSTASH_REDIS_REST_TOKEN` | No | Upstash Redis REST credential |
| `KV_REST_API_URL` | No | Alternate Redis URL supported by the limiter |
| `KV_REST_API_TOKEN` | No | Alternate Redis token supported by the limiter |

Without Redis variables, the application uses an in-memory limiter. That is appropriate for local development. Production instances should use a shared Redis limit so every server observes the same request count.

## API contract

### `POST /api/generate-plan`

Required headers:

```http
Content-Type: application/json
X-Parallel-Request: generate-plan
```

Example body:

```json
{
  "description": "Plan a neighborhood repair workshop with clear safety, staffing, and budget constraints.",
  "budget": 2500
}
```

Successful responses include the internal project, request ID, and pipeline metadata:

```json
{
  "project": {
    "name": "Neighborhood Repair Workshop",
    "budget": 2500,
    "branches": []
  },
  "meta": {
    "provider": "Google Gemini",
    "stages": 3,
    "revisionApplied": false,
    "qualityScore": 95,
    "durationMs": 12000
  },
  "requestId": "generated-request-id"
}
```

The abbreviated example omits branch contents. Real responses contain exactly three fully populated branches.

## Error handling

The server returns small, safe errors with request IDs. It does not return prompts, API keys, raw provider responses, or stack traces.

| Status | Meaning |
| --- | --- |
| `400` | Invalid description, budget, or JSON |
| `403` | Origin or application header could not be verified |
| `413` | Request body exceeds the 4 KB limit |
| `429` | Four generations were already requested in the ten-minute window |
| `502` | Gemini or the quality pipeline could not produce an acceptable plan |
| `503` | The server does not have a Gemini key configured |

A Gemini provider `503` can also surface as a safe generation failure. Retrying after a short delay is appropriate when Google is temporarily unavailable.

## Security and privacy

- The Gemini key is read only inside server code.
- The key is never included in the browser bundle or API response.
- `.env*` files are ignored except for the empty `.env.example` template.
- Requests from other browser origins are rejected.
- A custom application header is required.
- Client IP addresses are hashed before rate-limit storage.
- Generation is limited to four requests per IP every ten minutes.
- Request bodies are limited to 4 KB.
- Descriptions are limited to 2,000 characters.
- Prompts treat the description as untrusted data.
- Structured model responses are validated before use.
- Deterministic checks reject structurally weak plans.
- Responses use `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.
- Global headers deny framing and unnecessary browser permissions.
- Error logs contain request IDs and error classes, not user descriptions or credentials.

Project descriptions are sent to Google Gemini. Users should not submit confidential, personal, regulated, or identifying information.

## Persistence and sharing

Projects are stored in the current browser through localStorage. No account or database is required for the prototype.

The Share action creates a read-only URL whose hash contains a compact project snapshot. URL fragments are not included in normal HTTP requests, so the server does not receive the shared snapshot during navigation. Anyone holding the complete URL can still read its contents, so shared plans should not contain private information.

## Verification

Run all checks before submitting:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Current automated tests cover:

- Acceptance of a distinct plan that respects budget, risk, and reach
- Rejection of alternatives that repeat the baseline
- Detection of branch costs above the requested budget

The production build should report `/api/generate-plan` as dynamic and `/` plus `/share` as static routes.

## Demo path

A concise hackathon demonstration can follow this order:

1. Open the Campus Pulse example and explain the weather constraint.
2. Compare the outdoor and indoor routes.
3. Show that edits affect only the active branch.
4. Merge selected choices into a new route.
5. Generate a new project from the classroom-sharing prompt.
6. Point out the returned quality score and conditional correction stage.
7. Export or share the final route.

This sequence demonstrates the real problem, original branching approach, working AI pipeline, and functional product in under three minutes.

## Hackathon alignment

Parallel fits the General Innovation track as a full-stack productivity tool for planning under uncertainty.

- **Code Structure and Quality:** AI contracts, prompts, schemas, orchestration, scoring, rate limiting, merge logic, persistence, and UI are separated into focused modules. Errors are typed and safely translated at the route boundary.
- **API and Compute Integration:** Gemini performs constraint analysis and branch synthesis. A deterministic quality stage conditionally triggers a focused correction inference.
- **Documentation and Setup:** This README contains local setup, environment variables, architecture, API behavior, security, verification, demo instructions, and primary-source references.
- **Innovation and Approach:** Parallel combines structured inference with version-control-style branching and a real three-way merge for ordinary plans.
- **Utility and Impact:** Students and small organizations can compare feasible alternatives before spending money or committing people.

The event requires a public repository, a video under three minutes, and a written technical overview. Its judging criteria emphasize technical execution, originality, utility, and presentation. See the official [Impact Forge Summer 2026 page](https://impactforge26.devpost.com/).

## Known limitations

- Browser storage does not synchronize across devices.
- Shared links are readable by anyone who receives the full URL.
- The local rate limiter resets when the local server restarts.
- Gemini availability and free-tier quotas can temporarily interrupt generation.
- Model output is planning assistance, not professional legal, medical, financial, or safety advice.
- Metrics are estimates based on the generated plan and should be reviewed by the user.

## Possible next steps

- Accounts and encrypted cloud synchronization
- Team comments and branch review history
- User-defined scoring weights
- Constraint changes that automatically flag affected decisions
- Provider fallback when Gemini is temporarily unavailable
- Evaluation datasets for measuring branch distinction and plan feasibility
- Accessible export formats for reports and presentations

## References

1. [Impact Forge Summer 2026 Hackathon](https://impactforge26.devpost.com/) for the General Innovation scope, submission requirements, and judging criteria.
2. [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) for the server API pattern used by `/api/generate-plan`.
3. [Next.js Environment Variables](https://nextjs.org/docs/app/guides/environment-variables) for server-only variables and `NEXT_PUBLIC_` behavior.
4. [Vercel AI SDK structured output](https://ai-sdk.dev/docs/reference/ai-sdk-core/output) for typed `Output.object` generation and validation.
5. [Vercel AI SDK `generateText`](https://ai-sdk.dev/docs/reference/ai-sdk-core/generate-text) for model calls, retries, output configuration, and timeouts.
6. [Google Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) for schema-constrained Gemini responses.
7. [Upstash rate-limiting algorithms](https://upstash.com/docs/redis/sdks/ratelimit-ts/algorithms) for the sliding-window production limiter.
8. [Web Storage API](https://developer.mozilla.org/docs/Web/API/Web_Storage_API) for browser-side project persistence.
