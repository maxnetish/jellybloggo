import { signal } from '@angular/core';
import { FieldContext, form, maxLength, required, validate } from '@angular/forms/signals';
import { customAlphabet } from 'nanoid';
import { notBlankValidator } from '../../../utils/validators/not-blank';
import { urlValidator } from '../../../utils/validators/url';
import { Attachment } from '../../model/attachment';
import { CreatePostRequest } from '../../model/create-post-request';
import { PostContentType } from '../../model/post-content-type';
import { PostResponse, PostStatus, PostVisibility } from '../../model/post-response';

/** Модель формы: редактируемые поля + server-controlled поля для отображения. */
export interface PostFormModel {
  id: string;
  author: string;
  thumbnailUrl: string;
  slug: string;
  title: string;
  annotation: string;
  content: string;
  contentType: PostContentType;
  tags: string[];
  attachments: Attachment[];
  status: PostStatus;
  visibility: PostVisibility;
  createdAt: string | null;
}

export type PostForm = ReturnType<typeof createPostForm>;

// nanoid() по умолчанию даёт 21 символ с '-' и '_' — бэк принимает только 8–10 alphanumeric.
const generateId = customAlphabet(
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
  10,
);

export function createPostId(): string {
  return generateId();
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function slugValidator(field: FieldContext<string>) {
  const value = field.value();

  if (!value || SLUG_PATTERN.test(value)) {
    return null;
  }

  return { kind: 'slug', message: 'Lowercase letters, digits and single hyphens only' };
}

function tagsValidator(field: FieldContext<string[]>) {
  return field.value().some((tag) => tag.length > 50)
    ? { kind: 'tagMaxLength', message: 'Each tag must be at most 50 characters' }
    : null;
}

export function createPostForm({ defaultAuthor = '' }: { defaultAuthor?: string } = {}) {
  const model = signal<PostFormModel>({
    id: createPostId(),
    author: defaultAuthor,
    thumbnailUrl: '',
    slug: '',
    title: '',
    annotation: '',
    content: '',
    contentType: 'md',
    tags: [],
    attachments: [],
    status: 'draft',
    visibility: 'private',
    createdAt: null,
  });

  return form(model, (path) => {
    maxLength(path.author, 100, { message: 'Maximum 100 characters' });

    maxLength(path.thumbnailUrl, 500, { message: 'Maximum 500 characters' });
    validate(path.thumbnailUrl, urlValidator);

    required(path.slug, { message: 'Slug is required' });
    maxLength(path.slug, 255, { message: 'Maximum 255 characters' });
    validate(path.slug, slugValidator);

    required(path.title, { message: 'Title is required' });
    maxLength(path.title, 500, { message: 'Maximum 500 characters' });
    validate(path.title, notBlankValidator);

    maxLength(path.annotation, 1000, { message: 'Maximum 1000 characters' });

    required(path.content, { message: 'Content is required' });
    maxLength(path.content, 100000, { message: 'Maximum 100000 characters' });
    validate(path.content, notBlankValidator);

    validate(path.tags, tagsValidator);
  });
}

/**
 * Залить дто в форму. После вызова форма в pristine/touched=false —
 * считается «сохранённым» состоянием.
 */
export function applyDtoToForm({
  form: postForm,
  dto,
}: {
  form: PostForm;
  dto: PostResponse;
}): PostForm {
  postForm().reset({
    id: dto.id,
    author: dto.author ?? '',
    thumbnailUrl: dto.thumbnail_url ?? '',
    slug: dto.slug,
    title: dto.title,
    annotation: dto.annotation ?? '',
    content: dto.content,
    contentType: dto.content_type,
    tags: [...dto.tags],
    // Вложения не редактируются в UI, но должны быть отправлены обратно при Save.
    attachments: dto.attachments.map((attachment) => ({ ...attachment })),
    status: dto.status,
    visibility: dto.visibility,
    createdAt: dto.created_at,
  });
  return postForm;
}

export function applyFormValueToDto({
  formValue,
}: {
  formValue: PostFormModel;
}): CreatePostRequest {
  return {
    id: formValue.id,
    ...(formValue.author ? { author: formValue.author } : {}),
    ...(formValue.thumbnailUrl ? { thumbnailUrl: formValue.thumbnailUrl } : {}),
    slug: formValue.slug,
    title: formValue.title,
    ...(formValue.annotation ? { annotation: formValue.annotation } : {}),
    content: formValue.content,
    contentType: formValue.contentType,
    // Копируем массивы без внутренних свойств signal forms и пустых полей вложений.
    tags: [...formValue.tags],
    attachments: formValue.attachments.map((attachment) => ({
      id: attachment.id,
      url: attachment.url,
      label: attachment.label,
      ...(attachment.description ? { description: attachment.description } : {}),
      ...(attachment.size !== undefined ? { size: attachment.size } : {}),
      ...(attachment.contentType ? { contentType: attachment.contentType } : {}),
    })),
  };
}
