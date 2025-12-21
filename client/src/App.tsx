import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import DatasetsList from "@/pages/DatasetsList";
import CreateDataset from "@/pages/CreateDataset";
import DatasetDetails from "@/pages/DatasetDetails";

function Router() {
  return (
    <Switch>
      <Route path="/" component={DatasetsList} />
      <Route path="/new" component={CreateDataset} />
      <Route path="/datasets/:id" component={DatasetDetails} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Router />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
