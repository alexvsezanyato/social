import {css, CSSResultGroup, LitElement} from 'lit';

export default class XElement extends LitElement {
    static styles?: CSSResultGroup = css`
        * {
            box-sizing: border-box;
        }

        [hidden] {
            display: none!important;
        }

        :host {
            display: block;
        }

        input, textarea {
            color: var(--text);
            background-color: var(--field);
        }

        input:autofill {
            box-shadow: inset 0 0 0 1000px var(--field);
            -webkit-text-fill-color: var(--text);
            caret-color: var(--text);
        }

        input::placeholder, textarea::placeholder {
            color: var(--placeholder);
        }

        :focus-visible {
            outline: 2px solid var(--focus);
            outline-offset: 2px;
        }

        input:focus, textarea:focus {
            outline: none;
            border-color: var(--muted);
        }

        .request-error {
            color: var(--error);
            padding: 8px 10px;
            font-size: 13px;
            flex-basis: 100%;
            overflow-wrap: anywhere;
        }

        .request-error button {
            color: var(--link);
            background: none;
            border: none;
            cursor: pointer;
            text-decoration: underline;
        }

        a {
            text-decoration: none;
            color: var(--text);
        }
    `;
    
    public toggle() {
        this.hidden = !this.hidden;
    }

    public show() {
        this.hidden = false;
    }

    public hide() {
        this.hidden = true;
    }
}
