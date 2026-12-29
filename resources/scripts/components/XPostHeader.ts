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

        .name { overflow-wrap: anywhere; }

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
                <x-avatar aria-hidden="true" .name=${name}></x-avatar>
                <div>
                    <a class="name" data-navigate href="/profile/index?id=${author.id}">${name}</a>
                    <div class="datetime">${createdAt.date} at ${createdAt.time}</div>
                </div>
            </div>
            ${!this.readonly ? html`
                <x-action-dropdown>
                    <button type="button" class="menu-action danger" ?disabled=${this.request.pending} @click=${this.delete}>
                        <x-icon x-name="trash"></x-icon>Delete
                    </button>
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