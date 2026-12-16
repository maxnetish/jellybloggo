import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTaiga, TuiRoot } from '@taiga-ui/core';
import { PostSummary } from '../../../common/posts/model/post-summary';
import { PostActionsMenuComponent } from './post-actions-menu.component';
import { PostsStore } from './posts.store';

function post(overrides: Partial<PostSummary> = {}): PostSummary {
  return {
    id: '1',
    author: 'alice',
    title: 'Hello world',
    slug: 'hello-world',
    status: 'draft',
    visibility: 'private',
    tags: [],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    content_type: 'md',
    ...overrides,
  };
}

@Component({
  imports: [TuiRoot, PostActionsMenuComponent],
  template: `
    <tui-root>
      <app-post-actions-menu [post]="current" />
    </tui-root>
  `,
})
class Host {
  current: PostSummary = post();
}

describe('PostActionsMenuComponent', () => {
  let fixture: ComponentFixture<Host>;
  let updateStatus: ReturnType<typeof vi.fn>;
  let updateVisibility: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    updateStatus = vi.fn();
    updateVisibility = vi.fn();

    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideTaiga(), { provide: PostsStore, useValue: { updateStatus, updateVisibility } }],
    }).compileComponents();

    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  function trigger(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('app-post-actions-menu > button');
  }

  async function openMenu(): Promise<void> {
    trigger().click();
    await fixture.whenStable();
  }

  function menuItem(label: string): HTMLButtonElement | null {
    return (
      Array.from(document.querySelectorAll<HTMLButtonElement>('button[tuiButton]')).find(
        (button) => button.textContent?.trim() === label,
      ) ?? null
    );
  }

  function radio(value: string): HTMLInputElement | null {
    return (
      Array.from(document.querySelectorAll<HTMLInputElement>('input[tuiRadio]')).find(
        (input) => input.value === value,
      ) ?? null
    );
  }

  it('renders the trigger button', () => {
    expect(trigger()?.getAttribute('aria-label')).toBe('Post actions');
  });

  it('does not render the data list empty state', async () => {
    await openMenu();

    expect(document.body.textContent).not.toContain('Nothing found');
  });

  it('shows Publish for a draft post', async () => {
    await openMenu();

    expect(menuItem('Publish')).toBeTruthy();
    expect(menuItem('Unpublish')).toBeNull();
  });

  it('shows Unpublish for a published post', async () => {
    fixture.componentInstance.current = post({ status: 'published' });
    fixture.detectChanges();

    await openMenu();

    expect(menuItem('Unpublish')).toBeTruthy();
    expect(menuItem('Publish')).toBeNull();
  });

  it('pre-selects the radio matching the post visibility', async () => {
    fixture.componentInstance.current = post({ visibility: 'registered' });
    fixture.detectChanges();

    await openMenu();

    expect(radio('public')?.checked).toBe(false);
    expect(radio('registered')?.checked).toBe(true);
    expect(radio('private')?.checked).toBe(false);
  });

  it('resets the selection to the post visibility on each open', async () => {
    await openMenu();
    radio('public')?.click();
    await fixture.whenStable(); // request fires, menu closes itself

    await openMenu();

    expect(radio('private')?.checked).toBe(true);
    expect(radio('public')?.checked).toBe(false);
  });

  it('publishes a draft post on Publish click and closes the menu', async () => {
    await openMenu();

    menuItem('Publish')?.click();
    await fixture.whenStable();

    expect(updateStatus).toHaveBeenCalledWith({ id: '1', status: 'published' });
    expect(menuItem('Publish')).toBeNull();
  });

  it('unpublishes a published post on Unpublish click and closes the menu', async () => {
    fixture.componentInstance.current = post({ status: 'published' });
    fixture.detectChanges();
    await openMenu();

    menuItem('Unpublish')?.click();
    await fixture.whenStable();

    expect(updateStatus).toHaveBeenCalledWith({ id: '1', status: 'draft' });
    expect(menuItem('Unpublish')).toBeNull();
  });

  it('does not request visibility on render or programmatic post changes', async () => {
    // Initial render already happened in beforeEach
    fixture.componentInstance.current = post({ visibility: 'registered' });
    fixture.detectChanges();
    await openMenu();
    await fixture.whenStable();

    expect(updateVisibility).not.toHaveBeenCalled();
  });

  it('updates visibility on radio click and closes the menu', async () => {
    await openMenu();

    radio('public')?.click();
    await fixture.whenStable();

    expect(updateVisibility).toHaveBeenCalledWith({ id: '1', visibility: 'public' });
    expect(radio('public')).toBeNull(); // menu is closed
  });
});
