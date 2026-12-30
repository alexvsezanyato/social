import RequestState from '@/services/request-state';
import XElement from '@/ui/XElement';
import {css, html} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {repeat} from 'lit/directives/repeat.js';
import User from '@/types/user';
import {getFriends, getSuggestedFriends} from '@/api/user';
import {currentUser} from '@/states';

@customElement('x-friends-page')
export default class XFriendsPage extends XElement {
    static styles = [XElement.styles, css`
        [role="tablist"] {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: var(--compact-gap);
            padding: var(--compact-gap);
            margin-bottom: var(--heading-gap);
        }

        [role="tab"] {
            min-height: var(--action-height);
            border: none;
            border-radius: var(--control-radius);
            background: transparent;
            color: var(--muted);
            font-weight: var(--medium);
            cursor: pointer;
        }

        [role="tab"]:hover { background: var(--hover); color: var(--text); }
        [role="tab"][aria-selected="true"] { background: var(--success-bg); color: var(--success); }
    `];

    @state()
    private activeTab: 'friends' | 'suggestions' = 'friends';

    private readonly request = new RequestState(this);

    @state()
    private _suggestedFriends: User[] = [];

    @state()
    private _friends: User[] = [];

    constructor() {
        super();

        this.load();

        this.addEventListener('friend:added', (e: CustomEvent<User>) => {
            this._suggestedFriends = this._suggestedFriends.filter(user => user.id !== e.detail.id);
            this._friends = [...this._friends, e.detail];
        });

        this.addEventListener('friend:removed', (e: CustomEvent<User>) => {
            this._friends = this._friends.filter(user => user.id !== e.detail.id);
            this._suggestedFriends = [e.detail, ...this._suggestedFriends];
        });
    }

    private load() {
        const id = currentUser().id;
        return this.request.run(() => Promise.all([getFriends(id), getSuggestedFriends(id)]),
            'Could not load friends.', ([friends, suggestions]) => {
                this._friends = friends;
                this._suggestedFriends = suggestions;
            });
    }

    private onTabKey(event: KeyboardEvent) {
        switch (event.key) {
            case 'Home': this.activeTab = 'friends'; break;
            case 'End': this.activeTab = 'suggestions'; break;
            case 'ArrowLeft':
            case 'ArrowRight':
                this.activeTab = this.activeTab === 'friends' ? 'suggestions' : 'friends';
                break;
            default: return;
        }
        event.preventDefault();
        this.shadowRoot.getElementById(this.activeTab + '-tab').focus();
    }

    private list(users: User[], isFriend: boolean) {
        if (this.request.pending || this.request.error) return this.request.feedback(this.load);
        if (!users.length) {
            return html`<p class="empty">${isFriend ? 'No friends yet.' : 'No suggestions yet.'}</p>`;
        }
        return html`
            <x-blocks>
                ${repeat(users, user => user.id, user => html`
                    <x-friend .user=${currentUser()} .friend=${user} ?is-friend=${isFriend}></x-friend>
                `)}
            </x-blocks>
        `;
    }

    render() {
        const friends = this.activeTab === 'friends';
        return html`
            <x-block role="tablist" aria-label="Friends" @keydown=${this.onTabKey}>
                <button type="button" role="tab" id="friends-tab" aria-controls="friends-panel"
                    aria-selected=${friends} tabindex=${friends ? 0 : -1}
                    @click=${() => this.activeTab = 'friends'}>Friends</button>
                <button type="button" role="tab" id="suggestions-tab" aria-controls="suggestions-panel"
                    aria-selected=${!friends} tabindex=${friends ? -1 : 0}
                    @click=${() => this.activeTab = 'suggestions'}>Suggestions</button>
            </x-block>
            <section role="tabpanel" id="friends-panel" aria-labelledby="friends-tab" ?hidden=${!friends}>
                ${this.list(this._friends, true)}
            </section>
            <section role="tabpanel" id="suggestions-panel" aria-labelledby="suggestions-tab" ?hidden=${friends}>
                ${this.list(this._suggestedFriends, false)}
            </section>
        `;
    }
}
