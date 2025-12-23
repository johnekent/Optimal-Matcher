import { useState } from "react";
import { OptimizationResult, RecordItem } from "@shared/schema";
import { AlertCircle, CheckCircle2, Trophy, ChevronLeft, Copy, Check } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface OptimizationResultsProps {
  result: OptimizationResult;
  constraintField?: string;
  weightField?: string;
  displayFieldNames?: string[];
}

export function OptimizationResults({ result, constraintField, weightField, displayFieldNames }: OptimizationResultsProps) {
  const [selectedRecord, setSelectedRecord] = useState<RecordItem | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Get display columns - use configured fields if available, otherwise use defaults
  let displayKeys: string[] = [];
  
  if (displayFieldNames && displayFieldNames.length > 0) {
    // Use configured display fields in order
    displayKeys = displayFieldNames;
  } else {
    // Fallback to default behavior: get all unique keys
    let allKeys = Array.from(new Set(
      result.selectedRecords.flatMap(r => Object.keys(r.data as object))
    ));
    
    // Prioritize constraint field and weight field in column order
    const priorityKeys = [];
    if (constraintField && allKeys.includes(constraintField)) {
      priorityKeys.push(constraintField);
      allKeys = allKeys.filter(k => k !== constraintField);
    }
    if (weightField && allKeys.includes(weightField)) {
      priorityKeys.push(weightField);
      allKeys = allKeys.filter(k => k !== weightField);
    }
    
    // Combine priority keys first, then others, limit to 6 total columns
    displayKeys = [...priorityKeys, ...allKeys].slice(0, 6);
  }

  const handleCopyField = (fieldName: string, value: any) => {
    const textToCopy = typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
    navigator.clipboard.writeText(textToCopy);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  return (
    <div className="space-y-8 animate-in">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-2xl p-6 border border-primary/10">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-primary/20 rounded-lg text-primary">
              <Trophy className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold text-foreground">Total Score</h3>
          </div>
          <p className="text-4xl font-bold text-primary font-display">
            {result.totalWeight.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </p>
          <p className="text-sm text-muted-foreground mt-2">
            Combined optimized value based on your criteria
          </p>
        </div>

        <div className={`rounded-2xl p-6 border ${result.missingConstraints?.length ? 'bg-destructive/5 border-destructive/20' : 'bg-green-500/5 border-green-500/20'}`}>
           <div className="flex items-center gap-3 mb-2">
            <div className={`p-2 rounded-lg ${result.missingConstraints?.length ? 'bg-destructive/20 text-destructive' : 'bg-green-500/20 text-green-600'}`}>
              {result.missingConstraints?.length ? <AlertCircle className="h-6 w-6" /> : <CheckCircle2 className="h-6 w-6" />}
            </div>
            <h3 className="text-lg font-semibold text-foreground">Status</h3>
          </div>
          
          {result.missingConstraints && result.missingConstraints.length > 0 ? (
             <div>
               <p className="text-destructive font-medium mb-2">Could not satisfy all constraints:</p>
               <ul className="list-disc list-inside text-sm text-destructive/80 space-y-1">
                 {result.missingConstraints.map((c, i) => (
                   <li key={i}>{c}</li>
                 ))}
               </ul>
             </div>
          ) : (
            <p className="text-green-700 font-medium mt-2">
              All constraints satisfied! This is an optimal solution.
            </p>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {selectedRecord ? (
          // Detail View
          <motion.div 
            key="detail"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="space-y-4"
          >
            <button
              onClick={() => setSelectedRecord(null)}
              className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
              Back to list
            </button>
            
            <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
              <div className="p-6 border-b border-border bg-muted/30">
                <h3 className="font-semibold text-lg">Record Details</h3>
                <p className="text-sm text-muted-foreground mt-1">All fields for this record</p>
              </div>
              
              <div className="p-6 space-y-4">
                {Object.entries(selectedRecord.data as Record<string, any>).map(([key, value]) => (
                  <div key={key} className="border border-border rounded-lg p-4 hover:bg-muted/20 transition-colors">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <p className="text-xs font-semibold uppercase text-muted-foreground mb-1">{key}</p>
                        <p className="text-foreground break-words text-sm">
                          {typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value ?? '-')}
                        </p>
                      </div>
                      <button
                        onClick={() => handleCopyField(key, value)}
                        className="flex-shrink-0 p-2 rounded-lg text-muted-foreground hover:bg-muted transition-colors"
                        title="Copy value"
                      >
                        {copiedField === key ? (
                          <Check className="h-4 w-4 text-green-600" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        ) : (
          // Table View
          <motion.div 
            key="table"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="bg-card rounded-xl border border-border shadow-sm overflow-hidden"
          >
            <div className="p-4 border-b border-border bg-muted/30">
              <h3 className="font-semibold">Selected Records ({result.selectedRecords.length})</h3>
              <p className="text-xs text-muted-foreground mt-1">Click a row to view all fields</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    {displayKeys.map(key => (
                      <th key={key} className="p-3 font-medium text-muted-foreground uppercase text-xs tracking-wider">{key}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {result.selectedRecords.map((record, idx) => {
                    const data = record.data as Record<string, any>;
                    return (
                      <motion.tr 
                        key={record.id} 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.05 }}
                        onClick={() => setSelectedRecord(record)}
                        className="hover:bg-muted/30 transition-colors cursor-pointer"
                      >
                        {displayKeys.map(key => (
                          <td key={key} className="p-3 text-foreground whitespace-nowrap">
                            {typeof data[key] === 'object' ? JSON.stringify(data[key]) : String(data[key] ?? '-')}
                          </td>
                        ))}
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
