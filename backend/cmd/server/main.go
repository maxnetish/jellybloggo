package main

import (
	"context"
	"database/sql"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/joho/godotenv"
	httpSwagger "github.com/swaggo/http-swagger/v2"

	"github.com/maxnetish/jellybloggo/internal/auth"
	"github.com/maxnetish/jellybloggo/internal/database"
	"github.com/maxnetish/jellybloggo/internal/health"
	"github.com/maxnetish/jellybloggo/internal/posts"
	"github.com/maxnetish/jellybloggo/internal/s3config"
	"github.com/maxnetish/jellybloggo/internal/users"

	_ "github.com/maxnetish/jellybloggo/internal/docs"
)

// @title Jellybloggo API
// @version 1.0
// @description A lightweight web server backend built with Go
// @host localhost:8080
// @BasePath /
// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
// @description Type "Bearer" followed by a space and JWT token.

var db *sql.DB
var userRepo users.UserRepository

func main() {
	godotenv.Load()

	dsn := os.Getenv("DB_PATH")
	if dsn == "" {
		dsn = "./data/jellybloggo.sqlite"
	}

	var err error
	db, err = database.New(dsn)
	if err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}
	defer db.Close()

	userRepo = users.NewUserRepository(db)
	postRepo := posts.NewPostRepository(db)
	s3ConfigRepo := s3config.NewS3ConfigRepository(db)

	encryptionKey := os.Getenv("S3_ENCRYPTION_KEY")
	if encryptionKey == "" {
		encryptionKey = "default-s3-encryption-key-change-me"
	}
	s3ConfigService, err := s3config.NewS3ConfigService(s3ConfigRepo, encryptionKey)
	if err != nil {
		log.Fatalf("Failed to initialize S3 config service: %v", err)
	}
	s3ConfigHandler := s3config.NewS3ConfigHandler(s3ConfigService)

	if adminLogin := os.Getenv("ADMIN_LOGIN"); adminLogin != "" {
		if err := users.BootstrapAdmin(context.Background(), userRepo, adminLogin, os.Getenv("ADMIN_PASSWORD")); err != nil {
			log.Fatalf("Admin bootstrap failed: %v", err)
		}
	}

	jwtSecret := os.Getenv("JWT_SECRET")
	if jwtSecret == "" {
		jwtSecret = "default-secret-change-me"
	}

	tokenExpiry := getDurationEnv("TOKEN_EXPIRY", 15*time.Minute)
	refreshExpiry := getDurationEnv("REFRESH_EXPIRY", 168*time.Hour)

	refreshTokenRepo := auth.NewRefreshTokenRepository(db)
	inviteTokenRepo := auth.NewInviteTokenRepository(db)
	authService := auth.NewAuthService(userRepo, refreshTokenRepo, inviteTokenRepo, auth.AuthConfig{
		JWTSecret:     jwtSecret,
		TokenExpiry:   tokenExpiry,
		RefreshExpiry: refreshExpiry,
	})

	r := chi.NewRouter()

	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.RequestID)

	r.Get("/health", health.Handler)

	r.Mount("/swagger", httpSwagger.WrapHandler)

	r.Mount("/api/auth", auth.NewRouter(authService, userRepo))

	r.Group(func(r chi.Router) {
		r.Use(auth.TransparentRefreshMiddleware(authService))
		r.Mount("/api/users", users.NewRouter(userRepo))
		r.Mount("/api/posts", posts.NewRouter(postRepo, userRepo))
		r.Mount("/api/public/posts", posts.NewPublicRouter(postRepo))
		r.Mount("/api/s3-configs", s3config.NewRouter(s3ConfigHandler))
	})

	log.Println("Server starting on :8080")
	if err := http.ListenAndServe(":8080", r); err != nil {
		log.Fatal(err)
	}
}

func getDurationEnv(key string, defaultVal time.Duration) time.Duration {
	val := os.Getenv(key)
	if val == "" {
		return defaultVal
	}
	d, err := time.ParseDuration(val)
	if err != nil {
		return defaultVal
	}
	return d
}
