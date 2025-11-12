// src/pages/Sales.tsx
import React, { useEffect, useMemo, useState } from "react";
import { db, Sale, SaleItem, Product, Customers } from "@/lib/db";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Edit, Trash2, Search, Filter } from "lucide-react";
import { toast } from "react-hot-toast";
import { v4 as uuidv4 } from "uuid";

interface Customer {
  id: string;
  name: string;
  mobileNo: string;
  address: string;
  paymentType: "Cash" | "Credit";
  pendingAmount?: number;
}

type ExtendedSaleItem = {
  productId: string;
  productName: string;
  shelfQty: number;
  storeQty: number;
  unitPrice: number;
  totalPrice: number;
};

type ExtendedSale = {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  saleDate: string;
  items: ExtendedSaleItem[];
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  paymentMethod: "Cash" | "Credit";
  status: "Paid" | "Pending";
  createdAt: string;
  updatedAt: string;
};

export default function SalesPage(): JSX.Element {
  // data
  const [sales, setSales] = useState<ExtendedSale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  // ui / filters
  const [query, setQuery] = useState("");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  // dialog & form
  const [openDialog, setOpenDialog] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  // form fields
  const [selectedCustomerSearch, setSelectedCustomerSearch] = useState("");
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [customerSelectionResults, setCustomerSelectionResults] = useState<Customer[]>([]);
  const [formCustomerId, setFormCustomerId] = useState("");
  const [formCustomerName, setFormCustomerName] = useState("");
  const [formCustomerMobile, setFormCustomerMobile] = useState("");
  const [formCustomerAddress, setFormCustomerAddress] = useState("");
  const [formCustomerPaymentType, setFormCustomerPaymentType] = useState<"Cash" | "Credit">("Cash");
  const [formCustomerPending, setFormCustomerPending] = useState(0);
  const [invoiceNumber, setInvoiceNumber] = useState<string>(""); // auto incremented, disabled
  const [invoiceDate, setInvoiceDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [itemSearchText, setItemSearchText] = useState("");
  const [itemSearchResults, setItemSearchResults] = useState<Product[]>([]);
  const [selectedProductToAdd, setSelectedProductToAdd] = useState<Product | null>(null);
  const [items, setItems] = useState<ExtendedSaleItem[]>([]);
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [addShelfQty, setAddShelfQty] = useState(0);
  const [addStoreQty, setAddStoreQty] = useState(0);
  const [addUnitPrice, setAddUnitPrice] = useState(0);
  const [editIndex, setEditIndex] = useState(-1);
  // customer create dialog
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);
  const [customerForm, setCustomerForm] = useState<Customer>({
    id: "",
    name: "",
    mobileNo: "",
    address: "",
    paymentType: "Cash",
    pendingAmount: 0,
  });
  // delete confirm
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [saleToDelete, setSaleToDelete] = useState<ExtendedSale | null>(null);
  // previous bills for selected customer
  const [previousBills, setPreviousBills] = useState<ExtendedSale[]>([]);
  // print confirm
  const [printConfirmOpen, setPrintConfirmOpen] = useState(false);
  const [printSale, setPrintSale] = useState<ExtendedSale | null>(null);
  const [previousPendingForPrint, setPreviousPendingForPrint] = useState(0);
  // default customer state
  const [isDefaultCustomer, setIsDefaultCustomer] = useState(false);
  const [tempCustomerName, setTempCustomerName] = useState("");

  // --- Load initial data
  useEffect(() => {
    (async () => {
      try {
        await db.init();
        const [sls, custs, prods] = await Promise.all([
          db.getAll<any>("sales"),
          db.getAll<Customer>("customers"),
          db.getAll<Product>("products"),
        ]);
        // Normalize sales -> add paidAmount, balanceDue if missing
        const normalized: ExtendedSale[] = (sls || []).map((s: any) => {
          let pd = Number(s.paidAmount ?? 0);
          let bal = Number(s.balanceDue ?? (s.totalAmount ?? 0) - pd);
          if (s.paidAmount === undefined) {
            pd = s.paymentMethod === "Cash" ? s.totalAmount : 0;
            bal = s.totalAmount - pd;
          }
          return {
            id: s.id,
            invoiceNumber: String(s.invoiceNumber ?? ""),
            customerId: s.customerId ?? "",
            customerName: s.customerName ?? "",
            saleDate: s.saleDate ?? new Date().toISOString(),
            items: (s.items || []).map((it: any) => ({
              productId: it.productId ?? "",
              productName: it.productName ?? "",
              shelfQty: Number(it.shelfQty ?? (it.quantity ?? 0)),
              storeQty: Number(it.storeQty ?? 0),
              unitPrice: Number(it.unitPrice ?? 0),
              totalPrice: Number(it.totalPrice ?? 0),
            })),
            totalAmount: Number(s.totalAmount ?? 0),
            paidAmount: pd,
            balanceDue: bal,
            paymentMethod: s.paymentMethod ?? "Cash",
            status: bal <= 0 ? "Paid" : "Pending",
            createdAt: s.createdAt ?? new Date().toISOString(),
            updatedAt: s.updatedAt ?? new Date().toISOString(),
          };
        });
        setSales(normalized);
        setCustomers(custs.map(c => ({ ...c, pendingAmount: c.pendingAmount ?? 0 })) || []);
        setProducts(prods || []);
      } catch (err) {
        console.error("Load error", err);
        toast.error("Failed to load initial data");
      }
    })();
  }, []);

  // --- Helpers
  const computeNextInvoiceNumber = useMemo(() => {
    let max = 0;
    sales.forEach(s => {
      const n = parseInt(s.invoiceNumber, 10);
      if (!Number.isNaN(n) && n > max) max = n;
    });
    return String(max + 1 || 1);
  }, [sales]);

  useEffect(() => setInvoiceNumber(computeNextInvoiceNumber), [computeNextInvoiceNumber]);

  const resetForm = () => {
    setSelectedCustomerSearch("");
    setCustomerDropdownOpen(false);
    setFormCustomerId("");
    setFormCustomerName("");
    setFormCustomerMobile("");
    setFormCustomerAddress("");
    setFormCustomerPaymentType("Cash");
    setFormCustomerPending(0);
    setInvoiceDate(new Date().toISOString().slice(0, 10));
    setItems([]);
    setItemSearchText("");
    setItemSearchResults([]);
    setSelectedProductToAdd(null);
    setPaidAmount(0);
    setAddShelfQty(0);
    setAddStoreQty(0);
    setAddUnitPrice(0);
    setEditIndex(-1);
    setInvoiceNumber(computeNextInvoiceNumber);
    setPreviousBills([]);
    setIsDefaultCustomer(false);
    setTempCustomerName("");
  };

  // calculate totals (no tax)
  const totalAmount = useMemo(() => items.reduce((s, it) => s + (it.totalPrice || 0), 0), [items]);
  const balanceDue = useMemo(() => (totalAmount - (paidAmount || 0)), [totalAmount, paidAmount]);

  // cash payment logic
  useEffect(() => {
    if (formCustomerPaymentType === "Cash") {
      setPaidAmount(totalAmount);
    }
  }, [formCustomerPaymentType, totalAmount]);

  // --- Filtering for main table
  const filteredSales = sales.filter(s => {
    const q = query.trim().toLowerCase();
    const inQuery = !q || (s.customerName?.toLowerCase().includes(q) || s.invoiceNumber?.toLowerCase().includes(q));
    const inDate = (() => {
      if (!dateFrom && !dateTo) return true;
      const sDate = new Date(s.saleDate).setHours(0, 0, 0, 0);
      if (dateFrom && new Date(dateFrom).setHours(0, 0, 0, 0) > sDate) return false;
      if (dateTo && new Date(dateTo).setHours(0, 0, 0, 0) < sDate) return false;
      return true;
    })();
    return inQuery && inDate;
  });

  // --- Customer search dropdown
  useEffect(() => {
    if (!selectedCustomerSearch.trim()) {
      setCustomerSelectionResults(customers.slice(0, 10));
      return;
    }
    const q = selectedCustomerSearch.toLowerCase();
    setCustomerSelectionResults(
      customers.filter(c => (c.name || "").toLowerCase().includes(q) || (c.id || "").includes(q)).slice(0, 20)
    );
  }, [selectedCustomerSearch, customers]);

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

  // --- Load previous bills for selected customer
  useEffect(() => {
    if (!formCustomerId) {
      setPreviousBills([]);
      return;
    }
    const customerSales = sales.filter(s => s.customerId === formCustomerId && (!isEdit || s.id !== editingSaleId));
    setPreviousBills(customerSales);
  }, [formCustomerId, sales, isEdit, editingSaleId]);

  // --- Reset add fields when selecting new product
  useEffect(() => {
    if (selectedProductToAdd && editIndex === -1) {
      setAddShelfQty(0);
      setAddStoreQty(0);
      setAddUnitPrice(selectedProductToAdd.sellingPrice || 0);
    }
  }, [selectedProductToAdd, editIndex]);

  // --- UI actions
  function openNew() {
    resetForm();
    setIsEdit(false);
    setEditingSaleId(null);
    setOpenDialog(true);
  }

  function openEdit(sale: ExtendedSale) {
    setIsEdit(true);
    setEditingSaleId(sale.id);
    setFormCustomerId(sale.customerId);
    setFormCustomerName(sale.customerName);
    const customer = customers.find(c => c.id === sale.customerId);
    if (customer) {
      setFormCustomerMobile(customer.mobileNo);
      setFormCustomerAddress(customer.address);
      setFormCustomerPaymentType(customer.paymentType);
      setFormCustomerPending((customer.pendingAmount ?? 0) - sale.balanceDue);
    }
    setInvoiceDate(sale.saleDate ? sale.saleDate.slice(0, 10) : new Date().toISOString().slice(0, 10));
    setItems(sale.items.map(it => ({ ...it })));
    setPaidAmount(sale.paidAmount || 0);
    setInvoiceNumber(sale.invoiceNumber);
    setSelectedCustomerSearch(sale.customerName);
    setIsDefaultCustomer(false);
    setOpenDialog(true);
  }

  function onSelectCustomer(c: Customer) {
    setFormCustomerId(c.id);
    setFormCustomerName(c.name);
    setFormCustomerMobile(c.mobileNo);
    setFormCustomerAddress(c.address);
    setFormCustomerPaymentType(c.paymentType);
    setFormCustomerPending(c.pendingAmount ?? 0);
    setSelectedCustomerSearch(c.name);
    setCustomerDropdownOpen(false);
    setIsDefaultCustomer(false);
  }

  // Function to use default customer
  const useDefaultCustomer = () => {
    setFormCustomerId("default");
    setFormCustomerName(tempCustomerName || "Cash Customer");
    setFormCustomerMobile("");
    setFormCustomerAddress("");
    setFormCustomerPaymentType("Cash");
    setFormCustomerPending(0);
    setSelectedCustomerSearch(tempCustomerName || "Cash Customer");
    setIsDefaultCustomer(true);
  };

  function onSelectProduct(p: Product) {
    setSelectedProductToAdd(p);
    setItemSearchText(p.name);
  }

  function addOrUpdateItem() {
    if (!selectedProductToAdd) {
      toast.error("Select a product");
      return;
    }
    const shelf = addShelfQty || 0;
    const store = addStoreQty || 0;
    const unit = addUnitPrice || 0;
    const total = (shelf + store) * unit;
    if (shelf > (selectedProductToAdd.shelfStock || 0) || store > (selectedProductToAdd.storeStock || 0)) {
      toast.error("Insufficient stock");
      return;
    }
    if (editIndex !== -1) {
      setItems(prev => prev.map((it, i) => i === editIndex ? { ...it, shelfQty: shelf, storeQty: store, unitPrice: unit, totalPrice: total } : it));
    } else {
      const newItem: ExtendedSaleItem = {
        productId: selectedProductToAdd.id,
        productName: selectedProductToAdd.name,
        shelfQty: shelf,
        storeQty: store,
        unitPrice: unit,
        totalPrice: total,
      };
      setItems(prev => [...prev, newItem]);
    }
    setAddShelfQty(0);
    setAddStoreQty(0);
    setAddUnitPrice(0);
    setEditIndex(-1);
    setSelectedProductToAdd(null);
    setItemSearchText("");
  }

  function editItem(index: number) {
    const it = items[index];
    const p = products.find(pp => pp.id === it.productId);
    if (!p) {
      toast.error("Product not found");
      return;
    }
    setSelectedProductToAdd(p);
    setAddShelfQty(it.shelfQty);
    setAddStoreQty(it.storeQty);
    setAddUnitPrice(it.unitPrice);
    setEditIndex(index);
  }

  function removeItem(index: number) {
    setItems(prev => prev.filter((_, i) => i !== index));
  }

  // persist sale (add or update) -> update product stocks and customer pendingAmount
  async function saveSale() {
    if (!formCustomerId || !formCustomerName) {
      toast.error("Please select a customer");
      return;
    }
    if (!items.length) {
      toast.error("Add at least one item");
      return;
    }
    try {
      await db.init();
      const now = new Date().toISOString();
      const tAmount = totalAmount;
      const bal = tAmount - (paidAmount || 0);
      const previousPending = formCustomerPending;
      setPreviousPendingForPrint(previousPending);
      // build sale object
      const sale: ExtendedSale = {
        id: isEdit && editingSaleId ? editingSaleId : uuidv4(),
        invoiceNumber: invoiceNumber || computeNextInvoiceNumber,
        customerId: formCustomerId,
        customerName: formCustomerName,
        saleDate: invoiceDate,
        items: items.map(it => ({ ...it })),
        totalAmount: tAmount,
        paidAmount: Number(paidAmount || 0),
        balanceDue: bal,
        paymentMethod: formCustomerPaymentType,
        status: bal <= 0 ? "Paid" : "Pending",
        createdAt: now,
        updatedAt: now,
      };
      let oldBalance = 0;
      let oldSale: ExtendedSale | undefined;
      if (isEdit) {
        oldSale = await db.get<ExtendedSale>("sales", sale.id);
        if (oldSale) {
          oldBalance = oldSale.balanceDue;
          // reverse old stock deductions
          for (const it of oldSale.items) {
            const product = await db.get<Product>("products", it.productId);
            if (product) {
              product.shelfStock = (product.shelfStock || 0) + (it.shelfQty || 0);
              product.storeStock = (product.storeStock || 0) + (it.storeQty || 0);
              product.quantity = (product.shelfStock || 0) + (product.storeStock || 0);
              product.updatedAt = now;
              await db.update("products", product);
            }
          }
        }
        await db.update("sales", sale);
      } else {
        await db.add("sales", sale);
      }
      // deduct stocks for new/updated items
      for (const it of sale.items) {
        if (!it.productId) continue;
        const product = await db.get<Product>("products", it.productId);
        if (product) {
          product.shelfStock = (product.shelfStock || 0) - (it.shelfQty || 0);
          product.storeStock = (product.storeStock || 0) - (it.storeQty || 0);
          product.quantity = (product.shelfStock || 0) + (product.storeStock || 0);
          product.updatedAt = now;
          await db.update("products", product);
        }
      }
      // update customer pending amount only if it's a saved customer (not default)
      if (formCustomerId !== "default") {
        const customer = await db.get<Customer>("customers", sale.customerId);
        if (customer) {
          customer.pendingAmount = (customer.pendingAmount || 0) - oldBalance + sale.balanceDue;
          await db.update("customers", customer);
        }
      }
      toast.success(isEdit ? "Sale updated" : "Sale created");
      // reload data
      const [sls, custs, prods] = await Promise.all([
        db.getAll<any>("sales"),
        db.getAll<Customer>("customers"),
        db.getAll<Product>("products"),
      ]);
      const normalizedSales: ExtendedSale[] = (sls || []).map((s: any) => {
        let pd = Number(s.paidAmount ?? 0);
        let bal = Number(s.balanceDue ?? (s.totalAmount ?? 0) - pd);
        if (s.paidAmount === undefined) {
          pd = s.paymentMethod === "Cash" ? s.totalAmount : 0;
          bal = s.totalAmount - pd;
        }
        return {
          id: s.id,
          invoiceNumber: String(s.invoiceNumber ?? ""),
          customerId: s.customerId ?? "",
          customerName: s.customerName ?? "",
          saleDate: s.saleDate ?? new Date().toISOString(),
          items: (s.items || []).map((it: any) => ({
            productId: it.productId ?? "",
            productName: it.productName ?? "",
            shelfQty: Number(it.shelfQty ?? (it.quantity ?? 0)),
            storeQty: Number(it.storeQty ?? 0),
            unitPrice: Number(it.unitPrice ?? 0),
            totalPrice: Number(it.totalPrice ?? 0),
          })),
          totalAmount: Number(s.totalAmount ?? 0),
          paidAmount: pd,
          balanceDue: bal,
          paymentMethod: s.paymentMethod ?? "Cash",
          status: bal <= 0 ? "Paid" : "Pending",
          createdAt: s.createdAt ?? new Date().toISOString(),
          updatedAt: s.updatedAt ?? new Date().toISOString(),
        };
      });
      setSales(normalizedSales);
      setCustomers(custs.map(c => ({ ...c, pendingAmount: c.pendingAmount ?? 0 })) || []);
      setProducts(prods || []);
      setOpenDialog(false);
      resetForm();
      // open print confirm
      setPrintSale(sale);
      setPrintConfirmOpen(true);
    } catch (err) {
      console.error(err);
      toast.error("Error saving sale");
    }
  }

  // delete sale (with confirm)
  async function confirmDelete(sale: ExtendedSale) {
    setSaleToDelete(sale);
    setConfirmDeleteOpen(true);
  }

  async function doDeleteConfirmed() {
    if (!saleToDelete) return;
    try {
      await db.init();
      const now = new Date().toISOString();
      // reverse stock
      for (const it of saleToDelete.items) {
        const product = await db.get<Product>("products", it.productId);
        if (product) {
          product.shelfStock = (product.shelfStock || 0) + (it.shelfQty || 0);
          product.storeStock = (product.storeStock || 0) + (it.storeQty || 0);
          product.quantity = (product.shelfStock || 0) + (product.storeStock || 0);
          product.updatedAt = now;
          await db.update("products", product);
        }
      }
      // update customer pending only if it's a saved customer (not default)
      if (saleToDelete.customerId !== "default") {
        const customer = await db.get<Customer>("customers", saleToDelete.customerId);
        if (customer) {
          customer.pendingAmount = (customer.pendingAmount || 0) - saleToDelete.balanceDue;
          await db.update("customers", customer);
        }
      }
      await db.delete("sales", saleToDelete.id);
      toast.success("Sale deleted");
      // reload
      const sls = await db.getAll<any>("sales");
      const normalized: ExtendedSale[] = (sls || []).map((s: any) => {
        let pd = Number(s.paidAmount ?? 0);
        let bal = Number(s.balanceDue ?? (s.totalAmount ?? 0) - pd);
        if (s.paidAmount === undefined) {
          pd = s.paymentMethod === "Cash" ? s.totalAmount : 0;
          bal = s.totalAmount - pd;
        }
        return {
          id: s.id,
          invoiceNumber: String(s.invoiceNumber ?? ""),
          customerId: s.customerId ?? "",
          customerName: s.customerName ?? "",
          saleDate: s.saleDate ?? new Date().toISOString(),
          items: (s.items || []).map((it: any) => ({
            productId: it.productId ?? "",
            productName: it.productName ?? "",
            shelfQty: Number(it.shelfQty ?? (it.quantity ?? 0)),
            storeQty: Number(it.storeQty ?? 0),
            unitPrice: Number(it.unitPrice ?? 0),
            totalPrice: Number(it.totalPrice ?? 0),
          })),
          totalAmount: Number(s.totalAmount ?? 0),
          paidAmount: pd,
          balanceDue: bal,
          paymentMethod: s.paymentMethod ?? "Cash",
          status: bal <= 0 ? "Paid" : "Pending",
          createdAt: s.createdAt ?? new Date().toISOString(),
          updatedAt: s.updatedAt ?? new Date().toISOString(),
        };
      });
      setSales(normalized);
      setConfirmDeleteOpen(false);
      setSaleToDelete(null);
    } catch (err) {
      console.error(err);
      toast.error("Delete failed");
    }
  }

  // double click row -> edit
  function onRowDoubleClick(s: ExtendedSale) {
    openEdit(s);
  }

  // 🧍 Add new customer
  const generateCustomerId = () => {
    return Math.floor(1000 + Math.random() * 9000).toString();
  };

  const handleSaveCustomer = async () => {
    if (!customerForm.name || !customerForm.mobileNo || !customerForm.address) {
      toast.error("Please fill all fields");
      return;
    }
    const newCustomer: Customer = {
      ...customerForm,
      id: customerForm.id || generateCustomerId(),
      pendingAmount: 0,
    };
    try {
      await db.add("customers", newCustomer);
      setCustomers((prev) => [...prev, newCustomer]);
      toast.success("Customer added successfully!");
      setCustomerDialogOpen(false);
      setCustomerForm({
        id: "",
        name: "",
        mobileNo: "",
        address: "",
        paymentType: "Cash",
        pendingAmount: 0,
      });
    } catch (error) {
      toast.error("Error saving customer");
      console.error(error);
    }
  };

  // 🖨️ Print invoice - A5 size with improved design
  const handlePrint = (sale: ExtendedSale) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    
    const currentDate = new Date();
    const formattedDate = currentDate.toLocaleDateString();
    const formattedTime = currentDate.toLocaleTimeString();

    // Get customer details for print
    const customer = customers.find(c => c.id === sale.customerId);
    const printCustomerName = sale.customerName;
    const printCustomerAddress = customer?.address || formCustomerAddress || "";
    const printCustomerMobile = customer?.mobileNo || formCustomerMobile || "";

    const invoiceContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Invoice ${sale.invoiceNumber}</title>
        <style>
          @media print {
            @page {
              size: A5;
              margin: 0.5cm;
            }
            body {
              width: 14.8cm;
              height: 21cm;
              margin: 0;
              padding: 10px;
              font-family: Arial, sans-serif;
              font-size: 12px;
            }
          }
          body { 
            font-family: Arial, sans-serif; 
            margin: 0;
            padding: 10px;
            font-size: 12px;
            width: 14.8cm;
            height: 21cm;
          }
          .header { 
            text-align: center; 
            border-bottom: 2px solid #333; 
            padding-bottom: 8px; 
            margin-bottom: 12px; 
          }
          .company-name { 
            font-size: 18px; 
            font-weight: bold; 
            margin-bottom: 4px;
          }
          .company-tagline {
            font-size: 12px;
            margin-bottom: 8px;
          }
          .invoice-info { 
            display: flex; 
            justify-content: space-between; 
            margin-bottom: 12px;
            flex-wrap: wrap;
          }
          .info-section {
            flex: 1;
            min-width: 45%;
          }
          .customer-details {
            margin-bottom: 12px;
            padding: 8px;
            border: 1px solid #ddd;
            border-radius: 4px;
          }
          .customer-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 4px;
          }
          .customer-left {
            flex: 1;
          }
          .customer-right {
            flex: 1;
            text-align: right;
          }
          .table { 
            width: 100%; 
            border-collapse: collapse; 
            margin: 12px 0; 
            font-size: 10px;
          }
          .table th, .table td { 
            border: 1px solid #ddd; 
            padding: 4px; 
            text-align: left; 
          }
          .table th { 
            background-color: #f5f5f5; 
            font-weight: bold;
          }
          .summary-box { 
            border: 1px solid #333; 
            padding: 10px; 
            margin-top: 12px;
            background-color: #f9f9f9;
          }
          .summary-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 4px;
          }
          .footer { 
            margin-top: 15px; 
            text-align: center; 
            color: #666;
            font-size: 10px;
            border-top: 1px solid #ddd;
            padding-top: 8px;
          }
          .amount {
            text-align: right;
            font-weight: bold;
          }
          .total-row {
            font-weight: bold;
            border-top: 2px solid #333;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="company-name">TAJ AUTOS</div>
          <div class="company-tagline">Auto Parts & Accessories</div>
        </div>
       
        <div class="invoice-info">
          <div class="info-section">
            <strong>Date:</strong> ${formattedDate}<br>
            <strong>Time:</strong> ${formattedTime}<br>
            <strong>Invoice No:</strong> ${sale.invoiceNumber}
          </div>
          <div class="info-section" style="text-align: right;">
            <strong>Payment Method:</strong> ${sale.paymentMethod}<br>
            <strong>Status:</strong> ${sale.status}
          </div>
        </div>

        <div class="customer-details">
          <div class="customer-row">
            <div class="customer-left">
              <strong>Customer:</strong> ${printCustomerName}<br>
              <strong>Address:</strong> ${printCustomerAddress}<br>
            </div>
            <div class="customer-right">
              <strong>Mobile:</strong> ${printCustomerMobile}<br>
              <strong>Type:</strong> ${sale.paymentMethod}
            </div>
          </div>
        </div>

        <table class="table">
          <thead>
            <tr>
              <th width="40%">Product Name</th>
              <th width="15%">Qty</th>
              <th width="20%">Unit Price</th>
              <th width="25%">Total</th>
            </tr>
          </thead>
          <tbody>
            ${sale.items.map(item => `
              <tr>
                <td>${item.productName}</td>
                <td>${item.shelfQty + item.storeQty}</td>
                <td class="amount">Rs ${item.unitPrice.toFixed(2)}</td>
                <td class="amount">Rs ${item.totalPrice.toFixed(2)}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="3"><strong>Bill Total:</strong></td>
              <td class="amount"><strong>Rs ${sale.totalAmount.toFixed(2)}</strong></td>
            </tr>
          </tbody>
        </table>

        <div class="summary-box">
          <div class="summary-row">
            <span><strong>Previous Pending:</strong></span>
            <span class="amount">Rs ${previousPendingForPrint.toFixed(2)}</span>
          </div>
          <div class="summary-row">
            <span><strong>Paid Amount:</strong></span>
            <span class="amount">Rs ${sale.paidAmount.toFixed(2)}</span>
          </div>
          <div class="summary-row">
            <span><strong>Balance Due:</strong></span>
            <span class="amount">Rs ${sale.balanceDue.toFixed(2)}</span>
          </div>
          <div class="summary-row" style="border-top: 1px solid #333; padding-top: 4px;">
            <span><strong>Total Pending:</strong></span>
            <span class="amount"><strong>Rs ${(previousPendingForPrint + sale.balanceDue).toFixed(2)}</strong></span>
          </div>
        </div>

        <div class="footer">
          Thank you for your business!<br>
          Contact: Taj Autos - 021-1234567
        </div>
      </body>
      </html>
    `;
    printWindow.document.write(invoiceContent);
    printWindow.document.close();
    printWindow.print();
  };

  // --- component
  return (
    <div className="space-y-6">
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Sales Invoices</h2>
          <p className="text-muted-foreground">Create sales, update stock, and manage customer balances</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden sm:block text-sm text-muted-foreground">Date range</div>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          <Button onClick={() => { setDateFrom(""); setDateTo(""); }}>Clear</Button>
          <Button variant="outline" onClick={() => setCustomerDialogOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Create Customer
          </Button>
          <Button className="bg-gradient-primary text-primary-foreground" onClick={openNew}>
            <Plus className="mr-2 h-4 w-4" /> New Sale
          </Button>
        </div>
      </div>
      {/* filter/search */}
      <Card>
        <CardContent>
          <div className="flex flex-col md:flex-row gap-3 md:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input className="pl-10" placeholder="Search customer or invoice #" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <Button variant="outline" onClick={() => { setQuery(""); setDateFrom(""); setDateTo(""); }}>
              <Filter className="mr-2 h-4 w-4" /> Reset
            </Button>
          </div>
        </CardContent>
      </Card>
      {/* sales table */}
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Sales History</CardTitle>
          <CardDescription>Double click a row to edit. Delete requires confirmation.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full table-auto">
              <thead className="bg-muted/50">
                <tr>
                  <th className="p-3 text-left">Invoice #</th>
                  <th className="p-3 text-left">Customer</th>
                  <th className="p-3 text-left">Date</th>
                  <th className="p-3 text-right">Total</th>
                  <th className="p-3 text-right">Paid</th>
                  <th className="p-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {filteredSales.length ? filteredSales.map(s => (
                  <tr key={s.id} className="border-b hover:bg-muted/30 cursor-pointer" onDoubleClick={() => onRowDoubleClick(s)} onContextMenu={(e) => { e.preventDefault(); confirmDelete(s); }}>
                    <td className="p-3">{s.invoiceNumber}</td>
                    <td className="p-3">{s.customerName}</td>
                    <td className="p-3">{new Date(s.saleDate).toLocaleDateString()}</td>
                    <td className="p-3 text-right">Rs {Number(s.totalAmount || 0).toLocaleString()}</td>
                    <td className="p-3 text-right">Rs {Number(s.paidAmount || 0).toLocaleString()}</td>
                    <td className="p-3 text-right">{Number(s.balanceDue || 0).toLocaleString()}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No sales found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
      {/* sale dialog */}
      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {isEdit ? "Edit Sale Invoice" : "New Sale Invoice"}
            </DialogTitle>
          </DialogHeader>
          {/* 1️⃣ Top Section — Invoice Info + Customer */}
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
                <Label>Customer (search by name or ID)</Label>
                <div className="flex gap-2">
                  <Input
                    value={selectedCustomerSearch}
                    onChange={(e) => {
                      setSelectedCustomerSearch(e.target.value);
                      setCustomerDropdownOpen(true);
                    }}
                    onFocus={() => setCustomerDropdownOpen(true)}
                    placeholder="Type customer name or id..."
                    className="flex-1"
                  />
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={useDefaultCustomer}
                    className="whitespace-nowrap"
                  >
                    Default Customer
                  </Button>
                </div>
                {customerDropdownOpen && customerSelectionResults.length > 0 && (
                  <div className="absolute z-20 w-full mt-1 bg-white border rounded-md shadow-md max-h-56 overflow-y-auto">
                    {customerSelectionResults.map((c) => (
                      <div
                        key={c.id}
                        className="p-2 hover:bg-gray-100 cursor-pointer"
                        onClick={() => onSelectCustomer(c)}
                      >
                        <div className="font-medium">
                          {c.name}{" "}
                          <span className="text-xs text-muted-foreground">
                            ({c.id})
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {c.mobileNo} • {c.paymentType}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {/* Customer details */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Customer Name</Label>
                {isDefaultCustomer ? (
                  <Input 
                    value={formCustomerName} 
                    onChange={(e) => {
                      setFormCustomerName(e.target.value);
                      setTempCustomerName(e.target.value);
                    }}
                    placeholder="Enter customer name"
                  />
                ) : (
                  <Input value={formCustomerName} disabled className="bg-muted" />
                )}
              </div>
              <div>
                <Label>Mobile No</Label>
                <Input value={formCustomerMobile} disabled className="bg-muted" />
              </div>
              <div>
                <Label>Address</Label>
                <Input value={formCustomerAddress} disabled className="bg-muted" />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Payment Method</Label>
                <select
                  value={formCustomerPaymentType}
                  onChange={(e) => setFormCustomerPaymentType(e.target.value as "Cash" | "Credit")}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                >
                  <option value="Cash">Cash</option>
                  <option value="Credit">Credit</option>
                </select>
              </div>
              <div>
                <Label>Previous Pending</Label>
                <Input value={`Rs ${Number(formCustomerPending || 0).toLocaleString()}`} disabled className="bg-muted" />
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
                        Rs {Number(p.sellingPrice || 0).toLocaleString()}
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
                    <Label>Shelf Qty (Available: {selectedProductToAdd.shelfStock || 0})</Label>
                    <Input
                      type="number"
                      value={addShelfQty}
                      onChange={(e) => setAddShelfQty(Number(e.target.value) || 0)}
                    />
                  </div>
                  <div>
                    <Label>Store Qty (Available: {selectedProductToAdd.storeStock || 0})</Label>
                    <Input
                      type="number"
                      value={addStoreQty}
                      onChange={(e) => setAddStoreQty(Number(e.target.value) || 0)}
                    />
                  </div>
                  <div>
                    <Label>Unit Price</Label>
                    <Input
                      type="number"
                      value={addUnitPrice}
                      onChange={(e) => setAddUnitPrice(Number(e.target.value) || 0)}
                    />
                  </div>
                </div>
                <Button
                  onClick={addOrUpdateItem}
                  className="mt-3"
                  size="sm"
                >
                  <Plus className="mr-2 h-4 w-4" /> {editIndex !== -1 ? "Update Product" : "Add Product"}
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
                      <th className="p-2">Total Qty</th>
                      <th className="p-2">Unit Price (Rs)</th>
                      <th className="p-2">Total (Rs)</th>
                      <th className="p-2 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.length > 0 ? (
                      items.map((it, idx) => (
                        <tr key={idx} className="border-t" onDoubleClick={() => editItem(idx)}>
                          <td className="p-2">{it.productName}</td>
                          <td className="p-2 font-medium">
                            {(it.shelfQty + it.storeQty).toLocaleString()}
                          </td>
                          <td className="p-2">Rs {it.unitPrice.toLocaleString()}</td>
                          <td className="p-2 font-medium">
                            Rs {it.totalPrice.toLocaleString()}
                          </td>
                          <td className="p-2 text-center">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removeItem(idx)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="text-center py-4 text-muted-foreground">
                          No items added yet
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          {/* 3️⃣ Bottom Section — Previous Bills, Totals & Payment */}
          <div className="space-y-3">
            {/* Previous Bills */}
            {formCustomerId && formCustomerId !== "default" && (
              <div className="mb-4">
                <Label>Previous Bills History</Label>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full border text-sm">
                    <thead className="bg-muted">
                      <tr className="text-left">
                        <th className="p-2">Invoice #</th>
                        <th className="p-2">Date</th>
                        <th className="p-2 text-right">Total</th>
                        <th className="p-2 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previousBills.length > 0 ? (
                        previousBills.map((bill) => (
                          <tr key={bill.id} className="border-t">
                            <td className="p-2">{bill.invoiceNumber}</td>
                            <td className="p-2">{new Date(bill.saleDate).toLocaleDateString()}</td>
                            <td className="p-2 text-right">Rs {bill.totalAmount.toLocaleString()}</td>
                            <td className="p-2 text-right">Rs {bill.balanceDue.toLocaleString()}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="text-center py-4 text-muted-foreground">
                            No previous bills
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Balance Due</Label>
                <Input
                  value={`Rs ${Number(balanceDue || 0).toLocaleString()}`}
                  disabled
                  className={`bg-muted font-semibold ${balanceDue > 0 ? "text-destructive" : "text-green-600"}`}
                />
              </div>
              <div>
                <Label>Total Pending</Label>
                <Input
                  value={`Rs ${Number(formCustomerPending + balanceDue).toLocaleString()}`}
                  disabled
                  className="bg-muted font-semibold"
                />
              </div>
            </div>
          </div>
          {/* Footer Buttons */}
          <DialogFooter className="mt-6">
            <div className="flex justify-between items-center w-full">
              <div className="text-sm text-muted-foreground">
                {isDefaultCustomer ? "Using default customer - name can be edited" : "Invoice number is auto-generated"}
              </div>
              <div className="flex gap-2">
                <Button onClick={saveSale}>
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
      {/* customer create dialog */}
      <Dialog open={customerDialogOpen} onOpenChange={setCustomerDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create New Customer</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="customerId">Customer ID</Label>
              <Input
                id="customerId"
                value={customerForm.id}
                onChange={(e) =>
                  setCustomerForm({ ...customerForm, id: e.target.value })
                }
                placeholder="Auto-generated 4-digit ID"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Leave empty for auto-generation
              </p>
            </div>
            <div>
              <Label htmlFor="name">Full Name *</Label>
              <Input
                id="name"
                value={customerForm.name}
                onChange={(e) =>
                  setCustomerForm({ ...customerForm, name: e.target.value })
                }
                placeholder="Enter customer name"
              />
            </div>
            <div>
              <Label htmlFor="mobileNo">Mobile No *</Label>
              <Input
                id="mobileNo"
                value={customerForm.mobileNo}
                onChange={(e) =>
                  setCustomerForm({ ...customerForm, mobileNo: e.target.value })
                }
                placeholder="03001234567"
              />
            </div>
            <div>
              <Label htmlFor="address">Address *</Label>
              <Input
                id="address"
                value={customerForm.address}
                onChange={(e) =>
                  setCustomerForm({ ...customerForm, address: e.target.value })
                }
                placeholder="Enter complete address"
              />
            </div>
            <div>
              <Label htmlFor="paymentType">Payment Type</Label>
              <select
                id="paymentType"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                value={customerForm.paymentType}
                onChange={(e) =>
                  setCustomerForm({
                    ...customerForm,
                    paymentType: e.target.value as "Cash" | "Credit",
                  })
                }
              >
                <option value="Cash">Cash</option>
                <option value="Credit">Credit</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCustomerDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveCustomer}>Save Customer</Button>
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
            <p>Are you sure you want to delete invoice #{saleToDelete?.invoiceNumber}?</p>
          </div>
          <DialogFooter>
            <div className="flex gap-2 w-full justify-center">
              <Button variant="outline" onClick={() => setConfirmDeleteOpen(false)}>Cancel</Button>
              <Button variant="destructive" onClick={doDeleteConfirmed}>Delete</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* print confirm dialog */}
      <Dialog open={printConfirmOpen} onOpenChange={setPrintConfirmOpen}>
        <DialogContent className="max-w-sm text-center">
          <DialogHeader>
            <DialogTitle>Print Invoice?</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p>Do you want to print the invoice?</p>
          </div>
          <DialogFooter>
            <div className="flex gap-2 w-full justify-center">
              <Button onClick={() => { if (printSale) handlePrint(printSale); setPrintConfirmOpen(false); }}>Yes</Button>
              <Button variant="outline" onClick={() => setPrintConfirmOpen(false)}>No</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}