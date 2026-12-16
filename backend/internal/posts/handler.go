package posts

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/maxnetish/jellybloggo/internal/users"
	"github.com/maxnetish/jellybloggo/internal/validation"
)

var (
	ErrSlugExists = errors.New("slug already exists")
)

type PostHandler struct {
	postRepo PostRepository
	userRepo users.UserRepository
}

func NewPostHandler(postRepo PostRepository, userRepo users.UserRepository) *PostHandler {
	return &PostHandler{
		postRepo: postRepo,
		userRepo: userRepo,
	}
}

// UpsertPost creates a new post or updates an existing one.
// @Summary Create or update a post
// @Description Creates a new post or updates an existing one. Author role required. Only post owner can update.
// @Tags posts
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param request body CreatePostRequest true "Post data"
// @Success 201 {object} PostResponse "Post created"
// @Success 200 {object} PostResponse "Post updated"
// @Failure 400 {object} validation.ErrorResponse "Validation failed"
// @Failure 401 {object} validation.ErrorResponse "Not authenticated"
// @Failure 403 {object} validation.ErrorResponse "Forbidden - author role required or not owner"
// @Failure 409 {object} validation.ErrorResponse "Slug already exists"
// @Failure 500 {object} validation.ErrorResponse "Internal server error"
// @Router /api/posts [post]
func (h *PostHandler) UpsertPost(w http.ResponseWriter, r *http.Request) {
	userID, ok := r.Context().Value("userID").(string)
	if !ok || userID == "" {
		validation.RespondJSON(w, http.StatusUnauthorized, validation.ErrorResponse{
			Error: "not authenticated",
			Code:  "NOT_AUTHENTICATED",
		})
		return
	}

	actor, err := h.userRepo.GetByID(r.Context(), userID)
	if err != nil || actor == nil {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden",
			Code:  "FORBIDDEN",
		})
		return
	}

	if !actor.HasRole("author") {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden - author role required",
			Code:  "FORBIDDEN",
		})
		return
	}

	var req CreatePostRequest
	if err := validation.DecodeAndValidate(r, &req); err != nil {
		validation.WriteValidationError(w, err)
		return
	}

	existing, err := h.postRepo.GetByID(r.Context(), req.ID)
	if err != nil {
		validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
			Error: "internal error",
			Code:  "INTERNAL_ERROR",
		})
		return
	}

	ctx := r.Context()

	if existing != nil {
		if existing.OwnerID != userID {
			validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
				Error: "forbidden - not post owner",
				Code:  "FORBIDDEN",
			})
			return
		}

		post := &Post{
			ID:           req.ID,
			OwnerID:      existing.OwnerID,
			Author:       req.Author,
			Status:       existing.Status,
			Visibility:   existing.Visibility,
			ThumbnailURL: req.ThumbnailURL,
			Slug:         req.Slug,
			Title:        req.Title,
			Annotation:   req.Annotation,
			Content:      req.Content,
			ContentType:  req.ContentType,
			Attachments:  req.Attachments,
		}
		if req.CreatedAt != nil {
			post.CreatedAt = *req.CreatedAt
		}
		if req.UpdatedAt != nil {
			post.UpdatedAt = *req.UpdatedAt
		}

		updated, err := h.postRepo.Update(ctx, post)
		if err != nil {
			if strings.Contains(err.Error(), "slug already exists") {
				validation.RespondJSON(w, http.StatusConflict, validation.ErrorResponse{
					Error: "slug already exists",
					Code:  "SLUG_EXISTS",
				})
				return
			}
			validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
				Error: "internal error",
				Code:  "INTERNAL_ERROR",
			})
			return
		}

		if len(req.Tags) > 0 {
			if err := h.postRepo.UpsertTags(ctx, req.Tags); err != nil {
				validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
					Error: "internal error",
					Code:  "INTERNAL_ERROR",
				})
				return
			}
			if err := h.postRepo.SetPostTags(ctx, req.ID, req.Tags); err != nil {
				validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
					Error: "internal error",
					Code:  "INTERNAL_ERROR",
				})
				return
			}
			updated.Tags = req.Tags
		} else {
			updated.Tags = []string{}
		}

		validation.RespondJSON(w, http.StatusOK, PostToResponse(updated))
		return
	}

	post := &Post{
		ID:           req.ID,
		OwnerID:      userID,
		Author:       req.Author,
		Status:       "draft",
		Visibility:   "private",
		ThumbnailURL: req.ThumbnailURL,
		Slug:         req.Slug,
		Title:        req.Title,
		Annotation:   req.Annotation,
		Content:      req.Content,
		ContentType:  req.ContentType,
		Attachments:  req.Attachments,
	}
	if req.CreatedAt != nil {
		post.CreatedAt = *req.CreatedAt
	}
	if req.UpdatedAt != nil {
		post.UpdatedAt = *req.UpdatedAt
	}

	created, err := h.postRepo.Create(ctx, post)
	if err != nil {
		if strings.Contains(err.Error(), "slug already exists") {
			validation.RespondJSON(w, http.StatusConflict, validation.ErrorResponse{
				Error: "slug already exists",
				Code:  "SLUG_EXISTS",
			})
			return
		}
		validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
			Error: "internal error",
			Code:  "INTERNAL_ERROR",
		})
		return
	}

	if len(req.Tags) > 0 {
		if err := h.postRepo.UpsertTags(ctx, req.Tags); err != nil {
			validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
				Error: "internal error",
				Code:  "INTERNAL_ERROR",
			})
			return
		}
		if err := h.postRepo.SetPostTags(ctx, req.ID, req.Tags); err != nil {
			validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
				Error: "internal error",
				Code:  "INTERNAL_ERROR",
			})
			return
		}
		created.Tags = req.Tags
	} else {
		created.Tags = []string{}
	}

	validation.RespondJSON(w, http.StatusCreated, PostToResponse(created))
}

// GetTagCounts returns tags of visible posts aggregated by usage count.
// @Summary Get tag usage counts
// @Description Returns tags of posts grouped by number of usages, case-insensitively
// («Cool» and «cOOl» are one tag). Anonymous users see counts over published public posts;
// authenticated users additionally see counts over their own registered and private posts.
// Sorted by count descending, then by tag name ascending.
// @Tags public
// @Produce json
// @Param limit query int false "Maximum number of tags to return" default(100)
// @Success 200 {array} TagCount "Tag usage counts"
// @Failure 500 {object} validation.ErrorResponse "Internal server error"
// @Router /api/public/posts/tags [get]
func (h *PostHandler) GetTagCounts(w http.ResponseWriter, r *http.Request) {
	// Прозрачный middleware ставит userID в контекст только при валидном токене;
	// для анонима значение отсутствует — это нормальный сценарий, не ошибка.
	userID, _ := r.Context().Value("userID").(string)

	limit := 100
	if v := r.URL.Query().Get("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			limit = n
		}
	}

	counts, err := h.postRepo.TagCounts(r.Context(), userID, limit)
	if err != nil {
		validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
			Error: "internal error",
			Code:  "INTERNAL_ERROR",
		})
		return
	}

	validation.RespondJSON(w, http.StatusOK, counts)
}

// ListPosts returns a paginated, filterable list of posts.
// @Summary List all posts (admin) or own posts (author)
// @Description Returns paginated list of posts. Admin sees all posts, author sees only own posts.
// @Tags posts
// @Security BearerAuth
// @Produce json
// @Param search query string false "Search by title, annotation or content (partial, case-insensitive)"
// @Param tags query []string false "Filter by tags (match any)" collectionFormat(multi)
// @Param status query []string false "Filter by status: draft, published" collectionFormat(multi)
// @Param created_at_from query string false "Filter by created_at from (date, YYYY-MM-DD)"
// @Param created_at_to query string false "Filter by created_at to (date, YYYY-MM-DD, inclusive)"
// @Param sort_by query string false "Sort field: created_at, updated_at, author, status, title"
// @Param sort_dir query string false "Sort direction: asc, desc"
// @Param page query int false "Page number"
// @Param per_page query int false "Items per page"
// @Success 200 {object} PostListResponse "Paginated list of posts"
// @Failure 400 {object} validation.ErrorResponse "Validation failed"
// @Failure 401 {object} validation.ErrorResponse "Not authenticated"
// @Failure 403 {object} validation.ErrorResponse "Forbidden"
// @Failure 500 {object} validation.ErrorResponse "Internal server error"
// @Router /api/posts [get]
func (h *PostHandler) ListPosts(w http.ResponseWriter, r *http.Request) {
	userID, ok := r.Context().Value("userID").(string)
	if !ok || userID == "" {
		validation.RespondJSON(w, http.StatusUnauthorized, validation.ErrorResponse{
			Error: "not authenticated",
			Code:  "NOT_AUTHENTICATED",
		})
		return
	}

	actor, err := h.userRepo.GetByID(r.Context(), userID)
	if err != nil || actor == nil {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden",
			Code:  "FORBIDDEN",
		})
		return
	}

	var ownerID string
	if actor.HasRole("admin") {
		ownerID = ""
	} else if actor.HasRole("author") {
		ownerID = userID
	} else {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden - author or admin role required",
			Code:  "FORBIDDEN",
		})
		return
	}

	q := r.URL.Query()

	parsed, fe := parseListQuery(q, adminSortFields, true)
	if fe != nil {
		respondFieldValidation(w, *fe)
		return
	}

	params := ListParams{
		Search:        parsed.Search,
		Tags:          parsed.Tags,
		Status:        parsed.Status,
		CreatedAtFrom: parsed.CreatedAtFrom,
		CreatedAtTo:   parsed.CreatedAtTo,
		OwnerID:       ownerID,
		SortBy:        parsed.SortBy,
		SortDir:       parsed.SortDir,
		Page:          parsed.Page,
		PerPage:       parsed.PerPage,
	}

	posts, total, err := h.postRepo.List(r.Context(), params)
	if err != nil {
		validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
			Error: "internal error",
			Code:  "INTERNAL_ERROR",
		})
		return
	}

	respondPostList(w, posts, total, parsed.Page, parsed.PerPage, parsed.SortBy, parsed.SortDir)
}

// ListPublicPosts returns a paginated list of posts for the public section.
// @Summary List public posts
// @Description Returns paginated list of posts visible to the viewer. Anonymous users see
// only published public posts; authenticated users additionally see their own published
// registered and private posts. Drafts are never included. Tag filtering is case-insensitive.
// @Tags public
// @Produce json
// @Param search query string false "Search by title, annotation or content (partial, case-insensitive)"
// @Param tags query []string false "Filter by tags, case-insensitive (match any)" collectionFormat(multi)
// @Param created_at_from query string false "Filter by created_at from (date, YYYY-MM-DD)"
// @Param created_at_to query string false "Filter by created_at to (date, YYYY-MM-DD, inclusive)"
// @Param sort_by query string false "Sort field: created_at, updated_at, title"
// @Param sort_dir query string false "Sort direction: asc, desc"
// @Param page query int false "Page number"
// @Param per_page query int false "Items per page"
// @Success 200 {object} PostListResponse "Paginated list of posts"
// @Failure 400 {object} validation.ErrorResponse "Validation failed"
// @Failure 500 {object} validation.ErrorResponse "Internal server error"
// @Router /api/public/posts [get]
func (h *PostHandler) ListPublicPosts(w http.ResponseWriter, r *http.Request) {
	// Прозрачный middleware ставит userID в контекст только при валидном токене;
	// для анонима значение отсутствует — это нормальный сценарий, не ошибка.
	userID, _ := r.Context().Value("userID").(string)

	q := r.URL.Query()

	parsed, fe := parseListQuery(q, publicSortFields, false)
	if fe != nil {
		respondFieldValidation(w, *fe)
		return
	}

	params := ListParams{
		Search:        parsed.Search,
		Tags:          parsed.Tags,
		CreatedAtFrom: parsed.CreatedAtFrom,
		CreatedAtTo:   parsed.CreatedAtTo,
		Public:        true,
		ViewerOwnerID: userID,
		SortBy:        parsed.SortBy,
		SortDir:       parsed.SortDir,
		Page:          parsed.Page,
		PerPage:       parsed.PerPage,
	}

	posts, total, err := h.postRepo.List(r.Context(), params)
	if err != nil {
		validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
			Error: "internal error",
			Code:  "INTERNAL_ERROR",
		})
		return
	}

	respondPostList(w, posts, total, parsed.Page, parsed.PerPage, parsed.SortBy, parsed.SortDir)
}

// UpdatePostStatus publishes or unpublishes a post.
// @Summary Change post status (publish/unpublish)
// @Description Sets the post status to published or draft. Admin can change any post, author can change only own posts.
// @Tags posts
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param id path string true "Post ID"
// @Param request body UpdateStatusRequest true "New status"
// @Success 200 {object} PostResponse "Updated post"
// @Failure 400 {object} validation.ErrorResponse "Validation failed"
// @Failure 401 {object} validation.ErrorResponse "Not authenticated"
// @Failure 403 {object} validation.ErrorResponse "Forbidden - author role required or not owner"
// @Failure 404 {object} validation.ErrorResponse "Not found"
// @Failure 500 {object} validation.ErrorResponse "Internal server error"
// @Router /api/posts/{id}/status [patch]
func (h *PostHandler) UpdatePostStatus(w http.ResponseWriter, r *http.Request) {
	userID, ok := r.Context().Value("userID").(string)
	if !ok || userID == "" {
		validation.RespondJSON(w, http.StatusUnauthorized, validation.ErrorResponse{
			Error: "not authenticated",
			Code:  "NOT_AUTHENTICATED",
		})
		return
	}

	actor, err := h.userRepo.GetByID(r.Context(), userID)
	if err != nil || actor == nil {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden",
			Code:  "FORBIDDEN",
		})
		return
	}

	if !actor.HasRole("admin") && !actor.HasRole("author") {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden - author or admin role required",
			Code:  "FORBIDDEN",
		})
		return
	}

	var req UpdateStatusRequest
	if err := validation.DecodeAndValidate(r, &req); err != nil {
		validation.WriteValidationError(w, err)
		return
	}

	postID := chi.URLParam(r, "id")

	post, err := h.postRepo.GetByID(r.Context(), postID)
	if err != nil {
		validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
			Error: "internal error",
			Code:  "INTERNAL_ERROR",
		})
		return
	}

	if post == nil {
		validation.RespondJSON(w, http.StatusNotFound, validation.ErrorResponse{
			Error: "not found",
			Code:  "NOT_FOUND",
		})
		return
	}

	if !actor.HasRole("admin") && post.OwnerID != userID {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden - not post owner",
			Code:  "FORBIDDEN",
		})
		return
	}

	updated, err := h.postRepo.UpdateStatus(r.Context(), postID, req.Status)
	if err != nil {
		validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
			Error: "internal error",
			Code:  "INTERNAL_ERROR",
		})
		return
	}

	validation.RespondJSON(w, http.StatusOK, PostToResponse(updated))
}

// DeletePost permanently deletes a post. Admin only.
// @Summary Delete a post
// @Description Permanently deletes a post. Requires admin role. This action cannot be undone.
// @Tags posts
// @Security BearerAuth
// @Param id path string true "Post ID"
// @Success 204 "Post deleted"
// @Failure 401 {object} validation.ErrorResponse "Not authenticated"
// @Failure 403 {object} validation.ErrorResponse "Forbidden - admin role required"
// @Failure 404 {object} validation.ErrorResponse "Not found"
// @Failure 500 {object} validation.ErrorResponse "Internal server error"
// @Router /api/posts/{id} [delete]
func (h *PostHandler) DeletePost(w http.ResponseWriter, r *http.Request) {
	userID, ok := r.Context().Value("userID").(string)
	if !ok || userID == "" {
		validation.RespondJSON(w, http.StatusUnauthorized, validation.ErrorResponse{
			Error: "not authenticated",
			Code:  "NOT_AUTHENTICATED",
		})
		return
	}

	actor, err := h.userRepo.GetByID(r.Context(), userID)
	if err != nil || actor == nil {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden",
			Code:  "FORBIDDEN",
		})
		return
	}

	// Удаление безвозвратно, поэтому право есть только у админа —
	// в отличие от PATCH-хендлеров, владельца здесь недостаточно.
	if !actor.HasRole("admin") {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden - admin role required",
			Code:  "FORBIDDEN",
		})
		return
	}

	postID := chi.URLParam(r, "id")

	if err := h.postRepo.Delete(r.Context(), postID); err != nil {
		if errors.Is(err, ErrPostNotFound) {
			validation.RespondJSON(w, http.StatusNotFound, validation.ErrorResponse{
				Error: "not found",
				Code:  "NOT_FOUND",
			})
			return
		}
		validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
			Error: "internal error",
			Code:  "INTERNAL_ERROR",
		})
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

// UpdatePostVisibility changes the visibility of an existing post.
// @Summary Change post visibility
// @Description Changes who can see the post once it is published. Admin can change any post, author can change only own posts.
// @Tags posts
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param id path string true "Post ID"
// @Param request body UpdateVisibilityRequest true "New visibility"
// @Success 200 {object} PostResponse "Updated post"
// @Failure 400 {object} validation.ErrorResponse "Validation failed"
// @Failure 401 {object} validation.ErrorResponse "Not authenticated"
// @Failure 403 {object} validation.ErrorResponse "Forbidden - author role required or not owner"
// @Failure 404 {object} validation.ErrorResponse "Not found"
// @Failure 500 {object} validation.ErrorResponse "Internal server error"
// @Router /api/posts/{id}/visibility [patch]
func (h *PostHandler) UpdatePostVisibility(w http.ResponseWriter, r *http.Request) {
	userID, ok := r.Context().Value("userID").(string)
	if !ok || userID == "" {
		validation.RespondJSON(w, http.StatusUnauthorized, validation.ErrorResponse{
			Error: "not authenticated",
			Code:  "NOT_AUTHENTICATED",
		})
		return
	}

	actor, err := h.userRepo.GetByID(r.Context(), userID)
	if err != nil || actor == nil {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden",
			Code:  "FORBIDDEN",
		})
		return
	}

	if !actor.HasRole("admin") && !actor.HasRole("author") {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden - author or admin role required",
			Code:  "FORBIDDEN",
		})
		return
	}

	var req UpdateVisibilityRequest
	if err := validation.DecodeAndValidate(r, &req); err != nil {
		validation.WriteValidationError(w, err)
		return
	}

	postID := chi.URLParam(r, "id")

	post, err := h.postRepo.GetByID(r.Context(), postID)
	if err != nil {
		validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
			Error: "internal error",
			Code:  "INTERNAL_ERROR",
		})
		return
	}

	if post == nil {
		validation.RespondJSON(w, http.StatusNotFound, validation.ErrorResponse{
			Error: "not found",
			Code:  "NOT_FOUND",
		})
		return
	}

	if !actor.HasRole("admin") && post.OwnerID != userID {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden - not post owner",
			Code:  "FORBIDDEN",
		})
		return
	}

	updated, err := h.postRepo.UpdateVisibility(r.Context(), postID, req.Visibility)
	if err != nil {
		validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
			Error: "internal error",
			Code:  "INTERNAL_ERROR",
		})
		return
	}

	validation.RespondJSON(w, http.StatusOK, PostToResponse(updated))
}

// GetPost returns a single post by ID.
// @Summary Get a post by ID
// @Description Returns full post data. Admin can get any post, author can get only own posts.
// @Tags posts
// @Security BearerAuth
// @Produce json
// @Param id path string true "Post ID"
// @Success 200 {object} PostResponse "Post data"
// @Failure 401 {object} validation.ErrorResponse "Not authenticated"
// @Failure 403 {object} validation.ErrorResponse "Forbidden"
// @Failure 404 {object} validation.ErrorResponse "Not found"
// @Failure 500 {object} validation.ErrorResponse "Internal server error"
// @Router /api/posts/{id} [get]
func (h *PostHandler) GetPost(w http.ResponseWriter, r *http.Request) {
	userID, ok := r.Context().Value("userID").(string)
	if !ok || userID == "" {
		validation.RespondJSON(w, http.StatusUnauthorized, validation.ErrorResponse{
			Error: "not authenticated",
			Code:  "NOT_AUTHENTICATED",
		})
		return
	}

	actor, err := h.userRepo.GetByID(r.Context(), userID)
	if err != nil || actor == nil {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden",
			Code:  "FORBIDDEN",
		})
		return
	}

	if !actor.HasRole("admin") && !actor.HasRole("author") {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden - author or admin role required",
			Code:  "FORBIDDEN",
		})
		return
	}

	postID := chi.URLParam(r, "id")
	if postID == "" {
		validation.RespondJSON(w, http.StatusNotFound, validation.ErrorResponse{
			Error: "not found",
			Code:  "NOT_FOUND",
		})
		return
	}

	post, err := h.postRepo.GetByID(r.Context(), postID)
	if err != nil {
		validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
			Error: "internal error",
			Code:  "INTERNAL_ERROR",
		})
		return
	}

	if post == nil {
		validation.RespondJSON(w, http.StatusNotFound, validation.ErrorResponse{
			Error: "not found",
			Code:  "NOT_FOUND",
		})
		return
	}

	if !actor.HasRole("admin") && post.OwnerID != userID {
		validation.RespondJSON(w, http.StatusForbidden, validation.ErrorResponse{
			Error: "forbidden - not post owner",
			Code:  "FORBIDDEN",
		})
		return
	}

	validation.RespondJSON(w, http.StatusOK, PostToResponse(post))
}
