import { TestBed } from '@angular/core/testing';
import { FieldState } from '@angular/forms/signals';
import { Attachment } from '../../model/attachment';
import { PostResponse } from '../../model/post-response';
import {
  applyDtoToForm,
  applyFormValueToDto,
  createPostForm,
  createPostId,
} from './post-edit.form';

const attachment: Attachment = {
  id: 'file12345',
  url: 'https://example.com/file.png',
  label: 'File',
  size: 100,
  contentType: 'image/png',
};

const post: PostResponse = {
  id: 'post123456',
  owner_id: 'user123456',
  author: 'Alice',
  status: 'published',
  visibility: 'public',
  thumbnail_url: 'https://example.com/cover.png',
  slug: 'my-post',
  title: 'My post',
  annotation: 'Short description',
  content: 'Body',
  content_type: 'html',
  tags: ['tag-one'],
  attachments: [attachment],
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
};

describe('post-edit form', () => {
  let form: ReturnType<typeof createPostForm>;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    form = TestBed.runInInjectionContext(() => createPostForm());
  });

  function errorKinds<T>(field: FieldState<T>): string[] {
    return field.errors().map((error) => error.kind);
  }

  describe('createPostId', () => {
    it('generates a 10-character alphanumeric id accepted by the backend', () => {
      expect(createPostId()).toMatch(/^[A-Za-z0-9]{10}$/);
    });
  });

  describe('applyDtoToForm', () => {
    it('fills the model from the post dto', () => {
      applyDtoToForm({ form, dto: post });

      expect(form().value()).toEqual({
        id: 'post123456',
        author: 'Alice',
        thumbnailUrl: 'https://example.com/cover.png',
        slug: 'my-post',
        title: 'My post',
        annotation: 'Short description',
        content: 'Body',
        contentType: 'html',
        tags: ['tag-one'],
        attachments: [attachment],
        status: 'published',
        visibility: 'public',
        createdAt: '2024-01-01T00:00:00Z',
      });
    });

    it('maps missing optional fields to empty values and leaves the form pristine', () => {
      applyDtoToForm({
        form,
        dto: {
          ...post,
          author: null,
          thumbnail_url: null,
          annotation: null,
          tags: [],
          attachments: [],
        },
      });

      expect(form.author().value()).toBe('');
      expect(form.thumbnailUrl().value()).toBe('');
      expect(form.annotation().value()).toBe('');
      expect(form.attachments().value()).toEqual([]);
      expect(form().dirty()).toBe(false);
    });
  });

  describe('applyFormValueToDto', () => {
    it('maps the model back to the request', () => {
      applyDtoToForm({ form, dto: post });

      expect(applyFormValueToDto({ formValue: form().value() })).toEqual({
        id: 'post123456',
        author: 'Alice',
        thumbnailUrl: 'https://example.com/cover.png',
        slug: 'my-post',
        title: 'My post',
        annotation: 'Short description',
        content: 'Body',
        contentType: 'html',
        tags: ['tag-one'],
        attachments: [attachment],
      });
    });

    it('omits empty optional fields but keeps tags and attachments', () => {
      applyDtoToForm({ form, dto: { ...post, author: null, thumbnail_url: null, annotation: null } });

      const request = applyFormValueToDto({ formValue: form().value() });

      expect(JSON.parse(JSON.stringify(request))).toEqual({
        id: 'post123456',
        slug: 'my-post',
        title: 'My post',
        content: 'Body',
        contentType: 'html',
        tags: ['tag-one'],
        attachments: [attachment],
      });
    });
  });

  describe('validators', () => {
    it('requires slug, title and content', () => {
      expect(errorKinds(form.slug())).toContain('required');
      expect(errorKinds(form.title())).toContain('required');
      expect(errorKinds(form.content())).toContain('required');
    });

    it('accepts a valid slug and rejects invalid ones', () => {
      form.slug().value.set('my-post-1');
      expect(errorKinds(form.slug())).toEqual([]);

      for (const invalid of ['My-Post', '-post', 'post-', 'post--one', 'post one']) {
        form.slug().value.set(invalid);
        expect(errorKinds(form.slug())).toContain('slug');
      }
    });

    it('limits string field lengths', () => {
      form.author().value.set('a'.repeat(101));
      form.thumbnailUrl().value.set('https://example.com/' + 'a'.repeat(481));
      form.title().value.set('a'.repeat(501));
      form.annotation().value.set('a'.repeat(1001));
      form.content().value.set('a'.repeat(100001));

      expect(errorKinds(form.author())).toContain('maxLength');
      expect(errorKinds(form.thumbnailUrl())).toContain('maxLength');
      expect(errorKinds(form.title())).toContain('maxLength');
      expect(errorKinds(form.annotation())).toContain('maxLength');
      expect(errorKinds(form.content())).toContain('maxLength');
    });

    it('validates the thumbnail url and rejects whitespace-only required fields', () => {
      form.thumbnailUrl().value.set('not a url');
      form.title().value.set('   ');
      form.content().value.set('\n');

      expect(errorKinds(form.thumbnailUrl())).toContain('url');
      expect(errorKinds(form.title())).toContain('notBlank');
      expect(errorKinds(form.content())).toContain('notBlank');
    });

    it('rejects tags longer than 50 characters', () => {
      form.tags().value.set(['a'.repeat(51)]);

      expect(errorKinds(form.tags())).toContain('tagMaxLength');
    });
  });
});
