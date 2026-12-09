import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { TuiNotificationService } from '@taiga-ui/core';
import { PaginatedResponse } from '../../../common/api/paginated-response';
import { PostSummary } from '../../../common/posts/model/post-summary';
import { PostsService } from '../../../common/posts/posts.service';
import { PostsStore } from './posts.store';

function post(id: string): PostSummary {
  return {
    id,
    author: 'alice',
    title: `Post ${id}`,
    status: 'draft',
    visibility: 'private',
    tags: [],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

const response: PaginatedResponse<PostSummary> = {
  content: [post('1')],
  pagination: { page: 1, per_page: 10, total: 1, total_pages: 1, sort_by: '', sort_dir: '' },
};

describe('PostsStore', () => {
  let getPosts: ReturnType<typeof vi.fn>;
  let open: ReturnType<typeof vi.fn>;

  function createStore() {
    getPosts = vi.fn(() => of(response));
    open = vi.fn(() => of(undefined));

    TestBed.configureTestingModule({
      providers: [
        PostsStore,
        { provide: PostsService, useValue: { getPosts } },
        { provide: TuiNotificationService, useValue: { open } },
      ],
    });

    return TestBed.inject(PostsStore);
  }

  it('commitCriteria patches criteria and reloads with them', () => {
    const store = createStore();

    store.commitCriteria({ search: 'foo' });

    expect(store.criteria()).toEqual({ search: 'foo' });
    expect(getPosts).toHaveBeenCalledWith(
      expect.objectContaining({ request: { search: 'foo' } }),
    );
    expect(store.content()).toEqual([post('1')]);
    expect(store.isLoading()).toBe(false);
  });

  it('setPageNumber requests the 1-based page', () => {
    const store = createStore();

    store.setPageNumber(2);

    expect(getPosts).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: { page: 3, per_page: 10 } }),
    );
  });

  it('setPageSize resets to the first page', () => {
    const store = createStore();

    store.setPageNumber(3);
    store.setPageSize(20);

    expect(getPosts).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: { page: 1, per_page: 20 } }),
    );
    expect(store.pageNumber()).toBe(0);
  });

  it('changeSortBy toggles direction when the same key is selected again', () => {
    const store = createStore();

    expect(store.sortBy()).toBe('created_at');
    expect(store.sortDir()).toBe('desc');

    store.changeSortBy('created_at');
    expect(store.sortDir()).toBe('asc');

    store.changeSortBy('created_at');
    expect(store.sortDir()).toBe('desc');

    store.changeSortBy('title');
    expect(store.sortBy()).toBe('title');
  });

  it('changeSortDir ignores the current direction', () => {
    const store = createStore();

    store.changeSortDir('desc');
    expect(getPosts).toHaveBeenCalledTimes(0);

    store.changeSortDir('asc');
    expect(getPosts).toHaveBeenCalledTimes(1);
    expect(store.sortDir()).toBe('asc');
  });

  it('shows a notification and stops loading on error', () => {
    const store = createStore();
    getPosts.mockReturnValue(throwError(() => new Error('boom')));

    store.commitCriteria({});

    expect(open).toHaveBeenCalled();
    expect(store.isLoading()).toBe(false);
  });
});