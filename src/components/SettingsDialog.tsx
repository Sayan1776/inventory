import { useRef, useState } from "react";
import { Database, Download, RotateCcw, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { isNativeApp } from "@/lib/api";
import type { LibraryEntry, ThemeMode } from "@/types/library";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  backendConnected: boolean;
  dbPath?: string;
  entries: LibraryEntry[];
  onImportEntries: (entries: LibraryEntry[]) => Promise<void>;
  onClearSamples: () => Promise<void>;
  onRestoreSamples: () => Promise<void>;
}

export function SettingsDialog({
  open,
  onOpenChange,
  themeMode,
  onChangeTheme,
  backendConnected,
  dbPath,
  entries,
  onImportEntries,
  onClearSamples,
  onRestoreSamples,
}: SettingsDialogProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleExport = async () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      entries,
    };
    const json = JSON.stringify(payload, null, 2);

    if (isNativeApp()) {
      try {
        await Filesystem.writeFile({
          path: "AniVault/anivault-library.json",
          data: json,
          directory: Directory.Documents,
          encoding: Encoding.UTF8,
          recursive: true,
        });
        setStatusMessage("Exported backup to Documents/AniVault/anivault-library.json.");
        return;
      } catch {
        // fallback to blob download if Documents write is unavailable
      }
    }

    const blob = new Blob([json], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "anivault-library.json";
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage("Exported JSON backup.");
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed.entries;
      if (!Array.isArray(list)) {
        setStatusMessage("JSON file does not contain an entries array.");
        return;
      }
      await onImportEntries(list as LibraryEntry[]);
      setStatusMessage(`Imported ${list.length} entries into your library.`);
    } catch {
      setStatusMessage("Could not parse JSON file.");
    }
  };

  const sampleCount = entries.filter((item) => item.isSample).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Settings and database</DialogTitle>
          <DialogDescription>
            Manage your appearance preferences and local JSON database.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* Storage status */}
          <div className="rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--ink-primary)]">
              <Database className="h-4 w-4" />
              <span>
                {backendConnected
                  ? "Connected to local db.json server"
                  : isNativeApp()
                    ? "Saved natively on this device"
                    : "On-device storage (IndexedDB + local backup)"}
              </span>
            </div>
            <p className="text-[13px] text-[var(--ink-secondary)] break-all">
              {backendConnected && dbPath
                ? `Active file: ${dbPath}`
                : isNativeApp() && dbPath
                  ? `Stored in ${dbPath}. Export JSON anytime to back up or move your library.`
                  : "Your library is saved persistently on this device and works offline. Export JSON anytime for backups or transfers."}
            </p>
          </div>

          {/* Theme */}
          <div className="space-y-1.5">
            <label className="block text-[14px] font-semibold text-[var(--ink-primary)]">
              Theme preference
            </label>
            <Select
              value={themeMode}
              onValueChange={(v) => onChangeTheme(v as ThemeMode)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dark">Dark cinema</SelectItem>
                <SelectItem value="light">Light archival</SelectItem>
                <SelectItem value="system">System preference</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Backup & Samples */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
            <div className="text-[14px] font-semibold text-[var(--ink-primary)]">
              Library JSON management
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button variant="secondary" onClick={handleExport}>
                <Download className="h-4 w-4" />
                <span>Export JSON</span>
              </Button>
              <Button
                variant="secondary"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                <span>Import JSON</span>
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleImport}
              />

              <Button
                variant="secondary"
                disabled={sampleCount === 0}
                onClick={async () => {
                  await onClearSamples();
                  setStatusMessage("Cleared sample entries.");
                }}
              >
                <Trash2 className="h-4 w-4" />
                <span>Clear samples ({sampleCount})</span>
              </Button>

              <Button
                variant="secondary"
                onClick={async () => {
                  await onRestoreSamples();
                  setStatusMessage("Restored default seed database.");
                }}
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restore seed db.json</span>
              </Button>
            </div>
          </div>

          {statusMessage && (
            <p className="text-[13px] text-[var(--ink-secondary)]">
              {statusMessage}
            </p>
          )}

          <div className="num text-[12px] text-[var(--ink-muted)]">
            AniVault v1.1.1
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
