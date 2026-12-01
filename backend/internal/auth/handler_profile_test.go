package auth_test

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/maxnetish/jellybloggo/internal/auth/testutil"
	"github.com/maxnetish/jellybloggo/internal/users"
	"github.com/maxnetish/jellybloggo/internal/validation"
)

const fullProfileBody = `{"full_name":"Alice","birth_date":"1977-05-25","location":"Moscow","avatar_url":"https://example.com/a.png","about":"Jedi"}`

// patchProfile sends PATCH /user with a JSON body and optional session cookies.
func patchProfile(t *testing.T, server *httptest.Server, body string, cookies []*http.Cookie) *http.Response {
	t.Helper()
	req, err := http.NewRequest(http.MethodPatch, server.URL+"/user", strings.NewReader(body))
	if err != nil {
		t.Fatalf("new PATCH /user: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	for _, c := range cookies {
		req.AddCookie(c)
	}
	resp, err := server.Client().Do(req)
	if err != nil {
		t.Fatalf("PATCH /user: %v", err)
	}
	return resp
}

func storedUser(t *testing.T, ts *testutil.TestServer) *users.User {
	t.Helper()
	user, err := ts.UserRepo.GetByLogin(context.Background(), testutil.TestUserLogin)
	if err != nil {
		t.Fatalf("GetByLogin: %v", err)
	}
	if user == nil {
		t.Fatal("test user not found")
	}
	return user
}

func seedFullProfile(t *testing.T, ts *testutil.TestServer, cookies []*http.Cookie) {
	t.Helper()
	resp := patchProfile(t, ts.Server, fullProfileBody, cookies)
	assertStatus(t, resp, http.StatusOK)
	resp.Body.Close()
}

func assertStringField(t *testing.T, name string, got *string, want string) {
	t.Helper()
	if got == nil || *got != want {
		t.Errorf("%s: want %q, got %v", name, want, got)
	}
}

func assertCleared(t *testing.T, user *users.User) {
	t.Helper()
	if user.FullName != nil || user.BirthDate != nil || user.Location != nil ||
		user.AvatarURL != nil || user.About != nil {
		t.Errorf("profile fields must be NULL, got: %+v", user)
	}
}

func TestUpdateProfile_Unauthorized(t *testing.T) {
	ts := testutil.NewAuthTestServer(t)

	resp := patchProfile(t, ts.Server, fullProfileBody, nil)
	defer resp.Body.Close()
	assertStatus(t, resp, http.StatusUnauthorized)
}

func TestUpdateProfile_SavesAllFields(t *testing.T) {
	ts := testutil.NewAuthTestServer(t)
	cookies := loginAs(t, ts.Server, testutil.TestUserLogin, testutil.TestUserPassword)

	resp := patchProfile(t, ts.Server, fullProfileBody, cookies)
	assertStatus(t, resp, http.StatusOK)
	resp.Body.Close()

	user := storedUser(t, ts)
	assertStringField(t, "full_name", user.FullName, "Alice")
	assertStringField(t, "location", user.Location, "Moscow")
	assertStringField(t, "avatar_url", user.AvatarURL, "https://example.com/a.png")
	assertStringField(t, "about", user.About, "Jedi")
	if user.BirthDate == nil || user.BirthDate.Format("2006-01-02") != "1977-05-25" {
		t.Errorf("birth_date: want 1977-05-25, got %v", user.BirthDate)
	}
}

func TestUpdateProfile_OmittedFieldsAreCleared(t *testing.T) {
	ts := testutil.NewAuthTestServer(t)
	cookies := loginAs(t, ts.Server, testutil.TestUserLogin, testutil.TestUserPassword)
	seedFullProfile(t, ts, cookies)

	resp := patchProfile(t, ts.Server, `{"full_name":"Bob"}`, cookies)
	assertStatus(t, resp, http.StatusOK)
	resp.Body.Close()

	user := storedUser(t, ts)
	assertStringField(t, "full_name", user.FullName, "Bob")
	if user.BirthDate != nil || user.Location != nil || user.AvatarURL != nil || user.About != nil {
		t.Errorf("omitted fields must be cleared, got: %+v", user)
	}
}

func TestUpdateProfile_EmptyBodyClearsAll(t *testing.T) {
	ts := testutil.NewAuthTestServer(t)
	cookies := loginAs(t, ts.Server, testutil.TestUserLogin, testutil.TestUserPassword)
	seedFullProfile(t, ts, cookies)

	resp := patchProfile(t, ts.Server, `{}`, cookies)
	assertStatus(t, resp, http.StatusOK)
	resp.Body.Close()

	assertCleared(t, storedUser(t, ts))
}

func TestUpdateProfile_NullAndEmptyDateClearField(t *testing.T) {
	ts := testutil.NewAuthTestServer(t)
	cookies := loginAs(t, ts.Server, testutil.TestUserLogin, testutil.TestUserPassword)
	seedFullProfile(t, ts, cookies)

	resp := patchProfile(t, ts.Server,
		`{"full_name":"Alice","birth_date":"","avatar_url":null,"about":null}`, cookies)
	assertStatus(t, resp, http.StatusOK)
	resp.Body.Close()

	user := storedUser(t, ts)
	assertStringField(t, "full_name", user.FullName, "Alice")
	if user.BirthDate != nil || user.AvatarURL != nil || user.About != nil {
		t.Errorf("null/empty fields must be cleared, got: %+v", user)
	}
}

func TestUpdateProfile_Validation(t *testing.T) {
	ts := testutil.NewAuthTestServer(t)
	cookies := loginAs(t, ts.Server, testutil.TestUserLogin, testutil.TestUserPassword)

	cases := []struct {
		name      string
		body      string
		wantField string
	}{
		{"blank full name", `{"full_name":"   "}`, "full_name"},
		{"too long full name", fmt.Sprintf(`{"full_name":%q}`, strings.Repeat("a", 257)), "full_name"},
		{"blank location", `{"location":"\t"}`, "location"},
		{"blank about", `{"about":"\n"}`, "about"},
		{"invalid avatar url", `{"avatar_url":"not a url"}`, "avatar_url"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			resp := patchProfile(t, ts.Server, tc.body, cookies)
			assertStatus(t, resp, http.StatusBadRequest)
			er := decodeError(t, resp)
			if er.Code != validation.CodeValidation {
				t.Errorf("code: want %q, got %q", validation.CodeValidation, er.Code)
			}
			found := false
			for _, d := range er.Details {
				if d.Field == tc.wantField {
					found = true
				}
			}
			if !found {
				t.Errorf("details: want field %q, got %+v", tc.wantField, er.Details)
			}
		})
	}
}

func TestUpdateProfile_InvalidDate(t *testing.T) {
	ts := testutil.NewAuthTestServer(t)
	cookies := loginAs(t, ts.Server, testutil.TestUserLogin, testutil.TestUserPassword)

	resp := patchProfile(t, ts.Server, `{"birth_date":"not-a-date"}`, cookies)
	assertStatus(t, resp, http.StatusBadRequest)

	er := decodeError(t, resp)
	if er.Code != validation.CodeInvalidJSON {
		t.Errorf("code: want %q, got %q", validation.CodeInvalidJSON, er.Code)
	}
}
