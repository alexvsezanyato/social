import RequestState from '@/services/request-state';
import XElement from '@/ui/XElement';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import PostCommentData from '@/types/post-comment.d';
import {deletePostComment} from '@/api/post-comment';

@customElement('x-post-comment')
export default class XPostComment extends XElement {
    private readonly request = new RequestState(this);

    static styles: CSSResultGroup = [XElement.styles, css`
        :host {
            display: flex;
            align-items: flex-start;
            gap: var(--item-gap);
        }

        .avatar {
            display: grid;
            place-items: center;
            flex: 0 0 var(--avatar-size);
            height: var(--avatar-size);
            border-radius: 50%;
            background: var(--hover);
            color: var(--muted);
            font-weight: bold;
        }

        .comment {
            flex: 1;
            min-width: 0;
            overflow-wrap: anywhere;
        }

        .name {
            font-weight: bold;
        }

        .name:hover {
            color: var(--link);
        }

        .text {
            margin-top: 2px;
            line-height: 1.35;
            white-space: pre-wrap;
        }

        x-action-dropdown {
            color: var(--muted);
        }
    `];

    @property({attribute: false})
    public data: PostCommentData;

    @property({attribute: 'x-readonly', type: Boolean})
    public readonly: boolean = false;

    render() {
        const {author, text} = this.data;
        const name = author.public || author.login;
        return html`
            <span class="avatar" aria-hidden="true">${name.charAt(0).toUpperCase()}</span>
            <div class="comment">
                <a class="name" href="/profile/index?id=${author.id}">${name}</a>
                <div class="text">${text}</div>
                ${this.request.feedback()}
            </div>
            ${!this.readonly ? html`
                <x-action-dropdown>
                    <x-dropdown-item @click=${this.delete} x-icon="trash" x-text="Delete"></x-dropdown-item>
                </x-action-dropdown>
            ` : ''}
        `;
    }

    public async delete() {
        await this.request.run(() => deletePostComment(this.data.id), 'Could not delete this comment.', () => {
            this.dispatchEvent(new CustomEvent('post-comment:deleted', {
                bubbles: true,
                composed: true,
                detail: this.data,
            }));
        });
    }
}