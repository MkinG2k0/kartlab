import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Blocks,
  Box,
  Check,
  Copy,
  Download,
  Link2,
  Magnet,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  fmt,
  palette,
  uid,
  type Coord,
  type CustomObjectDef,
  type CustomParamDef,
  type CustomParamKind,
  type CustomSnapPoint,
  type ParamBinding,
  type ParamBindingTargetProp,
} from "@/entities/project";
import {
  createSampleSuspensionDef,
  customDefToCatalogEntry,
  customObjectProject,
  existingCustomBindings,
  exportCustomObjectJson,
  normalizeCustomParams,
  updateCustomObjectScene,
  validateCustomObjectDefDetailed,
} from "@/entities/project/catalog";
import { getCatalogEntry, normalizeObjectParams } from "@/entities/project/catalog";
import Editor from "@/widgets/editor";
import { ObjectPreview3D } from "@/entities/project/ui";
import { Modal } from "@/shared/ui";

type Props = {
  def: CustomObjectDef;
  onSave: (next: CustomObjectDef) => Promise<void>;
  onDuplicate?: (copy: CustomObjectDef) => void;
  onBack: () => void;
};

function BuilderNumber({
  label,
  value,
  unit,
  step = 1,
  min = -1e6,
  max = 1e6,
  integer = false,
  decimals = unit ? 1 : 4,
  onChange,
}: {
  label: string;
  value: number;
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  integer?: boolean;
  decimals?: number;
  onChange: (n: number) => void;
}) {
  const [raw, setRaw] = useState<string>();
  const skip = useRef(false);
  return (
    <label className="number">
      <span>{label}</span>
      <input
        aria-label={label}
        inputMode="decimal"
        value={raw ?? fmt(value, decimals)}
        onChange={(e) => setRaw(e.target.value)}
        onFocus={(e) => {
          skip.current = false;
          e.target.select();
        }}
        onBlur={() => {
          if (!skip.current && raw !== undefined && raw.trim()) {
            const parsed = Number(raw.replace(",", "."));
            if (Number.isFinite(parsed)) {
              const clamped = Math.min(max, Math.max(min, parsed));
              onChange(integer ? Math.round(clamped) : clamped);
            }
          }
          setRaw(undefined);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            skip.current = true;
            e.currentTarget.blur();
          } else if (e.key === "Enter") {
            e.currentTarget.blur();
          } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const delta = (e.key === "ArrowUp" ? 1 : -1) * step;
            const next = Math.min(max, Math.max(min, value + delta));
            setRaw(undefined);
            onChange(integer ? Math.round(next) : Number(next.toFixed(4)));
          }
        }}
      />
      {unit && <em>{unit}</em>}
    </label>
  );
}

function BuilderCoords({
  value,
  onChange,
}: {
  value: Coord;
  onChange: (next: Coord) => void;
}) {
  const labels = ["X", "Y", "Z"] as const;
  return (
    <div className="builder-coords">
      {([0, 1, 2] as const).map((i) => (
        <div key={i} className="builder-coord-cell">
          <BuilderNumber
            label={labels[i]}
            value={value[i]}
            unit="мм"
            step={5}
            onChange={(n) => {
              const next: Coord = [...value];
              next[i] = n;
              onChange(next);
            }}
          />
        </div>
      ))}
    </div>
  );
}

function sanitizeKey(raw: string, existingKeys: Set<string>): string {
  const base =
    raw
      .replace(/[^a-zA-Z0-9_]/g, "_")
      .replace(/^([0-9])/, "_$1")
      .replace(/^_+$/, "param") || "param";
  let k = base;
  let i = 2;
  while (existingKeys.has(k)) {
    k = `${base}_${i}`;
    i++;
  }
  return k;
}

export function ObjectBuilder({
  def: published,
  onSave: publish,
  onDuplicate,
  onBack,
}: Props) {
  const [draft, setDraft] = useState<CustomObjectDef>();
  const [baseDate, setBaseDate] = useState(published.date);
  const [saving, setSaving] = useState(false);
  const rawDef = draft ?? published;
  const def = useMemo(
    () => ({ ...rawDef, bindings: existingCustomBindings(rawDef) }),
    [rawDef],
  );
  const project = useMemo(() => customObjectProject(rawDef), [rawDef]);
  const onSave = (next: CustomObjectDef) => {
    if (!draft) setBaseDate(published.date);
    setDraft(next);
  };
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const selectSceneElements = useCallback((ids: Set<string>) => {
    setSelectedIds(ids);
    if (ids.size) setSelectedPoint(undefined);
  }, []);
  const [selectedPoint, setSelectedPoint] = useState<string>();
  const [showParameters, setShowParameters] = useState(false);
  const [rightTab, setRightTab] = useState<"element" | "params">("params");
  const [testParams, setTestParams] = useState<Record<string, number>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [sceneVersion, setSceneVersion] = useState(0);
  const [confirmSample, setConfirmSample] = useState(false);
  const [notice, setNotice] = useState("");
  const effectiveTestParams = useMemo(
    () => normalizeCustomParams(def, testParams),
    [def, testParams],
  );

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 2600);
    return () => clearTimeout(t);
  }, [notice]);

  const commitDef = (patch: Partial<CustomObjectDef>) => {
    onSave({ ...rawDef, ...patch, date: Date.now() });
  };
  const defError = useMemo(() => validateCustomObjectDefDetailed(def), [def]);
  const selectPoint = (id: string) => {
    setSelectedPoint(id);
    setRightTab("element");
    setShowParameters(true);
  };
  const loadSample = () => {
    onSave({ ...createSampleSuspensionDef(), id: def.id });
    setSceneVersion((n) => n + 1);
    setSelectedPoint(undefined);
    setTestParams({});
    setConfirmSample(false);
    setNotice("Загружен пример: Передняя подвеска");
  };

  const addSnapPoint = () => {
    const existing = def.snapPoints ?? [];
    const sp: CustomSnapPoint = {
      id: uid(),
      label: `Точка ${existing.length + 1}`,
      pos: [0, 0, 0],
    };
    commitDef({ snapPoints: [...existing, sp] });
    selectPoint(sp.id);
  };

  const updateSnapPoint = (id: string, patch: Partial<CustomSnapPoint>) => {
    commitDef({
      snapPoints: (def.snapPoints ?? []).map((sp) =>
        sp.id === id ? { ...sp, ...patch } : sp,
      ),
    });
  };

  const deleteSnapPoint = (id: string) => {
    commitDef({
      snapPoints: (def.snapPoints ?? []).filter((point) => point.id !== id),
      bindings: rawDef.bindings.filter(
        (binding) =>
          binding.targetKind !== "snapPoint" || binding.targetId !== id,
      ),
    });
    if (selectedPoint === id) setSelectedPoint(undefined);
  };

  const addParam = (kind: CustomParamKind) => {
    const keys = new Set(def.paramDefs.map((p) => p.key));
    const baseKey =
      kind === "toggle" ? "show_part" : kind === "choice" ? "variant" : "param";
    const key = sanitizeKey(baseKey, keys);
    const next: CustomParamDef =
      kind === "toggle"
        ? {
            key,
            label: `Наличие элемента ${def.paramDefs.length + 1}`,
            kind: "toggle",
            defaultValue: 1,
            min: 0,
            max: 1,
            step: 1,
            integer: true,
          }
        : kind === "choice"
          ? {
              key,
              label: `Вариант ${def.paramDefs.length + 1}`,
              kind: "choice",
              defaultValue: 1,
              min: 0,
              max: 2,
              step: 1,
              integer: true,
              options: [
                { value: 0, label: "Нет" },
                { value: 1, label: "Стандарт" },
                { value: 2, label: "Усилен." },
              ],
            }
          : {
              key,
              label: `Параметр ${def.paramDefs.length + 1}`,
              kind: "number",
              unit: "мм",
              defaultValue: 0,
              min: -500,
              max: 500,
              step: 5,
            };
    commitDef({ paramDefs: [...def.paramDefs, next] });
    setRightTab("params");
  };

  const promoteToParam = (opts: {
    baseKey: string;
    label: string;
    kind: CustomParamKind;
    unit?: string;
    defaultValue: number;
    min: number;
    max: number;
    step?: number;
    integer?: boolean;
    targetKind: "item" | "part" | "snapPoint";
    targetId: string;
    targetProp: ParamBindingTargetProp;
    mode: "set" | "delta";
  }) => {
    const keys = new Set(def.paramDefs.map((p) => p.key));
    const key = sanitizeKey(opts.baseKey, keys);
    const param: CustomParamDef = {
      key,
      label: opts.label,
      kind: opts.kind,
      ...(opts.unit ? { unit: opts.unit } : {}),
      defaultValue: opts.defaultValue,
      min: opts.min,
      max: opts.max,
      step: opts.step ?? (opts.integer ? 1 : 5),
      ...(opts.integer ? { integer: true } : {}),
    };
    const binding: ParamBinding = {
      id: uid(),
      paramKey: key,
      targetKind: opts.targetKind,
      targetId: opts.targetId,
      targetProp: opts.targetProp,
      mode: opts.mode,
      scale: 1,
      ...(opts.targetProp === "visible" ? { visibleMode: "truthy" } : {}),
    };
    commitDef({
      paramDefs: [...def.paramDefs, param],
      bindings: [...def.bindings, binding],
    });
    setRightTab("params");
    setNotice(`Параметр «${param.label}» вынесен и привязан`);
  };

  const updateParamDef = (oldKey: string, patch: Partial<CustomParamDef>) => {
    const nextDefs = def.paramDefs.map((pd) =>
      pd.key === oldKey ? { ...pd, ...patch } : pd,
    );
    let nextBindings = def.bindings;
    if (patch.key && patch.key !== oldKey) {
      nextBindings = def.bindings.map((b) =>
        b.paramKey === oldKey ? { ...b, paramKey: patch.key! } : b,
      );
    }
    commitDef({ paramDefs: nextDefs, bindings: nextBindings });
  };

  const deleteParamDef = (key: string) => {
    commitDef({
      paramDefs: def.paramDefs.filter((pd) => pd.key !== key),
      bindings: def.bindings.filter((b) => b.paramKey !== key),
    });
  };

  const addBindingForParam = (paramKey: string) => {
    const pd = def.paramDefs.find((x) => x.key === paramKey);
    const firstItem = def.items[0];
    const firstPart = def.parts[0];
    const targetKind = firstItem ? "item" : firstPart ? "part" : "snapPoint";
    const targetId =
      firstItem?.id ?? firstPart?.id ?? def.snapPoints?.[0]?.id ?? "";
    if (!targetId) {
      setNotice("Сначала добавьте хотя бы один элемент в объект");
      return;
    }
    const targetProp: ParamBindingTargetProp =
      pd?.kind === "toggle"
        ? "visible"
        : targetKind === "item"
          ? "posY"
          : targetKind === "part"
            ? "partW"
            : "posY";
    const binding: ParamBinding = {
      id: uid(),
      paramKey,
      targetKind,
      targetId,
      targetProp,
      mode:
        targetProp.startsWith("pos") || targetProp.startsWith("rot")
          ? "delta"
          : "set",
      scale: 1,
      ...(targetProp === "visible" ? { visibleMode: "truthy" } : {}),
    };
    commitDef({ bindings: [...def.bindings, binding] });
  };

  const updateBinding = (id: string, patch: Partial<ParamBinding>) => {
    commitDef({
      bindings: def.bindings.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    });
  };

  const deleteBinding = (id: string) => {
    commitDef({ bindings: def.bindings.filter((b) => b.id !== id) });
  };

  // Target property options helper for a binding
  const getTargetProps = (
    targetKind: "item" | "part" | "snapPoint",
    targetId: string,
  ): { value: ParamBindingTargetProp; label: string }[] => {
    if (targetKind === "item") {
      const it = def.items.find((x) => x.id === targetId);
      const entry = it ? getCatalogEntry(it.type) : null;
      return [
        { value: "visible", label: "Наличие (видимость)" },
        { value: "posX", label: "Позиция X" },
        { value: "posY", label: "Позиция Y" },
        { value: "posZ", label: "Позиция Z" },
        { value: "rotX", label: "Поворот X (°)" },
        { value: "rotY", label: "Поворот Y (°)" },
        { value: "rotZ", label: "Поворот Z (°)" },
        ...(entry?.fields.map((f) => ({
          value: `param:${f.key}` as ParamBindingTargetProp,
          label: `Параметр: ${f.label}`,
        })) ?? []),
      ];
    }
    if (targetKind === "part") {
      const pt = def.parts.find((x) => x.id === targetId);
      const nodeProps: { value: ParamBindingTargetProp; label: string }[] = [];
      if (pt) {
        pt.pts.forEach((_, idx) => {
          nodeProps.push(
            { value: `pt:${idx}:x`, label: `Узел ${idx + 1} · X` },
            { value: `pt:${idx}:y`, label: `Узел ${idx + 1} · Y` },
            { value: `pt:${idx}:z`, label: `Узел ${idx + 1} · Z` },
          );
        });
      }
      return [
        { value: "visible", label: "Наличие (видимость)" },
        {
          value: "partW",
          label: pt?.round ? "Диаметр трубы" : "Ширина профиля",
        },
        ...(pt?.round
          ? []
          : [
              {
                value: "partH" as ParamBindingTargetProp,
                label: "Высота профиля",
              },
            ]),
        { value: "partT", label: "Толщина стенки" },
        { value: "allPtsX", label: "Сдвиг всей трубы X" },
        { value: "allPtsY", label: "Сдвиг всей трубы Y" },
        { value: "allPtsZ", label: "Сдвиг всей трубы Z" },
        ...nodeProps,
      ];
    }
    return [
      { value: "posX", label: "Позиция X" },
      { value: "posY", label: "Позиция Y" },
      { value: "posZ", label: "Позиция Z" },
      { value: "visible", label: "Наличие точки" },
    ];
  };

  const id = selectedIds.size === 1 ? [...selectedIds][0] : undefined;
  const selSnap = def.snapPoints?.find((point) => point.id === selectedPoint);
  const selItem = selSnap
    ? undefined
    : def.items.find((item) => item.id === id);
  const selPart = selSnap
    ? undefined
    : def.parts.find((part) => part.id === id);
  const catalogEntry = useMemo(() => customDefToCatalogEntry(def), [def]);

  return (
    <div className="builder-shell flex h-dvh flex-col overflow-hidden bg-[#101114] text-[#f6f7fa]">
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-[#292c34] bg-[#15171c] px-[14px] py-[10px]">
        <button
          type="button"
          className="btn"
          title="Выйти из конструктора"
          onClick={() => {
            if (
              !draft ||
              window.confirm("Выйти из конструктора без сохранения изменений?")
            )
              onBack();
          }}
        >
          <ArrowLeft />
          Назад
        </button>
        <div className="flex min-w-0 flex-[1_1_320px] items-center gap-2">
          <Blocks size={20} className="text-yellow-400" />
          <input
            className="builder-name-input"
            aria-label="Название пользовательского объекта"
            value={def.name}
            maxLength={70}
            onChange={(e) => commitDef({ name: e.target.value })}
          />
          <input
            className="builder-desc-input"
            aria-label="Короткое описание объекта"
            placeholder="Описание (например: Типовая передняя подвеска)"
            maxLength={120}
            value={def.shortDesc ?? ""}
            onChange={(e) => commitDef({ shortDesc: e.target.value })}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn primary"
            disabled={!draft || Boolean(defError) || saving}
            title={defError ?? "Сохранить шаблон для всех проектов"}
            onClick={async () => {
              if (published.date !== baseDate) {
                setNotice(
                  "Шаблон уже изменён. Откройте свежую версию или сохраните черновик как копию.",
                );
                return;
              }
              setSaving(true);
              try {
                const next = {
                  ...def,
                  date: Math.max(Date.now(), published.date + 1),
                };
                await publish(next);
                setBaseDate(next.date);
                setDraft((current) =>
                  current === draft ? undefined : current,
                );
                setNotice("Шаблон обновлён во всех проектах");
              } catch (error) {
                setNotice(
                  error instanceof Error
                    ? error.message
                    : "Не удалось сохранить шаблон",
                );
              } finally {
                setSaving(false);
              }
            }}
          >
            <Check size={14} />
            Сохранить шаблон
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (def.items.length || def.parts.length) setConfirmSample(true);
              else loadSample();
            }}
          >
            <Sparkles size={16} />
            Пример: Подвеска
          </button>
          {onDuplicate && (
            <button
              type="button"
              className="btn"
              onClick={() =>
                onDuplicate({
                  ...structuredClone(def),
                  id: uid(),
                  name: def.name + " · копия",
                  date: Date.now(),
                })
              }
            >
              <Copy size={16} />
              Дублировать
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => {
              const blob = new Blob([exportCustomObjectJson(def)], {
                type: "application/json",
              });
              const a = document.createElement("a");
              a.download = `${def.name.trim() || "object"}.kartobj.json`;
              a.href = URL.createObjectURL(blob);
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 15000);
            }}
          >
            <Download size={16} />
            Экспорт JSON
          </button>
        </div>
        {(notice || defError) && (
          <span
            role="status"
            className={notice ? "builder-notice" : "builder-warn"}
          >
            {notice || defError}
          </span>
        )}
      </header>

      <Editor
        key={sceneVersion}
        project={project}
        save={(next) => onSave(updateCustomObjectScene(rawDef, next))}
        failed={false}
        back={onBack}
        customObjects={[]}
        onOpenCustomBuilder={() => {}}
        template={{
          points: def.snapPoints,
          showInspector: showParameters,
          toggleInspector: () => setShowParameters((open) => !open),
          onSelection: selectSceneElements,
          leftFooter: (
            <div className="builder-tree-settings">
              <div className="builder-snaps-head">
                <span>Точки привязки (магнит)</span>
                <button type="button" className="btn-xs" onClick={addSnapPoint}>
                  <Plus size={13} />
                  Точка
                </button>
              </div>
              <div className="builder-snaps-list">
                {(def.snapPoints ?? []).map((sp) => {
                  const active = selectedPoint === sp.id;
                  return (
                    <div
                      key={sp.id}
                      className={"builder-row " + (active ? "active" : "")}
                      onClick={() => selectPoint(sp.id)}
                    >
                      <Magnet size={14} className="text-emerald-400" />
                      <span className="builder-row-name">{sp.label}</span>
                      <div
                        className="builder-row-btns"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="danger"
                          title="Удалить точку"
                          onClick={() => deleteSnapPoint(sp.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="builder-accent-box">
                <span className="sub-label">Цвет объекта по умолчанию</span>
                <div className="colors">
                  {palette.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={c === def.defaultColor ? "colored" : ""}
                      style={{ background: c }}
                      onClick={() => {
                        commitDef({ defaultColor: c });
                      }}
                    />
                  ))}
                  <label title="Свой цвет">
                    <input
                      type="color"
                      value={def.defaultColor}
                      onChange={(e) => {
                        commitDef({ defaultColor: e.target.value });
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          ),
          inspector: (
            <div className="builder-inspector">
              {catalogEntry.fields.length > 0 && (
                <button
                  type="button"
                  className="btn wide"
                  onClick={() => setPreviewOpen(true)}
                >
                  <SlidersHorizontal size={15} /> Проверить параметры
                </button>
              )}
              <div className="switch builder-right-tabs">
                <button
                  type="button"
                  className={rightTab === "params" ? "on" : ""}
                  onClick={() => setRightTab("params")}
                >
                  Параметры ({def.paramDefs.length})
                </button>
                <button
                  type="button"
                  className={rightTab === "element" ? "on" : ""}
                  onClick={() => setRightTab("element")}
                >
                  Поля привязки
                </button>
              </div>

              <div className="builder-right-body">
                {rightTab === "params" ? (
                  <div className="builder-params-pane">
                    <div className="builder-param-add-row">
                      <button
                        type="button"
                        className="btn primary"
                        onClick={() => addParam("number")}
                      >
                        <Plus size={15} />
                        Число / размер
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => addParam("toggle")}
                      >
                        <Plus size={15} />
                        Наличие (Да/Нет)
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => addParam("choice")}
                      >
                        <Plus size={15} />
                        Варианты
                      </button>
                    </div>

                    {!def.paramDefs.length && (
                      <div className="rounded-lg border border-dashed border-[#313643] bg-[#1b1e25] p-[14px] text-center text-[12px] leading-[1.5] text-[var(--muted)]">
                        Параметры позволяют менять размеры, положение деталей,
                        толщину труб или включать/выключать узлы при вставке
                        этого объекта в проект.
                        <br />
                        <br />
                        Подсказка: выделите деталь на сцене и откройте «Поля
                        привязки». Нажмите кнопку{" "}
                        <SlidersHorizontal size={13} className="inline" /> рядом
                        с любым её свойством!
                      </div>
                    )}

                    {def.paramDefs.map((pd) => {
                      const bindings = def.bindings.filter(
                        (b) => b.paramKey === pd.key,
                      );
                      return (
                        <div key={pd.key} className="param-def-card">
                          <div className="param-def-head">
                            <input
                              className="field param-def-title"
                              value={pd.label}
                              aria-label="Название параметра"
                              onChange={(e) =>
                                updateParamDef(pd.key, {
                                  label: e.target.value,
                                })
                              }
                            />
                            <button
                              type="button"
                              className="icon danger"
                              title="Удалить параметр"
                              onClick={() => deleteParamDef(pd.key)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>

                          <div className="param-def-meta">
                            <label className="mini-field">
                              <span>Ключ</span>
                              <input
                                className="field"
                                value={pd.key}
                                onChange={(e) => {
                                  const cleaned = e.target.value.replace(
                                    /[^a-zA-Z0-9_]/g,
                                    "",
                                  );
                                  if (
                                    /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(cleaned) &&
                                    !def.paramDefs.some(
                                      (x) => x !== pd && x.key === cleaned,
                                    )
                                  ) {
                                    updateParamDef(pd.key, { key: cleaned });
                                  }
                                }}
                              />
                            </label>
                            <label className="mini-field">
                              <span>Тип</span>
                              <select
                                className="field"
                                value={pd.kind}
                                onChange={(e) => {
                                  const nextKind = e.target
                                    .value as CustomParamKind;
                                  if (nextKind === "toggle") {
                                    updateParamDef(pd.key, {
                                      kind: "toggle",
                                      min: 0,
                                      max: 1,
                                      step: 1,
                                      integer: true,
                                      defaultValue:
                                        pd.defaultValue >= 0.5 ? 1 : 0,
                                    });
                                  } else if (nextKind === "choice") {
                                    updateParamDef(pd.key, {
                                      kind: "choice",
                                      min: 0,
                                      max: 2,
                                      step: 1,
                                      integer: true,
                                      defaultValue: 1,
                                      options: pd.options?.length
                                        ? pd.options
                                        : [
                                            { value: 0, label: "Нет" },
                                            { value: 1, label: "Стандарт" },
                                            { value: 2, label: "Усилен." },
                                          ],
                                    });
                                  } else {
                                    updateParamDef(pd.key, {
                                      kind: "number",
                                      integer: false,
                                    });
                                  }
                                }}
                              >
                                <option value="number">Число</option>
                                <option value="toggle">Да / Нет</option>
                                <option value="choice">Выбор</option>
                              </select>
                            </label>
                            {pd.kind === "number" && (
                              <label className="mini-field">
                                <span>Ед.</span>
                                <input
                                  className="field"
                                  placeholder="мм"
                                  value={pd.unit ?? ""}
                                  onChange={(e) =>
                                    updateParamDef(pd.key, {
                                      unit: e.target.value,
                                    })
                                  }
                                />
                              </label>
                            )}
                          </div>

                          {pd.kind === "number" && (
                            <div className="param-def-bounds">
                              <BuilderNumber
                                label="Умолч."
                                value={pd.defaultValue}
                                step={pd.step ?? 1}
                                decimals={pd.unit ? 1 : 4}
                                onChange={(n) =>
                                  updateParamDef(pd.key, { defaultValue: n })
                                }
                              />
                              <BuilderNumber
                                label="Мин."
                                value={pd.min}
                                step={pd.step ?? 1}
                                decimals={pd.unit ? 1 : 4}
                                onChange={(n) =>
                                  updateParamDef(pd.key, { min: n })
                                }
                              />
                              <BuilderNumber
                                label="Макс."
                                value={pd.max}
                                step={pd.step ?? 1}
                                decimals={pd.unit ? 1 : 4}
                                onChange={(n) =>
                                  updateParamDef(pd.key, { max: n })
                                }
                              />
                              <BuilderNumber
                                label="Шаг"
                                value={pd.step ?? 1}
                                min={0.1}
                                max={1000}
                                step={0.5}
                                onChange={(n) =>
                                  updateParamDef(pd.key, { step: n })
                                }
                              />
                            </div>
                          )}

                          {pd.kind === "toggle" && (
                            <div className="param-toggle-default">
                              <span>По умолчанию:</span>
                              <div className="switch param-toggle-seg">
                                <button
                                  type="button"
                                  className={pd.defaultValue < 0.5 ? "on" : ""}
                                  onClick={() =>
                                    updateParamDef(pd.key, { defaultValue: 0 })
                                  }
                                >
                                  Нет (0)
                                </button>
                                <button
                                  type="button"
                                  className={pd.defaultValue >= 0.5 ? "on" : ""}
                                  onClick={() =>
                                    updateParamDef(pd.key, { defaultValue: 1 })
                                  }
                                >
                                  Да (1)
                                </button>
                              </div>
                            </div>
                          )}

                          {pd.kind === "choice" && (
                            <div className="param-choice-editor">
                              {(pd.options ?? []).map((opt, idx) => (
                                <div key={idx} className="param-choice-row">
                                  <input
                                    type="number"
                                    className="field choice-val"
                                    value={opt.value}
                                    onChange={(e) => {
                                      const nextOpts = [...(pd.options ?? [])];
                                      nextOpts[idx] = {
                                        ...opt,
                                        value: Number(e.target.value),
                                      };
                                      const vals = nextOpts.map((o) => o.value);
                                      updateParamDef(pd.key, {
                                        options: nextOpts,
                                        min: Math.min(...vals),
                                        max: Math.max(...vals),
                                      });
                                    }}
                                  />
                                  <input
                                    className="field flex-1"
                                    value={opt.label}
                                    onChange={(e) => {
                                      const nextOpts = [...(pd.options ?? [])];
                                      nextOpts[idx] = {
                                        ...opt,
                                        label: e.target.value,
                                      };
                                      updateParamDef(pd.key, {
                                        options: nextOpts,
                                      });
                                    }}
                                  />
                                  {(pd.options?.length ?? 0) > 2 && (
                                    <button
                                      type="button"
                                      className="icon danger"
                                      onClick={() => {
                                        const nextOpts = (
                                          pd.options ?? []
                                        ).filter((_, i) => i !== idx);
                                        const vals = nextOpts.map(
                                          (o) => o.value,
                                        );
                                        updateParamDef(pd.key, {
                                          options: nextOpts,
                                          min: Math.min(...vals),
                                          max: Math.max(...vals),
                                        });
                                      }}
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  )}
                                </div>
                              ))}
                              <button
                                type="button"
                                className="btn-xs"
                                onClick={() => {
                                  const nextOpts = [
                                    ...(pd.options ?? []),
                                    {
                                      value: pd.options?.length ?? 0,
                                      label: `Вариант ${(pd.options?.length ?? 0) + 1}`,
                                    },
                                  ];
                                  const vals = nextOpts.map((o) => o.value);
                                  updateParamDef(pd.key, {
                                    options: nextOpts,
                                    min: Math.min(...vals),
                                    max: Math.max(...vals),
                                  });
                                }}
                              >
                                <Plus size={12} />
                                Добавить вариант
                              </button>
                            </div>
                          )}

                          <div className="param-bindings-box">
                            <div className="param-bindings-head">
                              <span>Привязки ({bindings.length})</span>
                              <button
                                type="button"
                                className="btn-xs"
                                onClick={() => addBindingForParam(pd.key)}
                              >
                                <Link2 size={12} />
                                Привязать
                              </button>
                            </div>
                            {bindings.map((b) => {
                              const propOptions = getTargetProps(
                                b.targetKind,
                                b.targetId,
                              );
                              const isVisible = b.targetProp === "visible";
                              return (
                                <div key={b.id} className="binding-row">
                                  <div className="binding-row-top">
                                    <select
                                      className="field"
                                      value={`${b.targetKind}:${b.targetId}`}
                                      onChange={(e) => {
                                        const [tk, tid] = e.target.value.split(
                                          ":",
                                        ) as [
                                          "item" | "part" | "snapPoint",
                                          string,
                                        ];
                                        const nextProps = getTargetProps(
                                          tk,
                                          tid,
                                        );
                                        updateBinding(b.id, {
                                          targetKind: tk,
                                          targetId: tid,
                                          targetProp:
                                            nextProps[0]?.value ?? "posY",
                                        });
                                      }}
                                    >
                                      {def.items.map((it) => (
                                        <option
                                          key={it.id}
                                          value={`item:${it.id}`}
                                        >
                                          Узел: {it.name}
                                        </option>
                                      ))}
                                      {def.parts.map((pt) => (
                                        <option
                                          key={pt.id}
                                          value={`part:${pt.id}`}
                                        >
                                          Труба: {pt.name}
                                        </option>
                                      ))}
                                      {(def.snapPoints ?? []).map((sp) => (
                                        <option
                                          key={sp.id}
                                          value={`snapPoint:${sp.id}`}
                                        >
                                          Точка: {sp.label}
                                        </option>
                                      ))}
                                    </select>
                                    <select
                                      className="field"
                                      value={b.targetProp}
                                      onChange={(e) =>
                                        updateBinding(b.id, {
                                          targetProp: e.target
                                            .value as ParamBindingTargetProp,
                                        })
                                      }
                                    >
                                      {propOptions.map((op) => (
                                        <option key={op.value} value={op.value}>
                                          {op.label}
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      className="icon danger"
                                      title="Удалить привязку"
                                      onClick={() => deleteBinding(b.id)}
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>

                                  {isVisible ? (
                                    <div className="binding-row-sub">
                                      <select
                                        className="field"
                                        value={b.visibleMode ?? "truthy"}
                                        onChange={(e) =>
                                          updateBinding(b.id, {
                                            visibleMode: e.target.value as
                                              "truthy" | "falsy" | "equals",
                                          })
                                        }
                                      >
                                        <option value="truthy">
                                          Показывать когда Да (≥ 0.5)
                                        </option>
                                        <option value="falsy">
                                          Показывать когда Нет (&lt; 0.5)
                                        </option>
                                        <option value="equals">
                                          Показывать при значении =
                                        </option>
                                      </select>
                                      {b.visibleMode === "equals" && (
                                        <BuilderNumber
                                          label="="
                                          value={b.equalsValue ?? 1}
                                          step={1}
                                          onChange={(n) =>
                                            updateBinding(b.id, {
                                              equalsValue: n,
                                            })
                                          }
                                        />
                                      )}
                                    </div>
                                  ) : (
                                    <div className="binding-row-sub">
                                      <select
                                        className="field"
                                        value={b.mode ?? "set"}
                                        onChange={(e) =>
                                          updateBinding(b.id, {
                                            mode: e.target.value as
                                              "set" | "delta" | "expr",
                                          })
                                        }
                                      >
                                        <option value="set">
                                          Задать (val × k + c)
                                        </option>
                                        <option value="delta">
                                          Сдвиг от базы (+ Δ × k)
                                        </option>
                                        <option value="expr">Формула</option>
                                      </select>
                                      {b.mode === "expr" ? (
                                        <input
                                          className="field flex-1"
                                          placeholder="Напр.: reach * 0.85"
                                          value={b.expr ?? ""}
                                          onChange={(e) =>
                                            updateBinding(b.id, {
                                              expr: e.target.value,
                                            })
                                          }
                                        />
                                      ) : (
                                        <>
                                          <BuilderNumber
                                            label="×k"
                                            value={b.scale ?? 1}
                                            step={0.1}
                                            onChange={(n) =>
                                              updateBinding(b.id, { scale: n })
                                            }
                                          />
                                          <BuilderNumber
                                            label="+c"
                                            value={b.offset ?? 0}
                                            step={5}
                                            onChange={(n) =>
                                              updateBinding(b.id, { offset: n })
                                            }
                                          />
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : selSnap || selItem || selPart ? (
                  <div className="builder-elem-pane">
                    {selSnap && (
                      <section className="builder-sec">
                        <label className="sub-label">Название точки</label>
                        <input
                          className="field"
                          aria-label="Название точки"
                          value={selSnap.label}
                          onChange={(e) =>
                            updateSnapPoint(selSnap.id, {
                              label: e.target.value,
                            })
                          }
                        />
                        <BuilderCoords
                          value={selSnap.pos}
                          onChange={(pos) =>
                            updateSnapPoint(selSnap.id, { pos })
                          }
                        />
                      </section>
                    )}
                    <section className="builder-sec">
                      <h3>
                        {selSnap?.label ?? selItem?.name ?? selPart?.name}
                      </h3>
                      {(() => {
                        const targetKind = selSnap
                          ? "snapPoint"
                          : selItem
                            ? "item"
                            : "part";
                        const targetId = (selSnap ?? selItem ?? selPart)!.id;
                        const itemEntry = selItem
                          ? getCatalogEntry(selItem.type)
                          : undefined;
                        const itemParams = selItem
                          ? normalizeObjectParams(selItem.type, selItem.params)
                          : undefined;
                        return getTargetProps(targetKind, targetId).map(
                          ({ label, value }) => {
                            const field = value.startsWith("param:")
                              ? itemEntry?.fields.find(
                                  (f) => f.key === value.slice(6),
                                )
                              : undefined;
                            const toggle = value === "visible";
                            const thickness = value === "partT";
                            const size =
                              value === "partW" ||
                              value === "partH" ||
                              thickness;
                            const rotation = value.startsWith("rot");
                            const defaultValue = field
                              ? (itemParams?.[field.key] ?? 0)
                              : toggle
                                ? 1
                                : thickness
                                  ? (selPart?.t ?? 2)
                                  : value === "partW"
                                    ? (selPart?.w ?? 30)
                                    : value === "partH"
                                      ? (selPart?.h ?? 30)
                                      : 0;
                            return (
                              <button
                                type="button"
                                className="btn wide builder-promote"
                                key={value}
                                title={`Вывести «${label}» в параметры шаблона`}
                                onClick={() =>
                                  promoteToParam({
                                    baseKey:
                                      field?.key ?? value.replaceAll(":", "_"),
                                    label: `${label} · ${selSnap?.label ?? selItem?.name ?? selPart?.name}`,
                                    targetKind,
                                    targetId,
                                    targetProp: value,
                                    defaultValue,
                                    kind:
                                      toggle || field?.kind === "toggle"
                                        ? "toggle"
                                        : "number",
                                    unit:
                                      field?.unit ??
                                      (rotation
                                        ? "°"
                                        : toggle
                                          ? undefined
                                          : "мм"),
                                    min:
                                      field?.min ??
                                      (toggle
                                        ? 0
                                        : thickness
                                          ? 0.2
                                          : size
                                            ? 1
                                            : rotation
                                              ? -180
                                              : -1000),
                                    max:
                                      field?.max ??
                                      (toggle
                                        ? 1
                                        : thickness
                                          ? Math.max(10, defaultValue)
                                          : rotation
                                            ? 180
                                            : 1000),
                                    step: field?.step ?? (thickness ? 0.1 : 1),
                                    integer: toggle || field?.integer,
                                    mode:
                                      toggle || field || size ? "set" : "delta",
                                  })
                                }
                              >
                                <SlidersHorizontal size={14} /> {label}
                              </button>
                            );
                          },
                        );
                      })()}
                    </section>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-[#313643] bg-[#1b1e25] p-[14px] text-center text-[12px] leading-[1.5] text-[var(--muted)]">
                    <Box size={28} strokeWidth={1.3} />
                    <p>Выберите деталь на сцене или точку привязки в дереве.</p>
                  </div>
                )}
              </div>
            </div>
          ),
        }}
      />

      {previewOpen && (
        <Modal
          title="Тест параметров объекта"
          close={() => setPreviewOpen(false)}
          wide
        >
          <ObjectPreview3D
            type="custom"
            customDefinition={def}
            params={effectiveTestParams}
            color={def.defaultColor}
            opacity={1}
          />
          {catalogEntry.fields.length > 0 && (
            <div className="builder-tester">
              <div className="builder-tester-head">
                <span>
                  <SlidersHorizontal size={14} />
                  Тест параметров объекта
                </span>
                <button
                  type="button"
                  className="btn-xs"
                  onClick={() => setTestParams({})}
                >
                  <RotateCcw size={12} />
                  Сбросить
                </button>
              </div>
              <div className="builder-tester-grid">
                {catalogEntry.fields.map((f) => {
                  const val =
                    effectiveTestParams[f.key] ?? catalogEntry.defaults[f.key];
                  if (f.kind === "toggle") {
                    const on = val >= 0.5;
                    return (
                      <div key={f.key} className="tester-item">
                        <span>{f.label}</span>
                        <div className="switch param-toggle-seg">
                          <button
                            type="button"
                            className={!on ? "on" : ""}
                            onClick={() =>
                              setTestParams((prev) => ({ ...prev, [f.key]: 0 }))
                            }
                          >
                            Нет
                          </button>
                          <button
                            type="button"
                            className={on ? "on" : ""}
                            onClick={() =>
                              setTestParams((prev) => ({ ...prev, [f.key]: 1 }))
                            }
                          >
                            Да
                          </button>
                        </div>
                      </div>
                    );
                  }
                  if (f.kind === "choice" && f.options?.length) {
                    return (
                      <div key={f.key} className="tester-item">
                        <span>{f.label}</span>
                        <div className="plate-quick-seg">
                          {f.options.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              className={
                                Math.round(val) === opt.value ? "on" : ""
                              }
                              onClick={() =>
                                setTestParams((prev) => ({
                                  ...prev,
                                  [f.key]: opt.value,
                                }))
                              }
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  }
                  const clamped = Math.min(f.max, Math.max(f.min, val));
                  const pct =
                    f.max > f.min
                      ? ((clamped - f.min) / (f.max - f.min)) * 100
                      : 0;
                  return (
                    <div key={f.key} className="tester-item">
                      <div className="tester-item-top">
                        <span>{f.label}</span>
                        <b>
                          {fmt(val, f.unit ? 1 : 4)} {f.unit ?? ""}
                        </b>
                      </div>
                      <input
                        type="range"
                        className="param-range"
                        min={f.min}
                        max={f.max}
                        step={f.step ?? 1}
                        value={clamped}
                        style={{ "--pct": pct + "%" } as React.CSSProperties}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          setTestParams((prev) => ({
                            ...prev,
                            [f.key]: f.integer ? Math.round(n) : n,
                          }));
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Modal>
      )}

      {confirmSample && (
        <Modal
          title="Загрузить пример «Передняя подвеска»?"
          close={() => setConfirmSample(false)}
        >
          <p>
            Текущие элементы и параметры этого объекта будут заменены готовым
            шаблоном передней подвески.
          </p>
          <div className="actions">
            <button
              type="button"
              className="btn"
              onClick={() => setConfirmSample(false)}
            >
              Отмена
            </button>
            <button type="button" className="btn primary" onClick={loadSample}>
              Загрузить
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
