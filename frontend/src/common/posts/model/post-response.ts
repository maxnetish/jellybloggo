import { Attachment } from './attachment';
import { PostContentType } from './post-content-type';

/** Статус публикации: @see backend/internal/posts/model.go:PostResponse.Status */
export type PostStatus = 'draft' | 'published';

/** Внешний вид бейджа статуса в форме редактирования. */
export const postStatusMap: Record<PostStatus, { badgeAppearance: string }> = {
  draft: { badgeAppearance: 'info' },
  published: { badgeAppearance: 'primary' },
};

/** Видимость публикации: @see backend/internal/posts/model.go:PostResponse.Visibility */
export type PostVisibility = 'public' | 'registered' | 'private';

/** Внешний вид и иконка бейджа видимости в форме редактирования. */
export const postVisibilityMap: Record<
  PostVisibility,
  { badgeAppearance: string; iconStart: string }
> = {
  public: { badgeAppearance: 'primary', iconStart: '@tui.globe' },
  registered: { badgeAppearance: 'positive', iconStart: '@tui.user-group' },
  private: { badgeAppearance: 'neutral', iconStart: '@tui.lock-keyhole' },
};

/**
 * Полная публикация из GET /api/posts/{id}.
 * Отличается от запроса именами полей (snake_case) и наличием серверных полей.
 *
 * @see backend/internal/posts/model.go:PostResponse
 */
export interface PostResponse {
  id: string;

  /** ID пользователя-владельца; через API не редактируется. */
  owner_id: string;

  author: string | null;

  /** При создании всегда draft, при обновлении сохраняется. */
  status: PostStatus;

  /** При создании всегда private, при обновлении сохраняется. */
  visibility: PostVisibility;

  thumbnail_url: string | null;

  slug: string;

  title: string;

  annotation: string | null;

  content: string;

  content_type: PostContentType;

  tags: string[];

  attachments: Attachment[];

  /** RFC3339. */
  created_at: string;

  /** RFC3339. */
  updated_at: string;
}
