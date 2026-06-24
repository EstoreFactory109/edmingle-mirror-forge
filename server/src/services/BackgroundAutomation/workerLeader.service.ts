import os from 'os';
import { v4 as uuidv4 } from 'uuid';
import WorkerLock, { LEADER_LOCK_KEY } from '@/models/AutomationControl/workerLock.model';
import logger from '@/utils/logger';

/**
 * Single-active-worker leader election backed by a MongoDB lock document.
 *
 * Usage (worker process):
 *   const leader = WorkerLeaderService.getInstance();
 *   await leader.acquireOrWait();   // resolves only once WE are the leader
 *   startAllAutomations();          // safe: we are the sole leader
 *
 * Guarantees, assuming clocks are reasonably in sync (lease TTL >> clock skew):
 *  - At most one process holds the lease at any time.
 *  - If the leader crashes, the lease expires after `ttlMs` and a standby
 *    acquires it on its next poll.
 *  - A heartbeat renews our lease well before it expires; if a renewal ever
 *    finds we are no longer the holder, we treat it as a fatal split-brain and
 *    exit so the orchestrator can restart us cleanly (we then re-contend).
 *
 * Entirely opt-in. Nothing here runs unless `acquireOrWait()` is called.
 */
export class WorkerLeaderService {
    private static instance: WorkerLeaderService;

    // Stable, unique identity for this process (host + pid + random).
    private readonly holderId = `${os.hostname()}:${process.pid}:${uuidv4()}`;

    // How long a lease is valid before it is considered stale (ms).
    private readonly ttlMs: number;
    // How often we renew our lease while leader (ms). Must be < ttlMs.
    private readonly heartbeatMs: number;
    // How often a standby retries to acquire the lock (ms).
    private readonly retryMs: number;

    private heartbeatTimer: NodeJS.Timeout | null = null;
    private isLeader = false;

    private constructor() {
        const ttlSec = Number(process.env.WORKER_LEADER_TTL_SEC) || 60;
        this.ttlMs = ttlSec * 1000;
        // Renew at one-third of the TTL so up to two renewals can fail before
        // the lease lapses — tolerant of a transient DB blip.
        this.heartbeatMs = Math.max(5000, Math.floor(this.ttlMs / 3));
        this.retryMs = Number(process.env.WORKER_LEADER_RETRY_SEC) * 1000 || 15000;
    }

    public static getInstance(): WorkerLeaderService {
        if (!WorkerLeaderService.instance) {
            WorkerLeaderService.instance = new WorkerLeaderService();
        }
        return WorkerLeaderService.instance;
    }

    /**
     * Try to atomically grab the lease. Returns true if we now hold it.
     *
     * We match the lock doc only when it is free to take: it doesn't exist, its
     * lease has expired, or we already hold it (renewal). On a fresh insert race
     * two workers can collide on the unique _id — that surfaces as a duplicate
     * key error (code 11000), which simply means "someone else got there first".
     */
    private async tryAcquire(): Promise<boolean> {
        const now = new Date();
        const newExpiry = new Date(now.getTime() + this.ttlMs);
        try {
            await WorkerLock.findOneAndUpdate(
                {
                    _id: LEADER_LOCK_KEY,
                    $or: [
                        { expiresAt: { $lte: now } },
                        { holder: this.holderId }
                    ]
                },
                { $set: { holder: this.holderId, expiresAt: newExpiry } },
                { upsert: true, new: true }
            );
            return true;
        } catch (error: any) {
            // 11000 = duplicate key: another live leader holds the lock.
            if (error?.code === 11000) {
                return false;
            }
            logger.error(`Worker leader acquire error: ${error?.message || error}`);
            return false;
        }
    }

    /**
     * Block (polling) until this process becomes the leader. Resolves once we
     * hold the lease and the heartbeat has been started.
     */
    public async acquireOrWait(): Promise<void> {
        logger.info(`Worker leader election started (holder=${this.holderId}, ttl=${this.ttlMs}ms)`);
        // First attempt immediately, then poll until we win.
        // eslint-disable-next-line no-constant-condition
        while (true) {
            const got = await this.tryAcquire();
            if (got) {
                this.isLeader = true;
                this.startHeartbeat();
                logger.info('Worker leader lock ACQUIRED — this process will run the automations');
                return;
            }
            logger.info(`Worker leader lock held by another process — standing by, retry in ${this.retryMs}ms`);
            await this.sleep(this.retryMs);
        }
    }

    private startHeartbeat(): void {
        if (this.heartbeatTimer) {
            return;
        }
        this.heartbeatTimer = setInterval(async () => {
            try {
                const now = new Date();
                const res = await WorkerLock.updateOne(
                    { _id: LEADER_LOCK_KEY, holder: this.holderId },
                    { $set: { expiresAt: new Date(now.getTime() + this.ttlMs) } }
                );
                if (res.matchedCount === 0) {
                    // We lost the lease (e.g. paused long enough to expire and got
                    // taken over). Bail out so we don't double-run with the new
                    // leader; restart re-enters the election cleanly.
                    logger.error('Worker leader lease lost (heartbeat found no matching lock) — exiting to avoid split-brain');
                    this.isLeader = false;
                    process.exit(1);
                }
            } catch (error: any) {
                // A transient DB error is tolerated — we still have TTL headroom
                // and the next heartbeat will retry before the lease lapses.
                logger.warn(`Worker leader heartbeat failed (will retry): ${error?.message || error}`);
            }
        }, this.heartbeatMs);
        // Don't let the heartbeat alone keep the event loop alive.
        this.heartbeatTimer.unref?.();
    }

    /** Best-effort release of the lease, used on graceful shutdown. */
    public async release(): Promise<void> {
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
        if (!this.isLeader) {
            return;
        }
        this.isLeader = false;
        try {
            await WorkerLock.deleteOne({ _id: LEADER_LOCK_KEY, holder: this.holderId });
            logger.info('Worker leader lock released');
        } catch (error: any) {
            logger.warn(`Failed to release worker leader lock (will expire via TTL): ${error?.message || error}`);
        }
    }

    public getIsLeader(): boolean {
        return this.isLeader;
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

export default WorkerLeaderService;
