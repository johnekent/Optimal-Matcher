import { useState, useEffect } from "react";
import { useRoute, Link } from "wouter";
import { useDataset, useOptimizeDataset } from "@/hooks/use-datasets";
import { PageHeader } from "@/components/PageHeader";
import { OptimizationResults } from "@/components/OptimizationResults";
import { ArrowLeft, Loader2, Sparkles, Plus, Minus, Trash2, Info, BarChart3, ChevronDown, ChevronUp } from "lucide-react";
import { OptimizationRequest, OptimizationResult, FieldAnalysisItem } from "@shared/schema";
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
  const [fieldAnalysis, setFieldAnalysis] = useState<FieldAnalysisItem[]>([]);
  const [extractingFields, setExtractingFields] = useState(false);
  const [displayFieldNames, setDisplayFieldNames] = useState<Set<string>>(new Set());
  const [savingDisplay, setSavingDisplay] = useState(false);
  const [fieldWarnings, setFieldWarnings] = useState<string[]>([]);
  const [fieldAnalysisCollapsed, setFieldAnalysisCollapsed] = useState(false);

  useEffect(() => {
    if (id && !loadingRecords) {
      setLoadingRecords(true);
      Promise.all([
        fetch(api.datasets.getRecords.path.replace(":id", String(id))).then(r => r.json()),
        fetch(api.datasets.getFieldAnalysis.path.replace(":id", String(id))).then(r => r.json()).catch(() => []),
        fetch(api.datasets.getDisplayFields.path.replace(":id", String(id))).then(r => r.json()).catch(() => [])
      ])
        .then(([recordsData, analysisData, displayData]) => {
          setRecords(recordsData);
          setFields(analyzeFields(recordsData));
          setFieldAnalysis(analysisData);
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

  const handleExtractFields = async () => {
    setExtractingFields(true);
    try {
      const res = await fetch(api.datasets.extractFields.path.replace(":id", String(id)), { method: "POST" });
      const newAnalysis = await res.json();
      
      // Compare old and new fields to reapply display selections with warnings
      const oldFieldNames = new Set(fieldAnalysis.map(f => f.fieldName));
      const newFieldNames = new Set(newAnalysis.map(f => f.fieldName));
      const warnings: string[] = [];
      let appliedCount = 0;
      
      // Check for removed fields
      const removedFields = Array.from(oldFieldNames).filter(f => !newFieldNames.has(f) && displayFieldNames.has(f));
      if (removedFields.length > 0) {
        warnings.push(`Removed fields no longer available: ${removedFields.join(", ")}`);
      }
      
      // Check for new fields
      const newFields = Array.from(newFieldNames).filter(f => !oldFieldNames.has(f));
      if (newFields.length > 0) {
        warnings.push(`New fields added: ${newFields.join(", ")}`);
      }
      
      // Reapply previous display field selections where possible
      const reappliedFields = new Set<string>();
      displayFieldNames.forEach(fieldName => {
        if (newFieldNames.has(fieldName)) {
          reappliedFields.add(fieldName);
          appliedCount++;
        }
      });
      
      setFieldAnalysis(newAnalysis);
      setDisplayFieldNames(reappliedFields);
      setFieldWarnings(warnings);
      
      if (appliedCount > 0 && warnings.length > 0) {
        toast({ 
          title: "Fields Extracted", 
          description: `Reapplied ${appliedCount} display field(s). See warnings below.`,
          variant: "default"
        });
      } else if (appliedCount > 0) {
        toast({ 
          title: "Success", 
          description: `Fields extracted. Reapplied ${appliedCount} display field(s).` 
        });
      } else {
        toast({ title: "Success", description: "Fields extracted successfully" });
      }
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setExtractingFields(false);
    }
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

  const handleSaveDisplayFields = async () => {
    setSavingDisplay(true);
    try {
      const res = await fetch(api.datasets.updateDisplayFields.path.replace(":id", String(id)), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fieldNames: Array.from(displayFieldNames) })
      });
      if (!res.ok) throw new Error("Failed to save");
      toast({ title: "Success", description: "Display fields saved" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSavingDisplay(false);
    }
  };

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
      toast({ title: "Validation Error", description: "Weight field is required", variant: "destructive" });
      return;
    }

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

    try {
      const res = await optimizeMutation.mutateAsync(payload);
      setResult(res);
      toast({ title: "Optimization Complete", description: `Found optimal solution with score ${res.totalWeight}` });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <Link href="/">
        <button className="flex items-center text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors">
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to datasets
        </button>
      </Link>

      <PageHeader 
        title={dataset.name} 
        description={dataset.description || "No description provided."}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Config Form */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-card border border-border rounded-xl p-6 shadow-sm sticky top-6">
            <button
              type="button"
              onClick={() => fieldAnalysis.length > 0 && setFieldAnalysisCollapsed(!fieldAnalysisCollapsed)}
              className="flex items-center justify-between w-full mb-3"
            >
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-primary" />
                Data
                {fieldAnalysis.length > 0 && (
                  <span className="text-xs font-normal text-muted-foreground">({fieldAnalysis.length} fields)</span>
                )}
              </h2>
              {fieldAnalysis.length > 0 && (
                fieldAnalysisCollapsed ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronUp className="h-4 w-4 text-muted-foreground" />
              )}
            </button>
            
            {!fieldAnalysisCollapsed && (
              <>
                {fieldWarnings.length > 0 && (
                  <div className="mb-3 p-2 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 mb-1">Warnings:</p>
                    {fieldWarnings.map((warning, idx) => (
                      <p key={idx} className="text-xs text-amber-600 dark:text-amber-200">{warning}</p>
                    ))}
                  </div>
                )}
                
                {fieldAnalysis.length > 0 ? (
                  <>
                    <div className="grid grid-cols-2 gap-1 mb-2 max-h-40 overflow-y-auto p-1">
                      {fieldAnalysis.map(field => (
                        <button
                          key={field.fieldName}
                          onClick={() => handleToggleDisplayField(field.fieldName)}
                          className={`flex flex-col rounded-md border text-xs px-2 py-1 transition-colors ${
                            displayFieldNames.has(field.fieldName)
                              ? 'bg-green-500/10 border-green-500/30'
                              : 'bg-muted/50 border-border hover:bg-muted'
                          }`}
                        >
                          <div className="flex items-center gap-1 w-full">
                            <span className="flex-1 truncate font-medium text-left">{field.fieldName}</span>
                            <span className={`text-[9px] px-1 py-0.5 rounded uppercase font-medium flex-shrink-0 ${
                              field.dataType === "numeric" 
                                ? "bg-blue-500/20 text-blue-600 dark:text-blue-400" 
                                : "bg-purple-500/20 text-purple-600 dark:text-purple-400"
                            }`}>
                              {field.dataType === "numeric" ? "number" : "category"}
                            </span>
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate w-full text-left mt-0.5">
                            {field.dataType === "numeric" && (field.metadata as any).min != null && (
                              <span>{(field.metadata as any).min.toFixed(1)} — {(field.metadata as any).max.toFixed(1)}</span>
                            )}
                            {field.dataType === "categorical" && (field.metadata as any).distinctValues?.length > 0 && (
                              <span>
                                {(field.metadata as any).distinctValues.slice(0, 2).join(", ")}
                                {(field.metadata as any).distinctValues.length > 2 && ` +${(field.metadata as any).distinctValues.length - 2}`}
                              </span>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      {displayFieldNames.size > 0 && (
                        <button
                          onClick={handleSaveDisplayFields}
                          disabled={savingDisplay}
                          className="flex-1 px-3 py-1.5 text-xs font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
                          data-testid="button-save-display-fields"
                        >
                          {savingDisplay ? "Saving..." : "Save Display Fields"} ({displayFieldNames.size})
                        </button>
                      )}
                      <button
                        onClick={handleExtractFields}
                        disabled={extractingFields}
                        className="px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                        title="Re-analyze fields"
                      >
                        {extractingFields ? <Loader2 className="h-3 w-3 animate-spin" /> : <BarChart3 className="h-3 w-3" />}
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    onClick={handleExtractFields}
                    disabled={extractingFields}
                    className="w-full px-4 py-2 text-sm font-medium bg-muted text-muted-foreground rounded-lg hover:bg-muted/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                  >
                    {extractingFields ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <BarChart3 className="h-4 w-4" />
                        Analyze Fields
                      </>
                    )}
                  </button>
                )}
              </>
            )}

            <div className="w-full h-px bg-border mb-6" />

            <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Build Your Selection
            </h2>
            
            <form onSubmit={handleOptimize} className="space-y-5">
              {/* Step 1: Goal */}
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold text-primary">1</span>
                  <label className="text-sm font-semibold">Goal</label>
                </div>
                <p className="text-xs text-muted-foreground mb-2">Which value should we maximize?</p>
                <select 
                  value={weightKey}
                  onChange={e => setWeightKey(e.target.value)}
                  className="w-full px-2 py-1.5 text-sm rounded-lg bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:outline-none"
                >
                  <option value="">Select field to maximize...</option>
                  {fields.filter(f => f.isNumeric).map(f => (
                    <option key={f.name} value={f.name}>{f.name}</option>
                  ))}
                </select>
              </div>

              <div className="w-full h-px bg-border" />

              {/* Step 2: Team Balance */}
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold text-primary">2</span>
                  <label className="text-sm font-semibold">Team Balance</label>
                  <span className="text-xs text-muted-foreground">(optional)</span>
                </div>
                <p className="text-xs text-muted-foreground mb-2">How many from each group?</p>
                <select 
                  value={compositionField}
                  onChange={e => handleCompositionFieldChange(e.target.value)}
                  className="w-full px-2 py-1.5 text-sm rounded-lg bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:outline-none mb-2"
                >
                  <option value="">Select grouping field...</option>
                  {fieldAnalysis.filter(f => f.dataType === "categorical").map(f => (
                    <option key={f.fieldName} value={f.fieldName}>
                      {f.fieldName} ({(f.metadata as any).count} values)
                    </option>
                  ))}
                </select>
                
                {compositionField && Object.keys(compositionBounds).length > 0 && (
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
                          className="w-5 h-5 flex-shrink-0 flex items-center justify-center rounded-full hover:bg-background/50"
                          data-testid={`button-minus-${value}`}
                        >
                          <Minus className="h-2.5 w-2.5" />
                        </button>
                        <span className="flex-1 truncate text-center" title={value}>{value}</span>
                        <input
                          type="number"
                          min="0"
                          value={count}
                          onChange={e => handleCompositionBoundChange(value, parseInt(e.target.value) || 0)}
                          className="w-6 flex-shrink-0 text-center text-xs font-semibold bg-transparent border-none focus:outline-none focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleCompositionBoundChange(value, count + 1)}
                          className="w-5 h-5 flex-shrink-0 flex items-center justify-center rounded-full hover:bg-background/50"
                          data-testid={`button-plus-${value}`}
                        >
                          <Plus className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="w-full h-px bg-border" />

              {/* Step 3: Avoid Duplicates */}
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold text-primary">3</span>
                  <label className="text-sm font-semibold">Avoid Duplicates</label>
                  <span className="text-xs text-muted-foreground">(optional)</span>
                </div>
                <p className="text-xs text-muted-foreground mb-2">Select fields that together identify a unique record</p>
                <div className="grid grid-cols-2 gap-1 max-h-24 overflow-y-auto border border-border rounded-lg p-2 bg-muted/20">
                  {fields.length === 0 ? (
                    <p className="text-xs text-muted-foreground col-span-2">No fields available</p>
                  ) : (
                    fields.map((field: { name: string }) => (
                      <label key={field.name} className="flex items-center gap-1.5 cursor-pointer text-xs">
                        <input
                          type="checkbox"
                          checked={multiRecordCorrelator.includes(field.name)}
                          onChange={e => {
                            if (e.target.checked) {
                              setMultiRecordCorrelator([...multiRecordCorrelator, field.name]);
                            } else {
                              setMultiRecordCorrelator(multiRecordCorrelator.filter((f: string) => f !== field.name));
                            }
                          }}
                          className="rounded w-3 h-3"
                        />
                        <span className="truncate">{field.name}</span>
                      </label>
                    ))
                  )}
                </div>
                {multiRecordCorrelator.length > 0 && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Key: {multiRecordCorrelator.join(" + ")}
                  </p>
                )}
              </div>

              <div className="w-full h-px bg-border" />

              {/* Step 4: Filter Records */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-primary">4</span>
                    <label className="text-sm font-semibold">Filter Records</label>
                    <span className="text-xs text-muted-foreground">(optional)</span>
                  </div>
                  <button type="button" onClick={addFilter} className="text-xs text-primary font-medium hover:underline flex items-center">
                    <Plus className="h-3 w-3 mr-1" /> Add
                  </button>
                </div>
                <p className="text-xs text-muted-foreground mb-2">Only include records matching these conditions</p>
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
                        <input 
                          placeholder="Field"
                          value={filter.key}
                          onChange={e => updateFilter(idx, 'key', e.target.value)}
                          className="flex-1 px-2 py-1 text-xs rounded bg-background border border-border"
                        />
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
                        />
                        <button type="button" onClick={() => removeFilter(idx)} className="text-muted-foreground hover:text-destructive">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  {filters.length === 0 && (
                    <p className="text-xs text-muted-foreground italic">No filters - all records will be considered.</p>
                  )}
                </div>
              </div>

              <div className="w-full h-px bg-border" />

              {/* Step 5: Settings */}
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold text-muted-foreground">5</span>
                  <label className="text-sm font-semibold text-muted-foreground">Settings</label>
                </div>
                <div className="flex items-center gap-3">
                  <label className="text-xs text-muted-foreground">Max results:</label>
                  <input 
                    type="number"
                    value={limit}
                    onChange={e => setLimit(parseInt(e.target.value) || 10)}
                    className="w-16 px-2 py-1 text-xs rounded bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={optimizeMutation.isPending}
                className="w-full flex justify-center items-center gap-2 px-6 py-3 rounded-xl font-semibold bg-primary text-primary-foreground shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none transition-all duration-200"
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
          {result ? (
            <OptimizationResults 
              result={result} 
              constraintField={compositionField} 
              weightField={weightKey}
              displayFieldNames={Array.from(displayFieldNames)}
            />
          ) : (
            <div className="h-full min-h-[400px] flex flex-col items-center justify-center border-2 border-dashed border-border rounded-2xl bg-muted/10 text-center p-8">
              <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
                <Sparkles className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-xl font-semibold text-foreground mb-2">Ready to Optimize</h3>
              <p className="text-muted-foreground max-w-sm">
                Configure your optimization parameters on the left and click "Run Optimization" to see the magic happen.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
