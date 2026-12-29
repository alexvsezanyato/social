import RequestState from '@/services/request-state';
import XBlock from '@/ui/XBlock';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import User from '@/types/user';
import {addFriend, removeFriend} from '@/api/user';

function interests(value = '') {
    const tags = new Map<string, string>();
    for (const item of value.split(',')) {
        const tag = item.trim();
        if (tag) tags.set(tag.toLowerCase(), tag);
    }
    return tags;
}

@customElement('x-friend')
export default class XFriend extends XBlock {
    private readonly request = new RequestState(this);

    static styles?: CSSResultGroup = [XBlock.styles, css`
        :host { padding: var(--card-padding); overflow-wrap: anywhere; }
        header, a, .facts, .facts span, .tags, .tag { display: flex; align-items: center; }
        header, a { gap: var(--item-gap); }
        a { flex: 1; min-width: 0; }
        a:hover strong { text-decoration: underline; }
        strong { display: block; font-size: inherit; color: var(--link); }
        small { display: block; margin-top: 2px; font-size: var(--caption-size); color: var(--muted); }
        .facts, .tags { flex-wrap: wrap; margin-top: var(--item-gap); gap: var(--compact-gap); }
        .facts { font-size: var(--caption-size); color: var(--muted); column-gap: var(--item-gap); }
        .facts span { gap: var(--compact-gap); min-width: 0; }
        wa-icon { flex-shrink: 0; }
        p { margin: var(--item-gap) 0 0; line-height: 1.35; white-space: pre-wrap; }
        .tag { gap: var(--compact-gap); padding: 2px var(--item-gap); border-radius: 999px; font-size: var(--caption-size); background: var(--page); }
        .shared { background: var(--success-bg); color: var(--success); }
    `];

    @property({attribute: false})
    user: User;

    @property({attribute: false})
    friend: User;

    @property({attribute: 'is-friend', type: Boolean})
    isFriend = false;

    render() {
        const {id, login, age, city, occupation, bio} = this.friend;
        const name = this.friend.public || login;
        const mine = interests(this.user.interests);
        const tags = [...interests(this.friend.interests)]
            .sort(([a], [b]) => Number(mine.has(b)) - Number(mine.has(a)));
        const action = this.isFriend ? 'Remove friend' : 'Add friend';
        return html`
            <header>
                <a data-navigate href="/profile/index?id=${id}">
                    <x-avatar aria-hidden="true" .name=${name}></x-avatar>
                    <span>
                        <strong>${name}</strong>
                        <small>${this.friend.public ? '@' + login + ' · ' : ''}${age} years old</small>
                    </span>
                </a>
                <button class=${this.isFriend ? 'icon-action compact danger' : 'icon-action accent large'} aria-label="${action} — ${name}"
                    title=${action} ?disabled=${this.request.pending} @click=${this.changeFriendship}>
                    <x-icon x-name=${this.isFriend ? 'user-minus' : 'user-plus'}></x-icon>
                </button>
            </header>
            ${this.request.feedback()}
            ${city || occupation ? html`
                <div class="facts">
                    ${city ? html`<span><wa-icon name="location-dot" label="City"></wa-icon>${city}</span>` : ''}
                    ${occupation ? html`<span><wa-icon name="briefcase" label="Occupation"></wa-icon>${occupation}</span>` : ''}
                </div>
            ` : ''}
            ${bio ? html`<p>${bio}</p>` : ''}
            ${tags.length ? html`
                <div class="tags">
                    ${tags.map(([key, tag]) => mine.has(key)
                        ? html`<span class="tag shared" title="Shared interest"><wa-icon name="check" label="Shared interest"></wa-icon>${tag}</span>`
                        : html`<span class="tag">${tag}</span>`)}
                </div>
            ` : ''}
        `;
    }

    private async changeFriendship() {
        const update = this.isFriend ? removeFriend : addFriend;
        await this.request.run(() => update(this.user.id, this.friend.id), 'Could not update your friends.', () => {
            this.dispatchEvent(new CustomEvent<User>(this.isFriend ? 'friend:removed' : 'friend:added', {
                bubbles: true,
                composed: true,
                detail: this.friend,
            }));
        });
    }
}
