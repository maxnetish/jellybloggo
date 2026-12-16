import { inject, makeStateKey, PLATFORM_ID, TransferState } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { TuiNotificationService } from '@taiga-ui/core';
import { patchState, signalMethod, signalStore, withMethods, withState } from '@ngrx/signals';
import { catchError, of, tap } from 'rxjs';
import { PaginatedResponse } from '../../../common/api/paginated-response';
import { PostSummary } from '../../../common/posts/model/post-summary';
import { PublicPostsService } from '../../../common/posts/public-posts.service';

type PublicPostsState = {
  /** То, что отдаёт GET /api/public/posts для текущих page/tag. */
  pageData: PaginatedResponse<PostSummary> | null;
  /** Страница пейджинации, 1-based (совпадает с семантикой бэка). */
  page: number;
  per_page: number;
  /** Тег для фильтрации или null. */
  tag: string | null;
};

const initialState: PublicPostsState = {
  pageData: null,
  page: 1,
  per_page: 10,
  tag: null,
};

export const PostsStore = signalStore(
  withState(initialState),
  withMethods((store) => {
    const publicPostsService = inject(PublicPostsService);
    const transferState = inject(TransferState);
    const notificationService = inject(TuiNotificationService);
    const platformId = inject(PLATFORM_ID);

    return {
      /**
       * Заполняет pageData по указанным page/tag. Параметры принимает явно,
       * потому что при инициализации компонента они уже могут прийти из роута.
       */
      loadPosts: signalMethod<{ page: number; tag: string | null }>(({ page, tag }) => {
        patchState(store, { page, tag });

        // На сервере данные грузятся ниже; на клиенте при гидратации ответ
        // уже пришёл с сервера через TransferState — дубль-запрос не нужен.
        // Кэш одноразовый: сразу удаляем ключ, иначе при последующих
        // переходах по роуту (SPA-навигация) показывалась бы протухшая лента.
        const key = makeStateKey<PaginatedResponse<PostSummary>>(`public-posts:${page}:${tag ?? ''}`);
        const cached = transferState.get(key, null);
        if (cached) {
          transferState.remove(key);
          patchState(store, { pageData: cached });
          return;
        }

        publicPostsService
          .getPublicPosts({
            page,
            per_page: store.per_page(),
            tag,
          })
          .pipe(
            tap((pageData) => {
              if (isPlatformServer(platformId)) {
                transferState.set(key, pageData);
              }
              patchState(store, { pageData });
            }),
            catchError((error: unknown) => {
              const message =
                error instanceof Error ? error.message : 'An error occurred';
              notificationService
                .open(message, { appearance: 'negative', label: 'Error loading posts' })
                .subscribe();
              return of(undefined);
            }),
          )
          .subscribe();
      }),
    };
  }),
);
