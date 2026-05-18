export interface RetryConfig {
    delaysMs: readonly number[];
    onAttempt?: (attempt: number, delayMs: number) => void;
    onError?: (attempt: number, error: unknown) => void;
}

export interface RetryAttemptOutcome<T> {
    result: T;
    attempts: number;
}

const sleep = (ms: number) => (ms <= 0 ? Promise.resolve() : new Promise<void>(r => setTimeout(r, ms)));

export async function retryWithBackoff<T>(
    fn: () => Promise<T>,
    isSuccess: (value: T) => boolean,
    config: RetryConfig
): Promise<RetryAttemptOutcome<T>> {
    const { delaysMs, onAttempt, onError } = config;
    let lastResult: T | undefined;
    let lastError: unknown;

    for (let i = 0; i < delaysMs.length; i++) {
        const delay = delaysMs[i];
        onAttempt?.(i + 1, delay);
        if (delay > 0) await sleep(delay);
        try {
            const value = await fn();
            lastResult = value;
            if (isSuccess(value)) return { result: value, attempts: i + 1 };
        } catch (error) {
            lastError = error;
            onError?.(i + 1, error);
        }
    }

    if (lastResult !== undefined) {
        return { result: lastResult, attempts: delaysMs.length };
    }
    throw lastError ?? new Error('retryWithBackoff: all attempts failed without a result');
}
