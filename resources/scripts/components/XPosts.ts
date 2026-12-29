import XElement from '@/ui/XElement';
import {css, CSSResultGroup, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {repeat} from 'lit/directives/repeat.js';
import PostData from '@/types/post.d';
import {currentUser} from '@/states';

@customElement('x-posts')
export default class XPosts extends XElement {
    static styles?: CSSResultGroup = [XElement.styles, css`
        :host {
            display: flex;
            flex-direction: column;
            gap: var(--card-gap);
        }
    `];

    @property({attribute: false})
    posts: PostData[] = [];

    @property({type: Boolean})
    hasMore = false;

    @property({type: Boolean})
    loading = false;

    @property({attribute: false})
    error = '';

    render() {
        return html`
            ${repeat(this.posts, post => post.id, post => html`
                <x-post .data=${post} ?x-readonly=${currentUser().id !== post.author.id}></x-post>
            `)}
            ${this.error ? html`<div role="alert" class="request-error">${this.error}</div>` : ''}
            ${this.loading ? html`<span role="status">Loading posts…</span>` : ''}
            ${!this.loading && !this.error && !this.posts.length ? 'No posts yet.' : ''}
            ${this.hasMore ? html`
                <x-block>
                    <x-action @click=${this.more} x-text="${this.error ? 'Retry' : 'More'}"></x-action>
                </x-block>
            ` : ''}
        `;
    }

    private more() {
        this.dispatchEvent(new CustomEvent('posts:more'));
    }
}