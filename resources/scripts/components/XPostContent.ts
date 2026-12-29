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
            padding-block: var(--card-padding);
            gap: var(--card-gap);
        }

        .text {
            line-height: 1.35;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
        }
    `];

    @property({attribute: false})
    public data: PostData;

    render() {
        const {pictures, documents} = this.data;
        const text = this.data.text.replace(/^(?:[^\S\n]*\n)+|(?:\r?\n[^\S\n]*)+$/g, '');
        return html`
            ${text ? html`<div class="text">${text}</div>` : ''}
            ${pictures.length ? html`<x-pictures .data=${pictures}></x-pictures>` : ''}
            ${documents.length ? html`<x-documents .data=${documents}></x-documents>` : ''}
        `;
    }
}