import { TestBed } from '@angular/core/testing';
import { TuiDialogService } from '@taiga-ui/core';
import { EMPTY, firstValueFrom } from 'rxjs';
import { SelectFileFromStoreModal } from './select-file-from-store.modal';

describe('SelectFileFromStoreModal', () => {
  it('returns cancel when the dialog is dismissed without a result', async () => {
    const open = vi.fn((_content: unknown, _options?: unknown) => EMPTY);
    TestBed.configureTestingModule({
      providers: [{ provide: TuiDialogService, useValue: { open } }],
    });

    const result = await firstValueFrom(TestBed.inject(SelectFileFromStoreModal).show());

    expect(result).toEqual({ option: 'cancel', url: null });
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][1]).toEqual({ size: 'm' });
  });
});
