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

        h3 {
            font-size: var(--heading-size);
            line-height: 1.25;
            margin: 0 0 var(--heading-gap);
        }

        .section-heading {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: var(--item-gap);
            margin-bottom: var(--heading-gap);
        }

        .section-heading h3 { margin: 0; }

        button, input, textarea { font: inherit; }

        .primary-action, .panel-action {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: var(--action-height);
            padding: 0 var(--card-padding);
            border: none;
            border-radius: var(--control-radius);
            background: var(--primary);
            color: var(--on-primary);
            font-weight: bold;
            cursor: pointer;
            transition: background-color .1s ease, transform .1s ease, box-shadow .1s ease;
        }

        .panel-action {
            padding-inline: 16px;
            background: var(--success-bg);
            color: var(--success);
            transition: background-color .15s ease, color .15s ease;
        }
        .panel-action:enabled:hover {
            background: var(--primary);
            color: var(--on-primary);
        }
        .panel-action:enabled:active {
            background: var(--primary-hover);
            color: var(--on-primary);
        }

        .primary-action { box-shadow: 0 3px 0 var(--primary-edge); }
        .primary-action:not(:disabled):hover { background: var(--primary-hover); }
        .primary-action:not(:disabled):active {
            transform: translateY(3px);
            box-shadow: none;
        }
        .primary-action:disabled, .panel-action:disabled { opacity: .55; cursor: wait; }
        @media (prefers-reduced-motion: reduce) {
            .primary-action, .panel-action { transition: none; }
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
            padding: var(--item-gap) var(--card-padding);
            font-size: var(--text-size);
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
