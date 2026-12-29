import {css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import XBlock from './XBlock';

@customElement('x-toast')
export default class XToast extends XBlock {
    static styles = [XBlock.styles, css`
        :host {
            position: fixed;
            z-index: 2;
            top: var(--page-padding);
            right: var(--page-padding);
            max-width: min(var(--page-width), calc(100% - 2 * var(--page-padding) - 48px));
            display: flex;
            align-items: center;
            gap: var(--item-gap);
            padding: var(--card-padding);
            color: var(--text);
            font-weight: var(--medium);
            overflow-wrap: anywhere;
            box-shadow: 0 4px 16px var(--shadow);
            pointer-events: none;
            opacity: 0;
            transform: translateY(-4px);
            transition: opacity var(--feedback-time), transform var(--feedback-time);
        }

        :host([visible]) {
            opacity: 1;
            transform: none;
        }

        x-icon { color: var(--success); }

        @media (max-width: 760px) {
            :host { top: var(--compact-gap); }
        }
    `];

    @property({type: Boolean, reflect: true}) visible = false;
    @property() message = '';

    render() {
        return html`
            <x-icon x-name="circle-check" aria-hidden="true"></x-icon>
            <span role="status">
                <span aria-hidden=${!this.visible}>${this.message}</span>
            </span>
        `;
    }
}
