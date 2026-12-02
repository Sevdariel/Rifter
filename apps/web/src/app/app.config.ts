import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { authTokenInterceptor } from './features/auth/interceptors/auth-token.interceptor';
import { AppConfig } from './features/config/services/app-config';
import { initSentry, sentryErrorHandlerProvider } from './features/sentry/services/sentry';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authTokenInterceptor])),
    provideAppInitializer(async () => {
      const config = inject(AppConfig);
      await config.load();
      initSentry(config);
    }),
    sentryErrorHandlerProvider,
  ],
};
