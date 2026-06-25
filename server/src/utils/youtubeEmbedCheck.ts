import http from 'http';
import type { Browser, BrowserContext } from 'playwright-core';
import { extractYoutubeId } from './youtubeUtils';

// Load Playwright's chromium launcher at runtime. Prefer playwright-core (a real
// dependency, present in production), fall back to @playwright/test (dev). This
// is a dynamic import so merely importing this module never crashes in an
// environment where neither is installed — the caller handles the throw.
const loadChromium = async () => {
    try {
        return (await import('playwright-core')).chromium;
    } catch {
        return (await import('@playwright/test')).chromium;
    }
};

/**
 * Authoritative "will this play for a student?" check.
 *
 * Loads the video in YouTube's IFrame Player API inside a real (headless)
 * browser — exactly the anonymous embed context a student gets — and reads the
 * player's own verdict:
 *   state PLAYING/BUFFERING -> the video actually loaded -> playable
 *   onError 101 / 150       -> "playback on other websites disabled" (embedding off)
 *   onError 100             -> video not found / private / removed
 *   onError 2               -> invalid video id
 *
 * NOTE: onReady is NOT a sufficient signal — it fires for the player before the
 * video loads, so a deleted video briefly looks "ready" and only errors after.
 * We start playback and wait for a real PLAYING/BUFFERING state or an error.
 *
 * This catches the "plays on the YouTube watch page but not in the student
 * embed" case that the metadata-only oEmbed check can miss.
 */

export interface EmbedCheckResult {
    playable: boolean;
    code: number | null;
    reason: string;
}

const RESULT_TIMEOUT_MS = 15_000;

const buildHtml = (videoId: string) => `<!doctype html><html><head><meta charset="utf-8"></head><body>
<div id="player"></div>
<script>
  window.__r = null;
  function finish(r){ if (window.__r === null) { window.__r = r; } }
  function onYouTubeIframeAPIReady(){
    try {
      new YT.Player('player', {
        width: 320, height: 180, videoId: ${JSON.stringify(videoId)},
        playerVars: { autoplay: 1, mute: 1 },
        events: {
          onReady: function(e){ try { e.target.mute(); e.target.playVideo(); } catch (err) {} },
          // 1 = PLAYING, 3 = BUFFERING -> the video genuinely loaded and is allowed to embed.
          onStateChange: function(e){ if (e.data === 1 || e.data === 3) finish({ playable: true, code: null }); },
          onError: function(e){ finish({ playable: false, code: e.data }); }
        }
      });
    } catch (err) { finish({ playable: false, code: -2 }); }
  }
  var tag = document.createElement('script');
  tag.src = "https://www.youtube.com/iframe_api";
  document.head.appendChild(tag);
</script></body></html>`;

const interpret = (raw: { playable: boolean; code: number | null } | null): EmbedCheckResult => {
    // Neither onReady nor onError within the timeout — can't conclude. Treat as
    // playable so a transient blip never flags a healthy video (the audit re-runs).
    if (!raw) return { playable: true, code: null, reason: 'inconclusive (timeout) — not flagged' };
    if (raw.playable) return { playable: true, code: null, reason: 'plays in embed' };
    // YouTube conflates several "can't play in an embed here" states under
    // 101/150 (embedding disabled AND some unavailable videos), so we don't
    // over-claim the exact cause — the verdict (not playable for students) is
    // what matters. 100 / 2 are reliably "not found" / "invalid id".
    switch (raw.code) {
        case 101:
        case 150:
            return { playable: false, code: raw.code, reason: 'not playable in embed — embedding disabled or video unavailable' };
        case 100:
            return { playable: false, code: raw.code, reason: 'video not found / private / removed' };
        case 2:
            return { playable: false, code: raw.code, reason: 'invalid video id' };
        case 5:
            return { playable: false, code: raw.code, reason: 'HTML5 player error' };
        default:
            return { playable: false, code: raw.code, reason: `not playable in embed (code ${raw.code})` };
    }
};

export interface BrowserEmbedChecker {
    /** Detailed result for one URL. */
    checkUrl: (url: string) => Promise<EmbedCheckResult>;
    /** Adapter shaped for auditVideoMaterials' availability check. */
    isAvailable: (url: string) => Promise<{ ok: boolean; reason?: string }>;
    close: () => Promise<void>;
}

export const createBrowserEmbedChecker = async (): Promise<BrowserEmbedChecker> => {
    // Serve the embed page over a real http://127.0.0.1 origin. YouTube refuses to
    // play (error 153) when the embed is loaded from a null/about:blank origin, so
    // setContent doesn't work — the player needs a valid referrer/origin.
    const server = http.createServer((req, res) => {
        const u = new URL(req.url || '/', 'http://127.0.0.1');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(buildHtml(u.searchParams.get('v') || ''));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;

    const chromium = await loadChromium();
    const browser: Browser = await chromium.launch({
        // executablePath lets containers use a system Chromium (e.g. Alpine's
        // `apk add chromium` at /usr/bin/chromium-browser) instead of Playwright's
        // bundled one; unset locally → uses the cached browser.
        executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined,
        // --no-sandbox / --disable-dev-shm-usage are required to run Chromium as
        // root inside a container. The autoplay/mute flags let playback start.
        args: [
            '--no-sandbox',
            '--disable-dev-shm-usage',
            '--autoplay-policy=no-user-gesture-required',
            '--mute-audio',
        ],
    });
    const context: BrowserContext = await browser.newContext();

    const checkVideoId = async (videoId: string): Promise<EmbedCheckResult> => {
        const page = await context.newPage();
        try {
            await page.goto(`http://127.0.0.1:${port}/?v=${encodeURIComponent(videoId)}`, {
                waitUntil: 'domcontentloaded',
            });
            await page
                .waitForFunction(() => (window as any).__r !== null, undefined, { timeout: RESULT_TIMEOUT_MS })
                .catch(() => {});
            const raw = (await page.evaluate(() => (window as any).__r)) as
                | { playable: boolean; code: number | null }
                | null;
            return interpret(raw);
        } catch {
            // Page/browser error — inconclusive, don't flag.
            return { playable: true, code: null, reason: 'check errored — not flagged' };
        } finally {
            await page.close();
        }
    };

    const checkUrl = async (url: string): Promise<EmbedCheckResult> => {
        const id = extractYoutubeId(url);
        if (!id) return { playable: false, code: null, reason: 'no extractable youtube id' };
        return checkVideoId(id);
    };

    return {
        checkUrl,
        isAvailable: async (url: string) => {
            const r = await checkUrl(url);
            return { ok: r.playable, reason: r.playable ? undefined : r.reason };
        },
        close: async () => {
            await context.close();
            await browser.close();
            await new Promise<void>((resolve) => server.close(() => resolve()));
        },
    };
};
