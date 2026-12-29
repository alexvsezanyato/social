import {css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import XElement from './XElement';

@customElement('x-avatar')
export default class XAvatar extends XElement {
    static styles = [XElement.styles, css`
        :host {
            display: grid;
            place-items: center;
            flex: none;
            width: var(--avatar-size);
            height: var(--avatar-size);
            border-radius: 50%;
            background: var(--success-bg);
            color: var(--success);
            font-weight: var(--medium);
        }
        :host([muted]) { background: var(--hover); color: var(--muted); }
    `];

    @property() name = '';

    render() {
        return html`<slot>${Array.from(this.name.trim())[0]?.toUpperCase()}</slot>`;
    }
}
