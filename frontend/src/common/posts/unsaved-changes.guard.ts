import { inject, Injectable } from '@angular/core';
import { TuiDialogService } from '@taiga-ui/core';
import { TUI_CONFIRM, type TuiConfirmData } from '@taiga-ui/kit';
import { CanDeactivate } from '@angular/router';
import { defaultIfEmpty } from 'rxjs';

/** Компонент с публичным флагом «есть несохранённые изменения». */
export interface UnsavedChangesHost {
  isDirty(): boolean;
}

/**
 * Предупреждает о несохранённых изменениях при уходе с формы.
 * «Выйти без сохранения» / «Остаться на форме»; esc и клик вне модалки
 * (диалог завершается без эмита) трактуются как «остаться».
 */
@Injectable({ providedIn: 'root' })
export class UnsavedChangesGuard implements CanDeactivate<UnsavedChangesHost> {
  private readonly dialogs = inject(TuiDialogService);

  canDeactivate(component: UnsavedChangesHost) {
    if (!component.isDirty()) {
      return true;
    }

    return this.dialogs
      .open<boolean>(TUI_CONFIRM, {
        label: 'Unsaved changes',
        size: 's',
        data: {
          content: 'You have unsaved changes. Leave without saving?',
          yes: 'Leave',
          no: 'Stay',
          appearance: 'primary-destructive',
        } satisfies TuiConfirmData,
      })
      .pipe(defaultIfEmpty(false));
  }
}