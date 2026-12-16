import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TuiButton, TuiDialogService, TuiDropdown, TuiRadio } from '@taiga-ui/core';
import { TuiBlock, TUI_CONFIRM, TuiConfirmData } from '@taiga-ui/kit';
import { filter } from 'rxjs';
import { PostSummary } from '../../../common/posts/model/post-summary';
import { PostStatus, PostVisibility, postVisibilityMap } from '../../../common/posts/model/post-response';
import { PostsStore } from './posts.store';

let nextMenuId = 0;

/**
 * TuiConfirm рендерит content через innerHTML, поэтому заголовок публикации
 * обязательно экранируется.
 */
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/**
 * Бургер-менед строки публикаций: публикация/снятие публикации, смена
 * видимости и безвозвратное удаление — все действия уходят через PostsStore.
 *
 * Контент — произвольный (кнопки + радиогруппа), поэтому обычный контейнер,
 * а не `tui-data-list`: последний рассчитан на список опций (`tuiOption`) и
 * показывает empty-state «Nothing found», когда опций нет.
 *
 * Радиокнопки работают через ngModel: TuiRadioComponent сам себя дизейблит
 * (`host: {'[disabled]': '!control'}`) без NgControl. Сценарий смены видимости
 * initiated только из `(ngModelChange)` — он эмитится исключительно на
 * пользовательский клик; программный set сигнала идёт через writeValue и
 * ngModelChange не эмитит. DOM-атрибуты дублируются `[attr.value]`/
 * `[attr.name]`: без них браузер не группирует радиокнопки и не знает их value.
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
              (ngModelChange)="onVisibilityChange(option)"
            />
            {{ postVisibilityMap[option].label }}
          </label>
        }
        @if (canDelete()) {
          <hr />
          <button
            appearance="secondary-destructive"
            size="s"
            tuiButton
            type="button"
            (click)="onDelete()"
          >
            Delete
          </button>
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
  /** Показывать кнопку удаления; передаётся родителем (только для админа). */
  readonly canDelete = input(false);

  // Provided by parent component
  private readonly postsStore = inject(PostsStore);
  private readonly dialogs = inject(TuiDialogService);

  protected readonly postVisibilityMap = postVisibilityMap;

  protected readonly visibilityOptions = Object.keys(postVisibilityMap) as PostVisibility[];

  /** Имя уникально на инстанс: RadioControlRegistry группирует radio по name во всём документе. */
  protected readonly radioName = `post-visibility-${nextMenuId++}`;

  protected readonly open = signal(false);

  /**
   * Видимость следует за постом, но может быть изменена локально выбором
   * пользователя. Инициализация из поста — до рендера контента дропдауна,
   * поэтому начальное состояние всегда верно; при закрытии локальный выбор
   * сбрасывается (в т.ч. откат неудачного запроса).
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

  /**
   * Срабатывает только на пользовательский клик (`ngModelChange` не эмитит
   * программный writeValue); отправляет смену видимости через стор и закрывает меню.
   */
  protected onVisibilityChange(option: PostVisibility): void {
    this.visibility.set(option);
    this.postsStore.updateVisibility({ id: this.post().id, visibility: option });
    this.open.set(false);
  }

  /** Спрашивает подтверждение и после него отправляет безвозвратное удаление через стор. */
  protected onDelete(): void {
    this.open.set(false);

    this.dialogs
      .open<boolean>(TUI_CONFIRM, {
        label: 'Delete post',
        size: 's',
        data: {
          content: `Permanently delete post <strong>${escapeHtml(this.post().title)}</strong>? This action cannot be undone.`,
          yes: 'Delete',
          no: 'Cancel',
          appearance: 'primary-destructive',
        } satisfies TuiConfirmData,
      })
      .pipe(filter(Boolean))
      .subscribe(() => this.postsStore.deletePost(this.post().id));
  }
}
