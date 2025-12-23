import { useState, useEffect } from "react";
import { useRoute, Link } from "wouter";
import { useDataset, useOptimizeDataset } from "@/hooks/use-datasets";
import { PageHeader } from "@/components/PageHeader";
import { OptimizationResults } from "@/components/OptimizationResults";
import { CategoryLeaderboard } from "@/components/CategoryLeaderboard";
import { ArrowLeft, Loader2, Sparkles, Plus, Minus, Trash2, Check, Settings2, RefreshCw, Eye, Pencil, BarChart3 } from "lucide-react";
import { OptimizationRequest, OptimizationResult, FieldAnalysisItem, CategoryOptimizationResult } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "@shared/routes";

interface FieldInfo {
  name: string;
  type: "string" | "number" | "boolean" | "mixed";
  sampleValue: any;
  uniqueValues?: string[];
  isNumeric: boolean;
}

function analyzeFields(records: any[]): FieldInfo[] {
  if (records.length === 0) return [];

  const firstRecord = records[0].data || records[0];
  const fields = new Map<string, FieldInfo>();

  Object.keys(firstRecord).forEach(key => {
    const values = records
      .map(r => (r.data || r)[key])
      .filter(v => v !== null && v !== undefined && v !== "");

    if (values.length === 0) return;

    // Check if numeric - a field is numeric if it's a number type or can be parsed as number
    const numericValues = values.filter(v => typeof v === "number" || (!isNaN(Number(v)) && String(v).trim() !== ""));
    const isNumeric = numericValues.length > 0 && numericValues.length === values.length;
    
    const isBoolean = values.every(v => typeof v === "boolean" || v === "true" || v === "false");

    let type: FieldInfo["type"] = "string";
    if (isBoolean) type = "boolean";
    else if (isNumeric) type = "number";
    else if (values.some(v => typeof v !== "string")) type = "mixed";

    const uniqueValues = values.length <= 20
      ? Array.from(new Set(values.map(v => String(v)))).sort()
      : undefined;

    fields.set(key, {
      name: key,
      type,
      sampleValue: values[0],
      uniqueValues,
      isNumeric
    });
  });

  return Array.from(fields.values());
}

export default function DatasetDetails() {
  const [, params] = useRoute("/datasets/:id");
  const id = parseInt(params?.id || "0");
  const { data: dataset, isLoading: isDatasetLoading, error: datasetError } = useDataset(id);
  const optimizeMutation = useOptimizeDataset(id);
  const { toast } = useToast();
  const [records, setRecords] = useState<any[]>([]);
  const [fields, setFields] = useState<FieldInfo[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);

  const [weightKey, setWeightKey] = useState("");
  const [filters, setFilters] = useState<{key: string, value: string, operator: "eq" | "neq" | "gt" | "lt"}[]>([]);
  const [compositionField, setCompositionField] = useState("");
  const [compositionBounds, setCompositionBounds] = useState<Record<string, number>>({});
  const [multiRecordCorrelator, setMultiRecordCorrelator] = useState<string[]>([]);
  const [limit, setLimit] = useState<number>(10);
  const [result, setResult] = useState<OptimizationResult | null>(null);
  const [categoryResult, setCategoryResult] = useState<CategoryOptimizationResult | null>(null);
  const [categoryCompareEnabled, setCategoryCompareEnabled] = useState(false);
  const [categoryCompareField, setCategoryCompareField] = useState("");
  const [fieldAnalysis, setFieldAnalysis] = useState<FieldAnalysisItem[]>([]);
  const [displayFieldNames, setDisplayFieldNames] = useState<Set<string>>(new Set());
  const [isExtracting, setIsExtracting] = useState(false);
  const [showDataSettings, setShowDataSettings] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState("");
  const [isSavingName, setIsSavingName] = useState(false);

  useEffect(() => {
    if (id && !loadingRecords) {
      setLoadingRecords(true);
      Promise.all([
        fetch(api.datasets.getRecords.path.replace(":id", String(id))).then(r => r.json()),
        fetch(api.datasets.getFieldAnalysis.path.replace(":id", String(id))).then(r => r.json()).catch(() => []),
        fetch(api.datasets.getDisplayFields.path.replace(":id", String(id))).then(r => r.json()).catch(() => [])
      ])
        .then(async ([recordsData, analysisData, displayData]) => {
          setRecords(recordsData);
          setFields(analyzeFields(recordsData));
          
          // If no field analysis exists, trigger extraction automatically
          if ((!analysisData || analysisData.length === 0) && recordsData.length > 0) {
            try {
              const res = await fetch(api.datasets.extractFields.path.replace(":id", String(id)), { method: "POST" });
              analysisData = await res.json();
            } catch (err) {
              console.error("Failed to extract fields:", err);
            }
          }
          
          setFieldAnalysis(analysisData || []);
          const displaySet = new Set((displayData as any[]).map(d => d.fieldName));
          setDisplayFieldNames(displaySet);
          setLoadingRecords(false);
        })
        .catch(() => setLoadingRecords(false));
    }
  }, [id]);

  if (isDatasetLoading) return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (datasetError || !dataset) return <div className="text-center py-20 text-destructive">Dataset not found</div>;

  const addFilter = () => {
    setFilters([...filters, { key: "", value: "", operator: "eq" }]);
  };

  const removeFilter = (index: number) => {
    setFilters(filters.filter((_, i) => i !== index));
  };

  const updateFilter = (index: number, field: string, value: any) => {
    const newFilters = [...filters];
    // @ts-ignore
    newFilters[index][field] = value;
    setFilters(newFilters);
  };

  const handleToggleDisplayField = (fieldName: string) => {
    const newSet = new Set(displayFieldNames);
    if (newSet.has(fieldName)) {
      newSet.delete(fieldName);
    } else {
      newSet.add(fieldName);
    }
    setDisplayFieldNames(newSet);
  };

  // Auto-save display fields (called during optimization)
  const saveDisplayFields = async () => {
    if (displayFieldNames.size === 0) return;
    try {
      await fetch(api.datasets.updateDisplayFields.path.replace(":id", String(id)), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fieldNames: Array.from(displayFieldNames) })
      });
    } catch (err) {
      // Silent fail - display fields are a preference, not critical
    }
  };

  // Rename dataset
  const handleSaveName = async () => {
    if (!editedName.trim() || editedName === dataset?.name) {
      setIsEditingName(false);
      return;
    }
    setIsSavingName(true);
    try {
      await fetch(api.datasets.update.path.replace(":id", String(id)), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editedName.trim() })
      });
      toast({ title: "Dataset renamed", description: `Now called "${editedName.trim()}"` });
      // Refresh the page data
      window.location.reload();
    } catch (err) {
      toast({ title: "Error", description: "Failed to rename dataset", variant: "destructive" });
    } finally {
      setIsSavingName(false);
      setIsEditingName(false);
    }
  };

  // Extract fields manually
  const extractFields = async () => {
    setIsExtracting(true);
    try {
      const res = await fetch(api.datasets.extractFields.path.replace(":id", String(id)), { method: "POST" });
      const analysisData = await res.json();
      setFieldAnalysis(analysisData || []);
      toast({ title: "Fields extracted", description: `Found ${analysisData.length} fields` });
    } catch (err) {
      toast({ title: "Error", description: "Failed to extract fields", variant: "destructive" });
    } finally {
      setIsExtracting(false);
    }
  };

  // Get numeric fields for Goal selection - prefer server analysis, but always have local fallback
  const serverNumeric = fieldAnalysis.filter(f => f.dataType === "numeric");
  const serverCategorical = fieldAnalysis.filter(f => f.dataType === "categorical");
  const localNumeric = fields.filter(f => f.isNumeric).map(f => ({ fieldName: f.name, dataType: "numeric" as const, metadata: {} }));
  const localCategorical = fields.filter(f => !f.isNumeric).map(f => ({ fieldName: f.name, dataType: "categorical" as const, metadata: { distinctValues: f.uniqueValues || [], count: f.uniqueValues?.length || 0 } }));
  
  // Use server data if it has useful content, otherwise use local analysis
  const numericFields = serverNumeric.length > 0 ? serverNumeric : localNumeric;
  const categoricalFields = serverCategorical.length > 0 ? serverCategorical : localCategorical;
  
  // Calculate total slots for Team Balance indicator
  const totalSlots = Object.values(compositionBounds).reduce((sum, count) => sum + count, 0);

  const handleCompositionFieldChange = (fieldName: string) => {
    setCompositionField(fieldName);
    setCompositionBounds({});
    
    // Initialize bounds with zeros for each distinct value
    const analysis = fieldAnalysis.find(f => f.fieldName === fieldName);
    if (analysis && analysis.dataType === "categorical") {
      const distinctValues = (analysis.metadata as any).distinctValues || [];
      const newBounds: Record<string, number> = {};
      distinctValues.forEach((v: string) => {
        newBounds[v] = 0;
      });
      setCompositionBounds(newBounds);
    }
  };

  const handleCompositionBoundChange = (value: string, count: number) => {
    setCompositionBounds(prev => ({
      ...prev,
      [value]: Math.max(0, count)
    }));
  };

  const handleOptimize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weightKey) {
      toast({ title: "Validation Error", description: "Please select a field to maximize", variant: "destructive" });
      return;
    }

    // Validate category comparison configuration
    if (categoryCompareEnabled) {
      if (!categoryCompareField) {
        toast({ title: "Validation Error", description: "Please select a category field to compare", variant: "destructive" });
        return;
      }
      // Warn if category field is the same as composition field
      if (compositionField && categoryCompareField === compositionField) {
        toast({ title: "Configuration Warning", description: "Category comparison field is the same as group balance field. Results may be limited.", variant: "default" });
      }
    }

    // Auto-save display fields before optimizing
    await saveDisplayFields();

    const payload: OptimizationRequest = {
      weightKey,
      filters: filters.filter(f => f.key && f.value),
      multiRecordCorrelator: multiRecordCorrelator.length > 0 ? multiRecordCorrelator : undefined,
      limit: limit || undefined,
    };

    // Add composition bounds if configured
    if (compositionField) {
      const requiredValues = Object.entries(compositionBounds)
        .filter(([_, count]) => count > 0)
        .flatMap(([value, count]) => Array(count).fill(value));
      
      if (requiredValues.length > 0) {
        payload.constraints = {
          key: compositionField,
          requiredValues
        };
      }
    }

    // Add category comparison if enabled
    if (categoryCompareEnabled && categoryCompareField) {
      payload.categoryCompare = {
        field: categoryCompareField,
        topN: 5
      };
    }

    try {
      const res = await optimizeMutation.mutateAsync(payload);
      
      // Check if this is a category comparison result by checking for the categoryField property
      if ('categoryField' in res && 'rankings' in res) {
        const catResult: CategoryOptimizationResult = {
          categoryField: res.categoryField,
          rankings: res.rankings,
          bestCategory: res.bestCategory,
          bestScore: res.bestScore
        };
        setCategoryResult(catResult);
        setResult(null);
        toast({ 
          title: "Category Comparison Complete", 
          description: `Best: ${catResult.bestCategory} with score ${catResult.bestScore.toFixed(2)}` 
        });
      } else if ('totalWeight' in res) {
        const optResult: OptimizationResult = {
          totalWeight: res.totalWeight,
          selectedRecords: res.selectedRecords,
          missingConstraints: res.missingConstraints
        };
        setResult(optResult);
        setCategoryResult(null);
        toast({ title: "Optimization Complete", description: `Found optimal solution with score ${optResult.totalWeight}` });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <Link href="/">
        <button className="flex items-center text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors" data-testid="link-back">
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to datasets
        </button>
      </Link>

      {/* Editable Dataset Header */}
      <div className="mb-8">
        {isEditingName ? (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={editedName}
              onChange={e => setEditedName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') handleSaveName();
                if (e.key === 'Escape') setIsEditingName(false);
              }}
              autoFocus
              className="text-2xl font-bold bg-transparent border-b-2 border-primary focus:outline-none px-1"
              data-testid="input-dataset-name"
            />
            <button
              onClick={handleSaveName}
              disabled={isSavingName}
              className="px-3 py-1 text-sm rounded bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              data-testid="button-save-name"
            >
              {isSavingName ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
            </button>
            <button
              onClick={() => setIsEditingName(false)}
              className="px-3 py-1 text-sm rounded bg-muted hover:bg-muted/80"
              data-testid="button-cancel-name"
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold">{dataset.name}</h1>
            <button
              onClick={() => {
                setEditedName(dataset.name);
                setIsEditingName(true);
              }}
              className="p-1 rounded hover:bg-muted transition-colors"
              title="Rename dataset"
              data-testid="button-edit-name"
            >
              <Pencil className="h-4 w-4 text-muted-foreground" />
            </button>
          </div>
        )}
        <p className="text-muted-foreground mt-1">{dataset.description || `${records.length} records`}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Config Form */}
        <div className="lg:col-span-1 space-y-4">
          {/* Data Settings - Collapsible */}
          <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => setShowDataSettings(!showDataSettings)}
              className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-muted/50 transition-colors"
              data-testid="button-toggle-data-settings"
            >
              <div className="flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">Data Settings</span>
                <span className="text-xs text-muted-foreground">({fieldAnalysis.length} fields)</span>
              </div>
              <span className={`text-muted-foreground transition-transform ${showDataSettings ? 'rotate-180' : ''}`}>
                {showDataSettings ? '−' : '+'}
              </span>
            </button>
            
            <AnimatePresence>
              {showDataSettings && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="border-t border-border overflow-hidden"
                >
                  <div className="p-4 space-y-4">
                    {/* Extract Fields Header */}
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium">{numericFields.length} numeric, {categoricalFields.length} categorical</span>
                      </div>
                      <button
                        type="button"
                        onClick={extractFields}
                        disabled={isExtracting}
                        className="flex items-center gap-1 px-2 py-1 text-xs rounded bg-muted hover:bg-muted/80 transition-colors disabled:opacity-50"
                        data-testid="button-extract-fields"
                      >
                        {isExtracting ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3 w-3" />
                        )}
                        Re-extract
                      </button>
                    </div>

                    {/* Field List with Details - 2 columns */}
                    <div className="grid grid-cols-2 gap-1.5 max-h-72 overflow-y-auto">
                      {fields.map(field => {
                        const analysis = fieldAnalysis.find(f => f.fieldName === field.name);
                        const isSelected = displayFieldNames.has(field.name);
                        const metadata = analysis?.metadata as any || {};
                        
                        return (
                          <button
                            key={field.name}
                            type="button"
                            onClick={() => handleToggleDisplayField(field.name)}
                            className={`text-left p-1.5 rounded-md border transition-colors ${
                              isSelected
                                ? 'bg-primary/10 border-primary/30'
                                : 'bg-muted/30 border-border hover:bg-muted/50'
                            }`}
                            data-testid={`chip-display-${field.name}`}
                          >
                            <div className="flex items-center gap-1">
                              {isSelected && <Check className="h-2.5 w-2.5 flex-shrink-0 text-primary" />}
                              <span className={`text-[10px] font-medium truncate ${isSelected ? 'text-primary' : 'text-foreground'}`}>
                                {field.name}
                              </span>
                              <span className={`text-[8px] px-1 py-0.5 rounded flex-shrink-0 ml-auto ${
                                field.isNumeric 
                                  ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400' 
                                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                              }`}>
                                {field.type}
                              </span>
                            </div>
                            <div className="text-[9px] text-muted-foreground truncate mt-0.5">
                              {field.isNumeric && metadata.min !== undefined && metadata.max !== undefined ? (
                                <span>Range: {metadata.min} - {metadata.max}</span>
                              ) : metadata.count ? (
                                <span>{metadata.count} unique values</span>
                              ) : field.uniqueValues ? (
                                <span>{field.uniqueValues.length} unique values</span>
                              ) : null}
                            </div>
                            <div className="text-[9px] text-muted-foreground/70 italic mt-0.5">
                              {field.uniqueValues && field.uniqueValues.length >= 3 ? (
                                <span>{field.uniqueValues.slice(0, 3).join(", ")}{field.uniqueValues.length > 3 ? ", ..." : ""}</span>
                              ) : field.uniqueValues && field.uniqueValues.length > 0 ? (
                                <span>{field.uniqueValues.join(", ")}</span>
                              ) : metadata.distinctValues && metadata.distinctValues.length >= 3 ? (
                                <span>{metadata.distinctValues.slice(0, 3).join(", ")}{metadata.distinctValues.length > 3 ? ", ..." : ""}</span>
                              ) : metadata.distinctValues && metadata.distinctValues.length > 0 ? (
                                <span>{metadata.distinctValues.join(", ")}</span>
                              ) : (
                                <span className="truncate">{String(field.sampleValue).slice(0, 25)}{String(field.sampleValue).length > 25 ? "..." : ""}</span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    
                    <p className="text-[10px] text-muted-foreground mt-2">
                      <Eye className="h-3 w-3 inline mr-1" />
                      {displayFieldNames.size} fields selected for display
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="bg-card border border-border rounded-xl p-6 shadow-sm sticky top-6">
            <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Build Your Selection
            </h2>
            
            <form onSubmit={handleOptimize} className="space-y-5">
              {/* Step 1: Goal - Field Chips */}
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold text-primary">1</span>
                  <label className="text-sm font-semibold">Goal</label>
                </div>
                <p className="text-xs text-muted-foreground mb-2">Which value should we maximize?</p>
                {numericFields.length > 0 ? (
                  <div className="grid grid-cols-2 gap-1">
                    {numericFields.map(field => (
                      <button
                        key={field.fieldName}
                        type="button"
                        onClick={() => setWeightKey(field.fieldName)}
                        className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border text-xs transition-colors ${
                          weightKey === field.fieldName
                            ? 'bg-primary/10 border-primary/30 text-primary'
                            : 'bg-muted/50 border-border text-muted-foreground hover:bg-muted'
                        }`}
                        data-testid={`chip-goal-${field.fieldName}`}
                      >
                        {weightKey === field.fieldName && <Check className="h-3 w-3 flex-shrink-0" />}
                        <span className="truncate">{field.fieldName}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground italic">No numeric fields found</p>
                )}

                {/* Category Comparison Toggle */}
                <div className="mt-3 pt-3 border-t border-border/50">
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryCompareEnabled(!categoryCompareEnabled);
                      if (!categoryCompareEnabled) {
                        setCategoryCompareField("");
                      }
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-md border text-xs transition-colors ${
                      categoryCompareEnabled
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400'
                        : 'bg-muted/50 border-border text-muted-foreground hover:bg-muted'
                    }`}
                    data-testid="toggle-category-compare"
                  >
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-4 w-4" />
                      <span className="font-medium">Compare Categories</span>
                    </div>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                      categoryCompareEnabled 
                        ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400' 
                        : 'bg-muted text-muted-foreground'
                    }`}>
                      {categoryCompareEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  
                  <AnimatePresence>
                    {categoryCompareEnabled && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <p className="text-[10px] text-muted-foreground mt-2 mb-1.5">
                          Find which category value produces the best result
                        </p>
                        <div className="grid grid-cols-2 gap-1">
                          {categoricalFields.map(field => (
                            <button
                              key={field.fieldName}
                              type="button"
                              onClick={() => setCategoryCompareField(field.fieldName)}
                              className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border text-xs transition-colors ${
                                categoryCompareField === field.fieldName
                                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400'
                                  : 'bg-muted/50 border-border text-muted-foreground hover:bg-muted'
                              }`}
                              data-testid={`chip-category-${field.fieldName}`}
                            >
                              {categoryCompareField === field.fieldName && <Check className="h-3 w-3 flex-shrink-0" />}
                              <span className="truncate">{field.fieldName}</span>
                            </button>
                          ))}
                        </div>
                        {categoryCompareField && (
                          <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1.5">
                            Will show top 5 {categoryCompareField} values ranked by {weightKey || 'score'}
                          </p>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <div className="w-full h-px bg-border" />

              {/* Step 2: Constraints (Team Balance + Dedupe) */}
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold text-primary">2</span>
                  <label className="text-sm font-semibold">Constraints</label>
                  <span className="text-xs text-muted-foreground">(optional)</span>
                </div>

                {/* Team Balance */}
                <div className="mb-3">
                  <p className="text-xs text-muted-foreground mb-2">Group balance: how many from each category?</p>
                  <select 
                    value={compositionField}
                    onChange={e => handleCompositionFieldChange(e.target.value)}
                    className="w-full px-2 py-1.5 text-sm rounded-lg bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:outline-none"
                    data-testid="select-composition-field"
                  >
                    <option value="">No grouping</option>
                    {categoricalFields.map(f => (
                      <option key={f.fieldName} value={f.fieldName}>
                        {f.fieldName} ({(f.metadata as any).count} values)
                      </option>
                    ))}
                  </select>
                  
                  {compositionField && Object.keys(compositionBounds).length > 0 && (
                    <>
                      <div className="flex items-center justify-between mt-2 mb-1">
                        <span className="text-xs text-muted-foreground">Set counts per group</span>
                        <span className={`text-xs font-medium ${totalSlots > 0 ? 'text-primary' : 'text-muted-foreground'}`}>
                          {totalSlots} of {limit} slots
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1 max-h-32 overflow-y-auto p-1">
                        {Object.entries(compositionBounds).map(([value, count]) => (
                          <div 
                            key={value} 
                            className={`flex items-center gap-0.5 rounded-full border text-xs ${
                              count > 0 
                                ? 'bg-primary/10 border-primary/30 text-primary' 
                                : 'bg-muted/50 border-border text-muted-foreground'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleCompositionBoundChange(value, count - 1)}
                              className="w-6 h-6 flex-shrink-0 flex items-center justify-center rounded-full hover:bg-background/50"
                              data-testid={`button-minus-${value}`}
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="flex-1 truncate text-center font-medium" title={value}>{value}</span>
                            <input
                              type="number"
                              min="0"
                              value={count}
                              onChange={e => handleCompositionBoundChange(value, parseInt(e.target.value) || 0)}
                              className="w-7 flex-shrink-0 text-center text-xs font-semibold bg-transparent border-none focus:outline-none focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleCompositionBoundChange(value, count + 1)}
                              className="w-6 h-6 flex-shrink-0 flex items-center justify-center rounded-full hover:bg-background/50"
                              data-testid={`button-plus-${value}`}
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Avoid Duplicates */}
                <div className="pt-2 border-t border-border/50">
                  <p className="text-xs text-muted-foreground mb-2">Dedupe key: unique record identifier</p>
                  {fields.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">No fields available</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-1">
                      {fields.map((field: { name: string }) => (
                        <button
                          key={field.name}
                          type="button"
                          onClick={() => {
                            if (multiRecordCorrelator.includes(field.name)) {
                              setMultiRecordCorrelator(multiRecordCorrelator.filter((f: string) => f !== field.name));
                            } else {
                              setMultiRecordCorrelator([...multiRecordCorrelator, field.name]);
                            }
                          }}
                          className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border text-xs transition-colors ${
                            multiRecordCorrelator.includes(field.name)
                              ? 'bg-primary/10 border-primary/30 text-primary'
                              : 'bg-muted/50 border-border text-muted-foreground hover:bg-muted'
                          }`}
                          data-testid={`chip-dedupe-${field.name}`}
                        >
                          {multiRecordCorrelator.includes(field.name) && <Check className="h-3 w-3 flex-shrink-0" />}
                          <span className="truncate">{field.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {multiRecordCorrelator.length > 0 && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Key: {multiRecordCorrelator.join(" + ")}
                    </p>
                  )}
                </div>
              </div>

              <div className="w-full h-px bg-border" />

              {/* Step 3: Filters + Settings */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-primary">3</span>
                    <label className="text-sm font-semibold">Filters</label>
                    <span className="text-xs text-muted-foreground">(optional)</span>
                  </div>
                  <button type="button" onClick={addFilter} className="text-xs text-primary font-medium hover:underline flex items-center" data-testid="button-add-filter">
                    <Plus className="h-3 w-3 mr-1" /> Add
                  </button>
                </div>
                <div className="space-y-2">
                  <AnimatePresence>
                    {filters.map((filter, idx) => (
                      <motion.div 
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        key={idx} 
                        className="flex gap-1"
                      >
                        <select
                          value={filter.key}
                          onChange={e => updateFilter(idx, 'key', e.target.value)}
                          className="flex-1 px-2 py-1 text-xs rounded bg-background border border-border"
                          data-testid={`select-filter-field-${idx}`}
                        >
                          <option value="">Field...</option>
                          {fields.map(f => (
                            <option key={f.name} value={f.name}>{f.name}</option>
                          ))}
                        </select>
                        <select
                           value={filter.operator}
                           onChange={e => updateFilter(idx, 'operator', e.target.value)}
                           className="w-12 px-1 py-1 text-xs rounded bg-background border border-border"
                        >
                          <option value="eq">=</option>
                          <option value="neq">!=</option>
                          <option value="gt">&gt;</option>
                          <option value="lt">&lt;</option>
                        </select>
                        <input 
                          placeholder="Value"
                          value={filter.value}
                          onChange={e => updateFilter(idx, 'value', e.target.value)}
                          className="flex-1 px-2 py-1 text-xs rounded bg-background border border-border"
                          data-testid={`input-filter-value-${idx}`}
                        />
                        <button type="button" onClick={() => removeFilter(idx)} className="text-muted-foreground hover:text-destructive" data-testid={`button-remove-filter-${idx}`}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  {filters.length === 0 && (
                    <p className="text-xs text-muted-foreground italic">No filters - all records will be considered.</p>
                  )}
                </div>

                {/* Max results inline */}
                <div className="flex items-center gap-3 mt-3 pt-2 border-t border-border/50">
                  <label className="text-xs text-muted-foreground">Max results:</label>
                  <input 
                    type="number"
                    value={limit}
                    onChange={e => setLimit(parseInt(e.target.value) || 10)}
                    className="w-16 px-2 py-1 text-xs rounded bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:outline-none"
                    data-testid="input-max-results"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={optimizeMutation.isPending || !weightKey}
                className="w-full flex justify-center items-center gap-2 px-6 py-3 rounded-xl font-semibold bg-primary text-primary-foreground shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none transition-all duration-200"
                data-testid="button-optimize"
              >
                {optimizeMutation.isPending ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Optimizing...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-5 w-5" />
                    Run Optimization
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Results */}
        <div className="lg:col-span-2">
          {categoryResult ? (
            <CategoryLeaderboard 
              result={categoryResult}
              weightField={weightKey}
              displayFieldNames={Array.from(displayFieldNames)}
            />
          ) : result ? (
            <OptimizationResults 
              result={result} 
              constraintField={compositionField} 
              weightField={weightKey}
              displayFieldNames={Array.from(displayFieldNames)}
              allFields={fieldAnalysis}
              onToggleDisplayField={handleToggleDisplayField}
            />
          ) : (
            <div className="h-full min-h-[400px] flex flex-col items-center justify-center border-2 border-dashed border-border rounded-2xl bg-muted/10 text-center p-8">
              <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
                <Sparkles className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-xl font-semibold text-foreground mb-2">Ready to Optimize</h3>
              <p className="text-muted-foreground max-w-sm">
                Select a goal field and click "Run Optimization" to find the best records.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
