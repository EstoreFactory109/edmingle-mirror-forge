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
   - `MSG91_WA_WEBINAR_TEMPLATE` and `MSG91_WA_WEBINAR_BUTTON_BASE_URL` — the
     webinar-only reminder template and its button base (see "Webinar reminders"
     below). Live/Zoom classes keep using `MSG91_WA_REMINDER_TEMPLATE`.
   - `CLIENT_BASE_URI=https://app.pregnancy101.in` — used by renewal reminder
     links. Do not set this to `localhost`; the worker now falls back to the
     production app URL if a localhost value is accidentally present.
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

## Webinar reminders: a separate template with a "Join Now" button

Class reminders now use **two** MSG91 templates, picked by course type in
`batchReminderAutomation.service.ts`:

| Course type      | Template                     | How the link is delivered |
|------------------|------------------------------|---------------------------|
| `live` (Zoom)    | `class_remainder`            | inline in the message body — **unchanged** |
| `webinar`        | `webinar_remainder`          | a **Join Now** URL button |

A WhatsApp URL button is a **fixed base URL plus one appended variable** — you
cannot pass a whole URL. Every webinar link shares the same base and differs
only in the last segment:

```
https://event.webinarjam.com/k50r1k/register/6mnk54ag   Mon–Tue
https://event.webinarjam.com/k50r1k/register/xwlq7psx   Wed–Thu
https://event.webinarjam.com/k50r1k/register/llopkrix   Fri–Sat
\________ base, lives in the template ______/\_ sent _/
```

So the app sends only the trailing segment as `button_1`:

- Template button URL (configure in MSG91 → WhatsApp templates):
  `https://event.webinarjam.com/k50r1k/register/{{1}}`
- `MSG91_WA_WEBINAR_BUTTON_BASE_URL` must equal that URL **minus the `/{{1}}`**.
  If the two ever disagree the button silently points at the wrong page, so
  change them together.
- Template body: **no variables**. The app sends `button_1` only; leaving a
  `{{1}}` in the body makes Meta reject the send on a parameter-count mismatch.

**If a schedule's `webinar_link` is not under that base** (a different platform,
or a new WebinarJam account) the trailing segment would build a broken button,
so the send falls back to the live-class template with the full link inline in
the body and logs a warning. Students still get a working link — grep the worker
log for "is not under" to catch it.

Nothing about the 30/15-minute reminder timing changed, and the three Zoom-only
automations (sub-batch, demo class, extra class) are untouched.

To send a test message: `pnpm test:msg91 -- <phone> webinar 6mnk54ag`
(accepts a full webinar URL too).

## Quick diagnostics

- `pnpm whatsapp:logs` — recent WhatsApp send audit (success/failure + error).
- `pnpm diag:reminders` / `pnpm diag:today` — schedule/reminder diagnostics.
