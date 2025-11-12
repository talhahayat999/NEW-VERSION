import { useEffect, useRef, useState } from "react";
import { db } from "@/lib/db";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Upload, Database, Loader2, FileText, Trash2, Calendar, Bell } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const stores = ["products", "vendors", "sales", "purchases", "cashTransactions", "payments", "customers"];

// Local storage keys
const CLEANUP_INTERVAL_KEY = "cleanupInterval";
const LAST_CLEANUP_DATE_KEY = "lastCleanupDate";

export default function Backup() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isPdfExporting, setIsPdfExporting] = useState(false);
  const [isCleaning, setIsCleaning] = useState(false);
  const [openConfirm, setOpenConfirm] = useState(false);
  const [openCleanupReminder, setOpenCleanupReminder] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Cleanup reminder state
  const [cleanupInterval, setCleanupInterval] = useState<number>(180); // Default: 6 months
  const [lastCleanupDate, setLastCleanupDate] = useState<string | null>(null);
  const [nextCleanupDate, setNextCleanupDate] = useState<string | null>(null);

  useEffect(() => {
    loadCounts();
    loadCleanupSettings();
    checkCleanupReminder();
  }, []);

  // Load cleanup settings from localStorage
  const loadCleanupSettings = () => {
    const savedInterval = localStorage.getItem(CLEANUP_INTERVAL_KEY);
    const savedLastCleanup = localStorage.getItem(LAST_CLEANUP_DATE_KEY);

    if (savedInterval) {
      setCleanupInterval(parseInt(savedInterval));
    }

    if (savedLastCleanup) {
      setLastCleanupDate(savedLastCleanup);
      calculateNextCleanupDate(savedLastCleanup, parseInt(savedInterval || "180"));
    }
  };

  // Calculate next cleanup date
  const calculateNextCleanupDate = (lastDate: string, interval: number) => {
    const lastCleanup = new Date(lastDate);
    const nextCleanup = new Date(lastCleanup);
    nextCleanup.setDate(nextCleanup.getDate() + interval);
    setNextCleanupDate(nextCleanup.toISOString());
  };

  // Check if cleanup reminder should be shown
  const checkCleanupReminder = () => {
    const lastCleanup = localStorage.getItem(LAST_CLEANUP_DATE_KEY);
    const interval = parseInt(localStorage.getItem(CLEANUP_INTERVAL_KEY) || "180");

    if (!lastCleanup) {
      // First time user - set initial date
      const initialDate = new Date().toISOString();
      localStorage.setItem(LAST_CLEANUP_DATE_KEY, initialDate);
      setLastCleanupDate(initialDate);
      calculateNextCleanupDate(initialDate, interval);
      return;
    }

    const lastDate = new Date(lastCleanup);
    const nextDate = new Date(lastDate);
    nextDate.setDate(nextDate.getDate() + interval);
    const today = new Date();

    if (today >= nextDate) {
      setOpenCleanupReminder(true);
    }

    calculateNextCleanupDate(lastCleanup, interval);
  };

  const loadCounts = async () => {
    try {
      await db.init();
      const newCounts: Record<string, number> = {};
      for (const store of stores) {
        const data = await db.getAll(store);
        newCounts[store] = data?.length || 0;
      }
      setCounts(newCounts);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load counts");
    }
  };

  // ✅ Export as JSON
  const exportData = async () => {
    setIsExporting(true);
    try {
      await db.init();
      const data: Record<string, any[]> = {};
      for (const store of stores) {
        data[store] = await db.getAll(store);
      }
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const date = new Date().toISOString().slice(0, 10);
      a.download = `backup_${date}.json`;
      a.href = url;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Backup exported successfully!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to export backup");
    } finally {
      setIsExporting(false);
    }
  };

  // ✅ Export Summary as PDF
  const exportPDF = async () => {
    setIsPdfExporting(true);
    try {
      await db.init();
      const data: Record<string, any[]> = {};
      for (const store of stores) {
        data[store] = await db.getAll(store);
      }

      const date = new Date().toLocaleString();
      const doc = new jsPDF();

      doc.setFontSize(18);
      doc.text("Taj Autos - Backup Summary Report", 14, 15);

      doc.setFontSize(11);
      doc.text(`Generated on: ${date}`, 14, 25);
      doc.text(`Total Records Summary`, 14, 33);

      autoTable(doc, {
        startY: 38,
        head: [["Section", "Total Records"]],
        body: [
          ["Products", data.products.length],
          ["Vendors", data.vendors.length],
          ["Sales", data.sales.length],
          ["Purchases", data.purchases.length],
          ["Customers", data.customers.length],
          ["Cash Transactions", data.cashTransactions.length],
          ["Payments", data.payments.length],
        ],
      });

      doc.setFontSize(10);
      doc.text(
        "Note: This report shows a count summary of all stored records for quick verification.",
        14,
        doc.lastAutoTable.finalY + 10
      );

      doc.save(`backup_summary_${new Date().toISOString().slice(0, 10)}.pdf`);
      toast.success("PDF report generated successfully!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to generate PDF report");
    } finally {
      setIsPdfExporting(false);
    }
  };

  // ✅ Import Logic
  const handleImportClick = () => {
    setOpenConfirm(true);
  };

  const confirmImport = () => {
    setOpenConfirm(false);
    fileInputRef.current?.click();
  };

  const importData = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      await db.init();
      for (const store of stores) {
        await db.clear(store);
        if (data[store]) {
          for (const item of data[store]) {
            await db.add(store, item);
          }
        }
      }
      await loadCounts();
      toast.success("Data restored successfully!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to restore data");
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // ✅ Clean Database Function
  const handleCleanDatabase = async () => {
    setIsCleaning(true);
    try {
      await db.clearAllStores();
      await loadCounts();
      
      // Update last cleanup date
      const currentDate = new Date().toISOString();
      localStorage.setItem(LAST_CLEANUP_DATE_KEY, currentDate);
      setLastCleanupDate(currentDate);
      calculateNextCleanupDate(currentDate, cleanupInterval);
      
      toast.success("Database cleaned successfully!");
      setOpenCleanupReminder(false);
    } catch (err) {
      console.error(err);
      toast.error("Failed to clean database");
    } finally {
      setIsCleaning(false);
    }
  };

  // ✅ Save Cleanup Reminder Settings
  const saveCleanupSettings = () => {
    localStorage.setItem(CLEANUP_INTERVAL_KEY, cleanupInterval.toString());
    
    // If no last cleanup date exists, set it to now
    if (!lastCleanupDate) {
      const currentDate = new Date().toISOString();
      localStorage.setItem(LAST_CLEANUP_DATE_KEY, currentDate);
      setLastCleanupDate(currentDate);
    }
    
    calculateNextCleanupDate(lastCleanupDate || new Date().toISOString(), cleanupInterval);
    toast.success("Cleanup reminder settings saved!");
  };

  // Format date for display
  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Never";
    return new Date(dateString).toLocaleDateString();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-foreground">Backup & Restore</h2>
        <p className="text-muted-foreground">Secure your data with backup and restore options</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {/* ✅ Export JSON */}
        <Card className="shadow-card border-l-4 border-l-success">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-success/10">
                <Download className="h-5 w-5 text-success" />
              </div>
              <CardTitle>Export Data (JSON)</CardTitle>
            </div>
            <CardDescription>Download your full database backup as JSON</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              className="w-full bg-gradient-success text-success-foreground hover:opacity-90"
              onClick={exportData}
              disabled={isExporting}
            >
              {isExporting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              Export Database
            </Button>
          </CardContent>
        </Card>

        {/* ✅ Export PDF */}
        <Card className="shadow-card border-l-4 border-l-accent">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-accent/10">
                <FileText className="h-5 w-5 text-accent" />
              </div>
              <CardTitle>Export Summary (PDF)</CardTitle>
            </div>
            <CardDescription>Generate and download a summary report in PDF</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              className="w-full bg-gradient-accent text-accent-foreground hover:opacity-90"
              onClick={exportPDF}
              disabled={isPdfExporting}
            >
              {isPdfExporting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <FileText className="mr-2 h-4 w-4" />
              )}
              Export PDF Report
            </Button>
          </CardContent>
        </Card>

        {/* ✅ Import JSON */}
        <Card className="shadow-card border-l-4 border-l-primary">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-primary/10">
                <Upload className="h-5 w-5 text-primary" />
              </div>
              <CardTitle>Import Data</CardTitle>
            </div>
            <CardDescription>Restore database from a backup file</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              variant="outline"
              className="w-full"
              onClick={handleImportClick}
              disabled={isImporting}
            >
              {isImporting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              Import Database
            </Button>
            <input
              type="file"
              accept=".json"
              ref={fileInputRef}
              style={{ display: "none" }}
              onChange={importData}
            />
          </CardContent>
        </Card>
      </div>

      {/* ✅ Cleanup Reminder Section */}
      <Card className="shadow-card border-l-4 border-l-warning">
        <CardHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-warning/10">
              <Bell className="h-5 w-5 text-warning" />
            </div>
            <CardTitle>Cleanup Reminder</CardTitle>
          </div>
          <CardDescription>Set automatic reminders to backup and clean your database</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <Label htmlFor="cleanupInterval">Reminder Interval (Days)</Label>
              <Input
                id="cleanupInterval"
                type="number"
                value={cleanupInterval}
                onChange={(e) => setCleanupInterval(parseInt(e.target.value) || 180)}
                min="30"
                max="365"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Set how often you want to be reminded (30-365 days)
              </p>
            </div>
            
            <div className="space-y-2">
              <p className="text-sm font-medium">Last Cleanup</p>
              <p className="text-lg font-semibold text-foreground">
                {formatDate(lastCleanupDate)}
              </p>
            </div>
            
            <div className="space-y-2">
              <p className="text-sm font-medium">Next Due</p>
              <p className="text-lg font-semibold text-warning">
                {formatDate(nextCleanupDate)}
              </p>
            </div>
          </div>
          
          <Button 
            onClick={saveCleanupSettings}
            className="bg-warning text-warning-foreground hover:bg-warning/90"
          >
            <Calendar className="mr-2 h-4 w-4" />
            Save Reminder Settings
          </Button>
          
          <div className="p-3 rounded-lg bg-muted/50">
            <p className="text-sm text-muted-foreground">
              <strong>Tip:</strong> Regular cleanup helps maintain database performance and removes old test data.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* ✅ Stats Section */}
      <Card className="shadow-card">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-primary" />
            <CardTitle>Database Information</CardTitle>
          </div>
          <CardDescription>Current database statistics</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-4">
            {stores.map((store) => (
              <div key={store} className="p-4 rounded-lg bg-muted">
                <p className="text-sm text-muted-foreground capitalize">{store}</p>
                <p className="text-2xl font-bold text-foreground">{counts[store] || 0}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 p-4 rounded-lg bg-muted/50">
            <p className="text-sm text-muted-foreground">
              <strong>Backup Tip:</strong> Export backups regularly to avoid data loss. Clean your database periodically to remove test data.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Confirm Import Dialog */}
      <Dialog open={openConfirm} onOpenChange={setOpenConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Restore</DialogTitle>
            <DialogDescription>
              This will overwrite your current data. Are you sure you want to continue?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenConfirm(false)}>
              Cancel
            </Button>
            <Button onClick={confirmImport}>Continue</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cleanup Reminder Dialog */}
      <Dialog open={openCleanupReminder} onOpenChange={setOpenCleanupReminder}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-warning" />
              Backup & Cleanup Reminder
            </DialogTitle>
            <DialogDescription>
              It's time to backup and clean your local database to maintain optimal performance.
            </DialogDescription>
          </DialogHeader>
          
          <div className="py-4">
            <p className="text-sm text-muted-foreground mb-4">
              Last cleanup: <strong>{formatDate(lastCleanupDate)}</strong>
            </p>
            <div className="p-3 bg-warning/10 rounded-lg">
              <p className="text-sm text-warning-foreground">
                <strong>Recommendation:</strong> Export a backup before cleaning to preserve your data.
              </p>
            </div>
          </div>
          
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button 
              variant="outline" 
              onClick={() => setOpenCleanupReminder(false)}
              className="sm:flex-1"
            >
              Remind Me Later
            </Button>
            <Button 
              onClick={exportData}
              disabled={isExporting}
              className="sm:flex-1 bg-success text-success-foreground"
            >
              {isExporting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              Backup Now
            </Button>
            <Button 
              onClick={handleCleanDatabase}
              disabled={isCleaning}
              className="sm:flex-1 bg-warning text-warning-foreground"
            >
              {isCleaning ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              Clean Database
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}