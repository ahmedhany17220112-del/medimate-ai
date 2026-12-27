# MEDIMATE AI — Your Health, Connected to Your Family

Smart medication management for seniors and their families: caregiver dashboard, senior Arabic voice-first view, family-code linking (no email needed for parents), medication CRUD + daily history, help alerts, prescription/medicine AI scan with human review, and a DB-grounded AI assistant (Arabic/English, text + voice).

## Run
React frontend + tRPC/Express server + MySQL (Drizzle migrations in `drizzle/`).

```bash
pnpm install
pnpm db:push     # generate + apply Drizzle migrations
pnpm dev         # development server
pnpm build && pnpm start   # production
```

## Supabase port
`supabase/schema.sql` creates the equivalent PostgreSQL tables. To move to Supabase: create a project, run that SQL, enable Row Level Security with policies scoped to `caregiver_id` / linked `senior_user_id`, use Supabase Auth for caregivers + Storage buckets for prescription/medicine images, and replace the Drizzle layer with Supabase queries / Edge Functions. Never put service-role keys in the frontend.

## AI keys
The server calls an OpenAI-compatible chat-completions API. Set these server-side only:

- `AI_API_URL` — base URL of the provider (e.g. `https://api.openai.com/v1`)
- `AI_API_KEY` — your API key

Model selection happens at runtime via `listLLMModels()`. If AI is unavailable the app shows a clear error and keeps all medication data usable.

## Environment
- `DATABASE_URL` — MySQL connection string
- `JWT_SECRET` — session signing secret
- `APP_PROJECT_ID`, `OAUTH_API_URL`, `OAUTH_PORTAL_URL`, `API_BROWSER_KEY` — optional platform/OAuth values

## Voice
Uses the browser Web Speech API (Arabic `ar-EG`): text-to-speech always available where supported; speech-to-text needs Chrome/Edge — other browsers show a typing fallback message. A manual confirm button always exists; voice alone never proves ingestion.

## Safety
MEDIMATE never diagnoses, changes doses, or advises repeating a dose. Confirmations are records, not medical proof. Always follow your doctor/pharmacist.
