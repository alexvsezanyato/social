const pages = new Map([
    ['/', {tag: 'x-index-page', title: 'News'}],
    ['/profile/index', {tag: 'x-profile-page', title: 'Profile'}],
    ['/messages', {tag: 'x-messages-page', title: 'Messages'}],
    ['/friends', {tag: 'x-friends-page', title: 'Friends'}],
    ['/profile/settings', {tag: 'x-profile-settings-page', title: 'Profile settings'}],
]);

export function navigate(path: string) {
    history.pushState(null, '', path);
    window.dispatchEvent(new Event('navigate'));
}

export function setupNavigation() {
    const sidebar = document.querySelector<HTMLElement>('#sidebar');
    const main = document.querySelector('main');
    if (!sidebar || !main || !pages.has(location.pathname)) return;

    const compact = window.matchMedia('(max-width: 760px)');
    function adjustSidebar() {
        if (compact.matches) sidebar.popover = 'auto';
        else sidebar.removeAttribute('popover');
    }
    adjustSidebar();
    compact.addEventListener('change', adjustSidebar);

    let current = location.pathname + location.search;

    const links = sidebar.querySelectorAll<HTMLAnchorElement>('a[href]');
    function updateMenu() {
        for (const link of links) {
            if (link.pathname === location.pathname) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        }
    }

    updateMenu();

    function showPage() {
        if (sidebar.matches(':popover-open')) sidebar.hidePopover();
        const path = location.pathname + location.search;
        if (path === current) return;

        const page = pages.get(location.pathname);
        if (!page) return;

        current = path;
        updateMenu();
        document.title = page.title;
        main.replaceChildren(document.createElement(page.tag));
        main.focus({preventScroll: true});
    }

    document.addEventListener('click', event => {
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey
            || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;

        const link = event.composedPath().find(node => node instanceof HTMLAnchorElement);
        if (!(link instanceof HTMLAnchorElement) || (!sidebar.contains(link) && !link.hasAttribute('data-navigate'))) return;
        if (link.target || link.hasAttribute('download') || link.hash
            || link.origin !== location.origin || !pages.has(link.pathname)) return;

        event.preventDefault();
        if (link.href !== location.href) {
            navigate(link.href);
        }
        window.scrollTo(0, 0);
    });

    window.addEventListener('navigate', showPage);
    window.addEventListener('popstate', showPage);
}
