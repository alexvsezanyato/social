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
            padding: 4px 4px 4px 13px;
            background: var(--page);
            border-radius: var(--card-radius);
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

        button {
            display: grid;
            place-items: center;
            border: none;
            padding: 0;
            background: transparent;
            color: var(--success);
            border-radius: var(--control-radius);
            cursor: pointer;
        }

        button:hover {
            background: var(--success-bg);
        }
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
                <button type="submit" aria-label="Send comment" ?disabled=${this.request.pending}>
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