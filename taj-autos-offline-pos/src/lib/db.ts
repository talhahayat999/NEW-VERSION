// src/lib/db.ts
// IndexedDB utilities for offline storage
const DB_NAME = "TajAutosDB";
const DB_VERSION = 4; // 🚀 Incremented version for General Transactions (Cash Flow)

export interface Product {
  id: string;
  name: string;
  description?: string;
  carModel?: string;
  purchasePrice: number;
  sellingPrice: number;
  shelfStock: number;
  storeStock: number;
  minStockLevel: number;
  createdAt: string;
  updatedAt: string;
  quantity: number;
  brand?: string;
}

export interface Customers {
  id: string;
  name: string;
  mobileNo: string;
  address: string;
  paymentType: "Cash" | "Credit";
  createdAt: string;
  updatedAt: string;
  pendingAmount?: number;
}

export interface Vendor {
  id: string;
  name: string;
  contactNumber: string;
  address: string;
  pendingAmount: number;
}

export interface Payment {
  id: string;
  vendorId: string;
  vendorName: string;
  amount: number;
  date: string;
  remarks?: string;
}

// ✅ NEW INTERFACE: General Transactions (Cash In/Out)
export interface GeneralTransaction {
  id: string;
  // Type: PaymentOut for Vendor, ReceiptIn for Customer
  type: "PaymentOut" | "ReceiptIn";
  entityId: string; // vendorId or customerId
  entityName: string; // vendorName or customerName
  amount: number;
  date: string;
  remarks?: string;
  sourceType: "Vendor" | "Customer";
}

export interface PurchaseInvoice {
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
  status: 'Pending' | 'Paid' | 'Partial';
  createdAt: string;
  updatedAt: string;
}

export interface Sale {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  items: SaleItem[];
  totalAmount: number;
  paymentMethod: string;
  saleDate: string;
  createdAt: string;
  status: "Pending" | "Paid" | "Partial";
  pendingAmount: number; // Added for better tracking
  paidAmount?: number;
  balanceDue?: number;
}

export interface SaleItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  stockLocation: "shelf" | "store";
  shelfQty?: number;
  storeQty?: number;
}

class Database {
  private db: IDBDatabase | null = null;
  private version: number = DB_VERSION;

  async init(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, this.version);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        const oldVersion = event.oldVersion || 0;

        console.log(
          `%c⏫ Upgrading database from version ${oldVersion} to ${this.version}`,
          "color: #16a34a;"
        );

        // === Object Stores ===
        if (!db.objectStoreNames.contains("products")) {
          db.createObjectStore("products", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("vendors")) {
          db.createObjectStore("vendors", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("purchases")) {
          db.createObjectStore("purchases", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("sales")) {
          const salesStore = db.createObjectStore("sales", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("customers")) {
          db.createObjectStore("customers", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("payments")) {
          db.createObjectStore("payments", { keyPath: "id" });
          console.log("✅ Created 'payments' store");
        }
        
        // ✅ NEW STORE: General Cash Transactions
        if (!db.objectStoreNames.contains("cashTransactions")) {
          db.createObjectStore("cashTransactions", { keyPath: "id" });
          console.log("✅ Created 'cashTransactions' store");
        }

        // 🔁 Migration for version 4 (if needed)
        if (oldVersion < 4) {
          console.log("🔄 Migration applied: Added 'cashTransactions' store.");
        }
        
        // Add demo data if first install
        if (oldVersion === 0) {
          this.addSampleCustomers(db);
        }
      };
    });
  }

  // 🚀 Add sample customers (optional)
  private async addSampleCustomers(db: IDBDatabase) {
    const sampleCustomers: Customers[] = [
      {
        id: "1001",
        name: "Ahmed Khan",
        mobileNo: "03001234567",
        address: "Gulshan, Karachi",
        paymentType: "Cash",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        pendingAmount: 0,
      },
      {
        id: "1002",
        name: "Bilal Ahmed",
        mobileNo: "03007654321",
        address: "DHA, Lahore",
        paymentType: "Credit",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        pendingAmount: 0,
      },
    ];

    const transaction = db.transaction(["customers"], "readwrite");
    const store = transaction.objectStore("customers");
    sampleCustomers.forEach((customer) => {
      store.add(customer);
    });
  }

  // === Generic CRUD ===
  async add<T>(storeName: string, data: T): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");
    if (!this.db.objectStoreNames.contains(storeName)) {
      throw new Error(`Object store '${storeName}' not found`);
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], "readwrite");
      const store = transaction.objectStore(storeName);
      const request = store.add(data);

      request.onsuccess = () => {
        window.dispatchEvent(new Event('dbUpdated'));
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  async update<T>(storeName: string, data: T): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");
    if (!this.db.objectStoreNames.contains(storeName)) {
      throw new Error(`Object store '${storeName}' not found`);
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], "readwrite");
      const store = transaction.objectStore(storeName);
      const request = store.put(data);

      request.onsuccess = () => {
        window.dispatchEvent(new Event('dbUpdated'));
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  async delete(storeName: string, id: string): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");
    if (!this.db.objectStoreNames.contains(storeName)) {
      throw new Error(`Object store '${storeName}' not found`);
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], "readwrite");
      const store = transaction.objectStore(storeName);
      const request = store.delete(id);

      request.onsuccess = () => {
        window.dispatchEvent(new Event('dbUpdated'));
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  async get<T>(storeName: string, id: string): Promise<T | undefined> {
    if (!this.db) throw new Error("Database not initialized");
    if (!this.db.objectStoreNames.contains(storeName)) {
      throw new Error(`Object store '${storeName}' not found`);
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], "readonly");
      const store = transaction.objectStore(storeName);
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async getAll<T>(storeName: string): Promise<T[]> {
    if (!this.db) throw new Error("Database not initialized");
    if (!this.db.objectStoreNames.contains(storeName)) {
      throw new Error(`Object store '${storeName}' not found`);
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], "readonly");
      const store = transaction.objectStore(storeName);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async clear(storeName: string): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");
    if (!this.db.objectStoreNames.contains(storeName)) {
      throw new Error(`Object store '${storeName}' not found`);
    }

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], "readwrite");
      const store = transaction.objectStore(storeName);
      const request = store.clear();

      request.onsuccess = () => {
        window.dispatchEvent(new Event('dbUpdated'));
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  // === Custom Methods (Sales/Customer) ===
  async getCustomerByMobile(mobileNo: string): Promise<Customers | undefined> {
    if (!this.db) throw new Error("Database not initialized");

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(["customers"], "readonly");
      const store = transaction.objectStore("customers");
      const request = store.getAll();

      request.onsuccess = () => {
        const customers = request.result as Customers[];
        resolve(customers.find((c) => c.mobileNo === mobileNo));
      };
      request.onerror = () => reject(request.error);
    });
  }

  async getSalesByCustomer(customerId: string): Promise<Sale[]> {
    if (!this.db) throw new Error("Database not initialized");

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(["sales"], "readonly");
      const store = transaction.objectStore("sales");
      const request = store.getAll();

      request.onsuccess = () => {
        const allSales = request.result as Sale[];
        resolve(allSales.filter((s) => s.customerId === customerId));
      };
      request.onerror = () => reject(request.error);
    });
  }

  async getCustomerPendingAmount(customerId: string): Promise<number> {
    if (!this.db) throw new Error("Database not initialized");

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(["sales"], "readonly");
      const store = transaction.objectStore("sales");
      const request = store.getAll();

      request.onsuccess = () => {
        const allSales = request.result as Sale[];
        const totalPending = allSales.reduce(
          (sum, s) => sum + (s.pendingAmount || 0),
          0
        );
        resolve(totalPending);
      };
      request.onerror = () => reject(request.error);
    });
  }

  // === Custom Methods (Purchases/Vendor Payments) ===
  async recordPaymentToInvoice(vendorId: string, purchaseInvoiceId: string, amount: number, remarks?: string): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(["vendors", "payments", "purchases"], "readwrite");
      const vendorsStore = transaction.objectStore("vendors");
      const paymentsStore = transaction.objectStore("payments");
      const purchasesStore = transaction.objectStore("purchases");

      transaction.onerror = () => reject(transaction.error);
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event('dbUpdated'));
        resolve();
      };

      // Fetch vendor
      const vendorRequest = vendorsStore.get(vendorId);
      vendorRequest.onsuccess = () => {
        const vendor = vendorRequest.result as Vendor;
        if (!vendor) {
          reject(new Error("Vendor not found"));
          return;
        }

        // Fetch and update purchase invoice
        const invoiceRequest = purchasesStore.get(purchaseInvoiceId);
        invoiceRequest.onsuccess = () => {
          const invoice = invoiceRequest.result as PurchaseInvoice;
          if (!invoice) {
            reject(new Error("Purchase invoice not found"));
            return;
          }
          if (invoice.balanceDue <= 0) {
            reject(new Error("Invoice is already fully paid or has no balance due"));
            return;
          }
          if (amount > invoice.balanceDue) {
            reject(new Error(`Payment amount (Rs ${amount.toLocaleString()}) exceeds balance due (Rs ${invoice.balanceDue.toLocaleString()})`));
            return;
          }

          // 1. Update Vendor Pending Amount (for all invoices)
          vendor.pendingAmount -= amount;
          vendorsStore.put(vendor);

          // 2. Create new payment record
          const payment: Payment = {
            id: `PAY-${Date.now()}`,
            vendorId,
            vendorName: vendor.name,
            amount,
            date: new Date().toISOString(),
            remarks: remarks || `Payment for Invoice #${invoice.invoiceNumber}`,
          };
          paymentsStore.add(payment);

          // 3. Update Invoice Status
          invoice.paidAmount += amount;
          invoice.balanceDue = invoice.totalAmount - invoice.paidAmount;
          invoice.status = invoice.balanceDue === 0 ? 'Paid' : 'Partial';
          purchasesStore.put(invoice);
        };
      };
    });
  }

  async getPurchaseInvoicesByVendor(vendorId: string): Promise<PurchaseInvoice[]> {
    if (!this.db) throw new Error("Database not initialized");

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(["purchases"], "readonly");
      const store = transaction.objectStore("purchases");
      const request = store.getAll();

      request.onsuccess = () => {
        const allInvoices = request.result as PurchaseInvoice[];
        resolve(allInvoices.filter((i) => i.vendorId === vendorId).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
      };
      request.onerror = () => reject(request.error);
    });
  }

  async getPaymentsByVendor(vendorId: string): Promise<Payment[]> {
    if (!this.db) throw new Error("Database not initialized");

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(["payments"], "readonly");
      const store = transaction.objectStore("payments");
      const request = store.getAll();

      request.onsuccess = () => {
        const allPayments = request.result as Payment[];
        resolve(allPayments.filter((p) => p.vendorId === vendorId).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
      };
      request.onerror = () => reject(request.error);
    });
  }

  // === NEW: General Cash Transaction Methods ===

  /**
   * Records a general payment (out to vendor) or receipt (in from customer).
   * This automatically updates the vendor's total pendingAmount or applies to customer sales.
   */
  async recordGeneralTransaction(transactionData: Omit<GeneralTransaction, 'id' | 'date'>): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");
    
    const { type, entityId, amount, remarks, sourceType, entityName } = transactionData;
    const transactionId = `${type.startsWith('P') ? 'PO' : 'RI'}-${Date.now()}`;
    const date = new Date().toISOString();

    return new Promise((resolve, reject) => {
      const stores = sourceType === 'Vendor' ? ["vendors", "cashTransactions"] : ["customers", "sales", "cashTransactions"];
      const transaction = this.db!.transaction(stores, "readwrite");
      const cashStore = transaction.objectStore("cashTransactions");
      
      transaction.onerror = () => reject(transaction.error);
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event('dbUpdated'));
        resolve();
      };
      
      const generalTransaction: GeneralTransaction = {
        id: transactionId,
        type,
        entityId,
        entityName,
        amount,
        date,
        remarks,
        sourceType,
      };

      // 1. Add to cashTransactions history
      cashStore.add(generalTransaction);

      if (sourceType === 'Vendor') {
        const vendorsStore = transaction.objectStore("vendors");
        const vendorRequest = vendorsStore.get(entityId);
        
        vendorRequest.onsuccess = () => {
          const vendor = vendorRequest.result as Vendor;
          if (!vendor) {
            console.error("Vendor not found, transaction added but balance not updated.");
            return; 
          }
          // PaymentOut decreases pendingAmount
          vendor.pendingAmount -= amount;
          vendorsStore.put(vendor);
        };
      } else if (sourceType === 'Customer') {
        // Customer receipt: Apply to oldest pending sales first (FIFO)
        const salesStore = transaction.objectStore("sales");
        const salesRequest = salesStore.getAll();
        
        salesRequest.onsuccess = () => {
          let remainingAmount = amount;
          // Get all pending/partial sales for this customer, sorted by date (oldest first)
          const customerSales = (salesRequest.result as Sale[])
            .filter(s => s.customerId === entityId && s.pendingAmount > 0)
            .sort((a, b) => new Date(a.saleDate).getTime() - new Date(b.saleDate).getTime());
          
          for (const sale of customerSales) {
            if (remainingAmount <= 0) break;
            
            const paymentApplied = Math.min(remainingAmount, sale.pendingAmount);
            
            sale.pendingAmount -= paymentApplied;
            if (sale.pendingAmount <= 0) {
              sale.pendingAmount = 0;
              sale.status = "Paid";
            } else {
              sale.status = "Partial";
            }
            
            salesStore.put(sale);
            remainingAmount -= paymentApplied;
          }
        };
      }
    });
  }
  
  /**
   * Deletes a manual transaction and reverses the balance change. (CRUD for history)
   */
  async deleteGeneralTransaction(transactionId: string): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");

    return new Promise((resolve, reject) => {
      const stores = ["vendors", "sales", "cashTransactions"];
      const transaction = this.db!.transaction(stores, "readwrite");
      const cashStore = transaction.objectStore("cashTransactions");
      
      transaction.onerror = () => reject(transaction.error);
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event('dbUpdated'));
        resolve();
      };
      
      const request = cashStore.get(transactionId);
      request.onsuccess = () => {
        const trans = request.result as GeneralTransaction;
        if (!trans) {
          reject(new Error("Transaction not found"));
          return;
        }

        // 1. Delete from history
        cashStore.delete(transactionId);

        // 2. Reverse balance change
        if (trans.sourceType === 'Vendor') {
          const vendorsStore = transaction.objectStore("vendors");
          const vendorRequest = vendorsStore.get(trans.entityId);
          vendorRequest.onsuccess = () => {
            const vendor = vendorRequest.result as Vendor;
            if (vendor) {
              // Reversing a PaymentOut means increasing the pending amount
              vendor.pendingAmount += trans.amount;
              vendorsStore.put(vendor);
            }
          };
        } else if (trans.sourceType === 'Customer') {
          const salesStore = transaction.objectStore("sales");
          const salesRequest = salesStore.getAll();
          
          salesRequest.onsuccess = () => {
            let refundAmount = trans.amount;
            
            const customerSales = (salesRequest.result as Sale[])
              .filter(s => s.customerId === trans.entityId)
              .sort((a, b) => new Date(b.saleDate).getTime() - new Date(a.saleDate).getTime());
            
            for (const sale of customerSales) {
                if (refundAmount <= 0) break;
                
                const totalPaidToSale = sale.totalAmount - sale.pendingAmount;
                if (totalPaidToSale <= 0) continue;
                
                const amountToRefundToSale = Math.min(refundAmount, totalPaidToSale);
                
                sale.pendingAmount += amountToRefundToSale;
                if (sale.pendingAmount === sale.totalAmount) {
                    sale.status = "Pending";
                } else if (sale.pendingAmount > 0) {
                    sale.status = "Partial";
                }
                
                salesStore.put(sale);
                refundAmount -= amountToRefundToSale;
            }
          };
        }
      };
    });
  }

  /**
   * Retrieves all cash transactions for history and filtering.
   */
  async getAllGeneralTransactions(): Promise<GeneralTransaction[]> {
    if (!this.db) throw new Error("Database not initialized");

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(["cashTransactions"], "readonly");
      const store = transaction.objectStore("cashTransactions");
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result as GeneralTransaction[]);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clears all database stores (for cleanup functionality)
   */
  async clearAllStores(): Promise<void> {
    if (!this.db) throw new Error("Database not initialized");
    
    const stores = ["products", "vendors", "sales", "purchases", "cashTransactions", "payments", "customers"];
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(stores, "readwrite");
      
      transaction.onerror = () => reject(transaction.error);
      transaction.oncomplete = () => {
        window.dispatchEvent(new Event('dbUpdated'));
        resolve();
      };
      
      stores.forEach(storeName => {
        const store = transaction.objectStore(storeName);
        store.clear();
      });
    });
  }
}

export const db = new Database();