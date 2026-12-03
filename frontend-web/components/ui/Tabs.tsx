"use client";

import { useRef } from "react";

import { cn } from "@/lib/cn";

export interface TabItem {
  id: string;
  label: string;
}

export function Tabs({
  items,
  activeId,
  onChange,
  label,
}: {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  label: string;
}) {
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const ids = items.map((item) => item.id);

  const select = (id: string) => {
    onChange(id);
    tabRefs.current[id]?.focus();
  };

  const move = (currentId: string, delta: number) => {
    const index = ids.indexOf(currentId);
    if (index === -1 || ids.length === 0) return;
    const nextIndex = (index + delta + ids.length) % ids.length;
    select(ids[nextIndex]);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, id: string) => {
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        move(id, 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        move(id, -1);
        break;
      case "Home":
        event.preventDefault();
        if (ids.length > 0) select(ids[0]);
        break;
      case "End":
        event.preventDefault();
        if (ids.length > 0) select(ids[ids.length - 1]);
        break;
      default:
        break;
    }
  };

  return (
    <div role="tablist" aria-label={label} className="flex gap-1 border-b border-outline-variant">
      {items.map((item) => {
        const selected = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(node) => {
              tabRefs.current[item.id] = node;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => handleKeyDown(event, item.id)}
            className={cn(
              "relative min-h-12 px-4 text-label-large transition-colors",
              selected ? "text-primary" : "text-on-surface-variant hover:text-on-surface",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            )}
          >
            {item.label}
            {selected ? <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary" /> : null}
          </button>
        );
      })}
    </div>
  );
}