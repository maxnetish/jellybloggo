import { Component, effect, inject, input } from '@angular/core';
import { S3BucketBrowserStore } from './s3-bucket-browser.store';
import { S3Config } from '../../model/s3-config';
import { lastSegmentOf } from '../../model/s3-path';
import { TuiButton, TuiCheckbox, TuiIcon, TuiLink } from '@taiga-ui/core';
import { TuiElasticContainer } from '@taiga-ui/layout';
import { FuncToPipePipe } from '../../../utils/func-to-pipe';
import { DatePipe } from '@angular/common';
import { S3Object } from '@bradenmacdonald/s3-lite-client';
import { tuiBreadcrumbsOptionsProvider } from '@taiga-ui/kit';
import { TuiBreadcrumbs } from '@taiga-ui/kit/components/breadcrumbs';
import { TuiItem } from '@taiga-ui/cdk/directives/item';
import { TuiButtonLoading } from '@taiga-ui/kit';
import { S3FolderCreateModal } from '../s3-folder-create/s3-folder-create.modal';
import { FileSizeForHumanPipe } from '../../file-size';
import { S3FileActionsDropdownComponent } from './s3-file-actions-dropdown.component';
import { FilesChooser } from '../files-chooser/files-chooser';
import { S3UploadStore } from '../../s3-upload.store';
import { S3UploadProgressList } from '../s3-upload-progress-list/s3-upload-progress-list';
import { FormsModule } from '@angular/forms';
import { customAlphabet } from 'nanoid';
import { S3ObjectDetailsMiniCard } from '../s3-object-details-mini-card/s3-object-details-mini-card';
import { S3ImageUploadModal } from '../s3-image-upload/s3-image-upload.modal';
import { concatMap, EMPTY, filter, map, Observable, of, Subject } from 'rxjs';

const generateRandomKey = customAlphabet('qwertyuiopasdfghjklzxcvbnm', 16);

@Component({
  imports: [
    TuiIcon,
    TuiElasticContainer,
    FuncToPipePipe,
    DatePipe,
    TuiLink,
    TuiBreadcrumbs,
    TuiItem,
    TuiButton,
    TuiButtonLoading,
    FileSizeForHumanPipe,
    S3FileActionsDropdownComponent,
    FilesChooser,
    S3UploadProgressList,
    TuiCheckbox,
    FormsModule,
    S3ObjectDetailsMiniCard,
  ],
  selector: 'app-s3-bucket-browser',
  styleUrl: './s3-bucket-browser.scss',
  templateUrl: './s3-bucket-browser.html',
  providers: [
    tuiBreadcrumbsOptionsProvider({icon: '/'}),
  ],
})
export class S3BucketBrowser {
  private readonly store = inject(S3BucketBrowserStore);
  private readonly folderCreateModal = inject(S3FolderCreateModal);
  private readonly imageUploadModal = inject(S3ImageUploadModal);
  protected readonly uploadStore = inject(S3UploadStore);

  readonly bucket = input<S3Config | null>();

  /**
   * Входящий поток выбранных файлов. Просто эмитит файл в очередь — без показа модалки.
   */
  private readonly fileArrive = new Subject<File>();

  /**
   * Очередь загрузки: каждый файл обрабатывается по одному (concatMap).
   * Для изображений показываем cropper-модалку и ждём её результата,
   * для остальных файлов эмитим сразу. Итог — параметры для uploadStore.add.
   */
  private readonly fileQueue: Observable<{
    bucket: S3Config;
    file: File | Blob;
    name: string;
    prefix: string;
    overrideFileName?: string;
  }> = this.fileArrive.pipe(
    concatMap(file => {
      const bucket = this.store.bucket();
      if (!bucket) return EMPTY;

      const uploadFile$ = file.type.startsWith('image/')
        ? this.imageUploadModal.show({ inputs: { file } }).pipe(
            filter(result => result.option !== 'cancel'),
            map(result =>
              result.option === 'apply' && result.file ? result.file : file,
            ),
          )
        : of(file);

      return uploadFile$.pipe(
        map(uploadFile => ({
          bucket,
          file: uploadFile,
          name: file.name,
          prefix: this.store.currentPrefix(),
          overrideFileName: this.store.useRandomUploadFileName()
            ? generateRandomKey()
            : undefined,
        })),
      );
    }),
  );

  constructor() {
    this.store.wireBucket(this.bucket);
    this.uploadStore.add(this.fileQueue);

    // Когда загрузка успешно завершается — вставить файл в таблицу и убрать из очереди
    effect(() => {
      // Явно читаем status() каждого progress — Angular отслеживает эти сигналы,
      // чтобы effect срабатывал при изменении статуса (queue при этом не мутируется).
      const queue = this.uploadStore.queue();
      for (const entry of queue) {
        if (entry.progress) {
          entry.progress.status();
        }
      }

      const currentPrefix = this.store.currentPrefix();
      const currentBucket = this.store.bucket();
      if (!currentBucket) return;

      // Ищем завершённые загрузки, которые ещё не обработаны
      const completedEntries = this.uploadStore.queue().filter(
        (e) =>
          e.progress?.status() === 'success' &&
          e.prefix === currentPrefix &&
          e.bucket.id === currentBucket.id,
      );

      for (const completed of completedEntries) {
        const newObject: S3Object = {
          type: 'Object',
          key: `${completed.prefix}${completed.overrideFileName || completed.name}`,
          size: completed.file.size,
          etag: '',
          lastModified: new Date(),
        };
        this.store.insertEntry(newObject);
        this.uploadStore.removeById(completed.id);
      }
    });
  }

  protected openCreateFolder(): void {
    this.folderCreateModal.show().subscribe();
  }

  protected readonly lastSegmentOf = lastSegmentOf;

  protected readonly getFileUrl = (entry: S3Object): string => {
    const bucket = this.store.bucket();
    if (!bucket) {
      return '';
    }
    const endpoint = bucket.s3_public_end_point.replace(/\/+$/, '');
    const bucketName = bucket.s3_bucket;
    const key = entry.key;
    return `${endpoint}/${bucketName}/${key}`;
  };

  protected handleChooseFileToUpload($event: File): void {
    this.fileArrive.next($event);
  }
}
