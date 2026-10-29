import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";  // ✅ Add this

export default defineConfig(({ mode }) => ({
  base: "/",
  server: {
    host: "::",
    port: 8080,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  plugins: [
    react(),
    mode === 'development' && componentTagger(),

    // ✅ Add this entire block
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon-192x192.png", "icon-512x512.png"],
      manifest: {
        name: "Pregnancy101",
        short_name: "Pregnancy101",
        description: "Expert-led online prenatal and postnatal classes for expecting mothers.",
        start_url: "/",
        // "browser" makes the app NON-installable (Chrome/Edge/Android only offer
        // install for standalone/fullscreen/minimal-ui), so no native install
        // prompt/icon appears. Temporarily disabled — set back to "standalone" to
        // re-enable installability (also restore <PWAInstallPrompt /> in App.tsx).
        display: "browser",
        background_color: "#ffffff",
        theme_color: "#4f8cff",
        icons: [
          {
            src: "/icon-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icon-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "/icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Headroom above the main app bundle so the PWA precache step never fails
        // the build on size (CI resolves slightly heavier deps than local). Large
        // optional libs (e.g. jsPDF) are lazy-loaded into separate chunks anyway.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024, // 8 MiB
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        // Keep the install download to versioned static assets only.
        // Do NOT precache index.html: the shell is the thing that points at the
        // current hashed JS bundle, so a cached shell is exactly how users keep
        // seeing an old funnel after deployment.
        // A new worker cannot take over until its whole precache has downloaded,
        // so on a slow phone a heavy precache keeps the OLD worker in charge for
        // longer — the window in which it serves a stale shell. Images and the
        // lazily imported PDF libs (jsPDF and its optional deps, used only by the
        // admin video-audit export) load from the network when actually needed.
        manifestTransforms: [
          async (entries) => ({
            manifest: entries.filter(
              (e) =>
                e.url !== 'index.html' &&
                !/\.png$/i.test(e.url) &&
                !/^assets\/(jspdf|html2canvas|purify|index\.es)[.-]/.test(e.url)
            ),
            warnings: [],
          }),
        ],
        // New SW takes control immediately and old precaches are purged, so a
        // published update reaches users on their next load (no stale bundle).
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
        // Paths the service worker must NOT answer from the app shell.
        //
        // Workbox's navigateFallback serves index.html for EVERY navigation in
        // scope, which is right for SPA routes and wrong for server routes: a tap
        // on /r/<token> never reached the network, so the shell loaded and React
        // Router rendered its 404 instead of the expiring-link redirect. The
        // request looked fine server-side because it never arrived.
        //
        // /r/  — expiring webinar links, must hit Express to be counted and redirected
        // /api/ — the REST API; fetches aren't navigations, but never serve a shell for it
        // /f/  — marketing/payment funnels. These must always load the newest
        //   server HTML/JS because stale copy or checkout logic directly affects
        //   paid acquisition and payment conversion.
        // /ad/ — paid marketing landing pages. A visitor whose browser already has
        //   ANY service worker installed from an earlier visit to this origin (not
        //   necessarily to this page) would otherwise get an OLD cached shell —
        //   from before this route existed, or before any later fix to it — with
        //   no network request ever happening. Reported as "works in incognito,
        //   not in a normal browser": incognito has no installed worker so it
        //   always fetches fresh, same as a stale shell never being on the path.
        //   These pages are commissioned per campaign and must always be current.
        navigateFallbackDenylist: [/^\/r\//, /^\/api\//, /^\/f\//, /^\/ad\//],
        // No runtime API caching. API, funnel and payment responses must be live.
        runtimeCaching: [],
      },
    }),

  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
