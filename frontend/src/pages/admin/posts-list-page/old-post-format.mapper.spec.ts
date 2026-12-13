import { oldPostsToCreateRequests } from './old-post-format.mapper';

function oldPost(overrides: Record<string, unknown> = {}) {
  return {
    status: 'PUB',
    allowRead: 'FOR_ALL',
    contentType: 'MD',
    brief: 'Brief text',
    content: 'Body',
    tags: ['Венеция'],
    attachments: [{ _id: 'attachment-id' }],
    _id: '5a9aacd661e96365bcb9c239',
    createDate: '2009-01-10T16:22:00.000Z',
    title: 'Three old ladies',
    hru: 'three-old-ladies',
    author: 'admin',
    updateDate: '2018-03-03T14:25:03.684Z',
    titleImg: { _id: 'title-img-id' },
    pubDate: '2018-03-03T14:25:56.082Z',
    ...overrides,
  };
}

const author = 'Alice';

describe('oldPostsToCreateRequests', () => {
  it('maps fields of a single post', () => {
    expect(oldPostsToCreateRequests(oldPost(), author)).toEqual([
      {
        id: '65bcb9c239',
        author,
        slug: 'three-old-ladies',
        title: 'Three old ladies',
        annotation: 'Brief text',
        content: 'Body',
        contentType: 'md',
        tags: ['Венеция'],
        attachments: [],
        created_at: '2009-01-10T16:22:00.000Z',
        updated_at: '2018-03-03T14:25:03.684Z',
      },
    ]);
  });

  it('maps an array of posts', () => {
    const result = oldPostsToCreateRequests(
      [oldPost(), oldPost({ _id: '5a9aacd661e96365bcb9c23a', contentType: 'HTML' })],
      author,
    );

    expect(result).toHaveLength(2);
    expect(result[1].id).toBe('65bcb9c23a');
    expect(result[1].contentType).toBe('html');
  });

  it('omits annotation and dates that are absent', () => {
    const [request] = oldPostsToCreateRequests(
      oldPost({ brief: null, createDate: undefined, updateDate: null }),
      author,
    );

    expect(request).not.toHaveProperty('annotation');
    expect(request).not.toHaveProperty('created_at');
    expect(request).not.toHaveProperty('updated_at');
  });

  it('defaults tags to an empty array', () => {
    const [request] = oldPostsToCreateRequests(oldPost({ tags: null }), author);

    expect(request.tags).toEqual([]);
  });

  it('keeps a valid slug from hru', () => {
    const [request] = oldPostsToCreateRequests(oldPost({ hru: 'my-post-1' }), author);

    expect(request.slug).toBe('my-post-1');
  });

  it.each([[''], [null], ['unsupported slug'], ['Кириллица'], ['UPPER']])(
    'falls back to old-<id> when hru is %s',
    (hru) => {
      const [request] = oldPostsToCreateRequests(oldPost({ hru }), author);

      expect(request.slug).toBe('old-65bcb9c239');
    },
  );

  it('throws on an unsupported content type', () => {
    expect(() => oldPostsToCreateRequests(oldPost({ contentType: 'PDF' }), author)).toThrow(
      'Unsupported content type: PDF',
    );
  });

  it('throws on a non-object value', () => {
    expect(() => oldPostsToCreateRequests('nope', author)).toThrow('Unsupported file format');
  });

  it('throws when a required field is missing', () => {
    expect(() => oldPostsToCreateRequests({ title: 'No content' }, author)).toThrow(
      'Unsupported file format',
    );
  });
});