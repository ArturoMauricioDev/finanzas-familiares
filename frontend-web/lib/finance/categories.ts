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
} from "lucide-react";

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

/** Token-backed container pairs for the closed set of color roles. */
export const colorRoleClasses: Record<string, string> = {
  primary: "bg-primary-container text-on-primary-container",
  secondary: "bg-secondary-container text-on-secondary-container",
  tertiary: "bg-tertiary-container text-on-tertiary-container",
  error: "bg-error-container text-on-error-container",
  success: "bg-success-container text-on-success-container",
  warning: "bg-warning-container text-on-warning-container",
};

export function getCategoryIcon(icon: string): LucideIcon {
  return categoryIcons[icon] ?? Tag;
}

export function getColorRoleClasses(color: string): string {
  return colorRoleClasses[color] ?? colorRoleClasses.primary;
}