import { Model, model, Schema } from "mongoose";

/**
 * Distributed leader-election lock for the background-automation worker.
 *
 * Defense-in-depth for horizontal scaling: the cron automations must run on
 * exactly ONE process at a time, otherwise reminders/Zoom meetings would be
 * created and WhatsApp messages sent multiple times. A single document
 * (`_id = LEADER_LOCK_KEY`) acts as the lock — whichever worker holds an
 * un-expired lease is the active leader; others stand by and take over only
 * when the lease expires (leader crash) or is released (graceful shutdown).
 *
 * The lease is kept alive by a periodic heartbeat that pushes `expiresAt`
 * forward. If a leader dies, its lease lapses and a standby acquires the lock.
 *
 * This is OPT-IN via the `WORKER_LEADER_LOCK` env var and has no effect unless
 * enabled, so default (single-instance) behaviour is unchanged.
 */
export interface IWorkerLock {
    _id: string;
    holder: string;
    expiresAt: Date;
    updatedAt?: Date;
    createdAt?: Date;
}

const workerLockSchema: Schema<IWorkerLock> = new Schema(
    {
        // Fixed key per lock; uniqueness comes for free from _id.
        _id: { type: String, required: true },
        // Unique id of the process currently holding (or last holding) the lease.
        holder: { type: String, required: true },
        // Wall-clock time after which the lease is considered stale and acquirable.
        expiresAt: { type: Date, required: true }
    },
    {
        timestamps: true,
        // _id is a plain string we set ourselves, not an auto ObjectId.
        _id: false
    }
);

const WorkerLock: Model<IWorkerLock> = model<IWorkerLock>(
    "WorkerLock",
    workerLockSchema
);

export const LEADER_LOCK_KEY = "automation-worker-leader";

export default WorkerLock;
