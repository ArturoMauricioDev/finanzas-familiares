/**
 * Local cache for the data needed to register a movement without a network
 * (spec 004, FR-037): the family (for the currency) and the catalog
 * (categories and products). Everything is scoped to the signed-in user so two
 * accounts on the same browser never read each other's cache.
 */

import type { Category, FamilyDetail, Product } from "@/lib/types";

export const FAMILY_CACHE_KEY = "kitho.finance.family.v1";
export const CATALOG_CACHE_KEY = "kitho.finance.catalog.v1";
export const PRODUCTS_CACHE_KEY = "kitho.finance.products.v1";

interface FamilyCacheState {
  version: 1;
  byUser: Record<string, { family: FamilyDetail; cached_at: string }>;
}

interface CatalogCacheState {
  version: 1;
  byUser: Record<string, { categories: Category[]; cached_at: string }>;
}

interface ProductsCacheState {
  version: 1;
  byUser: Record<string, Record<string, { products: Product[]; cached_at: string }>>;
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function read<T>(storage: Storage, key: string, empty: T): T {
  try {
    const raw = storage.getItem(key);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as T & { version?: number };
    if (!parsed || typeof parsed !== "object" || parsed.version !== 1) return empty;
    return parsed;
  } catch {
    return empty;
  }
}

function write(storage: Storage, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Cache is best-effort: quota or private mode failures must not block entry.
  }
}

export function readFamilyCache(
  userId: string,
  storage: Storage | null = defaultStorage(),
): FamilyDetail | null {
  if (!storage) return null;
  const state = read<FamilyCacheState>(storage, FAMILY_CACHE_KEY, { version: 1, byUser: {} });
  return state.byUser[userId]?.family ?? null;
}

export function writeFamilyCache(
  userId: string,
  family: FamilyDetail,
  storage: Storage | null = defaultStorage(),
): void {
  if (!storage) return;
  const state = read<FamilyCacheState>(storage, FAMILY_CACHE_KEY, { version: 1, byUser: {} });
  state.byUser[userId] = { family, cached_at: new Date().toISOString() };
  write(storage, FAMILY_CACHE_KEY, state);
}

export function readCategoriesCache(
  userId: string,
  storage: Storage | null = defaultStorage(),
): Category[] | null {
  if (!storage) return null;
  const state = read<CatalogCacheState>(storage, CATALOG_CACHE_KEY, { version: 1, byUser: {} });
  return state.byUser[userId]?.categories ?? null;
}

export function writeCategoriesCache(
  userId: string,
  categories: Category[],
  storage: Storage | null = defaultStorage(),
): void {
  if (!storage) return;
  const state = read<CatalogCacheState>(storage, CATALOG_CACHE_KEY, { version: 1, byUser: {} });
  state.byUser[userId] = { categories, cached_at: new Date().toISOString() };
  write(storage, CATALOG_CACHE_KEY, state);
}

export function clearCategoriesCache(
  userId: string,
  storage: Storage | null = defaultStorage(),
): void {
  if (!storage) return;
  const state = read<CatalogCacheState>(storage, CATALOG_CACHE_KEY, { version: 1, byUser: {} });
  if (!(userId in state.byUser)) return;
  delete state.byUser[userId];
  write(storage, CATALOG_CACHE_KEY, state);
}

export function readProductsCache(
  userId: string,
  categoryId: string,
  storage: Storage | null = defaultStorage(),
): Product[] | null {
  if (!storage) return null;
  const state = read<ProductsCacheState>(storage, PRODUCTS_CACHE_KEY, { version: 1, byUser: {} });
  return state.byUser[userId]?.[categoryId]?.products ?? null;
}

export function writeProductsCache(
  userId: string,
  categoryId: string,
  products: Product[],
  storage: Storage | null = defaultStorage(),
): void {
  if (!storage) return;
  const state = read<ProductsCacheState>(storage, PRODUCTS_CACHE_KEY, { version: 1, byUser: {} });
  state.byUser[userId] = {
    ...(state.byUser[userId] ?? {}),
    [categoryId]: { products, cached_at: new Date().toISOString() },
  };
  write(storage, PRODUCTS_CACHE_KEY, state);
}