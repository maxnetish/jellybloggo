/** Формат тела публикации: @see backend/internal/posts/model.go:CreatePostRequest.ContentType */
export const POST_CONTENT_TYPES = ['md', 'html'] as const;

export type PostContentType = (typeof POST_CONTENT_TYPES)[number];
