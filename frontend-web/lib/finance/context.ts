/**
 * Shared finance bootstrap data (family + catalog) for the movement wizard.
 *
 * Warm reads are synchronous (memory, then localStorage) so the first step can
 * render without waiting for the network. Every refresh revalidates against the
 * API and deduplicates concurrent requests, so prefetching from the history
 * screen and opening the wizard share a single request.
 */

import { api } from "@/lib/api";
import type { Category, FamilyDetail } from "@/lib/types";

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

export function peekFamily(userId: UserKey): FamilyDetail | null {
  if (!userId) return null;
  return familyMemory.get(userId) ?? readFamilyCache(userId);
}

export function peekCategories(userId: UserKey): Category[] | null {
  if (!userId) return null;
  return categoriesMemory.get(userId) ?? readCategoriesCache(userId);
}

export function refreshFamily(userId: UserKey): Promise<FamilyDetail> {
  if (!userId) return api.getFamily();
  const pending = familyInflight.get(userId);
  if (pending) return pending;

  const request = api
    .getFamily()
    .then((family) => {
      familyMemory.set(userId, family);
      writeFamilyCache(userId, family);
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
    .then((response) => {
      if ((categoriesVersion.get(userId) ?? 0) !== version) {
        // A mutation invalidated the catalog while this request was in flight:
        // fetch again instead of returning the stale list to the caller.
        return refreshCategories(userId);
      }
      categoriesMemory.set(userId, response.items);
      writeCategoriesCache(userId, response.items);
      return response.items;
    })
    .finally(() => {
      if (categoriesInflight.get(userId) === request) categoriesInflight.delete(userId);
    });
  categoriesInflight.set(userId, request);
  return request;
}

/** Drops cached categories after a catalog mutation so the next open is fresh. */
export function invalidateCategories(userId: UserKey): void {
  if (!userId) return;
  categoriesVersion.set(userId, (categoriesVersion.get(userId) ?? 0) + 1);
  categoriesMemory.delete(userId);
  clearCategoriesCache(userId);
  categoriesInflight.delete(userId);
}

/** Resets in-memory state between tests. */
export function resetFinanceContextForTests(): void {
  familyMemory.clear();
  categoriesMemory.clear();
  familyInflight.clear();
  categoriesInflight.clear();
  categoriesVersion.clear();
}
