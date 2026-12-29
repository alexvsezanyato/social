import XElement from '@/ui/XElement';
import {css, CSSResultGroup, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';

@customElement('x-modal')
export default class XModal extends XElement {
    static styles: CSSResultGroup = [XElement.styles, css`
        :host { display: contents; }

        dialog {
            width: var(--page-width);
            max-width: calc(100% - 2 * var(--page-padding));
            max-height: calc(100dvh - 2 * var(--page-padding));
            padding: 0;
            border: none;
            border-radius: var(--card-radius);
            color: var(--text);
            background: var(--surface);
        }

        dialog[open] {
            animation: window-open var(--open-time) var(--open-easing);
        }

        dialog::backdrop {
            background: var(--overlay);
            animation: backdrop-open var(--open-time) ease-out;
        }

        @keyframes backdrop-open {
            from { opacity: 0; }
        }

        .header {
            min-height: var(--modal-bar-height);
            border-bottom: 1px solid var(--divider);
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: var(--compact-gap);
            padding-left: var(--card-padding);
            font-size: var(--text-size);
            font-weight: bold;
        }
    `];

    @property({attribute: 'x-title'})
    private _title: string;

    private get dialog() {
        return this.shadowRoot.querySelector('dialog');
    }

    show() {
        super.show();
        this.dialog.showModal();
    }

    hide() {
        this.dialog.close();
        super.hide();
    }

    render() {
        return html`
            <dialog aria-labelledby="title" @cancel=${this.hide}>
                <div class="header">
                    <div id="title">${this._title}</div>
                    <button type="button" class="icon-action compact" aria-label="Close" @click=${this.hide}>
                        <x-icon x-name="xmark"></x-icon>
                    </button>
                </div>
                <slot name="content"></slot>
            </dialog>
        `;
    }
}
