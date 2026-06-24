import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';

// --- Mock the Mongo lock model so no DB is touched ---------------------------
vi.mock('@/models/AutomationControl/workerLock.model', () => ({
    default: {
        findOneAndUpdate: vi.fn(),
        updateOne: vi.fn(),
        deleteOne: vi.fn(),
    },
    LEADER_LOCK_KEY: 'automation-worker-leader',
}));

// Silence + spy on the logger.
vi.mock('@/utils/logger', () => ({
    default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import WorkerLock, { LEADER_LOCK_KEY } from '@/models/AutomationControl/workerLock.model';
import logger from '@/utils/logger';
import { WorkerLeaderService } from '@/services/BackgroundAutomation/workerLeader.service';

// Defaults from the service when env is unset: ttl 60s, heartbeat ttl/3 = 20s, retry 15s.
const TTL_MS = 60_000;
const HEARTBEAT_MS = 20_000;
const RETRY_MS = 15_000;

const findOneAndUpdate = WorkerLock.findOneAndUpdate as unknown as ReturnType<typeof vi.fn>;
const updateOne = WorkerLock.updateOne as unknown as ReturnType<typeof vi.fn>;
const deleteOne = WorkerLock.deleteOne as unknown as ReturnType<typeof vi.fn>;

const leader = WorkerLeaderService.getInstance();

describe('WorkerLeaderService (leader lock)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // Sensible default success responses; individual tests override.
        findOneAndUpdate.mockResolvedValue({});
        updateOne.mockResolvedValue({ matchedCount: 1 });
        deleteOne.mockResolvedValue({ deletedCount: 1 });
    });

    afterEach(async () => {
        // Stop the heartbeat interval and reset leadership between tests.
        await leader.release();
        vi.useRealTimers();
    });

    test('getInstance returns a singleton', () => {
        expect(WorkerLeaderService.getInstance()).toBe(leader);
    });

    test('acquires the lock on the first attempt and becomes leader', async () => {
        await leader.acquireOrWait();

        expect(leader.getIsLeader()).toBe(true);
        expect(findOneAndUpdate).toHaveBeenCalledTimes(1);

        // Verify the atomic acquire query targets the fixed key and only matches
        // when the lock is free (expired) or already ours.
        const [filter, update, options] = findOneAndUpdate.mock.calls[0];
        expect(filter._id).toBe(LEADER_LOCK_KEY);
        expect(filter.$or).toHaveLength(2);
        expect(filter.$or[0]).toHaveProperty('expiresAt');
        expect(filter.$or[1]).toHaveProperty('holder');
        expect(update.$set).toHaveProperty('holder');
        expect(update.$set).toHaveProperty('expiresAt');
        expect(options).toMatchObject({ upsert: true, new: true });
    });

    test('stands by on contention (E11000) then takes over when lock frees', async () => {
        vi.useFakeTimers();
        // First attempt: another live leader holds it -> duplicate-key error.
        // Second attempt (after retry): succeeds.
        findOneAndUpdate
            .mockRejectedValueOnce({ code: 11000 })
            .mockResolvedValueOnce({});

        const p = leader.acquireOrWait();
        // Let the first (rejected) attempt settle, then advance past the retry delay.
        await vi.advanceTimersByTimeAsync(RETRY_MS + 10);
        await p;

        expect(findOneAndUpdate).toHaveBeenCalledTimes(2);
        expect(leader.getIsLeader()).toBe(true);
        // It should have logged that it was standing by.
        expect(logger.info).toHaveBeenCalledWith(
            expect.stringContaining('standing by')
        );
    });

    test('a non-duplicate DB error is logged and treated as not-acquired, then retried', async () => {
        vi.useFakeTimers();
        findOneAndUpdate
            .mockRejectedValueOnce(new Error('transient DB blip'))
            .mockResolvedValueOnce({});

        const p = leader.acquireOrWait();
        await vi.advanceTimersByTimeAsync(RETRY_MS + 10);
        await p;

        expect(logger.error).toHaveBeenCalledWith(
            expect.stringContaining('acquire error')
        );
        expect(leader.getIsLeader()).toBe(true);
    });

    test('heartbeat renews the lease while leader', async () => {
        vi.useFakeTimers();
        await leader.acquireOrWait();
        updateOne.mockClear();

        await vi.advanceTimersByTimeAsync(HEARTBEAT_MS + 10);

        expect(updateOne).toHaveBeenCalledTimes(1);
        const [filter, update] = updateOne.mock.calls[0];
        expect(filter._id).toBe(LEADER_LOCK_KEY);
        expect(filter).toHaveProperty('holder');
        expect(update.$set).toHaveProperty('expiresAt');
    });

    test('exits the process if the heartbeat finds the lease was lost (split-brain guard)', async () => {
        vi.useFakeTimers();
        const exitSpy = vi
            .spyOn(process, 'exit')
            .mockImplementation((() => undefined) as never);

        await leader.acquireOrWait();
        // Simulate another process having stolen the lease.
        updateOne.mockResolvedValue({ matchedCount: 0 });

        await vi.advanceTimersByTimeAsync(HEARTBEAT_MS + 10);

        expect(logger.error).toHaveBeenCalledWith(
            expect.stringContaining('lease lost')
        );
        expect(exitSpy).toHaveBeenCalledWith(1);
        expect(leader.getIsLeader()).toBe(false);

        exitSpy.mockRestore();
    });

    test('release deletes the lock and steps down', async () => {
        await leader.acquireOrWait();
        expect(leader.getIsLeader()).toBe(true);

        await leader.release();

        expect(deleteOne).toHaveBeenCalledTimes(1);
        const [filter] = deleteOne.mock.calls[0];
        expect(filter._id).toBe(LEADER_LOCK_KEY);
        expect(filter).toHaveProperty('holder');
        expect(leader.getIsLeader()).toBe(false);
    });
});
