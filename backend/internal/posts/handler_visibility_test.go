// Package posts_test holds black-box integration tests for the posts package.
// Using the external `posts_test` package (rather than `posts`) lets us import
// the posts/testutil helper without creating an import cycle.
package posts_test

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"testing"

	"github.com/maxnetish/jellybloggo/internal/posts"
	"github.com/maxnetish/jellybloggo/internal/posts/testutil"
	"github.com/maxnetish/jellybloggo/internal/validation"
)

// patchJSON sends a PATCH request with a JSON body and session cookies to the
// given URL and returns the response. The caller is responsible for closing
// resp.Body.
func patchJSON(t *testing.T, url string, cookies []*http.Cookie, body string) *http.Response {
	t.Helper()
	req, err := http.NewRequest(http.MethodPatch, url, bytes.NewReader([]byte(body)))
	if err != nil {
		t.Fatalf("PATCH %s: %v", url, err)
	}
	req.Header.Set("Content-Type", "application/json")
	for _, c := range cookies {
		req.AddCookie(c)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("PATCH %s: %v", url, err)
	}
	return resp
}

// assertStatus fails the test if resp.StatusCode != want.
func assertStatus(t *testing.T, resp *http.Response, want int) {
	t.Helper()
	if resp.StatusCode != want {
		body, _ := io.ReadAll(resp.Body)
		_ = resp.Body.Close()
		t.Fatalf("status: want %d, got %d, body=%s", want, resp.StatusCode, string(body))
	}
}

// decodeError reads the response body and unmarshals it as validation.ErrorResponse.
// Fails the test if the body is not valid JSON or does not match the schema.
func decodeError(t *testing.T, resp *http.Response) validation.ErrorResponse {
	t.Helper()
	body, err := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	var er validation.ErrorResponse
	if err := json.Unmarshal(body, &er); err != nil {
		t.Fatalf("unmarshal error response: %v, body=%s", err, string(body))
	}
	return er
}

// decodePost reads the response body and unmarshals it as posts.PostResponse.
func decodePost(t *testing.T, resp *http.Response) posts.PostResponse {
	t.Helper()
	body, err := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	var pr posts.PostResponse
	if err := json.Unmarshal(body, &pr); err != nil {
		t.Fatalf("unmarshal post response: %v, body=%s", err, string(body))
	}
	return pr
}

// TestUpdatePostVisibility_OwnerAuthorChangesOwnPost verifies that an author
// can change the visibility of their own post and receives the updated post.
func TestUpdatePostVisibility_OwnerAuthorChangesOwnPost(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/visibility", ts.Author.Cookies,
		`{"visibility":"public"}`)
	assertStatus(t, resp, http.StatusOK)

	pr := decodePost(t, resp)
	if pr.Visibility != "public" {
		t.Errorf("visibility: want %q, got %q", "public", pr.Visibility)
	}
	// Other fields must be untouched.
	if pr.ID != post.ID || pr.OwnerID != post.OwnerID || pr.Title != post.Title || pr.Status != post.Status {
		t.Errorf("unexpected post mutation: %+v", pr)
	}
}

// TestUpdatePostVisibility_AdminChangesAnyPost verifies that an admin can
// change the visibility of a post owned by someone else.
func TestUpdatePostVisibility_AdminChangesAnyPost(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/visibility", ts.Admin.Cookies,
		`{"visibility":"registered"}`)
	assertStatus(t, resp, http.StatusOK)

	pr := decodePost(t, resp)
	if pr.Visibility != "registered" {
		t.Errorf("visibility: want %q, got %q", "registered", pr.Visibility)
	}
}

// TestUpdatePostVisibility_AuthorCannotChangeOtherPost verifies that an author
// gets 403 when changing the visibility of a post they do not own.
func TestUpdatePostVisibility_AuthorCannotChangeOtherPost(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/visibility", ts.OtherAuthor.Cookies,
		`{"visibility":"public"}`)
	assertStatus(t, resp, http.StatusForbidden)

	er := decodeError(t, resp)
	if er.Code != "FORBIDDEN" {
		t.Errorf("code: want %q, got %q", "FORBIDDEN", er.Code)
	}
}

// TestUpdatePostVisibility_ReaderForbidden verifies that a user without the
// author or admin role gets 403.
func TestUpdatePostVisibility_ReaderForbidden(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/visibility", ts.Reader.Cookies,
		`{"visibility":"public"}`)
	assertStatus(t, resp, http.StatusForbidden)
}

// TestUpdatePostVisibility_Unauthenticated verifies that a request without
// auth cookies gets 401.
func TestUpdatePostVisibility_Unauthenticated(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/visibility", nil,
		`{"visibility":"public"}`)
	assertStatus(t, resp, http.StatusUnauthorized)

	er := decodeError(t, resp)
	if er.Code != "NOT_AUTHENTICATED" {
		t.Errorf("code: want %q, got %q", "NOT_AUTHENTICATED", er.Code)
	}
}

// TestUpdatePostVisibility_PostNotFound verifies that changing the visibility
// of a non-existent post returns 404.
func TestUpdatePostVisibility_PostNotFound(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := patchJSON(t, ts.URL()+"/api/posts/nonexistent/visibility", ts.Author.Cookies,
		`{"visibility":"public"}`)
	assertStatus(t, resp, http.StatusNotFound)

	er := decodeError(t, resp)
	if er.Code != "NOT_FOUND" {
		t.Errorf("code: want %q, got %q", "NOT_FOUND", er.Code)
	}
}

// TestUpdatePostVisibility_ValidationErrors verifies that invalid or missing
// visibility values produce 400 VALIDATION_ERROR with the offending field
// listed in Details.
func TestUpdatePostVisibility_ValidationErrors(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)
	url := ts.URL() + "/api/posts/" + post.ID + "/visibility"

	cases := []struct {
		name      string
		body      string
		wantField string
	}{
		{
			name:      "invalid visibility value",
			body:      `{"visibility":"everyone"}`,
			wantField: "visibility",
		},
		{
			name:      "empty visibility",
			body:      `{"visibility":""}`,
			wantField: "visibility",
		},
		{
			name:      "missing visibility",
			body:      `{}`,
			wantField: "visibility",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			resp := patchJSON(t, url, ts.Author.Cookies, tc.body)
			assertStatus(t, resp, http.StatusBadRequest)

			er := decodeError(t, resp)
			if er.Code != validation.CodeValidation {
				t.Errorf("code: want %q, got %q", validation.CodeValidation, er.Code)
			}
			if len(er.Details) == 0 || er.Details[0].Field != tc.wantField {
				t.Errorf("details: want field %q, got %+v", tc.wantField, er.Details)
			}
		})
	}
}

// TestUpdatePostVisibility_InvalidJSON verifies that malformed JSON in the
// request body produces a 400 INVALID_JSON response.
func TestUpdatePostVisibility_InvalidJSON(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/visibility", ts.Author.Cookies, `{not json}`)
	assertStatus(t, resp, http.StatusBadRequest)

	er := decodeError(t, resp)
	if er.Code != validation.CodeInvalidJSON {
		t.Errorf("code: want %q, got %q", validation.CodeInvalidJSON, er.Code)
	}
}

// TestUpdatePostVisibility_Persisted verifies that the visibility change is
// stored: a subsequent GET returns the new value.
func TestUpdatePostVisibility_Persisted(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/visibility", ts.Author.Cookies,
		`{"visibility":"registered"}`)
	assertStatus(t, resp, http.StatusOK)
	_ = resp.Body.Close()

	getReq, err := http.NewRequest(http.MethodGet, ts.URL()+"/api/posts/"+post.ID, nil)
	if err != nil {
		t.Fatalf("GET post: %v", err)
	}
	for _, c := range ts.Author.Cookies {
		getReq.AddCookie(c)
	}
	getResp, err := http.DefaultClient.Do(getReq)
	if err != nil {
		t.Fatalf("GET post: %v", err)
	}
	assertStatus(t, getResp, http.StatusOK)

	pr := decodePost(t, getResp)
	if pr.Visibility != "registered" {
		t.Errorf("visibility: want %q, got %q", "registered", pr.Visibility)
	}
}