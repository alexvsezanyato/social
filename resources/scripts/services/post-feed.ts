import {apiError} from './http-client';
import type {ReactiveControllerHost} from 'lit';
import type Post from '@/types/post';

type LoadPage = (posts: readonly Post[], limit: number) => Promise<Post[]>;

export default class PostFeed {
    private readonly pageSize = 10;
    private readonly host: ReactiveControllerHost;
    private readonly loadPage: LoadPage;

    posts: Post[] = [];
    hasMore = true;
    loading = false;
    error = '';

    constructor(host: ReactiveControllerHost, loadPage: LoadPage) {
        this.host = host;
        this.loadPage = loadPage;
        host.addController(this);
    }

    hostConnected() {
        if (!this.posts.length) {
            this.loadMore();
        }
    }

    loadMore = async () => {
        if (this.loading || !this.hasMore) return;

        this.loading = true;
        this.error = '';
        this.host.requestUpdate();
        try {
            const page = await this.loadPage(this.posts, this.pageSize);
            const existing = new Set(this.posts.map(post => post.id));
            this.posts = [...this.posts, ...page.filter(post => !existing.has(post.id))];
            this.hasMore = page.length === this.pageSize;
        } catch (error) {
            this.error = apiError(error, 'Could not load posts.');
        } finally {
            this.loading = false;
            this.host.requestUpdate();
        }
    };

    prepend(post: Post) {
        this.posts = [post, ...this.posts.filter(item => item.id !== post.id)];
        this.host.requestUpdate();
    }

    remove = (event: CustomEvent<Post>) => {
        this.posts = this.posts.filter(post => post.id !== event.detail.id);
        this.host.requestUpdate();
    };
}
