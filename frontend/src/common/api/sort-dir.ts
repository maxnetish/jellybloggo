export type SortDir = 'asc' | 'desc';

export const SortDirMap: Record<SortDir, {icon: string; ariaSort: string;}> = {
  asc: {
    icon: '@tui.arrow-up-narrow-wide',
    ariaSort: 'ascending',
  },
  desc: {
    icon: '@tui.arrow-down-wide-narrow',
    ariaSort: 'descending',
  },
}
