// Package testutil provides shared helpers for integration tests of the posts
// package. It lives under internal/posts/testutil to avoid an import cycle:
// helpers need to construct posts.NewRouter, auth.AuthService, etc., while
// posts/*_test.go files want to import the helper.
//
// The helpers spin up real components (router, auth service, repositories,
// SQLite in-memory DB) so that tests exercise the full request/response
// pipeline without mocking. The router mirrors production wiring from
// cmd/server/main.go: /api/auth for login plus /api/posts behind
// auth.TransparentRefreshMiddleware.
package testutil

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/maxnetish/jellybloggo/internal/auth"
	"github.com/maxnetish/jellybloggo/internal/database"
	"github.com/maxnetish/jellybloggo/internal/posts"
	"github.com/maxnetish/jellybloggo/internal/users"
)

const (
	// TestPassword is used for all seeded users. It satisfies the passwd
	// validator: uppercase, lowercase, digit, special char.
	TestPassword = "TestPass1!"

	// testJWTSecret is used for signing access tokens in tests.
	// It is intentionally not a real production secret.
	testJWTSecret = "test-secret-not-for-production"
)

// Session holds the authenticated identity of a seeded test user:
// the user ID and the cookies from a successful login.
type Session struct {
	UserID  string
	Cookies []*http.Cookie
}

// TestServer holds the test server and its repositories for test use.
type TestServer struct {
	Server   *httptest.Server
	UserRepo users.UserRepository
	PostRepo posts.PostRepository

	// Author owns the posts created by tests; OtherAuthor does not.
	Author      *Session
	OtherAuthor *Session
	// Admin can act on any post.
	Admin *Session
	// Reader has no author/admin role.
	Reader *Session

	postSeq int
}

// URL returns the server base URL.
func (s *TestServer) URL() string {
	return s.Server.URL
}

// NewTestServer starts an httptest.Server exposing the auth and posts routers
// backed by a fresh in-memory SQLite database with all migrations applied.
// It seeds four users (author, other author, admin, reader), logs each in, and
// returns their sessions. Cleanup is registered via t.Cleanup.
func NewTestServer(t *testing.T) *TestServer {
	t.Helper()

	db, err := database.NewInMemory()
	if err != nil {
		t.Fatalf("testutil: failed to create in-memory db: %v", err)
	}
	t.Cleanup(func() { db.Close() })

	userRepo := users.NewUserRepository(db)
	postRepo := posts.NewPostRepository(db)

	refreshTokenRepo := auth.NewRefreshTokenRepository(db)
	inviteTokenRepo := auth.NewInviteTokenRepository(db)
	authService := auth.NewAuthService(userRepo, refreshTokenRepo, inviteTokenRepo, auth.AuthConfig{
		JWTSecret:     testJWTSecret,
		TokenExpiry:   15 * time.Minute,
		RefreshExpiry: 7 * 24 * time.Hour,
	})

	// Mirror the production wiring: auth router at the root of /api/auth,
	// posts router behind the transparent refresh middleware.
	r := chi.NewRouter()
	r.Mount("/api/auth", auth.NewRouter(authService, userRepo))
	r.Group(func(r chi.Router) {
		r.Use(auth.TransparentRefreshMiddleware(authService))
		r.Mount("/api/posts", posts.NewRouter(postRepo, userRepo))
		r.Mount("/api/public/posts", posts.NewPublicRouter(postRepo))
	})

	server := httptest.NewServer(r)
	t.Cleanup(server.Close)

	s := &TestServer{Server: server, UserRepo: userRepo, PostRepo: postRepo}
	s.Author = s.createUser(t, "author1", []string{"author"})
	s.OtherAuthor = s.createUser(t, "author2", []string{"author"})
	s.Admin = s.createUser(t, "admin1", []string{"admin"})
	s.Reader = s.createUser(t, "reader1", []string{"reader"})
	return s
}

// createUser seeds a user with the given roles, logs in, and returns the session.
func (s *TestServer) createUser(t *testing.T, login string, roles []string) *Session {
	t.Helper()

	// Hash the password the same way auth.Service.Register does — go through
	// users.User.SetPassword so the helper mirrors production behaviour.
	u := &users.User{Login: login}
	if err := u.SetPassword(TestPassword); err != nil {
		t.Fatalf("testutil: failed to hash password for %q: %v", login, err)
	}
	if _, err := s.UserRepo.Create(context.Background(), login, u.PasswordHash, roles); err != nil {
		t.Fatalf("testutil: failed to create user %q: %v", login, err)
	}

	body, _ := json.Marshal(map[string]string{"login": login, "password": TestPassword})
	resp, err := http.Post(s.URL()+"/api/auth/login", "application/json", bytes.NewReader(body))
	if err != nil {
		t.Fatalf("testutil: failed to login as %q: %v", login, err)
	}
	defer resp.Body.Close()

	responseBody, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("testutil: login as %q failed: status %d, body=%s", login, resp.StatusCode, string(responseBody))
	}

	var loginResp struct {
		User *users.UserResponse `json:"user"`
	}
	if err := json.Unmarshal(responseBody, &loginResp); err != nil {
		t.Fatalf("testutil: failed to decode login response: %v", err)
	}

	return &Session{UserID: loginResp.User.ID, Cookies: resp.Cookies()}
}

// CreatePost seeds a draft post owned by the given user via the real repository
// and returns it. Each call produces a unique ID and slug.
func (s *TestServer) CreatePost(t *testing.T, ownerID string) *posts.Post {
	t.Helper()

	s.postSeq++
	id := fmt.Sprintf("post%06d", s.postSeq)

	post, err := s.PostRepo.Create(context.Background(), &posts.Post{
		ID:          id,
		OwnerID:     ownerID,
		Status:      "draft",
		Visibility:  "private",
		Slug:        fmt.Sprintf("test-post-%d", s.postSeq),
		Title:       "Test post",
		Content:     "Body",
		ContentType: "md",
	})
	if err != nil {
		t.Fatalf("testutil: failed to create post: %v", err)
	}
	return post
}
