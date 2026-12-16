import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { TuiNotificationService } from '@taiga-ui/core';
import { PaginatedResponse } from '../../../common/api/paginated-response';
import { CreatePostRequest } from '../../../common/posts/model/create-post-request';
import { PostResponse } from '../../../common/posts/model/post-response';
import { PostSummary } from '../../../common/posts/model/post-summary';
import { PostsService } from '../../../common/posts/posts.service';
import { PostsStore } from './posts.store';

function post(id: string): PostSummary {
  return {
    id,
    author: 'alice',
    title: `Post ${id}`,
    slug: `post-${id}`,
    status: 'draft',
    visibility: 'private',
    tags: [],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    content_type: 'md',
  };
}

function postResponse(id: string, overrides: Partial<PostResponse> = {}): PostResponse {
  return {
    id,
    owner_id: 'owner-1',
    author: 'alice',
    status: 'draft',
    visibility: 'private',
    thumbnail_url: null,
    slug: `post-${id}`,
    title: `Post ${id}`,
    annotation: null,
    content: '',
    content_type: 'md',
    tags: [],
    attachments: [],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

const response: PaginatedResponse<PostSummary> = {
  content: [post('1')],
  pagination: { page: 1, per_page: 10, total: 1, total_pages: 1, sort_by: '', sort_dir: '' },
};

function upsertRequest(id: string, title: string): CreatePostRequest {
  return {
    id,
    slug: `slug-${id}`,
    title,
    content: 'Body',
    contentType: 'md',
    tags: [],
    attachments: [],
  };
}

describe('PostsStore', () => {
  let getPosts: ReturnType<typeof vi.fn>;
  let updateStatus: ReturnType<typeof vi.fn>;
  let updateVisibility: ReturnType<typeof vi.fn>;
  let upsert: ReturnType<typeof vi.fn>;
  let deletePost: ReturnType<typeof vi.fn>;
  let open: ReturnType<typeof vi.fn>;

  function createStore() {
    getPosts = vi.fn(() => of(response));
    updateStatus = vi.fn(() => of(postResponse('1')));
    updateVisibility = vi.fn(() => of(postResponse('1')));
    upsert = vi.fn(({ request }: { request: { id: string; title: string } }) =>
      of(postResponse(request.id, { title: request.title })),
    );
    deletePost = vi.fn(() => of(undefined));
    open = vi.fn(() => of(undefined));

    TestBed.configureTestingModule({
      providers: [
        PostsStore,
        {
          provide: PostsService,
          useValue: { getPosts, updateStatus, updateVisibility, upsert, deletePost },
        },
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

  it('updateStatus updates the matching row on success', () => {
    const store = createStore();
    store.commitCriteria({}); // loads the initial list

    updateStatus.mockReturnValue(
      of(postResponse('1', { status: 'published', updated_at: '2026-02-01T00:00:00Z' })),
    );

    store.updateStatus({ id: '1', status: 'published' });

    expect(updateStatus).toHaveBeenCalledWith({ id: '1', request: { status: 'published' } });
    expect(store.content()).toEqual([
      { ...post('1'), status: 'published', updated_at: '2026-02-01T00:00:00Z' },
    ]);
  });

  it('updateStatus shows a notification on error', () => {
    const store = createStore();
    store.commitCriteria({}); // loads the initial list

    updateStatus.mockReturnValue(throwError(() => new Error('boom')));

    store.updateStatus({ id: '1', status: 'published' });

    expect(open).toHaveBeenCalled();
    expect(store.content()).toEqual([post('1')]);
  });

  it('updateVisibility updates the matching row on success', () => {
    const store = createStore();
    store.commitCriteria({}); // loads the initial list

    updateVisibility.mockReturnValue(
      of(postResponse('1', { visibility: 'public', updated_at: '2026-02-01T00:00:00Z' })),
    );

    store.updateVisibility({ id: '1', visibility: 'public' });

    expect(updateVisibility).toHaveBeenCalledWith({
      id: '1',
      request: { visibility: 'public' },
    });
    expect(store.content()).toEqual([
      { ...post('1'), visibility: 'public', updated_at: '2026-02-01T00:00:00Z' },
    ]);
  });

  it('updateVisibility shows a notification on error', () => {
    const store = createStore();
    store.commitCriteria({}); // loads the initial list

    updateVisibility.mockReturnValue(throwError(() => new Error('boom')));

    store.updateVisibility({ id: '1', visibility: 'public' });

    expect(open).toHaveBeenCalled();
    expect(store.content()).toEqual([post('1')]);
  });

  it('deletePost deletes via the service and reloads the list', () => {
    const store = createStore();
    store.commitCriteria({}); // loads the initial list

    store.deletePost('1');

    expect(deletePost).toHaveBeenCalledWith({ id: '1' });
    expect(getPosts).toHaveBeenCalledTimes(2); // initial load + reload
  });

  it('deletePost shows a notification on error', () => {
    const store = createStore();
    store.commitCriteria({}); // loads the initial list

    deletePost.mockReturnValue(throwError(() => new Error('boom')));

    store.deletePost('1');

    expect(open).toHaveBeenCalled();
    expect(getPosts).toHaveBeenCalledTimes(1); // no reload after an error
  });

  it('importPosts upserts requests one by one and reloads the list', () => {
    const store = createStore();
    store.commitCriteria({}); // loads the initial list

    const requests = [
      upsertRequest('aaaaaaaaaa', 'First'),
      upsertRequest('bbbbbbbbbb', 'Second'),
    ];
    store.importPosts(requests);

    expect(upsert.mock.calls.map(([arg]) => arg.request.id)).toEqual([
      'aaaaaaaaaa',
      'bbbbbbbbbb',
    ]);
    // успешный импорт каждой публикации сопровождается тостом
    expect(open).toHaveBeenCalledTimes(2);
    // в конце список перезагружается
    expect(getPosts).toHaveBeenCalledTimes(2); // initial load + reload
  });

  it('importPosts continues after an error and reloads the list', () => {
    const store = createStore();
    store.commitCriteria({}); // loads the initial list

    upsert.mockReturnValueOnce(throwError(() => new Error('boom')));

    store.importPosts([
      upsertRequest('aaaaaaaaaa', 'First'),
      upsertRequest('bbbbbbbbbb', 'Second'),
    ]);

    expect(upsert).toHaveBeenCalledTimes(2);
    // ошибка первого + успех второго
    expect(open).toHaveBeenCalledTimes(2);
    expect(getPosts).toHaveBeenCalledTimes(2); // initial load + reload
  });
});
