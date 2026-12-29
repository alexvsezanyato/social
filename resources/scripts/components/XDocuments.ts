import XElement from '@/ui/XElement';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {map} from 'lit/directives/map.js';
import IDocument from '@/types/document';

@customElement('x-documents')
export default class XDocuments extends XElement {
    static styles: CSSResultGroup = [XElement.styles, css`
        :host {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
        }

        a {
            display: flex;
            align-items: center;
            max-width: 100%;
            padding: 0 10px 0 2px;
            border-radius: var(--control-radius);
            background: var(--page);
            color: var(--link);
        }

        a:hover {
            background: var(--hover);
        }

        span {
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
        }
    `];

    @property({attribute: false})
    public data: IDocument[];

    render() {
        return map(this.data, file => html`
            <a href="/documents/${file.id}/download" download title=${file.name}>
                <x-icon x-name="file"></x-icon>
                <span>${file.name}</span>
            </a>
        `);
    }
}