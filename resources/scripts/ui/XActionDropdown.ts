import XElement from '@/ui/XElement';
import {css, CSSResultGroup, html} from 'lit';
import {customElement} from 'lit/decorators.js';
import XDropdown from './XDropdown';

@customElement('x-action-dropdown')
export default class XActionDropdown extends XElement {
    static styles: CSSResultGroup = [XElement.styles, css`
        :host {
            position: relative;
        }

        .items {
            position: absolute;
            top: 0;
            right: 0;
            z-index: 100;
            transform-origin: top right;
            animation: window-open var(--open-time) var(--open-easing);
        }
    `];

    private readonly onDocumentClick = (event: MouseEvent) => {
        if (!event.composedPath().includes(this)) this.closeMenu();
    };

    private toggleMenu() {
        if (!this.dropdown.hidden) return this.closeMenu();

        this.dropdown.show();
        this.trigger.setAttribute('aria-expanded', 'true');
        this.dropdown.querySelector('button')?.focus();
        document.addEventListener('click', this.onDocumentClick, true);
    }

    private closeMenu() {
        this.dropdown?.hide();
        this.trigger?.setAttribute('aria-expanded', 'false');
        document.removeEventListener('click', this.onDocumentClick, true);
    }

    disconnectedCallback() {
        this.closeMenu();
        super.disconnectedCallback();
    }

    private dismiss() {
        this.closeMenu();
        this.trigger.focus();
    }

    private get trigger() {
        return this.shadowRoot?.querySelector('button');
    }

    render() {
        return html`
            <button type="button" class="icon-action compact" aria-label="Actions" aria-expanded="false"
                @click=${this.toggleMenu}>
                <x-icon x-name="caret-down"></x-icon>
            </button>
            <x-dropdown class="items" hidden @keydown=${(event: KeyboardEvent) => {
                if (event.key === 'Escape') this.dismiss();
            }}>
                <button type="button" class="menu-action" @click=${this.dismiss}>
                    <x-icon x-name="caret-left"></x-icon>Back
                </button>
                <slot></slot>
            </x-dropdown>
        `;
    }

    get dropdown(): XDropdown {
        return this.shadowRoot.querySelector('.items');
    }
}
