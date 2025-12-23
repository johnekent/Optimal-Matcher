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
  type DisplayField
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

  async runOptimization(datasetId: number, request: OptimizationRequest): Promise<OptimizationResult> {
    // 1. Fetch all records
    let allRecords = await this.getDatasetRecords(datasetId);

    // 2. Filter records
    if (request.filters && request.filters.length > 0) {
      allRecords = allRecords.filter(record => {
        const data = record.data as Record<string, any>;
        return request.filters!.every(filter => {
          const recordValue = String(data[filter.key]);
          if (filter.operator === 'eq') return recordValue === filter.value;
          if (filter.operator === 'neq') return recordValue !== filter.value;
          // Simple string comparison for gt/lt for now, can enhance
          if (filter.operator === 'gt') return Number(recordValue) > Number(filter.value);
          if (filter.operator === 'lt') return Number(recordValue) < Number(filter.value);
          return true;
        });
      });
    }

    // 3. Optimize based on constraints
    let selectedRecords: RecordItem[] = [];
    let missingConstraints: string[] = [];
    const usedRecordIds = new Set<number>();
    const correlatorFields = request.multiRecordCorrelator || [];
    const usedCorrelatorPerCategory = new Map<string, Set<string>>(); // Track composite keys per constraint category
    
    // Helper function to create composite key from multiple fields
    const getCompositeKey = (data: Record<string, any>, fields: string[]): string => {
      return fields.map(f => String(data[f] || "")).join("||");
    };
    
    if (request.constraints) {
      const { key, requiredValues } = request.constraints;
      const weightKey = request.weightKey;

      // For each required value (e.g., Country="Croatia"), find the best UNUSED record with max weight
      for (const reqValue of requiredValues) {
        // Initialize set for this category if not exists
        if (!usedCorrelatorPerCategory.has(reqValue)) {
          usedCorrelatorPerCategory.set(reqValue, new Set());
        }
        const usedInCategory = usedCorrelatorPerCategory.get(reqValue)!;

        const candidates = allRecords.filter(r => {
          const data = r.data as Record<string, any>;
          // Must match the constraint value AND not already be selected
          let isValid = String(data[key]) === reqValue && !usedRecordIds.has(r.id);
          
          // If correlator fields are set, also check composite key hasn't been used in this category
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

        // Find max weight among available candidates
        candidates.sort((a, b) => {
          const weightA = Number((a.data as Record<string, any>)[weightKey]) || 0;
          const weightB = Number((b.data as Record<string, any>)[weightKey]) || 0;
          return weightB - weightA; // Descending
        });

        // Pick the best one and mark it as used
        const selected = candidates[0];
        selectedRecords.push(selected);
        usedRecordIds.add(selected.id);
        
        // If correlator fields are set, track composite key for this category
        if (correlatorFields.length > 0) {
          const compositeKey = getCompositeKey(selected.data as Record<string, any>, correlatorFields);
          usedInCategory.add(compositeKey);
        }
      }
    } else {
      // No structural constraints? Just pick top N by weight
      const weightKey = request.weightKey;
      allRecords.sort((a, b) => {
          const weightA = Number((a.data as Record<string, any>)[weightKey]) || 0;
          const weightB = Number((b.data as Record<string, any>)[weightKey]) || 0;
          return weightB - weightA;
      });
      
      const limit = request.limit || 10;
      const usedCompositeKeys = new Set<string>();
      
      for (const record of allRecords) {
        if (selectedRecords.length >= limit) break;
        
        // If correlator fields are set, check if composite key was already used
        if (correlatorFields.length > 0) {
          const compositeKey = getCompositeKey(record.data as Record<string, any>, correlatorFields);
          if (usedCompositeKeys.has(compositeKey)) continue;
          usedCompositeKeys.add(compositeKey);
        }
        
        selectedRecords.push(record);
      }
    }

    // 4. Calculate total
    const totalWeight = selectedRecords.reduce((sum, r) => {
      return sum + (Number((r.data as Record<string, any>)[request.weightKey]) || 0);
    }, 0);

    return {
      totalWeight,
      selectedRecords,
      missingConstraints: missingConstraints.length > 0 ? missingConstraints : undefined
    };
  }
}

export const storage = new DatabaseStorage();
