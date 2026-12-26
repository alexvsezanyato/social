import XElement from '@/ui/XElement';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import PostData from '@/types/post';
import Modal from '@/components/XModal';
import {getUser} from '@/api/user';
import User from '@/types/user';
import {getPosts} from '@/api/post';
import PostFeed from '@/services/post-feed';
import PostForm from '@/components/XPostForm';
import {currentUser} from '@/states';

@customElement('x-profile-page')
export default class XProfilePage extends XElement {
    static styles: CSSResultGroup = [XElement.styles, css`
        .posts-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
        }

        .new-post {
            padding: 8px 10px;
            border-radius: 5px;
            font-weight: bold;
            cursor: pointer;
            background: #009432;
            color: #f7fffa;
            box-shadow: 0 2px 0 0 #006321;
            border: none;
            border-bottom: 1px solid #006321;
            transition: all .1s ease;
        }

        .new-post:hover {
            background: #009e35;
            border-bottom: 1px solid #017d2a;
            box-shadow: 0 2px 0 0 #017d2a;
        }

        .new-post:active {
            transform: translate(0, 3px);
            box-shadow: none;
        }
    `];

    private readonly authorId = Number(new URL(window.location.href).searchParams.get('id')) || currentUser().id;
    private readonly feed = new PostFeed(this, (posts, limit) =>
        getPosts({authorId: this.authorId, before: posts.at(-1)?.id, limit})
    );

    @state()
    private _user?: User;

    constructor() {
        super();

        if (this.authorId === currentUser().id) {
            this._user = currentUser();
        } else {
            getUser(this.authorId).then(user => {
                this._user = user;
            });
        }

        this.addEventListener('post:created', (e: CustomEvent<PostData>) => {
            this.postFormModal.hide();
            this.postForm.clean();
            this.feed.prepend(e.detail);
        });
    }

    render() {
        return html`
            <h3>Profile</h3>

            ${this._user !== undefined ? html`<x-profile .user="${this._user}"></x-profile>` : '...'}

            <div class="posts-header">
                <h3>Posts</h3>
                ${currentUser().id === this._user?.id ? html`<button @click="${() => this.postFormModal.show()}" class="new-post">New</button>` : ''}
            </div>

            <x-posts
                .posts=${this.feed.posts}
                .hasMore=${this.feed.hasMore && !this.feed.loading}
                .failed=${this.feed.failed}
                @posts:more=${this.feed.loadMore}
                @post:deleted=${this.feed.remove}
            ></x-posts>

            <x-modal class="post-form-modal" x-title="New post" hidden>
                <x-post-form class="post-form" slot="content"></x-post-form>
            </x-modal>
        `;
    }

    get postFormModal(): Modal {
        return this.shadowRoot.querySelector('.post-form-modal');
    }

    get postForm(): PostForm {
        return this.shadowRoot.querySelector('.post-form');
    }
}