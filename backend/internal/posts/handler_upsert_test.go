package posts_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/maxnetish/jellybloggo/internal/posts/testutil"
)

// postJSON sends a POST request with a JSON body and session cookies and
// returns the response. The caller is responsible for closing resp.Body.
func postJSON(t *testing.T, url string, cookies []*http.Cookie, body string) *http.Response {
	t.Helper()
	req, err := http.NewRequest(http.MethodPost, url, bytes.NewReader([]byte(body)))
	if err != nil {
		t.Fatalf("POST %s: %v", url, err)
	}
	req.Header.Set("Content-Type", "application/json")
	for _, c := range cookies {
		req.AddCookie(c)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("POST %s: %v", url, err)
	}
	return resp
}

// upsertBody builds a CreatePostRequest JSON body with optional timestamps.
func upsertBody(body map[string]any) string {
	data, err := json.Marshal(body)
	if err != nil {
		panic(err)
	}
	return string(data)
}

// TestUpsertPost_ExplicitTimestampsOnCreate verifies that created_at and
// updated_at from the request are stored as-is when a post is created.
func TestUpsertPost_ExplicitTimestampsOnCreate(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := postJSON(t, ts.URL()+"/api/posts", ts.Author.Cookies, upsertBody(map[string]any{
		"id":          "65bcb9c239",
		"slug":        "imported-post",
		"title":       "Imported post",
		"content":     "Body",
		"contentType": "md",
		"created_at":  "2009-01-10T16:22:00Z",
		"updated_at":  "2018-03-03T14:25:03Z",
	}))
	assertStatus(t, resp, http.StatusCreated)

	pr := decodePost(t, resp)
	wantCreated := time.Date(2009, 1, 10, 16, 22, 0, 0, time.UTC)
	wantUpdated := time.Date(2018, 3, 3, 14, 25, 3, 0, time.UTC)
	if !pr.CreatedAt.Equal(wantCreated) {
		t.Errorf("created_at: want %s, got %s", wantCreated, pr.CreatedAt)
	}
	if !pr.UpdatedAt.Equal(wantUpdated) {
		t.Errorf("updated_at: want %s, got %s", wantUpdated, pr.UpdatedAt)
	}
}

// TestUpsertPost_ServerTimestampsOnCreate verifies that omitting created_at and
// updated_at makes the server set both to the current time.
func TestUpsertPost_ServerTimestampsOnCreate(t *testing.T) {
	ts := testutil.NewTestServer(t)
	before := time.Now().Add(-time.Second)

	resp := postJSON(t, ts.URL()+"/api/posts", ts.Author.Cookies, upsertBody(map[string]any{
		"id":          "65bcb9c240",
		"slug":        "no-timestamps",
		"title":       "No timestamps",
		"content":     "Body",
		"contentType": "md",
	}))
	assertStatus(t, resp, http.StatusCreated)

	pr := decodePost(t, resp)
	if pr.CreatedAt.Before(before) {
		t.Errorf("created_at: want server time after %s, got %s", before, pr.CreatedAt)
	}
	if !pr.UpdatedAt.Equal(pr.CreatedAt) {
		t.Errorf("updated_at: want same as created_at (%s), got %s", pr.CreatedAt, pr.UpdatedAt)
	}
}

// TestUpsertPost_ExplicitTimestampsOnUpdate verifies that created_at and
// updated_at from the request are applied when an existing post is updated.
func TestUpsertPost_ExplicitTimestampsOnUpdate(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := postJSON(t, ts.URL()+"/api/posts", ts.Author.Cookies, upsertBody(map[string]any{
		"id":          post.ID,
		"slug":        post.Slug,
		"title":       "Updated title",
		"content":     "Body",
		"contentType": "md",
		"created_at":  "2009-01-10T16:22:00Z",
		"updated_at":  "2018-03-03T14:25:03Z",
	}))
	assertStatus(t, resp, http.StatusOK)

	pr := decodePost(t, resp)
	wantCreated := time.Date(2009, 1, 10, 16, 22, 0, 0, time.UTC)
	wantUpdated := time.Date(2018, 3, 3, 14, 25, 3, 0, time.UTC)
	if !pr.CreatedAt.Equal(wantCreated) {
		t.Errorf("created_at: want %s, got %s", wantCreated, pr.CreatedAt)
	}
	if !pr.UpdatedAt.Equal(wantUpdated) {
		t.Errorf("updated_at: want %s, got %s", wantUpdated, pr.UpdatedAt)
	}
}

// TestUpsertPost_UpdateKeepsCreatedAtWhenOmitted verifies that omitting the
// timestamps keeps created_at and bumps updated_at to the server time.
func TestUpsertPost_UpdateKeepsCreatedAtWhenOmitted(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := postJSON(t, ts.URL()+"/api/posts", ts.Author.Cookies, upsertBody(map[string]any{
		"id":          post.ID,
		"slug":        post.Slug,
		"title":       "Updated title",
		"content":     "Body",
		"contentType": "md",
	}))
	assertStatus(t, resp, http.StatusOK)

	pr := decodePost(t, resp)
	if !pr.CreatedAt.Equal(post.CreatedAt) {
		t.Errorf("created_at: want %s, got %s", post.CreatedAt, pr.CreatedAt)
	}
	if pr.UpdatedAt.Before(pr.CreatedAt) {
		t.Errorf("updated_at %s must not be before created_at %s", pr.UpdatedAt, pr.CreatedAt)
	}
}
