export function setupTheme() {
    const button = document.querySelector<HTMLButtonElement>('.theme-toggle');
    if (!button) return;

    const root = document.documentElement;
    function apply(theme: string | null) {
        const light = theme === 'light';
        root.dataset.theme = light ? 'light' : 'dark';
        button.title = light ? 'Switch to dark theme' : 'Switch to light theme';
        button.setAttribute('aria-label', button.title);
    }

    apply(root.dataset.theme);
    button.addEventListener('click', () => {
        apply(root.dataset.theme === 'light' ? 'dark' : 'light');
        try {
            localStorage.setItem('theme', root.dataset.theme);
        } catch {
            // Switching still works for this page when storage is disabled.
        }
    });

    window.addEventListener('storage', event => {
        if (event.key === 'theme') apply(event.newValue);
    });
}
