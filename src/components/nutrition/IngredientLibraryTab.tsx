'use client';

import React, { useMemo, useState } from 'react';
import { Edit3, Package, Plus, Search, Share2, Trash2 } from 'lucide-react';
import { OverflowMenu } from '@/components/ui/OverflowMenu';
import { SmartEmptyState } from '@/components/ui/SmartEmptyState';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import type { FoodItem } from '@/types/database';

export function IngredientLibraryTab({
  foodItems,
  onNewIngredient,
  onEditIngredient,
  onDeleteIngredient,
  onOpenImport,
}: {
  foodItems: FoodItem[];
  onNewIngredient: () => void;
  onEditIngredient: (item: FoodItem) => void;
  onDeleteIngredient: (id: string) => void;
  onOpenImport: () => void;
}) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return foodItems;
    return foodItems.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.brand ?? '').toLowerCase().includes(q)
    );
  }, [foodItems, search]);

  return (
    <section className="rounded-2xl bg-surface border border-line p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-ink tabular-nums">
          Ingredients ({foodItems.length})
        </span>
        <div className="flex items-center gap-2">
          <OverflowMenu
            ariaLabel="Ingredient import and export options"
            items={[
              {
                id: 'import-export',
                label: 'Import / Export JSON',
                icon: <Share2 className="w-4 h-4 text-positive" />,
                onSelect: onOpenImport,
              },
            ]}
          />
          <button
            type="button"
            onClick={onNewIngredient}
            className="h-12 px-3.5 rounded-xl bg-accent text-on-accent text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      {foodItems.length > 0 && (
        <div className="relative">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Search ingredients"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved food items…"
            className="w-full h-12 pl-10 pr-3 rounded-xl bg-elevated border border-line text-[13px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent"
          />
        </div>
      )}

      {foodItems.length === 0 ? (
        <SmartEmptyState
          compact
          icon={<Package className="w-4 h-4" />}
          title="No items yet"
          actions={[
            {
              label: 'Add Item',
              variant: 'primary',
              icon: <Plus className="w-4 h-4" />,
              onClick: onNewIngredient,
            },
            {
              label: 'Import JSON',
              variant: 'outline',
              icon: <Share2 className="w-4 h-4 text-positive" />,
              onClick: onOpenImport,
            },
          ]}
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl bg-elevated border border-dashed border-line-strong p-4 text-[13px] text-muted text-center">
          No matching ingredients.
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((fi) => (
            <div
              key={fi.id}
              className="rounded-xl bg-elevated border border-line pl-3.5 pr-1.5 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-[14px] font-medium text-ink truncate">
                  {fi.name}
                  {fi.brand ? (
                    <span className="text-muted font-normal"> · {fi.brand}</span>
                  ) : null}
                </div>
                <div className="text-[12px] text-muted tabular-nums">
                  {fi.serving_size}
                  {fi.serving_unit} · P {Math.round(fi.protein_g)}g C{' '}
                  {Math.round(fi.carbs_g)}g F {Math.round(fi.fat_g)}g
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <UnitDisplay
                  type="energy"
                  value={Number(fi.energy_kcal)}
                  className="text-[12px]"
                />
                <OverflowMenu
                  ariaLabel={`Actions for ${fi.name}`}
                  items={[
                    {
                      id: 'edit',
                      label: 'Edit Item',
                      icon: <Edit3 className="w-4 h-4" />,
                      onSelect: () => onEditIngredient(fi),
                    },
                    {
                      id: 'delete',
                      label: 'Delete Item',
                      icon: <Trash2 className="w-4 h-4" />,
                      tone: 'danger',
                      onSelect: () => onDeleteIngredient(fi.id),
                    },
                  ]}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
