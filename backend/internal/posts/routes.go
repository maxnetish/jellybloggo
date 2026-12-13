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
	// Статический /tags регистрируем до /{id}: chi отдаёт приоритет статике,
	// но явный порядок читается лучше.
	r.Get("/tags", h.GetTagCounts)
	r.Get("/{id}", h.GetPost)
	r.Patch("/{id}/visibility", h.UpdatePostVisibility)
	r.Patch("/{id}/status", h.UpdatePostStatus)
	return r
}
