/**
 * On-brand 404 for a funnel URL.
 *
 * Deliberately not the app's generic NotFound: these URLs live in paid ads and
 * WhatsApp forwards, so a visitor landing here has already cost money. Keep them
 * on the brand and give them a way to reach a human rather than a dead end.
 */
export default function FunnelNotFound({ whatsappNumber }: { whatsappNumber?: string }) {
    const wa = (whatsappNumber || '').replace(/\D/g, '');

    return (
        <div
            style={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: '#EFE8DE',
                padding: '32px 20px',
                fontFamily: 'Figtree, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
                color: '#23201C',
            }}
        >
            <div style={{ width: '100%', maxWidth: 420, textAlign: 'center' }}>
                <h1 style={{ margin: 0, fontSize: 28, lineHeight: 1.2, fontWeight: 800, letterSpacing: '-.02em' }}>
                    This link has moved
                </h1>
                <p style={{ margin: '14px 0 0 0', fontSize: 17, lineHeight: 1.6, color: '#4A443C' }}>
                    The offer you were looking for is not here any more. Message us and we will send you the current one.
                </p>
                {wa && (
                    <a
                        href={`https://api.whatsapp.com/send?phone=${wa}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            minHeight: 56,
                            marginTop: 24,
                            borderRadius: 14,
                            background: '#C21B14',
                            color: '#fff',
                            fontSize: 18,
                            fontWeight: 700,
                            textDecoration: 'none',
                        }}
                    >
                        Message us on WhatsApp
                    </a>
                )}
            </div>
        </div>
    );
}
