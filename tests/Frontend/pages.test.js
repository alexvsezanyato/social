import {after, before, beforeEach, test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {AxiosError} from 'axios';
import {createServer} from 'vite';
import 'lit';

const viewer = {id: 1, login: 'Alice', public: 'Alice', age: 35};
const other = {id: 2, login: 'Bob', public: 'Bob', age: 20};
const calls = [];
let server, http, Messages, Index, Profile, Friends, PostForm, CommentForm, Settings;

before(async () => {
    server = await createServer({
        server: {middlewareMode: true, ws: false, watch: null},
        optimizeDeps: {noDiscovery: true},
    });
    ({http} = await server.ssrLoadModule('/services/http-client.ts'));
    globalThis.CSS = {supports: () => true};
    globalThis.ResizeObserver = class { observe() {} disconnect() {} };
    globalThis.document = {body: {dataset: {currentUser: JSON.stringify(viewer)}}};
    globalThis.window = {location: {href: 'http://local/'}};

    Messages = (await server.ssrLoadModule('/pages/XMessagesPage.ts')).default;
    Index = (await server.ssrLoadModule('/pages/XIndexPage.ts')).default;
    Profile = (await server.ssrLoadModule('/pages/XProfilePage.ts')).default;
    Settings = (await server.ssrLoadModule('/pages/XProfileSettingsPage.ts')).default;
    Friends = (await server.ssrLoadModule('/pages/XFriendsPage.ts')).default;
    PostForm = (await server.ssrLoadModule('/components/XPostForm.ts')).default;
    CommentForm = (await server.ssrLoadModule('/components/XPostCommentForm.ts')).default;
});

after(() => server.close());

beforeEach(() => {
    calls.length = 0;
    http.defaults.adapter = async ({url, params}) => {
        calls.push({url, params});
        if (url === '/users/2') return {data: other};
        if (url.endsWith('/suggestions')) return {data: [other]};
        if (url.endsWith('/friends')) return {data: []};

        const start = params.before ?? (31 - (params.from ?? 0));
        return {data: Array.from({length: 10}, (_, i) => ({id: start - i - 1, author: other}))};
    };
});

test('news keeps its source and ignores parallel clicks', async () => {
    const {feed} = new Index();
    await Promise.all([feed.loadMore(), feed.loadMore()]);
    await feed.loadMore();
    assert.deepEqual(calls, [
        {url: '/recommended-posts', params: {from: 0, limit: 10}},
        {url: '/recommended-posts', params: {from: 10, limit: 10}},
    ]);
    assert.equal(feed.posts.length, 20);
});

test('profile pagination keeps the author and uses the last ID', async () => {
    window.location.href = 'http://local/profile/index?id=2';
    const profile = new Profile();
    profile.render();
    await profile.feed.loadMore();
    await profile.feed.loadMore();
    assert.deepEqual(calls.at(-1), {url: '/posts', params: {authorId: 2, before: 21, limit: 10}});
});

test('creating a post preserves loaded pages and previously deleted items stay absent', async () => {
    window.location.href = 'http://local/profile/index';
    const {feed} = new Profile();
    await feed.loadMore();
    await feed.loadMore();
    feed.remove(new CustomEvent('post:deleted', {detail: feed.posts[0]}));
    feed.prepend({id: 31, author: viewer});
    assert.deepEqual(calls.map(call => call.url), ['/posts', '/posts']);
    assert.equal(feed.posts.length, 20);
    assert.equal(feed.posts[0].id, 31);
    assert.equal(feed.posts.at(-1).id, 11);
    assert.ok(!feed.posts.some(post => post.id === 30));
});

test('an empty result terminates pagination', async () => {
    http.defaults.adapter = async () => {
        calls.push('page');
        return {data: []};
    };
    const {feed} = new Index();
    await feed.loadMore();
    await feed.loadMore();
    assert.equal(feed.hasMore, false);
    assert.equal(calls.length, 1);
});

test('friend events move the user between the two lists', async () => {
    const page = new Friends();
    await setImmediate();
    page.dispatchEvent(new CustomEvent('friend:added', {detail: other}));
    assert.deepEqual(page._friends, [other]);
    assert.deepEqual(page._suggestedFriends, []);
    page.dispatchEvent(new CustomEvent('friend:removed', {detail: other}));
    assert.deepEqual(page._friends, []);
    assert.deepEqual(page._suggestedFriends, [other]);
});

test('forms dispatch the POST response without a second request', async () => {
    const post = {id: 9, text: 'Example', author: viewer};
    const comment = {id: 3, postId: post.id, text: 'Reply', author: viewer};
    http.defaults.adapter = async ({url, method}) => {
        calls.push([method, url]);
        return {data: url === '/posts' ? post : comment};
    };
    const form = new PostForm();
    Object.defineProperty(form, 'textElement', {value: {value: post.text}});
    const reply = new CommentForm();
    reply.postId = post.id;
    Object.defineProperty(reply, 'shadowRoot', {value: {querySelector: () => ({value: comment.text})}});

    const results = [];
    form.addEventListener('post:created', event => results.push(event.detail));
    reply.addEventListener('post-comment:created', event => results.push(event.detail));
    await form.send();
    await reply.save();
    assert.deepEqual(calls, [['post', '/posts'], ['post', '/post-comments']]);
    assert.deepEqual(results, [post, comment]);
});

function settingsForm(t, name) {
    const form = {public: name};
    const original = globalThis.FormData;
    globalThis.FormData = class extends Map {
        constructor(fields) { super(Object.entries(fields)); }
    };
    t.after(() => { globalThis.FormData = original; });
    return {currentTarget: form, preventDefault() {}};
}

test('settings keep rejected input and show the reason until the user edits it', async t => {
    t.mock.method(console, 'error', () => {});
    const message = '“?” is not allowed. Use only English letters, digits and spaces.';
    http.defaults.adapter = async config => {
        if (JSON.parse(config.data).public === 'MYNAME?') {
            throw new AxiosError('Bad Request', 'ERR_BAD_REQUEST', config, null, {
                status: 400, data: {message},
            });
        }
        return {status: 204};
    };

    const page = new Settings();
    const event = settingsForm(t, 'MYNAME?');
    page.onInput(event);
    await page.save(event);
    assert.ok(page._error === message);
    assert.equal(event.currentTarget.public, 'MYNAME?');
    assert.equal((await server.ssrLoadModule('/states.ts')).currentUser().public, viewer.public);

    event.currentTarget.public = 'MYNAME';
    page.onInput(event);
    assert.ok(page._error === '');
    await page.save(event);
    assert.equal(page._status, 'saved');
    assert.equal((await server.ssrLoadModule('/states.ts')).currentUser().public, 'MYNAME');
    page.onInput(event);
    assert.equal(page._status, 'idle');
});

test('the saved notice expires 2.5 seconds after the most recent save', async t => {
    t.mock.timers.enable({apis: ['setTimeout']});
    http.defaults.adapter = async () => ({status: 204});
    const page = new Settings();
    const event = settingsForm(t, 'Alice');
    await page.save(event);
    t.mock.timers.tick(2000);
    assert.equal(page._status, 'saved');
    await page.save(event);
    t.mock.timers.tick(500);
    assert.equal(page._status, 'saved');
    t.mock.timers.tick(2000);
    assert.equal(page._status, 'idle');
});

test('settings explain connection failures and allow retrying', async t => {
    t.mock.method(console, 'error', () => {});
    http.defaults.adapter = async () => { throw new AxiosError('Network Error', 'ERR_NETWORK'); };
    const page = new Settings();
    const event = settingsForm(t, 'Changed');
    await page.save(event);
    assert.match(page._error, /connection/);
    assert.equal(page._status, 'idle');
});

test('chat reconciles the HTTP response with live updates and reconnects', async () => {
    const message = {id: 1, senderId: 1, recipientId: 2, text: 'Hello', createdAt: new Date().toISOString()};
    const history = [message];
    http.defaults.adapter = async config => {
        if (config.url === '/users/2') return {data: other};
        if (config.method === 'post') return {status: 201, data: message};
        assert.equal(config.params.peerId, 2);
        return {data: [...history]};
    };

    globalThis.location = new URL('http://local/messages?id=2');
    const page = new Messages();
    Object.defineProperty(page, 'shadowRoot', {value: {querySelector: () => null}});
    Object.defineProperty(page, 'updateComplete', {value: Promise.resolve(true)});
    await page.refresh();
    page.draft = 'Hello';
    await page.send(new Event('submit'));
    assert.equal(page.draft, '');
    assert.deepEqual(page.messages.map(m => m.id), [1]);
    page.onOffline();
    history.push({...message, id: 2, senderId: 2, recipientId: 1, text: 'Hi'});
    page.onSync();
    await setImmediate();
    assert.equal(page.offline, false);
    assert.deepEqual(page.messages.map(m => m.id), [1, 2]);
});

test('auth forms show the rejection, block duplicate submissions and redirect only on success', async t => {
    const BrowserFormData = globalThis.FormData;
    t.after(() => {
        globalThis.FormData = BrowserFormData;
        window.location.href = 'http://local/';
    });
    globalThis.FormData = class extends Map {
        constructor(form) { super(Object.entries(form)); }
    };
    for (const [name, endpoint, target] of [
        ['Login', '/auth/login', '/'],
        ['Register', '/auth/register', '/auth/login?registered=1'],
    ]) {
        const Page = (await server.ssrLoadModule('/pages/X' + name + 'Page.ts')).default;
        const page = new Page();
        window.location.href = 'http://local' + endpoint;
        const fields = {login: 'Alice', password: 'test'};
        const event = {currentTarget: fields, preventDefault() {}};
        let attempts = 0;
        http.defaults.adapter = async config => {
            attempts++;
            assert.equal(config.url, endpoint);
            assert.deepEqual(JSON.parse(config.data), fields);
            if (attempts === 1) throw new AxiosError('Bad Request', 'ERR_BAD_REQUEST', config, null,
                {status: 400, data: {message: 'Please correct the form.'}});
            return {status: 204};
        };
        const pending = page.submit(event);
        assert.equal(page.pending, true);
        await Promise.all([pending, page.submit(event)]);
        assert.equal(attempts, 1);
        assert.equal(page.pending, false);
        assert.ok(page.render().values.includes('Please correct the form.'));
        assert.equal(window.location.href, 'http://local' + endpoint);
        await page.submit(event);
        assert.equal(window.location.href, target);
    }
});

test('API errors explain session expiry, size limits and outages without exposing server details', async () => {
    const {apiError} = await server.ssrLoadModule('/services/http-client.ts');
    for (const [status, text] of [[401, /log in/], [403, /permission/], [404, /found/],
        [413, /too large/], [429, /wait/], [500, /try again later/], [400, /fallback/]]) {
        const error = new AxiosError('Failed', '', {}, null,
            {status, data: status === 500 ? {message: 'sensitive detail'} : ''});
        assert.match(apiError(error, 'fallback'), text);
    }
    assert.match(apiError(new AxiosError('timeout', 'ECONNABORTED'), 'fallback'), /timed out/);
});

test('failed comments retain drafts, display the reason and allow retry', async () => {
    const reply = new CommentForm();
    const input = {value: 'Draft'};
    Object.defineProperty(reply, 'shadowRoot', {value: {querySelector: () => input}});
    let created = 0;
    reply.addEventListener('post-comment:created', () => created++);
    http.defaults.adapter = async () => { throw new AxiosError('Network Error', 'ERR_NETWORK'); };
    await reply.save();
    assert.equal(created, 0);
    assert.equal(input.value, 'Draft');
    assert.match(reply.request.error, /connection/);
    http.defaults.adapter = async () => ({data: {id: 1, text: 'Draft'}});
    await Promise.all([reply.save(), reply.save()]);
    assert.equal(created, 1);
    assert.equal(reply.request.error, '');
    assert.equal(input.value, '');
});

test('feed shows the reason for a failed page and clears it after retry', async () => {
    const {feed} = new Index();
    http.defaults.adapter = async () => { throw new AxiosError('Network Error', 'ERR_NETWORK'); };
    await feed.loadMore();
    assert.match(feed.error, /connection/);
    assert.equal(feed.hasMore, true);
    http.defaults.adapter = async () => ({data: []});
    await feed.loadMore();
    assert.equal(feed.error, '');
    assert.equal(feed.hasMore, false);
});

test('bot chat retains failed drafts and checks the provider without sending history', async () => {
    globalThis.location = new URL('http://local/messages?bot=gemma');
    const page = new Messages();
    Object.defineProperty(page, 'shadowRoot', {value: {querySelector: () => null}});
    Object.defineProperty(page, 'updateComplete', {value: Promise.resolve(true)});
    const keys = [];
    const history = [{id: 1, role: 'user', text: 'Hi'}, {id: 2, role: 'assistant', text: 'Hello'}];
    http.defaults.adapter = async config => {
        calls.push(config.url);
        assert.equal(config.params.bot, 'gemma');
        if (config.method === 'get') return {data: {id: 'gemma', name: 'Gemma', provider: 'ollama', model: 'gemma3:1b', configured: true, messages: []}};
        keys.push(config.headers.get('Idempotency-Key'));
        assert.deepEqual(JSON.parse(config.data), {text: 'Hi', provider: 'ollama'});
        if (calls.length === 2) throw new AxiosError('Network Error', 'ERR_NETWORK');
        return {data: {id: 'gemma', name: 'Gemma', provider: 'ollama', model: 'gemma3:1b', configured: true, messages: history}};
    };
    await page.refresh();
    page.draft = 'Hi';
    await page.send(new Event('submit'));
    assert.match(page.sendError, /connection/);
    assert.equal(page.draft, 'Hi');
    await Promise.all([page.send(new Event('submit')), page.send(new Event('submit'))]);
    assert.equal(page.draft, '');
    assert.equal(page.sendError, '');
    assert.ok(keys[0]);
    assert.equal(keys[0], keys[1]);
    assert.deepEqual(page.bot.messages, history);
    assert.deepEqual(calls, Array(3).fill('/bot/messages'));
});

test('bot chat blocks sending without a configured key', async () => {
    globalThis.location = new URL('http://local/messages?bot=gemma');
    const page = new Messages();
    Object.defineProperty(page, 'shadowRoot', {value: {querySelector: () => null}});
    Object.defineProperty(page, 'updateComplete', {value: Promise.resolve(true)});
    http.defaults.adapter = async config => {
        calls.push(config.method);
        return {data: {configured: false, messages: []}};
    };
    await page.refresh();
    page.draft = 'Hi';
    await page.send(new Event('submit'));
    assert.deepEqual(calls, ['get']);
    assert.equal(page.draft, 'Hi');
});

test('inbox loads named bots independently from personal conversations', async () => {
    globalThis.location = new URL('http://local/messages');
    const page = new Messages();
    const bots = ['gemma', 'claude', 'tutor'].map(id => ({id, name: id, configured: true}));
    http.defaults.adapter = async config => {
        assert.equal(config.url, '/bots');
        return {data: bots};
    };
    await page.loadBots();
    assert.deepEqual(page.bots, bots);
    page.contacts = [other];
    http.defaults.adapter = async () => {throw new Error('offline')};
    await page.loadBots();
    assert.equal(page.botListError, true);
    assert.deepEqual(page.contacts, [other]);
});

test('bot chat reconciles queued replies, retries the failed attempt and keeps older pages', async () => {
    globalThis.location = new URL('http://local/messages?bot=gemma&conversation=test');
    const page = new Messages();
    Object.defineProperty(page, 'shadowRoot', {value: {querySelector: () => null}});
    Object.defineProperty(page, 'updateComplete', {value: Promise.resolve(true)});
    const bot = {id: 'gemma', provider: 'ollama', configured: true};
    const prompt = {id: 51, role: 'user', text: 'Hi', status: 'queued', attempt: 1};
    const history = Array.from({length: 50}, (_, i) => ({id: i + 1, text: String(i + 1)}));
    history.push(prompt);
    let retries = 0;
    http.defaults.adapter = async config => {
        if (config.method === 'post') {
            assert.deepEqual(JSON.parse(config.data), {provider: 'ollama', retry: 51, attempt: 1});
            retries++;
            prompt.status = 'processing';
            prompt.attempt++;
        }
        const messages = history.filter(m => !config.params.before || m.id < config.params.before).slice(-50);
        return {data: { ...bot, messages: structuredClone(messages) }};
    };
    await page.refresh();
    assert.equal(page.waiting, true);
    await page.loadOlder();
    prompt.status = 'failed';
    await page.refresh();
    assert.equal(page.waiting, false);
    await Promise.all([page.retryReply(), page.retryReply()]);
    assert.equal(retries, 1);
    assert.equal(page.waiting, true);
    prompt.status = 'done';
    history.push({id: 52, role: 'assistant', text: 'Hello'});
    await page.refresh();
    await page.refresh();
    assert.equal(page.waiting, false);
    assert.deepEqual(page.bot.messages, history);
});
