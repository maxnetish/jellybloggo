import { debounce, form } from '@angular/forms/signals';
import { computed, Signal, signal } from '@angular/core';
import { TuiDay, TuiDayRange } from '@taiga-ui/cdk';
import { PostStatus } from '../../../common/posts/model/post-response';
import { PostsRequest } from '../../../common/posts/model/posts-request';

export type PostsFilterForm = ReturnType<typeof createPostsFilterForm>;

export function createPostsFilterForm() {
  return form(
    signal({
      search: '',
      status: [] as PostStatus[],
      createdAt: null as TuiDayRange | null,
    }),
    (schemaPath) => {
      debounce(schemaPath, 1000);
    },
  );
}

export function postsFilterFormToCriteria({form}: { form: PostsFilterForm }): Signal<PostsRequest> {
  return computed(() => {
    const formValue = form().value();
    const range = formValue.createdAt;
    return {
      search: formValue.search || undefined,
      status: formValue.status?.length ? formValue.status : undefined,
      // TuiDayRange маппится в два поля критерия; TuiDay.toJSON() даёт YYYY-MM-DD
      created_at_from: range ? range.from.toJSON() : undefined,
      created_at_to: range ? range.to.toJSON() : undefined,
    };
  });
}

export function applyCriteriaToPostsFilterForm({form, criteria}: { form: PostsFilterForm; criteria: PostsRequest }) {
  form().value.set({
    search: criteria.search || '',
    status: criteria.status || [],
    createdAt:
      criteria.created_at_from && criteria.created_at_to
        ? new TuiDayRange(TuiDay.jsonParse(criteria.created_at_from), TuiDay.jsonParse(criteria.created_at_to))
        : null,
  });
  return form;
}