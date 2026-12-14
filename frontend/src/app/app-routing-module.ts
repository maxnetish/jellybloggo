import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('../pages/public/public-root-page/public-root-page').then(m => m.PublicRootPage),
    loadChildren: () => import('../pages/public/public-root-page/public-routes').then(m => m.publicChildRoutes),
  },
  {
    path: 'admin',
    loadComponent: () => import('../pages/admin/admin-root-page/admin-root-page').then(m => m.AdminRootPage),
    loadChildren: () => import('../pages/admin/admin-root-page/admin-routes').then(m => m.adminChildRoutes),
  },
  {
    path: 'login',
    loadComponent: () => import('../common/auth/widgets/login/login.component').then(m => m.LoginComponent),
  },
  {
    path: 'register',
    loadComponent: () => import('../common/auth/widgets/login/login.component').then(m => m.LoginComponent),
  }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
