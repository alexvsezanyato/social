import XElement from '@/ui/XElement';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import User from '@/types/user';

@customElement('x-profile')
export default class XProfile extends XElement {
    static styles?: CSSResultGroup = [XElement.styles, css`
        :host {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: 8px;
            padding: 0;
            margin: 0;
            margin-bottom: 15px;
        }

        :host > * {
            display: flex;
            padding: 10px;
            list-style-type: none;
            border-bottom: 1px solid var(--border);
        }

        :host > *:last-of-type {
            border-bottom: none;
        }

        .title {
            color: var(--muted);
            margin-right: 5px;
        }
    `];

    @property({type: Object})
    user: User;

    render() {
        if (this.user !== undefined) {
            return html`
                <div>
                    <div class="title">Name: </div>
                    <div class="value">${this.user.public}</div>
                </div>
                <div>
                    <div class="title">Login: </div>
                    <div class="value">${this.user.login}</div>
                </div>
                <div>
                    <div class="title">Age: </div>
                    <div class="value">${this.user.age}</div>
                </div>
            `;
        }
    }
}