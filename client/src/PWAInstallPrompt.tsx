import { useState, useEffect, useCallback, useRef } from "react";

// ── Hook ──
function usePWAInstall() {
  const deferredPrompt = useRef(null);
  const [installable, setInstallable] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const ios = /iphone|ipad|ipod/.test(navigator.userAgent.toLowerCase());
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // `standalone` is a non-standard iOS Safari property
      (window.navigator as any).standalone === true;

    setIsIOS(ios);
    setIsStandalone(standalone);

    if (ios && !standalone) {
      setInstallable(true);
    }

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      deferredPrompt.current = e;
      setInstallable(true);
    };

    const handleInstalled = () => {
      setInstalled(true);
      setInstallable(false);
      deferredPrompt.current = null;
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt.current) return null;
    deferredPrompt.current.prompt();
    const { outcome } = await deferredPrompt.current.userChoice;
    deferredPrompt.current = null;
    setInstallable(false);
    if (outcome === "accepted") setInstalled(true);
    return outcome;
  }, []);

  return { installable, installed, isIOS, isStandalone, promptInstall };
}

// ── Component ──
export default function PWAInstallPrompt() {
  const { installable, installed, isIOS, isStandalone, promptInstall } =
    usePWAInstall();

  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem("pwa-install-dismissed") === "true";
    } catch {
      return false;
    }
  });

  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Don't show if already installed, already dismissed, or not installable
  if (isStandalone || installed || dismissed || !installable) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem("pwa-install-dismissed", "true");
    } catch {
      // localStorage not available
    }
  };

  const handleInstall = async () => {
    if (isIOS) {
      setShowIOSGuide(true);
    } else {
      await promptInstall();
    }
  };

  return (
    <>
      {/* Bottom banner */}
      <div
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          background: "#1a1a2e",
          color: "#fff",
          padding: "16px 20px",
          zIndex: 9999,
          boxShadow: "0 -4px 20px rgba(0,0,0,0.3)",
        }}
      >
        <div
          style={{
            maxWidth: 600,
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            gap: 14,
            flexWrap: "wrap",
          }}
        >
          <div style={{ flex: 1, minWidth: 160 }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
              Install our app
            </p>
            <p style={{ margin: "4px 0 0", fontSize: 13, opacity: 0.7 }}>
              Add to home screen for a faster, app-like experience.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={handleInstall}
              style={{
                background: "#4f8cff",
                color: "#fff",
                border: "none",
                borderRadius: 8,
                padding: "10px 22px",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Install
            </button>
            <button
              onClick={handleDismiss}
              style={{
                background: "transparent",
                color: "rgba(255,255,255,0.6)",
                border: "1px solid rgba(255,255,255,0.15)",
                borderRadius: 8,
                padding: "10px 16px",
                fontSize: 14,
                cursor: "pointer",
              }}
            >
              Not now
            </button>
          </div>
        </div>
      </div>

      {/* iOS instruction modal */}
      {showIOSGuide && (
        <div
          onClick={() => setShowIOSGuide(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            zIndex: 10000,
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff",
              borderRadius: 16,
              padding: 28,
              maxWidth: 380,
              width: "100%",
              marginBottom: 20,
              color: "#1a1a2e",
            }}
          >
            <h3 style={{ margin: "0 0 20px", fontSize: 18, fontWeight: 700 }}>
              Install on iPhone
            </h3>
            <div style={{ fontSize: 15, lineHeight: 1.7 }}>
              <p style={{ margin: "0 0 12px" }}>
                <strong>1.</strong> Tap the <strong>Share</strong> button (the
                square with an arrow) in Safari's bottom toolbar
              </p>
              <p style={{ margin: "0 0 12px" }}>
                <strong>2.</strong> Scroll down and tap{" "}
                <strong>"Add to Home Screen"</strong>
              </p>
              <p style={{ margin: 0 }}>
                <strong>3.</strong> Tap <strong>"Add"</strong> in the top right
                corner
              </p>
            </div>
            <button
              onClick={() => setShowIOSGuide(false)}
              style={{
                marginTop: 24,
                width: "100%",
                background: "#1a1a2e",
                color: "#fff",
                border: "none",
                borderRadius: 10,
                padding: "14px 0",
                fontSize: 15,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}