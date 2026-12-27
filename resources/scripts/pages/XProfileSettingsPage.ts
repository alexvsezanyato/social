import XElement from '@/ui/XElement';
import {isAxiosError} from 'axios';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {patchUser} from '@/api/user';
import {currentUser} from '@/states';

@customElement('x-profile-settings-page')
export default class XProfileSettingsPage extends XElement {
    static styles?: CSSResultGroup = [XElement.styles, css`
        .sets .group {
            overflow: hidden;
            border: 1px solid var(--border);
            border-radius: 8px;
            margin-bottom: 20px;
            background: var(--surface);
        }

        .sets .group-item {
            border-top: 1px solid var(--border);
            padding-top: 5px;
            padding-bottom: 5px;
        }

        .sets .group-item:first-of-type {
            border-top: none;
            padding-top: 0;
        }

        .sets .group-item:last-of-type {
            padding-bottom: 0;
        }

        .sets .group-item > * {
            padding: 10px;
        }

        .sets .title {
            margin-top: 20px;
        }

        .sets .set-desc {
            padding: 10px 0;
            margin: 0px 10px;
            border-top: 1px dashed var(--border);
            color: var(--muted);
        }

        .sets .input {
            padding: 0;
            user-select: none;
            display: flex;
            flex-direction: row;
            justify-content: center;
            cursor: text;
            transition: background .08s ease;
        }

        .sets .input a {
            display: block; 
            padding: 10px;
        }

        .sets .input > * {
            padding: 10px;
        }

        .sets .input:hover {
            background: var(--hover);
        }

        .sets .input input {
            font-family: 'Times New Roman', Arial, 'Courier New';
            background: rgba(0, 0, 0, .0);
            border: none;
            flex-grow: 1;
            outline: none;
            cursor: text;
            padding-top: 0;
            padding-bottom: 0;
            margin: auto;
        }

        .sets .input .set-name {
            color: var(--text);
            padding-right: 0;
        }

        .sets .input a {
            color: var(--error);
            text-decoration: none;
        }

        .sets .input a:hover {
            background: rgba(231, 76, 60, .1);
        }

        .sets .error {
            color: var(--error);
            padding-top: 0;
        }

        .sets .error:empty {
            display: none;
        }

        .save-actions {
            display: flex;
            align-items: center;
            gap: 14px;
            margin-bottom: 40px;
        }

        .save-actions .apply,
        .saved {
            display: flex;
            align-items: center;
            min-height: 32px;
            padding: 0 10px;
            border-radius: 5px;
            font: bold 13px/16px Arial, sans-serif;
        }

        .sets .apply,
        .saved svg {
            background: var(--primary);
            color: var(--on-primary);
        }

        .saved svg {
            border-radius: 50%;
        }

        .saved {
            gap: 6px;
            background: var(--success-bg);
            color: var(--success);
            visibility: hidden;
            opacity: 0;
            transform: translateY(4px);
            transition: opacity 200ms ease, transform 200ms ease, visibility 200ms;
        }

        .saved[aria-hidden="false"] {
            visibility: visible;
            opacity: 1;
            transform: translateY(0);
        }

        @media (prefers-reduced-motion: reduce) {
            .saved {
                transition: none;
            }
        }

        .sets .apply {
            cursor: pointer;
            box-shadow: 0 2px 0 0 var(--primary-edge);
            border: none;
            border-bottom: 1px solid var(--primary-edge);

            transition: 
                box-shadow .1s ease,
                background .1s ease,
                transform .1s ease;
        }

        .sets .apply:hover {
            background: var(--primary-hover);
            border-bottom: 1px solid var(--primary-edge);
            box-shadow: 0 2px 0 0 var(--primary-edge);
        }

        .sets .apply:active {
            transform: translate(0, 3px);
            box-shadow: none;
        }
    `];

    @state()
    private _publicName = currentUser().public;

    @state()
    private _error = '';

    @state()
    private _status: 'idle' | 'saving' | 'saved' = 'idle';

    private _savedTimer?: ReturnType<typeof setTimeout>;

    disconnectedCallback() {
        clearTimeout(this._savedTimer);
        if (this._status === 'saved') this._status = 'idle';
        super.disconnectedCallback();
    }

    private onNameInput(event: Event) {
        clearTimeout(this._savedTimer);
        this._publicName = (event.target as HTMLInputElement).value;
        this._error = '';
        this._status = 'idle';
    }

    render() {
        const saving = this._status === 'saving';
        return html`
            <h3>Profile settings</h3>

            <div class="sets">
                <div class="group">
                    <div class="group-item">
                        <label class="input">
                            <div class="set-name">Public name: </div>
                            <input
                                .value=${this._publicName}
                                @input=${this.onNameInput}
                                ?disabled=${saving}
                                aria-describedby="public-name-error"
                            >
                        </label>
                        <div class="error" id="public-name-error" role="alert">${this._error}</div>
                        <div class="set-desc">You need a public name to post or comment.</div>
                    </div>
                </div>
                <div class="save-actions">
                    <button class="apply" @click=${this.save} ?disabled=${saving}>
                        ${saving ? 'Saving…' : 'Apply'}
                    </button>
                    <span role="status">
                        <span class="saved" aria-hidden=${this._status !== 'saved'}>
                            <svg width="16" height="16" viewBox="0 0 20 20" fill="none"
                                 stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                                <path d="M5 10l3.3 3.3L15 6.6" stroke-linecap="round" stroke-linejoin="round" />
                            </svg>
                            Saved
                        </span>
                    </span>
                </div>
            </div>
        `;
    }

    async save() {
        if (this._status === 'saving') return;

        clearTimeout(this._savedTimer);
        this._error = '';
        this._status = 'saving';
        const user = currentUser();
        const name = this._publicName;
        try {
            await patchUser(user.id, {public: name});
            user.public = name;
            this._status = 'saved';
            this._savedTimer = setTimeout(() => {
                this._status = 'idle';
            }, 2500);
        } catch (error) {
            this._status = 'idle';
            this._error = 'Could not save your settings. Please try again.';
            if (isAxiosError(error)) {
                const response = error.response;
                if (!response) {
                    this._error = 'Could not reach the server. Check your connection and try again.';
                } else if (response.status < 500 && typeof response.data?.message === 'string') {
                    this._error = response.data.message;
                }
            }
        }
    }
}