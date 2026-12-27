import XBlock from '@/ui/XBlock';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import User from '@/types/user';
import {addFriend, removeFriend} from '@/api/user';

@customElement('x-friend')
export default class XFriend extends XBlock {
    static styles?: CSSResultGroup = [XBlock.styles, css`
        .header {
            display: flex;
            justify-content: space-between;
            border-bottom: 1px dashed var(--border);
        }

        .login {
            display: flex;
            align-items: center;
            padding-left: 10px;
            height: 100%;
            color: var(--link);
        }

        .login:hover {
            text-decoration: underline;
        }

        .content {
            padding: 10px;
        }
    `];

    @property({attribute: false})
    user: User;

    @property({attribute: false})
    friend: User;

    @property({attribute: 'is-friend', type: Boolean})
    isFriend = false;

    @state()
    private _pending = false;

    render() {
        return html`
            <div class="header">
                <div>
                    <a class="login" href="/profile/index?id=${this.friend.id}">${this.friend.login}</a>
                </div>

                <x-actions>
                    ${!this._pending ? html`
                        <x-action @click=${this.changeFriendship} x-icon="${this.isFriend ? 'user-minus' : 'user-plus'}"></x-action>
                    ` : ''}
                </x-actions>
            </div>

            <div class="content">
                <span>Name: ${this.friend.public}</span><br>
                <span>Age: ${this.friend.age}</span>
            </div>
        `;
    }

    private async changeFriendship() {
        if (this._pending) return;

        this._pending = true;
        try {
            const update = this.isFriend ? removeFriend : addFriend;
            await update(this.user.id, this.friend.id);

            this.dispatchEvent(new CustomEvent<User>(this.isFriend ? 'friend:removed' : 'friend:added', {
                bubbles: true,
                composed: true,
                detail: this.friend,
            }));
        } finally {
            this._pending = false;
        }
    }
}
