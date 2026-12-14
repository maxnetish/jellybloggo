import { NgModule, provideBrowserGlobalErrorListeners } from '@angular/core';
import {
  BrowserModule,
  provideClientHydration,
  withEventReplay,
  withNoIncrementalHydration,
} from '@angular/platform-browser';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { authInterceptor } from '../common/auth/auth.interceptor';
import { ssrCookieInterceptor } from '../common/auth/ssr-cookie.interceptor';

import { AppRoutingModule } from './app-routing-module';
import { App } from './app';
import { provideTaiga, TuiRoot } from '@taiga-ui/core';

/**
 * TODO(taiga-boundary): taiga инициализируется на root уровне по её дизайну
 * (provideTaiga + <tui-root>) — переносить в component-провайдеры нельзя:
 * provideAppInitializer не выполнится, а TUI_OPTIONS не имеет дефолта.
 *
 * Решение по открытой части (ОЧ, src/pages/public/**):
 * - ОЧ не импортирует @taiga-ui/* без необходимости; стиль ОЧ — минимализм
 *   (рукописный CSS/типографика, без UI-кита);
 * - выдел ОЧ в отдельное приложение отложен по YAGNI — сделаем, когда вырастет;
 * - хвосты для итерации UI ОЧ: PostsStore (TuiNotificationService) и
 *   UserInfoComponent (TuiDropdown и пр.) должны переехать на не-taiga решение.
 */
@NgModule({
  imports: [BrowserModule, AppRoutingModule, TuiRoot, App],
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideClientHydration(withEventReplay(), withNoIncrementalHydration()),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor, ssrCookieInterceptor])),
    provideTaiga(),
  ],
  bootstrap: [App],
})
export class AppModule {}
