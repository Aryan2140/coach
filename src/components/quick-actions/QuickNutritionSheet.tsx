'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Flame,
  ImagePlus,
  RotateCcw,
  ScanBarcode,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { CoachAiIcon } from '@/components/ui/CoachAiIcon';
import { BarcodeScannerOverlay } from '@/components/nutrition/BarcodeScannerOverlay';
import { MacroInputsGrid } from '@/components/nutrition/MacroInputsGrid';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import {
  computeBarcodePortionMacros,
  type BarcodeLookupResult,
  type BarcodeProductNutrition,
} from '@/lib/barcodeLookup';
import {
  compressImageFileToBase64,
  type CompressedPhotoResult,
} from '@/lib/imageCompression';
import {
  readClientMacroEstimateCache,
  writeClientMacroEstimateCache,
} from '@/lib/macroEstimateCache';
import type { ImageAnalysisMode } from '@/lib/macroEstimator';
import {
  displayEnergyFromKcal,
  kcalFromDisplayEnergy,
  sanitizeMicrosRecord,
} from '@/lib/macroHelpers';
import {
  computeMealTotals,
  MEAL_SLOT_LABELS,
} from '@/lib/nutrition';
import { logCustomNutritionEntry } from '@/lib/nutritionMutations';
import { getTodayIsoDate } from '@/lib/schedule';
import { createClient } from '@/lib/supabase/client';
import type { Meal } from '@/types/database';

type NutritionSheetTab = 'saved' | 'custom' | 'describe' | 'totals';

interface BreakdownItem {
  item: string;
  portion: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

const SERVING_PRESETS = [0.5, 1, 1.5, 2] as const;
const GRAM_PRESETS = [50, 100, 150, 200] as const;

function formatKb(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
}

function QuickNutritionBody({
  defaultTab,
  onClose,
}: {
  defaultTab: NutritionSheetTab;
  onClose: () => void;
}) {
  void defaultTab;
  const { userId, meals, mealIngredients, foodItems, upsertNutritionLog } =
    useAppData();
  const { preferences } = usePreferences();

  const [nutritionTab, setNutritionTab] =
    useState<NutritionSheetTab>('describe');
  const [macroLabel, setMacroLabel] = useState('');
  const [macroEnergy, setMacroEnergy] = useState(500);
  const [macroProtein, setMacroProtein] = useState(40);
  const [macroCarbs, setMacroCarbs] = useState(50);
  const [macroFat, setMacroFat] = useState(15);
  const [macroMicros, setMacroMicros] = useState<Record<string, number>>({});
  const [macroEstimated, setMacroEstimated] = useState(false);
  const [mealDescription, setMealDescription] = useState('');
  const [estimating, setEstimating] = useState(false);
  const [estimateBreakdown, setEstimateBreakdown] = useState<BreakdownItem[]>([]);
  const [estimateFibre, setEstimateFibre] = useState<number>(0);
  const [hasEstimate, setHasEstimate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Camera / Photo Upload state (kept strictly in memory, never saved to disk/gallery/storage)
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [photoDraft, setPhotoDraft] = useState<CompressedPhotoResult | null>(null);
  const [photoMode, setPhotoMode] = useState<ImageAnalysisMode>('food');
  const [compressingPhoto, setCompressingPhoto] = useState(false);

  // Live Barcode Scanner + Product Review state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeProduct, setBarcodeProduct] =
    useState<BarcodeProductNutrition | null>(null);
  const [barcodeFallback, setBarcodeFallback] = useState<{
    barcode: string;
    reason: string;
    productName?: string;
  } | null>(null);
  const [portionMode, setPortionMode] = useState<'servings' | 'grams'>('grams');
  const [portionAmount, setPortionAmount] = useState<number>(100);

  const todayIso = getTodayIsoDate();

  const foodById = useMemo(
    () => new Map(foodItems.map((f) => [f.id, f])),
    [foodItems]
  );

  const mealSummaries = useMemo(
    () =>
      meals.map((meal) => {
        const ings = mealIngredients
          .filter((i) => i.meal_id === meal.id)
          .map((i) => ({
            quantity: Number(i.quantity) || 1,
            foodItem: foodById.get(i.food_item_id)!,
          }))
          .filter((i) => Boolean(i.foodItem));
        return {
          meal,
          totals: computeMealTotals(ings),
        };
      }),
    [foodById, mealIngredients, meals]
  );

  const barcodeComputed = useMemo(() => {
    if (!barcodeProduct) return null;
    return computeBarcodePortionMacros(barcodeProduct, portionMode, portionAmount);
  }, [barcodeProduct, portionAmount, portionMode]);

  const openPhotoPicker = (mode: ImageAnalysisMode) => {
    setError(null);
    setPhotoMode(mode);
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
      photoInputRef.current.click();
    }
  };

  const handlePhotoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCompressingPhoto(true);
    setError(null);
    try {
      const compressed = await compressImageFileToBase64(file);
      setPhotoDraft(compressed);
      if (photoMode !== 'barcode_portion') {
        setBarcodeFallback(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not process this photo. Try retaking or choosing another image.'
      );
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoDraft(null);
    if (photoMode === 'barcode_portion') {
      setPhotoMode('food');
    }
  };

  const handleBarcodeDetected = async (barcode: string) => {
    setScannerOpen(false);
    setBarcodeLoading(true);
    setBarcodeFallback(null);
    setBarcodeProduct(null);
    setPhotoDraft(null);
    setError(null);

    try {
      const res = await fetch(
        `/api/barcode-lookup?barcode=${encodeURIComponent(barcode)}`,
        { method: 'GET' }
      );
      const data = (await res.json().catch(() => null)) as
        | (BarcodeLookupResult & { error?: string })
        | null;

      if (!res.ok) {
        setBarcodeFallback({
          barcode,
          reason:
            (data && typeof data.error === 'string' && data.error) ||
            'Could not look up this barcode right now.',
        });
        return;
      }

      if (data?.found && data.product) {
        setBarcodeProduct(data.product);
        if (data.product.serving_quantity && data.product.serving_quantity > 0) {
          setPortionMode('servings');
          setPortionAmount(1);
        } else {
          setPortionMode('grams');
          setPortionAmount(100);
        }
      } else {
        setBarcodeFallback({
          barcode,
          productName: data?.productName,
          reason:
            data?.reason ||
            'Product not found or missing nutrition facts in our databases.',
        });
      }
    } catch {
      setBarcodeFallback({
        barcode,
        reason: 'Unable to reach barcode database. Snap the nutrition label instead.',
      });
    } finally {
      setBarcodeLoading(false);
    }
  };

  const handleApplyBarcodeToEstimate = () => {
    if (!barcodeProduct || !barcodeComputed) return;
    const label = barcodeProduct.brand
      ? `${barcodeProduct.brand} ${barcodeProduct.product_name}`
      : barcodeProduct.product_name;

    applyEstimatePayload({
      meal_name: label.slice(0, 80),
      kcal: barcodeComputed.kcal,
      protein_g: barcodeComputed.protein_g,
      carbs_g: barcodeComputed.carbs_g,
      fat_g: barcodeComputed.fat_g,
      fibre_g: barcodeComputed.fibre_g,
      breakdown: [
        {
          item: label.slice(0, 80),
          portion: barcodeComputed.portionLabel,
          kcal: barcodeComputed.kcal,
          protein_g: barcodeComputed.protein_g,
          carbs_g: barcodeComputed.carbs_g,
          fat_g: barcodeComputed.fat_g,
        },
      ],
    });
    setMacroEstimated(false);
    setBarcodeProduct(null);
  };

  const handleQuickSavedMeal = async (
    meal: Meal,
    totals: ReturnType<typeof computeMealTotals>
  ) => {
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const created = await logCustomNutritionEntry(supabase, userId, {
        logged_date: todayIso,
        entry_type: 'meal_log',
        meal_id: meal.id,
        label: meal.name,
        energy_kcal: totals.energy_kcal,
        protein_g: totals.protein_g,
        carbs_g: totals.carbs_g,
        fat_g: totals.fat_g,
        micros: totals.micros,
        is_estimated: false,
      });
      upsertNutritionLog(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log meal.');
    } finally {
      setSaving(false);
    }
  };

  const applyEstimatePayload = (data: {
    meal_name?: string;
    kcal?: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
    fibre_g?: number;
    breakdown?: BreakdownItem[];
  }) => {
    setMacroLabel(data.meal_name || 'Estimated Meal');
    setMacroEnergy(
      displayEnergyFromKcal(
        Number(data.kcal) || 0,
        preferences.primary_energy_unit
      )
    );
    setMacroProtein(Number(data.protein_g) || 0);
    setMacroCarbs(Number(data.carbs_g) || 0);
    setMacroFat(Number(data.fat_g) || 0);
    setEstimateFibre(Number(data.fibre_g) || 0);
    setMacroMicros(
      Number(data.fibre_g) > 0 ? { fibre: Number(data.fibre_g) } : {}
    );
    setEstimateBreakdown(Array.isArray(data.breakdown) ? data.breakdown : []);
    setMacroEstimated(true);
    setHasEstimate(true);
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        const el = document.getElementById('estimate-macro-result');
        el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };

  const handleEstimateMacros = async () => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const trimmed = mealDescription.trim();
    const hasPhoto = Boolean(photoDraft);
    if (!trimmed && !hasPhoto) {
      setError('Enter a meal description or attach a photo to estimate macros.');
      return;
    }

    const useBarcodeContext = Boolean(
      barcodeProduct && photoDraft && photoMode === 'barcode_portion'
    );

    // Client LRU cache is strictly for text-only requests
    if (!hasPhoto && !useBarcodeContext && trimmed) {
      const cached = readClientMacroEstimateCache(trimmed);
      if (cached) {
        setError(null);
        applyEstimatePayload(cached);
        return;
      }
    }

    setEstimating(true);
    setError(null);
    try {
      const res = await fetch('/api/estimate-macros', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: trimmed || undefined,
          imageBase64: photoDraft?.base64,
          imageMimeType: photoDraft?.mimeType,
          imageMode: photoDraft ? photoMode : undefined,
          barcodeContext: useBarcodeContext && barcodeProduct
            ? {
                product_name: barcodeProduct.product_name,
                brand: barcodeProduct.brand,
                serving_size: barcodeProduct.serving_size,
                serving_quantity: barcodeProduct.serving_quantity,
                serving_unit: barcodeProduct.serving_unit,
                kcal_per_100g: barcodeProduct.kcal_per_100g,
                protein_per_100g: barcodeProduct.protein_per_100g,
                carbs_per_100g: barcodeProduct.carbs_per_100g,
                fat_per_100g: barcodeProduct.fat_per_100g,
                fibre_per_100g: barcodeProduct.fibre_per_100g,
              }
            : undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          (data && typeof data.error === 'string' && data.error) ||
            'Unable to estimate macros right now. You can still log macros manually.'
        );
        return;
      }

      if (data && typeof data === 'object') {
        if (!hasPhoto && !useBarcodeContext && trimmed) {
          writeClientMacroEstimateCache(trimmed, data);
        }
        applyEstimatePayload(data);
        // Discard image immediately from client memory after receiving JSON estimate
        setPhotoDraft(null);
        if (useBarcodeContext) {
          setBarcodeProduct(null);
          setPhotoMode('food');
        }
        setBarcodeFallback(null);
      }
    } catch {
      setError('Unable to estimate macros right now. You can still log macros manually.');
    } finally {
      setEstimating(false);
    }
  };

  const handleQuickCustomNutrition = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const baseKcal = kcalFromDisplayEnergy(
        macroEnergy,
        preferences.primary_energy_unit
      );
      const micros = sanitizeMicrosRecord(
        {
          ...macroMicros,
          ...(nutritionTab === 'describe' && estimateFibre > 0
            ? { fibre: estimateFibre }
            : {}),
        },
        preferences.custom_nutrients ?? []
      );
      const defaultLabel =
        nutritionTab === 'totals'
          ? 'Daily Totals Adjustment'
          : nutritionTab === 'describe'
            ? 'Estimated Meal'
            : 'Custom Meal';

      const created = await logCustomNutritionEntry(supabase, userId, {
        logged_date: todayIso,
        entry_type: 'macro_log',
        label: macroLabel.trim() || defaultLabel,
        energy_kcal: baseKcal,
        protein_g: Math.max(0, macroProtein || 0),
        carbs_g: Math.max(0, macroCarbs || 0),
        fat_g: Math.max(0, macroFat || 0),
        micros,
        is_estimated: nutritionTab === 'describe' ? macroEstimated : macroEstimated,
      });

      upsertNutritionLog(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log macros.');
    } finally {
      setSaving(false);
    }
  };

  const canEstimate =
    !estimating && !compressingPhoto && (Boolean(mealDescription.trim()) || Boolean(photoDraft));

  return (
    <>
      <div className="grid grid-cols-4 rounded-xl bg-control border border-line p-1 gap-1">
        {(
          [
            { id: 'custom', label: 'Quick' },
            { id: 'describe', label: 'Describe' },
            { id: 'totals', label: 'Totals' },
            { id: 'saved', label: 'Saved' },
          ] as const
        ).map((tab) => {
          const active = nutritionTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setError(null);
                setNutritionTab(tab.id);
              }}
              className={`h-9 rounded-lg text-[12px] transition-colors touch-manipulation ${
                active
                  ? 'bg-surface border border-accent/40 text-accent font-semibold'
                  : 'border border-transparent text-muted font-medium hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger"
        >
          {error}
        </div>
      )}

      {nutritionTab === 'saved' ? (
        <div className="space-y-2 max-h-[52dvh] overflow-y-auto pr-0.5">
          {mealSummaries.length === 0 ? (
            <div className="rounded-xl bg-canvas border border-dashed border-line-strong p-4 text-center text-[13px] text-muted">
              No saved meals yet. Build one in Nutrition.
            </div>
          ) : (
            mealSummaries.map(({ meal, totals }) => (
              <button
                key={meal.id}
                type="button"
                disabled={saving}
                onClick={() => handleQuickSavedMeal(meal, totals)}
                className="w-full min-h-12 text-left rounded-xl bg-canvas border border-line hover:border-accent/45 p-3 flex items-center justify-between gap-2 transition-colors active:scale-[0.99] disabled:opacity-50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-accent shrink-0" />
                    <span className="text-[14px] font-semibold text-ink truncate">
                      {meal.name}
                    </span>
                  </div>
                  <div className="text-[12px] text-muted mt-0.5 tabular-nums">
                    {MEAL_SLOT_LABELS[meal.meal_slot]} · P {Math.round(totals.protein_g)}g · C{' '}
                    {Math.round(totals.carbs_g)}g · F {Math.round(totals.fat_g)}g
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <UnitDisplay
                    type="energy"
                    value={totals.energy_kcal}
                    className="text-[12px]"
                  />
                  <Check className="w-4 h-4 text-accent" />
                </div>
              </button>
            ))
          )}
        </div>
      ) : nutritionTab === 'describe' ? (
        <form onSubmit={handleQuickCustomNutrition} className="space-y-3">
          {/* Hidden file input for Camera / Photo Upload (never writes to gallery or server storage) */}
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handlePhotoFileChange(e)}
            className="hidden"
            aria-hidden="true"
          />

          {/* Compact Action Row: Photo / Label + Live Barcode Scanner */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="describe-photo-btn"
              disabled={compressingPhoto || estimating}
              onClick={() => openPhotoPicker('food')}
              className="h-10 px-3 rounded-xl bg-control border border-line hover:border-accent/50 text-ink text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Camera className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
              <span className="truncate">
                {compressingPhoto ? 'Preparing…' : 'Photo / Label'}
              </span>
            </button>

            <button
              type="button"
              data-testid="describe-barcode-btn"
              disabled={barcodeLoading || estimating}
              onClick={() => {
                setError(null);
                setScannerOpen(true);
              }}
              className="h-10 px-3 rounded-xl bg-control border border-line hover:border-accent/50 text-ink text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <ScanBarcode className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
              <span className="truncate">
                {barcodeLoading ? 'Looking up…' : 'Scan Barcode'}
              </span>
            </button>
          </div>

          {/* Graceful Fallback Card for Missing or Incomplete Barcode Products */}
          {barcodeFallback && (
            <div
              data-testid="barcode-fallback-card"
              className="rounded-xl bg-control border border-line-strong p-3 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-ink">
                    {barcodeFallback.productName || `Barcode ${barcodeFallback.barcode}`}
                  </p>
                  <p className="text-[11px] text-muted mt-0.5">
                    {barcodeFallback.reason}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBarcodeFallback(null)}
                  aria-label="Dismiss barcode notice"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => openPhotoPicker('nutrition_label')}
                  className="h-10 px-3 rounded-xl bg-accent text-on-accent text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>Snap Nutrition Label</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBarcodeFallback(null);
                    setNutritionTab('custom');
                  }}
                  className="h-10 px-3 rounded-xl bg-surface border border-line text-ink text-[12px] font-medium hover:border-line-strong"
                >
                  Enter Manually
                </button>
              </div>
            </div>
          )}

          {/* Barcode Product Review & Portion Selection Card */}
          {barcodeProduct && barcodeComputed && (
            <div
              data-testid="barcode-review-card"
              className="rounded-xl bg-control border border-accent/40 p-3 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[14px] font-semibold text-ink truncate">
                      {barcodeProduct.product_name}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-accent-tint text-accent text-[10px] font-semibold">
                      Barcode
                    </span>
                  </div>
                  <p className="text-[11px] text-muted tabular-nums mt-0.5">
                    {barcodeProduct.brand ? `${barcodeProduct.brand} · ` : ''}
                    Per 100{barcodeProduct.serving_unit}: {Math.round(barcodeProduct.kcal_per_100g)} kcal · P
                    {barcodeProduct.protein_per_100g} C{barcodeProduct.carbs_per_100g} F
                    {barcodeProduct.fat_per_100g}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBarcodeProduct(null);
                    if (photoMode === 'barcode_portion') {
                      setPhotoDraft(null);
                      setPhotoMode('food');
                    }
                  }}
                  aria-label="Clear scanned product"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-ink shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Servings vs Grams/ml Toggle */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface border border-line">
                <button
                  type="button"
                  disabled={!barcodeProduct.serving_quantity}
                  onClick={() => {
                    setPortionMode('servings');
                    setPortionAmount(1);
                  }}
                  className={`h-8 rounded-lg text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                    portionMode === 'servings'
                      ? 'bg-accent text-on-accent'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Servings
                  {barcodeProduct.serving_quantity
                    ? ` (${barcodeProduct.serving_quantity}${barcodeProduct.serving_unit})`
                    : ''}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPortionMode('grams');
                    setPortionAmount(barcodeProduct.serving_quantity || 100);
                  }}
                  className={`h-8 rounded-lg text-[11px] font-semibold transition-colors ${
                    portionMode === 'grams'
                      ? 'bg-accent text-on-accent'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Exact {barcodeProduct.serving_unit === 'ml' ? 'ml' : 'Grams'}
                </button>
              </div>

              {/* Quick Preset Chips */}
              <div className="grid grid-cols-4 gap-1.5">
                {(portionMode === 'servings' ? SERVING_PRESETS : GRAM_PRESETS).map(
                  (preset) => {
                    const active = Math.abs(portionAmount - preset) < 0.001;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPortionAmount(preset)}
                        className={`h-9 rounded-lg border text-[12px] font-semibold tabular-nums transition-colors ${
                          active
                            ? 'bg-accent-tint border-accent text-accent'
                            : 'bg-surface border-line text-ink hover:border-line-strong'
                        }`}
                      >
                        {portionMode === 'servings'
                          ? `${preset}x`
                          : `${preset}${barcodeProduct.serving_unit}`}
                      </button>
                    );
                  }
                )}
              </div>

              {/* Exact Numeric Input + Live Scaled Summary */}
              <div className="flex items-center justify-between gap-2 rounded-xl bg-surface border border-line px-3 h-11">
                <label
                  htmlFor="barcode-portion-amount"
                  className="text-[12px] font-medium text-muted"
                >
                  {portionMode === 'servings'
                    ? 'Servings'
                    : `Amount (${barcodeProduct.serving_unit})`}
                </label>
                <input
                  id="barcode-portion-amount"
                  type="number"
                  inputMode="decimal"
                  step={portionMode === 'servings' ? 0.25 : 5}
                  min={0}
                  max={5000}
                  value={portionAmount}
                  onChange={(e) =>
                    setPortionAmount(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-24 bg-transparent text-right text-[14px] font-semibold text-ink tabular-nums focus:outline-none"
                />
              </div>

              <div className="rounded-lg bg-surface/80 border border-line px-3 py-2 flex items-center justify-between text-[12px] tabular-nums">
                <span className="text-muted">{barcodeComputed.portionLabel}</span>
                <span className="font-semibold text-ink">
                  {barcodeComputed.kcal} kcal · P{barcodeComputed.protein_g} C
                  {barcodeComputed.carbs_g} F{barcodeComputed.fat_g}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => openPhotoPicker('barcode_portion')}
                  className="h-10 px-2.5 rounded-xl bg-surface border border-line hover:border-accent/50 text-ink text-[12px] font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="truncate">Snap Plate Photo</span>
                </button>
                <button
                  type="button"
                  disabled={portionAmount <= 0}
                  onClick={handleApplyBarcodeToEstimate}
                  className="h-10 px-3 rounded-xl bg-accent text-on-accent text-[12px] font-semibold disabled:opacity-50"
                >
                  Use Portion
                </button>
              </div>
            </div>
          )}

          {/* Full In-Modal Image Preview with Retake / Remove / Confirm & Send */}
          {photoDraft && (
            <div
              data-testid="photo-preview-card"
              className="rounded-xl bg-control border border-accent/40 p-2.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-accent">
                  {photoMode === 'barcode_portion' && barcodeProduct
                    ? `Portion photo for ${barcodeProduct.product_name}`
                    : photoMode === 'nutrition_label'
                      ? 'Nutrition label ready'
                      : 'Photo ready for Gemini'}
                </span>
                <span className="text-muted tabular-nums">
                  {photoDraft.width}×{photoDraft.height} · {formatKb(photoDraft.byteLength)}
                </span>
              </div>

              <div className="w-full rounded-lg overflow-hidden bg-canvas border border-line flex items-center justify-center max-h-56">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoDraft.previewDataUrl}
                  alt="Captured meal preview"
                  className="w-full max-h-56 object-contain"
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={estimating}
                  onClick={handleRemovePhoto}
                  className="h-9 rounded-lg bg-surface border border-line text-muted hover:text-danger text-[12px] font-medium inline-flex items-center justify-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
                <button
                  type="button"
                  disabled={estimating}
                  onClick={() => openPhotoPicker(photoMode)}
                  className="h-9 rounded-lg bg-surface border border-line text-ink hover:border-line-strong text-[12px] font-medium inline-flex items-center justify-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retake</span>
                </button>
                <button
                  type="button"
                  disabled={estimating}
                  onClick={() => void handleEstimateMacros()}
                  className="h-9 rounded-lg bg-accent text-on-accent text-[12px] font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50"
                >
                  <CoachAiIcon className="w-3.5 h-3.5" />
                  <span>{estimating ? 'Sending…' : 'Confirm'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Optional Text Prompt */}
          <div className="space-y-2">
            <label
              htmlFor="describe-meal-input"
              className="block text-[12px] font-medium text-muted"
            >
              {photoDraft ? 'Add Optional Note (optional)' : 'Describe Meal'}
            </label>
            <textarea
              id="describe-meal-input"
              rows={2}
              maxLength={499}
              value={mealDescription}
              onChange={(e) => setMealDescription(e.target.value)}
              placeholder={
                photoDraft
                  ? 'Optional context, e.g. "half the bowl" or "cooked in 1 tbsp olive oil"…'
                  : '200g chicken breast, 150g cooked basmati rice, 1 tbsp olive oil…'
              }
              className="w-full rounded-xl bg-control border border-line px-3 py-2 text-[13px] text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent resize-none"
            />
            <button
              type="button"
              disabled={!canEstimate}
              onClick={() => void handleEstimateMacros()}
              className="w-full h-10 rounded-xl bg-control border border-line hover:border-accent/45 text-ink text-[13px] font-semibold transition-colors disabled:opacity-50"
            >
              {estimating
                ? 'Estimating…'
                : photoDraft
                  ? 'Confirm & Estimate Macros'
                  : 'Estimate Macros'}
            </button>
          </div>

          {hasEstimate && (
            <div id="estimate-macro-result" className="space-y-3 pt-2 border-t border-line">
              {estimateBreakdown.length > 0 && (
                <div className="rounded-xl bg-control border border-line p-2.5 space-y-1.5 max-h-28 overflow-y-auto overscroll-y-contain">
                  {estimateBreakdown.map((b, idx) => (
                    <div
                      key={`${b.item}-${idx}`}
                      className="flex items-center justify-between gap-2 text-[11px] tabular-nums"
                    >
                      <span className="text-ink truncate">
                        {b.item}{' '}
                        <span className="text-muted">({b.portion})</span>
                      </span>
                      <span className="text-muted shrink-0">
                        {b.kcal} kcal · P{b.protein_g} C{b.carbs_g} F{b.fat_g}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl bg-control border border-line px-3 py-2">
                <label
                  htmlFor="describe-meal-label"
                  className="block text-[11px] font-medium text-muted mb-0.5"
                >
                  Meal Name
                </label>
                <input
                  id="describe-meal-label"
                  type="text"
                  value={macroLabel}
                  onChange={(e) => setMacroLabel(e.target.value)}
                  maxLength={80}
                  className="w-full bg-transparent text-[14px] font-medium text-ink focus:outline-none"
                />
              </div>

              <MacroInputsGrid
                idPrefix="describe-nut"
                ariaLabelPrefix="Estimated meal"
                primaryEnergyUnit={preferences.primary_energy_unit}
                energy={macroEnergy}
                onEnergyChange={setMacroEnergy}
                protein={macroProtein}
                onProteinChange={setMacroProtein}
                carbs={macroCarbs}
                onCarbsChange={setMacroCarbs}
                fat={macroFat}
                onFatChange={setMacroFat}
              />

              <div className="flex items-center justify-between gap-3 rounded-xl bg-control border border-line px-3 h-11">
                <label
                  htmlFor="describe-fibre"
                  className="text-[12px] font-medium text-muted"
                >
                  Fibre (g)
                </label>
                <input
                  id="describe-fibre"
                  type="number"
                  inputMode="decimal"
                  step={0.1}
                  min={0}
                  value={estimateFibre}
                  onChange={(e) =>
                    setEstimateFibre(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-20 bg-transparent text-right text-[13px] font-semibold text-ink tabular-nums focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full h-12 rounded-xl bg-accent text-on-accent text-[14px] font-semibold hover:brightness-105 transition-transform active:scale-[0.99] disabled:opacity-60"
              >
                {saving ? 'Logging…' : 'Log Meal'}
              </button>
            </div>
          )}
        </form>
      ) : (
        <form onSubmit={handleQuickCustomNutrition} className="space-y-3">
          {nutritionTab === 'custom' && (
            <div className="rounded-xl bg-canvas border border-line px-3 py-2.5 min-h-12">
              <label
                htmlFor="quick-nutrition-label"
                className="block text-[12px] font-medium text-muted mb-1"
              >
                Label
              </label>
              <input
                id="quick-nutrition-label"
                type="text"
                value={macroLabel}
                onChange={(e) => setMacroLabel(e.target.value)}
                placeholder="Post-workout shake"
                maxLength={80}
                className="w-full bg-transparent text-[14px] text-ink focus:outline-none"
              />
            </div>
          )}

          <MacroInputsGrid
            idPrefix="quick-nut"
            ariaLabelPrefix="Quick nutrition"
            primaryEnergyUnit={preferences.primary_energy_unit}
            energy={macroEnergy}
            onEnergyChange={setMacroEnergy}
            protein={macroProtein}
            onProteinChange={setMacroProtein}
            carbs={macroCarbs}
            onCarbsChange={setMacroCarbs}
            fat={macroFat}
            onFatChange={setMacroFat}
            customNutrients={preferences.custom_nutrients ?? []}
            microValues={macroMicros}
            onMicroChange={(key, val) =>
              setMacroMicros((prev) => ({ ...prev, [key]: val }))
            }
          />

          <label className="min-h-12 flex items-center gap-2.5 rounded-xl bg-canvas border border-line px-3.5 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={macroEstimated}
              onChange={(e) => setMacroEstimated(e.target.checked)}
              className="w-4 h-4 rounded accent-[var(--accent-coral)]"
            />
            <span className="text-[13px] text-ink">Estimated values</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-positive text-on-positive text-[14px] font-semibold transition-transform active:scale-95 disabled:opacity-50"
          >
            {saving ? 'Logging…' : 'Log Entry'}
          </button>
        </form>
      )}

      <BarcodeScannerOverlay
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => void handleBarcodeDetected(code)}
      />
    </>
  );
}

export function QuickNutritionSheet({
  isOpen,
  openNonce,
  defaultTab,
  onClose,
}: {
  isOpen: boolean;
  openNonce: number;
  defaultTab: NutritionSheetTab;
  onClose: () => void;
}) {
  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Log Macros"
      icon={<Flame className="w-4 h-4 text-danger" />}
      bodyClassName="flex-1 overflow-y-auto p-4 space-y-4"
    >
      <QuickNutritionBody
        key={openNonce}
        defaultTab={defaultTab}
        onClose={onClose}
      />
    </ModalSheet>
  );
}
