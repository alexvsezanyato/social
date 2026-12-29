import RequestState from '@/services/request-state';
import XElement from '@/ui/XElement';
import {html, css, CSSResultGroup} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {map} from 'lit/directives/map.js';
import PostData from '@/types/post';
import {createPost} from '@/api/post';

@customElement('x-post-form')
export default class XPostForm extends XElement {
    private readonly request = new RequestState(this);

    static styles: CSSResultGroup = [XElement.styles, css`
        :host > * + * {
            border-top: 1px solid var(--divider);
        }

        textarea {
            resize: none;
            border: none;
            word-wrap: break-word;
            line-height: var(--field-line);
            outline: none;
            margin: 0;
            display: block;
            overflow-x: hidden;
            overflow-y: auto;
            padding: var(--card-padding);
            min-height: 150px;
            max-height: 500px;
            width: 100%;
        }

        textarea:focus { box-shadow: inset 0 0 0 1px var(--muted); }
        .toolbar {
            display: flex;
            gap: var(--item-gap);
            padding: var(--compact-gap);
        }

        input[type=file] {
            display: none;
        }

        .documents {
            margin: 0;
            padding: 0;
        }

        .document {
            padding: var(--compact-gap);
            display: flex;
            justify-content: space-between;
            align-items: center;
            cursor: default;
            white-space: nowrap;
            overflow: hidden;
        }

        .document .info {
            gap: var(--item-gap);
            display: flex;
            align-items: center;
            flex-grow: 1;
            overflow: hidden;
        }

        .submit-row {
            display: flex;
            align-items: center;
            min-height: var(--modal-bar-height);
            padding: var(--compact-gap);
        }

        .submit-row .panel-action {
            width: 100%;
        }

        .pictures {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: var(--item-gap);
            padding: var(--item-gap);
            margin: 0;
        }

        .picture {
            height: 70px;
            display: flex;
            justify-content: flex-end;
            background-size: contain;
            border-radius: var(--card-radius);
            padding: var(--compact-gap);
            border: 1px solid var(--border);
        }

        .picture .action, .picture .action:enabled:hover {
            background-color: var(--overlay);
            color: var(--on-primary);
            opacity: 0;
        }

        .picture:hover .action, .picture .action:focus-visible {
            opacity: 1;
        }
        @media (hover: none) { .picture .action { opacity: 1; } }
    `];

    @property({type: Array})
    pictures: File[] = [];

    @property({type: Array})
    documents: File[] = [];

    render() {
        return html`
            <div class="toolbar">
                <button type="button" class="icon-action compact" aria-label="Attach documents"
                    ?disabled=${this.request.pending} @click=${this._openFileDialog}>
                    <x-icon x-name="file-arrow-up"></x-icon>
                </button>
                <input type="file" multiple @change=${this._onDocumentsSelected}>
                <button type="button" class="icon-action compact" aria-label="Attach images"
                    ?disabled=${this.request.pending} @click=${this._openFileDialog}>
                    <x-icon x-name="file-image"></x-icon>
                </button>
                <input type="file" multiple @change=${this._onPicturesSelected}>
            </div>

            <div>
                <textarea aria-label="Post text" ?readonly=${this.request.pending} name="text"></textarea>

                ${this.pictures.length !== 0 ? html`<div>
                    <div class="pictures">
                        ${map(this.pictures, picture => html`<div class="picture" style="background: url('${URL.createObjectURL(picture)}') center / cover no-repeat">
                            <button type="button" class="icon-action compact action" aria-label="Remove image ${picture.name}"
                                ?disabled=${this.request.pending} @click=${() => this.pictures = this.pictures.filter(e => e !== picture)}>
                                <x-icon x-name="xmark"></x-icon>
                            </button>
                        </div>`)}
                    </div>
                </div>` : ''}

                ${this.documents.length !== 0 ? html`<div>
                    <div class="documents">
                        <div class="document">
                            <div class="info" style="padding-left: var(--card-padding)">${this.documents.length} document(s) to upload</div>
                            <button type="button" class="icon-action compact danger" aria-label="Remove all documents"
                                ?disabled=${this.request.pending} @click=${() => this.documents = []}>
                                <x-icon x-name="trash"></x-icon>
                            </button>
                        </div>

                        ${map(this.documents, document => html`<div class="document">
                            <div class="info"><x-icon x-name="file"></x-icon>${document.name}</div>
                            <button type="button" class="icon-action compact danger" aria-label="Remove document ${document.name}"
                                ?disabled=${this.request.pending} @click=${() => this.documents = this.documents.filter(e => e !== document)}>
                                <x-icon x-name="xmark"></x-icon>
                            </button>
                        </div>`)}
                    </div>
                </div>` : ''}
            </div>

            ${this.request.feedback()}
            <div class="submit-row">
                <button type="button" class="panel-action compact" ?disabled=${this.request.pending} @click=${this.send}>Post</button>
            </div>
        `;
    }

    get textElement(): HTMLTextAreaElement {
        return this.shadowRoot.querySelector('[name="text"]');
    }

    private _openFileDialog(e: Event) {
        const currentTarget = e.currentTarget as HTMLElement;
        (currentTarget.nextElementSibling as HTMLInputElement).click();
    }

    private _onPicturesSelected(e: Event) {
        const target = e.target as HTMLInputElement;
        this.pictures = target.files.length ? Array.from(target.files) : [];
    }

    private _onDocumentsSelected(e: Event) {
        const target = e.target as HTMLInputElement;
        this.documents = target.files.length ? Array.from(target.files) : [];
    }

    public async send() {
        await this.request.run(() => createPost({
            text: this.textElement.value,
            documents: this.documents,
            pictures: this.pictures,
        }), 'Could not publish your post.', post => {
            this.dispatchEvent(new CustomEvent<PostData>('post:created', {
                bubbles: true,
                composed: true,
                detail: post,
            }));
        });
    }

    public clean() {
        this.textElement.value = '';
        this.pictures = [];
        this.documents = [];
    }
}