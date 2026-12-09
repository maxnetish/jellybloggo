import { Routes } from '@angular/router';
import { authGuard } from '../../../common/auth/auth.guard';
import { UnsavedChangesGuard } from '../../../common/posts/unsaved-changes.guard';
import { Role } from '../../../common/auth/model/user-role';

export const adminChildRoutes: Routes = [
  { path: '', redirectTo: 'profile', pathMatch: 'full' },
  {
    path: 'profile',
    loadComponent: () =>
      import('../my-profile-page/my-profile-page.component').then((m) => m.MyProfilePageComponent),
    canActivate: [authGuard()],
  },
  {
    path: 'filemanager',
    loadComponent: () => {
      return import('../file-manager-page/file-manager-page.component').then(
        (m) => m.FileManagerPageComponent,
      );
    },
    canActivate: [authGuard()],
  },
  {
    path: 'users',
    loadComponent: () =>
      import('../users-page/users-page.component').then((m) => m.UsersPageComponent),
    canActivate: [authGuard({ role: [Role.admin] })],
  },
  {
    path: 'posts',
    loadComponent: () =>
      import('../posts-list-page/posts-list-page.component').then((m) => m.PostsListPageComponent),
    canActivate: [authGuard({ role: [Role.admin, Role.author] })],
  },
  {
    path: 'posts/edit',
    loadComponent: () =>
      import('../posts-edit-page/posts-edit-page.component').then((m) => m.PostsEditPageComponent),
    canActivate: [authGuard({ role: [Role.admin, Role.author] })],
    canDeactivate: [UnsavedChangesGuard],
  },
];
