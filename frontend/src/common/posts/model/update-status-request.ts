import { PostStatus } from './post-response';

/**
 * Тело PATCH /api/posts/{id}/status.
 *
 * @see backend/internal/posts/model.go:UpdateStatusRequest
 */
export interface UpdateStatusRequest {
  status: PostStatus;
}