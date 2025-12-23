import { useState } from "react";
import { CategoryOptimizationResult, CategoryCompareResult, RecordItem } from "@shared/schema";
import { Trophy, Medal, ChevronDown, ChevronRight, BarChart3 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface CategoryLeaderboardProps {
  result: CategoryOptimizationResult;
  weightField?: string;
  displayFieldNames?: string[];
}

function getMedalColor(rank: number): string {
  switch (rank) {
    case 1: return "text-yellow-500";
    case 2: return "text-slate-400";
    case 3: return "text-amber-600";
    default: return "text-muted-foreground";
  }
}

function getRankBgColor(rank: number): string {
  switch (rank) {
    case 1: return "bg-yellow-500/10 border-yellow-500/30";
    case 2: return "bg-slate-400/10 border-slate-400/30";
    case 3: return "bg-amber-600/10 border-amber-600/30";
    default: return "bg-muted/30 border-border";
  }
}

export function CategoryLeaderboard({ result, weightField, displayFieldNames }: CategoryLeaderboardProps) {
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);

  const toggleExpand = (categoryValue: string) => {
    setExpandedCategory(expandedCategory === categoryValue ? null : categoryValue);
  };

  const getDisplayKeys = (records: RecordItem[]): string[] => {
    if (displayFieldNames && displayFieldNames.length > 0) {
      return displayFieldNames;
    }
    const allKeys = Array.from(new Set(
      records.flatMap(r => Object.keys(r.data as object))
    ));
    return allKeys.slice(0, 5);
  };

  return (
    <div className="space-y-6 animate-in">
      <div className="bg-gradient-to-br from-amber-500/5 to-amber-500/10 rounded-2xl p-6 border border-amber-500/20">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-amber-500/20 rounded-lg text-amber-600 dark:text-amber-400">
            <BarChart3 className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-semibold text-foreground">Category Comparison</h3>
        </div>
        <p className="text-sm text-muted-foreground">
          Compared <span className="font-medium text-foreground">{result.rankings.length}</span> values of <span className="font-medium text-amber-600 dark:text-amber-400">{result.categoryField}</span>
        </p>
        <div className="mt-4 flex items-center gap-4">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Best Category</p>
            <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">{result.bestCategory}</p>
          </div>
          <div className="h-10 w-px bg-border" />
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Best Score</p>
            <p className="text-2xl font-bold text-foreground">
              {result.bestScore.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider px-1">
          Rankings
        </h4>
        
        {result.rankings.map((category, idx) => (
          <motion.div
            key={category.categoryValue}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.1 }}
            className={`rounded-xl border overflow-hidden ${getRankBgColor(category.rank)}`}
          >
            <button
              type="button"
              onClick={() => toggleExpand(category.categoryValue)}
              className="w-full flex items-center justify-between p-4 text-left hover:bg-background/30 transition-colors"
              data-testid={`expand-category-${category.categoryValue}`}
            >
              <div className="flex items-center gap-3">
                <div className={`flex items-center justify-center w-8 h-8 rounded-full ${category.rank <= 3 ? 'bg-background' : 'bg-muted'}`}>
                  {category.rank <= 3 ? (
                    <Medal className={`h-5 w-5 ${getMedalColor(category.rank)}`} />
                  ) : (
                    <span className="text-sm font-bold text-muted-foreground">{category.rank}</span>
                  )}
                </div>
                <div>
                  <p className="font-semibold text-foreground">{category.categoryValue}</p>
                  <p className="text-xs text-muted-foreground">
                    {category.selectedRecords.length} records
                    {category.missingConstraints && category.missingConstraints.length > 0 && (
                      <span className="text-destructive ml-2">
                        ({category.missingConstraints.length} constraints missed)
                      </span>
                    )}
                  </p>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-lg font-bold text-foreground">
                    {category.totalWeight.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {weightField || 'score'}
                  </p>
                </div>
                {expandedCategory === category.categoryValue ? (
                  <ChevronDown className="h-5 w-5 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
            </button>
            
            <AnimatePresence>
              {expandedCategory === category.categoryValue && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="border-t border-border/50 bg-background/50">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-muted/30">
                          <tr>
                            {getDisplayKeys(category.selectedRecords).map(key => (
                              <th key={key} className="p-2 text-left font-medium text-muted-foreground text-xs uppercase tracking-wider">
                                {key}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {category.selectedRecords.map((record, recordIdx) => {
                            const data = record.data as Record<string, any>;
                            const displayKeys = getDisplayKeys(category.selectedRecords);
                            return (
                              <tr 
                                key={record.id}
                                className="hover:bg-muted/20 transition-colors"
                              >
                                {displayKeys.map(key => (
                                  <td key={key} className="p-2 text-foreground whitespace-nowrap">
                                    {typeof data[key] === 'object' ? JSON.stringify(data[key]) : String(data[key] ?? '-')}
                                  </td>
                                ))}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
