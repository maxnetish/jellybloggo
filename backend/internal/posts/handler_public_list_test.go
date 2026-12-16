// Package posts_test holds black-box integration tests for GET /api/public/posts.
package posts_test

import (
	"encoding/json"
	"io"
	"net/http"
	"testing"

	"github.com/maxnetish/jellybloggo/internal/posts"
	"github.com/maxnetish/jellybloggo/internal/posts/testutil"
)

// publicListResponse mirrors the paginated envelope returned by both list endpoints.
type publicListResponse struct {
	Content    []posts.PostSummaryResponse `json:"content"`
	Pagination struct {
		Page       int    `json:"page"`
		PerPage    int    `json:"per_page"`
		Total      int    `json:"total"`
		TotalPages int    `json:"total_pages"`
		SortBy     string `json:"sort_by"`
		SortDir    string `json:"sort_dir"`
	} `json:"pagination"`
}

// getPublicList performs GET on the given list URL with optional session cookies
// and decodes the paginated response. Fails the test on non-200.
func getPublicList(t *testing.T, url string, cookies []*http.Cookie) publicListResponse {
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

	var lr publicListResponse
	if err := json.Unmarshal(body, &lr); err != nil {
		t.Fatalf("unmarshal list response: %v, body=%s", err, string(body))
	}
	return lr
}

// collectTags returns the set of post IDs from the list response content.
func collectIDs(content []posts.PostSummaryResponse) map[string]bool {
	ids := map[string]bool{}
	for _, p := range content {
		ids[p.ID] = true
	}
	return ids
}

// TestListPublicPosts_AnonymousSeesOnlyPublicPublished verifies that an
// unauthenticated viewer only gets published public posts.
func TestListPublicPosts_AnonymousSeesOnlyPublicPublished(t *testing.T) {
	ts := testutil.NewTestServer(t)

	pub := createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "a")
	createTaggedPost(t, ts, ts.Author.UserID, "published", "registered", "b")
	createTaggedPost(t, ts, ts.Author.UserID, "published", "private", "c")
	createTaggedPost(t, ts, ts.Author.UserID, "draft", "public", "d")

	lr := getPublicList(t, ts.URL()+"/api/public/posts", nil)

	ids := collectIDs(lr.Content)
	if !ids[pub.ID] || len(ids) != 1 {
		t.Errorf("anonymous: want only %s, got %+v", pub.ID, ids)
	}
	if lr.Pagination.Total != 1 || lr.Pagination.TotalPages != 1 {
		t.Errorf("anonymous pagination: want total=1, got %+v", lr.Pagination)
	}
}

// TestListPublicPosts_AuthorSeesOwnRestrictedPosts verifies that an
// authenticated user additionally sees their own registered and private
// posts, but never someone else's restricted posts, and never drafts.
func TestListPublicPosts_AuthorSeesOwnRestrictedPosts(t *testing.T) {
	ts := testutil.NewTestServer(t)

	ownReg := createTaggedPost(t, ts, ts.Author.UserID, "published", "registered", "a")
	ownPriv := createTaggedPost(t, ts, ts.Author.UserID, "published", "private", "b")
	pub := createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "c")
	otherPriv := createTaggedPost(t, ts, ts.OtherAuthor.UserID, "published", "private", "d")
	draft := createTaggedPost(t, ts, ts.Author.UserID, "draft", "public", "e")

	lr := getPublicList(t, ts.URL()+"/api/public/posts", ts.Author.Cookies)

	ids := collectIDs(lr.Content)
	for _, want := range []*posts.Post{ownReg, ownPriv, pub} {
		if !ids[want.ID] {
			t.Errorf("author: missing own post %s (%s/%s)", want.ID, want.Status, want.Visibility)
		}
	}
	if ids[otherPriv.ID] {
		t.Errorf("author: sees other author's private post %s", otherPriv.ID)
	}
	if ids[draft.ID] {
		t.Errorf("author: sees own draft %s", draft.ID)
	}
	if lr.Pagination.Total != 3 {
		t.Errorf("author pagination: want total=3, got %+v", lr.Pagination)
	}
}

// TestListPublicPosts_TagFilterCaseInsensitive verifies that the tags filter
// matches regardless of case, both for the queried term and stored tag names.
func TestListPublicPosts_TagFilterCaseInsensitive(t *testing.T) {
	ts := testutil.NewTestServer(t)

	target := createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "Cool")
	createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "other")

	lr := getPublicList(t, ts.URL()+"/api/public/posts?tags=cOOl", nil)

	ids := collectIDs(lr.Content)
	if !ids[target.ID] || len(ids) != 1 {
		t.Errorf("tag filter: want only %s, got %+v", target.ID, ids)
	}
}

// TestListPublicPosts_Pagination verifies page/per_page slicing and envelope fields.
func TestListPublicPosts_Pagination(t *testing.T) {
	ts := testutil.NewTestServer(t)

	for i := 0; i < 3; i++ {
		createTaggedPost(t, ts, ts.Author.UserID, "published", "public")
	}

	lr := getPublicList(t, ts.URL()+"/api/public/posts?page=1&per_page=2", nil)
	if lr.Pagination.Total != 3 || lr.Pagination.TotalPages != 2 {
		t.Errorf("pagination: want total=3 pages=2, got %+v", lr.Pagination)
	}
	if len(lr.Content) != 2 {
		t.Errorf("pagination: want 2 items on page 1, got %d", len(lr.Content))
	}

	lr = getPublicList(t, ts.URL()+"/api/public/posts?page=2&per_page=2", nil)
	if len(lr.Content) != 1 {
		t.Errorf("pagination: want 1 item on page 2, got %d", len(lr.Content))
	}
	if lr.Pagination.SortBy != "created_at" || lr.Pagination.SortDir != "desc" {
		t.Errorf("pagination envelope: want created_at/desc defaults, got %+v", lr.Pagination)
	}
}

// TestListPublicPosts_ContentTypePresent verifies that the summary DTO carries
// content_type on both the public list and the admin list.
func TestListPublicPosts_ContentTypePresent(t *testing.T) {
	ts := testutil.NewTestServer(t)

	createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "a")

	lr := getPublicList(t, ts.URL()+"/api/public/posts", nil)
	if len(lr.Content) != 1 || lr.Content[0].ContentType != "md" {
		t.Errorf("public list: want content_type=md, got %+v", lr.Content)
	}

	// Админский список тех же данных тоже должен нести content_type.
	adminLR := getPublicList(t, ts.URL()+"/api/posts", ts.Author.Cookies)
	if len(adminLR.Content) != 1 || adminLR.Content[0].ContentType != "md" {
		t.Errorf("admin list: want content_type=md, got %+v", adminLR.Content)
	}
}

// TestListPublicPosts_SlugPresent verifies that the summary DTO carries
// the post slug on both the public list and the admin list.
func TestListPublicPosts_SlugPresent(t *testing.T) {
	ts := testutil.NewTestServer(t)

	pub := createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "a")

	lr := getPublicList(t, ts.URL()+"/api/public/posts", nil)
	if len(lr.Content) != 1 || lr.Content[0].Slug != pub.Slug {
		t.Errorf("public list: want slug=%s, got %+v", pub.Slug, lr.Content)
	}

	// Админский список тех же данных тоже должен нести slug.
	adminLR := getPublicList(t, ts.URL()+"/api/posts", ts.Author.Cookies)
	if len(adminLR.Content) != 1 || adminLR.Content[0].Slug != pub.Slug {
		t.Errorf("admin list: want slug=%s, got %+v", pub.Slug, adminLR.Content)
	}
}

// TestListPublicPosts_ValidationErrors verifies that malformed query params
// produce the same 400 VALIDATION_ERROR shape as the admin list.
func TestListPublicPosts_ValidationErrors(t *testing.T) {
	ts := testutil.NewTestServer(t)

	cases := []struct {
		name      string
		url       string
		wantField string
	}{
		{
			name:      "bad sort_by",
			url:       ts.URL() + "/api/public/posts?sort_by=visibility",
			wantField: "sort_by",
		},
		{
			name:      "bad sort_dir",
			url:       ts.URL() + "/api/public/posts?sort_dir=sideways",
			wantField: "sort_dir",
		},
		{
			name:      "bad date",
			url:       ts.URL() + "/api/public/posts?created_at_from=not-a-date",
			wantField: "created_at_from",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			resp, err := http.Get(tc.url)
			if err != nil {
				t.Fatalf("GET %s: %v", tc.url, err)
			}
			assertStatus(t, resp, http.StatusBadRequest)

			er := decodeError(t, resp)
			if er.Code != "VALIDATION_ERROR" {
				t.Errorf("code: want VALIDATION_ERROR, got %q", er.Code)
			}
			if len(er.Details) == 0 || er.Details[0].Field != tc.wantField {
				t.Errorf("details: want field %q, got %+v", tc.wantField, er.Details)
			}
		})
	}
}
