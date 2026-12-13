import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { PostResponse } from './model/post-response';
import { PostsService } from './posts.service';

describe('PostsService', () => {
  let service: PostsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(PostsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('getPosts sends pagination and sort as query parameters', () => {
    service
      .getPosts({
        page: { page: 2, per_page: 20 },
        sort: { sort_by: 'title', sort_dir: 'asc' },
      })
      .subscribe();

    const req = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/posts`);

    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('per_page')).toBe('20');
    expect(req.request.params.get('sort_by')).toBe('title');
    expect(req.request.params.get('sort_dir')).toBe('asc');

    req.flush({ content: [], pagination: {} as never });
  });

  it('getPosts omits empty filter parameters', () => {
    service.getPosts({ request: {} }).subscribe();

    const req = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/posts`);

    expect(req.request.params.has('search')).toBe(false);
    expect(req.request.params.has('status')).toBe(false);
    expect(req.request.params.has('created_at_from')).toBe(false);
    expect(req.request.params.has('created_at_to')).toBe(false);

    req.flush({ content: [], pagination: {} as never });
  });

  it('getPosts sends non-empty filters, including repeated status values', () => {
    service
      .getPosts({
        request: {
          search: 'foo',
          status: ['draft', 'published'],
          created_at_from: '2026-01-01',
          created_at_to: '2026-01-31',
        },
      })
      .subscribe();

    const req = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/posts`);

    expect(req.request.params.get('search')).toBe('foo');
    expect(req.request.params.getAll('status')).toEqual(['draft', 'published']);
    expect(req.request.params.get('created_at_from')).toBe('2026-01-01');
    expect(req.request.params.get('created_at_to')).toBe('2026-01-31');

    req.flush({ content: [], pagination: {} as never });
  });

  it('updateStatus sends PATCH to /posts/{id}/status with the new status', () => {
    service.updateStatus({ id: '42', request: { status: 'published' } }).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/posts/42/status`);

    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ status: 'published' });

    req.flush({ id: '42', status: 'published' } as PostResponse);
  });

  it('updateVisibility sends PATCH to /posts/{id}/visibility with the new visibility', () => {
    service.updateVisibility({ id: '42', request: { visibility: 'registered' } }).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/posts/42/visibility`);

    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ visibility: 'registered' });

    req.flush({ id: '42', visibility: 'registered' } as PostResponse);
  });
});