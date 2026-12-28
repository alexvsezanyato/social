import XElement from '@/ui/XElement';
import {html} from 'lit';
import {customElement} from 'lit/decorators.js';
import {getRecommendedPosts} from '@/api/recommended-post';
import PostFeed from '@/services/post-feed';

@customElement('x-index-page')
export default class XIndexPage extends XElement {
    private readonly feed = new PostFeed(this, (posts, limit) =>
        getRecommendedPosts({from: posts.length, limit})
    );

    render() {
        return html`
            <h3>News</h3>
            <x-posts
                .posts=${this.feed.posts}
                .hasMore=${this.feed.hasMore && !this.feed.loading}
                .error=${this.feed.error}
                .loading=${this.feed.loading}
                @posts:more=${this.feed.loadMore}
                @post:deleted=${this.feed.remove}
            ></x-posts>
        `;
    }
}