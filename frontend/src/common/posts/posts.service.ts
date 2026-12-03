import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { CreatePostRequest } from './model/create-post-request';
import { PostResponse } from './model/post-response';

/** Сервис для работы с публикациями через /api/posts. */
@Injectable({
  providedIn: 'root',
})
export class PostsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/posts`;

  /**
   * Полная публикация для формы редактирования.
   *
   * @see GET /api/posts/{id}
   */
  getById({ id }: { id: string }): Observable<PostResponse> {
    return this.http.get<PostResponse>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }

  /**
   * Создание или обновление публикации (upsert по `request.id`).
   *
   * @see POST /api/posts
   */
  upsert({ request }: { request: CreatePostRequest }): Observable<PostResponse> {
    return this.http.post<PostResponse>(this.baseUrl, request);
  }
}
