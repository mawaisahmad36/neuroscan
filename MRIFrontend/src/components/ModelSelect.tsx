import { Cpu, Loader2, WifiOff } from "lucide-react";
import { useEffect } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getApiUrl, getPreferredModel } from "@/lib/api";
import { useModels } from "@/lib/scans";

/** Dropdown of the models served by the Python API. Picks the user's preferred (or the default) model.
 *  `avoid`: a model id not to pick automatically (e.g. the model a saved scan already used, when comparing). */
export function ModelSelect({ value, onChange, id, avoid }: {
  value: string;
  onChange: (id: string) => void;
  id?: string;
  avoid?: string;
}) {
  const { data: models, isLoading, error, refetch } = useModels();

  useEffect(() => {
    if (!models?.length || models.some((m) => m.id === value)) return;
    const preferred = getPreferredModel();
    const options = models.filter((m) => m.id !== avoid);
    const pool = options.length ? options : models;
    const pick = pool.find((m) => m.id === preferred) ?? pool.find((m) => m.default) ?? pool[0];
    onChange(pick.id);
  }, [models, value, onChange, avoid]);

  if (isLoading) {
    return (
      <div className="h-9 flex items-center gap-2 px-3 rounded-md border border-input text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading models…
      </div>
    );
  }

  if (error || !models?.length) {
    return (
      <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2">
        <WifiOff className="h-4 w-4 shrink-0 mt-0.5" />
        <div>
          {error ? `AI server not reachable at ${getApiUrl()}.` : "The AI server has no models."} Start the backend
          (<code className="font-mono">backend\run.bat</code>, it can take a moment to start) and{" "}
          <button type="button" className="underline" onClick={() => refetch()}>retry</button>.
        </div>
      </div>
    );
  }

  const selected = models.find((m) => m.id === value);

  return (
    <div className="space-y-1.5">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue placeholder="Select a model" />
        </SelectTrigger>
        <SelectContent>
          {models.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              <span className="flex items-center gap-2">
                <Cpu className="h-3.5 w-3.5 text-primary" />
                {m.name}
                {m.test_accuracy != null && <span className="text-xs text-muted-foreground">· {m.test_accuracy}%</span>}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {selected && (selected.architecture || selected.description) && (
        <p className="text-xs text-muted-foreground">
          {[selected.architecture, selected.description].filter(Boolean).join(" — ")}
        </p>
      )}
    </div>
  );
}
