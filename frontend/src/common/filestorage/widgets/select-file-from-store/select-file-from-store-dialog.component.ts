import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  linkedSignal,
  OnInit,
  untracked,
} from '@angular/core';
import type { S3Object, S3ObjectStatus } from '@bradenmacdonald/s3-lite-client';
import {
  TuiButton,
  TuiDataList,
  TuiDialogContext,
  TuiDropdown,
  TuiIcon,
  TuiLink,
  TuiScrollbar,
  TuiTitle,
} from '@taiga-ui/core';
import { TuiActiveZone, TuiObscured } from '@taiga-ui/cdk';
import { TuiItem } from '@taiga-ui/cdk/directives/item';
import { TuiBreadcrumbs } from '@taiga-ui/kit/components/breadcrumbs';
import { TuiChevron, tuiBreadcrumbsOptionsProvider } from '@taiga-ui/kit';
import { TuiHeader } from '@taiga-ui/layout';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { FileSizeForHumanPipe } from '../../file-size';
import { lastSegmentOf } from '../../model/s3-path';
import { FileManagerStore } from '../file-manager/file-manager.store';
import { S3BucketBrowserStore } from '../s3-bucket-browser/s3-bucket-browser.store';
import { SelectFileFromStoreOutputs } from './select-file-from-store.model';

type FileEntry = S3Object & { details?: S3ObjectStatus };

@Component({
  imports: [
    TuiHeader,
    TuiTitle,
    TuiButton,
    TuiChevron,
    TuiDropdown,
    TuiDataList,
    TuiObscured,
    TuiActiveZone,
    TuiIcon,
    TuiLink,
    TuiBreadcrumbs,
    TuiItem,
    TuiScrollbar,
    FileSizeForHumanPipe,
  ],
  providers: [tuiBreadcrumbsOptionsProvider({ icon: '/' })],
  templateUrl: './select-file-from-store-dialog.component.html',
  styleUrl: './select-file-from-store-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectFileFromStoreDialogComponent implements OnInit {
  protected readonly fileManager = inject(FileManagerStore);
  protected readonly browser = inject(S3BucketBrowserStore);
  protected readonly context = inject<
    TuiDialogContext<SelectFileFromStoreOutputs, void>
  >(POLYMORPHEUS_CONTEXT, { optional: true });

  protected readonly lastSegmentOf = lastSegmentOf;

  protected readonly selectedFile = linkedSignal<string, FileEntry | null>({
    // reset if change bucket or directory
    source: () => `${this.fileManager.chosenBucket()?.id ?? ''}/${this.browser.currentPrefix()}`,
    computation: () => null,
  });

  private readonly detailsRequested = linkedSignal<string, boolean>({
    // reset only when bucket or directory changes, not when entries are patched with details
    source: () => `${this.fileManager.chosenBucket()?.id ?? ''}/${this.browser.currentPrefix()}`,
    computation: () => false,
  });

  constructor() {
    effect(() => {
      const bucket = this.fileManager.chosenBucket();
      // to prevent recalcution on signals reading in wireBucket
      untracked(() => this.browser.wireBucket(bucket));
    });

    effect(() => {
      const files = this.browser.files();
      const requested = this.detailsRequested();
      // untracked to prevent recalculation on signals reading in browser.loadDetails
      untracked(() => {
        if (requested || !files.length) return;

        this.detailsRequested.set(true);
        for (const file of files) {
          this.browser.loadDetails({ key: file.key });
        }
      });
    });
  }

  ngOnInit(): void {
    this.fileManager.loadS3Configs();
  }

  protected readonly getFileUrl = (file: S3Object): string => {
    const bucket = this.fileManager.chosenBucket();
    if (!bucket) return '';

    const endpoint = bucket.s3_public_end_point.replace(/\/+$/, '');
    return `${endpoint}/${bucket.s3_bucket}/${file.key}`;
  };

  protected readonly contentType = (file: FileEntry): string =>
    file.details?.metadata['Content-Type'] ?? '';

  protected readonly isImage = (file: FileEntry): boolean =>
    this.contentType(file).startsWith('image');

  protected select(file: FileEntry): void {
    this.selectedFile.set(file);
  }

  protected cancel(): void {
    this.context?.completeWith({ option: 'cancel', url: null });
  }

  protected apply(): void {
    const file = this.selectedFile();
    if (!file) return;
    this.context?.completeWith({ option: 'selected', url: this.getFileUrl(file) });
  }
}
