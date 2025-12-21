import { Link } from "wouter";
import { Dataset } from "@shared/schema";
import { ArrowRight, Database, Calendar } from "lucide-react";
import { format } from "date-fns";

export function DatasetCard({ dataset }: { dataset: Dataset }) {
  return (
    <Link href={`/datasets/${dataset.id}`}>
      <div className="group relative bg-card hover:bg-card/50 border border-border rounded-xl p-6 transition-all duration-300 hover:shadow-lg hover:-translate-y-1 cursor-pointer overflow-hidden">
        {/* Decorative gradient blob */}
        <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-primary/10 blur-3xl transition-all group-hover:bg-primary/20" />
        
        <div className="relative z-10">
          <div className="flex items-start justify-between">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary mb-4">
              <Database className="h-5 w-5" />
            </div>
            <ArrowRight className="h-5 w-5 text-muted-foreground opacity-0 -translate-x-2 transition-all group-hover:opacity-100 group-hover:translate-x-0" />
          </div>

          <h3 className="text-xl font-bold text-foreground font-display mb-2">{dataset.name}</h3>
          <p className="text-muted-foreground line-clamp-2 mb-4 h-10">
            {dataset.description || "No description provided."}
          </p>
          
          <div className="flex items-center text-sm text-muted-foreground mt-4 pt-4 border-t border-border/50">
            <Calendar className="h-4 w-4 mr-2" />
            Created {dataset.createdAt ? format(new Date(dataset.createdAt), 'MMM d, yyyy') : 'Unknown'}
          </div>
        </div>
      </div>
    </Link>
  );
}
