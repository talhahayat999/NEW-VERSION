import React, { useEffect, useState } from "react";
import { db, Customers as CustomerType, Sale, GeneralTransaction } from "@/lib/db";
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
import { Plus, Search, Loader2, Calendar, Download, Edit, Trash2, Filter } from "lucide-react";
import { toast } from "react-hot-toast";
import jsPDF from "jspdf";
// import autoTable from 'jspdf-autotable';
import autoTable from "jspdf-autotable";


// Declare autoTable function on jsPDF
declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: any) => jsPDF;
    lastAutoTable?: {
      finalY: number;
    };
  }
}

interface Customer {
  id: string;
  name: string;
  mobileNo: string;
  address: string;
  paymentType: "Cash" | "Credit";
  pendingAmount?: number;
  status?: "Paid" | "Pending";
  createdAt?: string;
  updatedAt?: string;
}

type LedgerEntry = {
  voucherNumber: string;
  date: string;
  narration: string;
  debit: number;
  credit: number;
  balance: number;
  type: 'sale' | 'payment' | 'opening';
};

// Generate unique 4-digit ID for customers
const generateCustomerId = async (): Promise<string> => {
  const customers = await db.getAll<Customer>("customers");
  let newId: string;
  do {
    newId = Math.floor(1000 + Math.random() * 9000).toString();
  } while (customers.some((c) => c.id === newId));
  return newId;
};

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | "Paid" | "Pending">("All");
  const [paymentTypeFilter, setPaymentTypeFilter] = useState<"All" | "Cash" | "Credit">("All");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [ledgerDialogOpen, setLedgerDialogOpen] = useState(false);
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [selectedCustomerForLedger, setSelectedCustomerForLedger] = useState<Customer | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [customerSelectionResults, setCustomerSelectionResults] = useState<Customer[]>([]);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [totalCustomers, setTotalCustomers] = useState(0);
  const [totalPending, setTotalPending] = useState(0);
  const [totalCreditCustomers, setTotalCreditCustomers] = useState(0);
  const [formData, setFormData] = useState({
    id: "",
    name: "",
    mobileNo: "",
    address: "",
    paymentType: "Cash" as "Cash" | "Credit",
    pendingAmount: 0,
  });
  const [printConfirmOpen, setPrintConfirmOpen] = useState(false);
  const [ledgerSummary, setLedgerSummary] = useState({
    totalDebit: 0,
    totalCredit: 0,
    openingBalance: 0,
    finalBalance: 0,
    totalTransactions: 0
  });

  // Initialize DB and fetch customers
  useEffect(() => {
    const initDB = async () => {
      await db.init();
      await loadCustomers();
      await loadSummary();
    };
    initDB();
  }, []);

  const loadCustomers = async () => {
    try {
      const allCustomers = await db.getAll<Customer>("customers");
      console.log("Loaded customers:", allCustomers);

      // Ensure all customers have required fields
      const normalizedCustomers = (allCustomers || []).map(customer => ({
        id: customer.id || "",
        name: customer.name || "",
        mobileNo: customer.mobileNo || "",
        address: customer.address || "",
        paymentType: customer.paymentType || "Cash",
        pendingAmount: customer.pendingAmount || 0,
        status: (customer.pendingAmount || 0) > 0 ? "Pending" : "Paid" as "Paid" | "Pending",
        createdAt: customer.createdAt || new Date().toISOString(),
        updatedAt: customer.updatedAt || new Date().toISOString(),
      }));

      setCustomers(normalizedCustomers);
    } catch (error) {
      console.error("Error loading customers:", error);
      toast.error("Failed to load customers");
    }
  };

  const loadSummary = async () => {
    const allCustomers = await db.getAll<Customer>("customers");
    setTotalCustomers(allCustomers.length);
    setTotalPending(allCustomers.reduce((sum, c) => sum + (c.pendingAmount || 0), 0));
    setTotalCreditCustomers(allCustomers.filter(c => c.paymentType === "Credit").length);
  };

  // Handle field changes for add/edit customer
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === "pendingAmount" ? Number(value) : value
    }));
  };

  // Add or Update Customer
  const handleSaveCustomer = async () => {
    if (!formData.name || !formData.mobileNo || !formData.address) {
      toast.error("Please fill all fields");
      return;
    }
    setIsSaving(true);
    try {
      const customerData: Customer = {
        id: formData.id,
        name: formData.name,
        mobileNo: formData.mobileNo,
        address: formData.address,
        paymentType: formData.paymentType,
        pendingAmount: formData.pendingAmount || 0,
        status: (formData.pendingAmount || 0) > 0 ? "Pending" : "Paid",
        createdAt: editingCustomer ? editingCustomer.createdAt : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (editingCustomer) {
        await db.update("customers", customerData);
        toast.success("Customer updated successfully");
      } else {
        await db.add("customers", customerData);
        toast.success("Customer added successfully");
      }

      await loadCustomers();
      await loadSummary();
      setDialogOpen(false);
      setEditingCustomer(null);
      setFormData({
        id: "",
        name: "",
        mobileNo: "",
        address: "",
        paymentType: "Cash",
        pendingAmount: 0,
      });
    } catch (err: any) {
      toast.error("Error saving customer: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Customer
  const handleDeleteCustomer = async () => {
    if (!customerToDelete) return;
    setIsDeleting(true);
    try {
      await db.delete("customers", customerToDelete.id);
      toast.success("Customer deleted successfully");
      await loadCustomers();
      await loadSummary();
      setConfirmDeleteOpen(false);
      setCustomerToDelete(null);
      setDialogOpen(false);
    } catch (err: any) {
      toast.error("Error deleting customer: " + err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  // Open edit customer modal
  const openEditCustomer = (customer: Customer) => {
    setEditingCustomer(customer);
    setFormData({
      id: customer.id,
      name: customer.name,
      mobileNo: customer.mobileNo,
      address: customer.address,
      paymentType: customer.paymentType,
      pendingAmount: customer.pendingAmount || 0,
    });
    setDialogOpen(true);
  };

  // Open new customer modal
  const openNewCustomer = async () => {
    const newId = await generateCustomerId();
    setFormData({
      id: newId,
      name: "",
      mobileNo: "",
      address: "",
      paymentType: "Cash",
      pendingAmount: 0,
    });
    setEditingCustomer(null);
    setDialogOpen(true);
  };

  // Filter customers based on search term and filters
  const filteredCustomers = customers.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.mobileNo.includes(searchTerm) ||
      c.id.includes(searchTerm);

    const matchesStatus = statusFilter === "All" ? true :
      (statusFilter === "Pending" ? (c.pendingAmount || 0) > 0 : (c.pendingAmount || 0) === 0);

    const matchesPaymentType = paymentTypeFilter === "All" ? true :
      c.paymentType === paymentTypeFilter;

    return matchesSearch && matchesStatus && matchesPaymentType;
  });

  // Customer search for ledger
  useEffect(() => {
    if (!customerSearch.trim()) {
      setCustomerSelectionResults(customers.slice(0, 10));
      return;
    }
    const q = customerSearch.toLowerCase();
    setCustomerSelectionResults(
      customers.filter((c) => c.name.toLowerCase().includes(q) || c.id.includes(q)).slice(0, 20)
    );
  }, [customerSearch, customers]);

  // Select customer for ledger
  const onSelectCustomer = (c: Customer) => {
    setSelectedCustomerForLedger(c);
    setCustomerSearch(c.name);
    setCustomerDropdownOpen(false);
  };

  // Generate Ledger Data - FIXED VERSION
  const generateLedgerData = async () => {
    if (!selectedCustomerForLedger) {
      toast.error("Please select a customer");
      return;
    }

    try {
      const from = fromDate ? new Date(fromDate) : new Date(0);
      const to = toDate ? new Date(toDate) : new Date();
      to.setHours(23, 59, 59, 999);

      // Get sales and cash transactions for the selected customer
      const [allSales, allCashTransactions] = await Promise.all([
        db.getAll<Sale>("sales"),
        db.getAllGeneralTransactions()
      ]);

      const customerSales = allSales.filter(sale => sale.customerId === selectedCustomerForLedger.id);

      // Get customer cash receipts from general transactions
      const customerReceipts = allCashTransactions.filter(
        transaction =>
          transaction.sourceType === "Customer" &&
          transaction.entityId === selectedCustomerForLedger.id &&
          transaction.type === "ReceiptIn"
      );

      // Filter by date range
      const filteredSales = customerSales
        .filter((s) => {
          const d = new Date(s.saleDate);
          return d >= from && d <= to;
        })
        .sort((a, b) => new Date(a.saleDate).getTime() - new Date(b.saleDate).getTime());

      const filteredReceipts = customerReceipts
        .filter((r) => {
          const d = new Date(r.date);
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
      const allTransactions: Array<{
        type: 'sale' | 'payment';
        date: Date;
        amount: number;
        voucherNumber: string;
        narration: string;
      }> = [];

      // Add sales transactions
      filteredSales.forEach(sale => {
        allTransactions.push({
          type: 'sale',
          date: new Date(sale.saleDate),
          amount: sale.totalAmount,
          voucherNumber: sale.invoiceNumber,
          narration: `SALE INVOICE: ${sale.invoiceNumber}`
        });
      });

      // Add receipt transactions
      filteredReceipts.forEach(receipt => {
        allTransactions.push({
          type: 'payment',
          date: new Date(receipt.date),
          amount: receipt.amount,
          voucherNumber: receipt.id,
          narration: `CASH RECEIPT: ${receipt.remarks || 'Payment Received'}`
        });
      });

      // Sort all transactions by date
      allTransactions.sort((a, b) => a.date.getTime() - b.date.getTime());

      // Process each transaction
      allTransactions.forEach(transaction => {
        if (transaction.type === 'sale') {
          // Sale entry (debit)
          runningBalance += transaction.amount;
          entries.push({
            voucherNumber: transaction.voucherNumber,
            date: transaction.date.toLocaleDateString(),
            narration: transaction.narration,
            debit: transaction.amount,
            credit: 0,
            balance: runningBalance,
            type: 'sale'
          });
        } else {
          // Payment entry (credit)
          runningBalance -= transaction.amount;
          entries.push({
            voucherNumber: transaction.voucherNumber,
            date: transaction.date.toLocaleDateString(),
            narration: transaction.narration,
            debit: 0,
            credit: transaction.amount,
            balance: runningBalance,
            type: 'payment'
          });
        }
      });

      setLedgerEntries(entries);

      // Calculate summary
      const totalDebit = entries.reduce((sum, entry) => sum + entry.debit, 0);
      const totalCredit = entries.reduce((sum, entry) => sum + entry.credit, 0);
      const finalBalance = entries[entries.length - 1]?.balance || 0;

      setLedgerSummary({
        totalDebit,
        totalCredit,
        openingBalance: 0,
        finalBalance,
        totalTransactions: entries.length - 1
      });

      if (entries.length === 1) {
        toast.error("No transactions found for the selected customer and date range");
      } else {
        toast.success(`Ledger generated with ${entries.length - 1} transactions`);
      }
    } catch (err: any) {
      console.error("Error generating ledger:", err);
      toast.error("Error generating ledger: " + (err.message || "Unknown error"));
    }
  };

  // ✅ FIXED generateLedgerPDF
  const generateLedgerPDF = () => {
    if (!selectedCustomerForLedger || ledgerEntries.length === 0) {
      toast.error("No ledger data to print");
      return;
    }

    // --- 📄 A5 PORTRAIT SETTINGS ---
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a5",
    });

    // --- 🧾 HEADER ---
    doc.setFontSize(14);
    doc.setTextColor(0, 0, 0);
    doc.text("TAJ AUTOS", 74, 15, { align: "center" });
    doc.setFontSize(11);
    doc.text("Customer Ledger", 74, 22, { align: "center" });
    doc.setLineWidth(0.2);
    doc.line(15, 25, 134, 25); // light separator line

    // --- 👤 CUSTOMER INFO ---
    doc.setFontSize(8);
    let y = 32;
    doc.text(`Customer: ${selectedCustomerForLedger.name}`, 20, y);
    y += 5;
    doc.text(`Mobile: ${selectedCustomerForLedger.mobileNo}`, 20, y);
    y += 5;
    doc.text(`Address: ${selectedCustomerForLedger.address}`, 20, y);
    y += 5;
    doc.text(`Date Range: ${fromDate || 'All'} - ${toDate || 'All'}`, 20, y);

    // --- 📊 TABLE ---
    autoTable(doc, {
      startY: y + 6,
      head: [['V#', 'Date', 'Narration', 'Debit', 'Credit', 'Balance']],
      body: ledgerEntries.map((entry) => [
        entry.voucherNumber,
        entry.date,
        entry.narration.length > 25
          ? entry.narration.slice(0, 25) + "..."
          : entry.narration,
        entry.debit > 0 ? `Rs ${entry.debit.toLocaleString()}` : '-',
        entry.credit > 0 ? `Rs ${entry.credit.toLocaleString()}` : '-',
        `Rs ${entry.balance.toLocaleString()} ${entry.balance >= 0 ? 'Dr' : 'Cr'}`,
      ]),
      styles: {
        fontSize: 7,
        cellPadding: 1.5,
        lineColor: [200, 200, 200],
        lineWidth: 0.1,
      },
      headStyles: {
        fillColor: [0, 0, 0],
        textColor: 255,
        fontStyle: 'bold',
        halign: 'center',
      },
      columnStyles: {
        0: { cellWidth: 10 },
        1: { cellWidth: 18 },
        2: { cellWidth: 45 },
        3: { cellWidth: 16, halign: 'right' },
        4: { cellWidth: 16, halign: 'right' },
        5: { cellWidth: 22, halign: 'right' },
      },
      theme: 'striped',
    });

    // --- 📦 SIMPLE ACCOUNT TOTALS ---
    const finalY = (doc as any).lastAutoTable?.finalY || 80;
    const pendingAmount = selectedCustomerForLedger.pendingAmount || 0;

    doc.setFontSize(8);
    doc.setDrawColor(0);

    doc.text(`Total Debit: Rs ${ledgerSummary.totalDebit.toLocaleString()}`, 25, finalY + 14);
    doc.text(`Total Credit: Rs ${ledgerSummary.totalCredit.toLocaleString()}`, 25, finalY + 19);
    doc.text(
      `Final Balance: Rs ${ledgerSummary.finalBalance.toLocaleString()} ${ledgerSummary.finalBalance >= 0 ? 'Dr' : 'Cr'}`,
      25,
      finalY + 24
    );
    doc.text(
      `Pending Amount: Rs ${pendingAmount.toLocaleString()}`,
      25,
      finalY + 29
    );

    // --- ✅ PREVIEW / PRINT ---
    setPrintConfirmOpen(true);
    const pdfBlob = doc.output("blob");
    const pdfUrl = URL.createObjectURL(pdfBlob);
    (window as any).currentPdfUrl = pdfUrl;
  };




  // Handle Print Confirmation
  const handlePrintConfirmation = (shouldPrint: boolean) => {
    if (shouldPrint && (window as any).currentPdfUrl) {
      const printWindow = window.open((window as any).currentPdfUrl);
      if (printWindow) {
        printWindow.onload = () => {
          printWindow.print();
        };
      }
    }
    setPrintConfirmOpen(false);
    // Clean up
    if ((window as any).currentPdfUrl) {
      URL.revokeObjectURL((window as any).currentPdfUrl);
      (window as any).currentPdfUrl = null;
    }
  };

  // Open Ledger Modal
  const openLedgerModal = () => {
    setFromDate("");
    setToDate("");
    setCustomerSearch("");
    setSelectedCustomerForLedger(null);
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

  // Render status badge
  const renderStatusBadge = (customer: Customer) => {
    if (customer.status === "Paid") {
      return <span className="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs">Paid</span>;
    }
    return <span className="px-2 py-1 bg-red-100 text-red-800 rounded-full text-xs">Pending</span>;
  };

  // Render payment type badge
  const renderPaymentTypeBadge = (customer: Customer) => {
    if (customer.paymentType === "Cash") {
      return <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs">Cash</span>;
    }
    return <span className="px-2 py-1 bg-orange-100 text-orange-800 rounded-full text-xs">Credit</span>;
  };

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="sticky top-0 bg-background z-10 pb-3 border-b">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              Customer Management
            </h2>
            <p className="text-muted-foreground">
              Manage your customers and their balances
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={openLedgerModal}>
              <Download className="mr-2 h-4 w-4" />
              Accounts Ledger
            </Button>
            <Button
              className="bg-gradient-primary text-primary-foreground hover:opacity-90"
              onClick={openNewCustomer}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Customer
            </Button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>Total Customers</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalCustomers}</p>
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
            <CardTitle>Credit Customers</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalCreditCustomers}</p>
          </CardContent>
        </Card>
      </div>

      {/* Table Section */}
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Customers</CardTitle>
          <CardDescription>All customers and payment statuses</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col md:flex-row gap-3 md:items-center mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, mobile, or ID..."
                className="pl-8"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <select
                className="w-40 rounded-md border px-2 py-2"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "All" | "Paid" | "Pending")}
              >
                <option value="All">All Status</option>
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
              </select>
              <select
                className="w-40 rounded-md border px-2 py-2"
                value={paymentTypeFilter}
                onChange={(e) => setPaymentTypeFilter(e.target.value as "All" | "Cash" | "Credit")}
              >
                <option value="All">All Types</option>
                <option value="Cash">Cash</option>
                <option value="Credit">Credit</option>
              </select>
              <Button variant="outline" onClick={() => {
                setSearchTerm("");
                setStatusFilter("All");
                setPaymentTypeFilter("All");
              }}>
                <Filter className="mr-2 h-4 w-4" />
                Reset
              </Button>
            </div>
          </div>
          {/* Data Table */}
          <div className="overflow-x-auto max-h-[65vh] border rounded-md">
            <table className="w-full border-collapse">
              <thead className="bg-muted text-muted-foreground sticky top-0">
                <tr>
                  <th className="text-left p-2">ID</th>
                  <th className="text-left p-2">Name</th>
                  <th className="text-left p-2">Mobile</th>
                  <th className="text-left p-2">Address</th>
                  <th className="text-left p-2">Payment Type</th>
                  <th className="text-left p-2">Pending Amount</th>
                  <th className="text-left p-2">Status</th>
                  <th className="text-left p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.length > 0 ? (
                  filteredCustomers.map((c) => (
                    <tr
                      key={c.id}
                      className="border-t hover:bg-muted/50 transition-colors cursor-pointer"
                      onDoubleClick={() => openEditCustomer(c)}
                    >
                      <td className="p-2 font-medium">{c.id}</td>
                      <td className="p-2">{c.name}</td>
                      <td className="p-2">{c.mobileNo}</td>
                      <td className="p-2">{c.address}</td>
                      <td className="p-2">{renderPaymentTypeBadge(c)}</td>
                      <td className="p-2">Rs {(c.pendingAmount || 0).toLocaleString()}</td>
                      <td className="p-2">{renderStatusBadge(c)}</td>
                      <td className="p-2">
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditCustomer(c)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setCustomerToDelete(c);
                              setConfirmDeleteOpen(true);
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="text-center py-6 text-muted-foreground">
                      No customers found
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
              Generate customer accounts ledger report (Includes Sales and Cash Receipts)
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

            {/* Customer Selection */}
            <div className="relative">
              <Label>Select Customer</Label>
              <Input
                value={customerSearch}
                onChange={(e) => {
                  setCustomerSearch(e.target.value);
                  setCustomerDropdownOpen(true);
                }}
                onFocus={() => setCustomerDropdownOpen(true)}
                placeholder="Type customer name or id..."
              />
              {customerDropdownOpen && customerSelectionResults.length > 0 && (
                <div className="absolute z-20 w-full mt-1 bg-white border rounded-md shadow-md max-h-56 overflow-y-auto">
                  {customerSelectionResults.map((c) => (
                    <div
                      key={c.id}
                      className="p-2 hover:bg-gray-100 cursor-pointer"
                      onClick={() => onSelectCustomer(c)}
                    >
                      <div className="font-medium">
                        {c.name} ({c.id})
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {c.mobileNo} • Pending: Rs {(c.pendingAmount || 0).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selectedCustomerForLedger && (
              <div className="p-3 bg-blue-50 rounded-lg">
                <p className="font-semibold">Selected: {selectedCustomerForLedger.name}</p>
                <p className="text-sm">Pending Amount: Rs {(selectedCustomerForLedger.pendingAmount || 0).toLocaleString()}</p>
              </div>
            )}

            <Button onClick={generateLedgerData} className="w-full">
              Generate Ledger
            </Button>
          </div>

          {/* Ledger Summary */}
          {ledgerEntries.length > 0 && (
            <div className="mt-4 p-4 bg-gray-50 rounded-lg">
              <h3 className="font-bold text-lg mb-2">Ledger Summary</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <p className="text-sm text-gray-600">Total Debit</p>
                  <p className="font-bold">Rs {ledgerSummary.totalDebit.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Total Credit</p>
                  <p className="font-bold">Rs {ledgerSummary.totalCredit.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Final Balance</p>
                  <p className="font-bold">
                    Rs {ledgerSummary.finalBalance.toLocaleString()} {ledgerSummary.finalBalance >= 0 ? 'Dr' : 'Cr'}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Total Transactions</p>
                  <p className="font-bold">{ledgerSummary.totalTransactions}</p>
                </div>
              </div>
            </div>
          )}

          {/* Ledger Table */}
          {ledgerEntries.length > 0 && (
            <div className="mt-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-lg">
                  Ledger for: {selectedCustomerForLedger?.name}
                </h3>
                <div className="flex gap-2">
                  <Button onClick={generateLedgerPDF}>
                    <Download className="mr-2 h-4 w-4" />
                    Download PDF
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
                      <th className="p-2 text-right border">Debit</th>
                      <th className="p-2 text-right border">Credit</th>
                      <th className="p-2 text-right border">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledgerEntries.map((entry, index) => (
                      <tr
                        key={index}
                        className={`border-t hover:bg-muted/50 ${entry.type === 'sale' ? 'bg-red-50' :
                            entry.type === 'payment' ? 'bg-green-50' :
                              'bg-gray-50'
                          }`}
                      >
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
                          Rs {entry.balance.toLocaleString()} {entry.balance >= 0 ? 'Dr' : 'Cr'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Print Confirmation Dialog */}
      <Dialog open={printConfirmOpen} onOpenChange={setPrintConfirmOpen}>
        <DialogContent className="max-w-sm text-center">
          <DialogHeader>
            <DialogTitle>Print Ledger?</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p>Do you want to print the ledger report?</p>
          </div>
          <DialogFooter>
            <div className="flex gap-2 w-full justify-center">
              <Button onClick={() => handlePrintConfirmation(true)}>Yes, Print</Button>
              <Button variant="outline" onClick={() => handlePrintConfirmation(false)}>No</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Customer Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCustomer ? "Edit Customer" : "Add Customer"}</DialogTitle>
            <DialogDescription>
              {editingCustomer ? "Update customer information" : "Add a new customer to the system"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>ID</Label>
              <Input name="id" value={formData.id} disabled />
            </div>
            <div>
              <Label>Customer Name *</Label>
              <Input
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Enter customer name"
              />
            </div>
            <div>
              <Label>Mobile No *</Label>
              <Input
                name="mobileNo"
                value={formData.mobileNo}
                onChange={handleChange}
                placeholder="03001234567"
              />
            </div>
            <div>
              <Label>Address *</Label>
              <Input
                name="address"
                value={formData.address}
                onChange={handleChange}
                placeholder="Enter complete address"
              />
            </div>
            <div>
              <Label>Payment Type</Label>
              <select
                name="paymentType"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={formData.paymentType}
                onChange={handleChange}
              >
                <option value="Cash">Cash</option>
                <option value="Credit">Credit</option>
              </select>
            </div>
            <div>
              <Label>Pending Amount (Rs)</Label>
              <Input
                name="pendingAmount"
                type="number"
                value={formData.pendingAmount}
                onChange={handleChange}
                placeholder="0"
              />
            </div>
          </div>
          <DialogFooter className="pt-4 flex justify-between">
            {editingCustomer && (
              <Button
                variant="destructive"
                onClick={() => {
                  setCustomerToDelete(editingCustomer);
                  setConfirmDeleteOpen(true);
                }}
                disabled={isDeleting}
              >
                {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Delete Customer
              </Button>
            )}
            <Button onClick={handleSaveCustomer} disabled={isSaving}>
              {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingCustomer ? "Update Customer" : "Save Customer"}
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
              Are you sure you want to delete this customer? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-4 flex justify-center gap-2">
            <Button variant="outline" onClick={() => setConfirmDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteCustomer} disabled={isDeleting}>
              {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}