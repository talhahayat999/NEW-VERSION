import React, { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, Search, Loader2, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";

interface ExtendedProduct {
  id: string;
  partNumber?: string;
  name: string;
  brand?: string;
  carModel?: string;
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
  shelfStock: number;
  storeStock: number;
  minStockLevel: number;
  category?: string;
  shelfLocation?: string;
  storeLocation?: string;
  createdAt: string;
  updatedAt: string;
}

const Inventory: React.FC = () => {
  const [products, setProducts] = useState<ExtendedProduct[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<ExtendedProduct[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [productToDelete, setProductToDelete] = useState<ExtendedProduct | null>(null);
  const [formData, setFormData] = useState<Partial<ExtendedProduct>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [totalProducts, setTotalProducts] = useState(0);
  const [lowStock, setLowStock] = useState(0);
  const [totalValue, setTotalValue] = useState(0);

  // Load all products
  useEffect(() => {
    loadProducts();
    window.addEventListener("product-updated", loadProducts);
    return () => window.removeEventListener("product-updated", loadProducts);
  }, []);

  const loadProducts = async () => {
    await db.init();
    const all = await db.getAll<ExtendedProduct>("products");
    setProducts(all);
    setFilteredProducts(all);

    // Compute summaries
    setTotalProducts(all.length);
    setLowStock(all.filter(p => (p.quantity || 0) <= p.minStockLevel).length);
    setTotalValue(all.reduce((sum, p) => sum + (p.quantity || 0) * p.purchasePrice, 0));
  };

  // 🔍 Search handler
  const handleSearch = (term: string) => {
    setSearchTerm(term);
    const lower = term.toLowerCase();
    const filtered = products.filter(
      (p) =>
        p.name.toLowerCase().includes(lower) ||
        (p.partNumber?.toLowerCase().includes(lower) || false) ||
        (p.shelfLocation?.toLowerCase().includes(lower) || false) ||
        (p.storeLocation?.toLowerCase().includes(lower) || false)
    );
    setFilteredProducts(filtered);
  };

  const openAddDialog = async () => {
    setIsEdit(false);
    setFormData({});
    setIsDialogOpen(true);
  };

  const openEditDialog = (product: ExtendedProduct) => {
    setIsEdit(true);
    setFormData(product);
    setIsDialogOpen(true);
  };

  const handleAddOrUpdate = async () => {
    if (!formData.partNumber || !formData.name) {
      toast.error("Part Number and Product Name are required");
      return;
    }

    setIsSaving(true);
    const shelfStock = Number(formData.shelfStock || 0);
    const storeStock = Number(formData.storeStock || 0);
    const quantity = shelfStock + storeStock;

    const product: ExtendedProduct = {
      id: formData.partNumber.trim(),
      partNumber: formData.partNumber.trim(),
      name: formData.name.trim(),
      brand: formData.brand || "",
      carModel: formData.carModel || "",
      category: formData.category || "",
      purchasePrice: Number(formData.purchasePrice || 0),
      sellingPrice: Number(formData.sellingPrice || 0),
      quantity,
      shelfStock,
      storeStock,
      minStockLevel: Number(formData.minStockLevel || 0),
      shelfLocation: formData.shelfLocation || "",
      storeLocation: formData.storeLocation || "",
      createdAt: formData.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      await db.init();
      if (isEdit) {
        await db.update("products", product);
        toast.success("Product updated successfully");
      } else {
        await db.add("products", product);
        toast.success("Product added successfully");
      }
      await loadProducts();
      setIsDialogOpen(false);
    } catch (error: any) {
      console.error("Error saving product:", error);
      toast.error("Error saving product");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!productToDelete) return;
    setIsDeleting(true);
    try {
      await db.delete("products", productToDelete.id);
      toast.success("Product deleted");
      await loadProducts();
      setIsConfirmOpen(false);
      setProductToDelete(null);
    } catch (error: any) {
      toast.error("Error deleting product");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="sticky top-0 bg-background z-10 pb-3 border-b">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              Inventory Management
            </h2>
            <p className="text-muted-foreground">
              Manage products and stock levels
            </p>
          </div>
          <Button
            className="bg-gradient-primary text-primary-foreground hover:opacity-90"
            onClick={openAddDialog}
          >
            <Plus className="mr-2 h-4 w-4" /> Add Product
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>Total Products</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalProducts}</p>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>Low Stock</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{lowStock}</p>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>Total Value</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">Rs {totalValue.toLocaleString()}</p>
          </CardContent>
        </Card>
      </div>

      {/* Table Section */}
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Products</CardTitle>
          <CardDescription>All inventory items</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex justify-between items-center mb-4">
            <div className="relative w-72">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, ID, or location..."
                className="pl-8"
                value={searchTerm}
                onChange={(e) => handleSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="overflow-x-auto max-h-[65vh] border rounded-md">
            <Table>
              <TableHeader className="bg-muted/50 sticky top-0">
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Brand</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Car Model</TableHead>
                  <TableHead className="text-center">Shelf Location</TableHead>
                  <TableHead className="text-center">Shelf Stock</TableHead>
                  <TableHead className="text-center">Store Location</TableHead>
                  <TableHead className="text-center">Store Stock</TableHead>
                  <TableHead className="text-center">Total Qty</TableHead>
                  <TableHead className="text-right">Purchase</TableHead>
                  <TableHead className="text-right">Selling</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProducts.map((p) => (
                  <TableRow
                    key={p.id}
                    onDoubleClick={() => openEditDialog(p)}
                    className={`border-b hover:bg-muted/30 cursor-pointer transition-colors ${
                      (p.quantity || 0) <= p.minStockLevel ? "bg-red-50" : ""
                    }`}
                  >
                    <TableCell>{p.partNumber}</TableCell>
                    <TableCell>{p.name}</TableCell>
                    <TableCell>{p.brand || "-"}</TableCell>
                    <TableCell>{p.category || "-"}</TableCell>
                    <TableCell>{p.carModel || "-"}</TableCell>
                    <TableCell className="text-center">{p.shelfLocation || "-"}</TableCell>
                    <TableCell className="text-center">{p.shelfStock || 0}</TableCell>
                    <TableCell className="text-center">{p.storeLocation || "-"}</TableCell>
                    <TableCell className="text-center">{p.storeStock || 0}</TableCell>
                    <TableCell className="text-center font-medium">
                      {p.quantity ?? 0}
                    </TableCell>
                    <TableCell className="text-right">Rs {p.purchasePrice.toLocaleString()}</TableCell>
                    <TableCell className="text-right">Rs {p.sellingPrice.toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Add/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit Product" : "Add Product"}</DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-4 mt-2">
            <div className="col-span-2">
              <Label>Part Number *</Label>
              <Input
                disabled={isEdit}
                name="partNumber"
                value={formData.partNumber || ""}
                onChange={handleFormChange}
                placeholder="e.g. BRK-1234"
              />
            </div>

            <div className="col-span-2">
              <Label>Product Name *</Label>
              <Input
                name="name"
                value={formData.name || ""}
                onChange={handleFormChange}
              />
            </div>

            <div>
              <Label>Brand</Label>
              <Input
                name="brand"
                value={formData.brand || ""}
                onChange={handleFormChange}
              />
            </div>

            <div>
              <Label>Category</Label>
              <Input
                name="category"
                value={formData.category || ""}
                onChange={handleFormChange}
              />
            </div>

            <div>
              <Label>Car Model</Label>
              <Input
                name="carModel"
                value={formData.carModel || ""}
                onChange={handleFormChange}
              />
            </div>

            <div>
              <Label>Shelf Location</Label>
              <Input
                name="shelfLocation"
                value={formData.shelfLocation || ""}
                onChange={handleFormChange}
              />
            </div>

            {/* <div>
              <Label>Shelf Stock</Label>
              <Input
                type="number"
                name="shelfStock"
                value={formData.shelfStock || ""}
                onChange={handleFormChange}
              />
            </div> */}

            <div>
              <Label>Store Location</Label>
              <Input
                name="storeLocation"
                value={formData.storeLocation || ""}
                onChange={handleFormChange}
              />
            </div>

            {/* <div>
              <Label>Store Stock</Label>
              <Input
                type="number"
                name="storeStock"
                value={formData.storeStock || ""}
                onChange={handleFormChange}
              />
            </div> */}

            <div>
              <Label>Min Stock Level</Label>
              <Input
                type="number"
                name="minStockLevel"
                value={formData.minStockLevel || ""}
                onChange={handleFormChange}
              />
            </div>

            <div>
              <Label>Purchase Price</Label>
              <Input
                type="number"
                name="purchasePrice"
                value={formData.purchasePrice || ""}
                onChange={handleFormChange}
              />
            </div>

            <div>
              <Label>Selling Price</Label>
              <Input
                type="number"
                name="sellingPrice"
                value={formData.sellingPrice || ""}
                onChange={handleFormChange}
              />
            </div>
          </div>

          <DialogFooter className="mt-4 flex justify-between">
            {isEdit && (
              <Button
                variant="destructive"
                onClick={() => {
                  setProductToDelete(formData as ExtendedProduct);
                  setIsConfirmOpen(true);
                }}
              >
                Delete Product
              </Button>
            )}
            <Button onClick={handleAddOrUpdate} disabled={isSaving}>
              {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {isEdit ? "Update Product" : "Add Product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Dialog */}
      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="sm:max-w-sm text-center">
          <DialogHeader>
            <DialogTitle>Confirm Delete</DialogTitle>
          </DialogHeader>
          <DialogDescription>
            Are you sure you want to delete this product?
          </DialogDescription>
          <DialogFooter className="pt-4 flex justify-center gap-2">
            <Button variant="outline" onClick={() => setIsConfirmOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
              {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Inventory;