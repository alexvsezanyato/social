import RequestState from '@/services/request-state';
import XElement from '@/ui/XElement';
import {html} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {repeat} from 'lit/directives/repeat.js';
import User from '@/types/user';
import {getFriends, getSuggestedFriends} from '@/api/user';
import {currentUser} from '@/states';

@customElement('x-friends-page')
export default class XFriendsPage extends XElement {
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

    render() {
        return html`
            <div class="sections">
                <section>
                    <h3>Friends</h3>
                    ${this.request.feedback(this.load)}
                    ${!this.request.pending && !this.request.error && !this._friends.length ? html`
                        <p class="empty">No friends yet.</p>
                    ` : ''}
                    ${this._friends.length ? html`
                        <x-blocks>
                            ${repeat(this._friends, user => user.id, user => html`
                                <x-friend .user="${currentUser()}" .friend="${user}" is-friend></x-friend>
                            `)}
                        </x-blocks>
                    `: ''}
                </section>
                ${this._suggestedFriends.length ? html`
                    <section>
                        <h3>Suggestions</h3>
                        <x-blocks>
                            ${repeat(this._suggestedFriends, user => user.id, user => html`
                                <x-friend .user="${currentUser()}" .friend="${user}"></x-friend>
                            `)}
                        </x-blocks>
                    </section>
                ` : ''}
            </div>
        `;
    }
}