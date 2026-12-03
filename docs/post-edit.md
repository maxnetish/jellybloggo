# UI/Backend: Добавление/редактирование публикации

Статус: **реализовано**.

Что сделано: описания полей добавлены в `backend/internal/posts/model.go` и перегенерирован Swagger (`just swag`); добавлены DTO/мапперы и `PostsService`, сигнальная форма с индикатором состояния, страница `posts-edit-page`, роут `admin/posts/edit` и тесты формы/компонента. Сборка фронтенда и тесты (frontend + backend) проходят.

Чтобы новые spec-файлы (импортирующие файловое хранилище через `SelectFileFromStoreModal`) не ломали существующий `s3-bucket-browser.store.spec.ts`, S3-клиент в сторе создаётся через инжектируемый `S3_CLIENT_FACTORY` (`common/filestorage/s3-client.ts`) вместо прямого вызова `createS3Client`. Спек подменяет фабрику через DI, module-level `vi.mock('@bradenmacdonald/s3-lite-client')` удалён. Конфигурация тестов (`angular.json`) не менялась.

Роут админки: `admin/posts/edit?id=...`. Если `id` есть — редактирование существующей публикации, если нет — создание новой. После перехода страница загружает данные (для редактирования) и заполняет сигнальную форму; для новой публикации форма заполняется значениями по умолчанию. В форме — индикатор состояния, как в профиле, поля публикации и кнопка **Save**.

## Принятые решения

- `attachments` в UI **не показываем**, но при редактировании обязательно загружаем из GET и передаём в POST без изменений (иначе `UPDATE` очистит вложения).
- `status` и `visibility` показываем **read-only** (бейджи). В POST они не участвуют: при создании бэк сам выставляет `draft`/`private`, при обновлении сохраняет текущие значения.
- `thumbnailUrl`: textarea (`tuiTextarea`, URL может быть длинным) + кнопка выбора файла из хранилища (`SelectFileFromStoreModal`, как аватар в профиле).
- `title`: textarea (`tuiTextarea`), а не однострочное поле.
- `author`: для новой публикации начальное значение — `full_name?.trim() || login` текущего пользователя; при редактировании — строго из публикации, `null` отображается пустым полем (дефолт пользователя не подставляется).

---

## 1. Что уже есть на бэке

`POST /api/posts` — **upsert по `id` из тела запроса** (`backend/internal/posts/handler.go:33-209`):

- если запись с таким `id` уже есть → `UPDATE`, ответ `200`; сохраняются только редактируемые поля, `owner_id`, `status`, `visibility` берутся из существующей строки;
- если записи нет → `CREATE`, ответ `201`, сервер выставляет `status="draft"`, `visibility="private"`.

Доступные эндпоинты (`backend/internal/posts/routes.go`, смонтированы в `cmd/server/main.go`):

| Метод | Путь | Назначение |
|---|---|---|
| `POST` | `/api/posts` | Создание/обновление публикации |
| `GET` | `/api/posts` | Список (краткие карточки) — для будущего списка публикаций |
| `GET` | `/api/posts/{id}` | Полная публикация — **используется для префилла формы** |

`GET /api/posts/{id}` возвращает полный `PostResponse` (включая `content`, `slug`, `attachments`); список возвращает только `PostSummaryResponse` без `content`/`content_type`/`attachments`/`slug` — для редактирования нужен именно GET по id. Требуется роль `author` или `admin`; автор видит только свои записи.

Редактируемые поля (`backend/internal/posts/model.go:36-47` — `CreatePostRequest`):

| Поле | JSON в запросе | Валидация (тег `v8`) | Назначение |
|---|---|---|---|
| `ID` | `id` | `required,alphanum,min=8,max=10` | Клиентский идентификатор, ключ upsert; сервер его не генерирует |
| `Author` | `author` | `omitempty,max=100` | Подпись автора (не `owner_id`) |
| `ThumbnailURL` | `thumbnailUrl` | `omitempty,url,max=500` | URL обложки |
| `Slug` | `slug` | `required,max=255,slug` | URL-слаб,regex `^[a-z0-9]+(?:-[a-z0-9]+)*$`, глобально UNIQUE, конфликт → 409 `SLUG_EXISTS` |
| `Title` | `title` | `required,max=500` | Заголовок |
| `Annotation` | `annotation` | `omitempty,max=1000` | Краткое описание |
| `Content` | `content` | `required,max=100000` | Тело публикации |
| `ContentType` | `contentType` | `required,oneof=html md` | Формат рендера контента |
| `Tags` | `tags` | `omitempty,dive,max=50` | Теги; пустой/отсутствующий массив очищает связи |
| `Attachments` | `attachments` | `omitempty,dive` | Вложения; `UPDATE` всегда перезаписывает эту колонку |

`Attachment` (`model.go:9-16`): `id` (alphanum 8–10), `url` (url, ≤500), `label` (≤200), `description?` (≤1000), `size?` (int64, ≥1), `contentType?` (≤100) — JSON-ключи camelCase.

Серверные поля (`PostResponse`, `model.go:49-65`): `id`, `owner_id`, `author`, `status`, `visibility`, `thumbnail_url`, `slug`, `title`, `annotation`, `content`, `content_type`, `tags`, `attachments`, `created_at`, `updated_at`.

**Расхождение имён:** запрос использует `thumbnailUrl` / `contentType`, ответ — `thumbnail_url` / `content_type`. Нужен явный маппер.

**Права:** POST требует роль `author`; обновление — только владелец (`admin` может читать любые посты, но не обновлять чужие). Guard на роут должен пропускать `admin` и `author`.

---

## 2. Бэк: описания полей

Сейчас в `backend/internal/posts/model.go` нет комментариев к полям, и в сгенерированном Swagger (`internal/docs/swagger.yaml:164-190`) definition'ы постов содержат только `type` без описаний и ограничений. Проект намеренно использует тег `v8` вместо `validate`, чтобы swaggo не генерировал клиентские ограничения; поэтому описывать поля надо **в комментариях Go**.

План:

1. Добавить doc-комментарии к полям `CreatePostRequest`, `Attachment`, `PostResponse`, `PostSummaryResponse` в `backend/internal/posts/model.go`: назначение, лимиты, допустимые значения, пометка, что `status`/`visibility` controlled by server, пояснение про camelCase в запросе vs snake_case в ответе.
2. Перегенерировать документацию: `cd backend && just swag` → обновятся `internal/docs/docs.go`, `swagger.json`, `swagger.yaml`.
3. Логику хендлеров, валидацию и теги `v8` не менять.

---

## 3. Фронт: DTO и сервис

В frontend сейчас **нет** моделей, сервиса или вызовов `/posts`. Добавить по образцу `common/filestorage/model/*` и `common/filestorage/s3config.service.ts`:

```
frontend/src/common/posts/model/create-post-request.ts    // camelCase: id, author?, thumbnailUrl?, slug, title, annotation?, content, contentType, tags, attachments
frontend/src/common/posts/model/post-response.ts          // snake_case + маппер в модель формы
frontend/src/common/posts/model/attachment.ts
frontend/src/common/posts/model/post-content-type.ts      // type PostContentType = 'md' | 'html'
frontend/src/common/posts/posts.service.ts                // getById({id}), upsert({request}), опц. list({request})
```

`PostsService`: `@Injectable({providedIn:'root'})`, `inject(HttpClient)`, базовый URL — `environment.apiUrl + '/posts'` (`/api`).

Правила маппинга:

- при загрузке `null → ''` для строковых необязательных полей;
- при отправке `'' → undefined` для `author`, `thumbnailUrl`, `annotation` — иначе указатель не nil, и `url`-валидатор упадёт на пустой строке;
- `thumbnail_url → thumbnailUrl`, `content_type → contentType`;
- `tags` и `attachments` отправлять всегда (пустые массивы тоже) — это предотвращает непреднамеренную очистку/потерю данных;
- `status`/`visibility`/`owner_id`/`created_at`/`updated_at` — только в модели отображения, в `CreatePostRequest` не попадают.

---

## 4. Роут, страница и сценарий

1. `frontend/src/pages/admin/admin-root-page/admin-routes.ts`:
   ```ts
   {
     path: 'posts/edit',
     loadComponent: () =>
       import('../posts-edit-page/posts-edit-page.component').then(m => m.PostsEditPageComponent),
     canActivate: [authGuard({ role: [Role.admin, Role.author] })],
   }
   ```
   (бэк требует роль `author` для POST — guard только с `admin` был бы ошибкой).
2. `frontend/src/pages/admin/posts-edit-page/` — тонкая обёртка, как `my-profile-page`: `<app-post-edit />`.
3. `frontend/src/common/posts/widgets/post-edit/` — `post-edit.form.ts` (сигнальная форма), `post-edit.component.ts/.html/.scss/.spec.ts`.
4. В `admin-header.component.html` можно добавить ссылку на публикации (по желанию; роут пока прямой).
5. Загрузка: `ActivatedRoute.snapshot.queryParamMap.get('id')`:
   - `id` есть → `GET /api/posts/{id}` → `applyDtoToForm` (`form().reset(...)`, форма pristine);
   - `id` нет → дефолтная модель + ID из `customAlphabet('A-Za-z0-9', 10)` + `author` из `full_name?.trim() || login` текущего пользователя; индикатор показывает «не сохранено» (`isNew || form().dirty()`), т.к. после `reset()` форма была бы pristine.
6. Сохранение: `<button appearance="primary" size="m" tuiButton type="submit" [disabled]="form().submitting()">`; обработчик через `submit(this.form, async () => ...)`, `firstValueFrom(postsService.upsert(...))`; после успеха `form().reset()`; ошибка → `TuiNotificationService.open(message, {appearance:'negative', label:...})`; `409 SLUG_EXISTS` — отдельное читаемое сообщение; при необходимости `details` раскладываются по полям.
7. Формообразующий каркас — как в `profile-edit`: `tuiPlatform="web"`, `tuiCardLarge`, `tuiForm="l"`, `TuiHeader`/`TuiTitle`/`TuiAccessories`, `FormRoot`, `FormField`, `TuiError`, `TuiLabel`.

Индикатор состояния (`profile-edit.component.ts:68-74`):

```ts
protected readonly formStatusIcon = computed(() =>
  this.form().dirty() ? '@tui.pen-line' : '@tui.cloud-check',
);
protected readonly formStatusAppearance = computed(() =>
  this.form().dirty() ? 'warning' : 'info',
);
```

```html
<aside tuiAccessories>
  <div [tuiAppearance]="formStatusAppearance()" [tuiAvatar]="formStatusIcon()" size="s"></div>
</aside>
```

---

## 5. Таблица: атрибут / элемент / поведение

| Атрибут | Элемент | Поведение для полей |
|---|---|---|
| `id` | Скрытое поле модели (не рендерится) | Создание: генерируется `customAlphabet('A-Za-z0-9', 10)`; редактирование: из `GET /api/posts/{id}`. Обязателен в POST — наличие в БД определяет create/update |
| `author` | `tui-textfield` → `<label tuiLabel>` + `<input tuiInput [formField]="form.author">` | Для новой публикации начальное значение — `full_name?.trim() \|\| login` текущего пользователя; при редактировании — строго из поста, `null → ''`. Необязательное, ≤100 симв.; `'' → undefined` при отправке. Это подпись автора, не `owner_id` |
| `thumbnailUrl` | `tui-textfield` + `<textarea tuiTextarea [minRows]="1" [maxRows]="3" [formField]="form.thumbnailUrl">` + `<button tuiIconButton>` → `SelectFileFromStoreModal` | **Textarea**, т.к. URL может быть длинным. Необязательное, валидация URL, ≤500 симв. Кнопка подставляет URL из файлового хранилища (как аватар в профиле). Пустое значение отправляется как `undefined`; в ответе поле называется `thumbnail_url` |
| `slug` | `<input tuiInput [formField]="form.slug">` + `tui-error` | Обязательное, ≤255 симв., клиентский валидатор по regex бэка `^[a-z0-9]+(?:-[a-z0-9]+)*$`. Глобально уникален; `409 SLUG_EXISTS` показывается тостом/ошибкой поля |
| `title` | `tui-textfield` → `<textarea tuiTextarea [minRows]="1" [maxRows]="3" [formField]="form.title">` + `tui-error` | **Textarea**, а не однострочное поле. Обязательное, ≤500 симв., `notBlank`. При редактировании подставляется из GET |
| `annotation` | `tui-textfield` → `<textarea tuiTextarea [formField]="form.annotation">` + `tui-error` | Необязательное, ≤1000 симв. `null → ''` при загрузке, `'' → undefined` при отправке |
| `content` | `tui-textfield` → `<textarea tuiTextarea [minRows] [maxRows] [formField]="form.content">` + `tui-error` | Обязательное, ≤100 000 симв., `notBlank`. Тело публикации; при редактировании подставляется из GET |
| `contentType` | `<input tuiSelect [formField]="form.contentType">` + `<tui-data-list-wrapper *tuiDropdown [items]="['md','html']">` + `tuiChevron` | Обязательное, `md` по умолчанию для новой записи; из ответа берётся `content_type`; в запрос уходит как `contentType`. Допустимо только `html`/`md` |
| `tags` | `<tui-textfield multi>` + `<input tuiInputChip [formField]="form.tags" [separator]="','" [unique]="true">` + `<tui-input-chip *tuiItem>` | Массив строк, каждый ≤50 симв. Подставляется из GET; **всегда отправляется в POST**, пустой массив означает очистку тегов |
| `attachments` | Не рендерится, хранится в модели формы | При редактировании загружается из GET и **без изменений передаётся в POST** — иначе `UPDATE` очистит вложения. Для новой публикации — `[]` |
| `status` | `tui-badge` / `tuiStatus` (read-only) | Из `GET /api/posts/{id}`; для новой публикации отображается ожидаемое `draft`. В запрос **не входит** |
| `visibility` | `tui-badge` / `tuiStatus` (read-only) | Из `GET /api/posts/{id}`; для новой — ожидаемое `private`. В запрос **не входит** |
| `owner_id`, `created_at`, `updated_at` | Текст/`tuiHint` в шапке формы (опционально) | Только для чтения из ответа GET, в POST не отправляются |
| Индикатор состояния | `<div [tuiAppearance]="formStatusAppearance()" [tuiAvatar]="formStatusIcon()" size="s">` в `<aside tuiAccessories>` | `@tui.pen-line` + `warning` при изменениях, `@tui.cloud-check` + `info` после сохранения. Для новой записи начальное состояние — «не сохранено» до первого успешного Save |
| Save | `<button appearance="primary" size="m" tuiButton type="submit" [disabled]="form().submitting()">` | `submit(form, ...)` → `postsService.upsert()`; после успеха `form().reset()` (индикатор → «сохранено»); при ошибке — тост `TuiNotificationService`, 409 `SLUG_EXISTS` — отдельным сообщением |

Общее для всех редактируемых полей: форма — `<form tuiCardLarge tuiForm="l" [formRoot]="form">`, каждый контрол подключён через `FormField`/`[formField]`, после поля — `<tui-error [formField]="..." />`.

Импорты: `TuiInput`, `TuiTextfield`, `TuiError`, `TuiLabel`, `TuiAvatar`, `TuiAppearance`, `TuiButton` (`@taiga-ui/core`); `TuiTextarea`, `TuiSelect`, `TuiInputChip`, `TuiChevron`, `TuiDataListWrapper`, `TuiBadge` (`@taiga-ui/kit`); `TuiCardLarge`, `TuiForm`, `TuiHeader` (`@taiga-ui/layout`).

---

## 6. Нюансы и риски

1. **Потеря данных при сохранении:** бэк `UPDATE` перезаписывает `attachments`, а `SetPostTags` удаляет и заново вставляет все связи `post_tags`. Поэтому при редактировании нужно загрузить и отправить обратно и `tags`, и `attachments`, даже если они не редактируются в UI.
2. `nanoid()` по умолчанию даёт 21 символ с `-`/`_` — бэк отклонит; нужен `customAlphabet(..., 10)` только из `[A-Za-z0-9]`.
3. Валидатор `slug` на бэке — только нижний регистр и одиночные дефисы; клиентская валидация должна его повторять, иначе будут 400.
4. `TuiInputChip`/`TuiSelect` в проекте пока не используются — при реализации проверить совместимость `[formField]` с signal forms в Taiga UI 5.33 (в документации примеры на `ngModel`/`formControl`); при необходимости подключить через `FormField`.
5. При редактировании чужого поста автор получит 403 от `GET /api/posts/{id}`; стоит показать понятное сообщение, а не пустую форму.
6. Тесты: `post-edit.form.spec.ts` (маппинг DTO ↔ форма, валидаторы), `posts-edit-page.component.spec.ts` (создание/редактирование с моком `PostsService`), по образцу spec-файлов profile-edit и file-manager.

---

## 7. Порядок работ

1. Бэк: комментарии к DTO + `just swag`.
2. Фронт: DTO/мапперы + `PostsService`.
3. Фронт: форма + виджет + страница + роут (+ ссылка в хедере по желанию).
4. Тесты + проверка сборки (`npm test`, `npm run build`).
