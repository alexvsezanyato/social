import {navigate} from '@/services/navigation';
import {getBots, type BotInfo, getBotConversation, getBotDialogs, createBotDialog, renameBotDialog,
    sendToBot, type BotConversation, type BotDialog} from '@/api/bot';
import {apiError} from '@/services/http-client';
import {css, html} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {repeat} from 'lit/directives/repeat.js';
import {live} from 'lit/directives/live.js';
import XElement from '@/ui/XElement';
import {currentUser} from '@/states';
import {events} from '@/services/events';
import {getUser, getUsers} from '@/api/user';
import {getMessages, sendMessage, type Message} from '@/api/messages';
import type User from '@/types/user';

const time = new Intl.DateTimeFormat(undefined, {dateStyle: 'short', timeStyle: 'short'});

@customElement('x-messages-page')
export default class XMessagesPage extends XElement {
    static styles = [XElement.styles, css`
        :host { max-width: 100%; }
        :host([data-chat]), .chat {
            display: flex;
            flex-direction: column;
            flex: 1;
            min-height: 0;
        }
        :host([data-chat]) { max-height: 800px; }
        .chat > :not(.thread) { flex-shrink: 0; }
        .panel { border: 1px solid var(--border); border-radius: var(--card-radius); background: var(--surface); overflow: hidden; }
        .contact, .heading, form { display: flex; align-items: center; gap: var(--item-gap); padding: var(--card-padding); }
        .contact, .heading { border-bottom: 1px solid var(--divider); }
        .contact:last-child { border-bottom: none; }
        .heading { flex-wrap: wrap; overflow-wrap: anywhere; }
        .bot-note { padding: 0 var(--card-padding); font-size: var(--caption-size); line-height: 1.5; }
        .contact:hover { background: var(--hover); }
        .rename { margin-left: auto; padding: 6px 9px; font-size: var(--caption-size); }
        button.contact { font-weight: normal; width: 100%; text-align: left; color: inherit; background: transparent; }
        button.contact:hover { background: var(--hover); }
        .avatar { display: grid; place-items: center; background: var(--success-bg); color: var(--success);
            width: var(--avatar-size); height: var(--avatar-size); border-radius: 50%; font-weight: bold; flex-shrink: 0; }
        .summary { flex: 1; min-width: 0; }
        .summary > * { display: block; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
        small, time { color: var(--muted); font-size: var(--caption-size); }
        .summary small { margin-top: 2px; }
        .thread { flex: 1; min-height: 0; overflow-y: auto; padding: var(--card-padding); background: var(--page); }
        article { width: fit-content; max-width: 82%; padding: 7px 10px; border-radius: 13px 13px 13px 2px;
            background: var(--surface); border: 1px solid var(--border); margin-bottom: var(--item-gap); }
        article.mine { margin-left: auto; background: var(--success-bg); border-color: var(--success-border); border-radius: 13px 13px 2px 13px; }
        article div { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.35; }
        article time { display: block; text-align: right; margin-top: 2px; }
        form { align-items: flex-end; border-top: 1px solid var(--divider); }
        form button { display: grid; place-items: center; flex: 0 0 42px; height: 42px; padding: 0; }
        input, .message-field { width: 100%; min-width: 0; border-radius: var(--control-radius); border: 1px solid var(--border); }
        input { padding: var(--card-padding); margin-bottom: var(--card-gap); }
        .message-field { display: flex; flex: 1; background: var(--field); overflow: hidden; }
        .message-field:focus-within { border-color: var(--muted); }
        .message-field label { flex: 1; min-width: 0; padding-block: var(--card-padding); }
        .message-scroll { position: relative; flex: none; overflow: hidden scroll; }
        .message-scroll > span { position: absolute; top: 0; width: 1px; }
        textarea {
            display: block;
            width: 100%;
            padding: 0 var(--card-padding);
            border: 0;
            border-radius: 0;
            resize: none;
            field-sizing: content;
            line-height: 20px;
            min-height: 1lh;
            max-height: 5lh;
            overflow-y: auto;
            scrollbar-width: none;
        }
        textarea::-webkit-scrollbar { display: none; }
        button { border: 0; color: var(--on-primary); background: var(--primary); border-radius: var(--control-radius);
            font-weight: bold; padding: 0 var(--card-padding); min-height: var(--action-height); cursor: pointer; }
        button:disabled { opacity: .55; cursor: default; }
        .back, .older { color: var(--success); font-weight: bold; background: transparent; }
        .older { display: block; margin: 0 auto 10px; }
        p { text-align: center; color: var(--muted); }
        [role=alert] { color: var(--error); }
        @media (max-height: 500px) {
            .section-heading:has(~ .chat) { display: none; }
            .heading, form { padding-block: 6px; }
            .heading { flex-wrap: nowrap; }
            .heading > :is(strong, small, a:not(.back)) {
                overflow: hidden;
                white-space: nowrap;
                text-overflow: ellipsis;
            }
            .back, .rename { flex-shrink: 0; }
            .bot-note { margin-block: 4px; }
            .thread { padding-block: 6px; }
        }
    `];

    private readonly me = currentUser().id;
    private readonly peerId = Number(new URL(location.href).searchParams.get('id'));
    private readonly botId = new URL(location.href).searchParams.get('bot');
    private readonly botConversationId = new URL(location.href).searchParams.get('conversation') ?? '';
    @state() private bots: BotInfo[] = [];
    @state() private botListError = false;
    @state() private bot?: BotConversation;
    @state() private dialogs: (BotDialog & {bot: BotInfo})[] = [];
    @state() private choosing = false;
    @state() private loadingBots = true;
    @state() private dialogError = '';
    @state() private dialogBusy = false;
    private syncing = false;
    private pending = false;

    @state() private contacts: User[] = [];
    @state() private peer?: User;
    @state() private messages: Message[] = [];
    @state() private search = '';
    @state() private draft = '';
    @state() private sending = false;
    @state() private loading = true;
    @state() private older = false;
    @state() private loadingOlder = false;
    @state() private offline = false;
    @state() private error = '';
    @state() private sendError = '';

    connectedCallback() {
        super.connectedCallback();
        this.toggleAttribute('data-chat', Boolean(this.botId || this.peerId));
        if (this.botId) {
            this.refresh();
            return;
        }
        if (!this.peerId) this.loadBots();
        document.querySelector('header a[href="/messages"]')?.classList.remove('has-messages');
        events.addEventListener('sync', this.onSync);
        events.addEventListener('offline', this.onOffline);
        this.refresh();
    }

    disconnectedCallback() {
        this.composerObserver.disconnect();
        events.removeEventListener('sync', this.onSync);
        events.removeEventListener('offline', this.onOffline);
        super.disconnectedCallback();
    }

    private onSync = () => {
        this.offline = false;
        this.refresh();
    };

    private onOffline = () => { this.offline = true; };

    private async loadBots() {
        this.botListError = false;
        try {
            this.bots = await getBots();
            const groups = await Promise.allSettled(this.bots.map(async bot =>
                (await getBotDialogs(bot.id)).map(dialog => ({...dialog, bot}))));
            this.dialogs = groups.flatMap(group => group.status === 'fulfilled' ? group.value : []);
            this.botListError = groups.some(group => group.status === 'rejected');
        } catch {
            this.botListError = true;
        } finally {
            this.loadingBots = false;
        }
    }

    private async refresh() {
        if (this.syncing) {
            this.pending = true;
            return;
        }
        this.syncing = true;
        try {
            if (this.botId) {
                this.bot = await getBotConversation(this.botId, this.botConversationId || undefined);
                this.scrollToEnd();
            } else if (this.peerId) {
                const [peer, page] = await Promise.all([this.peer ?? getUser(this.peerId), getMessages(this.peerId)]);
                this.peer = peer;
                const thread = this.shadowRoot.querySelector('.thread');
                const follow = !thread || thread.scrollHeight - thread.scrollTop - thread.clientHeight < 60;
                // A long outage can leave a gap. Restart at the latest page in that case.
                const last = this.messages.at(-1);
                if (!last || (page.length === 50 && page[0].id > last.id)) {
                    this.messages = page;
                    this.older = page.length === 50;
                } else {
                    this.mergeMessages(page);
                }
                if (follow) this.scrollToEnd();
            } else {
                [this.contacts, this.messages] = await Promise.all([getUsers(), getMessages()]);
            }
            this.error = '';
        } catch (error) {
            this.error = apiError(error, 'Could not load messages.');
        } finally {
            this.loading = false;
            this.syncing = false;
            if (this.pending && this.isConnected) {
                this.pending = false;
                this.refresh();
            }
        }
    }

    private mergeMessages(items: Message[]) {
        const byId = new Map([...this.messages, ...items].map(item => [item.id, item]));
        this.messages = [...byId.values()].sort((a, b) => a.id - b.id);
    }

    private async scrollToEnd() {
        await this.updateComplete;
        const thread = this.shadowRoot.querySelector('.thread');
        if (thread) thread.scrollTop = thread.scrollHeight;
    }

    private async loadOlder() {
        if (this.loadingOlder) return;
        this.loadingOlder = true;
        try {
            const page = await getMessages(this.peerId, this.messages[0].id);
            this.error = '';
            this.mergeMessages(page);
            this.older = page.length === 50;
        } catch (error) {
            this.error = apiError(error, 'Could not load older messages.');
        } finally {
            this.loadingOlder = false;
        }
    }

    private async send(event: Event) {
        event.preventDefault();
        if (this.sending || this.dialogBusy || !this.draft.trim() || (this.botId && !this.bot?.configured)) return;
        this.sending = true;
        this.sendError = '';
        try {
            if (this.botId) {
                this.scrollToEnd();
                this.bot = await sendToBot(this.draft, this.bot, this.botConversationId || undefined);
            } else {
                this.mergeMessages([await sendMessage(this.peerId, this.draft)]);
            }
            this.draft = '';
            this.scrollToEnd();
        } catch (error) {
            this.sendError = apiError(error, 'Could not send your message. Please try again.');
        } finally {
            this.sending = false;
            await this.updateComplete;
            this.shadowRoot.querySelector('textarea')?.focus();
        }
    }

    private async createDialog(bot: BotInfo) {
        if (this.dialogBusy) return;
        this.dialogBusy = true;
        this.dialogError = '';
        try {
            const dialog = await createBotDialog(bot.id);
            if (this.isConnected) navigate(`/messages?bot=${bot.id}&conversation=${dialog.id}`);
        } catch (error) {
            this.dialogError = apiError(error, 'Could not create conversation.');
        } finally { this.dialogBusy = false; }
    }

    private async renameDialog(bot: BotConversation) {
        if (!bot.conversationId || this.dialogBusy) return;
        const title = window.prompt('Conversation name', bot.title)?.trim();
        if (!title || title === bot.title) return;
        this.dialogBusy = true;
        this.dialogError = '';
        try {
            const renamed = await renameBotDialog(bot.id, bot.conversationId, title);
            this.bot = {...bot, title: renamed.title};
        } catch (error) {
            this.dialogError = apiError(error, 'Could not rename conversation.');
        } finally { this.dialogBusy = false; }
    }

    private inbox() {
        const latest = new Map(this.messages.map(m => [m.senderId === this.me ? m.recipientId : m.senderId, m]));
        const query = this.search.trim().toLowerCase();
        const matches = (value: string) => value.toLowerCase().includes(query);
        const rows = this.contacts.filter(u => u.id !== this.me && matches(u.login + ' ' + u.public)
            && (this.choosing || latest.has(u.id))).map(u => {
            const message = latest.get(u.id);
            const name = u.public || u.login;
            return {key: 'user-' + u.id, date: message?.createdAt, view: html`
                <a class="contact" data-navigate href="/messages?id=${u.id}">
                    <span class="avatar">${name.slice(0, 1).toUpperCase()}</span>
                    <span class="summary"><strong>${name}</strong><small>${message?.text ?? '@' + u.login}</small></span>
                    ${message ? html`<time>${time.format(new Date(message.createdAt))}</time>` : ''}
                </a>`};
        });
        if (this.choosing) {
            for (const bot of this.bots) {
                if (!matches([bot.name, bot.provider, bot.model, 'ai assistant bot'].join(' '))) continue;
                const count = this.dialogs.filter(d => d.bot.id === bot.id).length;
                rows.push({key: 'bot-' + bot.id, date: undefined, view: html`
                    <button class="contact" ?disabled=${this.dialogBusy || count >= 30}
                        @click=${() => this.createDialog(bot)}>
                        <span class="avatar">AI</span>
                        <span class="summary"><strong>${bot.name}</strong><small>${bot.model}</small></span>
                        <small>${bot.configured ? count + '/30' : 'Not configured'}</small>
                    </button>`});
            }
            rows.sort((a,b) => Number(b.key.startsWith('bot-')) - Number(a.key.startsWith('bot-')));
        } else {
            for (const {id, title, bot, updatedAt} of this.dialogs) {
                if (!matches([title, bot.name, bot.model].join(' '))) continue;
                rows.push({key: bot.id + ':' + id, date: updatedAt, view: html`
                    <a class="contact" data-navigate href="/messages?bot=${bot.id}&conversation=${id}">
                        <span class="avatar">AI</span>
                        <span class="summary"><strong>${title}</strong><small>${bot.name} · ${bot.model}</small></span>
                        <time>${time.format(new Date(updatedAt))}</time>
                    </a>`});
            }
            rows.sort((a,b) => Date.parse(b.date!) - Date.parse(a.date!));
        }
        const label = this.choosing ? 'Find people or bots' : 'Search conversations';
        return html`
            <input type="search" aria-label=${label} placeholder=${label} .value=${live(this.search)}
                @input=${(e: Event) => this.search = (e.target as HTMLInputElement).value}>
            <div class="panel">
                ${this.botListError ? html`<p role="alert">Could not load all bot chats. <button @click=${this.loadBots}>Retry</button></p>` : ''}
                ${this.loadingBots ? html`<p>Loading…</p>` : ''}
                ${!rows.length && !this.loadingBots ? html`<p>${query || this.choosing ? 'No results.' : 'No conversations yet. Select New chat to start.'}</p>` : ''}
                ${repeat(rows, row => row.key, row => row.view)}
            </div>`;
    }

    private conversation(user: User) {
        return html`<div class="panel chat">
            <div class="heading">
                <a data-navigate href="/messages" class="back">← All</a>
                <a data-navigate href="/profile/index?id=${user.id}">${user.public || user.login}</a>
            </div>
            <div class="thread" role="log" aria-label="Conversation">
                ${this.older ? html`<button class="older" ?disabled=${this.loadingOlder} @click=${this.loadOlder}>Earlier messages</button>` : ''}
                ${!this.messages.length ? html`<p>Send the first message.</p>` : ''}
                ${repeat(this.messages, m => m.id, m => html`
                    <article class=${m.senderId === this.me ? 'mine' : ''}>
                        <div>${m.text}</div>
                        <time datetime=${m.createdAt}>${time.format(new Date(m.createdAt))}</time>
                    </article>`)}
            </div>
            ${this.composer()}
        </div>`;
    }

    private botConversation(bot: BotConversation) {
        const local = bot.provider === 'ollama';
        const name = bot.name;
        return html`<div class="panel chat">
            <div class="heading">
                <a data-navigate href="/messages" class="back">← All</a>
                <strong>${bot.title || name}</strong>
                <small>${name} · ${bot.model}</small>
                ${bot.conversationId && (this.botConversationId || bot.messages.length) ? html`
                    <button class="rename" ?disabled=${this.sending || this.dialogBusy}
                        @click=${() => this.renameDialog(bot)}>Rename</button>` : ''}
            </div>
            <p class="bot-note">${local
                ? 'This chat runs on the server using Ollama.'
                : 'Messages in this chat and recent context are sent to Anthropic.'}</p>
            <div class="thread" role="log" aria-label="Chat with ${name}">
                ${!bot.configured ? html`<p role="status">${name} is not configured. Ask the administrator to set the API key.</p>` : ''}
                ${bot.configured && !bot.messages.length && !this.sending ? html`<p>Ask a question.</p>` : ''}
                ${bot.messages.map(m => html`
                    <article class=${m.role === 'user' ? 'mine' : ''}>
                        <div>${m.text}</div>
                        <time datetime=${m.createdAt}>${time.format(new Date(m.createdAt))}</time>
                    </article>`)}
                ${this.sending ? html`
                    <article class="mine"><div>${this.draft}</div></article>
                    <p role="status">${name} is typing…</p>
                ` : ''}
            </div>
            ${bot.configured ? this.composer() : ''}
        </div>`;
    }

    private readonly composerObserver = new ResizeObserver(() => this.sizeComposer());

    private sizeComposer() {
        const field = this.shadowRoot.querySelector('textarea');
        if (!field) return;
        if (!CSS.supports('field-sizing', 'content')) {
            field.style.height = 'auto';
            field.style.height = `${field.scrollHeight}px`;
        }
        // Match the two scroll ranges while keeping the text inset from the frame.
        const bar = this.shadowRoot.querySelector<HTMLElement>('.message-scroll')!;
        const spacer = bar.querySelector('span')!;
        const overflow = field.scrollHeight - field.clientHeight;
        bar.hidden = overflow <= 0;
        spacer.style.height = overflow > 0 ? `${bar.clientHeight + overflow}px` : '0';
        bar.scrollTop = field.scrollTop;
    }

    protected updated() {
        const field = this.shadowRoot.querySelector('textarea');
        if (!field) return;
        this.composerObserver.observe(field);
        this.sizeComposer();
    }

    private syncScroll(event: Event) {
        const source = event.currentTarget as HTMLElement;
        const target = this.shadowRoot.querySelector<HTMLElement>(
            source instanceof HTMLTextAreaElement ? '.message-scroll' : 'textarea'
        );
        if (target && target.scrollTop !== source.scrollTop) target.scrollTop = source.scrollTop;
    }

    private composer() {
        return html`
            <form @submit=${this.send}>
                <div class="message-field">
                  <label>
                    <textarea rows="1" maxlength="2000" aria-label="Message" placeholder="Write a message"
                        @scroll=${this.syncScroll}
                        .value=${live(this.botId && this.sending ? '' : this.draft)} ?disabled=${this.sending}
                        @input=${(e: Event) => this.draft = (e.target as HTMLTextAreaElement).value}
                        @keydown=${(e: KeyboardEvent) => {
                            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) this.send(e);
                        }}></textarea>
                  </label>
                  <div class="message-scroll" aria-hidden="true" tabindex="-1" @scroll=${this.syncScroll}><span></span></div>
                </div>
                <button type="submit" aria-label="Send message" title="Send message"
                    ?disabled=${this.sending || this.dialogBusy || !this.draft.trim()}>
                    <x-icon x-name="paper-plane"></x-icon>
                </button>
            </form>
            ${this.sendError ? html`<p role="alert">${this.sendError}</p>` : ''}
        `;
    }

    render() {
        return html`<div class="section-heading">
                <h3>${this.choosing ? 'New chat' : 'Messages'}</h3>
                ${!this.peerId && !this.botId ? html`
                    <button class="primary-action" ?disabled=${this.dialogBusy} @click=${() => {
                        this.choosing = !this.choosing;
                        this.search = this.dialogError = '';
                    }}>${this.choosing ? 'Cancel' : '+ New chat'}</button>`
                    : this.error ? html`<a data-navigate href="/messages" class="back">← All</a>` : ''}
            </div>
            ${this.dialogError ? html`<p role="alert">${this.dialogError}</p>` : ''}
            ${this.offline ? html`<p>Live updates disconnected. Reconnecting…</p>` : ''}
            ${this.error ? html`<p role="alert">${this.error} <button @click=${this.refresh}>Retry</button></p>` : ''}
            ${this.loading ? html`<p>Loading…</p>`
                : this.botId ? (this.bot ? this.botConversation(this.bot) : '')
                : this.peerId ? (this.peer ? this.conversation(this.peer) : '') : this.inbox()}`;
    }
}
