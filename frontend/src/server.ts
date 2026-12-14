import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { join } from 'node:path';
import { environment } from './environments/environment';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine({
  // TODO: This is a security-sensitive option. Remove if not needed. For more information, see https://angular.dev/best-practices/security#configuring-trusted-proxy-headers
  trustProxyHeaders: ['x-forwarded-host', 'x-forwarded-proto'],
});

if (!environment.production) {
  app.use(
    '/api',
    createProxyMiddleware({
      target: `${environment.backendProxy}/api`,
      changeOrigin: true,
      on: {
        proxyReq: (proxyReq, req) => {
          if (req.headers.cookie) {
            proxyReq.setHeader('Cookie', req.headers.cookie);
          }
          console.log(`[HPM] ${req.method} ${req.url} -> ${environment.backendProxy}`);
        },
        proxyRes: (proxyRes, req) => {
          console.log(`[HPM] ${req.method} ${req.url} <- ${proxyRes.statusCode}`);
        },
        error: (err, req, res) => {
          console.error(`[HPM] ${req.method} ${req.url} error: ${err.message}`);
        },
      },
    }),
  );
}

app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

app.use((req, res, next) => {
  const requestContext = { setCookies: [] as string[] };
  angularApp
    .handle(req, requestContext)
    .then(async (response) => {
      if (!response) {
        next();
        return;
      }

      // Доставка куки, ротированных во время SSR, обратно браузеру.
      //
      // Во время рендеринга Angular делает серверные HTTP-запросы к бэку;
      // при прозрачном refresh бэк может ротировать токены и прислать новые
      // Set-Cookie — но они приходят серверному HttpClient'у Angular, а не
      // браузеру, и браузер остался бы со старыми (протухшими) куки.
      // authInterceptor на сервере ловит 401 и складывает такие Set-Cookie
      // в requestContext.setCookies (он же проинжектирован в Angular как
      // REQUEST_CONTEXT). Здесь накопленные куки записываются в ответ браузеру.
      //
      // Нюанс: res.setHeader('set-cookie', ...) заменяет заголовок, а не
      // добавляет к нему, а writeResponseToNodeResponse сам вызывает
      // res.setHeader для каждого заголовка SSR-ответа. Поэтому:
      // - если у ответа УЖЕ есть свои set-cookie, временно подменяем
      //   res.setHeader обёрткой, которая при первой записи set-cookie
      //   склеивает существующее значение с накопленными куки
      //   (флаг setHeaderModified защищает от повторного склеивания);
      // - если set-cookie нет — пишем накопленные напрямую, без подмены.
      // finally восстанавливает оригинальный setHeader, чтобы обёртка не
      // влияла на последующие записи этого же res (keep-alive, middleware).
      if (requestContext.setCookies.length > 0) {
        const originalSetHeader = res.setHeader.bind(res);
        let setHeaderModified = false;

        try {
          if (response.headers.has('set-cookie')) {
            res.setHeader = ((name: string, value: string | number | readonly string[]) => {
              if (name.toLowerCase() === 'set-cookie' && !setHeaderModified) {
                const existing = Array.isArray(value) ? value : [value as string];
                originalSetHeader(name, [...existing, ...requestContext.setCookies]);
                setHeaderModified = true;
              } else {
                originalSetHeader(name, value);
              }
            }) as typeof res.setHeader;
          } else {
            res.setHeader('set-cookie', requestContext.setCookies);
          }

          await writeResponseToNodeResponse(response, res);
        } finally {
          if (setHeaderModified) {
            res.setHeader = originalSetHeader;
          }
        }
      } else {
        await writeResponseToNodeResponse(response, res);
      }
    })
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
