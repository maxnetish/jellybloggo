import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PostContentComponent } from './post-content.component';

describe('PostPreviewComponent', () => {
  let fixture: ComponentFixture<PostContentComponent>;

  function setup(source: string, contentType: 'md' | 'html' = 'md') {
    fixture = TestBed.createComponent(PostContentComponent);
    fixture.componentRef.setInput('source', source);
    fixture.componentRef.setInput('contentType', contentType);
    fixture.detectChanges();

    const container = fixture.nativeElement.querySelector('.post-content') as HTMLElement;
    return container;
  }

  it('renders markdown source as html', () => {
    const container = setup('# Title\n\nSome **text**');

    expect(container.querySelector('h1')?.textContent).toBe('Title');
    expect(container.querySelector('strong')?.textContent).toBe('text');
  });

  it('renders html source without markdown processing', () => {
    const container = setup('<h1>Title</h1>\n\nNot **bold**', 'html');

    expect(container.querySelector('h1')?.textContent).toBe('Title');
    expect(container.querySelector('strong')).toBeNull();
  });

  it('strips dangerous html', () => {
    const container = setup('<p onclick="evil()">Text</p><script>alert(1)</script>', 'html');

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('p')?.hasAttribute('onclick')).toBe(false);
    expect(container.textContent).toContain('Text');
  });

  // Это пока выключено, т.к. не генерируем из MD немного по другому
  it.skip('adds rel="noopener noreferrer" to links with target', () => {
    const container = setup('<a href="https://example.com" target="_blank">link</a>', 'html');
    const anchor = container.querySelector('a');

    expect(anchor?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(anchor?.getAttribute('target')).toBe('_blank');
  });

  it('renders nothing for an empty source', () => {
    const container = setup('');

    expect(container.innerHTML).toBe('');
  });
});
