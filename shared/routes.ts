import { z } from 'zod';
import { datasets, records, fieldAnalysis, displayFields, insertDatasetSchema, optimizationRequestSchema } from './schema';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

export const api = {
  datasets: {
    list: {
      method: 'GET' as const,
      path: '/api/datasets',
      responses: {
        200: z.array(z.custom<typeof datasets.$inferSelect>()),
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/datasets/:id',
      responses: {
        200: z.custom<typeof datasets.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    getRecords: {
      method: 'GET' as const,
      path: '/api/datasets/:id/records',
      responses: {
        200: z.array(z.custom<typeof records.$inferSelect>()),
        404: errorSchemas.notFound,
      },
    },
    extractFields: {
      method: 'POST' as const,
      path: '/api/datasets/:id/extract-fields',
      responses: {
        200: z.array(z.custom<typeof fieldAnalysis.$inferSelect>()),
        404: errorSchemas.notFound,
      },
    },
    getFieldAnalysis: {
      method: 'GET' as const,
      path: '/api/datasets/:id/field-analysis',
      responses: {
        200: z.array(z.custom<typeof fieldAnalysis.$inferSelect>()),
        404: errorSchemas.notFound,
      },
    },
    updateDisplayFields: {
      method: 'POST' as const,
      path: '/api/datasets/:id/display-fields',
      input: z.object({
        fieldNames: z.array(z.string())
      }),
      responses: {
        200: z.array(z.custom<typeof displayFields.$inferSelect>()),
        404: errorSchemas.notFound,
      },
    },
    getDisplayFields: {
      method: 'GET' as const,
      path: '/api/datasets/:id/display-fields',
      responses: {
        200: z.array(z.custom<typeof displayFields.$inferSelect>()),
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/datasets',
      input: insertDatasetSchema.extend({
        records: z.array(z.record(z.any()))
      }),
      responses: {
        201: z.custom<typeof datasets.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    optimize: {
      method: 'POST' as const,
      path: '/api/datasets/:id/optimize',
      input: optimizationRequestSchema,
      responses: {
        200: z.custom<{
          totalWeight: number;
          selectedRecords: typeof records.$inferSelect[];
          missingConstraints?: string[];
        } | {
          categoryField: string;
          rankings: {
            categoryValue: string;
            totalWeight: number;
            selectedRecords: typeof records.$inferSelect[];
            missingConstraints?: string[];
            rank: number;
          }[];
          bestCategory: string;
          bestScore: number;
        }>(),
        404: errorSchemas.notFound,
        400: errorSchemas.validation,
      }
    },
    update: {
      method: 'PATCH' as const,
      path: '/api/datasets/:id',
      input: z.object({
        name: z.string().min(1).optional(),
        description: z.string().optional(),
      }),
      responses: {
        200: z.custom<typeof datasets.$inferSelect>(),
        404: errorSchemas.notFound,
        400: errorSchemas.validation,
      }
    }
  },
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
