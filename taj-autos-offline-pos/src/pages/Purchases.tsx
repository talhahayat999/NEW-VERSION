// src/pages/Purchases.tsx
import React, { useEffect, useMemo, useState } from "react";
import { db, Product, Vendor, PurchaseInvoice } from "@/lib/db";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Edit, Trash2, Search, Filter } from "lucide-react";
import { toast } from "react-hot-toast";

type PurchaseItem = {
  productId: string;
  productName: string;
  shelfQty: number;
  storeQty: number;
  unitPrice: number;
  totalPrice: number;
};

export default function PurchasesPage(): JSX.Element {
  // data
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  // ui / filters
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | "Paid" | "Unpaid">("All");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");

  // dialog & form
  const [openDialog, setOpenDialog] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);

  // form fields
  const [selectedVendorSearch, setSelectedVendorSearch] = useState("");
  const [vendorDropdownOpen, setVendorDropdownOpen] = useState(false);
  const [vendorSelectionResults, setVendorSelectionResults] = useState<Vendor[]>([]);
  const [formVendorId, setFormVendorId] = useState("");
  const [formVendorName, setFormVendorName] = useState("");
  const [formVendorAddress, setFormVendorAddress] = useState("");

  const [invoiceNumber, setInvoiceNumber] = useState<string>(""); // auto incremented, disabled
  const [invoiceDate, setInvoiceDate] = useState<string>(() => new Date().toISOString().slice(0, 10));

  const [itemSearchText, setItemSearchText] = useState("");
  const [itemSearchResults, setItemSearchResults] = useState<Product[]>([]);
  const [selectedProductToAdd, setSelectedProductToAdd] = useState<Product | null>(null);

  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null);
  const [addShelfQty, setAddShelfQty] = useState(0);
  const [addStoreQty, setAddStoreQty] = useState(0);
  const [addUnitPrice, setAddUnitPrice] = useState(0);

  // delete confirm
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<PurchaseInvoice | null>(null);

  // --- Load initial data
  useEffect(() => {
    (async () => {
      try {
        await db.init();
        const [purchases, vnds, prods] = await Promise.all([
          db.getAll<any>("purchases"),
          db.getAll<Vendor>("vendors"),
          db.getAll<Product>("products"),
        ]);

        // Normalize purchases (older shape might exist) -> convert to PurchaseInvoice shape
        const normalized: PurchaseInvoice[] = (purchases || []).map((p: any) => {
          if (Array.isArray(p.items)) {
            return {
              id: p.id,
              invoiceNumber: String(p.invoiceNumber ?? ""),
              vendorId: p.vendorId ?? "",
              vendorName: p.vendorName ?? "",
              date: p.date ?? p.purchaseDate ?? new Date().toISOString(),
              items: p.items.map((it: any) => ({
                productId: it.productId ?? "",
                productName: it.productName ?? "",
                shelfQty: Number(it.shelfQty ?? 0),
                storeQty: Number(it.storeQty ?? 0),
                unitPrice: Number(it.unitPrice ?? 0),
                totalPrice: Number(it.totalPrice ?? 0),
              })),
              totalAmount: Number(p.totalAmount ?? 0),
              paidAmount: Number(p.paidAmount ?? 0),
              balanceDue: Number(p.balanceDue ?? (p.totalAmount ?? 0) - (p.paidAmount ?? 0)),
              status: p.status ?? ((p.balanceDue ?? (p.totalAmount ?? 0) - (p.paidAmount ?? 0)) === 0 ? 'Paid' : ((p.paidAmount ?? 0) > 0 ? 'Partial' : 'Pending')),
              createdAt: p.createdAt ?? new Date().toISOString(),
              updatedAt: p.updatedAt ?? new Date().toISOString(),
            };
          }

          // fallback for old single-item shape
          return {
            id: p.id,
            invoiceNumber: String(p.invoiceNumber ?? ""),
            vendorId: p.vendorId ?? "",
            vendorName: p.vendorName ?? "",
            date: p.purchaseDate ?? new Date().toISOString(),
            items: [{
              productId: p.productId ?? "",
              productName: p.productName ?? "",
              shelfQty: p.stockLocation === "shelf" ? Number(p.quantity ?? 0) : 0,
              storeQty: p.stockLocation === "store" ? Number(p.quantity ?? 0) : 0,
              unitPrice: Number(p.unitPrice ?? 0),
              totalPrice: Number(p.totalAmount ?? 0),
            }],
            totalAmount: Number(p.totalAmount ?? 0),
            paidAmount: 0,
            balanceDue: Number(p.totalAmount ?? 0),
            status: (p.totalAmount ?? 0) === 0 ? 'Paid' : 'Pending',
            createdAt: p.createdAt ?? new Date().toISOString(),
            updatedAt: p.updatedAt ?? new Date().toISOString(),
          };
        });

        setInvoices(normalized);
        setVendors(vnds || []);
        setProducts(prods || []);
      } catch (err) {
        console.error("Load error", err);
        toast.error("Failed to load initial data");
      }
    })();
  }, []);

  // --- Helpers
  const computeNextInvoiceNumber = useMemo(() => {
    // find numeric invoiceNumbers, return max+1, starting at 1
    let max = 0;
    invoices.forEach(inv => {
      const n = parseInt(inv.invoiceNumber, 10);
      if (!Number.isNaN(n) && n > max) max = n;
    });
    return String(max + 1 || 1);
  }, [invoices]);

  // update invoiceNumber when opening new dialog or when invoices change
  useEffect(() => setInvoiceNumber(computeNextInvoiceNumber), [computeNextInvoiceNumber]);

  const resetForm = () => {
    setSelectedVendorSearch("");
    setVendorDropdownOpen(false);
    setFormVendorId("");
    setFormVendorName("");
    setFormVendorAddress("");
    setInvoiceDate(new Date().toISOString().slice(0, 10));
    setItems([]);
    setItemSearchText("");
    setItemSearchResults([]);
    setSelectedProductToAdd(null);
    setPaidAmount(0);
    setInvoiceNumber(computeNextInvoiceNumber);
    setEditingItemIndex(null);
    setAddShelfQty(0);
    setAddStoreQty(0);
    setAddUnitPrice(0);
  };

  // calculate totals
  const totalAmount = useMemo(() => items.reduce((s, it) => s + (it.totalPrice || 0), 0), [items]);
  const balanceDue = useMemo(() => (totalAmount - (paidAmount || 0)), [totalAmount, paidAmount]);

  // --- Filtering for main table
  const filteredInvoices = invoices.filter(inv => {
    const q = query.trim().toLowerCase();
    const inQuery = !q || (inv.vendorName?.toLowerCase().includes(q) || inv.invoiceNumber?.toLowerCase().includes(q));
    const inStatus = statusFilter === "All" ? true : (statusFilter === "Paid" ? (inv.balanceDue <= 0) : (inv.balanceDue > 0));
    const inDate = (() => {
      if (!dateFrom && !dateTo) return true;
      const invDate = new Date(inv.date).setHours(0, 0, 0, 0);
      if (dateFrom && new Date(dateFrom).setHours(0, 0, 0, 0) > invDate) return false;
      if (dateTo && new Date(dateTo).setHours(0, 0, 0, 0) < invDate) return false;
      return true;
    })();
    return inQuery && inStatus && inDate;
  });

  // --- Vendor search dropdown
  useEffect(() => {
    if (!selectedVendorSearch.trim()) {
      setVendorSelectionResults(vendors.slice(0, 10));
      return;
    }
    const q = selectedVendorSearch.toLowerCase();
    setVendorSelectionResults(
      vendors.filter(v => (v.name || "").toLowerCase().includes(q) || (v.id || "").includes(q)).slice(0, 20)
    );
  }, [selectedVendorSearch, vendors]);

  // --- product search results
  useEffect(() => {
    if (!itemSearchText.trim()) {
      setItemSearchResults(products.slice(0, 10));
      return;
    }
    const q = itemSearchText.toLowerCase();
    setItemSearchResults(products.filter(p =>
      (p.name || "").toLowerCase().includes(q) ||
      (p.id || "").toLowerCase().includes(q) ||
      (p.carModel || "").toLowerCase().includes(q)
    ).slice(0, 20));
  }, [itemSearchText, products]);

  // --- UI actions
  function openNew() {
    resetForm();
    setIsEdit(false);
    setEditingInvoiceId(null);
    setOpenDialog(true);
  }

  function openEdit(invoice: PurchaseInvoice) {
    setIsEdit(true);
    setEditingInvoiceId(invoice.id);
    setFormVendorId(invoice.vendorId);
    setFormVendorName(invoice.vendorName);
    const vendor = vendors.find(v => v.id === invoice.vendorId);
    setFormVendorAddress(vendor?.address ?? "");
    setInvoiceDate(invoice.date ? invoice.date.slice(0, 10) : new Date().toISOString().slice(0, 10));
    setItems(invoice.items.map(it => ({ ...it })));
    setPaidAmount(invoice.paidAmount || 0);
    setInvoiceNumber(invoice.invoiceNumber);
    setOpenDialog(true);
  }

  function onSelectVendor(v: Vendor) {
    setFormVendorId(v.id);
    setFormVendorName(v.name);
    setFormVendorAddress(v.address);
    setSelectedVendorSearch(v.name);
    setVendorDropdownOpen(false);
  }

  function onSelectProduct(p: Product) {
    setSelectedProductToAdd(p);
    setItemSearchText(p.name);
    setAddUnitPrice(p.purchasePrice || 0);
    setAddShelfQty(0);
    setAddStoreQty(0);
  }

  function addOrUpdateItem() {
    if (!selectedProductToAdd) {
      toast.error("Select a product");
      return;
    }
    const newItem: PurchaseItem = {
      productId: selectedProductToAdd.id,
      productName: selectedProductToAdd.name,
      shelfQty: addShelfQty,
      storeQty: addStoreQty,
      unitPrice: addUnitPrice,
      totalPrice: (addShelfQty + addStoreQty) * addUnitPrice,
    };
    if (editingItemIndex !== null) {
      setItems(prev => prev.map((it, i) => i === editingItemIndex ? newItem : it));
      setEditingItemIndex(null);
    } else {
      setItems(prev => [...prev, newItem]);
    }
    // clear
    setSelectedProductToAdd(null);
    setItemSearchText("");
    setAddShelfQty(0);
    setAddStoreQty(0);
    setAddUnitPrice(0);
  }

  function editItem(index: number) {
    const item = items[index];
    const product = products.find(p => p.id === item.productId);
    if (product) {
      setSelectedProductToAdd(product);
      setItemSearchText(item.productName);
      setAddShelfQty(item.shelfQty);
      setAddStoreQty(item.storeQty);
      setAddUnitPrice(item.unitPrice);
      setEditingItemIndex(index);
    }
  }

  // remove item row
  function removeItem(index: number) {
    setItems(prev => prev.filter((_, i) => i !== index));
  }

  // persist invoice (add or update) -> also update product stocks and vendor pendingAmount
  async function saveInvoice() {
    if (!formVendorId || !formVendorName) {
      toast.error("Please select a vendor");
      return;
    }
    if (!items.length) {
      toast.error("Add at least one item");
      return;
    }

    try {
      await db.init();
      const now = new Date().toISOString();

      // compute totals
      const tAmount = items.reduce((s, it) => s + (it.totalPrice || 0), 0);

      // For new invoice, set paidAmount to 0
      const pAmount = isEdit ? Number(paidAmount || 0) : 0;
      const bal = tAmount - pAmount;
      const st = bal === 0 ? 'Paid' : (pAmount > 0 ? 'Partial' : 'Pending');

      // build invoice object
      const invoice: PurchaseInvoice = {
        id: isEdit && editingInvoiceId ? editingInvoiceId : `PUR-${Date.now()}`,
        invoiceNumber: invoiceNumber || computeNextInvoiceNumber,
        vendorId: formVendorId,
        vendorName: formVendorName,
        date: invoiceDate,
        items: items.map(it => ({ ...it })),
        totalAmount: tAmount,
        paidAmount: pAmount,
        balanceDue: bal,
        status: st,
        createdAt: now,
        updatedAt: now,
      };

      if (isEdit) {
        // Fetch old invoice to reverse effects
        const oldInvoice = await db.get<any>("purchases", editingInvoiceId);
        if (oldInvoice) {
          // Normalize old invoice if necessary
          const normalizedOld: PurchaseInvoice = Array.isArray(oldInvoice.items) ? {
            ...oldInvoice,
            items: oldInvoice.items.map((it: any) => ({
              productId: it.productId ?? "",
              productName: it.productName ?? "",
              shelfQty: Number(it.shelfQty ?? 0),
              storeQty: Number(it.storeQty ?? 0),
              unitPrice: Number(it.unitPrice ?? 0),
              totalPrice: Number(it.totalPrice ?? 0),
            })),
            balanceDue: Number(oldInvoice.balanceDue ?? (oldInvoice.totalAmount ?? 0) - (oldInvoice.paidAmount ?? 0)),
            status: oldInvoice.status ?? ((oldInvoice.balanceDue ?? (oldInvoice.totalAmount ?? 0) - (oldInvoice.paidAmount ?? 0)) === 0 ? 'Paid' : ((oldInvoice.paidAmount ?? 0) > 0 ? 'Partial' : 'Pending')),
          } : {
            id: oldInvoice.id,
            invoiceNumber: String(oldInvoice.invoiceNumber ?? ""),
            vendorId: oldInvoice.vendorId ?? "",
            vendorName: oldInvoice.vendorName ?? "",
            date: oldInvoice.purchaseDate ?? new Date().toISOString(),
            items: [{
              productId: oldInvoice.productId ?? "",
              productName: oldInvoice.productName ?? "",
              shelfQty: oldInvoice.stockLocation === "shelf" ? Number(oldInvoice.quantity ?? 0) : 0,
              storeQty: oldInvoice.stockLocation === "store" ? Number(oldInvoice.quantity ?? 0) : 0,
              unitPrice: Number(oldInvoice.unitPrice ?? 0),
              totalPrice: Number(oldInvoice.totalAmount ?? 0),
            }],
            totalAmount: Number(oldInvoice.totalAmount ?? 0),
            paidAmount: 0,
            balanceDue: Number(oldInvoice.totalAmount ?? 0),
            status: (oldInvoice.totalAmount ?? 0) === 0 ? 'Paid' : 'Pending',
            createdAt: oldInvoice.createdAt ?? new Date().toISOString(),
            updatedAt: oldInvoice.updatedAt ?? new Date().toISOString(),
          };

          // Reverse product stocks
          for (const oldIt of normalizedOld.items) {
            if (!oldIt.productId) continue;
            const product = await db.get<Product>("products", oldIt.productId);
            if (product) {
              product.shelfStock = Math.max(0, (product.shelfStock || 0) - (oldIt.shelfQty || 0));
              product.storeStock = Math.max(0, (product.storeStock || 0) - (oldIt.storeQty || 0));
              product.quantity = (product.shelfStock || 0) + (product.storeStock || 0);
              product.updatedAt = now;
              await db.update("products", product);
            }
          }

          // Reverse vendor pending
          const oldVendor = await db.get<Vendor>("vendors", normalizedOld.vendorId);
          if (oldVendor) {
            oldVendor.pendingAmount = (oldVendor.pendingAmount || 0) - (normalizedOld.balanceDue || 0);
            await db.update("vendors", oldVendor);
          }
        }
      }

      // Apply new effects
      // update products stock
      for (const it of invoice.items) {
        if (!it.productId) continue;
        const product = await db.get<Product>("products", it.productId);
        if (product) {
          product.shelfStock = (product.shelfStock || 0) + (it.shelfQty || 0);
          product.storeStock = (product.storeStock || 0) + (it.storeQty || 0);
          product.quantity = (product.shelfStock || 0) + (product.storeStock || 0);
          product.purchasePrice = it.unitPrice; // update last purchase price
          product.updatedAt = now;
          await db.update("products", product);
        }
      }

      // update vendor pending amount
      const vendor = await db.get<Vendor>("vendors", invoice.vendorId);
      if (vendor) {
        vendor.pendingAmount = (vendor.pendingAmount || 0) + invoice.balanceDue;
        await db.update("vendors", vendor);
      }

      // save invoice
      if (isEdit) {
        await db.update("purchases", invoice);
      } else {
        await db.add("purchases", invoice);
      }

      toast.success(isEdit ? "Invoice updated" : "Invoice created");

      // reload
      const [purchases, vnds, prods] = await Promise.all([
        db.getAll<any>("purchases"),
        db.getAll<Vendor>("vendors"),
        db.getAll<Product>("products"),
      ]);
      // normalize purchases as earlier
      const normalized: PurchaseInvoice[] = (purchases || []).map((p: any) => {
        if (Array.isArray(p.items)) {
          return {
            id: p.id,
            invoiceNumber: String(p.invoiceNumber ?? ""),
            vendorId: p.vendorId ?? "",
            vendorName: p.vendorName ?? "",
            date: p.date ?? p.purchaseDate ?? new Date().toISOString(),
            items: p.items.map((it: any) => ({
              productId: it.productId ?? "",
              productName: it.productName ?? "",
              shelfQty: Number(it.shelfQty ?? 0),
              storeQty: Number(it.storeQty ?? 0),
              unitPrice: Number(it.unitPrice ?? 0),
              totalPrice: Number(it.totalPrice ?? 0),
            })),
            totalAmount: Number(p.totalAmount ?? 0),
            paidAmount: Number(p.paidAmount ?? 0),
            balanceDue: Number(p.balanceDue ?? (p.totalAmount ?? 0) - (p.paidAmount ?? 0)),
            status: p.status ?? ((p.balanceDue ?? (p.totalAmount ?? 0) - (p.paidAmount ?? 0)) === 0 ? 'Paid' : ((p.paidAmount ?? 0) > 0 ? 'Partial' : 'Pending')),
            createdAt: p.createdAt ?? new Date().toISOString(),
            updatedAt: p.updatedAt ?? new Date().toISOString(),
          };
        }

        // fallback for old single-item shape
        return {
          id: p.id,
          invoiceNumber: String(p.invoiceNumber ?? ""),
          vendorId: p.vendorId ?? "",
          vendorName: p.vendorName ?? "",
          date: p.purchaseDate ?? new Date().toISOString(),
          items: [{
            productId: p.productId ?? "",
            productName: p.productName ?? "",
            shelfQty: p.stockLocation === "shelf" ? Number(p.quantity ?? 0) : 0,
            storeQty: p.stockLocation === "store" ? Number(p.quantity ?? 0) : 0,
            unitPrice: Number(p.unitPrice ?? 0),
            totalPrice: Number(p.totalAmount ?? 0),
          }],
          totalAmount: Number(p.totalAmount ?? 0),
          paidAmount: 0,
          balanceDue: Number(p.totalAmount ?? 0),
          status: (p.totalAmount ?? 0) === 0 ? 'Paid' : 'Pending',
          createdAt: p.createdAt ?? new Date().toISOString(),
          updatedAt: p.updatedAt ?? new Date().toISOString(),
        };
      });

      setInvoices(normalized);
      setVendors(vnds || []);
      setProducts(prods || []);

      setOpenDialog(false);
      resetForm();
    } catch (err) {
      console.error(err);
      toast.error("Error saving invoice");
    }
  }

  // delete invoice (with confirm)
  async function confirmDelete(invoice: PurchaseInvoice) {
    setInvoiceToDelete(invoice);
    setConfirmDeleteOpen(true);
  }
  async function doDeleteConfirmed() {
    if (!invoiceToDelete) return;
    try {
      await db.init();
      const now = new Date().toISOString();
      const invoice = invoiceToDelete;

      // Reverse product stocks
      for (const it of invoice.items) {
        if (!it.productId) continue;
        const product = await db.get<Product>("products", it.productId);
        if (product) {
          product.shelfStock = Math.max(0, (product.shelfStock || 0) - (it.shelfQty || 0));
          product.storeStock = Math.max(0, (product.storeStock || 0) - (it.storeQty || 0));
          product.quantity = (product.shelfStock || 0) + (product.storeStock || 0);
          product.updatedAt = now;
          await db.update("products", product);
        }
      }

      // Reverse vendor pending
      const vendor = await db.get<Vendor>("vendors", invoice.vendorId);
      if (vendor) {
        vendor.pendingAmount = (vendor.pendingAmount || 0) - (invoice.balanceDue || 0);
        await db.update("vendors", vendor);
      }

      await db.delete("purchases", invoice.id);
      toast.success("Invoice deleted");

      // reload
      const [purchases, vnds, prods] = await Promise.all([
        db.getAll<any>("purchases"),
        db.getAll<Vendor>("vendors"),
        db.getAll<Product>("products"),
      ]);
      // normalize purchases as earlier
      const normalized: PurchaseInvoice[] = (purchases || []).map((p: any) => {
        if (Array.isArray(p.items)) {
          return {
            id: p.id,
            invoiceNumber: String(p.invoiceNumber ?? ""),
            vendorId: p.vendorId ?? "",
            vendorName: p.vendorName ?? "",
            date: p.date ?? p.purchaseDate ?? new Date().toISOString(),
            items: p.items.map((it: any) => ({
              productId: it.productId ?? "",
              productName: it.productName ?? "",
              shelfQty: Number(it.shelfQty ?? 0),
              storeQty: Number(it.storeQty ?? 0),
              unitPrice: Number(it.unitPrice ?? 0),
              totalPrice: Number(it.totalPrice ?? 0),
            })),
            totalAmount: Number(p.totalAmount ?? 0),
            paidAmount: Number(p.paidAmount ?? 0),
            balanceDue: Number(p.balanceDue ?? (p.totalAmount ?? 0) - (p.paidAmount ?? 0)),
            status: p.status ?? ((p.balanceDue ?? (p.totalAmount ?? 0) - (p.paidAmount ?? 0)) === 0 ? 'Paid' : ((p.paidAmount ?? 0) > 0 ? 'Partial' : 'Pending')),
            createdAt: p.createdAt ?? new Date().toISOString(),
            updatedAt: p.updatedAt ?? new Date().toISOString(),
          };
        }

        // fallback for old single-item shape
        return {
          id: p.id,
          invoiceNumber: String(p.invoiceNumber ?? ""),
          vendorId: p.vendorId ?? "",
          vendorName: p.vendorName ?? "",
          date: p.purchaseDate ?? new Date().toISOString(),
          items: [{
            productId: p.productId ?? "",
            productName: p.productName ?? "",
            shelfQty: p.stockLocation === "shelf" ? Number(p.quantity ?? 0) : 0,
            storeQty: p.stockLocation === "store" ? Number(p.quantity ?? 0) : 0,
            unitPrice: Number(p.unitPrice ?? 0),
            totalPrice: Number(p.totalAmount ?? 0),
          }],
          totalAmount: Number(p.totalAmount ?? 0),
          paidAmount: 0,
          balanceDue: Number(p.totalAmount ?? 0),
          status: (p.totalAmount ?? 0) === 0 ? 'Paid' : 'Pending',
          createdAt: p.createdAt ?? new Date().toISOString(),
          updatedAt: p.updatedAt ?? new Date().toISOString(),
        };
      });

      setInvoices(normalized);
      setVendors(vnds || []);
      setProducts(prods || []);
      setConfirmDeleteOpen(false);
      setInvoiceToDelete(null);
    } catch (err) {
      console.error(err);
      toast.error("Delete failed");
    }
  }

  // double click row -> edit
  function onRowDoubleClick(inv: PurchaseInvoice) {
    openEdit(inv);
  }

  // --- small UI helpers
  const renderStatusLabel = (inv: PurchaseInvoice) => {
    if (inv.status === 'Paid') return <span className="text-green-600">Paid</span>;
    if (inv.status === 'Partial') return <span className="text-yellow-600">Partial</span>;
    return <span className="text-destructive">Pending</span>;
  };

  // --- component
  return (
    <div className="space-y-6">
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Purchase Invoices</h2>
          <p className="text-muted-foreground">Create purchases, update stock, and manage vendor balances</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block text-sm text-muted-foreground">Date range</div>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          <Button onClick={() => { setDateFrom(""); setDateTo(""); }}>Clear</Button>
          <Button className="bg-gradient-primary text-primary-foreground" onClick={openNew}>
            <Plus className="mr-2 h-4 w-4" /> New Purchase
          </Button>
        </div>
      </div>

      {/* filter/search */}
      <Card>
        <CardContent>
          <div className="flex flex-col md:flex-row gap-3 md:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input className="pl-10" placeholder="Search vendor or invoice #" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>

            <select className="w-40 rounded-md border px-2 py-2" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
              <option value="All">All</option>
              <option value="Paid">Paid</option>
              <option value="Unpaid">Unpaid</option>
            </select>
            <Button variant="outline" onClick={() => { setQuery(""); setStatusFilter("All"); setDateFrom(""); setDateTo(""); }}>
              <Filter className="mr-2 h-4 w-4" /> Reset
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* invoices table */}
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Purchase History</CardTitle>
          <CardDescription>Double click a row to edit. Delete requires confirmation.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full table-auto">
              <thead className="bg-muted/50">
                <tr>
                  <th className="p-3 text-left">Invoice #</th>
                  <th className="p-3 text-left">Vendor</th>
                  <th className="p-3 text-left">Date</th>
                  <th className="p-3 text-right">Total</th>
                  <th className="p-3 text-left">Status</th>
                  <th className="p-3 text-left">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.length ? filteredInvoices.map(inv => (
                  <tr key={inv.id} className="border-b hover:bg-muted/30 cursor-pointer" onDoubleClick={() => onRowDoubleClick(inv)} >
                    <td className="p-3">{inv.invoiceNumber}</td>
                    <td className="p-3">{inv.vendorName}</td>
                    <td className="p-3">{new Date(inv.date).toLocaleDateString()}</td>
                    <td className="p-3 text-right">Rs {Number(inv.totalAmount || 0).toLocaleString()}</td>
                    <td className="p-3">{renderStatusLabel(inv)}</td>
                    <td className="p-3">
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          confirmDelete(inv);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No invoices found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* invoice dialog */}
      {/* --- Invoice Dialog (updated clean 3-section layout) --- */}
      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {isEdit ? "Edit Purchase Invoice" : "New Purchase Invoice"}
            </DialogTitle>
          </DialogHeader>

          {/* 1️⃣ Top Section — Invoice Info + Vendor */}
          <div className="border-b pb-4 mb-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Invoice #</Label>
                <Input value={invoiceNumber} disabled className="bg-muted" />
              </div>
              <div>
                <Label>Date</Label>
                <Input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                />
              </div>
              <div className="relative">
                <Label>Vendor (search by name or ID)</Label>
                <Input
                  value={selectedVendorSearch}
                  onChange={(e) => {
                    setSelectedVendorSearch(e.target.value);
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
                          {v.name}{" "}
                          <span className="text-xs text-muted-foreground">
                            ({v.id})
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {v.contactNumber}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Vendor details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Vendor Name</Label>
                <Input value={formVendorName} disabled className="bg-muted" />
              </div>
              <div>
                <Label>Vendor Address</Label>
                <Input value={formVendorAddress} disabled className="bg-muted" />
              </div>
            </div>
          </div>

          {/* 2️⃣ Middle Section — Product Search + Table */}
          <div className="border-b pb-4 mb-4 space-y-4">
            <div>
              <Label>Search Product</Label>
              <div className="flex gap-2">
                <Input
                  value={itemSearchText}
                  onChange={(e) => setItemSearchText(e.target.value)}
                  placeholder="Search by name, ID, or model..."
                />
                <Button variant="secondary">
                  <Search className="mr-2 h-4 w-4" /> Search
                </Button>
              </div>

              {itemSearchText && itemSearchResults.length > 0 && (
                <div className="mt-2 border rounded-md bg-white shadow-sm max-h-60 overflow-auto">
                  {itemSearchResults.map((p) => (
                    <div
                      key={p.id}
                      className="p-2 hover:bg-gray-100 cursor-pointer flex justify-between items-center"
                      onClick={() => onSelectProduct(p)}
                    >
                      <div>
                        <div className="font-medium">{p.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {p.id} • {p.carModel}
                        </div>
                      </div>
                      <div className="text-sm font-medium">
                        Rs {Number(p.purchasePrice || 0).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Selected product preview with qty inputs */}
            {selectedProductToAdd && (
              <div className="p-3 border rounded-md bg-muted/30 space-y-2">
                <div className="font-medium">{selectedProductToAdd.name}</div>
                <div className="text-xs text-muted-foreground">
                  ID: {selectedProductToAdd.id} — Model:{" "}
                  {selectedProductToAdd.carModel || "N/A"}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label>Unit Price (Rs)</Label>
                    <Input
                      type="number"
                      value={addUnitPrice}
                      onChange={(e) => setAddUnitPrice(Number(e.target.value) || 0)}
                    />
                  </div>
                  <div>
                    <Label>Shelf Qty</Label>
                    <Input
                      type="number"
                      value={addShelfQty}
                      onChange={(e) => setAddShelfQty(Number(e.target.value) || 0)}
                    />
                  </div>
                  <div>
                    <Label>Store Qty</Label>
                    <Input
                      type="number"
                      value={addStoreQty}
                      onChange={(e) => setAddStoreQty(Number(e.target.value) || 0)}
                    />
                  </div>
                </div>
                <Button
                  onClick={addOrUpdateItem}
                  className="mt-3"
                  size="sm"
                >
                  <Plus className="mr-2 h-4 w-4" /> {editingItemIndex !== null ? "Update Item" : "Add Item"}
                </Button>
              </div>
            )}

            {/* Items table */}
            <div>
              <Label>Items</Label>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full border text-sm">
                  <thead className="bg-muted">
                    <tr className="text-left">
                      <th className="p-2">Product</th>
                      <th className="p-2">Brand</th>
                      <th className="p-2">Unit Price (Rs)</th>
                      <th className="p-2">Shelf Qty</th>
                      <th className="p-2">Store Qty</th>
                      <th className="p-2">Total Qty</th>
                      <th className="p-2">Total</th>
                      <th className="p-2 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.length > 0 ? (
                      items.map((it, idx) => {
                        const product = products.find(p => p.id === it.productId);
                        return (
                          <tr key={idx} className="border-t hover:bg-muted/30 cursor-pointer" onClick={() => editItem(idx)}>
                            <td className="p-2">{it.productName}</td>
                            <td className="p-2">{product?.brand || '-'}</td>
                            <td className="p-2">{it.unitPrice.toLocaleString()}</td>
                            <td className="p-2">{it.shelfQty}</td>
                            <td className="p-2">{it.storeQty}</td>
                            <td className="p-2 font-medium">
                              {(it.shelfQty + it.storeQty).toLocaleString()}
                            </td>
                            <td className="p-2 font-medium">
                              Rs {it.totalPrice.toLocaleString()}
                            </td>
                            <td className="p-2 text-center">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeItem(idx);
                                }}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={8} className="text-center py-4 text-muted-foreground">
                          No items added yet
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* 3️⃣ Bottom Section — Totals & Payment */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Total Amount</Label>
                <Input
                  value={`Rs ${Number(totalAmount || 0).toLocaleString()}`}
                  disabled
                  className="bg-muted font-semibold"
                />
              </div>
              <div>
                <Label>Paid Amount (Rs)</Label>
                <Input
                  type="number"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(Number(e.target.value || 0))}
                  className="font-semibold"
                  disabled={!isEdit} // Only enable for edit
                />
              </div>
              <div>
                <Label>Balance Due</Label>
                <Input
                  value={`Rs ${Number(balanceDue || 0).toLocaleString()}`}
                  disabled
                  className={`bg-muted font-semibold ${balanceDue > 0 ? "text-destructive" : "text-green-600"
                    }`}
                />
              </div>
            </div>
          </div>

          {/* Footer Buttons */}
          <DialogFooter className="mt-6">
            <div className="flex justify-between items-center w-full">
              <div className="text-sm text-muted-foreground">
                Invoice number is auto-generated
              </div>
              <div className="flex gap-2">
                <Button onClick={saveInvoice}>
                  {isEdit ? "Update Invoice" : "Save Invoice"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setOpenDialog(false);
                    resetForm();
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* delete confirm dialog */}
      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent className="max-w-sm text-center">
          <DialogHeader>
            <DialogTitle>Confirm delete</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p>Are you sure you want to delete invoice #{invoiceToDelete?.invoiceNumber}?</p>
          </div>
          <DialogFooter>
            <div className="flex gap-2 w-full justify-center">
              <Button variant="outline" onClick={() => setConfirmDeleteOpen(false)}>Cancel</Button>
              <Button variant="destructive" onClick={doDeleteConfirmed}>Delete</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}