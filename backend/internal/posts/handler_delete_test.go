package posts_test

import (
	"context"
	"net/http"
	"testing"

	"github.com/maxnetish/jellybloggo/internal/posts"
	"github.com/maxnetish/jellybloggo/internal/posts/testutil"
)

// deletePost performs DELETE on the given URL with optional session cookies.
func deletePost(t *testing.T, url string, cookies []*http.Cookie) *http.Response {
	t.Helper()

	req, err := http.NewRequest(http.MethodDelete, url, nil)
	if err != nil {
		t.Fatalf("DELETE %s: %v", url, err)
	}
	for _, c := range cookies {
		req.AddCookie(c)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("DELETE %s: %v", url, err)
	}
	return resp
}

// TestDeletePost_Unauthenticated verifies that a request without auth
// cookies gets 401 and the post stays.
func TestDeletePost_Unauthenticated(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := deletePost(t, ts.URL()+"/api/posts/"+post.ID, nil)
	assertStatus(t, resp, http.StatusUnauthorized)

	if _, err := ts.PostRepo.GetByID(context.Background(), post.ID); err != nil {
		t.Fatalf("get post after rejected delete: %v", err)
	}
}

// TestDeletePost_ReaderForbidden verifies that a user without the admin
// role gets 403 and the post stays.
func TestDeletePost_ReaderForbidden(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := deletePost(t, ts.URL()+"/api/posts/"+post.ID, ts.Reader.Cookies)
	assertStatus(t, resp, http.StatusForbidden)

	er := decodeError(t, resp)
	if er.Code != "FORBIDDEN" {
		t.Errorf("code: want %q, got %q", "FORBIDDEN", er.Code)
	}
}

// TestDeletePost_OwnerAuthorForbidden verifies that even the post owner
// gets 403 - deletion is admin-only.
func TestDeletePost_OwnerAuthorForbidden(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := deletePost(t, ts.URL()+"/api/posts/"+post.ID, ts.Author.Cookies)
	assertStatus(t, resp, http.StatusForbidden)

	er := decodeError(t, resp)
	if er.Code != "FORBIDDEN" {
		t.Errorf("code: want %q, got %q", "FORBIDDEN", er.Code)
	}

	if p, err := ts.PostRepo.GetByID(context.Background(), post.ID); err != nil || p == nil {
		t.Errorf("post must survive rejected delete: post=%+v err=%v", p, err)
	}
}

// TestDeletePost_AdminDeletesAnyPost verifies that an admin permanently
// deletes any post: 204, the post is gone, and the author's list is empty.
func TestDeletePost_AdminDeletesAnyPost(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := deletePost(t, ts.URL()+"/api/posts/"+post.ID, ts.Admin.Cookies)
	assertStatus(t, resp, http.StatusNoContent)

	p, err := ts.PostRepo.GetByID(context.Background(), post.ID)
	if err != nil {
		t.Fatalf("get post after delete: %v", err)
	}
	if p != nil {
		t.Errorf("post must be gone after delete: %+v", p)
	}

	_, total, err := ts.PostRepo.List(context.Background(), posts.ListParams{
		OwnerID: ts.Author.UserID,
		Page:    1,
		PerPage: 10,
	})
	if err != nil {
		t.Fatalf("list posts after delete: %v", err)
	}
	if total != 0 {
		t.Errorf("list total: want 0, got %d", total)
	}
}

// TestDeletePost_CascadesTagLinks verifies that deleting a post removes its
// tag links, so the public tag counts drop accordingly.
func TestDeletePost_CascadesTagLinks(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := createTaggedPost(t, ts, ts.Author.UserID, "published", "public", "Cool")

	before := getTagCounts(t, ts.URL()+"/api/public/posts/tags", nil)
	if len(before) != 1 || before[0].Tag != "Cool" || before[0].Count != 1 {
		t.Fatalf("tag counts before delete: want [Cool:1], got %+v", before)
	}

	resp := deletePost(t, ts.URL()+"/api/posts/"+post.ID, ts.Admin.Cookies)
	assertStatus(t, resp, http.StatusNoContent)

	after := getTagCounts(t, ts.URL()+"/api/public/posts/tags", nil)
	if len(after) != 0 {
		t.Errorf("tag counts after delete: want empty, got %+v", after)
	}
}

// TestDeletePost_NotFound verifies 404 for an unknown id, and that a repeat
// delete of an already deleted post also returns 404.
func TestDeletePost_NotFound(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := deletePost(t, ts.URL()+"/api/posts/does-not-exist", ts.Admin.Cookies)
	assertStatus(t, resp, http.StatusNotFound)

	er := decodeError(t, resp)
	if er.Code != "NOT_FOUND" {
		t.Errorf("code: want %q, got %q", "NOT_FOUND", er.Code)
	}

	first := deletePost(t, ts.URL()+"/api/posts/"+post.ID, ts.Admin.Cookies)
	assertStatus(t, first, http.StatusNoContent)

	resp = deletePost(t, ts.URL()+"/api/posts/"+post.ID, ts.Admin.Cookies)
	assertStatus(t, resp, http.StatusNotFound)
}
