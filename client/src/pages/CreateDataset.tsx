import { useState } from "react";
import { useLocation } from "wouter";
import { useCreateDataset } from "@/hooks/use-datasets";
import { PageHeader } from "@/components/PageHeader";
import { ArrowLeft, Loader2, Upload } from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";

export default function CreateDataset() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const createDataset = useCreateDataset();
  
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [jsonData, setJsonData] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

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
        description="Upload raw data to start optimizing. Currently supporting JSON format."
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
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-sm font-medium">Data (JSON Array)</label>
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
              />
              {jsonError && (
                <div className="absolute bottom-4 left-4 right-4 bg-destructive/10 text-destructive text-sm p-3 rounded-lg border border-destructive/20 animate-in fade-in slide-in-from-bottom-2">
                  <span className="font-semibold">Error:</span> {jsonError}
                </div>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Paste a JSON array of objects. Keys can be anything (e.g., stats, attributes).
            </p>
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
