import { PostStatus } from './post-response';

/**
 * Параметры фильтрации для списика публикаций
 *
 * @see backend/internal/posts/handler.go:ListPosts
 */
export interface PostsRequest {
  /**
   * Поисковая строка (заголовок, аннотация, тело)
   */
  search?: string;
  /**
   * Статусы
   */
  status?: PostStatus[];
  /**
   * created_at от (YYYY-MM-DD)
   */
  created_at_from?: string;
  /**
   * created_at до (YYYY-MM-DD, включительно)
   */
  created_at_to?: string;
}