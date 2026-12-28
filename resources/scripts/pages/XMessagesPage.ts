import {getBots, type BotInfo, getBotConversation, sendToBot, type BotConversation} from '@/api/bot';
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
        .panel { border: 1px solid var(--border); border-radius: 10px; background: var(--surface); overflow: hidden; }
        .contact, .heading, form { display: flex; align-items: center; gap: 12px; padding: 12px 14px; }
        .contact, .heading { border-bottom: 1px solid var(--divider); }
        .contact:last-child { border-bottom: none; }
        .heading { flex-wrap: wrap; overflow-wrap: anywhere; }
        .bot-note { padding: 0 14px; font-size: 12px; line-height: 1.5; }
        .contact:hover { background: var(--hover); }
        .avatar { display: grid; place-items: center; background: var(--success-bg); color: var(--success);
            width: 36px; height: 36px; border-radius: 50%; font-weight: bold; flex-shrink: 0; }
        .summary { flex: 1; min-width: 0; }
        .summary > * { display: block; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
        small, time { color: var(--muted); font-size: 11px; }
        .summary small { margin-top: 4px; font-size: 13px; }
        .thread { height: clamp(210px, 60vh, 600px); overflow-y: auto; padding: 14px; background: var(--page); }
        article { width: fit-content; max-width: 82%; padding: 9px 12px; border-radius: 13px 13px 13px 2px;
            background: var(--surface); border: 1px solid var(--border); margin-bottom: 8px; }
        article.mine { margin-left: auto; background: var(--success-bg); border-color: var(--success-border); border-radius: 13px 13px 2px 13px; }
        article div { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 14px; line-height: 1.45; }
        article time { display: block; text-align: right; margin-top: 4px; }
        form { border-top: 1px solid var(--divider); }
        input, textarea, button { font: inherit; }
        input, textarea { width: 100%; min-width: 0; padding: 10px; border-radius: 6px; border: 1px solid var(--border); }
        input { margin-bottom: 12px; }
        textarea { resize: vertical; }
        button { border: 0; color: var(--on-primary); background: var(--primary); border-radius: 5px;
            font-weight: bold; padding: 9px 14px; cursor: pointer; }
        button:disabled { opacity: .55; cursor: default; }
        .back, .older { color: var(--success); font-weight: bold; background: transparent; }
        .older { display: block; margin: 0 auto 10px; }
        p { text-align: center; color: var(--muted); }
        [role=alert] { color: var(--error); }
    `];

    private readonly me = currentUser().id;
    private readonly peerId = Number(new URL(location.href).searchParams.get('id'));
    private readonly botId = new URL(location.href).searchParams.get('bot');
    @state() private bots: BotInfo[] = [];
    @state() private botListError = false;
    @state() private bot?: BotConversation;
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
        } catch {
            this.botListError = true;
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
                this.bot = await getBotConversation(this.botId);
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
        if (this.sending || !this.draft.trim() || (this.botId && !this.bot?.configured)) return;
        this.sending = true;
        this.sendError = '';
        try {
            if (this.botId) {
                this.scrollToEnd();
                this.bot = await sendToBot(this.draft, this.bot);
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

    private inbox() {
        const latest = new Map(this.messages.map(m => [m.senderId === this.me ? m.recipientId : m.senderId, m]));
        const query = this.search.trim().toLowerCase();
        const bots = this.bots.filter(bot =>
            [bot.name, bot.provider, bot.model, 'ai assistant bot'].join(' ').toLowerCase().includes(query));
        const contacts = this.contacts.filter(u => u.id !== this.me &&
            (u.login + ' ' + u.public).toLowerCase().includes(query))
            .sort((a, b) => (latest.get(b.id)?.id ?? 0) - (latest.get(a.id)?.id ?? 0));
        return html`
            <input type="search" aria-label="Find people or bots" placeholder="Find people or bots"
                @input=${(e: Event) => this.search = (e.target as HTMLInputElement).value}>
            <div class="panel">
                ${this.botListError ? html`<p role="alert">Could not load bots. <button @click=${this.loadBots}>Retry</button></p>` : ''}
                ${repeat(bots, bot => bot.id, bot => html`
                    <a class="contact" data-navigate href="/messages?bot=${bot.id}">
                        <span class="avatar">AI</span>
                        <span class="summary">
                            <strong>${bot.name}</strong>
                            <small>${bot.provider === 'ollama' ? 'Ollama' : 'Anthropic'} · ${bot.model}</small>
                        </span>
                        ${!bot.configured ? html`<small>Not configured</small>` : ''}
                    </a>
                `)}
                ${!contacts.length && !bots.length && !this.botListError ? html`<p>No results.</p>` : ''}
                ${repeat(contacts, u => u.id, u => {
                    const message = latest.get(u.id);
                    return html`<a class="contact" data-navigate href="/messages?id=${u.id}">
                        <span class="avatar">${(u.public || u.login).slice(0, 1).toUpperCase()}</span>
                        <span class="summary">
                            <strong>${u.public || u.login}</strong>
                            <small>${message?.text ?? '@' + u.login}</small>
                        </span>
                        ${message ? html`<time>${time.format(new Date(message.createdAt))}</time>` : ''}
                    </a>`;
                })}
            </div>`;
    }

    private conversation(user: User) {
        return html`<div class="panel">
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
        return html`<div class="panel">
            <div class="heading">
                <a data-navigate href="/messages" class="back">← All</a>
                <strong>${name}</strong>
                <small>${bot.model}</small>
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

    private composer() {
        return html`
            <form @submit=${this.send}>
                <textarea rows="2" maxlength="2000" aria-label="Message" placeholder="Write a message"
                    .value=${live(this.botId && this.sending ? '' : this.draft)} ?disabled=${this.sending}
                    @input=${(e: Event) => this.draft = (e.target as HTMLTextAreaElement).value}
                    @keydown=${(e: KeyboardEvent) => {
                        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) this.send(e);
                    }}></textarea>
                <button ?disabled=${this.sending || !this.draft.trim()}>Send</button>
            </form>
            ${this.sendError ? html`<p role="alert">${this.sendError}</p>` : ''}
        `;
    }

    render() {
        return html`<h3>Messages</h3>
            ${this.offline ? html`<p>Live updates disconnected. Reconnecting…</p>` : ''}
            ${this.error ? html`<p role="alert">${this.error} <button @click=${this.refresh}>Retry</button></p>` : ''}
            ${this.loading ? html`<p>Loading…</p>`
                : this.botId ? (this.bot ? this.botConversation(this.bot) : '')
                : this.peerId ? (this.peer ? this.conversation(this.peer) : '') : this.inbox()}`;
    }
}
