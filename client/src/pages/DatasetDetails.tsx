import { useState } from "react";
import { useRoute, Link } from "wouter";
import { useDataset, useOptimizeDataset } from "@/hooks/use-datasets";
import { PageHeader } from "@/components/PageHeader";
import { OptimizationResults } from "@/components/OptimizationResults";
import { ArrowLeft, Loader2, Sparkles, Plus, Trash2 } from "lucide-react";
import { OptimizationRequest, OptimizationResult } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { motion, AnimatePresence } from "framer-motion";

export default function DatasetDetails() {
  const [, params] = useRoute("/datasets/:id");
  const id = parseInt(params?.id || "0");
  const { data: dataset, isLoading: isDatasetLoading, error: datasetError } = useDataset(id);
  const optimizeMutation = useOptimizeDataset(id);
  const { toast } = useToast();

  const [weightKey, setWeightKey] = useState("");
  const [filters, setFilters] = useState<{key: string, value: string, operator: "eq" | "neq" | "gt" | "lt"}[]>([]);
  
  // Constraint state
  const [constraintKey, setConstraintKey] = useState("");
  const [requiredValuesInput, setRequiredValuesInput] = useState("");
  
  const [limit, setLimit] = useState<number | undefined>(undefined);
  const [result, setResult] = useState<OptimizationResult | null>(null);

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

  const handleOptimize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weightKey) {
      toast({ title: "Validation Error", description: "Weight field is required", variant: "destructive" });
      return;
    }

    const payload: OptimizationRequest = {
      weightKey,
      filters: filters.filter(f => f.key && f.value),
      limit: limit || undefined,
    };

    if (constraintKey && requiredValuesInput) {
      payload.constraints = {
        key: constraintKey,
        requiredValues: requiredValuesInput.split(',').map(s => s.trim()).filter(Boolean)
      };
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
            <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Optimization Config
            </h2>
            
            <form onSubmit={handleOptimize} className="space-y-6">
              {/* Objective Function */}
              <div>
                <label className="block text-xs font-semibold uppercase text-muted-foreground mb-2">Objective</label>
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm mb-1">Maximize Field</label>
                    <input 
                      value={weightKey}
                      onChange={e => setWeightKey(e.target.value)}
                      placeholder="e.g. ppg, score, rating"
                      className="w-full px-3 py-2 rounded-lg bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:outline-none"
                    />
                  </div>
                  <div>
                     <label className="block text-sm mb-1">Limit (Optional)</label>
                     <input 
                       type="number"
                       value={limit || ''}
                       onChange={e => setLimit(parseInt(e.target.value) || undefined)}
                       placeholder="Max records"
                       className="w-full px-3 py-2 rounded-lg bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:outline-none"
                     />
                  </div>
                </div>
              </div>

              <div className="w-full h-px bg-border" />

              {/* Constraints */}
              <div>
                <label className="block text-xs font-semibold uppercase text-muted-foreground mb-2">Group Constraints</label>
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm mb-1">Group Field</label>
                    <input 
                      value={constraintKey}
                      onChange={e => setConstraintKey(e.target.value)}
                      placeholder="e.g. position, country"
                      className="w-full px-3 py-2 rounded-lg bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Required Values (Comma separated)</label>
                    <textarea 
                      value={requiredValuesInput}
                      onChange={e => setRequiredValuesInput(e.target.value)}
                      placeholder="e.g. PG, SG, SF, PF, C"
                      rows={3}
                      className="w-full px-3 py-2 rounded-lg bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:outline-none resize-none"
                    />
                  </div>
                </div>
              </div>

              <div className="w-full h-px bg-border" />

              {/* Filters */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-semibold uppercase text-muted-foreground">Pre-Filters</label>
                  <button type="button" onClick={addFilter} className="text-xs text-primary font-medium hover:underline flex items-center">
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
                        className="flex gap-2"
                      >
                        <input 
                          placeholder="Key"
                          value={filter.key}
                          onChange={e => updateFilter(idx, 'key', e.target.value)}
                          className="w-1/3 px-2 py-1.5 text-sm rounded bg-background border border-border"
                        />
                        <select
                           value={filter.operator}
                           onChange={e => updateFilter(idx, 'operator', e.target.value)}
                           className="w-1/4 px-1 py-1.5 text-sm rounded bg-background border border-border"
                        >
                          <option value="eq">=</option>
                          <option value="neq">!=</option>
                          <option value="gt">&gt;</option>
                          <option value="lt">&lt;</option>
                        </select>
                        <input 
                          placeholder="Val"
                          value={filter.value}
                          onChange={e => updateFilter(idx, 'value', e.target.value)}
                          className="w-1/3 px-2 py-1.5 text-sm rounded bg-background border border-border"
                        />
                        <button type="button" onClick={() => removeFilter(idx)} className="text-muted-foreground hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  {filters.length === 0 && (
                    <p className="text-sm text-muted-foreground italic">No filters added.</p>
                  )}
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
            <OptimizationResults result={result} />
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
