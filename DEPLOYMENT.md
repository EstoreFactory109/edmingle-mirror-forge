# Deployment & Operations

## Why reminders were being missed

WhatsApp class reminders fire **30 and 15 minutes before** each class, driven by
`node-cron` inside the background worker. If the process isn't running at that
minute, the reminder is **silently skipped** — `node-cron` does not replay ticks
missed while the machine was asleep or the process was down.

The reminders were running on a laptop (`pnpm dev`) that slept overnight, so a
7:00 AM class never got its 6:30 / 6:45 AM reminders. The code, data, MSG91
delivery, and the `class_reminders` toggle were all confirmed correct.

**The fix is operational: run the worker on an always-on host, in IST, with
auto-restart.** Nothing in the reminder logic needs to change.

## Process roles (`APP_ROLE`, see `server/src/index.ts`)

| Role     | HTTP API | Background automations | How many |
|----------|----------|------------------------|----------|
| `worker` | no       | **yes** (node-cron)    | exactly **1** |
| `api`    | yes      | no                     | as many as needed |
| `all`    | yes      | yes                    | dev / single-box only |

Run **exactly one** worker. `WORKER_LEADER_LOCK=true` (a Mongo lock) prevents
double-sends if a second worker is ever started by mistake.

## Deploy checklist

1. **Build:** `pnpm build` (produces `server/dist`).
2. **Env (`server/.env` on the host):**
   - `MSG91_AUTH_KEY` — a **valid** key (an expired key returns 401 and every
     send fails). Also `MSG91_WA_INTEGRATED_NUMBER` and the `MSG91_WA_*_TEMPLATE`
     names. Note these were absent and should be added if their automations are
     used: `MSG91_WA_RENEWAL_EXPIRED_TEMPLATE`, `MSG91_WA_VIDEO_SELECTION_TEMPLATE`,
     `MSG91_WA_QA_FORM_TEMPLATE`.
   - `MONGODB_URI`, `DB_NAME`, and the rest of the app config.
3. **Timezone — mandatory:** run every process with `TZ=Asia/Kolkata`. Schedules
   store IST wall-clock times (e.g. `07:00`) and the reminder loop compares them
   against the process's local time. Cloud VMs default to **UTC**, which would
   fire reminders 5h30m off. `ecosystem.config.cjs` sets this for you.
4. **Run 24/7 with restart** — pm2:
   ```bash
   npm i -g pm2
   pnpm build
   pm2 start ecosystem.config.cjs   # starts p101-worker (+ p101-api)
   pm2 save && pm2 startup          # survive host reboots
   ```
   Or the raw scripts: `pnpm start:worker` (and `pnpm start:api`).
5. **Verify after deploy:**
   - `pm2 logs p101-worker` shows "Background automations started (role=worker)".
   - `pnpm whatsapp:logs` shows recent successful sends.
   - Watch one real class window: a `class_remainder` send should appear ~30 and
     ~15 min before start time.

## Quick diagnostics

- `pnpm whatsapp:logs` — recent WhatsApp send audit (success/failure + error).
- `pnpm diag:reminders` / `pnpm diag:today` — schedule/reminder diagnostics.
