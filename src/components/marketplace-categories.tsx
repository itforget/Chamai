import { useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import type { Category, MarketplaceData } from "@/modules/marketplace/types";
import { CategoryIcon } from "./category-icon";

export function MarketplaceCategories({
  categories,
  selected,
  onSelect,
}: {
  categories: MarketplaceData["categories"];
  selected: Category | "all";
  onSelect: (category: Category | "all") => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <section className="py-10 sm:py-12" aria-labelledby="categories-title">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2
            id="categories-title"
            className="font-display text-2xl font-extrabold leading-tight tracking-tight text-balance text-forest sm:text-3xl"
          >
            Um cuidado para cada necessidade
          </h2>
          <p className="mt-2 text-sm text-copy sm:text-base">
            Escolha uma categoria e veja quem pode ajudar.
          </p>
        </div>
        {selected !== "all" && (
          <button
            type="button"
            className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2 text-sm font-bold text-forest transition-colors hover:bg-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-3"
            onClick={() => onSelect("all")}
          >
            Limpar seleção
          </button>
        )}
      </div>
      <div
        id="service-categories"
        className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6"
      >
        {categories.map((category, index) => (
          <button
            type="button"
            key={category.id}
            aria-pressed={selected === category.id}
            onClick={() => onSelect(category.id)}
            className={`${index >= 4 && !expanded && selected !== category.id ? "hidden md:flex" : "flex"} motion-reveal group min-h-24 min-w-0 flex-col items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-3 focus-visible:ring-offset-2 ${selected === category.id ? "border-forest-3 bg-mint text-forest" : "border-line bg-paper text-forest hover:border-forest-3 hover:bg-mint/40"}`}
            style={{ animationDelay: `${index * 45}ms` }}
          >
            <span aria-hidden="true">
              <CategoryIcon category={category.id} size={25} />
            </span>
            <span className="flex w-full items-center justify-between gap-2 text-sm font-bold leading-snug">
              <span>{category.label}</span>
              <ArrowRight
                aria-hidden="true"
                size={15}
                className="shrink-0 text-forest-3"
              />
            </span>
          </button>
        ))}
      </div>
      {categories.length > 4 && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="service-categories"
          onClick={() => setExpanded((value) => !value)}
          className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-paper px-3 text-sm font-bold text-forest transition-colors hover:bg-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-3 focus-visible:ring-offset-2 md:hidden"
        >
          {expanded
            ? "Mostrar menos categorias"
            : `Ver todas as categorias (${categories.length})`}
          <ChevronDown
            aria-hidden="true"
            size={17}
            className={`transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`}
          />
        </button>
      )}
    </section>
  );
}
