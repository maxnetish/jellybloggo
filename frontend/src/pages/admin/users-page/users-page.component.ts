import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, TemplateRef, ViewChild } from '@angular/core';
import { TuiTablePagination, TuiTablePaginationEvent } from '@taiga-ui/addon-table';
import {
  TuiButton,
  TuiDialogContext,
  TuiDialogService, TuiIcon,
  TuiInputDirective,
  TuiLabel,
  TuiLoader,
  TuiNotificationService,
  TuiScrollbar,
  TuiTextfield,
} from '@taiga-ui/core';
import {
  TUI_CONFIRM,
  TuiConfirmData,
  TuiFilter,
} from '@taiga-ui/kit';
import { TuiElasticContainer, TuiSearch } from '@taiga-ui/layout';
import { catchError, filter, of, switchMap } from 'rxjs';
import { AuthService } from '../../../common/auth/auth.service';
import { Role } from '../../../common/auth/model/user-role';
import { UserRolesComponent } from './user-roles.component';
import { UsersStore } from './users.store';
import { FormsModule } from '@angular/forms';
import {
  applyCriteriaToUsersFilterForm,
  createUsersFilterForm,
  usersFilterFormToCriteria,
} from './users-page-filter.form';
import { FormField, FormRoot } from '@angular/forms/signals';
import { SortDir, SortDirMap } from '../../../common/api/sort-dir';

/**
 * TuiConfirm рендерит content через innerHTML, поэтому данные пользователя
 * обязательно экранируются: логин на бэкенде ограничен только длиной.
 */
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

@Component({
  selector: 'app-users-page',
  imports: [
    DatePipe,
    TuiButton,
    TuiElasticContainer,
    TuiInputDirective,
    TuiLabel,
    TuiLoader,
    TuiScrollbar,
    TuiTablePagination,
    TuiTextfield,
    UserRolesComponent,
    FormsModule,
    TuiSearch,
    FormRoot,
    FormField,
    TuiFilter,
    TuiIcon,
    NgTemplateOutlet,
  ],
  templateUrl: './users-page.component.html',
  styleUrl: './users-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [UsersStore],
})
export class UsersPageComponent {
  @ViewChild('inviteDialog') inviteDialog!: TemplateRef<TuiDialogContext>;

  protected readonly store = inject(UsersStore);
  protected filterForm = createUsersFilterForm();

  private readonly dialogs = inject(TuiDialogService);
  private readonly authService = inject(AuthService);
  private readonly notifications = inject(TuiNotificationService);

  protected inviteLink = '';

  protected readonly pageSizeOptions = [10, 20, 50] as const;

  protected readonly roleOptions = Object.values(Role);

  constructor() {
    // initial form fill
    applyCriteriaToUsersFilterForm({
      form: this.filterForm,
      criteria: this.store.criteria(),
    });

    // wire up filter form
    // initial fill calls from here
    this.store.commitCriteria(usersFilterFormToCriteria({form: this.filterForm}));
  }

  protected onInvite(): void {
    this.authService
      .createInvite()
      .pipe(
        switchMap((response) => {
          this.inviteLink = `${window.location.origin}/register?token=${response.token}`;
          return this.dialogs.open(this.inviteDialog, { label: 'Invite link', size: 's' });
        }),
        catchError((err) => {
          const message = err.error?.error ?? err.error?.code ?? err.message ?? 'Failed to create invite link';
          this.notifications.open(message, { appearance: 'negative', label: 'Invite error' }).subscribe();
          return of(undefined);
        }),
      )
      .subscribe();
  }

  protected onPagination({ page, size }: TuiTablePaginationEvent): void {
    if (size !== this.store.pageSize()) {
      // Changing page size resets the page number to the initial value
      this.store.setPageSize(size);
    } else if (page !== this.store.pageNumber()) {
      this.store.setPageNumber(page);
    }
  }

  protected onRolesChange(login: string, roles: Role[]): void {
    this.store.updateRoles({ login, roles });
  }

  protected onDelete(login: string): void {
    this.dialogs
      .open<boolean>(TUI_CONFIRM, {
        label: 'Delete user',
        size: 's',
        data: {
          content: `You are about to permanently delete user <strong>${escapeHtml(login)}</strong>. This action cannot be undone.`,
          yes: 'Delete',
          no: 'Cancel',
          appearance: 'primary-destructive',
        } satisfies TuiConfirmData,
      })
      .pipe(filter(Boolean))
      .subscribe(() => this.store.deleteUser(login));
  }

  protected identitySortOrder(val: SortDir) {
    return val;
  }

  protected readonly SortDirMap = SortDirMap;
}
