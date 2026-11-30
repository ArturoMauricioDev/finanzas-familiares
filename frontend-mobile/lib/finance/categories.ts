import {
  BookOpen,
  Briefcase,
  Car,
  Gamepad2,
  Gift,
  HeartPulse,
  Home,
  MoreHorizontal,
  PawPrint,
  Repeat,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Tag,
  Utensils,
  Zap,
  type LucideIcon,
} from "lucide-react-native";

import type { ColorName } from "../generated/tokens";

/** Closed icon catalog — must stay in sync with shared/finance/category-catalog.json. */
export const categoryIcons: Record<string, LucideIcon> = {
  home: Home,
  utensils: Utensils,
  car: Car,
  "heart-pulse": HeartPulse,
  "book-open": BookOpen,
  "gamepad-2": Gamepad2,
  zap: Zap,
  "shopping-bag": ShoppingBag,
  repeat: Repeat,
  "paw-print": PawPrint,
  briefcase: Briefcase,
  sparkles: Sparkles,
  tag: Tag,
  "rotate-ccw": RotateCcw,
  gift: Gift,
  "more-horizontal": MoreHorizontal,
};

export interface ColorRoleTokens {
  background: ColorName;
  foreground: ColorName;
}

/** Token-backed container pairs for the closed set of color roles. */
export const colorRoleTokens: Record<string, ColorRoleTokens> = {
  primary: { background: "primaryContainer", foreground: "onPrimaryContainer" },
  secondary: { background: "secondaryContainer", foreground: "onSecondaryContainer" },
  tertiary: { background: "tertiaryContainer", foreground: "onTertiaryContainer" },
  error: { background: "errorContainer", foreground: "onErrorContainer" },
  success: { background: "successContainer", foreground: "onSuccessContainer" },
  warning: { background: "warningContainer", foreground: "onWarningContainer" },
};

export function getCategoryIcon(icon: string): LucideIcon {
  return categoryIcons[icon] ?? Tag;
}

export function getColorRoleTokens(color: string): ColorRoleTokens {
  return colorRoleTokens[color] ?? colorRoleTokens.primary;
}