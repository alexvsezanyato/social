import XElement from '@/ui/XElement';
import {css, CSSResultGroup, html} from 'lit';
import {customElement} from 'lit/decorators.js';

@customElement('x-dropdown')
export default class XDropdown extends XElement {
    static styles: CSSResultGroup = [XElement.styles, css`
        :host {
            min-width: 120px;
            display: flex;
            flex-direction: column;
            margin-top: var(--compact-gap);
            background: var(--surface);
            border-radius: var(--control-radius);
            overflow: hidden;
            box-shadow: 0 2px 20px 5px var(--shadow);
        }

        ::slotted(*) {
            border-bottom: 1px solid var(--divider);
        }

        ::slotted(*:last-child) {
            border-bottom: none;
        }
    `];

    render() {
        return html`<slot></slot>`;
    }
}