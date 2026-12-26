import XElement from '@/ui/XElement';
import {html} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {repeat} from 'lit/directives/repeat.js';
import User from '@/types/user';
import {getFriends, getSuggestedFriends} from '@/api/user';
import {currentUser} from '@/states';

@customElement('x-friends-page')
export default class XFriendsPage extends XElement {
    @state()
    private _suggestedFriends: User[] = [];

    @state()
    private _friends: User[] = [];

    constructor() {
        super();

        const id = currentUser().id;
        Promise.all([getFriends(id), getSuggestedFriends(id)]).then(([friends, suggestions]) => {
            this._friends = friends;
            this._suggestedFriends = suggestions;
        });

        this.addEventListener('friend:added', (e: CustomEvent<User>) => {
            this._suggestedFriends = this._suggestedFriends.filter(user => user.id !== e.detail.id);
            this._friends = [...this._friends, e.detail];
        });

        this.addEventListener('friend:removed', (e: CustomEvent<User>) => {
            this._friends = this._friends.filter(user => user.id !== e.detail.id);
            this._suggestedFriends = [e.detail, ...this._suggestedFriends];
        });
    }

    render() {
        return html`
            <h3>Friends</h3>
            ${this._friends.length ? html`
                <x-blocks>
                    ${repeat(this._friends, user => user.id, user => html`
                        <x-friend .user="${currentUser()}" .friend="${user}" is-friend></x-friend>
                    `)}
                </x-blocks>
            `: ''}

            ${this._suggestedFriends.length ? html`
                <h3>Suggestions</h3>
                <x-blocks>
                    ${repeat(this._suggestedFriends, user => user.id, user => html`
                        <x-friend .user="${currentUser()}" .friend="${user}"></x-friend>
                    `)}
                </x-blocks>
            ` : ''}
        `;
    }
}