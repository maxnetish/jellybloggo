/** Формат тела публикации: @see backend/internal/posts/model.go:CreatePostRequest.ContentType */
export const POST_CONTENT_TYPES = ['md', 'html'] as const;

export type PostContentType = (typeof POST_CONTENT_TYPES)[number];

/** Отображаемое название формата тела публикации в UI. */
export const POST_CONTENT_TYPE_LABELS: Record<PostContentType, string> = {
  md: 'Markdown',
  html: 'HTML',
};
