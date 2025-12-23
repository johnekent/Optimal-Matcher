import { db } from "./db";
import {
  datasets,
  records,
  fieldAnalysis,
  displayFields,
  type Dataset,
  type InsertDataset,
  type RecordItem,
  type OptimizationRequest,
  type OptimizationResult,
  type FieldAnalysisItem,
  type DisplayField,
  type CategoryOptimizationResult,
  type CategoryCompareResult
} from "@shared/schema";
import { eq, inArray } from "drizzle-orm";

export interface IStorage {
  // Dataset operations
  getDatasets(): Promise<Dataset[]>;
  getDataset(id: number): Promise<Dataset | undefined>;
  createDataset(dataset: InsertDataset, recordsData: Record<string, any>[]): Promise<Dataset>;
  updateDataset(id: number, updates: { name?: string; description?: string }): Promise<Dataset | undefined>;
  
  // Field analysis operations
  extractFields(datasetId: number, forceRefresh?: boolean): Promise<FieldAnalysisItem[]>;
  getFieldAnalysis(datasetId: number): Promise<FieldAnalysisItem[]>;
  
  // Display field configuration
  updateDisplayFields(datasetId: number, fieldNames: string[]): Promise<DisplayField[]>;
  getDisplayFields(datasetId: number): Promise<DisplayField[]>;
  
  // Optimization operations
  getDatasetRecords(datasetId: number): Promise<RecordItem[]>;
  runOptimization(datasetId: number, request: OptimizationRequest): Promise<OptimizationResult>;
  runCategoryOptimization(datasetId: number, request: OptimizationRequest): Promise<CategoryOptimizationResult>;
}

export class DatabaseStorage implements IStorage {
  async getDatasets(): Promise<Dataset[]> {
    return await db.select().from(datasets).orderBy(datasets.createdAt);
  }

  async getDataset(id: number): Promise<Dataset | undefined> {
    const [dataset] = await db.select().from(datasets).where(eq(datasets.id, id));
    return dataset;
  }

  async createDataset(dataset: InsertDataset, recordsData: Record<string, any>[]): Promise<Dataset> {
    // Transaction to ensure dataset and records are created together
    return await db.transaction(async (tx) => {
      const [newDataset] = await tx.insert(datasets).values(dataset).returning();
      
      if (recordsData.length > 0) {
        await tx.insert(records).values(
          recordsData.map(data => ({
            datasetId: newDataset.id,
            data: data
          }))
        );
      }
      
      return newDataset;
    });
  }

  async updateDataset(id: number, updates: { name?: string; description?: string }): Promise<Dataset | undefined> {
    const [updated] = await db
      .update(datasets)
      .set(updates)
      .where(eq(datasets.id, id))
      .returning();
    return updated;
  }

  async getDatasetRecords(datasetId: number): Promise<RecordItem[]> {
    return await db.select().from(records).where(eq(records.datasetId, datasetId));
  }

  async extractFields(datasetId: number, forceRefresh: boolean = false): Promise<FieldAnalysisItem[]> {
    // Return cached analysis if exists and not forcing refresh
    if (!forceRefresh) {
      const existing = await this.getFieldAnalysis(datasetId);
      if (existing.length > 0) {
        return existing;
      }
    }

    const allRecords = await this.getDatasetRecords(datasetId);
    if (allRecords.length === 0) return [];

    // Clear existing analysis before re-extracting
    await db.delete(fieldAnalysis).where(eq(fieldAnalysis.datasetId, datasetId));

    const firstRecord = allRecords[0].data as Record<string, any>;
    const analysisData: { datasetId: number; fieldName: string; dataType: string; metadata: Record<string, any> }[] = [];

    for (const fieldName of Object.keys(firstRecord)) {
      const values = allRecords
        .map(r => (r.data as Record<string, any>)[fieldName])
        .filter(v => v !== null && v !== undefined && v !== "");

      if (values.length === 0) continue;

      // Detect if numeric
      const numericValues = values.filter(v => 
        typeof v === "number" || (!isNaN(Number(v)) && String(v).trim() !== "")
      );
      const isNumeric = numericValues.length > 0 && numericValues.length === values.length;

      let dataType = "string";
      let metadata: Record<string, any> = {};

      if (isNumeric) {
        dataType = "numeric";
        const nums = numericValues.map(v => Number(v));
        metadata = {
          min: Math.min(...nums),
          max: Math.max(...nums),
          avg: nums.reduce((a, b) => a + b, 0) / nums.length,
          count: nums.length
        };
      } else {
        dataType = "categorical";
        const distinct = Array.from(new Set(values.map(v => String(v)))).sort();
        metadata = {
          distinctValues: distinct,
          count: distinct.length,
          totalRecords: values.length
        };
      }

      analysisData.push({ datasetId, fieldName, dataType, metadata });
    }

    // Bulk insert all fields at once for better performance
    if (analysisData.length > 0) {
      const inserted = await db.insert(fieldAnalysis).values(analysisData).returning();
      return inserted;
    }

    return [];
  }

  async getFieldAnalysis(datasetId: number): Promise<FieldAnalysisItem[]> {
    return await db.select().from(fieldAnalysis).where(eq(fieldAnalysis.datasetId, datasetId));
  }

  async updateDisplayFields(datasetId: number, fieldNames: string[]): Promise<DisplayField[]> {
    // Clear existing display fields
    await db.delete(displayFields).where(eq(displayFields.datasetId, datasetId));
    
    // Insert new display fields with order
    const newFields = fieldNames.map((name, idx) => ({
      datasetId,
      fieldName: name,
      displayOrder: idx
    }));

    if (newFields.length === 0) {
      return [];
    }

    return await db.insert(displayFields).values(newFields).returning();
  }

  async getDisplayFields(datasetId: number): Promise<DisplayField[]> {
    return await db.select()
      .from(displayFields)
      .where(eq(displayFields.datasetId, datasetId))
      .orderBy(displayFields.displayOrder);
  }

  // Internal optimization that works on pre-loaded records with optional pre-sorted cache
  private _runOptimizationOnRecords(
    records: RecordItem[], 
    request: OptimizationRequest,
    sortedByWeightCache?: RecordItem[]
  ): OptimizationResult {
    // 1. Apply filters
    let filteredRecords = records;
    if (request.filters && request.filters.length > 0) {
      filteredRecords = records.filter(record => {
        const data = record.data as Record<string, any>;
        return request.filters!.every(filter => {
          const recordValue = String(data[filter.key]);
          if (filter.operator === 'eq') return recordValue === filter.value;
          if (filter.operator === 'neq') return recordValue !== filter.value;
          if (filter.operator === 'gt') return Number(recordValue) > Number(filter.value);
          if (filter.operator === 'lt') return Number(recordValue) < Number(filter.value);
          return true;
        });
      });
    }

    // 2. Optimize based on constraints
    let selectedRecords: RecordItem[] = [];
    let missingConstraints: string[] = [];
    const usedRecordIds = new Set<number>();
    const correlatorFields = request.multiRecordCorrelator || [];
    const usedCorrelatorPerCategory = new Map<string, Set<string>>();
    
    const getCompositeKey = (data: Record<string, any>, fields: string[]): string => {
      return fields.map(f => String(data[f] || "")).join("||");
    };
    
    if (request.constraints) {
      const { key, requiredValues } = request.constraints;
      const weightKey = request.weightKey;

      for (const reqValue of requiredValues) {
        if (!usedCorrelatorPerCategory.has(reqValue)) {
          usedCorrelatorPerCategory.set(reqValue, new Set());
        }
        const usedInCategory = usedCorrelatorPerCategory.get(reqValue)!;

        const candidates = filteredRecords.filter(r => {
          const data = r.data as Record<string, any>;
          let isValid = String(data[key]) === reqValue && !usedRecordIds.has(r.id);
          
          if (isValid && correlatorFields.length > 0) {
            const compositeKey = getCompositeKey(data, correlatorFields);
            isValid = !usedInCategory.has(compositeKey);
          }
          
          return isValid;
        });

        if (candidates.length === 0) {
          missingConstraints.push(reqValue);
          continue;
        }

        // Sort candidates by weight (could be optimized further with heap)
        candidates.sort((a, b) => {
          const weightA = Number((a.data as Record<string, any>)[weightKey]) || 0;
          const weightB = Number((b.data as Record<string, any>)[weightKey]) || 0;
          return weightB - weightA;
        });

        const selected = candidates[0];
        selectedRecords.push(selected);
        usedRecordIds.add(selected.id);
        
        if (correlatorFields.length > 0) {
          const compositeKey = getCompositeKey(selected.data as Record<string, any>, correlatorFields);
          usedInCategory.add(compositeKey);
        }
      }
    } else {
      // No constraints - use pre-sorted cache if available, otherwise sort
      const weightKey = request.weightKey;
      let sortedRecords: RecordItem[];
      
      if (sortedByWeightCache && !request.filters?.length) {
        // Use cached sorted array (filtered records would need re-sort)
        sortedRecords = sortedByWeightCache;
      } else {
        // Sort filtered records
        sortedRecords = [...filteredRecords].sort((a, b) => {
          const weightA = Number((a.data as Record<string, any>)[weightKey]) || 0;
          const weightB = Number((b.data as Record<string, any>)[weightKey]) || 0;
          return weightB - weightA;
        });
      }
      
      const limit = request.limit || 10;
      const usedCompositeKeys = new Set<string>();
      
      for (const record of sortedRecords) {
        if (selectedRecords.length >= limit) break;
        
        if (correlatorFields.length > 0) {
          const compositeKey = getCompositeKey(record.data as Record<string, any>, correlatorFields);
          if (usedCompositeKeys.has(compositeKey)) continue;
          usedCompositeKeys.add(compositeKey);
        }
        
        selectedRecords.push(record);
      }
    }

    // 3. Calculate total
    const totalWeight = selectedRecords.reduce((sum, r) => {
      return sum + (Number((r.data as Record<string, any>)[request.weightKey]) || 0);
    }, 0);

    return {
      totalWeight,
      selectedRecords,
      missingConstraints: missingConstraints.length > 0 ? missingConstraints : undefined
    };
  }

  async runOptimization(datasetId: number, request: OptimizationRequest): Promise<OptimizationResult> {
    // Fetch records once
    const allRecords = await this.getDatasetRecords(datasetId);
    return this._runOptimizationOnRecords(allRecords, request);
  }

  async runCategoryOptimization(datasetId: number, request: OptimizationRequest): Promise<CategoryOptimizationResult> {
    if (!request.categoryCompare) {
      throw new Error("categoryCompare field is required for category optimization");
    }

    const { field: categoryField, topN = 5 } = request.categoryCompare;
    
    // OPTIMIZATION: Single database fetch
    const allRecords = await this.getDatasetRecords(datasetId);
    
    // OPTIMIZATION: Apply any base filters once upfront
    let baseFilteredRecords = allRecords;
    if (request.filters && request.filters.length > 0) {
      baseFilteredRecords = allRecords.filter(record => {
        const data = record.data as Record<string, any>;
        return request.filters!.every(filter => {
          const recordValue = String(data[filter.key]);
          if (filter.operator === 'eq') return recordValue === filter.value;
          if (filter.operator === 'neq') return recordValue !== filter.value;
          if (filter.operator === 'gt') return Number(recordValue) > Number(filter.value);
          if (filter.operator === 'lt') return Number(recordValue) < Number(filter.value);
          return true;
        });
      });
    }
    
    // OPTIMIZATION: Pre-group records by category value in single pass
    const recordsByCategory = new Map<string, RecordItem[]>();
    for (const record of baseFilteredRecords) {
      const data = record.data as Record<string, any>;
      const value = data[categoryField];
      if (value !== null && value !== undefined && value !== "") {
        const categoryValue = String(value);
        if (!recordsByCategory.has(categoryValue)) {
          recordsByCategory.set(categoryValue, []);
        }
        recordsByCategory.get(categoryValue)!.push(record);
      }
    }

    if (recordsByCategory.size === 0) {
      throw new Error(`No distinct values found for field "${categoryField}"`);
    }

    // OPTIMIZATION: Pre-sort each category's records by weight once
    const weightKey = request.weightKey;
    const categoryEntries = Array.from(recordsByCategory.entries());
    for (const [, categoryRecords] of categoryEntries) {
      categoryRecords.sort((a: RecordItem, b: RecordItem) => {
        const weightA = Number((a.data as Record<string, any>)[weightKey]) || 0;
        const weightB = Number((b.data as Record<string, any>)[weightKey]) || 0;
        return weightB - weightA;
      });
    }

    // Run optimization for each category using pre-grouped, pre-sorted data
    const categoryResults: CategoryCompareResult[] = [];
    
    // Create base request without filters (already applied) and without categoryCompare
    const baseRequest: OptimizationRequest = {
      ...request,
      filters: undefined, // Already filtered above
      categoryCompare: undefined
    };

    for (const [categoryValue, categoryRecords] of categoryEntries) {
      try {
        // Use internal method with pre-loaded records and sorted cache
        const result = this._runOptimizationOnRecords(
          categoryRecords, 
          baseRequest,
          categoryRecords // Already sorted by weight
        );
        
        if (result.selectedRecords.length > 0) {
          categoryResults.push({
            categoryValue,
            totalWeight: result.totalWeight,
            selectedRecords: result.selectedRecords,
            missingConstraints: result.missingConstraints,
            rank: 0
          });
        }
      } catch (error) {
        console.warn(`Skipping category "${categoryValue}": ${error}`);
      }
    }

    // Sort by total weight descending and assign ranks
    categoryResults.sort((a, b) => b.totalWeight - a.totalWeight);
    categoryResults.forEach((result, index) => {
      result.rank = index + 1;
    });

    const topResults = categoryResults.slice(0, topN);

    if (topResults.length === 0) {
      throw new Error("No valid results found for any category");
    }

    return {
      categoryField,
      rankings: topResults,
      bestCategory: topResults[0].categoryValue,
      bestScore: topResults[0].totalWeight
    };
  }
}

export const storage = new DatabaseStorage();
