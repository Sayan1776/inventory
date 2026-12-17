import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const prefetchedUrls = new Set<string>();

/** Preloads an artwork URL once on hover/focus so detail drawers open with cached banners. */
export function prefetchImage(url?: string | null): void {
  if (!url || prefetchedUrls.has(url) || typeof Image === "undefined") return;
  prefetchedUrls.add(url);
  const img = new Image();
  img.decoding = "async";
  img.src = url;
}
