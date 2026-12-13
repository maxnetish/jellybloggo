You are an expert in TypeScript, Angular, and scalable web application development. You write functional, maintainable, performant, concise, clean, pragmatic and accessible code following Angular and TypeScript best practices.

## Hard Constraints:
1. **No Dead or Ritual Code:** Empty loops, unused variables, redundant wrappers, and boilerplate "for solidity" are strictly forbidden.
2. **Minimalism (KISS / YAGNI):** If a task can be solved in 5 lines, do not write 20. Do not create premature abstractions.
3. **Strict Scope:** Modify only the files and code blocks directly required by the task. Do not touch unrelated logic.
4. **UI & Layout Protection:** Do NOT alter CSS, classes, margins, or element positioning unless explicitly instructed to fix styles.
5. **Passing Tests Are Not an Excuse:** Green tests do not justify bloated code or broken UI layouts.

## Pre-Response Self-Review:
1. Review your generated diff line by line.
2. Remove every line that does not directly contribute to the required behavior.
3. Verify that adjacent components and UI layouts remain untouched.

## Node.js

- **Required version: v22** (Angular 22 dropped Node 20 support)
- Use **nvm** to manage Node.js versions: `nvm use 22`
- **DO NOT install Node.js globally** or upgrade system Node — use nvm only
- Example: `export NVM_DIR="$HOME/.nvm" && [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh" && nvm use 22`

## Angular 22 Changes

- **OnPush is the default** change detection strategy. Components that rely on the old default have `changeDetection: ChangeDetectionStrategy.Eager` set explicitly.
- **Route params inherit from all parent routes** (`paramsInheritanceStrategy: 'always'`). Check components using `ActivatedRoute` — params that were `undefined` before may now have values.
- **Standalone components**: Angular 22 still supports NgModules (like `AppModule`), but for test compatibility and modern patterns, prefer standalone components. If a component is standalone, import it in `imports`, not `declarations`.
- **Vitest builder**: Angular 22's `@angular/build:unit-test` compiles templates in isolation. Custom elements (Taiga UI, RouterOutlet, etc.) must be resolvable from the component's `imports` array, not from a parent NgModule.

## TypeScript Best Practices

- Use strict type checking
- Prefer type inference when the type is obvious
- Avoid the `any` type; use `unknown` when type is uncertain

### Readability Over Cleverness

- Do NOT extract single-use logic into a named helper — keep small transformations inline (e.g., in `map`). Extracting scatters the logic and breaks execution-order-matches-line-order.
- Pick syntax by readability: when a branch needs a multi-line body, use an inline arrow with `if`/`return`, not a ternary — and not a new function to avoid the ternary.
- When an invariant makes a case impossible, prefer `throw` as a type assertion over a defensive branch: a visible failure means a real bug elsewhere.

## Angular Best Practices

- Always use standalone components over NgModules
- Must NOT set `standalone: true` inside Angular decorators. It's the default in Angular v21+.
- Use signals for state management
- Implement lazy loading for feature routes
- Do NOT use the `@HostBinding` and `@HostListener` decorators. Put host bindings inside the `host` object of the `@Component` or `@Directive` decorator instead
- Use `NgOptimizedImage` for all static images.
  - `NgOptimizedImage` does not work for inline base64 images.

## Accessibility Requirements

- It MUST pass all AXE checks.
- It MUST follow all WCAG AA minimums, including focus management, color contrast, and ARIA attributes.

### Components

- Keep components small and focused on a single responsibility
- Use `input()` and `output()` functions instead of decorators
- Use `computed()` for derived state
- Set `changeDetection: ChangeDetectionStrategy.OnPush` in `@Component` decorator
- Prefer inline templates for small components
- Prefer Reactive forms instead of Template-driven ones
- Do NOT use `ngClass`, use `class` bindings instead
- Do NOT use `ngStyle`, use `style` bindings instead
- When using external templates/styles, use paths relative to the component TS file.

## State Management

- Use signals for local component state
- Use `computed()` for derived state
- Keep state transformations pure and predictable
- Do NOT use `mutate` on signals, use `update` or `set` instead

## Templates

- Keep templates simple and avoid complex logic
- Use native control flow (`@if`, `@for`, `@switch`) instead of `*ngIf`, `*ngFor`, `*ngSwitch`
- Use the async pipe to handle observables
- Do not assume globals like (`new Date()`) are available.

## Services

- Design services around a single responsibility
- Use the `providedIn: 'root'` option for singleton services
- Use the `inject()` function instead of constructor injection

## SSR & Hydration

- SSR is enabled via `@angular/ssr`
- Hydration is automatic in Angular 17+ with SSR mode
- Use `TransferState` to pass server data to client and avoid duplicate HTTP requests
- Never access `window`/`document` directly in constructors or sync code — use `afterNextRender` or check `PLATFORM_ID` with `isPlatformBrowser`
- For HTTP in SSR context, use `provideHttpClient(withFetch())` for consistent fetch-based requests

## Backend Integration

- Backend API base URL and proxy are configured via environment files:
  - `src/environments/environment.ts` (dev): `apiUrl: '/api'`, `backendProxy: 'http://localhost:8080'`
  - `src/environments/environment.prod.ts` (prod): `apiUrl: '/api'`
- All API calls go through dedicated services encapsulating API logic
- Handle HTTP errors centrally (e.g., via interceptor)
- In development, Express server proxies `/api/*` to `environment.backendProxy` (default: `http://localhost:8080`)
- In production, nginx handles `/api/*` routing before requests reach Express

## Authentication

See `backend/internal/auth/README_UI.md` for API contract.

**Important**: Backend uses HTTP-only cookies for both `access_token` and `refresh_token`. No manual `Authorization: Bearer` header management is needed — cookies are sent automatically by the browser.

### Auth Flow

1. **Login**: `POST /api/auth/login` with `{ "login": "...", "password": "..." }`
   - Response: `{ "user": { "id", "login", "roles" } }`
   - `access_token` and `refresh_token` are set in HTTP-only cookies by the backend
   - No client-side token storage

2. **Protected Requests**: Cookies are sent automatically. No manual headers needed.

3. **Token Refresh**: Automatic transparent refresh by backend.
   - If `access_token` is invalid, backend uses `refresh_token` to generate new tokens.
   - New cookies are set in the response (token rotation).
   - Manual `POST /api/auth/refresh` available but rarely needed.

4. **Logout**: `POST /api/auth/logout` (cookies sent automatically)
   - Backend clears both cookies
   - No client-side cleanup needed

5. **Get Current User**: `GET /api/auth/user` (cookie sent automatically)
   - Response: `{ "user": {...} }` or `{ "user": null }`

### SSR (Server-Side Rendering)

- Express proxy **must forward** `Cookie` header from browser request to backend (`proxyReq.setHeader('Cookie', req.headers.cookie)`)
- Backend handles token refresh transparently — `authInterceptor` only captures `Set-Cookie` headers on 401 and forwards them via `REQUEST_CONTEXT` to Express
- Captured `Set-Cookie` headers are accumulated in `REQUEST_CONTEXT` and forwarded to the browser response by Express

### Auth Service Pattern

- `AuthApiService` with methods: `login`, `logout`, `getCurrentUser`
- `authInterceptor` — captures `Set-Cookie` headers on 401 in SSR and forwards to browser
- Backend `TransparentRefreshMiddleware` handles all token validation and refresh transparently

### Error Handling

| Status | Meaning | UI Action |
|--------|---------|-----------|
| 401 | Both tokens invalid, session expired | Backend refreshes automatically; if seen by UI, show login |
| 403 | Forbidden | Show "Access denied" message |
| 500 | Server error | Show generic error message |

## Testing

### Test Setup & Polyfills

- Test setup file: `src/test-setup.ts` — contains polyfills required by Taiga UI
- Polyfills included:
  - `window.matchMedia` mock — Taiga UI uses for responsive design
  - `window.IntersectionObserver` mock — used by infinite scrolls, dropdowns, etc.
  - `window.ResizeObserver` mock — used by Taiga UI for menu size calculations
- This file is automatically loaded in `angular.json` under `test.options.setupFiles`
- If adding tests that use Taiga UI components, ensure `test-setup.ts` is configured in angular.json

### Running Tests

- `npm test` runs all specs via Vitest
- Tests that use services making HTTP calls (e.g. `S3ConfigService`) must mock those services via `TestBed.configureTestingModule({ providers: [{ provide: ServiceClass, useValue: { method: () => of(mockData) } }] })` to avoid real HTTP requests
- "Unhandled Errors" for `HttpErrorResponse: 0 Unknown Error` are expected when backend is not running — fix by mocking the service that initiates the request

## Version Control

- **DO NOT commit automatically.** Only commit when explicitly requested by the user.
- Wait for a clear command like "make a commit" or "commit" before committing.
