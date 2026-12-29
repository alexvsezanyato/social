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

        .sections {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: var(--section-gap);
        }

        .sections > section:has(> .empty) + section { position: relative; }
        .sections > section:has(> .empty) + section::before {
            content: '';
            position: absolute;
            inset-inline: 0;
            top: calc(var(--section-gap) / -2);
            border-top: 1px dashed var(--divider);
        }

        strong, .name { font-weight: var(--medium); }
        .empty { margin: 0; color: var(--muted); }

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

        .primary-action, .panel-action, .icon-action, .text-action, .menu-action {
            border: none;
            padding: 0;
            color: inherit;
            background: transparent;
            cursor: pointer;
            transition: background-color var(--hover-time), color var(--hover-time);
        }

        .primary-action, .panel-action {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: var(--action-height);
            padding: 0 var(--card-padding);
            border-radius: var(--control-radius);
            background: var(--primary);
            color: var(--on-primary);
            font-weight: bold;
        }

        .panel-action {
            padding-inline: 16px;
            background: var(--success-bg);
            color: var(--success);
        }
        .panel-action:enabled:hover {
            background: var(--primary);
            color: var(--on-primary);
        }
        .panel-action:enabled:active {
            background: var(--primary-hover);
            color: var(--on-primary);
        }

        .primary-action {
            box-shadow: 0 3px 0 var(--primary-edge);
            transition: background-color var(--hover-time), transform var(--press-time), box-shadow var(--press-time);
        }
        .primary-action:not(:disabled):hover { background: var(--primary-hover); }
        .primary-action:not(:disabled):active {
            transform: translateY(3px);
            box-shadow: none;
        }
        button:disabled { opacity: .55; cursor: default; }

        .icon-action {
            display: inline-grid;
            place-items: center;
            flex: none;
            width: var(--size, var(--action-height));
            height: var(--size, var(--action-height));
            border-radius: var(--control-radius);
        }
        .icon-action:enabled:hover, .menu-action:enabled:hover { background: var(--hover); }
        .icon-action.accent { background: var(--success-bg); color: var(--success); }
        .icon-action.accent:enabled:hover { background: var(--primary); color: var(--on-primary); }
        .danger { color: var(--muted); }
        .danger:enabled:hover, .danger:focus-visible { color: var(--error); }
        .compact { --size: var(--compact-height); min-height: var(--compact-height); }
        .icon-action.large { --size: var(--large-action); }

        .menu-action:focus-visible { outline-offset: -2px; }
        .menu-action {
            display: flex;
            align-items: center;
            width: 100%;
            gap: var(--item-gap);
            padding-inline: var(--item-gap);
            min-height: var(--action-height);
            font-weight: var(--medium);
        }
        .text-action { color: var(--link); text-decoration: underline; }
        .text-action:enabled:hover { text-decoration: none; }

        textarea.autogrow {
            resize: none;
            field-sizing: content;
            line-height: var(--field-line);
            min-height: 1lh;
            max-height: 5lh;
            overflow-y: auto;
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

        a {
            text-decoration: none;
            color: var(--text);
        }
    `;
    
    protected fitTextarea(field: HTMLTextAreaElement) {
        if (CSS.supports('field-sizing', 'content')) return;
        field.style.height = 'auto';
        field.style.height = `${field.scrollHeight}px`;
    }

    public toggle() {
        if (this.hidden) this.show();
        else this.hide();
    }

    public show() {
        this.hidden = false;
    }

    public hide() {
        this.hidden = true;
    }
}
