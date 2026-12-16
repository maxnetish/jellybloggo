import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { PaginatedResponse } from '../api/paginated-response';
import { PostSummary } from './model/post-summary';

/**
 * Сервис для работы с публикациями открытой части через /api/public/posts.
 *
 * Эндпоинт не требует авторизации, но монтируется под прозрачным
 * refresh-middleware: при валидной сессии посетитель дополнительно видит
 * свои опубликованные private/registered посты. В SSR cookies браузера
 * пробрасывает ssrCookieInterceptor.
 *
 * @see backend/internal/posts/handler.go — метод ListPublicPosts
 * @see GET /api/public/posts
 */
@Injectable({
  providedIn: 'root',
})
export class PublicPostsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/public/posts`;

  /**
   * Пагинированный список публикаций открытой части.
   * Сортировка — дефолты бэка: created_at, от поздних к ранним.
   *
   * @param page — номер страницы (1-based)
   * @param tag — фильтр по тегу (регистронезависимый) или null
   * @returns Observable<PaginatedResponse<PostSummary>>
   */
  getPublicPosts({
    page,
    per_page,
    tag,
  }: {
    page: number;
    per_page: number;
    tag: string | null;
  }): Observable<PaginatedResponse<PostSummary>> {
    return this.http.get<PaginatedResponse<PostSummary>>(this.baseUrl, {
      params: {
        page,
        per_page,
        ...(tag ? { tags: tag } : {}),
      },
    });
  }
}
