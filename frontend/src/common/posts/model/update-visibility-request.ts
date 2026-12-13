import { PostVisibility } from './post-response';

/**
 * Тело PATCH /api/posts/{id}/visibility.
 *
 * @see backend/internal/posts/model.go:UpdateVisibilityRequest
 */
export interface UpdateVisibilityRequest {
  visibility: PostVisibility;
}