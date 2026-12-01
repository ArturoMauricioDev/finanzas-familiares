/**
 * Jerarquía familiar para ordenar la lista de Integrantes (FR-053).
 * Empate dentro del mismo grupo: alfabético por nombre visible.
 */
const ROLE_RANK: Record<string, number> = {
  padre: 1,
  madre: 2,
  hijo: 3,
  hija: 3,
  abuelo: 4,
  abuela: 4,
  tio: 5,
  tia: 5,
  sobrino: 6,
  sobrina: 6,
  otro: 7,
};

const UNKNOWN_ROLE_RANK = 8;

export function memberRoleRank(role: string | null | undefined): number {
  if (!role) return UNKNOWN_ROLE_RANK;
  return ROLE_RANK[role] ?? UNKNOWN_ROLE_RANK;
}

type SortableMember = {
  rol_familiar?: string | null;
  nombre_visualizacion?: string | null;
};

export function sortMembersByRole<T extends SortableMember>(
  members: readonly T[],
  locale: string,
): T[] {
  const collator =
    typeof Intl !== "undefined" && typeof Intl.Collator === "function"
      ? new Intl.Collator(locale, { sensitivity: "base", numeric: true })
      : null;

  const compareNames = (a: string, b: string) =>
    collator ? collator.compare(a, b) : a.localeCompare(b);

  return [...members].sort((a, b) => {
    const byRank = memberRoleRank(a.rol_familiar) - memberRoleRank(b.rol_familiar);
    if (byRank !== 0) return byRank;
    return compareNames(a.nombre_visualizacion ?? "", b.nombre_visualizacion ?? "");
  });
}