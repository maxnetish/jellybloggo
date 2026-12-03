import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PostEditComponent } from '../../../common/posts/widgets/post-edit/post-edit.component';

@Component({
  selector: 'app-posts-edit-page',
  imports: [PostEditComponent],
  templateUrl: './posts-edit-page.component.html',
  styleUrl: './posts-edit-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostsEditPageComponent {}
