import { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 animate-in">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground font-display">{title}</h1>
        {description && (
          <p className="mt-2 text-lg text-muted-foreground max-w-2xl text-balance">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-3">{actions}</div>}
    </div>
  );
}
