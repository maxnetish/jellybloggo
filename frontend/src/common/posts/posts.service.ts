import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { PaginatedResponse } from '../api/paginated-response';
import { Paged } from '../api/paged';
import { Sort } from '../api/sort';
import { CreatePostRequest } from './model/create-post-request';
import { PostResponse } from './model/post-response';
import { PostSummary } from './model/post-summary';
import { PostsRequest } from './model/posts-request';
import { PostsSortKeys } from './model/posts-sort-keys';
import { UpdateStatusRequest } from './model/update-status-request';
import { UpdateVisibilityRequest } from './model/update-visibility-request';

/** Сервис для работы с публикациями через /api/posts. */
@Injectable({
  providedIn: 'root',
})
export class PostsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/posts`;

  /**
   * Возвращает пагинированный список публикаций.
   *
   * @param params — фильтры и пагинация
   * @returns Observable<PaginatedResponse<PostSummary>>
   *
   * @see backend/internal/posts/handler.go — метод ListPosts
   * @see GET /api/posts
   */
  getPosts({request, page, sort}: {
    request?: PostsRequest;
    page?: Paged;
    sort?: Sort<PostsSortKeys>;
  }): Observable<PaginatedResponse<PostSummary>> {
    return this.http.get<PaginatedResponse<PostSummary>>(
      this.baseUrl,
      {
        params: {
          ...page,
          ...sort,
          search: request?.search || [],
          status: request?.status || [],
          created_at_from: request?.created_at_from || [],
          created_at_to: request?.created_at_to || [],
        },
      }
    );
  }

  /**
   * Полная публикация для формы редактирования.
   *
   * @see GET /api/posts/{id}
   */
  getById({ id }: { id: string }): Observable<PostResponse> {
    return this.http.get<PostResponse>(`${this.baseUrl}/${id}`);
  }

  /**
   * Создание или обновление публикации (upsert по `request.id`).
   *
   * @see POST /api/posts
   */
  upsert({ request }: { request: CreatePostRequest }): Observable<PostResponse> {
    return this.http.post<PostResponse>(this.baseUrl, request);
  }

  /**
   * Публикация или снятие публикации.
   *
   * @see backend/internal/posts/handler.go — метод UpdatePostStatus
   * @see PATCH /api/posts/{id}/status
   */
  updateStatus({
    id,
    request,
  }: {
    id: string;
    request: UpdateStatusRequest;
  }): Observable<PostResponse> {
    return this.http.patch<PostResponse>(`${this.baseUrl}/${id}/status`, request);
  }

  /**
   * Смена видимости публикации.
   *
   * @see backend/internal/posts/handler.go — метод UpdatePostVisibility
   * @see PATCH /api/posts/{id}/visibility
   */
  updateVisibility({
    id,
    request,
  }: {
    id: string;
    request: UpdateVisibilityRequest;
  }): Observable<PostResponse> {
    return this.http.patch<PostResponse>(`${this.baseUrl}/${id}/visibility`, request);
  }

  /**
   * Безвозвратное удаление публикации (только для админа).
   *
   * @see backend/internal/posts/handler.go — метод DeletePost
   * @see DELETE /api/posts/{id}
   */
  deletePost({ id }: { id: string }): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
