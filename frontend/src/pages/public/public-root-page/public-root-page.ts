import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { UserInfoComponent } from '../../../common/auth/widgets/user-info/user-info.component';

@Component({
  selector: 'app-public-root-page',
  imports: [UserInfoComponent, RouterOutlet],
  templateUrl: './public-root-page.html',
  styleUrl: './public-root-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicRootPage {}
