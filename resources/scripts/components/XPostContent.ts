import {CSSResultGroup, css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import PostData from '@/types/post.d';
import XElement from '@/ui/XElement';

@customElement('x-post-content')
export default class XPostContent extends XElement {
    static styles: CSSResultGroup = [XElement.styles, css`
        :host {
            display: flex;
            flex-direction: column;
            gap: 12px;
        }

        .text {
            font-size: 14px;
            line-height: 1.55;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
        }
    `];

    @property({attribute: false})
    public data: PostData;

    render() {
        const {text, pictures, documents} = this.data;
        return html`
            <div class="text">${text}</div>
            ${pictures.length ? html`<x-pictures .data=${pictures}></x-pictures>` : ''}
            ${documents.length ? html`<x-documents .data=${documents}></x-documents>` : ''}
        `;
    }
}