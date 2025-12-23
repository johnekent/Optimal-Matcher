import { OptimizationResult } from "@shared/schema";
import { AlertCircle, CheckCircle2, Trophy } from "lucide-react";
import { motion } from "framer-motion";

interface OptimizationResultsProps {
  result: OptimizationResult;
  constraintField?: string;
  weightField?: string;
}

export function OptimizationResults({ result, constraintField, weightField }: OptimizationResultsProps) {
  // Get all unique keys from all records to build table headers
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
  allKeys = [...priorityKeys, ...allKeys].slice(0, 6);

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

      <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border bg-muted/30">
          <h3 className="font-semibold">Selected Records ({result.selectedRecords.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                {allKeys.map(key => (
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
                    className="hover:bg-muted/30 transition-colors"
                  >
                    {allKeys.map(key => (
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
      </div>
    </div>
  );
}
