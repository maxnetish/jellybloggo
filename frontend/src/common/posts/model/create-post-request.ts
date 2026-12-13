import { Attachment } from './attachment';
import { PostContentType } from './post-content-type';

/**
 * Тело POST /api/posts. Один запрос создаёт или обновляет публикацию —
 * выбор определяется тем, существует ли запись с указанным `id`.
 *
 * @see backend/internal/posts/model.go:CreatePostRequest
 */
export interface CreatePostRequest {
  /** Идентификатор публикации, 8–10 alphanumeric символов; генерируется клиентом. */
  id: string;

  /** Подпись автора (отображаемое имя, не ID пользователя). */
  author?: string;

  /** URL обложки. */
  thumbnailUrl?: string;

  /** URL-идентификатор, глобально уникален. */
  slug: string;

  /** Заголовок публикации. */
  title: string;

  /** Краткое описание. */
  annotation?: string;

  /** Тело публикации в формате `contentType`. */
  content: string;

  /** Формат тела: html или md. */
  contentType: PostContentType;

  /** Имена тегов; пустой массив очищает теги публикации. */
  tags: string[];

  /** Вложения; при обновлении список полностью заменяется. */
  attachments: Attachment[];

  /** Дата создания (RFC3339); необязательна — по умолчанию серверное время. */
  created_at?: string;

  /** Дата обновления (RFC3339); необязательна — по умолчанию серверное время. */
  updated_at?: string;
}
