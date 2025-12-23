import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // List Datasets
  app.get(api.datasets.list.path, async (req, res) => {
    const datasets = await storage.getDatasets();
    res.json(datasets);
  });

  // Get Dataset
  app.get(api.datasets.get.path, async (req, res) => {
    const dataset = await storage.getDataset(Number(req.params.id));
    if (!dataset) {
      return res.status(404).json({ message: "Dataset not found" });
    }
    res.json(dataset);
  });

  // Get Dataset Records
  app.get(api.datasets.getRecords.path, async (req, res) => {
    const dataset = await storage.getDataset(Number(req.params.id));
    if (!dataset) {
      return res.status(404).json({ message: "Dataset not found" });
    }
    const records = await storage.getDatasetRecords(Number(req.params.id));
    res.json(records);
  });

  // Create Dataset (Upload)
  app.post(api.datasets.create.path, async (req, res) => {
    try {
      const input = api.datasets.create.input.parse(req.body);
      const { records, ...datasetData } = input;
      
      const dataset = await storage.createDataset(datasetData, records);
      res.status(201).json(dataset);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      throw err;
    }
  });

  // Extract Fields
  app.post(api.datasets.extractFields.path, async (req, res) => {
    try {
      const datasetId = Number(req.params.id);
      
      // Check if dataset exists
      const dataset = await storage.getDataset(datasetId);
      if (!dataset) {
        return res.status(404).json({ message: "Dataset not found" });
      }

      const analysis = await storage.extractFields(datasetId);
      res.json(analysis);
    } catch (err) {
      throw err;
    }
  });

  // Get Field Analysis
  app.get(api.datasets.getFieldAnalysis.path, async (req, res) => {
    try {
      const datasetId = Number(req.params.id);
      
      // Check if dataset exists
      const dataset = await storage.getDataset(datasetId);
      if (!dataset) {
        return res.status(404).json({ message: "Dataset not found" });
      }

      const analysis = await storage.getFieldAnalysis(datasetId);
      res.json(analysis);
    } catch (err) {
      throw err;
    }
  });

  // Update Display Fields
  app.post(api.datasets.updateDisplayFields.path, async (req, res) => {
    try {
      const datasetId = Number(req.params.id);
      const input = api.datasets.updateDisplayFields.input.parse(req.body);
      
      const dataset = await storage.getDataset(datasetId);
      if (!dataset) {
        return res.status(404).json({ message: "Dataset not found" });
      }

      const result = await storage.updateDisplayFields(datasetId, input.fieldNames);
      res.json(result);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      throw err;
    }
  });

  // Get Display Fields
  app.get(api.datasets.getDisplayFields.path, async (req, res) => {
    try {
      const datasetId = Number(req.params.id);
      
      const dataset = await storage.getDataset(datasetId);
      if (!dataset) {
        return res.status(404).json({ message: "Dataset not found" });
      }

      const result = await storage.getDisplayFields(datasetId);
      res.json(result);
    } catch (err) {
      throw err;
    }
  });

  // Run Optimization
  app.post(api.datasets.optimize.path, async (req, res) => {
    try {
      const input = api.datasets.optimize.input.parse(req.body);
      const datasetId = Number(req.params.id);
      
      // Check if dataset exists
      const dataset = await storage.getDataset(datasetId);
      if (!dataset) {
        return res.status(404).json({ message: "Dataset not found" });
      }

      // Check if this is a category comparison request
      if (input.categoryCompare) {
        const result = await storage.runCategoryOptimization(datasetId, input);
        res.json(result);
      } else {
        const result = await storage.runOptimization(datasetId, input);
        res.json(result);
      }
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      if (err instanceof Error) {
        return res.status(400).json({ message: err.message });
      }
      throw err;
    }
  });

  // Update Dataset (rename, description)
  app.patch(api.datasets.update.path, async (req, res) => {
    try {
      const input = api.datasets.update.input.parse(req.body);
      const datasetId = Number(req.params.id);
      
      const dataset = await storage.getDataset(datasetId);
      if (!dataset) {
        return res.status(404).json({ message: "Dataset not found" });
      }

      const updated = await storage.updateDataset(datasetId, input);
      res.json(updated);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      throw err;
    }
  });

  return httpServer;
}

// Seed function to add some demo data
async function seedDatabase() {
  const datasets = await storage.getDatasets();
  if (datasets.length === 0) {
    console.log("Seeding demo basketball dataset...");
    const demoRecords = [
      { name: "LeBron James", country: "USA", position: "SF", ppg: 27.1 },
      { name: "Stephen Curry", country: "USA", position: "PG", ppg: 26.4 },
      { name: "Nikola Jokic", country: "Serbia", position: "C", ppg: 26.1 },
      { name: "Giannis Antetokounmpo", country: "Greece", position: "PF", ppg: 30.4 },
      { name: "Luka Doncic", country: "Slovenia", position: "PG", ppg: 32.5 },
      { name: "Joel Embiid", country: "Cameroon", position: "C", ppg: 33.1 },
      { name: "Kevin Durant", country: "USA", position: "PF", ppg: 29.1 },
      { name: "Devin Booker", country: "USA", position: "SG", ppg: 27.8 },
      { name: "Jayson Tatum", country: "USA", position: "SF", ppg: 26.9 },
      { name: "Anthony Edwards", country: "USA", position: "SG", ppg: 25.9 },
      { name: "Bam Adebayo", country: "USA", position: "C", ppg: 19.3 },
      { name: "Jrue Holiday", country: "USA", position: "PG", ppg: 12.5 },
      { name: "Anthony Davis", country: "USA", position: "PF", ppg: 24.7 },
      { name: "Tyrese Haliburton", country: "USA", position: "PG", ppg: 20.1 },
      { name: "Kawhi Leonard", country: "USA", position: "SF", ppg: 23.7 }
    ];

    await storage.createDataset(
      { name: "NBA Player Stats 2024", description: "Demo dataset for basketball optimization" },
      demoRecords
    );
  }
}

// Execute seed
seedDatabase().catch(console.error);
