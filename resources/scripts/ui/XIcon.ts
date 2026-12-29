import XElement from '@/ui/XElement';
import {css, CSSResultGroup, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';

@customElement('x-icon')
export default class XIcon extends XElement {
    static styles: CSSResultGroup = [XElement.styles, css`
        :host {
            width: var(--icon-size);
            height: var(--icon-size);
            flex: none;
            display: flex;
            justify-content: center;
            align-items: center;
            font-size: var(--icon-size);
        }
    `];

    @property({attribute: 'x-name'})
    private _name: string;

    render() {
        return html`<wa-icon name="${this._name}"></wa-icon>`;
    }
}