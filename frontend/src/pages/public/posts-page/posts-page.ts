import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, ParamMap } from '@angular/router';
import { skip } from 'rxjs';
import { PostsStore } from './posts.store';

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
  imports: [DatePipe],
  templateUrl: './posts-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PostsStore],
})
export class PostsPage {
  protected readonly store = inject(PostsStore);

  private readonly route = inject(ActivatedRoute);

  constructor() {
    // Начальное состояние page/tag уже может быть задано query-параметрами роута
    this.store.loadPosts(readRouteParams(this.route.snapshot.queryParamMap));

    // При изменении query-параметров перезагружаем данные по новым page/tag
    this.route.queryParams
      .pipe(skip(1))
      .subscribe(() => this.store.loadPosts(readRouteParams(this.route.snapshot.queryParamMap)));
  }
}