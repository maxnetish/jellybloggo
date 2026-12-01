import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { applyDtoToForm, applyFormValueToDto, createProfileForm } from './profile-edit.form';
import { AuthService } from '../../auth.service';
import { FormField, FormRoot, submit } from '@angular/forms/signals';
import { TuiCardLarge, TuiForm, TuiHeader } from '@taiga-ui/layout';
import { TuiPlatform } from '@taiga-ui/cdk';
import {
  TuiAppearance, TuiButton,
  TuiCalendar,
  TuiError, TuiInput,
  TuiLabel,
  TuiNotificationService,
  TuiTextfield,
  TuiTitle,
} from '@taiga-ui/core';
import {
  TuiAvatar,
  TuiInputDate,
  TuiTextarea,
} from '@taiga-ui/kit';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime, firstValueFrom } from 'rxjs';
import {
  SelectFileFromStoreModal
} from '../../../filestorage/widgets/select-file-from-store/select-file-from-store.modal';

@Component({
  selector: 'app-profile-edit',
  imports: [
    TuiCardLarge,
    TuiForm,
    TuiPlatform,
    TuiHeader,
    TuiTitle,
    TuiError,
    TuiLabel,
    TuiTextfield,
    TuiTextarea,
    TuiInput,
    TuiCalendar,
    TuiInputDate,
    TuiAvatar,
    TuiAppearance,
    FormField,
    FormRoot,
    TuiButton,
  ],
  templateUrl: './profile-edit.component.html',
  styleUrl: './profile-edit.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileEditComponent {
  private readonly authService = inject(AuthService);
  private readonly notificationService = inject(TuiNotificationService);
  protected readonly form = createProfileForm();
  private readonly selectFileFromStoreModal = inject(SelectFileFromStoreModal);

  private readonly debouncedAvatarUrl = toSignal(
    toObservable(this.form.avatarUrl().value).pipe(debounceTime(2000)),
    { initialValue: '' },
  );

  protected readonly avatarPreviewUrl = computed(() => {
    const url = this.debouncedAvatarUrl();
    return url && this.form.avatarUrl().valid() ? url : null;
  });

  protected readonly formStatusIcon = computed(() =>
    this.form().dirty() ? '@tui.pen-line' : '@tui.cloud-check',
  );

  protected readonly formStatusAppearance = computed(() =>
    this.form().dirty() ? 'warning' : 'info',
  );

  constructor() {
    // Fill form from current user
    this.authService.currentUser$.pipe(
      takeUntilDestroyed(),
    ).subscribe({
      next: (currentUser) => {
        if (currentUser) {
          applyDtoToForm({profileForm: this.form, dto: currentUser});
        }
      },
    });
  }

  protected async onSubmit(): Promise<void> {
    await submit(this.form, async () => {
      const profileUpdateDto = applyFormValueToDto({
        profileFormValue: this.form().value(),
        profileUpdateDto: {},
      });

      try {
        await firstValueFrom(this.authService.updateProfile(profileUpdateDto));
        this.form().reset();
      } catch (error: unknown) {
        const err = error as { error?: { error?: string; code?: string }; message?: string };
        const message = err?.error?.error ?? err?.error?.code ?? err?.message ?? 'Failed to save';

        this.notificationService
          .open(message, { appearance: 'negative', label: 'Profile error' })
          .subscribe();
      }
    });
  }

  protected selectAvatarUrlClick() {
    this.selectFileFromStoreModal.show().subscribe((result) => {
      if (result.option === 'selected' && result.url) {
        this.form.avatarUrl().value.set(result.url);
      }
    })
  }
}
