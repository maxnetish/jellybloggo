import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TuiNotificationService } from '@taiga-ui/core';
import { of } from 'rxjs';
import { AuthService } from '../../../common/auth/auth.service';
import { SelectFileFromStoreModal } from '../../../common/filestorage/widgets/select-file-from-store/select-file-from-store.modal';
import { PostResponse } from '../../../common/posts/model/post-response';
import { PostsService } from '../../../common/posts/posts.service';
import { PostsEditPageComponent } from './posts-edit-page.component';

const post: PostResponse = {
  id: 'post123456',
  owner_id: 'user123456',
  author: null,
  status: 'draft',
  visibility: 'private',
  thumbnail_url: null,
  slug: 'post',
  title: 'Post',
  annotation: null,
  content: 'Body',
  content_type: 'md',
  tags: [],
  attachments: [],
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
};

describe('PostsEditPageComponent', () => {
  let component: PostsEditPageComponent;
  let fixture: ComponentFixture<PostsEditPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PostsEditPageComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser$: of(null) } },
        {
          provide: PostsService,
          useValue: { getById: () => of(post), upsert: () => of(post) },
        },
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
        {
          provide: SelectFileFromStoreModal,
          useValue: { show: () => of({ option: 'cancel', url: null }) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PostsEditPageComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
