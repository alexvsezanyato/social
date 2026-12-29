import XBlock from '@/ui/XBlock';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import User from '@/types/user';

@customElement('x-profile')
export default class XProfile extends XBlock {
    static styles?: CSSResultGroup = [XBlock.styles, css`
        :host > * {
            display: flex;
            gap: var(--item-gap);
            padding: var(--card-padding);
            border-bottom: 1px solid var(--divider);
        }

        :host > *:last-of-type {
            border-bottom: none;
        }

        .value { min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }

        .title {
            flex-shrink: 0;
            color: var(--muted);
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