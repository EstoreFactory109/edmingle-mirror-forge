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
     below). Live (Zoom or Google Meet) classes keep using `MSG91_WA_REMINDER_TEMPLATE`.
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

## Live-class meetings: Zoom or Google Meet (`MEETING_PROVIDER`)

New meetings are created by whichever provider `MEETING_PROVIDER` names (`zoom`,
the default, or `meet`). Recordings are fetched by the provider that CREATED the
meeting, detected from its id (Meet ids start with `spaces/`), so flipping the
switch never strands a recording. Roll back by setting `MEETING_PROVIDER=zoom`.

Google Meet has two auth modes. The OAuth one is used when its refresh token is set:

- **OAuth refresh token (use this when one Workspace account hosts everything).**
  `support@estorefactory.com` approves access once with
  `server/src/scripts/get-meet-refresh-token.ts`; every space is then owned by
  that account and every recording lands in its Drive. Env:
  `GOOGLE_MEET_OAUTH_CLIENT_ID`, `GOOGLE_MEET_OAUTH_CLIENT_SECRET`,
  `GOOGLE_MEET_OAUTH_REFRESH_TOKEN`, `GOOGLE_MEET_HOST_EMAIL`. In Google Cloud use
  an **Internal** consent screen (otherwise the refresh token dies after 7 days,
  as the Gmail integration found) and a **Desktop app** OAuth client.
- **Service account with domain-wide delegation** — needs a super-admin and can
  only impersonate users inside that Workspace domain. Env:
  `GOOGLE_MEET_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_MEET_SERVICE_ACCOUNT_KEY`.

`GOOGLE_MEET_HOST_EMAIL` overrides the per-class host email. The
`@pregnancy101.in` hosts are not Workspace users and cannot own a Meet space, so
with Meet every class is hosted by the one configured account.

- `GOOGLE_MEET_ACCESS_TYPE` — `OPEN` (default; anyone with the link joins, like
  Zoom), `TRUSTED` or `RESTRICTED`.
- Scopes: `meetings.space.created`, `meetings.space.readonly`, `drive`.
- Recording needs a Workspace edition that includes Meet recording (Business
  Standard or higher). Without it links still work, recordings do not.

Differences students and trainers will see: Meet has no host link and no
meeting password, so `zoom_start_url` and `zoom_join_url` both hold the same Meet
URL and the password fields stay empty (the password UI is already conditional).
Trainers get host controls only if they are the space owner or a co-host.

Cutover: deploy after the 11 PM link cleanup on a day without live classes, set
the Meet env vars, then run the demo-room seed (dry run first):
`pnpm exec cross-env DOTENV_CONFIG_PATH=server/.env tsx server/src/scripts/seed-permanent-meet-room.ts`
(add `--apply` to write; it writes to the DB `server/.env` points at). Then set
`MEETING_PROVIDER=meet` and restart.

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
