package posts

import (
	"errors"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/maxnetish/jellybloggo/internal/pagination"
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
// @Tags posts
// @Produce json
// @Param limit query int false "Maximum number of tags to return" default(100)
// @Success 200 {array} TagCount "Tag usage counts"
// @Failure 500 {object} validation.ErrorResponse "Internal server error"
// @Router /api/posts/tags [get]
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

	search := strings.TrimSpace(q.Get("search"))
	if len(search) > 100 {
		validation.RespondJSON(w, http.StatusBadRequest, validation.ErrorResponse{
			Error: "Validation failed",
			Code:  "VALIDATION_ERROR",
			Details: []validation.FieldError{
				{Field: "search", Tag: "max", Message: "search query too long"},
			},
		})
		return
	}

	statusValues := q["status"]
	for _, s := range statusValues {
		if s != "draft" && s != "published" {
			validation.RespondJSON(w, http.StatusBadRequest, validation.ErrorResponse{
				Error: "Validation failed",
				Code:  "VALIDATION_ERROR",
				Details: []validation.FieldError{
					{Field: "status", Tag: "oneof", Value: s, Message: "status must be draft or published"},
				},
			})
			return
		}
	}

	var createdAtFrom *time.Time
	if v := strings.TrimSpace(q.Get("created_at_from")); v != "" {
		t, err := time.Parse("2006-01-02", v)
		if err != nil {
			validation.RespondJSON(w, http.StatusBadRequest, validation.ErrorResponse{
				Error: "Validation failed",
				Code:  "VALIDATION_ERROR",
				Details: []validation.FieldError{
					{Field: "created_at_from", Tag: "date", Value: v, Message: "created_at_from must be YYYY-MM-DD"},
				},
			})
			return
		}
		createdAtFrom = &t
	}

	var createdAtTo *time.Time
	if v := strings.TrimSpace(q.Get("created_at_to")); v != "" {
		t, err := time.Parse("2006-01-02", v)
		if err != nil {
			validation.RespondJSON(w, http.StatusBadRequest, validation.ErrorResponse{
				Error: "Validation failed",
				Code:  "VALIDATION_ERROR",
				Details: []validation.FieldError{
					{Field: "created_at_to", Tag: "date", Value: v, Message: "created_at_to must be YYYY-MM-DD"},
				},
			})
			return
		}
		createdAtTo = &t
	}

	sortBy := q.Get("sort_by")
	if sortBy == "" {
		sortBy = "created_at"
	}
	switch sortBy {
	case "created_at", "updated_at", "author", "status", "title":
	default:
		validation.RespondJSON(w, http.StatusBadRequest, validation.ErrorResponse{
			Error: "Validation failed",
			Code:  "VALIDATION_ERROR",
			Details: []validation.FieldError{
				{Field: "sort_by", Tag: "oneof", Value: sortBy, Message: "sort_by must be one of: created_at, updated_at, author, status, title"},
			},
		})
		return
	}

	sortDir := q.Get("sort_dir")
	if sortDir == "" {
		sortDir = "desc"
	}
	if sortDir != "asc" && sortDir != "desc" {
		validation.RespondJSON(w, http.StatusBadRequest, validation.ErrorResponse{
			Error: "Validation failed",
			Code:  "VALIDATION_ERROR",
			Details: []validation.FieldError{
				{Field: "sort_dir", Tag: "oneof", Value: sortDir, Message: "sort_dir must be asc or desc"},
			},
		})
		return
	}

	page, _ := strconv.Atoi(q.Get("page"))
	if page < 1 {
		page = 1
	}

	perPage, _ := strconv.Atoi(q.Get("per_page"))
	if perPage < 1 {
		perPage = 10
	}
	if perPage > 100 {
		perPage = 100
	}

	params := ListParams{
		Search:        search,
		Tags:          q["tags"],
		Status:        statusValues,
		CreatedAtFrom: createdAtFrom,
		CreatedAtTo:   createdAtTo,
		OwnerID:       ownerID,
		SortBy:        sortBy,
		SortDir:       sortDir,
		Page:          page,
		PerPage:       perPage,
	}

	posts, total, err := h.postRepo.List(r.Context(), params)
	if err != nil {
		validation.RespondJSON(w, http.StatusInternalServerError, validation.ErrorResponse{
			Error: "internal error",
			Code:  "INTERNAL_ERROR",
		})
		return
	}

	totalPages := int(math.Ceil(float64(total) / float64(perPage)))

	content := make([]PostSummaryResponse, len(posts))
	for i, p := range posts {
		content[i] = PostToSummaryResponse(p)
	}

	validation.RespondJSON(w, http.StatusOK, pagination.Response[PostSummaryResponse]{
		Content: content,
		Pagination: pagination.Pagination{
			Page:       page,
			PerPage:    perPage,
			Total:      total,
			TotalPages: totalPages,
			SortBy:     sortBy,
			SortDir:    sortDir,
		},
	})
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
