import { inject, Injectable, Injector } from '@angular/core';
import { TuiDialogService } from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { defaultIfEmpty } from 'rxjs';
import { S3ImageUploadDialogComponent } from './s3-image-upload-dialog.component';
import { S3ImageUploadInputs, S3ImageUploadOutputs } from './s3-image-upload.model';

@Injectable({
  providedIn: 'root',
})
export class S3ImageUploadModal {
  private readonly tuiDialogService = inject(TuiDialogService);

  show({
    injector,
    inputs,
  }: {
    injector?: Injector;
    inputs: S3ImageUploadInputs;
  }) {
    return this.tuiDialogService
      .open<S3ImageUploadOutputs>(
        new PolymorpheusComponent(S3ImageUploadDialogComponent, injector),
        {
          data: { ...inputs },
          size: null,
        },
      )
      .pipe(
        defaultIfEmpty({
          option: 'cancel',
        } as S3ImageUploadOutputs),
      );
  }
}
