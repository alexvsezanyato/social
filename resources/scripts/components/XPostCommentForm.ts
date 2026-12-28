import RequestState from '@/services/request-state';
import XElement from '@/ui/XElement';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {createPostComment} from '@/api/post-comment';

@customElement('x-post-comment-form')
export default class XPostCommentForm extends XElement {
    private readonly request = new RequestState(this);

    static styles: CSSResultGroup = [XElement.styles, css`
        :host {
            display: flex;
            align-items: stretch;
            flex-wrap: wrap;
        }

        .input {
            flex: 1;
            min-width: 0;
            border: none;
            background: transparent;
            outline: none;
            padding: 0;
        }
    `];

    @property({attribute: false})
    public postId: number;

    render() {
        return html`
            <div class="author">
                <x-icon class="icon" x-name="user"></x-icon>
            </div>

            <input ?readonly=${this.request.pending} name="comment" class="input" type="text" placeholder="Comment">
            <x-action @click="${this.save}" x-icon="paper-plane"></x-action>
            ${this.request.feedback()}
        `;
    }

    async save() {
        const input = this.shadowRoot.querySelector('.input') as HTMLInputElement;

        await this.request.run(() => createPostComment({
            postId: this.postId,
            text: input.value,
        }), 'Could not publish your comment.', comment => {
            input.value = '';

            this.dispatchEvent(new CustomEvent('post-comment:created', {
                bubbles: true,
                composed: true,
                detail: comment,
            }));
        });
    }
}