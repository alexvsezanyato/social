import XElement from '@/ui/XElement';
import {css, CSSResultGroup, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';

@customElement('x-block')
export default class XBlock extends XElement {
    static styles?: CSSResultGroup = [XElement.styles, css`
        :host {
            background: var(--surface);
            border-radius: var(--card-radius);
            border: 1px solid var(--border);
        }
    `];

    render() {
        return html`<slot></slot>`;
    }
}