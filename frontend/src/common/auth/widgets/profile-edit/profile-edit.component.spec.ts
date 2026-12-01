import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TuiNotificationService } from '@taiga-ui/core';
import { of, throwError } from 'rxjs';
import { ProfileEditComponent } from './profile-edit.component';
import { AuthService } from '../../auth.service';
import { User } from '../../model/user';
import { Role } from '../../model/user-role';

const user: User = {
  id: '1',
  login: 'alice',
  roles: [Role.reader],
  full_name: 'Alice',
  birth_date: '1977-05-25',
  location: 'Moscow',
  avatar_url: 'https://example.com/avatar.png',
  about: 'Jedi knight',
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
};

describe('ProfileEditComponent', () => {
  let component: ProfileEditComponent;
  let fixture: ComponentFixture<ProfileEditComponent>;
  let updateProfile: ReturnType<typeof vi.fn>;
  let openNotification: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    updateProfile = vi.fn(() => of({ user }));
    openNotification = vi.fn(() => of(undefined));

    await TestBed.configureTestingModule({
      imports: [ProfileEditComponent],
      providers: [
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser$: of(user), updateProfile } },
        { provide: TuiNotificationService, useValue: { open: openNotification } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProfileEditComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the preview with debounce and hides it for an invalid url', async () => {
    component['form'].avatarUrl().value.set('https://example.com/new.png');
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(fixture.nativeElement.querySelector('.avatar-preview')).toBeNull();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.avatar-preview-image')?.getAttribute('src'))
        .toBe('https://example.com/new.png');
    }, { timeout: 3000 });

    component['form'].avatarUrl().value.set('not a url');
    fixture.detectChanges();
    TestBed.flushEffects();

    expect(fixture.nativeElement.querySelector('.avatar-preview')).toBeNull();
  });

  it('does not save without clicking Save', async () => {
    component['form'].fullName().value.set('Changed');
    await fixture.whenStable();

    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('saves the full dto on submit', async () => {
    component['form'].fullName().value.set('Changed');

    await component['onSubmit']();

    expect(updateProfile).toHaveBeenCalledWith({
      full_name: 'Changed',
      birth_date: '1977-05-25',
      location: 'Moscow',
      avatar_url: 'https://example.com/avatar.png',
      about: 'Jedi knight',
    });
  });

  it('shows a toast instead of a form error on server failure', async () => {
    updateProfile.mockReturnValue(throwError(() => ({ error: { error: 'boom' } })));
    component['form'].fullName().value.set('Changed');

    await component['onSubmit']();

    expect(openNotification).toHaveBeenCalledWith('boom', {
      appearance: 'negative',
      label: 'Profile error',
    });
    expect(component['form']().errors()).not.toContainEqual(
      expect.objectContaining({ kind: 'serverError' }),
    );
  });
});
