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
        // New SW takes control immediately and old precaches are purged, so a
        // published update reaches users on their next load (no stale bundle).
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\./i,
            handler: "NetworkFirst",
            options: {
              cacheName: "api-cache",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60 * 24,
              },
            },
          },
        ],
      },
    }),

  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));