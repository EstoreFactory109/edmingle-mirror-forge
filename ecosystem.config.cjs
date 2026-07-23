/**
 * PM2 process definitions for production.
 *
 * Why this exists: WhatsApp class reminders are time-critical (they fire 30 &
 * 15 minutes before each class). They must run on an ALWAYS-ON host, never a
 * laptop that sleeps — a sleeping machine silently skips the reminder window
 * (node-cron does not replay ticks missed while the OS was asleep).
 *
 * Two roles (see server/src/index.ts):
 *   - worker : background automations only (node-cron). Run EXACTLY ONE.
 *   - api    : HTTP server only, no automations. Scale to as many as you like.
 *
 * TZ=Asia/Kolkata is mandatory: schedules store IST wall-clock times
 * (e.g. "07:00") and the reminder loop compares them against the process's
 * local time. On a UTC host without this, a 7 AM class would be evaluated
 * 5h30m off. Cloud VMs default to UTC — do not rely on the host default.
 *
 * Prereqs: `pnpm build` (produces server/dist), then `pm2 start ecosystem.config.cjs`.
 * Requires pm2 installed (npm i -g pm2).
 */
const path = require('path');

const common = {
  cwd: __dirname,
  script: 'server/dist/index.js',
  interpreter: 'node',
  // Mirror the `start` npm script so path aliases resolve at runtime.
  node_args: '-r tsconfig-paths/register',
  autorestart: true,
  max_restarts: 10,
  restart_delay: 5000,
  env: {
    NODE_ENV: 'production',
    // IST — required for correct reminder timing (see note above).
    TZ: 'Asia/Kolkata',
    // dotenv reads server/.env for MSG91 keys, Mongo URI, etc.
    DOTENV_CONFIG_PATH: path.join(__dirname, 'server', '.env'),
  },
};

module.exports = {
  apps: [
    {
      ...common,
      name: 'p101-worker',
      instances: 1, // MUST stay 1 — a single reminder worker.
      env: {
        ...common.env,
        APP_ROLE: 'worker',
        // Opt-in Mongo leader lock: harmless with one worker, and prevents
        // double-sends if a second worker is ever started by mistake.
        WORKER_LEADER_LOCK: 'true',
      },
    },
    {
      ...common,
      name: 'p101-api',
      instances: 1,
      env: {
        ...common.env,
        APP_ROLE: 'api',
      },
    },
  ],
};
