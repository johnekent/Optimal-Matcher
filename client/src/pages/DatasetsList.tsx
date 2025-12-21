import { useDatasets } from "@/hooks/use-datasets";
import { DatasetCard } from "@/components/DatasetCard";
import { PageHeader } from "@/components/PageHeader";
import { Link } from "wouter";
import { Plus } from "lucide-react";

export default function DatasetsList() {
  const { data: datasets, isLoading, error } = useDatasets();

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-20 w-1/3 bg-muted rounded-xl animate-pulse mb-8" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 bg-muted rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <h2 className="text-2xl font-bold text-destructive mb-2">Something went wrong</h2>
        <p className="text-muted-foreground">{error.message}</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <PageHeader 
        title="Your Datasets" 
        description="Manage your data collections and run optimization algorithms to find the perfect combinations."
        actions={
          <Link href="/new">
            <button className="flex items-center gap-2 px-6 py-3 rounded-xl font-semibold bg-primary text-primary-foreground shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200">
              <Plus className="h-5 w-5" />
              New Dataset
            </button>
          </Link>
        }
      />

      {datasets?.length === 0 ? (
        <div className="text-center py-20 bg-muted/30 rounded-3xl border border-dashed border-border">
          <div className="bg-background w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm border border-border">
            <Plus className="h-8 w-8 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-semibold mb-2">No datasets yet</h3>
          <p className="text-muted-foreground max-w-md mx-auto mb-6">
            Upload your first dataset to start optimizing. You can paste JSON directly or enter raw data.
          </p>
          <Link href="/new">
            <button className="px-5 py-2 rounded-lg font-medium text-primary bg-primary/10 hover:bg-primary/20 transition-colors">
              Create your first dataset
            </button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-in">
          {datasets?.map((dataset) => (
            <DatasetCard key={dataset.id} dataset={dataset} />
          ))}
        </div>
      )}
    </div>
  );
}
