import RequestState from '@/services/request-state';
import XElement from '@/ui/XElement';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {createPostComment} from '@/api/post-comment';

@customElement('x-post-comment-form')
export default class XPostCommentForm extends XElement {
    private readonly request = new RequestState(this);

    static styles: CSSResultGroup = [XElement.styles, css`
        form {
            display: flex;
            align-items: center;
            padding: var(--compact-gap);
            padding-left: var(--card-padding);
            background: var(--page);
            border-radius: var(--control-radius);
        }

        .input {
            flex: 1;
            min-width: 0;
            border: none;
            background: transparent;
            outline: none;
            padding: 0;
            font: inherit;
        }

        form:has(.input:focus) { box-shadow: inset 0 0 0 1px var(--muted); }
        .icon-action { color: var(--success); }
        .icon-action:enabled:hover { background: var(--success-bg); }
    `];

    @property({attribute: false})
    public postId: number;

    render() {
        return html`
            <form @submit=${(event: SubmitEvent) => {
                event.preventDefault();
                this.save();
            }}>
                <input ?readonly=${this.request.pending} name="comment" class="input" type="text"
                       aria-label="Comment" placeholder="Write a comment…" required>
                <button class="icon-action" type="submit" aria-label="Send comment" ?disabled=${this.request.pending}>
                    <x-icon x-name="paper-plane"></x-icon>
                </button>
            </form>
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