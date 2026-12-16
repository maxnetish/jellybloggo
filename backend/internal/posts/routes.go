package posts

import (
	"github.com/go-chi/chi/v5"
	"github.com/maxnetish/jellybloggo/internal/users"
)

func NewRouter(postRepo PostRepository, userRepo users.UserRepository) *chi.Mux {
	r := chi.NewRouter()
	h := NewPostHandler(postRepo, userRepo)
	r.Post("/", h.UpsertPost)
	r.Get("/", h.ListPosts)
	r.Get("/{id}", h.GetPost)
	r.Patch("/{id}/visibility", h.UpdatePostVisibility)
	r.Patch("/{id}/status", h.UpdatePostStatus)
	r.Delete("/{id}", h.DeletePost)
	return r
}

// NewPublicRouter возвращает роутер «открытой части» API: публичный список
// публикаций и агрегация тегов. Эндпоинты не требуют авторизации, но
// монтируются под прозрачным refresh-middleware: если токен валиден,
// хендлеры учитывают его владельца при отборе видимых публикаций.
func NewPublicRouter(postRepo PostRepository) *chi.Mux {
	r := chi.NewRouter()
	h := NewPostHandler(postRepo, nil)
	r.Get("/", h.ListPublicPosts)
	r.Get("/tags", h.GetTagCounts)
	return r
}
