package posts

import (
	"math"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/maxnetish/jellybloggo/internal/pagination"
	"github.com/maxnetish/jellybloggo/internal/validation"
)

// Допустимые поля сортировки для списков публикаций. Админский список
// сортирует по всем полям карточки, публичный — только по осмысленным
// для посетителя (status в публичном списке всегда published).
var (
	adminSortFields  = []string{"created_at", "updated_at", "author", "status", "title"}
	publicSortFields = []string{"created_at", "updated_at", "title"}
)

// listQuery — распарсенные и провалидированные query-параметры списка.
type listQuery struct {
	Search        string
	Tags          []string
	Status        []string
	CreatedAtFrom *time.Time
	CreatedAtTo   *time.Time
	SortBy        string
	SortDir       string
	Page          int
	PerPage       int
}

// parseListQuery парсит общие query-параметры списков публикаций (поиск,
// теги, даты, сортировка, пагинация). allowedSorts — белый список полей
// сортировки; если withStatus true, дополнительно парсит и валидирует
// фильтр статуса (админский список). На ошибке валидации возвращает
// FieldError с описанием offending-параметра; код ошибки формирует вызывающий.
func parseListQuery(q url.Values, allowedSorts []string, withStatus bool) (listQuery, *validation.FieldError) {
	var p listQuery

	search := strings.TrimSpace(q.Get("search"))
	if len(search) > 100 {
		return p, &validation.FieldError{Field: "search", Tag: "max", Message: "search query too long"}
	}
	p.Search = search
	p.Tags = q["tags"]

	if withStatus {
		for _, s := range q["status"] {
			if s != "draft" && s != "published" {
				return p, &validation.FieldError{
					Field: "status", Tag: "oneof", Value: s,
					Message: "status must be draft or published",
				}
			}
		}
		p.Status = q["status"]
	}

	if v := strings.TrimSpace(q.Get("created_at_from")); v != "" {
		t, err := time.Parse("2006-01-02", v)
		if err != nil {
			return p, &validation.FieldError{
				Field: "created_at_from", Tag: "date", Value: v,
				Message: "created_at_from must be YYYY-MM-DD",
			}
		}
		p.CreatedAtFrom = &t
	}

	if v := strings.TrimSpace(q.Get("created_at_to")); v != "" {
		t, err := time.Parse("2006-01-02", v)
		if err != nil {
			return p, &validation.FieldError{
				Field: "created_at_to", Tag: "date", Value: v,
				Message: "created_at_to must be YYYY-MM-DD",
			}
		}
		p.CreatedAtTo = &t
	}

	p.SortBy = q.Get("sort_by")
	if p.SortBy == "" {
		p.SortBy = "created_at"
	}
	if !slices.Contains(allowedSorts, p.SortBy) {
		return p, &validation.FieldError{
			Field: "sort_by", Tag: "oneof", Value: p.SortBy,
			Message: "sort_by must be one of: " + strings.Join(allowedSorts, ", "),
		}
	}

	p.SortDir = q.Get("sort_dir")
	if p.SortDir == "" {
		p.SortDir = "desc"
	}
	if p.SortDir != "asc" && p.SortDir != "desc" {
		return p, &validation.FieldError{
			Field: "sort_dir", Tag: "oneof", Value: p.SortDir,
			Message: "sort_dir must be asc or desc",
		}
	}

	p.Page, _ = strconv.Atoi(q.Get("page"))
	if p.Page < 1 {
		p.Page = 1
	}

	p.PerPage, _ = strconv.Atoi(q.Get("per_page"))
	if p.PerPage < 1 {
		p.PerPage = 10
	}
	if p.PerPage > 100 {
		p.PerPage = 100
	}

	return p, nil
}

// respondFieldValidation отправляет 400 VALIDATION_ERROR с одной field-ошибкой.
func respondFieldValidation(w http.ResponseWriter, fe validation.FieldError) {
	validation.RespondJSON(w, http.StatusBadRequest, validation.ErrorResponse{
		Error:   "Validation failed",
		Code:    validation.CodeValidation,
		Details: []validation.FieldError{fe},
	})
}

// respondPostList форматирует стандартный пагинированный ответ со списком
// публикаций — общий для админского и публичного списков.
func respondPostList(w http.ResponseWriter, posts []*Post, total, page, perPage int, sortBy, sortDir string) {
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
