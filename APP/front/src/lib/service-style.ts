import type { ServiceState } from "./types";

export function exampleRunning(service: Pick<ServiceState, "implemented" | "state">): boolean {
  return service.implemented === true && service.state === "running";
}

export function sidebarServiceClass(active: boolean, marked: boolean): string {
  const base = "block rounded-md px-2 py-1 font-mono text-xs";
  if (marked && active) {
    return `${base} border-l-2 border-secondary-300 bg-primary-700 text-primary-50`;
  }
  if (marked) {
    return `${base} border-l-2 border-secondary-500 bg-primary-100 text-primary-800 hover:bg-primary-200 dark:border-secondary-400 dark:bg-primary-900 dark:text-primary-100 dark:hover:bg-primary-800`;
  }
  if (active) {
    return `${base} bg-primary-200 text-primary-950 dark:bg-primary-800 dark:text-primary-50`;
  }
  return `${base} text-primary-800 hover:bg-primary-100 dark:text-primary-200 dark:hover:bg-primary-900`;
}

export function serviceCardClass(marked: boolean): string {
  const base = "flex items-center justify-between rounded-lg border px-3 py-2 text-sm";
  if (!marked) {
    return `${base} border-primary-100 bg-white text-primary-900 hover:border-primary-300 dark:border-primary-800 dark:bg-primary-950 dark:text-primary-100 dark:hover:border-primary-600`;
  }
  return `${base} border-primary-300 bg-primary-50 text-primary-900 hover:border-primary-500 hover:bg-primary-100 dark:border-primary-700 dark:bg-primary-950 dark:text-primary-100 dark:hover:border-primary-400 dark:hover:bg-primary-900`;
}

export function serviceStateClass(marked: boolean): string {
  if (!marked) return "text-xs text-primary-400 dark:text-primary-300";
  return "rounded-full bg-secondary-200 px-2 py-0.5 text-xs font-medium text-secondary-800 dark:bg-secondary-800 dark:text-secondary-100";
}
