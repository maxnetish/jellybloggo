import { makeStateKey, TransferState } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { TuiNotificationService } from '@taiga-ui/core';
import { PaginatedResponse } from '../../../common/api/paginated-response';
import { PostSummary } from '../../../common/posts/model/post-summary';
import { PublicPostsService } from '../../../common/posts/public-posts.service';
import { PostsStore } from './posts.store';

function post(id: string): PostSummary {
  return {
    id,
    author: 'alice',
    title: `Post ${id}`,
    slug: `post-${id}`,
    status: 'published',
    visibility: 'public',
    tags: [],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    content_type: 'md',
  };
}

const response: PaginatedResponse<PostSummary> = {
  content: [post('1')],
  pagination: { page: 1, per_page: 10, total: 1, total_pages: 1, sort_by: 'created_at', sort_dir: 'desc' },
};

describe('PostsStore', () => {
  let getPublicPosts: ReturnType<typeof vi.fn>;
  let open: ReturnType<typeof vi.fn>;

  function createStore() {
    getPublicPosts = vi.fn(() => of(response));
    open = vi.fn(() => of(undefined));

    TestBed.configureTestingModule({
      providers: [
        PostsStore,
        {
          provide: PublicPostsService,
          useValue: { getPublicPosts },
        },
        { provide: TuiNotificationService, useValue: { open } },
      ],
    });

    return TestBed.inject(PostsStore);
  }

  it('loadPosts patches page/tag and fills pageData', () => {
    const store = createStore();

    store.loadPosts({ page: 2, tag: null });

    expect(store.page()).toBe(2);
    expect(store.tag()).toBeNull();
    expect(getPublicPosts).toHaveBeenCalledWith({ page: 2, per_page: 10, tag: null });
    expect(store.pageData()).toEqual(response);
  });

  it('loadPosts passes the tag filter', () => {
    const store = createStore();

    store.loadPosts({ page: 1, tag: 'Venice' });

    expect(store.tag()).toBe('Venice');
    expect(getPublicPosts).toHaveBeenCalledWith({ page: 1, per_page: 10, tag: 'Venice' });
  });

  it('consumes the transfer state cache once, then refetches on the next load', () => {
    const store = createStore();
    const transferState = TestBed.inject(TransferState);
    transferState.set(makeStateKey<PaginatedResponse<PostSummary>>('public-posts:1:'), response);

    // первая загрузка (гидратация) — из кэша, без запроса
    store.loadPosts({ page: 1, tag: null });
    expect(getPublicPosts).not.toHaveBeenCalled();
    expect(store.pageData()).toEqual(response);

    // повторная загрузка (например, возврат на страницу после SPA-навигации) — свежий запрос
    store.loadPosts({ page: 1, tag: null });
    expect(getPublicPosts).toHaveBeenCalledTimes(1);
    expect(store.pageData()).toEqual(response);
  });

  it('shows a notification and keeps pageData on error', () => {
    const store = createStore();
    getPublicPosts.mockReturnValue(throwError(() => new Error('boom')));

    store.loadPosts({ page: 1, tag: null });

    expect(open).toHaveBeenCalled();
    expect(store.pageData()).toBeNull();
  });
});
