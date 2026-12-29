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
            border-bottom: 1px solid var(--border);
        }

        :host > *:last-of-type {
            border-bottom: none;
        }

        .value { min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }

        .title {
            flex-shrink: 0;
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
                ${[
                    ['City', this.user.city],
                    ['Occupation', this.user.occupation],
                    ['Interests', this.user.interests],
                    ['About me', this.user.bio],
                ].map(([label, value]) => value ? html`
                    <div>
                        <div class="title">${label}:</div>
                        <div class="value">${value}</div>
                    </div>
                ` : '')}
            `;
        }
    }
}