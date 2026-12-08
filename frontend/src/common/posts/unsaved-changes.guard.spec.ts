import { TestBed } from '@angular/core/testing';
import { TuiDialogService } from '@taiga-ui/core';
import { EMPTY, Observable, firstValueFrom, of } from 'rxjs';
import { UnsavedChangesGuard, type UnsavedChangesHost } from './unsaved-changes.guard';

describe('UnsavedChangesGuard', () => {
  let openDialog: ReturnType<typeof vi.fn>;

  function setup(isDirty: boolean, dialogResult?: Observable<boolean>) {
    openDialog = vi.fn(() => dialogResult ?? of(true));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: TuiDialogService, useValue: { open: openDialog } }],
    });

    const guard = TestBed.inject(UnsavedChangesGuard);
    const host: UnsavedChangesHost = { isDirty: () => isDirty };

    return guard.canDeactivate(host);
  }

  async function resultOf(value: boolean | Observable<boolean>): Promise<boolean> {
    return typeof value === 'boolean' ? value : firstValueFrom(value);
  }

  it('allows leaving when the form is not dirty and does not open a dialog', async () => {
    const result = setup(false);

    expect(result).toBe(true);
    expect(openDialog).not.toHaveBeenCalled();
  });

  it('allows leaving when the user confirms', async () => {
    expect(await resultOf(setup(true, of(true)))).toBe(true);
    expect(openDialog).toHaveBeenCalledOnce();
  });

  it('suppresses navigation when the user stays', async () => {
    expect(await resultOf(setup(true, of(false)))).toBe(false);
  });

  it('suppresses navigation on esc or click outside the dialog', async () => {
    // TUI_CONFIRM при esc/клике вне завершается без эмита.
    expect(await resultOf(setup(true, EMPTY))).toBe(false);
  });
});