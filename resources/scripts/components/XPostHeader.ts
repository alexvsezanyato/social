import RequestState from '@/services/request-state';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import PostData from '@/types/post.d';
import {deletePost} from '@/api/post';
import XElement from '@/ui/XElement';

@customElement('x-post-header')
export default class XPostHeader extends XElement {
    private readonly request = new RequestState(this);

    static styles: CSSResultGroup = [XElement.styles, css`
        :host {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: var(--item-gap);
        }

        .author {
            display: flex;
            align-items: center;
            gap: var(--item-gap);
            flex: 1;
            min-width: 0;
        }

        .avatar {
            display: grid;
            place-items: center;
            flex: 0 0 var(--avatar-size);
            height: var(--avatar-size);
            border-radius: 50%;
            background: var(--success-bg);
            color: var(--success);
            font-weight: 600;
        }

        .name {
            font-weight: bold;
            overflow-wrap: anywhere;
        }

        .name:hover {
            color: var(--link);
        }

        .datetime {
            margin-top: 2px;
            color: var(--muted);
            font-size: var(--caption-size);
        }

        x-action-dropdown {
            align-self: flex-start;
            margin: -4px -4px 0 0;
            color: var(--muted);
        }
    `];

    @property({attribute: false})
    public data: PostData;

    @property({attribute: 'x-readonly', type: Boolean})
    public readonly: boolean = false;

    render() {
        const {author, createdAt} = this.data;
        const name = author.public || author.login;
        return html`
            <div class="author">
                <span class="avatar" aria-hidden="true">${name.charAt(0).toUpperCase()}</span>
                <div>
                    <a class="name" href="/profile/index?id=${author.id}">${name}</a>
                    <div class="datetime">${createdAt.date} at ${createdAt.time}</div>
                </div>
            </div>
            ${!this.readonly ? html`
                <x-action-dropdown>
                    <x-dropdown-item @click=${this.delete} x-icon="trash" x-text="Delete"></x-dropdown-item>
                </x-action-dropdown>
            ` : ''}
            ${this.request.feedback()}
        `;
    }

    public async delete() {
        await this.request.run(() => deletePost(this.data.id), 'Could not delete this post.', () => {
            this.dispatchEvent(new CustomEvent('post:deleted', {
                bubbles: true,
                composed: true,
                detail: this.data,
            }));
        });
    }
}