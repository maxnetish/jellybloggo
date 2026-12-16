import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component, effect,
  ElementRef,
  inject, Injector,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, ParamMap, RouterLink } from '@angular/router';
import { skip } from 'rxjs';
import { PostsStore } from './posts.store';
import { PostContentComponent } from '../../../common/posts/widgets/post-content/post-content.component';
import { TuiElasticContainer } from '@taiga-ui/layout';
import { TuiButton } from '@taiga-ui/core';

/** Парсит page/tag из query-параметров роута; невалидный page → первая страница. */
function readRouteParams(map: ParamMap): { page: number; tag: string | null } {
  const page = Number(map.get('page'));
  return {
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    tag: map.get('tag'),
  };
}

@Component({
  selector: 'app-posts-page',
  imports: [DatePipe, PostContentComponent, RouterLink, TuiElasticContainer, TuiButton],
  templateUrl: './posts-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PostsStore],
  styleUrl: 'posts-page.css',
})
export class PostsPage {
  protected readonly store = inject(PostsStore);

  private readonly headAncorRef = viewChild<ElementRef<HTMLElement>>('headAncor');
  private readonly injector = inject(Injector);

  // Признак, что изменили страницу пейджинации, после получения данных - подкрутка к начале
  private willScrollAfterNavigate = false;

  private readonly route = inject(ActivatedRoute);

  constructor() {
    // Начальное состояние page/tag уже может быть задано query-параметрами роута
    this.store.loadPosts(readRouteParams(this.route.snapshot.queryParamMap));

    // При изменении query-параметров перезагружаем данные по новым page/tag
    this.route.queryParams
      .pipe(skip(1))
      .subscribe(() => this.store.loadPosts(readRouteParams(this.route.snapshot.queryParamMap)));

    effect(() => {
      const pagedData = this.store.pageData();

      // Приехала страница и нам надо подкрутить страницу к началу списка
      if (pagedData && this.willScrollAfterNavigate) {
        this.willScrollAfterNavigate = false;
        // afterNextRender здесь не пойдет, т.к. нам надо начинать прокрутку после анимации tui-elastic-container
        setTimeout(() => {
          const target = this.headAncorRef()?.nativeElement;

          if (target) {
            target.scrollIntoView({
              behavior: 'smooth',
              block: 'nearest',
            });
          }
        }, 750);
      }
    })
  }
}
