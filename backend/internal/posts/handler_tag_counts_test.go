// Package posts_test holds black-box integration tests for GET /api/public/posts/tags.
package posts_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"testing"

	"github.com/maxnetish/jellybloggo/internal/posts"
	"github.com/maxnetish/jellybloggo/internal/posts/testutil"
)

// createTaggedPost seeds a post with the given status, visibility and tags
// through the real repository, mirroring production data shapes.
func createTaggedPost(t *testing.T, ts *testutil.TestServer, ownerID, status, visibility string, tags ...string) *posts.Post {
	t.Helper()

	post := ts.CreatePost(t, ownerID)

	ctx := context.Background()
	if status != "draft" {
		if _, err := ts.PostRepo.UpdateStatus(ctx, post.ID, status); err != nil {
			t.Fatalf("update status: %v", err)
		}
	}
	if visibility != "private" {
		if _, err := ts.PostRepo.UpdateVisibility(ctx, post.ID, visibility); err != nil {
			t.Fatalf("update visibility: %v", err)
		}
	}
	if len(tags) > 0 {
		if err := ts.PostRepo.UpsertTags(ctx, tags); err != nil {
			t.Fatalf("upsert tags: %v", err)
		}
		if err := ts.PostRepo.SetPostTags(ctx, post.ID, tags); err != nil {
			t.Fatalf("set post tags: %v", err)
		}
	}
	return post
}

// getTagCounts performs GET /api/public/posts/tags with optional session cookies
// and decodes the []posts.TagCount response. Fails the test on non-200.
func getTagCounts(t *testing.T, url string, cookies []*http.Cookie) []posts.TagCount {
	t.Helper()

	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		t.Fatalf("GET %s: %v", url, err)
	}
	for _, c := range cookies {
		req.AddCookie(c)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("GET %s: %v", url, err)
	}
	assertStatus(t, resp, http.StatusOK)

	body, err := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if err != nil {
		t.Fatalf("read body: %v", err)
	}

	var counts []posts.TagCount
	if err := json.Unmarshal(body, &counts); err != nil {
		t.Fatalf("unmarshal tag counts: %v, body=%s", err, string(body))
	}
	return counts
}

// TestGetTagCounts_AnonymousSeesOnlyPublicPublished verifies that an
// unauthenticated viewer only gets tags from published public posts.
func TestGetTagCounts_AnonymousSeesOnlyPublicPublished(t *testing.T) {
	ts := testutil.NewTestServer(t)

	createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "go")
	createTaggedPost(t, ts, ts.Author.UserID, "published", "registered", "reg-only")
	createTaggedPost(t, ts, ts.Author.UserID, "published", "private", "priv-only")
	createTaggedPost(t, ts, ts.Author.UserID, "draft", "public", "draft-only")

	counts := getTagCounts(t, ts.URL()+"/api/public/posts/tags", nil)

	if len(counts) != 1 || counts[0].Tag != "go" || counts[0].Count != 1 {
		t.Errorf("anonymous counts: want [{go 1}], got %+v", counts)
	}
}

// TestGetTagCounts_AuthorSeesOwnRestrictedPosts verifies that an authenticated
// user additionally sees tags from their own registered and private posts, but
// never from someone else's restricted posts.
func TestGetTagCounts_AuthorSeesOwnRestrictedPosts(t *testing.T) {
	ts := testutil.NewTestServer(t)

	createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "public-tag")
	createTaggedPost(t, ts, ts.Author.UserID, "published", "registered", "own-reg")
	createTaggedPost(t, ts, ts.Author.UserID, "published", "private", "own-priv")
	createTaggedPost(t, ts, ts.OtherAuthor.UserID, "published", "private", "other-priv")

	// Автор видит свои private/registered плюс все public.
	counts := getTagCounts(t, ts.URL()+"/api/public/posts/tags", ts.Author.Cookies)
	want := map[string]int{"public-tag": 1, "own-reg": 1, "own-priv": 1}
	if len(counts) != len(want) {
		t.Fatalf("author counts: want %v, got %+v", want, counts)
	}
	for _, tc := range counts {
		if want[tc.Tag] != tc.Count {
			t.Errorf("author counts: unexpected tag %q (count %d): %+v", tc.Tag, tc.Count, counts)
		}
	}

	// Другой автор видит public и свои собственные private/registered, но не чужие.
	counts = getTagCounts(t, ts.URL()+"/api/public/posts/tags", ts.OtherAuthor.Cookies)
	if len(counts) != 2 {
		t.Fatalf("other author counts: want [{public-tag 1} {other-priv 1}], got %+v", counts)
	}
	seen := map[string]bool{}
	for _, tc := range counts {
		seen[tc.Tag] = true
	}
	if !seen["public-tag"] || !seen["other-priv"] {
		t.Errorf("other author counts: want public-tag and other-priv, got %+v", counts)
	}
}

// TestGetTagCounts_CaseInsensitiveGrouping verifies that tags differing only
// in case are merged into one entry, both for Latin and Cyrillic names
// (SQLite's built-in LOWER() is ASCII-only; unicode_lower covers Cyrillic).
// The displayed name is the minimal variant alphabetically (MIN).
func TestGetTagCounts_CaseInsensitiveGrouping(t *testing.T) {
	ts := testutil.NewTestServer(t)

	createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "Cool")
	createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "cOOl")
	createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "Кул")
	createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "КУЛ")

	counts := getTagCounts(t, ts.URL()+"/api/public/posts/tags", nil)

	if len(counts) != 2 {
		t.Fatalf("want 2 grouped tags, got %+v", counts)
	}
	// Оба тега имеют count=2; тай-брейк — по имени (MIN-вариант). MIN сравнивает
	// байтово (BINARY collation): 'C' (0x43) < 'К' (0xD0...), поэтому «Cool» первый.
	// Внутри кириллической группы MIN({«Кул», «КУЛ»}) = «КУЛ»: в UTF-8 заглавная
	// «У» (U+0423) байтово меньше строчной «у» (U+0443).
	if counts[0].Tag != "Cool" || counts[0].Count != 2 {
		t.Errorf("first tag: want {Cool 2}, got %+v", counts[0])
	}
	if counts[1].Tag != "КУЛ" || counts[1].Count != 2 {
		t.Errorf("second tag: want {КУЛ 2}, got %+v", counts[1])
	}
}

// TestGetTagCounts_SortedByCountDesc verifies ordering by count descending
// with a tag-name tie-break, and that the limit parameter truncates the result.
func TestGetTagCounts_SortedByCountDesc(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// one: rare; two: common; three: common (tie with "common", breaks by name)
	createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "rare", "common", "three")
	createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "common", "two")

	counts := getTagCounts(t, ts.URL()+"/api/public/posts/tags", nil)
	if len(counts) != 4 {
		t.Fatalf("want 4 tags, got %+v", counts)
	}
	// common=2 первый; затем теги с count=1 по алфавиту: rare, three, two.
	expected := []posts.TagCount{{"common", 2}, {"rare", 1}, {"three", 1}, {"two", 1}}
	for i, want := range expected {
		if counts[i] != want {
			t.Errorf("position %d: want %+v, got %+v (all: %+v)", i, want, counts[i], counts)
		}
	}

	// limit truncates the result.
	counts = getTagCounts(t, ts.URL()+"/api/public/posts/tags?limit=2", nil)
	if len(counts) != 2 || counts[0].Tag != "common" {
		t.Errorf("limit=2: want [{common 2} {rare 1}], got %+v", counts)
	}
}

// TestGetTagCounts_RouteNotShadowedByID verifies that the tags endpoint lives
// on the public router (no /{id} route there) and that the old admin path
// /api/posts/tags is no longer served as tag aggregation — it falls through
// to GET /api/posts/{id} with id="tags" and requires authentication.
func TestGetTagCounts_RouteNotShadowedByID(t *testing.T) {
	ts := testutil.NewTestServer(t)

	// No posts at all: the public endpoint must still answer 200 with an empty array.
	resp, err := http.Get(ts.URL() + "/api/public/posts/tags")
	if err != nil {
		t.Fatalf("GET tags: %v", err)
	}
	assertStatus(t, resp, http.StatusOK)

	body, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()

	var counts []posts.TagCount
	if err := json.Unmarshal(body, &counts); err != nil {
		t.Fatalf("unmarshal: %v, body=%s", err, string(body))
	}
	if len(counts) != 0 {
		t.Errorf("want empty array, got %+v", counts)
	}

	// Старый админский путь больше не отдаёт агрегацию: «tags» трактуется
	// как ID публикации, а GET /api/posts/{id} требует авторизации → 401.
	oldResp, err := http.Get(ts.URL() + "/api/posts/tags")
	if err != nil {
		t.Fatalf("GET old tags path: %v", err)
	}
	assertStatus(t, oldResp, http.StatusUnauthorized)
}
