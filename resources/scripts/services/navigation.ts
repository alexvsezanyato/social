const pages = new Map([
    ['/', {tag: 'x-index-page', title: 'News'}],
    ['/profile/index', {tag: 'x-profile-page', title: 'Profile'}],
    ['/messages', {tag: 'x-messages-page', title: 'Messages'}],
    ['/friends', {tag: 'x-friends-page', title: 'Friends'}],
    ['/profile/settings', {tag: 'x-profile-settings-page', title: 'Profile settings'}],
]);

export function setupNavigation() {
    const header = document.querySelector('header');
    const main = document.querySelector('main');
    if (!header || !main || !pages.has(location.pathname)) return;

    let current = location.pathname + location.search;

    function showPage() {
        const path = location.pathname + location.search;
        if (path === current) return;

        const page = pages.get(location.pathname);
        if (!page) return;

        current = path;
        document.title = page.title;
        main.replaceChildren(document.createElement(page.tag));
        main.focus({preventScroll: true});
    }

    document.addEventListener('click', event => {
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey
            || event.shiftKey || event.altKey || !(event.target instanceof Element)) return;

        const link = event.composedPath().find(node => node instanceof HTMLAnchorElement);
        if (!(link instanceof HTMLAnchorElement) || (!header.contains(link) && !link.hasAttribute('data-navigate'))) return;
        if (link.target || link.hasAttribute('download') || link.hash
            || link.origin !== location.origin || !pages.has(link.pathname)) return;

        event.preventDefault();
        if (link.href !== location.href) {
            history.pushState(null, '', link.href);
            showPage();
        }
        window.scrollTo(0, 0);
    });

    window.addEventListener('popstate', showPage);
}
