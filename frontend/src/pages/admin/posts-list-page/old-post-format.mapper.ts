import { CreatePostRequest } from '../../../common/posts/model/create-post-request';
import { PostContentType } from '../../../common/posts/model/post-content-type';

/** Поля старого формата, которые участвуют в маппинге (остальные игнорируются). */
interface OldPost {
  _id: string;
  title: string;
  content: string;
  contentType: string;
  brief?: string | null;
  tags?: string[] | null;
  hru?: string | null;
  createDate?: string | null;
  updateDate?: string | null;
}

const CONTENT_TYPE_MAP: Record<string, PostContentType> = {
  MD: 'md',
  HTML: 'html',
};

/** Валидный slug: строчные латинские буквы и цифры, дефисы только между словами. */
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Преобразует JSON старого формата (один пост или массив) в запросы на создание.
 * Бросает исключение, если структура файла не соответствует формату.
 *
 * @param json — распарсенный JSON файла
 * @param author — подпись автора (текущий пользователь)
 */
export function oldPostsToCreateRequests(json: unknown, author: string): CreatePostRequest[] {
  if (!Array.isArray(json) && !isOldPost(json)) {
    throw new Error('Unsupported file format');
  }

  return (Array.isArray(json) ? json : [json]).map((item) => {
    if (!isOldPost(item)) {
      throw new Error('Unsupported file format');
    }
    return toCreateRequest(item, author);
  });
}

function isOldPost(value: unknown): value is OldPost {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const post = value as Record<string, unknown>;
  return (
    typeof post['_id'] === 'string' &&
    typeof post['title'] === 'string' &&
    typeof post['content'] === 'string' &&
    typeof post['contentType'] === 'string'
  );
}

function toCreateRequest(post: OldPost, author: string): CreatePostRequest {
  const contentType = CONTENT_TYPE_MAP[post.contentType];

  if (!contentType) {
    throw new Error(`Unsupported content type: ${post.contentType}`);
  }

  const id = post._id.slice(-10);

  return {
    id,
    author,
    slug: post.hru && SLUG_PATTERN.test(post.hru) ? post.hru : `old-${id}`,
    title: post.title,
    content: post.content,
    contentType,
    tags: post.tags ?? [],
    attachments: [],
    ...(post.brief ? { annotation: post.brief } : {}),
    ...(post.createDate ? { created_at: post.createDate } : {}),
    ...(post.updateDate ? { updated_at: post.updateDate } : {}),
  };
}