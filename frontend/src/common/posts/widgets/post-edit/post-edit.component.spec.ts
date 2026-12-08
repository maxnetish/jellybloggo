import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { TuiNotificationService } from '@taiga-ui/core';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../auth/auth.service';
import { Role } from '../../../auth/model/user-role';
import { User } from '../../../auth/model/user';
import { SelectFileFromStoreModal } from '../../../filestorage/widgets/select-file-from-store/select-file-from-store.modal';
import { PostResponse } from '../../model/post-response';
import { PostsService } from '../../posts.service';
import { PostEditComponent } from './post-edit.component';
import { Attachment } from '../../model/attachment';

const user: User = {
  id: 'user123456',
  login: 'alice',
  roles: [Role.author],
  full_name: 'Alice',
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
};

const attachment: Attachment = {
  id: 'file12345',
  url: 'https://example.com/file.png',
  label: 'File',
};

const post: PostResponse = {
  id: 'post123456',
  owner_id: user.id,
  author: null,
  status: 'published',
  visibility: 'public',
  thumbnail_url: null,
  slug: 'existing-post',
  title: 'Existing post',
  annotation: null,
  content: 'Existing body',
  content_type: 'md',
  tags: ['news'],
  attachments: [attachment],
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
};

describe('PostEditComponent', () => {
  let fixture: ComponentFixture<PostEditComponent>;
  let component: PostEditComponent;
  let getById: ReturnType<typeof vi.fn>;
  let upsert: ReturnType<typeof vi.fn>;
  let openNotification: ReturnType<typeof vi.fn>;

  async function setup(
    queryParams: Record<string, string> = {},
    options: { getByIdResult?: ReturnType<typeof throwError> } = {},
  ) {
    getById = vi.fn(() => options.getByIdResult ?? of(post));
    upsert = vi.fn(() => of(post));
    openNotification = vi.fn(() => of(undefined));

    await TestBed.configureTestingModule({
      imports: [PostEditComponent],
      providers: [
        { provide: AuthService, useValue: { currentUser$: of(user) } },
        { provide: PostsService, useValue: { getById, upsert } },
        { provide: TuiNotificationService, useValue: { open: openNotification } },
        { provide: SelectFileFromStoreModal, useValue: { show: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PostEditComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  }

  it('defaults author to the current user for a new post', async () => {
    await setup();

    expect(component['isNew']()).toBe(true);
    expect(component['form'].author().value()).toBe('Alice');
    expect(getById).not.toHaveBeenCalled();
  });

  it('shows the thumbnail preview after debounce and hides it for an invalid url', async () => {
    await setup();
    component['form'].thumbnailUrl().value.set('https://example.com/cover.png');
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(fixture.nativeElement.querySelector('.thumbnail-preview')).toBeNull();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelector('.thumbnail-preview-image')?.getAttribute('src'),
      ).toBe('https://example.com/cover.png');
    }, { timeout: 3000 });

    component['form'].thumbnailUrl().value.set('not a url');
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(fixture.nativeElement.querySelector('.thumbnail-preview')).toBeNull();
  });

  it('saves a new post with a generated id and optional fields omitted', async () => {
    await setup();
    component['form'].slug().value.set('new-post');
    component['form'].title().value.set('New post');
    component['form'].content().value.set('Body');

    await component['onSubmit']();

    expect(upsert).toHaveBeenCalledTimes(1);
    const request = upsert.mock.calls[0][0].request;
    expect(request.id).toMatch(/^[A-Za-z0-9]{10}$/);
    expect(request).toMatchObject({
      author: 'Alice',
      slug: 'new-post',
      title: 'New post',
      content: 'Body',
      contentType: 'md',
      tags: [],
      attachments: [],
    });
    expect('thumbnailUrl' in request).toBe(false);
    expect('annotation' in request).toBe(false);
    expect(component['form'].createdAt().value()).toBe(post.created_at);
  });

  it('prefills the form from the post when id is present and keeps tags and attachments on save', async () => {
    await setup({ id: post.id });

    expect(getById).toHaveBeenCalledWith({ id: post.id });
    expect(component['isNew']()).toBe(false);
    expect(component['form'].slug().value()).toBe('existing-post');
    expect(component['form'].author().value()).toBe('');
    expect(component['form'].status().value()).toBe('published');
    expect(component['form'].createdAt().value()).toBe(post.created_at);

    await component['onSubmit']();

    expect(upsert).toHaveBeenCalledWith({
      request: {
        id: post.id,
        slug: 'existing-post',
        title: 'Existing post',
        content: 'Existing body',
        contentType: 'md',
        tags: ['news'],
        attachments: [attachment],
      },
    });
  });

  it('maps the post status to the badge appearance and label', async () => {
    await setup({ id: post.id });

    expect(component['statusBadge']()).toEqual({
      badgeAppearance: 'primary',
      label: 'Published',
    });
    component['form'].status().value.set('draft');
    expect(component['statusBadge']()).toEqual({
      badgeAppearance: 'info',
      label: 'Draft',
    });
  });

  it('maps the post visibility to the badge appearance, icon and label', async () => {
    await setup({ id: post.id });

    expect(component['visibilityBadge']()).toEqual({
      badgeAppearance: 'primary',
      iconStart: '@tui.globe',
      label: 'For all',
    });
    component['form'].visibility().value.set('registered');
    expect(component['visibilityBadge']()).toEqual({
      badgeAppearance: 'positive',
      iconStart: '@tui.user-group',
      label: 'For registered users',
    });
    component['form'].visibility().value.set('private');
    expect(component['visibilityBadge']()).toEqual({
      badgeAppearance: 'neutral',
      iconStart: '@tui.lock-keyhole',
      label: 'For me',
    });
  });

  it('shows the mapped labels in the status and visibility badges', async () => {
    await setup({ id: post.id });
    fixture.detectChanges();

    const badges = fixture.nativeElement.querySelectorAll('[tuiBadge]');
    expect(badges[0].textContent.trim()).toBe('Published');
    expect(badges[1].textContent.trim()).toBe('For all');
  });

  it('displays the content type label instead of the raw value in the select input', async () => {
    await setup();
    fixture.detectChanges();
    TestBed.flushEffects();

    const input = fixture.nativeElement.querySelector('input[tuiSelect]') as HTMLInputElement;
    expect(input.value).toBe('Markdown');

    component['form'].contentType().value.set('html');
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(input.value).toBe('HTML');
  });

  it('switches the annotation view mode via the chip radio group', async () => {
    await setup();
    fixture.detectChanges();

    const radios = [
      ...(fixture.nativeElement.querySelectorAll(
        'input[name="annotation-view"]',
      ) as NodeListOf<HTMLInputElement>),
    ];
    expect(radios).toHaveLength(3);
    expect(component['annotationView']()).toBe('edit');

    radios[1]!.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(component['annotationView']()).toBe('preview');
  });

  it('toggles between editor and preview for the annotation field', async () => {
    await setup();
    fixture.detectChanges();

    const field = fixture.nativeElement.querySelectorAll('.editor-field')[0] as HTMLElement;
    expect(field.querySelector('textarea')).toBeTruthy();
    expect(field.querySelector('.post-preview')).toBeNull();

    component['annotationView'].set('preview');
    fixture.detectChanges();

    expect(field.querySelector('textarea')).toBeNull();
    expect(field.querySelector('.post-preview')).toBeTruthy();

    component['annotationView'].set('editAndPreview');
    fixture.detectChanges();

    expect(field.querySelector('textarea')).toBeTruthy();
    expect(field.querySelector('.post-preview')).toBeTruthy();
  });

  it('switches the content view mode via the chip radio group', async () => {
    await setup();
    fixture.detectChanges();

    const radios = [
      ...(fixture.nativeElement.querySelectorAll(
        'input[name="content-view"]',
      ) as NodeListOf<HTMLInputElement>),
    ];
    expect(radios).toHaveLength(3);
    expect(component['contentView']()).toBe('edit');

    radios[2]!.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(component['contentView']()).toBe('editAndPreview');
  });

  it('tracks dirty state for the unsaved changes guard', async () => {
    await setup();
    fixture.detectChanges();

    expect(component.isDirty()).toBe(false);

    // Программный value.set не помечает форму dirty — эмулируем ввод пользователя.
    const title = fixture.nativeElement.querySelector(
      'textarea[placeholder="Post title"]',
    ) as HTMLTextAreaElement;
    title.value = 'Changed title';
    title.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(component.isDirty()).toBe(true);
  });

  it('shows a toast and blocks saving when the post cannot be loaded', async () => {
    await setup({ id: post.id }, { getByIdResult: throwError(() => ({ error: { error: 'Forbidden' } })) });

    expect(openNotification).toHaveBeenCalledWith('Forbidden', {
      appearance: 'negative',
      label: 'Post error',
    });
    expect(component['loadFailed']()).toBe(true);
  });

  it('shows a toast when saving fails', async () => {
    await setup();
    upsert.mockReturnValue(throwError(() => ({ error: { error: 'boom' } })));
    component['form'].slug().value.set('new-post');
    component['form'].title().value.set('New post');
    component['form'].content().value.set('Body');

    await component['onSubmit']();

    expect(openNotification).toHaveBeenCalledWith('boom', {
      appearance: 'negative',
      label: 'Post error',
    });
  });
});
