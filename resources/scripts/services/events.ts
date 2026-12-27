export const events = new EventTarget();

export function startEvents() {
    if (!document.body.dataset.currentUser || !window.EventSource) return;

    connect();
}

function connect() {
    const source = new EventSource('/api/events');
    // Always resync on open, including after a disconnect or server restart.
    source.onopen = () => events.dispatchEvent(new Event('sync'));
    source.addEventListener('message:created', () => {
        if (location.pathname !== '/messages') {
            document.querySelector('header a[href="/messages"]')?.classList.add('has-messages');
        }
        events.dispatchEvent(new Event('sync'));
    });
    source.onerror = () => {
        if (source.readyState === EventSource.CLOSED) {
            // HTTP errors can permanently close EventSource instead of triggering native retry.
            setTimeout(connect, 10000);
        }
        events.dispatchEvent(new Event('offline'));
    };
}
