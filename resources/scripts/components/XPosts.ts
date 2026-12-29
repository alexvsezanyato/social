import XBlocks from '@/ui/XBlocks';
import {html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {repeat} from 'lit/directives/repeat.js';
import PostData from '@/types/post.d';
import {currentUser} from '@/states';

@customElement('x-posts')
export default class XPosts extends XBlocks {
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
            ${!this.loading && !this.error && !this.posts.length ? html`<p class="empty">No posts yet.</p>` : ''}
            ${this.hasMore ? html`
                <button type="button" class=${this.error ? 'text-action' : 'panel-action'} @click=${this.more}>
                    ${this.error ? 'Retry' : 'More'}
                </button>
            ` : ''}
        `;
    }

    private more() {
        this.dispatchEvent(new CustomEvent('posts:more'));
    }
}