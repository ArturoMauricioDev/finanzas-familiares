/**
 * Mobile mirror of the web finance bootstrap context.
 *
 * Memory reads are synchronous after the first load; storage reads are async
 * because AsyncStorage is. Requests are deduplicated so a prefetch started by
 * the history screen is reused by the movement wizard.
 */

import { api } from "../api";
import type { Category, FamilyDetail } from "../types";

import {
  clearCategoriesCache,
  readCategoriesCache,
  readFamilyCache,
  writeCategoriesCache,
  writeFamilyCache,
} from "./cache";

type UserKey = string | null;

const familyMemory = new Map<string, FamilyDetail>();
const categoriesMemory = new Map<string, Category[]>();
const familyInflight = new Map<string, Promise<FamilyDetail>>();
const categoriesInflight = new Map<string, Promise<Category[]>>();
const categoriesVersion = new Map<string, number>();

export function getMemoryFamily(userId: UserKey): FamilyDetail | null {
  if (!userId) return null;
  return familyMemory.get(userId) ?? null;
}

export function getMemoryCategories(userId: UserKey): Category[] | null {
  if (!userId) return null;
  return categoriesMemory.get(userId) ?? null;
}

export async function peekFamily(userId: UserKey): Promise<FamilyDetail | null> {
  if (!userId) return null;
  const memory = familyMemory.get(userId);
  if (memory) return memory;
  return readFamilyCache(userId);
}

export async function peekCategories(userId: UserKey): Promise<Category[] | null> {
  if (!userId) return null;
  const memory = categoriesMemory.get(userId);
  if (memory) return memory;
  return readCategoriesCache(userId);
}

export function refreshFamily(userId: UserKey): Promise<FamilyDetail> {
  if (!userId) return api.getFamily();
  const pending = familyInflight.get(userId);
  if (pending) return pending;

  const request = api
    .getFamily()
    .then(async (family) => {
      familyMemory.set(userId, family);
      await writeFamilyCache(userId, family);
      return family;
    })
    .finally(() => {
      familyInflight.delete(userId);
    });
  familyInflight.set(userId, request);
  return request;
}

export function refreshCategories(userId: UserKey): Promise<Category[]> {
  if (!userId) return api.listCategories().then((response) => response.items);
  const pending = categoriesInflight.get(userId);
  if (pending) return pending;

  const version = categoriesVersion.get(userId) ?? 0;
  const request: Promise<Category[]> = api
    .listCategories()
    .then(async (response) => {
      if ((categoriesVersion.get(userId) ?? 0) !== version) {
        // A mutation invalidated the catalog while this request was in flight:
        // fetch again instead of returning the stale list to the caller.
        return refreshCategories(userId);
      }
      categoriesMemory.set(userId, response.items);
      await writeCategoriesCache(userId, response.items);
      return response.items;
    })
    .finally(() => {
      if (categoriesInflight.get(userId) === request) categoriesInflight.delete(userId);
    });
  categoriesInflight.set(userId, request);
  return request;
}

/** Drops cached categories after a catalog mutation so the next open is fresh. */
export async function invalidateCategories(userId: UserKey): Promise<void> {
  if (!userId) return;
  categoriesVersion.set(userId, (categoriesVersion.get(userId) ?? 0) + 1);
  categoriesMemory.delete(userId);
  categoriesInflight.delete(userId);
  await clearCategoriesCache(userId);
}

/** Resets in-memory state between tests. */
export function resetFinanceContextForTests(): void {
  familyMemory.clear();
  categoriesMemory.clear();
  familyInflight.clear();
  categoriesInflight.clear();
  categoriesVersion.clear();
}
