import { Routes } from '@angular/router';

export const publicChildRoutes: Routes = [
  { path: '', redirectTo: 'posts', pathMatch: 'full' },
  {
    path: 'posts',
    loadComponent: () => import('../posts-page/posts-page').then((m) => m.PostsPage),
  },
];