import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  TuiButton, TuiDialogContext,
  TuiNotificationDirective,
  TuiNotificationService,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiHeader } from '@taiga-ui/layout';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { ImageCropper } from '../image-cropper/image-cropper';
import { S3ImageUploadInputs, S3ImageUploadOutputs } from './s3-image-upload.model';

@Component({
  imports: [
    TuiHeader,
    TuiTitle,
    TuiButton,
    TuiNotificationDirective,
    ImageCropper,
  ],
  templateUrl: './s3-image-upload-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class S3ImageUploadDialogComponent {
  private readonly notificationService = inject(TuiNotificationService);

  protected readonly context = inject<
    TuiDialogContext<S3ImageUploadOutputs, S3ImageUploadInputs>
  >(POLYMORPHEUS_CONTEXT, { optional: true });

  private readonly cropperRef = viewChild<ImageCropper>('cropper');

  protected readonly cropError = signal<string | null>(null);

  protected cancel(): void {
    this.context?.completeWith({ option: 'cancel' });
  }

  protected uploadAsIs(): void {
    this.context?.completeWith({ option: 'as-is' });
  }

  protected async applyAndUpload(): Promise<void> {
    const cropper = this.cropperRef();
    if (!cropper) return;

    const file = this.context?.data.file;
    if (!file) return;

    this.cropError.set(null);

    const blob = await cropper.fetchResult({ type: file.type });
    if (blob) {
      this.context?.completeWith({ option: 'apply', file: blob });
    } else {
      this.cropError.set('Failed to crop the image. Please try again.');
      this.notificationService
        .open('Failed to crop the image. Please try again.', {
          appearance: 'negative',
          label: 'Crop error',
        })
        .subscribe();
    }
  }
}
