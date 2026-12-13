import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TuiButton, TuiDropdown, TuiRadio } from '@taiga-ui/core';
import { TuiBlock } from '@taiga-ui/kit';
import { PostSummary } from '../../../common/posts/model/post-summary';
import { PostStatus, PostVisibility, postVisibilityMap } from '../../../common/posts/model/post-response';
import { PostsStore } from './posts.store';

let nextMenuId = 0;

/**
 * Бургер-менед строки публикаций: публикация/снятие публикации
 * (через PostsStore) и выбор видимости. Видимость пока не сохраняется —
 * меню хранит только локальное состояние выбора.
 *
 * Контент — произвольный (кнопки + радиогруппа), поэтому обычный контейнер,
 * а не `tui-data-list`: последний рассчитан на список опций (`tuiOption`) и
 * показывает empty-state «Nothing found», когда опций нет.
 *
 * У radio-кнопок `[value]`/`[name]` перехватываются `RadioControlValueAccessor`
 * (Angular forms) при наличии ngModel, поэтому DOM-атрибуты дублируются
 * `[attr.value]`/`[attr.name]`: без них браузер не группирует радиокнопки
 * и не знает их value.
 */
@Component({
  selector: 'app-post-actions-menu',
  imports: [FormsModule, TuiBlock, TuiButton, TuiDropdown, TuiRadio],
  template: `
    <button
      tuiIconButton
      appearance="flat"
      iconStart="@tui.menu"
      size="s"
      type="button"
      aria-label="Post actions"
      [tuiDropdown]="menu"
      [tuiDropdownOpen]="open()"
      (tuiDropdownOpenChange)="onOpenChange($event)"
    ></button>

    <ng-template #menu>
      <div class="post-actions-menu">
        @if (post().status === 'draft') {
          <button
            appearance="secondary-destructive"
            size="s"
            tuiButton
            type="button"
            (click)="onStatusChange('published')"
          >
            Publish
          </button>
        } @else {
          <button
            appearance="secondary-grayscale"
            size="s"
            tuiButton
            type="button"
            (click)="onStatusChange('draft')"
          >
            Unpublish
          </button>
        }
        <hr />
        @for (option of visibilityOptions; track option) {
          <label tuiBlock="s">
            <input
              size="s"
              tuiRadio
              type="radio"
              [name]="radioName"
              [attr.name]="radioName"
              [value]="option"
              [attr.value]="option"
              [ngModel]="visibility()"
              (ngModelChange)="visibility.set($event)"
            />
            {{ postVisibilityMap[option].label }}
          </label>
        }
      </div>
    </ng-template>
  `,
  styles: `
    .post-actions-menu {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      min-inline-size: 14rem;
      padding: 0.5rem;
    }

    hr {
      margin: 0;
      border: none;
      border-top: 1px solid var(--tui-border-normal);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostActionsMenuComponent {
  readonly post = input.required<PostSummary>();

  // Provided by parent component
  private readonly postsStore = inject(PostsStore);

  protected readonly postVisibilityMap = postVisibilityMap;

  protected readonly visibilityOptions = Object.keys(postVisibilityMap) as PostVisibility[];

  /** Имя уникально на инстанс: RadioControlRegistry группирует radio по name во всём документе. */
  protected readonly radioName = `post-visibility-${nextMenuId++}`;

  protected readonly open = signal(false);

  /**
   * Видимость следует за постом, но может быть изменена локально (ngModel).
   * Инициализация из поста — до рендера контента дропдауна, поэтому начальное
   * состояние всегда верно; при закрытии локальный выбор сбрасывается.
   */
  protected readonly visibility = linkedSignal<PostVisibility>(() => this.post().visibility);

  protected onOpenChange(open: boolean): void {
    this.open.set(open);

    if (!open) {
      this.visibility.set(this.post().visibility);
    }
  }

  /** Отправляет смену статуса через стор и закрывает меню; результат отразится в строке списка. */
  protected onStatusChange(status: PostStatus): void {
    this.postsStore.updateStatus({ id: this.post().id, status });
    this.open.set(false);
  }
}
