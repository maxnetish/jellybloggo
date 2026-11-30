import { inject, Injectable, Injector } from '@angular/core';
import { TuiDialogService } from '@taiga-ui/core';
import { PolymorpheusComponent } from '@taiga-ui/polymorpheus';
import { defaultIfEmpty } from 'rxjs';
import { SelectFileFromStoreDialogComponent } from './select-file-from-store-dialog.component';
import { SelectFileFromStoreOutputs } from './select-file-from-store.model';

@Injectable({
  providedIn: 'root',
})
export class SelectFileFromStoreModal {
  private readonly tuiDialogService = inject(TuiDialogService);

  show({injector}: { injector?: Injector } = {}) {
    return this.tuiDialogService
      .open<SelectFileFromStoreOutputs>(
        new PolymorpheusComponent(SelectFileFromStoreDialogComponent, injector),
        {
          size: 'm',
        },
      )
      .pipe(
        // dialog completes without emit if esc or click outside modal
        defaultIfEmpty({option: 'cancel', url: null}),
      );
  }
}
