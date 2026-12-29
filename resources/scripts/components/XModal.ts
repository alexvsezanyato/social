import XElement from '@/ui/XElement';
import {css, CSSResultGroup, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';

@customElement('x-modal')
export default class XModal extends XElement {
    static styles: CSSResultGroup = [XElement.styles, css`
        :host {
            z-index: 2;
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;

            overflow-y: auto;
            background: var(--overlay);
        }

        .wrapper {
            height: 100%;
            min-height: max-content;

            display: flex;
            justify-content: center;
            align-items: center;
        }

        .window {
            flex: 1 1 100%;
            background: var(--surface);
            border-radius: var(--card-radius);
            max-width: var(--page-width);
            margin: var(--page-padding);
            display: flex;
            flex-direction: column;
            align-items: stretch;
            align-content: stretch;
            height: max-content;
        }

        .header {
            min-height: var(--modal-bar-height);
            border-bottom: 1px solid var(--border);
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding-left: var(--card-padding);
            font-size: var(--text-size);
            font-weight: bold;
        }
    `];

    @property({attribute: 'x-title'})
    private _title: string;

    render() {
        return html`
            <div class="wrapper">
                <div class="window">
                    <div class="header">
                        <div class="title">${this._title}</div>
                        <x-action @click="${this.toggle}" x-icon="xmark"></x-action>
                    </div>
                    <div class="content">
                        <slot name="content"></slot>
                    </div>
                </div>
            </div>
        `;
    }
}