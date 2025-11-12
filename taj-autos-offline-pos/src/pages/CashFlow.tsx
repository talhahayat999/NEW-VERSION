import React, { useEffect, useMemo, useState } from "react";
import { db, Vendor, Customers, GeneralTransaction, Payment } from "@/lib/db";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Search,
  DollarSign,
  ArrowUpRight,
  ArrowDownLeft,
  Trash2,
  Loader2,
  Printer,
  Edit,
} from "lucide-react";
import { toast } from "react-hot-toast";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

type TransactionType = "PaymentOut" | "ReceiptIn";

// State for New Transaction
interface TransactionForm {
  sourceType: "Vendor" | "Customer";
  entityId: string;
  entityName: string;
  amount: number;
  remarks: string;
}

// Generate unique payment ID
const generatePaymentId = (): string => {
  return `PAY-${Date.now()}-${Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, "0")}`;
};

// Generate unique receipt ID
const generateReceiptId = (): string => {
  return `RCP-${Date.now()}-${Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, "0")}`;
};

export default function CashFlowPage(): JSX.Element {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [customers, setCustomers] = useState<Customers[]>([]);
  const [transactions, setTransactions] = useState<GeneralTransaction[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [dateRange, setDateRange] = useState({ start: "", end: "" });
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [vendorDropdownOpen, setVendorDropdownOpen] = useState(false);
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [vendorSelectionResults, setVendorSelectionResults] = useState<Vendor[]>([]);
  const [customerSelectionResults, setCustomerSelectionResults] = useState<Customers[]>([]);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<GeneralTransaction | null>(null);
  const [printConfirmOpen, setPrintConfirmOpen] = useState(false);
  const [lastSavedTransaction, setLastSavedTransaction] = useState<GeneralTransaction | null>(null);
  const [entityBalance, setEntityBalance] = useState<number | null>(null);

  // Form State
  const [formData, setFormData] = useState<TransactionForm>({
    sourceType: "Vendor",
    entityId: "",
    entityName: "",
    amount: 0,
    remarks: "",
  });

  // Fetch balance when entityId or sourceType changes
  useEffect(() => {
    if (formData.entityId && formData.sourceType) {
      getEntityBalance(formData.entityId, formData.sourceType).then((balance) => {
        setEntityBalance(balance);
      });
    } else {
      setEntityBalance(null);
    }
  }, [formData.entityId, formData.sourceType]);

  useEffect(() => {
    loadData();
    window.addEventListener("dbUpdated", loadData);
    return () => window.removeEventListener("dbUpdated", loadData);
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      await db.init();
      const [allVendors, allCustomers, allTransactions, allPayments] = await Promise.all([
        db.getAll<Vendor>("vendors"),
        db.getAll<Customers>("customers"),
        db.getAllGeneralTransactions(),
        db.getAll<Payment>("payments"),
      ]);

      // Normalize customers data (same as customer page)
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

      // Combine general transactions and vendor payments
      const combinedTransactions: GeneralTransaction[] = [
        ...allTransactions,
        ...allPayments.map((p) => ({
          id: p.id,
          type: "PaymentOut" as TransactionType,
          sourceType: "Vendor",
          entityId: p.vendorId,
          entityName: p.vendorName,
          amount: p.amount,
          date: p.date,
          remarks: p.remarks,
        })),
      ];

      setVendors(allVendors);
      setCustomers(normalizedCustomers);
      setTransactions(
        combinedTransactions.sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        )
      );
    } catch (error) {
      console.error("Failed to load cash flow data:", error);
      toast.error("Failed to load data.");
    } finally {
      setIsLoading(false);
    }
  };

  // --- Search Handler with Dropdown ---
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const term = e.target.value;
    setSearchTerm(term);
    const lowerTerm = term.toLowerCase();

    if (formData.sourceType === "Vendor") {
      const filtered = vendors.filter(
        (v) =>
          v.name.toLowerCase().includes(lowerTerm) ||
          v.contactNumber.includes(term) ||
          v.id.includes(term)
      );
      setVendorSelectionResults(filtered.slice(0, 20));
      setVendorDropdownOpen(filtered.length > 0);
    } else {
      const filtered = customers.filter(
        (c) =>
          c.name.toLowerCase().includes(lowerTerm) ||
          c.mobileNo.includes(term) ||
          c.id.includes(term)
      );
      setCustomerSelectionResults(filtered.slice(0, 20));
      setCustomerDropdownOpen(filtered.length > 0);
    }
  };

  // Select Vendor from Dropdown
  const selectVendor = (vendor: Vendor) => {
    setFormData((prev) => ({
      ...prev,
      entityId: vendor.id,
      entityName: vendor.name,
    }));
    setSearchTerm(vendor.name);
    setVendorDropdownOpen(false);
  };

  // Select Customer from Dropdown
  const selectCustomer = (customer: Customers) => {
    setFormData((prev) => ({
      ...prev,
      entityId: customer.id,
      entityName: customer.name,
    }));
    setSearchTerm(customer.name);
    setCustomerDropdownOpen(false);
  };

  const getEntityBalance = async (
    id: string,
    type: "Vendor" | "Customer"
  ): Promise<number> => {
    try {
      if (type === "Vendor") {
        const vendor = await db.get<Vendor>("vendors", id);
        return vendor?.pendingAmount || 0;
      } else {
        // Customer ke liye direct customer object se pendingAmount le rahe hain
        const customer = await db.get<Customers>("customers", id);
        return customer?.pendingAmount || 0;
      }
    } catch (error) {
      console.error("Error fetching entity balance:", error);
      return 0;
    }
  };

  // --- New Transaction Handler ---
  const handleRecordTransaction = async () => {
    if (!formData.entityId) {
      toast.error(`Please select a ${formData.sourceType.toLowerCase()}.`);
      return;
    }
    if (formData.amount <= 0) {
      toast.error("Amount must be greater than zero.");
      return;
    }

    setIsSaving(true);
    try {
      let newTransaction: GeneralTransaction;
      if (formData.sourceType === "Vendor") {
        // For vendors, save to payments store
        const newPayment: Payment = {
          id: generatePaymentId(),
          vendorId: formData.entityId,
          vendorName: formData.entityName,
          amount: formData.amount,
          date: new Date().toISOString(),
          remarks: formData.remarks,
        };
        await db.add("payments", newPayment);
        // Update vendor pendingAmount
        const vendor = await db.get<Vendor>("vendors", formData.entityId);
        if (vendor) {
          vendor.pendingAmount = (vendor.pendingAmount || 0) - formData.amount;
          await db.update("vendors", vendor);
        }
        newTransaction = {
          ...newPayment,
          type: "PaymentOut",
          sourceType: "Vendor",
          entityId: newPayment.vendorId,
          entityName: newPayment.vendorName,
        };
      } else {
        // For customers, save to cashTransactions (same as customer page structure)
        const transactionType: TransactionType = "ReceiptIn";
        const transactionId = generateReceiptId();
        
        const transactionData: GeneralTransaction = {
          id: transactionId,
          type: transactionType,
          sourceType: "Customer",
          entityId: formData.entityId,
          entityName: formData.entityName,
          amount: formData.amount,
          remarks: formData.remarks,
          date: new Date().toISOString(),
        };

        await db.recordGeneralTransaction(transactionData);
        
        // Update customer pendingAmount (same logic as customer page)
        const customer = await db.get<Customers>("customers", formData.entityId);
        if (customer) {
          customer.pendingAmount = (customer.pendingAmount || 0) - formData.amount;
          customer.updatedAt = new Date().toISOString();
          customer.status = (customer.pendingAmount || 0) > 0 ? "Pending" : "Paid";
          await db.update("customers", customer);
        }
        
        newTransaction = transactionData;
      }
      
      toast.success(
        `${formData.sourceType} ${
          formData.sourceType === "Vendor" ? "Payment" : "Receipt"
        } recorded successfully!`
      );
      
      // Reset form
      setFormData((prev) => ({
        ...prev,
        entityId: "",
        entityName: "",
        amount: 0,
        remarks: "",
      }));
      setSearchTerm("");
      setLastSavedTransaction(newTransaction);
      await loadData();
      setPrintConfirmOpen(true);
    } catch (error) {
      console.error("Transaction failed:", error);
      toast.error(
        `${formData.sourceType} ${
          formData.sourceType === "Vendor" ? "Payment" : "Receipt"
        } failed: ${error instanceof Error ? error.message : "An unknown error occurred"}`
      );
    } finally {
      setIsSaving(false);
    }
  };

  // --- Edit Transaction Handler ---
  const openEditTransaction = (trans: GeneralTransaction) => {
    setEditingTransaction(trans);
    setFormData({
      sourceType: trans.sourceType,
      entityId: trans.entityId,
      entityName: trans.entityName,
      amount: trans.amount,
      remarks: trans.remarks || "",
    });
    setSearchTerm(trans.entityName);
    setEditDialogOpen(true);
  };

  const handleUpdateTransaction = async () => {
    if (!editingTransaction) return;
    if (formData.amount <= 0) {
      toast.error("Amount must be greater than zero.");
      return;
    }

    setIsSaving(true);
    try {
      if (editingTransaction.sourceType === "Vendor") {
        // Reverse the old payment
        const vendor = await db.get<Vendor>("vendors", editingTransaction.entityId);
        if (vendor) {
          vendor.pendingAmount = (vendor.pendingAmount || 0) + editingTransaction.amount;
          await db.update("vendors", vendor);
        }
        await db.delete("payments", editingTransaction.id);

        // Record new payment
        const newPayment: Payment = {
          id: generatePaymentId(),
          vendorId: formData.entityId,
          vendorName: formData.entityName,
          amount: formData.amount,
          date: new Date().toISOString(),
          remarks: formData.remarks,
        };
        await db.add("payments", newPayment);
        // Update vendor pendingAmount
        if (vendor) {
          vendor.pendingAmount = (vendor.pendingAmount || 0) - formData.amount;
          await db.update("vendors", vendor);
        }
        setLastSavedTransaction({
          ...newPayment,
          type: "PaymentOut",
          sourceType: "Vendor",
          entityId: newPayment.vendorId,
          entityName: newPayment.vendorName,
        });
      } else {
        // For customers - reverse old amount first
        const customer = await db.get<Customers>("customers", editingTransaction.entityId);
        if (customer) {
          customer.pendingAmount = (customer.pendingAmount || 0) + editingTransaction.amount;
          customer.updatedAt = new Date().toISOString();
          customer.status = (customer.pendingAmount || 0) > 0 ? "Pending" : "Paid";
          await db.update("customers", customer);
        }
        
        await db.deleteGeneralTransaction(editingTransaction.id);
        
        const transactionId = generateReceiptId();
        const transactionData: GeneralTransaction = {
          id: transactionId,
          type: editingTransaction.type,
          sourceType: "Customer",
          entityId: formData.entityId,
          entityName: formData.entityName,
          amount: formData.amount,
          remarks: formData.remarks,
          date: new Date().toISOString(),
        };

        await db.recordGeneralTransaction(transactionData);
        
        // Update customer with new amount
        if (customer) {
          customer.pendingAmount = (customer.pendingAmount || 0) - formData.amount;
          customer.updatedAt = new Date().toISOString();
          customer.status = (customer.pendingAmount || 0) > 0 ? "Pending" : "Paid";
          await db.update("customers", customer);
        }
        
        setLastSavedTransaction(transactionData);
      }

      toast.success("Transaction updated successfully!");
      setEditDialogOpen(false);
      setEditingTransaction(null);
      setFormData((prev) => ({
        ...prev,
        entityId: "",
        entityName: "",
        amount: 0,
        remarks: "",
      }));
      setSearchTerm("");
      await loadData();
      setPrintConfirmOpen(true);
    } catch (error) {
      console.error("Update failed:", error);
      toast.error("Failed to update transaction.");
    } finally {
      setIsSaving(false);
    }
  };

  // --- History & Filtering ---
  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      const nameMatch = t.entityName.toLowerCase().includes(searchTerm.toLowerCase());
      let dateMatch = true;
      const transactionDate = t.date.split("T")[0];

      if (dateRange.start && transactionDate < dateRange.start) {
        dateMatch = false;
      }
      if (dateRange.end && transactionDate > dateRange.end) {
        dateMatch = false;
      }

      return nameMatch && dateMatch;
    });
  }, [transactions, searchTerm, dateRange]);

  const handleDeleteTransaction = async (trans: GeneralTransaction) => {
    if (
      !window.confirm(
        `Are you sure you want to delete this ${trans.type} of Rs ${trans.amount.toLocaleString()}? This will reverse the balance change.`
      )
    ) {
      return;
    }

    try {
      if (trans.sourceType === "Vendor") {
        // Reverse vendor payment
        const vendor = await db.get<Vendor>("vendors", trans.entityId);
        if (vendor) {
          vendor.pendingAmount = (vendor.pendingAmount || 0) + trans.amount;
          await db.update("vendors", vendor);
        }
        await db.delete("payments", trans.id);
      } else {
        // Reverse customer receipt
        const customer = await db.get<Customers>("customers", trans.entityId);
        if (customer) {
          customer.pendingAmount = (customer.pendingAmount || 0) + trans.amount;
          customer.updatedAt = new Date().toISOString();
          customer.status = (customer.pendingAmount || 0) > 0 ? "Pending" : "Paid";
          await db.update("customers", customer);
        }
        await db.deleteGeneralTransaction(trans.id);
      }
      toast.success("Transaction deleted and balance reversed.");
      await loadData();
    } catch (error) {
      console.error("Delete failed:", error);
      toast.error("Failed to delete transaction. Please check console.");
    }
  };

  // --- Printing ---
  const printHistory = () => {
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text("Cash Flow History (General Transactions)", 105, 15, {
      align: "center",
    });
    doc.setFontSize(10);
    doc.text(
      `Date Range: ${dateRange.start || "All"} to ${dateRange.end || "All"}`,
      14,
      25
    );
    doc.text(`Total Transactions: ${filteredTransactions.length}`, 14, 30);

    const bodyData = filteredTransactions.map((t) => [
      t.type === "PaymentOut" ? "P-OUT" : "R-IN",
      new Date(t.date).toLocaleString(),
      t.entityName,
      t.sourceType,
      `Rs ${t.amount.toLocaleString()}`,
      t.remarks || "-",
    ]);

    autoTable(doc, {
      startY: 35,
      head: [["Type", "Date/Time", "Entity Name", "Source", "Amount", "Remarks"]],
      body: bodyData,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [200, 200, 200], textColor: [0, 0, 0] },
      columnStyles: { 4: { halign: "right" } },
    });

    doc.autoPrint();
    doc.output("dataurlnewwindow");
  };

  // Print Receipt for single transaction
  const printReceipt = (trans: GeneralTransaction) => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text("Taj Autos", 105, 20, { align: "center" });
    doc.setFontSize(12);
    doc.text(
      `${trans.type === "PaymentOut" ? "Payment Receipt" : "Receipt In"}`,
      105,
      30,
      { align: "center" }
    );
    doc.text(`ID: ${trans.id}`, 20, 50);
    doc.text(`Date: ${new Date(trans.date).toLocaleString()}`, 20, 60);
    doc.text(`Entity: ${trans.entityName} (${trans.sourceType})`, 20, 70);
    doc.text(`Amount: Rs ${trans.amount.toLocaleString()}`, 20, 80);
    doc.text(`Remarks: ${trans.remarks || "-"}`, 20, 90);
    
    // Add balance information for customers
    if (trans.sourceType === "Customer") {
      const customer = customers.find(c => c.id === trans.entityId);
      if (customer) {
        doc.text(`Remaining Balance: Rs ${customer.pendingAmount?.toLocaleString() || "0"}`, 20, 100);
      }
    }
    
    doc.autoPrint();
    doc.output("dataurlnewwindow");
  };

  // Handle print confirmation yes
  const handlePrintYes = () => {
    if (lastSavedTransaction) {
      printReceipt(lastSavedTransaction);
    }
    setPrintConfirmOpen(false);
    setLastSavedTransaction(null);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-6 w-6" /> General Cash Flow
          </CardTitle>
          <CardDescription>
            Record direct cash payments to vendors and cash receipts from customers.
            All transactions are synchronized with customer/vendor balances.
          </CardDescription>
        </CardHeader>
      </Card>

      <Tabs defaultValue="paymentOut">
        <TabsList className="w-full">
          <TabsTrigger
            value="paymentOut"
            onClick={() =>
              setFormData((prev) => ({
                ...prev,
                sourceType: "Vendor",
                entityId: "",
                entityName: "",
              }))
            }
            className="w-1/2"
          >
            <ArrowUpRight className="h-4 w-4 mr-2 text-red-600" /> General Payment (Out)
          </TabsTrigger>
          <TabsTrigger
            value="receiptIn"
            onClick={() =>
              setFormData((prev) => ({
                ...prev,
                sourceType: "Customer",
                entityId: "",
                entityName: "",
              }))
            }
            className="w-1/2"
          >
            <ArrowDownLeft className="h-4 w-4 mr-2 text-green-600" /> General Receipt (In)
          </TabsTrigger>
        </TabsList>

        {/* === Payment Out (Vendor) Tab === */}
        <TabsContent value="paymentOut" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Record Vendor Cash Payment</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2 relative">
                <Label htmlFor="vendorSearch">Search Vendor</Label>
                <Input
                  id="vendorSearch"
                  placeholder="Search by Vendor Name, Contact, or ID"
                  value={searchTerm}
                  onChange={handleSearchChange}
                  icon={<Search className="h-4 w-4 text-muted-foreground" />}
                />
                {vendorDropdownOpen && vendorSelectionResults.length > 0 && (
                  <div className="absolute z-20 w-full mt-1 bg-white border rounded-md shadow-md max-h-56 overflow-y-auto">
                    {vendorSelectionResults.map((v) => (
                      <div
                        key={v.id}
                        className="p-2 hover:bg-gray-100 cursor-pointer"
                        onClick={() => selectVendor(v)}
                      >
                        <div className="font-medium">
                          {v.name} ({v.id})
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Pending: Rs {(v.pendingAmount || 0).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {formData.entityId ? (
                <div className="p-3 border rounded-lg bg-yellow-50">
                  <p className="font-semibold">{formData.entityName}</p>
                  <p className="text-sm text-red-600">
                    Pending Amount: Rs {entityBalance !== null ? entityBalance.toLocaleString() : "Loading..."}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Select a vendor to proceed.
                </p>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="payAmount">Payment Amount</Label>
                  <Input
                    id="payAmount"
                    type="number"
                    value={formData.amount || ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        amount: parseFloat(e.target.value) || 0,
                      }))
                    }
                    disabled={!formData.entityId}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="payRemarks">Remarks</Label>
                  <Input
                    id="payRemarks"
                    value={formData.remarks}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        remarks: e.target.value,
                      }))
                    }
                    disabled={!formData.entityId}
                  />
                </div>
              </div>

              <Button
                onClick={handleRecordTransaction}
                disabled={
                  isSaving || !formData.entityId || formData.amount <= 0
                }
                className="w-full"
              >
                {isSaving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <ArrowUpRight className="mr-2 h-4 w-4" />
                )}
                Record Cash Payment (Rs {formData.amount.toLocaleString()})
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* === Receipt In (Customer) Tab === */}
        <TabsContent value="receiptIn" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Record Customer Cash Receipt</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2 relative">
                <Label htmlFor="customerSearch">Search Customer</Label>
                <Input
                  id="customerSearch"
                  placeholder="Search by Customer Name, Mobile No., or ID"
                  value={searchTerm}
                  onChange={handleSearchChange}
                  icon={<Search className="h-4 w-4 text-muted-foreground" />}
                />
                {customerDropdownOpen && customerSelectionResults.length > 0 && (
                  <div className="absolute z-20 w-full mt-1 bg-white border rounded-md shadow-md max-h-56 overflow-y-auto">
                    {customerSelectionResults.map((c) => (
                      <div
                        key={c.id}
                        className="p-2 hover:bg-gray-100 cursor-pointer"
                        onClick={() => selectCustomer(c)}
                      >
                        <div className="font-medium">
                          {c.name} ({c.id})
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Pending: Rs {(c.pendingAmount || 0).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {formData.entityId ? (
                <div className="p-3 border rounded-lg bg-green-50">
                  <p className="font-semibold">{formData.entityName}</p>
                  <p className="text-sm text-red-600">
                    Pending Amount: Rs {entityBalance !== null ? entityBalance.toLocaleString() : "Loading..."}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Select a customer to proceed.
                </p>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="recAmount">Receipt Amount</Label>
                  <Input
                    id="recAmount"
                    type="number"
                    value={formData.amount || ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        amount: parseFloat(e.target.value) || 0,
                      }))
                    }
                    disabled={!formData.entityId}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="recRemarks">Remarks</Label>
                  <Input
                    id="recRemarks"
                    value={formData.remarks}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        remarks: e.target.value,
                      }))
                    }
                    disabled={!formData.entityId}
                  />
                </div>
              </div>

              <Button
                onClick={handleRecordTransaction}
                disabled={
                  isSaving || !formData.entityId || formData.amount <= 0
                }
                className="w-full bg-green-600 hover:bg-green-700"
              >
                {isSaving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <ArrowDownLeft className="mr-2 h-4 w-4" />
                )}
                Record Cash Receipt (Rs {formData.amount.toLocaleString()})
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* --- Transactions History --- */}
      <Card>
        <CardHeader>
          <CardTitle>Cash Flow History</CardTitle>
          <CardDescription>
            All general payments and receipts. Customer balances are automatically updated.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4 mb-4">
            <Input
              type="date"
              value={dateRange.start}
              onChange={(e) =>
                setDateRange((prev) => ({ ...prev, start: e.target.value }))
              }
              placeholder="Start Date"
            />
            <Input
              type="date"
              value={dateRange.end}
              onChange={(e) =>
                setDateRange((prev) => ({ ...prev, end: e.target.value }))
              }
              placeholder="End Date"
            />
          </div>
          <div className="mb-4">
            <Button onClick={printHistory} variant="outline">
              <Printer className="mr-2 h-4 w-4" /> Print History
            </Button>
          </div>
          {isLoading ? (
            <div className="flex justify-center items-center py-8">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          ) : (
            <div className="border rounded-lg overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Entity Name</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Remarks</TableHead>
                    <TableHead className="w-[120px] text-center">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTransactions.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="text-center text-muted-foreground"
                      >
                        No transactions found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredTransactions.map((t) => (
                      <TableRow
                        key={t.id}
                        className={
                          t.type === "PaymentOut" ? "bg-red-50" : "bg-green-50"
                        }
                        onDoubleClick={() => openEditTransaction(t)}
                      >
                        <TableCell className="font-semibold">
                          {t.type === "PaymentOut" ? (
                            <span className="flex items-center text-red-600">
                              <ArrowUpRight className="h-4 w-4 mr-1" /> Payment Out
                            </span>
                          ) : (
                            <span className="flex items-center text-green-600">
                              <ArrowDownLeft className="h-4 w-4 mr-1" /> Receipt In
                            </span>
                          )}
                        </TableCell>
                        <TableCell>{new Date(t.date).toLocaleString()}</TableCell>
                        <TableCell>
                          {t.entityName} ({t.sourceType})
                        </TableCell>
                        <TableCell className="text-right font-bold">
                          Rs {t.amount.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-sm">
                          {t.remarks || "-"}
                        </TableCell>
                        <TableCell className="text-center flex gap-2 justify-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditTransaction(t)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => printReceipt(t)}
                          >
                            <Printer className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => handleDeleteTransaction(t)}
                            disabled={isSaving}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* --- Edit Transaction Dialog --- */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Transaction</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2 relative">
              <Label>
                {formData.sourceType === "Vendor" ? "Search Vendor" : "Search Customer"}
              </Label>
              <Input
                placeholder={`Search by ${formData.sourceType === "Vendor" ? "Vendor Name, Contact, or ID" : "Customer Name, Mobile No., or ID"}`}
                value={searchTerm}
                onChange={handleSearchChange}
                icon={<Search className="h-4 w-4 text-muted-foreground" />}
              />
              {formData.sourceType === "Vendor" &&
                vendorDropdownOpen &&
                vendorSelectionResults.length > 0 && (
                  <div className="absolute z-20 w-full mt-1 bg-white border rounded-md shadow-md max-h-56 overflow-y-auto">
                    {vendorSelectionResults.map((v) => (
                      <div
                        key={v.id}
                        className="p-2 hover:bg-gray-100 cursor-pointer"
                        onClick={() => selectVendor(v)}
                      >
                        <div className="font-medium">
                          {v.name} ({v.id})
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Pending: Rs {(v.pendingAmount || 0).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              {formData.sourceType === "Customer" &&
                customerDropdownOpen &&
                customerSelectionResults.length > 0 && (
                  <div className="absolute z-20 w-full mt-1 bg-white border rounded-md shadow-md max-h-56 overflow-y-auto">
                    {customerSelectionResults.map((c) => (
                      <div
                        key={c.id}
                        className="p-2 hover:bg-gray-100 cursor-pointer"
                        onClick={() => selectCustomer(c)}
                      >
                        <div className="font-medium">
                          {c.name} ({c.id})
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Pending: Rs {(c.pendingAmount || 0).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
            </div>
            <div>
              <Label>Selected {formData.sourceType}</Label>
              <Input value={formData.entityName} disabled />
            </div>
            <div>
              <Label>Amount</Label>
              <Input
                type="number"
                value={formData.amount || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    amount: parseFloat(e.target.value) || 0,
                  }))
                }
              />
            </div>
            <div>
              <Label>Remarks</Label>
              <Input
                value={formData.remarks}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, remarks: e.target.value }))
                }
              />
            </div>
          </div>
          <DialogFooter className="mt-4">
            <Button
              variant="outline"
              onClick={() => setEditDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleUpdateTransaction}
              disabled={isSaving || formData.amount <= 0}
            >
              {isSaving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Update Transaction
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* --- Print Confirmation Dialog --- */}
      <Dialog open={printConfirmOpen} onOpenChange={setPrintConfirmOpen}>
        <DialogContent className="sm:max-w-sm text-center">
          <DialogHeader>
            <DialogTitle>Print Receipt</DialogTitle>
          </DialogHeader>
          <p>Would you like to print the receipt for this transaction?</p>
          <DialogFooter className="mt-4 flex justify-center gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setPrintConfirmOpen(false);
                setLastSavedTransaction(null);
              }}
            >
              No
            </Button>
            <Button onClick={handlePrintYes}>Yes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}