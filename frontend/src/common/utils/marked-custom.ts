import { Injectable } from '@angular/core';
import { Marked } from 'marked';

@Injectable({
  providedIn: 'root',
})
export class MarkedCustom {
  private _marked = new Marked();

  get marked() {
    return this._marked;
  }

  constructor() {
    this._marked.use({
      //  Гарантируем, что у ЛЮБОЙ ссылки с target (даже из сырого HTML) будет rel:
      hooks: {
        postprocess(html: string): string {
          return html.replace(/<a\b([^>]*\btarget\s*=[^>]*)>/gi, (match, attrs) => {
            // Если атрибут rel уже есть в теге — дополняем его недостающими значениями
            if (/\brel\s*=/i.test(attrs)) {
              return `<a${attrs.replace(
                /\brel\s*=\s*(["'])(.*?)\1/i,
                (_: string, quote: string, existingRel: string) => {
                  const parts = new Set(existingRel.split(/\s+/).filter(Boolean));
                  parts.add('noopener');
                  parts.add('noreferrer');
                  return `rel=${quote}${Array.from(parts).join(' ')}${quote}`;
                }
              )}>`;
            }

            // Если атрибута rel нет — просто добавляем его
            return `<a${attrs} rel="noopener noreferrer">`;
          });
        }
      }
    });
  }
}
