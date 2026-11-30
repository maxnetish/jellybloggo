import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { S3Object, S3ObjectStatus } from '@bradenmacdonald/s3-lite-client';
import { patchState } from '@ngrx/signals';
import { unprotected } from '@ngrx/signals/testing';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import type { S3ConfigResponse } from '../../model/s3-config';
import { FileManagerStore } from '../file-manager/file-manager.store';
import { S3BucketBrowserStore } from '../s3-bucket-browser/s3-bucket-browser.store';
import { SelectFileFromStoreDialogComponent } from './select-file-from-store-dialog.component';

const config: S3ConfigResponse = {
  id: 'cfg-1',
  config_name: 'Test',
  s3_access_key: 'key',
  s3_access_secret: 'secret',
  s3_endpoint: null,
  s3_region: null,
  s3_bucket: 'bucket',
  s3_public_end_point: 'https://cdn.example.com/',
  created_at: '',
  updated_at: '',
};

const file: S3Object = {
  type: 'Object',
  key: 'photos/photo.png',
  lastModified: new Date('2024-01-01'),
  etag: '',
  size: 1024,
};

const imageDetails: S3ObjectStatus = {
  ...file,
  versionId: null,
  metadata: { 'Content-Type': 'image/png' },
};

describe('SelectFileFromStoreDialogComponent', () => {
  let fixture: ComponentFixture<SelectFileFromStoreDialogComponent>;
  let fileManager: InstanceType<typeof FileManagerStore>;
  let browser: InstanceType<typeof S3BucketBrowserStore>;
  let loadDetails: ReturnType<typeof vi.fn>;
  let choosePrefix: ReturnType<typeof vi.fn>;
  let completeWith: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    completeWith = vi.fn();

    await TestBed.configureTestingModule({
      imports: [SelectFileFromStoreDialogComponent],
      providers: [
        { provide: POLYMORPHEUS_CONTEXT, useValue: { data: undefined, completeWith } },
      ],
    }).compileComponents();

    fileManager = TestBed.inject(FileManagerStore);
    browser = TestBed.inject(S3BucketBrowserStore);

    vi.spyOn(fileManager, 'loadS3Configs').mockReturnValue({ destroy: () => undefined });
    vi.spyOn(browser, 'wireBucket').mockReturnValue({ destroy: () => undefined });
    loadDetails = vi.spyOn(browser, 'loadDetails').mockReturnValue({ destroy: () => undefined });
    choosePrefix = vi.spyOn(browser, 'choosePrefix').mockReturnValue({ destroy: () => undefined });
    vi.spyOn(browser, 'chooseParentPrefix').mockReturnValue({ destroy: () => undefined });

    patchState(unprotected(fileManager), { s3Configs: [config], chosenConfigId: config.id });
    patchState(unprotected(browser), {
      bucket: config,
      currentPrefix: '',
      entries: [{ ...file, details: imageDetails }],
    });

    fixture = TestBed.createComponent(SelectFileFromStoreDialogComponent);
    fixture.detectChanges();
  });

  function findButton(text: string): HTMLButtonElement | undefined {
    return Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll('button'),
    ).find((button) => button.textContent?.trim() === text);
  }

  function findRow(className: string): HTMLElement {
    return fixture.nativeElement.querySelector(className) as HTMLElement;
  }

  it('returns the public url of the clicked file', () => {
    const row = findRow('.file-row');
    row.click();
    fixture.detectChanges();

    expect(row.classList.contains('selected')).toBe(true);
    expect(findButton('Select')?.disabled).toBe(false);

    findButton('Select')?.click();

    expect(completeWith).toHaveBeenCalledWith({
      option: 'selected',
      url: 'https://cdn.example.com/bucket/photos/photo.png',
    });
  });

  it('returns cancel with null url', () => {
    findButton('Cancel')?.click();

    expect(completeWith).toHaveBeenCalledWith({ option: 'cancel', url: null });
  });

  it('navigates into folders without selecting them', () => {
    patchState(unprotected(browser), { entries: [{ type: 'CommonPrefix', prefix: 'photos/' }] });
    fixture.detectChanges();

    findRow('.directory-row').click();

    expect(choosePrefix).toHaveBeenCalledWith('photos/');
    expect(findButton('Select')?.disabled).toBe(true);
  });

  it('clears the selection on navigation', () => {
    findRow('.file-row').click();
    fixture.detectChanges();
    expect(findButton('Select')?.disabled).toBe(false);

    patchState(unprotected(browser), { currentPrefix: 'photos/' });
    fixture.detectChanges();

    expect(findButton('Select')?.disabled).toBe(true);
  });

  it('keeps the selection when details replace the entry object', () => {
    patchState(unprotected(browser), { entries: [file] });
    fixture.detectChanges();

    findRow('.file-row').click();
    fixture.detectChanges();

    patchState(unprotected(browser), { entries: [{ ...file, details: imageDetails }] });
    fixture.detectChanges();

    expect(findRow('.file-row').classList.contains('selected')).toBe(true);
    expect(findButton('Select')?.disabled).toBe(false);

    findButton('Select')?.click();

    expect(completeWith).toHaveBeenCalledWith({
      option: 'selected',
      url: 'https://cdn.example.com/bucket/photos/photo.png',
    });
  });

  it('loads object details for files without metadata', () => {
    patchState(unprotected(browser), { entries: [file] });
    fixture.detectChanges();

    expect(loadDetails).toHaveBeenCalledWith({ key: file.key });
  });

  it('does not re-request details when metadata arrives', () => {
    patchState(unprotected(browser), { entries: [file] });
    fixture.detectChanges();
    expect(loadDetails).toHaveBeenCalledTimes(1);

    patchState(unprotected(browser), { entries: [{ ...file, details: imageDetails }] });
    fixture.detectChanges();

    expect(loadDetails).toHaveBeenCalledTimes(1);
  });

  it('reloads details after returning to a directory', () => {
    patchState(unprotected(browser), { currentPrefix: 'photos/', entries: [file] });
    fixture.detectChanges();
    expect(loadDetails).toHaveBeenCalledWith({ key: file.key });

    loadDetails.mockClear();
    patchState(unprotected(browser), { currentPrefix: 'other/', entries: [] });
    fixture.detectChanges();

    patchState(unprotected(browser), { currentPrefix: 'photos/', entries: [{ ...file }] });
    fixture.detectChanges();

    expect(loadDetails).toHaveBeenCalledWith({ key: file.key });
  });

  it('shows content type and a lazy image preview from metadata', () => {
    const row = findRow('.file-row');

    expect(row.textContent).toContain('image/png');

    const image: HTMLImageElement = row.querySelector('img.image-preview') as HTMLImageElement;
    expect(image.getAttribute('loading')).toBe('lazy');
    expect(image.getAttribute('src')).toBe('https://cdn.example.com/bucket/photos/photo.png');
  });
});
