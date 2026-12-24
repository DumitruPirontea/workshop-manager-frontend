import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { Session } from './core/session';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./login/login').then((m) => m.Login) },
  {
    path: '',
    canActivate: [() => inject(Session).active() || inject(Router).parseUrl('/login')],
    loadComponent: () => import('./dashboard/dashboard').then((m) => m.Dashboard),
  },
  { path: '**', redirectTo: '' },
];
