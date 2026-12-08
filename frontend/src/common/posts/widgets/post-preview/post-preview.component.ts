import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { type PostContentType } from '../../model/post-content-type';

// Все ссылки с target принудительно получают rel="noopener noreferrer" (tabnabbing).
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A' && node.hasAttribute('target')) {
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

@Component({
  selector: 'app-post-preview',
  template: `<div class="post-preview" [innerHTML]="safeHtml()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostPreviewComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly source = input('');
  readonly contentType = input<PostContentType>('md');

  protected readonly safeHtml = computed(() => {
    const source = this.source();

    // DOMPurify без DOM (SSR) возвращает вход как есть — не рендерим на сервере.
    if (!source || !DOMPurify.isSupported) {
      return this.sanitizer.bypassSecurityTrustHtml('');
    }

    const rawHtml = this.contentType() === 'md' ? marked.parse(source, { async: false }) : source;

    // 'rel' не добавляем: он уже в дефолтном allow-list DOMPurify,
    // а hook выше его и так проставляет. Нужен только 'target'.
    const cleanHtml = DOMPurify.sanitize(rawHtml, { ADD_ATTR: ['target'] });

    return this.sanitizer.bypassSecurityTrustHtml(cleanHtml);
  });
}