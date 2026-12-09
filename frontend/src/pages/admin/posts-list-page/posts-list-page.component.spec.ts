import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { provideTaiga, TuiNotificationService, TuiRoot } from '@taiga-ui/core';
import { PaginatedResponse } from '../../../common/api/paginated-response';
import { AuthService } from '../../../common/auth/auth.service';
import { Role } from '../../../common/auth/model/user-role';
import { User } from '../../../common/auth/model/user';
import { PostSummary } from '../../../common/posts/model/post-summary';
import { PostsService } from '../../../common/posts/posts.service';
import { PostsListPageComponent } from './posts-list-page.component';

const post: PostSummary = {
  id: 'abc123',
  author: 'alice',
  title: 'Hello world',
  status: 'draft',
  visibility: 'private',
  tags: ['tag1', 'tag2'],
  created_at: '2026-01-02T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
};

const response: PaginatedResponse<PostSummary> = {
  content: [post],
  pagination: { page: 1, per_page: 10, total: 1, total_pages: 1, sort_by: '', sort_dir: '' },
};

function userWith(roles: Role[]): User {
  return {
    id: '1',
    login: 'alice',
    roles,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

@Component({
  imports: [TuiRoot, PostsListPageComponent],
  template: `
    <tui-root>
      <app-posts-list-page />
    </tui-root>
  `,
})
class Host {}

async function setup(roles: Role[]) {
  const getPosts = vi.fn(() => of(response));

  await TestBed.configureTestingModule({
    imports: [Host],
    providers: [
      provideTaiga(),
      provideRouter([]),
      { provide: PostsService, useValue: { getPosts } },
      { provide: AuthService, useValue: { currentUser$: of(userWith(roles)) } },
      { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  fixture.detectChanges();

  return fixture;
}

describe('PostsListPageComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders the header with total count and Add post link', async () => {
    const fixture = await setup([Role.admin]);

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Posts');
    expect(text).toContain('1 total');

    const addLink = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a[title="Add post"]',
    );
    expect(addLink).toBeTruthy();
    expect(addLink?.getAttribute('href')).toContain('posts/edit');
  });

  it('renders a post row with a title link to the edit page', async () => {
    const fixture = await setup([Role.admin]);
    const root = fixture.nativeElement as HTMLElement;

    const titleLink = root.querySelector<HTMLAnchorElement>('tbody a[href*="posts/edit"]');
    expect(titleLink).toBeTruthy();
    expect(titleLink?.textContent?.trim()).toBe('Hello world');
    expect(titleLink?.getAttribute('href')).toContain('id=abc123');
  });

  it('renders the status badge with the mapped label', async () => {
    const fixture = await setup([Role.admin]);
    const badges = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[tuibadge]'),
    );
    const statusBadge = badges.find((b) => b.textContent?.trim() === 'Draft');
    expect(statusBadge).toBeTruthy();
  });

  it('renders the visibility badge with icon and mapped label', async () => {
    const fixture = await setup([Role.admin]);
    const badges = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[tuibadge]'),
    );
    // фикстура: visibility 'private' → neutral + lock-keyhole + 'For me'
    const visibilityBadge = badges.find((b) => b.textContent?.trim() === 'For me');
    expect(visibilityBadge).toBeTruthy();
    // TuiWithIcons резолвит иконку в CSS-переменную --t-icon-start
    expect((visibilityBadge as HTMLElement).style.getPropertyValue('--t-icon-start')).toContain(
      'lock-keyhole',
    );
    expect(visibilityBadge?.getAttribute('data-appearance')).toBe('neutral');
  });

  it('renders tags as badges', async () => {
    const fixture = await setup([Role.admin]);
    const badges = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[tuibadge]'),
    );
    expect(badges.some((b) => b.textContent?.trim() === 'tag1')).toBe(true);
    expect(badges.some((b) => b.textContent?.trim() === 'tag2')).toBe(true);
  });

  it('shows the Author column for an admin', async () => {
    const fixture = await setup([Role.admin]);
    const headers = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('thead th'),
    ).map((th) => th.textContent?.trim());

    expect(headers).toContain('Author');
  });

  it('hides the Author column for a non-admin author', async () => {
    const fixture = await setup([Role.author]);
    const headers = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('thead th'),
    ).map((th) => th.textContent?.trim());

    expect(headers).not.toContain('Author');
  });

  it('renders a burger action button for each row', async () => {
    const fixture = await setup([Role.admin]);
    const burger = (fixture.nativeElement as HTMLElement).querySelector(
      'tbody button[aria-label="Post actions"]',
    );
    expect(burger).toBeTruthy();
  });
});