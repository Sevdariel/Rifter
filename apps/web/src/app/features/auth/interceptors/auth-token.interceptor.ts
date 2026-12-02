import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { AppConfig } from '../../config/services/app-config';
import { sameOrigin } from '../helpers/same-origin';

/** Attaches the dev bearer token to requests targeting the configured API origin. */
export const authTokenInterceptor: HttpInterceptorFn = (req, next) => {
  const config = inject(AppConfig);
  const token = config.apiToken;
  if (!token || !sameOrigin(req.url, config.apiBaseUrl)) {
    return next(req);
  }
  return next(req.clone({ setHeaders: { 'X-Rifter-Token': token } }));
};
