import app from "@/api/server"
import logger from "@/utils/logger"
import {env} from "@/config/configurations"
import { startAllAutomations } from "@/bootstrap/startAutomations"
import { WorkerLeaderService } from "@/services/BackgroundAutomation/workerLeader.service"

const port = env.port || 4000;

/**
 * Process role, selected via the APP_ROLE env var:
 *
 *   all     (default) — serve the HTTP API AND run the background automations in
 *                       the same process. This is the original, single-container
 *                       behaviour, kept as the default so nothing changes for an
 *                       existing deployment that doesn't set APP_ROLE.
 *   api               — serve the HTTP API only; do NOT run automations. Safe to
 *                       scale horizontally behind a load balancer.
 *   worker            — run the background automations only; no HTTP listener.
 *                       Deploy exactly one worker (optionally guarded by the
 *                       opt-in leader lock, WORKER_LEADER_LOCK=true).
 *
 * Importing `@/api/server` triggers the DB connection in every role, which the
 * worker also needs.
 */
const role = (process.env.APP_ROLE || "all").toLowerCase();
const VALID_ROLES = ["all", "api", "worker"];
const effectiveRole = VALID_ROLES.includes(role) ? role : "all";
if (effectiveRole !== role) {
    logger.warn(`Unknown APP_ROLE "${role}" — falling back to "all" (API + automations).`);
}

const runApi = effectiveRole !== "worker";       // "all" and "api"
const runAutomations = effectiveRole !== "api";   // "all" and "worker"

/**
 * Boot the background automations. In a dedicated worker (role=worker) this can
 * optionally win a Mongo leader lock first, so that even if more than one worker
 * is accidentally deployed, only one actually schedules the cron jobs.
 */
async function bootstrapAutomations(): Promise<void> {
    const useLeaderLock =
        effectiveRole === "worker" &&
        (process.env.WORKER_LEADER_LOCK || "").toLowerCase() === "true";

    if (useLeaderLock) {
        const leader = WorkerLeaderService.getInstance();
        registerGracefulShutdown(leader);
        // Resolves only once THIS process holds the lease.
        await leader.acquireOrWait();
    }

    startAllAutomations();
    logger.info(`Background automations started (role=${effectiveRole}).`);
}

/** Release the leader lock on shutdown so a standby can take over immediately. */
function registerGracefulShutdown(leader: WorkerLeaderService): void {
    let shuttingDown = false;
    const shutdown = async (signal: string) => {
        if (shuttingDown) return;
        shuttingDown = true;
        logger.info(`Received ${signal} — releasing worker leader lock and shutting down...`);
        try {
            await leader.release();
        } finally {
            process.exit(0);
        }
    };
    process.on("SIGTERM", () => { void shutdown("SIGTERM"); });
    process.on("SIGINT", () => { void shutdown("SIGINT"); });
}

// Warn, never throw: a missing webhook secret must not take the API down, but it
// silently stops every out-of-browser payment (and every recurring UPI Autopay
// debit) from being recorded, so it needs to be loud in the logs.
if (!env.razorpayWebhookSecret) {
    logger.error(
        "RAZORPAY_WEBHOOK_SECRET is not set — Razorpay webhooks will be REJECTED with a 401. " +
        "Payments completed outside the browser and all recurring debits will NOT be recorded. " +
        "Set it in the Razorpay dashboard (Settings -> Webhooks) and in the environment."
    );
}

/**
 * Same rule for the funnel's WhatsApp sends: warn, never throw.
 *
 * Each of these degrades quietly — the demo popup answers "please message us",
 * the welcome message just never arrives — which is correct for a customer but
 * invisible to whoever deployed. Saying it once at boot is the difference
 * between finding out here and finding out from a customer.
 */
if (!env.msg91WaDemoTemplate) {
    logger.error(
        "MSG91_WA_DEMO_TEMPLATE is not set — the exit-intent 'Book my free demo class' button " +
        "will fail for every visitor. Set it to the approved MSG91 template name."
    );
} else if (!env.linkExpiryEnabled || !env.linkBaseUrl) {
    // The demo button carries a minted token and nothing else, so without
    // expiring links there is no valid value for it and the send is refused.
    logger.error(
        "MSG91_WA_DEMO_TEMPLATE is set but expiring links are not (LINK_EXPIRY_ENABLED=true " +
        "and LINK_BASE_URL are both required) — every demo class request will be refused."
    );
}

if (!env.msg91WaFunnelWelcomeTemplate) {
    logger.error(
        "MSG91_WA_FUNNEL_WELCOME_TEMPLATE is not set — the thank-you WhatsApp after a student " +
        "verifies her number will never be sent. Verification itself still succeeds."
    );
}

if (runApi) {
    app.listen(port, () => {
        logger.info(`Server is running on port: ${port} (role=${effectiveRole})`);
        if (runAutomations) {
            // role=all — keep the original in-process startup behaviour.
            void bootstrapAutomations();
        } else {
            logger.info("API-only process: background automations are NOT running here.");
        }
    });
} else {
    // role=worker — no HTTP listener; node-cron timers (and, if enabled, the
    // leader-lock retry loop) keep the process alive.
    logger.info(`Starting worker-only process (role=${effectiveRole}). No HTTP listener.`);
    void bootstrapAutomations();
}
