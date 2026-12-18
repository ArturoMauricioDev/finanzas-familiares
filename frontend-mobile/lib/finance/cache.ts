/**
 * Local cache for the data needed to register a movement without a network
 * (spec 004, FR-037): the family (for the currency) and the catalog
 * (categories and products). Everything is scoped to the signed-in user so two
 * accounts on the same device never read each other's cache.
 *
 * Mirrors the web module while staying async because AsyncStorage is.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Category, FamilyDetail, Product } from "../types";

export const FAMILY_CACHE_KEY = "kitho.finance.family.v1";
export const CATALOG_CACHE_KEY = "kitho.finance.catalog.v1";
export const PRODUCTS_CACHE_KEY = "kitho.finance.products.v1";

export interface CacheStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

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

function defaultStorage(): CacheStorage {
  return AsyncStorage;
}

async function read<T>(storage: CacheStorage, key: string, empty: T): Promise<T> {
  try {
    const raw = await storage.getItem(key);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as T & { version?: number };
    if (!parsed || typeof parsed !== "object" || parsed.version !== 1) return empty;
    return parsed;
  } catch {
    return empty;
  }
}

async function write(storage: CacheStorage, key: string, value: unknown): Promise<void> {
  try {
    await storage.setItem(key, JSON.stringify(value));
  } catch {
    // Cache is best-effort: storage failures must not block entry.
  }
}

export async function readFamilyCache(
  userId: string,
  storage: CacheStorage = defaultStorage(),
): Promise<FamilyDetail | null> {
  const state = await read<FamilyCacheState>(storage, FAMILY_CACHE_KEY, {
    version: 1,
    byUser: {},
  });
  return state.byUser[userId]?.family ?? null;
}

export async function writeFamilyCache(
  userId: string,
  family: FamilyDetail,
  storage: CacheStorage = defaultStorage(),
): Promise<void> {
  const state = await read<FamilyCacheState>(storage, FAMILY_CACHE_KEY, {
    version: 1,
    byUser: {},
  });
  state.byUser[userId] = { family, cached_at: new Date().toISOString() };
  await write(storage, FAMILY_CACHE_KEY, state);
}

export async function readCategoriesCache(
  userId: string,
  storage: CacheStorage = defaultStorage(),
): Promise<Category[] | null> {
  const state = await read<CatalogCacheState>(storage, CATALOG_CACHE_KEY, {
    version: 1,
    byUser: {},
  });
  return state.byUser[userId]?.categories ?? null;
}

export async function writeCategoriesCache(
  userId: string,
  categories: Category[],
  storage: CacheStorage = defaultStorage(),
): Promise<void> {
  const state = await read<CatalogCacheState>(storage, CATALOG_CACHE_KEY, {
    version: 1,
    byUser: {},
  });
  state.byUser[userId] = { categories, cached_at: new Date().toISOString() };
  await write(storage, CATALOG_CACHE_KEY, state);
}

export async function clearCategoriesCache(
  userId: string,
  storage: CacheStorage = defaultStorage(),
): Promise<void> {
  const state = await read<CatalogCacheState>(storage, CATALOG_CACHE_KEY, {
    version: 1,
    byUser: {},
  });
  if (!(userId in state.byUser)) return;
  delete state.byUser[userId];
  await write(storage, CATALOG_CACHE_KEY, state);
}

export async function readProductsCache(
  userId: string,
  categoryId: string,
  storage: CacheStorage = defaultStorage(),
): Promise<Product[] | null> {
  const state = await read<ProductsCacheState>(storage, PRODUCTS_CACHE_KEY, {
    version: 1,
    byUser: {},
  });
  return state.byUser[userId]?.[categoryId]?.products ?? null;
}

export async function writeProductsCache(
  userId: string,
  categoryId: string,
  products: Product[],
  storage: CacheStorage = defaultStorage(),
): Promise<void> {
  const state = await read<ProductsCacheState>(storage, PRODUCTS_CACHE_KEY, {
    version: 1,
    byUser: {},
  });
  state.byUser[userId] = {
    ...(state.byUser[userId] ?? {}),
    [categoryId]: { products, cached_at: new Date().toISOString() },
  };
  await write(storage, PRODUCTS_CACHE_KEY, state);
}