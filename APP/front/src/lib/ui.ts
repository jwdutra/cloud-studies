export const fieldClass =
  "rounded-md border border-primary-200 bg-white px-2 py-1.5 text-sm text-primary-950 outline-none focus:border-primary-500 dark:border-primary-800 dark:bg-primary-950 dark:text-primary-50";

export const primaryButton =
  "rounded-md bg-primary-600 px-3 py-1.5 text-sm text-primary-50 hover:bg-primary-700 disabled:opacity-50 dark:bg-primary-500 dark:hover:bg-primary-400";

export const secondaryButton =
  "rounded-md border border-secondary-400 bg-secondary-50 px-3 py-1.5 text-sm text-secondary-800 hover:bg-secondary-100 disabled:opacity-50 dark:border-secondary-700 dark:bg-secondary-950 dark:text-secondary-100 dark:hover:bg-secondary-900";

export const textLink =
  "text-primary-700 underline decoration-primary-300 underline-offset-4 hover:text-secondary-800 hover:decoration-secondary-400 dark:text-primary-200 dark:decoration-primary-700 dark:hover:text-secondary-200";

export const cautionLink =
  "text-sm text-secondary-800 underline decoration-secondary-400 underline-offset-4 hover:text-secondary-950 disabled:opacity-50 dark:text-secondary-200 dark:hover:text-secondary-50";

export function livePill(): string {
  return "rounded-full bg-secondary-200 px-2 py-0.5 text-xs font-medium text-secondary-800 dark:bg-secondary-800 dark:text-secondary-100";
}

export function quietPill(): string {
  return "rounded-full bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-primary-800 dark:text-primary-200";
}
