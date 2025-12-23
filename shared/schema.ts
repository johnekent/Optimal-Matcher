import { pgTable, text, serial, jsonb, timestamp, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// === TABLE DEFINITIONS ===

// Datasets uploaded by the user
export const datasets = pgTable("datasets", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Individual records within a dataset
export const records = pgTable("records", {
  id: serial("id").primaryKey(),
  datasetId: serial("dataset_id").references(() => datasets.id),
  // Stores the arbitrary data (e.g., { name: "LeBron", country: "USA", position: "SF", ppg: 27.1 })
  data: jsonb("data").notNull(),
});

// Field analysis extracted from datasets
export const fieldAnalysis = pgTable("field_analysis", {
  id: serial("id").primaryKey(),
  datasetId: serial("dataset_id").references(() => datasets.id),
  fieldName: text("field_name").notNull(),
  dataType: text("data_type").notNull(), // "numeric", "categorical", "date", "string", "boolean"
  metadata: jsonb("metadata").notNull(), // { distinctValues: [...], min, max, avg } etc
  extractedAt: timestamp("extracted_at").defaultNow(),
});

// Display field configuration - which fields to show in results table
export const displayFields = pgTable("display_fields", {
  id: serial("id").primaryKey(),
  datasetId: serial("dataset_id").references(() => datasets.id),
  fieldName: text("field_name").notNull(),
  displayOrder: serial("display_order").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// === SCHEMAS ===

export const insertDatasetSchema = createInsertSchema(datasets).omit({ id: true, createdAt: true });
export const insertRecordSchema = createInsertSchema(records).omit({ id: true });

// === EXPLICIT API TYPES ===

export type Dataset = typeof datasets.$inferSelect;
export type RecordItem = typeof records.$inferSelect;
export type FieldAnalysisItem = typeof fieldAnalysis.$inferSelect;
export type DisplayField = typeof displayFields.$inferSelect;
export type InsertDataset = z.infer<typeof insertDatasetSchema>;

// Request to upload a dataset (usually multipart, but we define the metadata part here)
export const createDatasetRequestSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  // records will be parsed from file in the backend, but we can allow direct JSON array too for flexibility
  records: z.array(z.record(z.any())).optional(),
});
export type CreateDatasetRequest = z.infer<typeof createDatasetRequestSchema>;

// Optimization Request
export const optimizationRequestSchema = z.object({
  weightKey: z.string().min(1).describe("The field to maximize (e.g., 'ppg')"),
  filters: z.array(z.object({
    key: z.string(),
    value: z.string(),
    operator: z.enum(["eq", "neq", "gt", "lt"]).default("eq")
  })).optional(),
  constraints: z.object({
    key: z.string().describe("The field to group by (e.g., 'position')"),
    requiredValues: z.array(z.string()).describe("List of values that must be present (e.g., ['C', 'PF', ...])")
  }).optional(),
  multiRecordCorrelator: z.array(z.string()).optional().describe("Fields to use for preventing duplicate records (composite key, e.g., ['name', 'season'])"),
  limit: z.number().optional(),
  categoryCompare: z.object({
    field: z.string().describe("Categorical field to compare across (e.g., 'country')"),
    topN: z.number().default(5).describe("Number of top categories to return")
  }).optional().describe("Run optimization per distinct value of this field and rank results")
});
export type OptimizationRequest = z.infer<typeof optimizationRequestSchema>;

export interface OptimizationResult {
  totalWeight: number;
  selectedRecords: RecordItem[];
  missingConstraints?: string[]; // If solution couldn't satisfy all constraints
}

export interface CategoryCompareResult {
  categoryValue: string;
  totalWeight: number;
  selectedRecords: RecordItem[];
  missingConstraints?: string[];
  rank: number;
}

export interface CategoryOptimizationResult {
  categoryField: string;
  rankings: CategoryCompareResult[];
  bestCategory: string;
  bestScore: number;
}
