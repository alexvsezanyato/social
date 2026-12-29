import XElement from '@/ui/XElement';
import {CSSResultGroup, css, html} from 'lit';
import {customElement, property} from 'lit/decorators.js';
import {repeat} from 'lit/directives/repeat.js';
import IPostComment from '@/types/post-comment';
import {currentUser} from '@/states';

@customElement('x-post-comments')
export default class XPostComments extends XElement {
    static styles: CSSResultGroup = [XElement.styles, css`
        :host {
            display: flex;
            flex-direction: column;
            gap: var(--item-gap);
        }
    `];

    @property({attribute: false})
    public data: IPostComment[];

    render() {
        return repeat(this.data, comment => comment.id, comment => html`
            <x-post-comment .data=${comment} ?x-readonly=${currentUser().id !== comment.author.id}></x-post-comment>
        `);
    }
}