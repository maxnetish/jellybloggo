import { PostStatus, PostVisibility } from './post-response';
import { PostContentType } from './post-content-type';

/**
 * Краткая карточка публикации для списика GET /api/posts.
 * Отличается от PostResponse отсутствием content,
 * attachments и owner_id — для редактирования нужен полный PostResponse
 * через GET /api/posts/{id}.
 *
 * @see backend/internal/posts/model.go:PostSummaryResponse
 */
export interface PostSummary {
  id: string;

  /** Подпись автора или null. */
  author: string | null;

  title: string;

  /** URL-идентификатор публикации, глобально уникален. */
  slug: string;

  annotation?: string | null;

  thumbnail_url?: string | null;

  status: PostStatus;

  visibility: PostVisibility;

  tags?: string[];

  /** RFC3339. */
  created_at: string;

  /** RFC3339. */
  updated_at: string;

  content_type: PostContentType;
}
