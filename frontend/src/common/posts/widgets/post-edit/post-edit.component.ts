import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormField, FormRoot, submit } from '@angular/forms/signals';
import { ActivatedRoute } from '@angular/router';
import { TuiPlatform } from '@taiga-ui/cdk';
import {
  TuiAppearance,
  TuiButton,
  TuiDropdown,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiLoader,
  TuiNotificationService,
  TuiTextfield,
  TuiTitle,
} from '@taiga-ui/core';
import {
  TuiAvatar,
  TuiBadge,
  TuiChevron,
  TuiChip,
  TuiDataListWrapper,
  TuiInputChip,
  TuiSelect,
  TuiStatus,
  TuiTextarea,
} from '@taiga-ui/kit';
import { TuiCardLarge, TuiElasticContainer, TuiForm, TuiHeader } from '@taiga-ui/layout';
import { debounceTime, firstValueFrom, take } from 'rxjs';
import { AuthService } from '../../../auth/auth.service';
import { User } from '../../../auth/model/user';
import { SelectFileFromStoreModal } from '../../../filestorage/widgets/select-file-from-store/select-file-from-store.modal';
import {
  POST_CONTENT_TYPES,
  POST_CONTENT_TYPE_LABELS,
  type PostContentType,
} from '../../model/post-content-type';
import { postStatusMap, postVisibilityMap } from '../../model/post-response';
import { POST_FIELD_VIEW_MODES, type PostFieldViewMode } from '../../model/post-view-mode';
import { PostsService } from '../../posts.service';
import { PostPreviewComponent } from '../post-preview/post-preview.component';
import { applyDtoToForm, applyFormValueToDto, createPostForm } from './post-edit.form';

@Component({
  selector: 'app-post-edit',
  imports: [
    DatePipe,
    TuiCardLarge,
    TuiElasticContainer,
    TuiForm,
    TuiPlatform,
    TuiHeader,
    TuiTitle,
    TuiError,
    TuiLabel,
    TuiTextfield,
    TuiInput,
    TuiTextarea,
    TuiInputChip,
    TuiSelect,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiAvatar,
    TuiBadge,
    TuiStatus,
    TuiAppearance,
    TuiLoader,
    TuiChip,
    FormField,
    FormRoot,
    TuiButton,
    PostPreviewComponent,
  ],
  templateUrl: './post-edit.component.html',
  styleUrl: './post-edit.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostEditComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly postsService = inject(PostsService);
  private readonly notificationService = inject(TuiNotificationService);
  private readonly selectFileFromStoreModal = inject(SelectFileFromStoreModal);

  protected readonly form = createPostForm();

  private readonly debouncedThumbnailUrl = toSignal(
    toObservable(this.form.thumbnailUrl().value).pipe(debounceTime(2000)),
    { initialValue: '' },
  );

  protected readonly thumbnailPreviewUrl = computed(() => {
    const url = this.debouncedThumbnailUrl();
    return url && this.form.thumbnailUrl().valid() ? url : null;
  });

  protected readonly contentTypes = POST_CONTENT_TYPES;

  /** Пер-селект маппинг value → label («md» → «Markdown») для опций и инпута. */
  protected readonly stringifyContentType = (value: PostContentType): string =>
    POST_CONTENT_TYPE_LABELS[value] ?? value;

  protected readonly viewModes = POST_FIELD_VIEW_MODES;
  protected readonly annotationView = signal<PostFieldViewMode>('edit');
  protected readonly contentView = signal<PostFieldViewMode>('edit');

  /** Иконка и подпись для каждого режима переключателя вида поля. */
  protected readonly viewModeMeta: Record<PostFieldViewMode, { icon: string; label: string }> = {
    edit: { icon: '@tui.pen-line', label: 'Edit' },
    preview: { icon: '@tui.eye', label: 'Preview' },
    editAndPreview: { icon: '@tui.columns-2', label: 'Edit and preview' },
  };

  protected readonly isNew = signal(false);
  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);

  /** Публичный флаг для canDeactivate-гарда: есть несохранённые изменения. */
  readonly isDirty = computed(() => this.form().dirty());

  protected readonly formStatusIcon = computed(() =>
    this.isNew() || this.loadFailed() || this.form().dirty() ? '@tui.pen-line' : '@tui.cloud-check',
  );

  protected readonly formStatusAppearance = computed(() =>
    this.isNew() || this.loadFailed() || this.form().dirty() ? 'warning' : 'info',
  );

  protected readonly statusAppearance = computed(
    () => postStatusMap[this.form.status().value()].badgeAppearance,
  );

  protected readonly visibilityBadge = computed(
    () => postVisibilityMap[this.form.visibility().value()],
  );

  constructor() {
    const id = this.route.snapshot.queryParamMap.get('id');

    if (id) {
      this.loading.set(true);
      this.postsService
        .getById({ id })
        .pipe(takeUntilDestroyed())
        .subscribe({
          next: (dto) => {
            applyDtoToForm({ form: this.form, dto });
            this.loading.set(false);
          },
          error: (error: unknown) => {
            this.loadFailed.set(true);
            this.showError(error, 'Post error');
            this.loading.set(false);
          },
        });
    } else {
      this.isNew.set(true);
      this.authService.currentUser$
        .pipe(take(1), takeUntilDestroyed())
        .subscribe((user) => {
          this.form.author().value.set(defaultAuthor(user));
        });
    }
  }

  protected async onSubmit(): Promise<void> {
    await submit(this.form, async () => {
      const request = applyFormValueToDto({ formValue: this.form().value() });

      try {
        const savedPost = await firstValueFrom(this.postsService.upsert({ request }));
        this.form.createdAt().value.set(savedPost.created_at);
        this.isNew.set(false);
        this.form().reset();
      } catch (error: unknown) {
        this.showError(error, 'Post error');
      }
    });
  }

  protected selectThumbnailClick(): void {
    this.selectFileFromStoreModal.show().subscribe((result) => {
      if (result.option === 'selected' && result.url) {
        this.form.thumbnailUrl().value.set(result.url);
      }
    });
  }

  private showError(error: unknown, label: string): void {
    const err = error as { error?: { error?: string; code?: string }; message?: string };
    const message =
      err?.error?.code === 'SLUG_EXISTS'
        ? 'This slug is already used by another post'
        : (err?.error?.error ?? err?.error?.code ?? err?.message ?? 'Failed to save post');

    this.notificationService.open(message, { appearance: 'negative', label }).subscribe();
  }
}

function defaultAuthor(user: User | null): string {
  return user?.full_name?.trim() || user?.login || '';
}
