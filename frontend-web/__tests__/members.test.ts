import { memberRoleRank, sortMembersByRole } from "@/lib/members";

type Row = { rol_familiar: string | null | undefined; nombre_visualizacion: string | null };

const row = (rol_familiar: Row["rol_familiar"], nombre_visualizacion: string): Row => ({
  rol_familiar,
  nombre_visualizacion,
});

describe("sortMembersByRole", () => {
  it("orders by the family hierarchy", () => {
    const members = [
      row("otro", "Marta"),
      row("sobrino", "Nico"),
      row("tio", "Luis"),
      row("abuelo", "Raúl"),
      row("hija", "Eva"),
      row("madre", "Ana"),
      row("padre", "Beto"),
    ];

    expect(sortMembersByRole(members, "es").map((m) => m.rol_familiar)).toEqual([
      "padre",
      "madre",
      "hija",
      "abuelo",
      "tio",
      "sobrino",
      "otro",
    ]);
  });

  it("breaks ties alphabetically, ignoring case and accents", () => {
    const members = [row("hijo", "Ángel"), row("hijo", "beatriz"), row("hijo", "Carlos")];

    expect(sortMembersByRole(members, "es").map((m) => m.nombre_visualizacion)).toEqual([
      "Ángel",
      "beatriz",
      "Carlos",
    ]);
  });

  it("keeps members without a role at the end", () => {
    const members = [row(null, "Zoe"), row("otro", "Ana"), row(undefined, "Beto")];

    expect(sortMembersByRole(members, "es").map((m) => m.nombre_visualizacion)).toEqual([
      "Ana",
      "Beto",
      "Zoe",
    ]);
    expect(memberRoleRank(null)).toBe(8);
  });
});