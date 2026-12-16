package posts

import (
	"time"

	"github.com/maxnetish/jellybloggo/internal/pagination"
)

type Attachment struct {
	// ID — идентификатор вложения: 8–10 alphanumeric символов (например, ID файла в хранилище).
	ID string `json:"id" v8:"required,alphanum,min=8,max=10"`

	// URL — публичная ссылка на файл; обязательна, валидный URL, не более 500 символов.
	URL string `json:"url" v8:"required,url,max=500"`

	// Label — отображаемое название вложения, обязательное, не более 200 символов.
	Label string `json:"label" v8:"required,max=200"`

	// Description — необязательное описание/подпись, не более 1000 символов.
	Description *string `json:"description,omitempty" v8:"omitempty,max=1000"`

	// Size — необязательный размер файла в байтах, положительное число.
	Size *int64 `json:"size,omitempty" v8:"omitempty,min=1"`

	// ContentType — необязательный MIME-тип файла (например, image/png), не более 100 символов.
	ContentType *string `json:"contentType,omitempty" v8:"omitempty,max=100"`
}

type Post struct {
	ID           string
	OwnerID      string
	Author       *string
	Status       string
	Visibility   string
	ThumbnailURL *string
	Slug         string
	Title        string
	Annotation   *string
	Content      string
	ContentType  string
	Tags         []string
	Attachments  []Attachment
	CreatedAt    time.Time
	UpdatedAt    time.Time
}

// CreatePostRequest — тело POST /api/posts. Один и тот же метод создаёт и обновляет
// публикацию: выбор определяется тем, существует ли уже запись с указанным ID.
type CreatePostRequest struct {
	// ID — клиентский идентификатор публикации: 8–10 alphanumeric символов.
	// Обязателен. Если запись с таким ID уже есть, она обновляется, иначе создаётся новая.
	ID string `json:"id" v8:"required,alphanum,min=8,max=10"`

	// Author — подпись автора (отображаемое имя, не ID пользователя), не более 100 символов.
	// Необязательна: отсутствие или null означает, что подпись не задана.
	Author *string `json:"author" v8:"omitempty,max=100"`

	// ThumbnailURL — URL обложки публикации, валидный URL, не более 500 символов.
	// Необязателен. Ключ в запросе — thumbnailUrl, в ответе — thumbnail_url.
	ThumbnailURL *string `json:"thumbnailUrl" v8:"omitempty,url,max=500"`

	// Slug — URL-идентификатор публикации: строчные латинские буквы и цифры,
	// дефисы только между словами (например, my-post-1). Не более 255 символов.
	// Глобально уникален; конфликт возвращает 409 SLUG_EXISTS.
	Slug string `json:"slug" v8:"required,max=255,slug"`

	// Title — заголовок публикации, обязательный, не более 500 символов.
	Title string `json:"title" v8:"required,max=500"`

	// Annotation — краткое описание (анотация), не более 1000 символов.
	// Необязательно; участвует в поиске и отображается в списке публикаций.
	Annotation *string `json:"annotation" v8:"omitempty,max=1000"`

	// Content — тело публикации, обязательное, не более 100000 символов.
	// Интерпретируется согласно ContentType.
	Content string `json:"content" v8:"required,max=100000"`

	// ContentType — формат тела: html или md. Обязателен.
	// При создании без значения используется md. Ключ в запросе — contentType, в ответе — content_type.
	ContentType string `json:"contentType" v8:"required,oneof=html md"`

	// Tags — имена тегов, каждое не более 50 символов. Необязательны.
	// Отсутствующий или пустой список полностью очищает связи публикации с тегами.
	Tags []string `json:"tags" v8:"omitempty,dive,max=50"`

	// Attachments — список вложений. Необязателен; при обновлении полностью заменяет предыдущий список.
	Attachments []Attachment `json:"attachments" v8:"omitempty,dive"`

	// CreatedAt — дата создания в формате RFC3339. Необязательна:
	// отсутствие означает CURRENT_TIMESTAMP (серверное время). Нужна для импорта.
	CreatedAt *time.Time `json:"created_at" v8:"omitempty"`

	// UpdatedAt — дата последнего обновления в формате RFC3339. Необязательна:
	// отсутствие означает CURRENT_TIMESTAMP (серверное время). Нужна для импорта.
	UpdatedAt *time.Time `json:"updated_at" v8:"omitempty"`
}

// PostResponse — полная публикация, возвращаемая POST /api/posts и GET /api/posts/{id}.
// Используется для заполнения формы редактирования (в отличие от PostSummaryResponse,
// здесь есть content, attachments и owner_id).
type PostResponse struct {
	// ID — идентификатор публикации, совпадает с ID из запроса на создание/обновление.
	ID string `json:"id"`

	// OwnerID — ID пользователя-владельца; выставляется сервером из JWT, через API не редактируется.
	OwnerID string `json:"owner_id"`

	// Author — подпись автора (отображаемое имя) или null, если не задана.
	Author *string `json:"author"`

	// Status — статус публикации: draft или published.
	// При создании сервер выставляет draft, при обновлении сохраняет текущее значение.
	Status string `json:"status"`

	// Visibility — видимость: public, registered или private.
	// При создании сервер выставляет private, при обновлении сохраняет текущее значение.
	Visibility string `json:"visibility"`

	// ThumbnailURL — URL обложки или null. Ключ ответа — thumbnail_url (в запросе — thumbnailUrl).
	ThumbnailURL *string `json:"thumbnail_url"`

	// Slug — URL-идентификатор публикации, глобально уникален.
	Slug string `json:"slug"`

	// Title — заголовок публикации.
	Title string `json:"title"`

	// Annotation — краткое описание или null.
	Annotation *string `json:"annotation"`

	// Content — тело публикации в формате ContentType.
	Content string `json:"content"`

	// ContentType — формат тела: html или md. Ключ ответа — content_type (в запросе — contentType).
	ContentType string `json:"content_type"`

	// Tags — имена тегов; пустой массив, если теги не заданы.
	Tags []string `json:"tags"`

	// Attachments — список вложений; пустой массив, если вложений нет.
	Attachments []Attachment `json:"attachments"`

	// CreatedAt — время создания в формате RFC3339, выставляется сервером.
	CreatedAt time.Time `json:"created_at"`

	// UpdatedAt — время последнего обновления в формате RFC3339, выставляется сервером.
	UpdatedAt time.Time `json:"updated_at"`
}

// UpdateVisibilityRequest — тело PATCH /api/posts/{id}/visibility.
// Меняет только видимость публикации; остальные поля не затрагиваются.
type UpdateVisibilityRequest struct {
	// Visibility — новая видимость: public, registered или private. Обязательна.
	Visibility string `json:"visibility" v8:"required,oneof=public registered private"`
}

// UpdateStatusRequest — тело PATCH /api/posts/{id}/status.
// Публикация (published) или снятие с публикации (draft); остальные поля не затрагиваются.
type UpdateStatusRequest struct {
	// Status — новый статус: draft (черновик/снята с публикации) или published. Обязателен.
	Status string `json:"status" v8:"required,oneof=draft published"`
}

type PostListResponse struct {
	Content    []PostSummaryResponse `json:"content"`
	Pagination pagination.Pagination `json:"pagination"`
}

// PostSummaryResponse — краткая карточка публикации для GET /api/posts.
// Намеренно не содержит content, attachments и owner_id —
// для редактирования нужно получать полный PostResponse через GET /api/posts/{id}.
type PostSummaryResponse struct {
	// ID — идентификатор публикации.
	ID string `json:"id"`

	// Author — подпись автора или null.
	Author *string `json:"author"`

	// Title — заголовок публикации.
	Title string `json:"title"`

	// Slug — URL-идентификатор публикации, глобально уникален.
	Slug string `json:"slug"`

	// Annotation — краткое описание, может отсутствовать.
	Annotation *string `json:"annotation,omitempty"`

	// ThumbnailURL — URL обложки, может отсутствовать.
	ThumbnailURL *string `json:"thumbnail_url,omitempty"`

	// Status — статус: draft или published.
	Status string `json:"status"`

	// Visibility — видимость: public, registered или private.
	Visibility string `json:"visibility"`

	// ContentType — формат тела публикации (html или md); по annotation
	// клиент не может понять, как её рендерить, поэтому передается и в краткой карточке.
	ContentType string `json:"content_type"`

	// Tags — имена тегов, могут отсутствовать.
	Tags []string `json:"tags,omitempty"`

	// CreatedAt — время создания в формате RFC3339.
	CreatedAt time.Time `json:"created_at"`

	// UpdatedAt — время последнего обновления в формате RFC3339.
	UpdatedAt time.Time `json:"updated_at"`
}

type ListParams struct {
	Search        string
	Tags          []string
	Status        []string
	CreatedAtFrom *time.Time
	CreatedAtTo   *time.Time
	OwnerID       string
	// Public — режим «открытой части» API: в выборку принудительно попадают
	// только published-публикации, видимость ограничивается предикатом
	// ViewerOwnerID (пустая строка — аноним: только public).
	// Приоритет ниже OwnerID (админский отбор).
	Public        bool
	ViewerOwnerID string
	SortBy        string
	SortDir       string
	Page          int
	PerPage       int
}

// TagCount — агрегированный тег и количество использований для GET /api/posts/tags.
// Теги группируются без учёта регистра («Cool» и «cOOl» — один тег); в поле Tag
// возвращается одно из написаний, выбранное детерминированно (минимальное по алфавиту).
type TagCount struct {
	// Tag — имя тега.
	Tag string `json:"tag"`

	// Count — количество публикаций с этим тегом, видимых текущему пользователю.
	Count int `json:"count"`
}

func PostToResponse(p *Post) PostResponse {
	return PostResponse{
		ID:           p.ID,
		OwnerID:      p.OwnerID,
		Author:       p.Author,
		Status:       p.Status,
		Visibility:   p.Visibility,
		ThumbnailURL: p.ThumbnailURL,
		Slug:         p.Slug,
		Title:        p.Title,
		Annotation:   p.Annotation,
		Content:      p.Content,
		ContentType:  p.ContentType,
		Tags:         p.Tags,
		Attachments:  p.Attachments,
		CreatedAt:    p.CreatedAt,
		UpdatedAt:    p.UpdatedAt,
	}
}

func PostToSummaryResponse(p *Post) PostSummaryResponse {
	return PostSummaryResponse{
		ID:           p.ID,
		Author:       p.Author,
		Title:        p.Title,
		Slug:         p.Slug,
		Annotation:   p.Annotation,
		ThumbnailURL: p.ThumbnailURL,
		Status:       p.Status,
		Visibility:   p.Visibility,
		ContentType:  p.ContentType,
		Tags:         p.Tags,
		CreatedAt:    p.CreatedAt,
		UpdatedAt:    p.UpdatedAt,
	}
}
