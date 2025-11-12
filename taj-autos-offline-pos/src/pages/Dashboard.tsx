import { useEffect, useState } from "react";
import { Package, ShoppingCart, TrendingUp, AlertTriangle, DollarSign } from "lucide-react";
import { StatCard } from "@/components/StatCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { db, Product, Sale, PurchaseInvoice } from "@/lib/db";

export default function Dashboard() {
  const [stats, setStats] = useState({
    totalProducts: 0,
    lowStockItems: 0,
    todaySales: 0,
    totalRevenue: 0,
    totalPurchases: 0,
    pendingVendorPayments: 0,
  });

  const [lowStockProducts, setLowStockProducts] = useState<Product[]>([]);

  useEffect(() => {
    loadDashboardData();
    window.addEventListener('dbUpdated', loadDashboardData);
    return () => window.removeEventListener('dbUpdated', loadDashboardData);
  }, []);

  const loadDashboardData = async () => {
    try {
      await db.init();
      
      // Get all products
      const products = await db.getAll<Product>('products');
      
      // Calculate low stock items
      const lowStock = products.filter(p => 
        (p.shelfStock + p.storeStock) <= p.minStockLevel
      );
      
      // Get today's sales
      const sales = await db.getAll<Sale>('sales');
      const today = new Date().toISOString().split('T')[0];
      const todaySales = sales.filter(s => 
        s.saleDate.startsWith(today)
      );
      
      const todayRevenue = todaySales.reduce((sum, sale) => sum + sale.totalAmount, 0);
      
      // Get all purchases
      const purchases = await db.getAll<PurchaseInvoice>('purchases');
      const totalPurchases = purchases.reduce((sum, purchase) => sum + purchase.totalAmount, 0);
      const pendingVendorPayments = purchases
        .filter(p => p.status === 'Pending' || p.status === 'Partial')
        .reduce((sum, p) => sum + p.balanceDue, 0);
      
      setStats({
        totalProducts: products.length,
        lowStockItems: lowStock.length,
        todaySales: todaySales.length,
        totalRevenue: todayRevenue,
        totalPurchases,
        pendingVendorPayments,
      });
      
      setLowStockProducts(lowStock.slice(0, 5));
    } catch (error) {
      console.error('Error loading dashboard data:', error);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-foreground">Dashboard</h2>
        <p className="text-muted-foreground">Welcome to Taj Autos Management System</p>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          title="Total Products"
          value={stats.totalProducts}
          icon={Package}
          description="Active inventory items"
          variant="default"
        />
        <StatCard
          title="Today's Sales"
          value={stats.todaySales}
          icon={ShoppingCart}
          description="Transactions today"
          variant="success"
        />
        <StatCard
          title="Today's Revenue"
          value={`Rs ${stats.totalRevenue.toLocaleString()}`}
          icon={TrendingUp}
          description="Total sales amount"
          variant="success"
        />
        <StatCard
          title="Low Stock Alert"
          value={stats.lowStockItems}
          icon={AlertTriangle}
          description="Items below minimum"
          variant={stats.lowStockItems > 0 ? "warning" : "default"}
        />
        <StatCard
          title="Total Purchases"
          value={`Rs ${stats.totalPurchases.toLocaleString()}`}
          icon={Package}
          description="Total purchase amount"
          variant="default"
        />
        <StatCard
          title="Pending Vendor Payments"
          value={`Rs ${stats.pendingVendorPayments.toLocaleString()}`}
          icon={AlertTriangle}
          description="Outstanding balances"
          variant={stats.pendingVendorPayments > 0 ? "warning" : "default"}
        />
      </div>

      {/* Quick Actions */}
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>Common tasks and shortcuts</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
            <a
              href="/sales"
              className="flex flex-col items-center gap-2 p-4 rounded-lg bg-gradient-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <ShoppingCart className="h-8 w-8" />
              <span className="font-medium">New Sale</span>
            </a>
            <a
              href="/purchases"
              className="flex flex-col items-center gap-2 p-4 rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors"
            >
              <Package className="h-8 w-8" />
              <span className="font-medium">New Purchase</span>
            </a>
            <a
              href="/inventory"
              className="flex flex-col items-center gap-2 p-4 rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors"
            >
              <Package className="h-8 w-8" />
              <span className="font-medium">Add Product</span>
            </a>
            <a
              href="/reports"
              className="flex flex-col items-center gap-2 p-4 rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors"
            >
              <TrendingUp className="h-8 w-8" />
              <span className="font-medium">View Reports</span>
            </a>

            <a
              href="/cash-flow"
              className="flex flex-col items-center gap-2 p-4 rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors border-2 border-primary"
            >
              <DollarSign className="h-8 w-8" />
              <span className="font-medium">Cash In/Out</span>
            </a>
          </div>
        </CardContent>
      </Card>

      {/* Low Stock Alerts */}
      {lowStockProducts.length > 0 && (
        <Card className="border-l-4 border-l-accent shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-accent" />
              Low Stock Alert
            </CardTitle>
            <CardDescription>
              Following items need restocking
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {lowStockProducts.map((product) => (
                <div
                  key={product.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                >
                  <div className="flex-1">
                    <p className="font-medium text-foreground">{product.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {product.carModel && `Car: ${product.carModel}`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-accent">
                      {product.shelfStock + product.storeStock} units
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Min: {product.minStockLevel}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
      
    </div>
  );
}