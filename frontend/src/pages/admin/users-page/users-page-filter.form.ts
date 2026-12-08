import { debounce, form } from '@angular/forms/signals';
import { computed, Signal, signal } from '@angular/core';
import { Role } from '../../../common/auth/model/user-role';
import { UsersRequest } from '../../../common/users/model/users-request';

export type UsersFilterForm = ReturnType<typeof createUsersFilterForm>;

export type UsersFilterFormValue = ReturnType<ReturnType<UsersFilterForm>['value']>;

export function createUsersFilterForm() {
  return form(
    signal({
      roles: [] as Role[],
      search: '',
    }),
    (schemaPath) => {
      debounce(schemaPath, 1000);
    },
  );
}

export function usersFilterFormToCriteria({form}: { form: UsersFilterForm }): Signal<UsersRequest> {
  return computed(() => {
    const formValue = form().value();
    return {
      roles: formValue.roles?.length ? formValue.roles : undefined,
      search: formValue.search || undefined,
    };
  });
}

export function applyCriteriaToUsersFilterForm({form, criteria}: { form: UsersFilterForm; criteria: UsersRequest }) {
  form().value.set({
    search: criteria.search || '',
    roles: criteria.roles || [],
  });
  return form;
}
