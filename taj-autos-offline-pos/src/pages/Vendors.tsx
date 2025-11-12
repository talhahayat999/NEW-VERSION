import React, { useEffect, useState } from "react";
import { db, Vendor } from "@/lib/db";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogHeader,
  DialogContent,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Plus, Search, Loader2, Calendar, Download, Printer } from "lucide-react";
import { toast } from "react-hot-toast";
import jsPDF from "jspdf";
import autoTable from 'jspdf-autotable';

// Import your logo (replace with your actual logo path)
import logo from '../../public/taj.png';

// Declare autoTable function on jsPDF
declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: any) => jsPDF;
    lastAutoTable?: {
      finalY: number;
    };
  }
}

type Payment = {
  id: string;
  vendorId: string;
  vendorName: string;
  amount: number;
  date: string;
  remarks?: string;
  type: 'debit' | 'credit';
  voucherNumber: string;
  narration: string;
};

type PurchaseInvoice = {
  id: string;
  invoiceNumber: string;
  vendorId: string;
  vendorName: string;
  date: string;
  items: {
    productId: string;
    productName: string;
    shelfQty: number;
    storeQty: number;
    unitPrice: number;
    totalPrice: number;
  }[];
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  status: "Pending" | "Paid" | "Partial";
  createdAt: string;
  updatedAt: string;
};

type LedgerEntry = {
  voucherNumber: string;
  date: string;
  narration: string;
  debit: number;
  credit: number;
  balance: number;
  type: 'purchase' | 'payment' | 'opening';
};

// Generate unique 4-digit ID for vendors
const generateVendorId = async (): Promise<string> => {
  const vendors = await db.getAll<Vendor>("vendors");
  let newId: string;
  do {
    newId = Math.floor(1000 + Math.random() * 9000).toString();
  } while (vendors.some((v) => v.id === newId));
  return newId;
};

export default function VendorsPage() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
  const [ledgerDialogOpen, setLedgerDialogOpen] = useState(false);
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [selectedVendorForLedger, setSelectedVendorForLedger] = useState<Vendor | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [vendorSearch, setVendorSearch] = useState("");
  const [vendorDropdownOpen, setVendorDropdownOpen] = useState(false);
  const [vendorSelectionResults, setVendorSelectionResults] = useState<Vendor[]>([]);
  const [selectedInvoiceForPayment, setSelectedInvoiceForPayment] = useState<PurchaseInvoice | null>(null);
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paymentRemarks, setPaymentRemarks] = useState("");
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [vendorToDelete, setVendorToDelete] = useState<Vendor | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [totalVendors, setTotalVendors] = useState(0);
  const [totalPending, setTotalPending] = useState(0);
  const [totalPaid, setTotalPaid] = useState(0);
  const [vendorPurchases, setVendorPurchases] = useState<PurchaseInvoice[]>([]);
  const [vendorPayments, setVendorPayments] = useState<Payment[]>([]);
  const [formData, setFormData] = useState({
    id: "",
    name: "",
    contactNumber: "",
    address: "",
    pendingAmount: 0,
  });

  // Initialize DB and fetch vendors
  useEffect(() => {
    const initDB = async () => {
      await db.init();
      await loadVendors();
      await loadSummary();
    };
    initDB();
    window.addEventListener("dbUpdated", loadVendors);
    return () => window.removeEventListener("dbUpdated", loadVendors);
  }, []);

  const loadVendors = async () => {
    const allVendors = await db.getAll<Vendor>("vendors");
    setVendors(allVendors);
  };

  const loadSummary = async () => {
    const allVendors = await db.getAll<Vendor>("vendors");
    const allPayments = await db.getAll<Payment>("payments");
    setTotalVendors(allVendors.length);
    setTotalPending(allVendors.reduce((sum, v) => sum + (v.pendingAmount || 0), 0));
    setTotalPaid(allPayments.reduce((sum, p) => sum + p.amount, 0));
  };

  // Handle field changes for add/edit vendor
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // Add or Update Vendor
  const handleSaveVendor = async () => {
    if (!formData.name || !formData.contactNumber || !formData.address) {
      toast.error("Please fill all fields");
      return;
    }
    setIsSaving(true);
    try {
      const vendorData: Vendor = {
        id: formData.id,
        name: formData.name,
        contactNumber: formData.contactNumber,
        address: formData.address,
        pendingAmount: editingVendor ? editingVendor.pendingAmount : 0,
      };
      if (editingVendor) {
        await db.update("vendors", vendorData);
        toast.success("Vendor updated successfully");
      } else {
        await db.add("vendors", vendorData);
        toast.success("Vendor added successfully");
      }
      await loadVendors();
      await loadSummary();
      setDialogOpen(false);
      setEditingVendor(null);
      setFormData({
        id: "",
        name: "",
        contactNumber: "",
        address: "",
        pendingAmount: 0,
      });
    } catch (err: any) {
      toast.error("Error saving vendor: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Vendor
  const handleDeleteVendor = async () => {
    if (!vendorToDelete) return;
    setIsDeleting(true);
    try {
      await db.delete("vendors", vendorToDelete.id);
      toast.success("Vendor deleted successfully");
      await loadVendors();
      await loadSummary();
      setConfirmDeleteOpen(false);
      setVendorToDelete(null);
      setDialogOpen(false);
    } catch (err: any) {
      toast.error("Error deleting vendor: " + err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  // Open edit vendor modal
  const openEditVendor = (vendor: Vendor) => {
    setEditingVendor(vendor);
    setFormData({
      id: vendor.id,
      name: vendor.name,
      contactNumber: vendor.contactNumber,
      address: vendor.address,
      pendingAmount: vendor.pendingAmount || 0,
    });
    setDialogOpen(true);
  };

  // Open new vendor modal
  const openNewVendor = async () => {
    const newId = await generateVendorId();
    setFormData({
      id: newId,
      name: "",
      contactNumber: "",
      address: "",
      pendingAmount: 0,
    });
    setEditingVendor(null);
    setDialogOpen(true);
  };

  // Search filter in main table
  const filteredVendors = vendors.filter(
    (v) =>
      v.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.id.includes(searchTerm)
  );

  // Vendor search for ledger
  useEffect(() => {
    if (!vendorSearch.trim()) {
      setVendorSelectionResults(vendors.slice(0, 10));
      return;
    }
    const q = vendorSearch.toLowerCase();
    setVendorSelectionResults(
      vendors.filter((v) => v.name.toLowerCase().includes(q) || v.id.includes(q)).slice(0, 20)
    );
  }, [vendorSearch, vendors]);

  // Select vendor for ledger
  const onSelectVendor = (v: Vendor) => {
    setSelectedVendorForLedger(v);
    setVendorSearch(v.name);
    setVendorDropdownOpen(false);
  };

  // Generate Ledger Data
  const generateLedgerData = async () => {
    if (!selectedVendorForLedger) {
      toast.error("Please select a vendor");
      return;
    }

    try {
      const from = fromDate ? new Date(fromDate) : new Date(0);
      const to = toDate ? new Date(toDate) : new Date();
      to.setHours(23, 59, 59, 999);

      const purchases = await db.getPurchaseInvoicesByVendor(selectedVendorForLedger.id);
      const payments = await db.getPaymentsByVendor(selectedVendorForLedger.id);

      // Filter by date range
      const filteredPurchases = purchases
        .filter((p) => {
          const d = new Date(p.date);
          return d >= from && d <= to;
        })
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      const filteredPayments = payments
        .filter((p) => {
          const d = new Date(p.date);
          return d >= from && d <= to;
        })
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      // Create ledger entries
      const entries: LedgerEntry[] = [];
      let runningBalance = 0;

      // Add opening balance entry
      entries.push({
        voucherNumber: "-0000000",
        date: "",
        narration: "Opening Balance",
        debit: 0,
        credit: 0,
        balance: runningBalance,
        type: 'opening'
      });

      // Combine and sort all transactions by date
      const allTransactions = [
        ...filteredPurchases.map(p => ({
          type: 'purchase' as const,
          voucherNumber: p.invoiceNumber,
          date: p.date,
          narration: `CREDIT SALE INVOICE: ${p.invoiceNumber}`,
          amount: p.totalAmount,
          isDebit: true
        })),
        ...filteredPayments.map(p => ({
          type: 'payment' as const,
          voucherNumber: p.id,
          date: p.date,
          narration: `Cash Received`,
          amount: p.amount,
          isDebit: false
        }))
      ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      // Process each transaction
      allTransactions.forEach(transaction => {
        if (transaction.isDebit) {
          runningBalance += transaction.amount;
          entries.push({
            voucherNumber: transaction.voucherNumber,
            date: new Date(transaction.date).toLocaleDateString(),
            narration: transaction.narration,
            debit: transaction.amount,
            credit: 0,
            balance: runningBalance,
            type: transaction.type
          });
        } else {
          runningBalance -= transaction.amount;
          entries.push({
            voucherNumber: transaction.voucherNumber,
            date: new Date(transaction.date).toLocaleDateString(),
            narration: transaction.narration,
            debit: 0,
            credit: transaction.amount,
            balance: runningBalance,
            type: transaction.type
          });
        }
      });

      setLedgerEntries(entries);
      
      if (entries.length === 1) {
        toast.error("No transactions found for the selected vendor and date range");
      }
    } catch (err: any) {
      console.error("Error generating ledger:", err);
      toast.error("Error generating ledger: " + (err.message || "Unknown error"));
    }
  };

  // Calculate ledger totals
  const calculateLedgerTotals = () => {
    const totalDebit = ledgerEntries.reduce((sum, entry) => sum + entry.debit, 0);
    const totalCredit = ledgerEntries.reduce((sum, entry) => sum + entry.credit, 0);
    const finalBalance = ledgerEntries[ledgerEntries.length - 1]?.balance || 0;
    return { totalDebit, totalCredit, finalBalance };
  };

  // Generate Professional A5 Bill/Receipt with Logo
  // Generate Professional Bill/Receipt - A5 Size with Logo
  // const generateProfessionalBill = () => {
  //   if (!selectedVendorForLedger || ledgerEntries.length === 0) return;

  //   try {
  //     // A5 size in mm (148 x 210)
  //     const doc = new jsPDF({
  //       orientation: 'portrait',
  //       unit: 'mm',
  //       format: 'a5'
  //     });
      
  //     const { totalDebit, totalCredit, finalBalance } = calculateLedgerTotals();
  //     const pageWidth = 148;
  //     const pageHeight = 210;

  //     // Add watermark logo in background (centered, faded)
  //     // Note: Replace '/logo.png' with your actual logo path/import
  //     try {
  //       doc.addImage('/logo.png', 'PNG', pageWidth/2 - 30, pageHeight/2 - 30, 60, 60, undefined, 'NONE');
  //       doc.setGState(new (doc as any).GState({ opacity: 0.1 }));
  //     } catch (e) {
  //       console.log("Logo watermark not added");
  //     }

  //     // Company Header with Logo
  //     doc.setFillColor(70, 130, 180);
  //     doc.rect(0, 0, pageWidth, 25, 'F');
      
  //     // Add main logo at top
  //     try {
  //       doc.addImage('/logo.png', 'PNG', pageWidth/2 - 10, 5, 20, 15);
  //     } catch (e) {
  //       // Fallback to text if logo not found
  //       doc.setTextColor(255, 255, 255);
  //       doc.setFontSize(16);
  //       doc.text("TAJ AUTOS", pageWidth/2, 12, { align: "center" });
  //     }
      
  //     doc.setTextColor(255, 255, 255);
  //     doc.setFontSize(10);
  //     doc.text("Vendor Account Statement", pageWidth/2, 20, { align: "center" });

  //     // Reset text color
  //     doc.setTextColor(0, 0, 0);

  //     // Vendor Details Box
  //     doc.setFillColor(240, 240, 240);
  //     doc.rect(10, 30, pageWidth - 20, 28, 'F');
  //     doc.setFontSize(10);
  //     doc.text("VENDOR INFORMATION", pageWidth/2, 36, { align: "center" });
  //     doc.setFontSize(8);
  //     doc.text(`Name: ${selectedVendorForLedger.name}`, 12, 42);
  //     doc.text(`Contact: ${selectedVendorForLedger.contactNumber}`, 12, 47);
  //     doc.text(`Address: ${selectedVendorForLedger.address}`, 12, 52);
  //     doc.text(`Period: ${fromDate || 'All'} to ${toDate || 'All'}`, 85, 42);
  //     doc.text(`Generated: ${new Date().toLocaleDateString()}`, 85, 47);

  //     // Transaction Details
  //     doc.setFontSize(10);
  //     doc.text("TRANSACTION DETAILS", pageWidth/2, 65, { align: "center" });

  //     autoTable(doc, {
  //       startY: 68,
  //       head: [['Date', 'Voucher', 'Description', 'Debit', 'Credit', 'Pending']],
  //       body: ledgerEntries.map(entry => [
  //         entry.date,
  //         entry.voucherNumber,
  //         entry.narration,
  //         entry.debit > 0 ? `Rs ${entry.debit.toLocaleString()}` : '',
  //         entry.credit > 0 ? `Rs ${entry.credit.toLocaleString()}` : '',
  //         `Rs ${entry.balance.toLocaleString()}`
  //       ]),
  //       styles: {
  //         fontSize: 7,
  //         cellPadding: 2,
  //       },
  //       headStyles: {
  //         fillColor: [70, 130, 180],
  //         textColor: 255,
  //         fontStyle: 'bold',
  //         fontSize: 7
  //       },
  //       columnStyles: {
  //         0: { cellWidth: 18 },
  //         1: { cellWidth: 20 },
  //         2: { cellWidth: 35 },
  //         3: { halign: 'right', cellWidth: 18 },
  //         4: { halign: 'right', cellWidth: 18 },
  //         5: { halign: 'right', cellWidth: 19 }
  //       },
  //       margin: { left: 10, right: 10 }
  //     });

  //     // Summary Box AFTER table
  //     const finalY = (doc as any).lastAutoTable?.finalY || 68;
  //     doc.setFillColor(220, 220, 220);
  //     doc.rect(10, finalY + 5, pageWidth - 20, 22, 'F');
  //     doc.setFontSize(9);
  //     doc.text("ACCOUNT SUMMARY", pageWidth/2, finalY + 11, { align: "center" });
  //     doc.setFontSize(8);
  //     doc.text(`Total Purchases: Rs ${totalDebit.toLocaleString()}`, 15, finalY + 16);
  //     doc.text(`Total Payments: Rs ${totalCredit.toLocaleString()}`, 15, finalY + 21);
  //     doc.text(`Pending: Rs ${finalBalance.toLocaleString()}`, pageWidth - 15, finalY + 18.5, { align: "right" });

  //     // Footer
  //     doc.setFontSize(8);
  //     doc.text("Thank you for your business!", pageWidth/2, finalY + 33, { align: "center" });
  //     doc.text("Authorized Signature: ____________", 15, finalY + 40);
  //     doc.text("Stamp", pageWidth - 15, finalY + 40, { align: "right" });

  //     doc.autoPrint();
  //     doc.output("dataurlnewwindow");
  //   } catch (error) {
  //     console.error("Bill generation error:", error);
  //     toast.error("Error generating bill. Please try again.");
  //   }
  // };

  // Generate A5 PDF Ledger Report
  const generateLedgerPDF = () => {
    if (!selectedVendorForLedger || ledgerEntries.length === 0) return;

    try {
      // Create A5 size PDF
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a5'
      });

      const { totalDebit, totalCredit, finalBalance } = calculateLedgerTotals();
      const pageWidth = doc.internal.pageSize.getWidth();

      // Header with Logo
      doc.setFillColor(70, 130, 180);
      doc.rect(0, 0, pageWidth, 20, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.text("TAJ AUTOS", pageWidth / 2, 8, { align: "center" });
      doc.setFontSize(10);
      doc.text("Vendor Account Ledger", pageWidth / 2, 14, { align: "center" });

      // Vendor Info
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(8);
      doc.text(`Vendor: ${selectedVendorForLedger.name}`, 10, 25);
      doc.text(`Contact: ${selectedVendorForLedger.contactNumber}`, 10, 30);
      doc.text(`Period: ${fromDate || 'All'} - ${toDate || 'All'}`, 10, 35);
      doc.text(`Generated: ${new Date().toLocaleDateString()}`, 10, 40);

      // Ledger Table
      autoTable(doc, {
        startY: 45,
        head: [['Voucher', 'Date', 'Narration', 'Debit', 'Credit', 'Pending']],
        body: ledgerEntries.map(entry => [
          entry.voucherNumber,
          entry.date,
          entry.narration.length > 25 ? entry.narration.substring(0, 25) + '...' : entry.narration,
          entry.debit > 0 ? entry.debit.toLocaleString() : '-',
          entry.credit > 0 ? entry.credit.toLocaleString() : '-',
          entry.balance.toLocaleString()
        ]),
        styles: {
          fontSize: 6,
          cellPadding: 2,
        },
        headStyles: {
          fillColor: [70, 130, 180],
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 7
        },
        columnStyles: {
          3: { halign: 'right' },
          4: { halign: 'right' },
          5: { halign: 'right' }
        },
        margin: { left: 10, right: 10 }
      });

      // Summary at bottom
      const finalY = (doc as any).lastAutoTable?.finalY || 45;
      doc.setFontSize(8);
      doc.setTextColor(0, 0, 0);
      
      doc.text("Total Debit:", 20, finalY + 10);
      doc.text(`Rs ${totalDebit.toLocaleString()}`, 50, finalY + 10);
      
      doc.text("Total Credit:", 20, finalY + 15);
      doc.text(`Rs ${totalCredit.toLocaleString()}`, 50, finalY + 15);
      
      doc.text("Final Pending:", 20, finalY + 20);
      doc.text(`Rs ${finalBalance.toLocaleString()}`, 50, finalY + 20);

      doc.text("Signature: ___________________", 20, finalY + 30);
      doc.text("Stamp", pageWidth - 20, finalY + 30, { align: "right" });

      doc.autoPrint();
      doc.output("dataurlnewwindow");
    } catch (error) {
      console.error("PDF generation error:", error);
      toast.error("Error generating PDF. Please try again.");
    }
  };

  // Open Ledger Modal
  const openLedgerModal = () => {
    setFromDate("");
    setToDate("");
    setVendorSearch("");
    setSelectedVendorForLedger(null);
    setLedgerEntries([]);
    setLedgerDialogOpen(true);
  };

  // Set previous week dates
  const setPreviousWeek = () => {
    const today = new Date();
    const lastWeek = new Date(today);
    lastWeek.setDate(today.getDate() - 7);
    setFromDate(lastWeek.toISOString().slice(0, 10));
    setToDate(today.toISOString().slice(0, 10));
  };

  const { totalDebit, totalCredit, finalBalance } = calculateLedgerTotals();

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="sticky top-0 bg-background z-10 pb-3 border-b">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              Vendor Management
            </h2>
            <p className="text-muted-foreground">
              Manage your suppliers and payments
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={openLedgerModal}>
              <Download className="mr-2 h-4 w-4" />
              Accounts Ledger
            </Button>
            <Button
              className="bg-gradient-primary text-primary-foreground hover:opacity-90"
              onClick={openNewVendor}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Vendor
            </Button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>Total Vendors</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalVendors}</p>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>Total Pending</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">Rs {totalPending.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>Total Paid</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">Rs {totalPaid.toLocaleString()}</p>
          </CardContent>
        </Card>
      </div>

      {/* Table Section */}
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Vendors</CardTitle>
          <CardDescription>All suppliers and payment statuses</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex justify-between items-center mb-4">
            <div className="relative w-72">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name or ID..."
                className="pl-8"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          {/* Data Table */}
          <div className="overflow-x-auto max-h-[65vh] border rounded-md">
            <table className="w-full border-collapse">
              <thead className="bg-muted text-muted-foreground sticky top-0">
                <tr>
                  <th className="text-left p-2">ID</th>
                  <th className="text-left p-2">Name</th>
                  <th className="text-left p-2">Contact</th>
                  <th className="text-left p-2">Address</th>
                  <th className="text-left p-2">Pending Amount</th>
                  <th className="text-left p-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredVendors.length > 0 ? (
                  filteredVendors.map((v) => (
                    <tr
                      key={v.id}
                      className="border-t hover:bg-muted/50 transition-colors cursor-pointer"
                      onDoubleClick={() => openEditVendor(v)}
                    >
                      <td className="p-2">{v.id}</td>
                      <td className="p-2">{v.name}</td>
                      <td className="p-2">{v.contactNumber}</td>
                      <td className="p-2">{v.address}</td>
                      <td className="p-2">Rs {(v.pendingAmount || 0).toLocaleString()}</td>
                      <td className="p-2">
                        {v.pendingAmount === 0 ? (
                          <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-green-100 text-green-800">
                            Paid
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-red-100 text-red-800">
                            Pending
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="text-center py-6 text-muted-foreground">
                      No vendors found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Accounts Ledger Dialog */}
      <Dialog open={ledgerDialogOpen} onOpenChange={setLedgerDialogOpen}>
        <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Accounts Ledger</DialogTitle>
            <DialogDescription>
              Generate vendor accounts ledger report
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Date Range */}
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <Label>From Date</Label>
                <Input 
                  type="date" 
                  value={fromDate} 
                  onChange={(e) => setFromDate(e.target.value)} 
                />
              </div>
              <div className="flex-1">
                <Label>To Date</Label>
                <Input 
                  type="date" 
                  value={toDate} 
                  onChange={(e) => setToDate(e.target.value)} 
                />
              </div>
              <Button variant="outline" onClick={setPreviousWeek}>
                <Calendar className="mr-2 h-4 w-4" />
                Previous Week
              </Button>
            </div>

            {/* Vendor Selection */}
            <div className="relative">
              <Label>Select Vendor</Label>
              <Input
                value={vendorSearch}
                onChange={(e) => {
                  setVendorSearch(e.target.value);
                  setVendorDropdownOpen(true);
                }}
                onFocus={() => setVendorDropdownOpen(true)}
                placeholder="Type vendor name or id..."
              />
              {vendorDropdownOpen && vendorSelectionResults.length > 0 && (
                <div className="absolute z-20 w-full mt-1 bg-white border rounded-md shadow-md max-h-56 overflow-y-auto">
                  {vendorSelectionResults.map((v) => (
                    <div
                      key={v.id}
                      className="p-2 hover:bg-gray-100 cursor-pointer"
                      onClick={() => onSelectVendor(v)}
                    >
                      <div className="font-medium">
                        {v.name} ({v.id})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Button onClick={generateLedgerData} className="w-full">
              Generate Ledger
            </Button>
          </div>

          {/* Ledger Table */}
          {ledgerEntries.length > 0 && (
            <div className="mt-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-lg">
                  Ledger for: {selectedVendorForLedger?.name}
                </h3>
                <div className="flex gap-2">
                  {/* <Button variant="outline" onClick={generateProfessionalBill}>
                    <Printer className="mr-2 h-4 w-4" />
                    PRINT BILL
                  </Button> */}
                  <Button onClick={generateLedgerPDF}>
                    <Download className="mr-2 h-4 w-4" />
                    DOWNLOAD PDF
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto border rounded-md max-h-96">
                <table className="w-full border-collapse">
                  <thead className="bg-muted sticky top-0">
                    <tr>
                      <th className="p-2 text-left border">Voucher #</th>
                      <th className="p-2 text-left border">Date</th>
                      <th className="p-2 text-left border">Narration</th>
                      <th className="p-2 text-right border">Debit (Rs)</th>
                      <th className="p-2 text-right border">Credit (Rs)</th>
                      <th className="p-2 text-right border">Pending (Rs)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledgerEntries.map((entry, index) => (
                      <tr key={index} className="border-t hover:bg-muted/50">
                        <td className="p-2 border font-mono text-xs">{entry.voucherNumber}</td>
                        <td className="p-2 border">{entry.date}</td>
                        <td className="p-2 border">{entry.narration}</td>
                        <td className="p-2 border text-right font-medium">
                          {entry.debit > 0 ? `Rs ${entry.debit.toLocaleString()}` : '-'}
                        </td>
                        <td className="p-2 border text-right font-medium">
                          {entry.credit > 0 ? `Rs ${entry.credit.toLocaleString()}` : '-'}
                        </td>
                        <td className="p-2 border text-right font-bold">
                          Rs {entry.balance.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals Section */}
              <div className="mt-4 p-4 bg-blue-50 rounded-lg">
                <h4 className="font-bold text-lg mb-2">Ledger Summary</h4>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm text-gray-600">Total Debit</p>
                    <p className="text-lg font-bold">Rs {totalDebit.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Total Credit</p>
                    <p className="text-lg font-bold">Rs {totalCredit.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Final Pending</p>
                    <p className="text-lg font-bold">Rs {finalBalance.toLocaleString()}</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add/Edit Vendor Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingVendor ? "Edit Vendor" : "Add Vendor"}</DialogTitle>
            <DialogDescription>
              {editingVendor ? "Update vendor information" : "Add a new vendor to the system"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>ID</Label>
              <Input name="id" value={formData.id} disabled />
            </div>
            <div>
              <Label>Vendor Name</Label>
              <Input name="name" value={formData.name} onChange={handleChange} />
            </div>
            <div>
              <Label>Contact Number</Label>
              <Input name="contactNumber" value={formData.contactNumber} onChange={handleChange} />
            </div>
            <div>
              <Label>Address</Label>
              <Input name="address" value={formData.address} onChange={handleChange} />
            </div>
          </div>
          <DialogFooter className="pt-4 flex justify-between">
            {editingVendor && (
              <Button
                variant="destructive"
                onClick={() => {
                  setVendorToDelete(editingVendor);
                  setConfirmDeleteOpen(true);
                }}
                disabled={isDeleting}
              >
                {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Delete Vendor
              </Button>
            )}
            <Button onClick={handleSaveVendor} disabled={isSaving}>
              {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingVendor ? "Update Vendor" : "Save Vendor"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent className="sm:max-w-sm text-center">
          <DialogHeader>
            <DialogTitle>Confirm Delete</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this vendor? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-4 flex justify-center gap-2">
            <Button variant="outline" onClick={() => setConfirmDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteVendor} disabled={isDeleting}>
              {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}