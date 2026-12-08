package posts_test

import (
	"net/http"
	"testing"

	"github.com/maxnetish/jellybloggo/internal/posts/testutil"
	"github.com/maxnetish/jellybloggo/internal/validation"
)

// TestUpdatePostStatus_OwnerAuthorChangesOwnPost verifies that an author can
// publish/unpublish their own post and receives the updated post.
func TestUpdatePostStatus_OwnerAuthorChangesOwnPost(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/status", ts.Author.Cookies,
		`{"status":"published"}`)
	assertStatus(t, resp, http.StatusOK)

	pr := decodePost(t, resp)
	if pr.Status != "published" {
		t.Errorf("status: want %q, got %q", "published", pr.Status)
	}
	// Other fields must be untouched.
	if pr.ID != post.ID || pr.OwnerID != post.OwnerID || pr.Title != post.Title || pr.Visibility != post.Visibility {
		t.Errorf("unexpected post mutation: %+v", pr)
	}
}

// TestUpdatePostStatus_AdminChangesAnyPost verifies that an admin can change
// the status of a post owned by someone else.
func TestUpdatePostStatus_AdminChangesAnyPost(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/status", ts.Admin.Cookies,
		`{"status":"published"}`)
	assertStatus(t, resp, http.StatusOK)

	pr := decodePost(t, resp)
	if pr.Status != "published" {
		t.Errorf("status: want %q, got %q", "published", pr.Status)
	}
}

// TestUpdatePostStatus_AuthorCannotChangeOtherPost verifies that an author
// gets 403 when changing the status of a post they do not own.
func TestUpdatePostStatus_AuthorCannotChangeOtherPost(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/status", ts.OtherAuthor.Cookies,
		`{"status":"published"}`)
	assertStatus(t, resp, http.StatusForbidden)

	er := decodeError(t, resp)
	if er.Code != "FORBIDDEN" {
		t.Errorf("code: want %q, got %q", "FORBIDDEN", er.Code)
	}
}

// TestUpdatePostStatus_ReaderForbidden verifies that a user without the
// author or admin role gets 403.
func TestUpdatePostStatus_ReaderForbidden(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/status", ts.Reader.Cookies,
		`{"status":"published"}`)
	assertStatus(t, resp, http.StatusForbidden)
}

// TestUpdatePostStatus_Unauthenticated verifies that a request without
// auth cookies gets 401.
func TestUpdatePostStatus_Unauthenticated(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/status", nil,
		`{"status":"published"}`)
	assertStatus(t, resp, http.StatusUnauthorized)

	er := decodeError(t, resp)
	if er.Code != "NOT_AUTHENTICATED" {
		t.Errorf("code: want %q, got %q", "NOT_AUTHENTICATED", er.Code)
	}
}

// TestUpdatePostStatus_PostNotFound verifies that changing the status
// of a non-existent post returns 404.
func TestUpdatePostStatus_PostNotFound(t *testing.T) {
	ts := testutil.NewTestServer(t)

	resp := patchJSON(t, ts.URL()+"/api/posts/nonexistent/status", ts.Author.Cookies,
		`{"status":"published"}`)
	assertStatus(t, resp, http.StatusNotFound)

	er := decodeError(t, resp)
	if er.Code != "NOT_FOUND" {
		t.Errorf("code: want %q, got %q", "NOT_FOUND", er.Code)
	}
}

// TestUpdatePostStatus_ValidationErrors verifies that invalid or missing
// status values produce 400 VALIDATION_ERROR with the offending field
// listed in Details.
func TestUpdatePostStatus_ValidationErrors(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)
	url := ts.URL() + "/api/posts/" + post.ID + "/status"

	cases := []struct {
		name      string
		body      string
		wantField string
	}{
		{
			name:      "invalid status value",
			body:      `{"status":"archived"}`,
			wantField: "status",
		},
		{
			name:      "empty status",
			body:      `{"status":""}`,
			wantField: "status",
		},
		{
			name:      "missing status",
			body:      `{}`,
			wantField: "status",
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

// TestUpdatePostStatus_InvalidJSON verifies that malformed JSON in the
// request body produces a 400 INVALID_JSON response.
func TestUpdatePostStatus_InvalidJSON(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/status", ts.Author.Cookies, `{not json}`)
	assertStatus(t, resp, http.StatusBadRequest)

	er := decodeError(t, resp)
	if er.Code != validation.CodeInvalidJSON {
		t.Errorf("code: want %q, got %q", validation.CodeInvalidJSON, er.Code)
	}
}

// TestUpdatePostStatus_Persisted verifies that the status change is stored:
// a subsequent GET returns the new value. Also checks the unpublish direction.
func TestUpdatePostStatus_Persisted(t *testing.T) {
	ts := testutil.NewTestServer(t)
	post := ts.CreatePost(t, ts.Author.UserID)

	// Publish.
	resp := patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/status", ts.Author.Cookies,
		`{"status":"published"}`)
	assertStatus(t, resp, http.StatusOK)
	_ = resp.Body.Close()

	// Unpublish back to draft.
	resp = patchJSON(t, ts.URL()+"/api/posts/"+post.ID+"/status", ts.Author.Cookies,
		`{"status":"draft"}`)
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
	if pr.Status != "draft" {
		t.Errorf("status: want %q, got %q", "draft", pr.Status)
	}
}