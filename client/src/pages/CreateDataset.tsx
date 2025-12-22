import { useState } from "react";
import { useLocation } from "wouter";
import { useCreateDataset } from "@/hooks/use-datasets";
import { PageHeader } from "@/components/PageHeader";
import { ArrowLeft, Loader2, Upload, File } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import Papa from "papaparse";
import * as XLSX from "xlsx";

export default function CreateDataset() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const createDataset = useCreateDataset();
  
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [jsonData, setJsonData] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useState<HTMLInputElement | null>(null)[1];

  const handleDrag = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    const files = e.dataTransfer.files;
    if (files && files[0]) {
      const file = files[0];
      handleFileUpload({ target: { files } } as any);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement> | any) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileLoading(true);
    setJsonError(null);

    try {
      const text = await file.text();
      let records: any[] = [];

      if (file.name.endsWith(".csv")) {
        // Parse CSV
        const papa = Papa.parse(text, {
          header: true,
          dynamicTyping: true,
          skipEmptyLines: true,
        });
        records = papa.data as any[];
      } else if (file.name.endsWith(".xlsx") || file.name.endsWith(".xls")) {
        // Parse Excel
        const workbook = XLSX.read(text, { type: "string" });
        const sheetName = workbook.SheetNames[0];
        records = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);
      } else {
        setJsonError("Please upload a CSV or Excel file");
        setFileLoading(false);
        return;
      }

      if (records.length === 0) {
        setJsonError("No data found in file");
        setFileLoading(false);
        return;
      }

      // Auto-fill name from filename if not set
      if (!name) {
        setName(file.name.replace(/\.[^/.]+$/, ""));
      }

      setJsonData(JSON.stringify(records, null, 2));
      toast({
        title: "Success",
        description: `Loaded ${records.length} records from file`,
      });
    } catch (err: any) {
      setJsonError("Failed to parse file: " + err.message);
    } finally {
      setFileLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJsonError(null);

    let parsedRecords;
    try {
      parsedRecords = JSON.parse(jsonData);
      if (!Array.isArray(parsedRecords)) {
        throw new Error("JSON must be an array of objects");
      }
    } catch (err: any) {
      setJsonError("Invalid JSON: " + err.message);
      return;
    }

    try {
      await createDataset.mutateAsync({
        name,
        description,
        records: parsedRecords,
      });
      
      toast({
        title: "Success",
        description: "Dataset created successfully",
      });
      setLocation("/");
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.message,
        variant: "destructive",
      });
    }
  };

  const loadExample = () => {
    setName("NBA Players 2024");
    setDescription("Top 50 players with stats for optimal team building.");
    setJsonData(JSON.stringify([
      { name: "LeBron James", position: "SF", ppg: 25.7, country: "USA", salary: 47607350 },
      { name: "Nikola Jokic", position: "C", ppg: 26.4, country: "Serbia", salary: 47607350 },
      { name: "Stephen Curry", position: "PG", ppg: 26.4, country: "USA", salary: 51915615 },
      { name: "Giannis Antetokounmpo", position: "PF", ppg: 30.4, country: "Greece", salary: 45640084 },
      { name: "Luka Doncic", position: "PG", ppg: 33.9, country: "Slovenia", salary: 40064220 },
      { name: "Joel Embiid", position: "C", ppg: 34.7, country: "Cameroon", salary: 47607350 },
      { name: "Jayson Tatum", position: "SF", ppg: 26.9, country: "USA", salary: 32600060 },
      { name: "Anthony Edwards", position: "SG", ppg: 25.9, country: "USA", salary: 13534817 },
      { name: "Devin Booker", position: "SG", ppg: 27.1, country: "USA", salary: 36016200 },
      { name: "Kevin Durant", position: "PF", ppg: 27.1, country: "USA", salary: 47645000 },
    ], null, 2));
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <Link href="/">
        <button className="flex items-center text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors">
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to datasets
        </button>
      </Link>

      <PageHeader 
        title="Create New Dataset" 
        description="Upload raw data to start optimizing. Supports CSV, Excel, and JSON formats."
      />

      <form onSubmit={handleSubmit} className="space-y-8 animate-in">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">Dataset Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary focus:outline-none transition-all"
              placeholder="e.g. NBA Players 2024"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Description (Optional)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full px-4 py-3 rounded-xl bg-background border border-border focus:ring-2 focus:ring-primary/20 focus:border-primary focus:outline-none transition-all resize-none"
              placeholder="Brief description of this dataset..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-3">Import Data</label>
            <div className="grid grid-cols-1 gap-4">
              {/* File Upload Section */}
              <div 
                className="relative"
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
              >
                <label className={`flex flex-col items-center justify-center w-full p-6 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${
                  dragActive 
                    ? "border-primary bg-primary/10" 
                    : "border-border bg-muted/30 hover:bg-muted/50"
                }`}>
                  <div className="flex flex-col items-center justify-center pt-5 pb-6">
                    <File className={`h-8 w-8 mb-2 ${dragActive ? "text-primary" : "text-muted-foreground"}`} />
                    <p className={`text-sm font-medium ${dragActive ? "text-primary" : ""}`}>
                      {fileLoading ? "Loading file..." : dragActive ? "Drop file here" : "Click to upload CSV or Excel file"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">or drag and drop</p>
                  </div>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={handleFileUpload}
                    disabled={fileLoading}
                    className="hidden"
                    data-testid="input-file-upload"
                  />
                </label>
              </div>

              {/* Manual JSON Entry */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-muted-foreground">Or paste JSON data:</label>
                  <button 
                    type="button" 
                    onClick={loadExample}
                    className="text-xs text-primary hover:text-primary/80 font-medium"
                  >
                    Load Example Data
                  </button>
                </div>
                <div className="relative">
                  <textarea
                    required
                    value={jsonData}
                    onChange={(e) => setJsonData(e.target.value)}
                    rows={12}
                    className={`w-full px-4 py-3 rounded-xl bg-muted/30 font-mono text-sm border focus:ring-2 focus:ring-primary/20 focus:outline-none transition-all resize-y ${jsonError ? 'border-destructive focus:border-destructive' : 'border-border focus:border-primary'}`}
                    placeholder={`[\n  { "name": "LeBron", "ppg": 25.7, "position": "SF" },\n  ...\n]`}
                    data-testid="textarea-json-data"
                  />
                  {jsonError && (
                    <div className="absolute bottom-4 left-4 right-4 bg-destructive/10 text-destructive text-sm p-3 rounded-lg border border-destructive/20 animate-in fade-in slide-in-from-bottom-2">
                      <span className="font-semibold">Error:</span> {jsonError}
                    </div>
                  )}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Paste a JSON array of objects, or upload a CSV/Excel file above. Keys can be anything (e.g., stats, attributes).
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 flex justify-end">
          <button
            type="submit"
            disabled={createDataset.isPending}
            className="flex items-center gap-2 px-8 py-3 rounded-xl font-semibold bg-primary text-primary-foreground shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none transition-all duration-200"
          >
            {createDataset.isPending ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <Upload className="h-5 w-5" />
                Create Dataset
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
