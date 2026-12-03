/**
 * Вложение публикации.
 *
 * @see backend/internal/posts/model.go:Attachment
 */
export interface Attachment {
  /** Идентификатор вложения: 8–10 alphanumeric символов (например, ID файла в хранилище). */
  id: string;

  /** Публичная ссылка на файл. */
  url: string;

  /** Отображаемое название вложения. */
  label: string;

  /** Необязательное описание/подпись. */
  description?: string;

  /** Необязательный размер файла в байтах. */
  size?: number;

  /** Необязательный MIME-тип файла (например, image/png). */
  contentType?: string;
}
