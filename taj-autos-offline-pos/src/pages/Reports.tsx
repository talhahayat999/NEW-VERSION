import React, { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { DollarSign, TrendingUp, Calendar, Download, Printer, BarChart3 } from "lucide-react";
import { toast } from "react-hot-toast";
import jsPDF from 'jspdf';
import autoTable from "jspdf-autotable";

type Period = 'Daily' | 'Weekly' | 'Monthly' | 'Yearly';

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
  createdAt: string;
  updatedAt: string;
};

type ExtendedSale = {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  saleDate: string;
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
  paymentMethod: "Cash" | "Credit";
  status: "Paid" | "Pending";
  createdAt: string;
  updatedAt: string;
};

type Product = {
  id: string;
  name: string;
  purchasePrice: number;
  sellingPrice: number;
  shelfStock: number;
  storeStock: number;
  quantity: number;
};

type ReportRow = {
  billNo: string;
  date: string;
  itemName: string;
  qty: number;
  salePrice: number;
  purchasePrice: number;
  totalSale: number;
  profit: number;
};

export default function Reports() {
  const [sales, setSales] = useState<ExtendedSale[]>([]);
  const [purchases, setPurchases] = useState<PurchaseInvoice[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [period, setPeriod] = useState<Period>('Daily');
  const [filteredSales, setFilteredSales] = useState<ExtendedSale[]>([]);
  const [filteredPurchases, setFilteredPurchases] = useState<PurchaseInvoice[]>([]);
  const [totalSales, setTotalSales] = useState(0);
  const [totalPurchases, setTotalPurchases] = useState(0);
  const [grossProfit, setGrossProfit] = useState(0);
  const [totalBills, setTotalBills] = useState(0);
  const [chartData, setChartData] = useState<any[]>([]);
  const [profitData, setProfitData] = useState<any[]>([]);
  const [reportRows, setReportRows] = useState<ReportRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortColumn, setSortColumn] = useState<keyof ReportRow>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      await db.init();
      const [sls, purs, prods] = await Promise.all([
        db.getAll<ExtendedSale>("sales"),
        db.getAll<PurchaseInvoice>("purchases"),
        db.getAll<Product>("products"),
      ]);
      setSales(sls || []);
      setPurchases(purs || []);
      setProducts(prods || []);
      applyFilter(sls || [], purs || [], prods || [], startDate, endDate);
    } catch (err) {
      console.error(err);
      toast.error("Failed to load data");
    }
  };

  const applyFilter = (allSales: ExtendedSale[], allPurchases: PurchaseInvoice[], allProducts: Product[], start: string, end: string) => {
    const startD = start ? new Date(start) : new Date(0);
    const endD = end ? new Date(end) : new Date();
    endD.setHours(23, 59, 59, 999);

    const fSales = allSales.filter(s => {
      const d = new Date(s.saleDate);
      return d >= startD && d <= endD;
    });
    const fPurchases = allPurchases.filter(p => {
      const d = new Date(p.date);
      return d >= startD && d <= endD;
    });

    setFilteredSales(fSales);
    setFilteredPurchases(fPurchases);

    const productsMap = allProducts.reduce((map, p) => {
      map[p.id] = p;
      return map;
    }, {} as Record<string, Product>);

    const tSales = fSales.reduce((sum, s) => sum + s.totalAmount, 0);
    let tProfit = 0;
    const rows: ReportRow[] = [];
    fSales.forEach(s => {
      s.items.forEach(it => {
        const p = productsMap[it.productId];
        const purchasePrice = p ? p.purchasePrice : 0;
        const qty = it.shelfQty + it.storeQty;
        const profit = (it.unitPrice - purchasePrice) * qty;
        tProfit += profit;
        rows.push({
          billNo: s.invoiceNumber,
          date: s.saleDate.slice(0, 10),
          itemName: it.productName,
          qty,
          salePrice: it.unitPrice,
          purchasePrice,
          totalSale: it.totalPrice,
          profit,
        });
      });
    });

    const tPurchases = fPurchases.reduce((sum, p) => sum + p.totalAmount, 0);

    setTotalSales(tSales);
    setTotalPurchases(tPurchases);
    setGrossProfit(tProfit);
    setTotalBills(fSales.length);
    setReportRows(rows);

    updateCharts(fSales, fPurchases, productsMap, startD, endD);
  };

  const updateCharts = (fSales: ExtendedSale[], fPurchases: PurchaseInvoice[], productsMap: Record<string, Product>, startD: Date, endD: Date) => {
    const groups: Record<string, { sales: number; purchases: number; profit: number }> = {};

    const getGroupKey = (date: Date): string => {
      const year = date.getFullYear();
      const month = date.getMonth() + 1;
      const day = date.getDate();
      if (period === 'Daily') {
        return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
      } else if (period === 'Weekly') {
        const first = new Date(date);
        first.setDate(first.getDate() - first.getDay());
        return `${year}-W${Math.ceil((date.getDate() - first.getDay()) / 7 + 1)}`;
      } else if (period === 'Monthly') {
        return `${year}-${month.toString().padStart(2, '0')}`;
      } else {
        return `${year}`;
      }
    };

    fSales.forEach(s => {
      const d = new Date(s.saleDate);
      if (d < startD || d > endD) return;
      const key = getGroupKey(d);
      if (!groups[key]) groups[key] = { sales: 0, purchases: 0, profit: 0 };
      groups[key].sales += s.totalAmount;
      s.items.forEach(it => {
        const p = productsMap[it.productId];
        if (p) {
          groups[key].profit += ((it.unitPrice - p.purchasePrice) * (it.shelfQty + it.storeQty));
        }
      });
    });

    fPurchases.forEach(p => {
      const d = new Date(p.date);
      if (d < startD || d > endD) return;
      const key = getGroupKey(d);
      if (!groups[key]) groups[key] = { sales: 0, purchases: 0, profit: 0 };
      groups[key].purchases += p.totalAmount;
    });

    const sortedKeys = Object.keys(groups).sort();
    const cData = sortedKeys.map(key => ({ name: key, sales: groups[key].sales, purchases: groups[key].purchases }));
    const pData = sortedKeys.map(key => ({ name: key, profit: groups[key].profit }));

    setChartData(cData);
    setProfitData(pData);
  };

  useEffect(() => {
    if (sales.length && purchases.length && products.length) {
      applyFilter(sales, purchases, products, startDate, endDate);
    }
  }, [period]);

  const handleFilter = () => {
    applyFilter(sales, purchases, products, startDate, endDate);
  };

  const handleReset = () => {
    setStartDate('');
    setEndDate('');
    setPeriod('Daily');
    applyFilter(sales, purchases, products, '', '');
  };

  const filteredRows = reportRows
    .filter(row => row.itemName.toLowerCase().includes(searchQuery.toLowerCase()) || row.billNo.includes(searchQuery))
    .sort((a, b) => {
      if (sortDir === 'asc') {
        return a[sortColumn] > b[sortColumn] ? 1 : -1;
      } else {
        return a[sortColumn] < b[sortColumn] ? 1 : -1;
      }
    });

  const toggleSort = (col: keyof ReportRow) => {
    if (sortColumn === col) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(col);
      setSortDir('asc');
    }
  };

  const exportCSV = () => {
    const headers = 'Bill #,Date,Item Name,Qty,Sale Price,Purchase Price,Total Sale,Profit\n';
    const data = filteredRows.map(row => `${row.billNo},${row.date},${row.itemName},${row.qty},${row.salePrice},${row.purchasePrice},${row.totalSale},${row.profit}`).join('\n');
    const blob = new Blob([headers + data], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

 const exportPDF = () => {
  const doc = new jsPDF();
  doc.text("Report", 20, 10);

  autoTable(doc, {
    head: [
      [
        "Bill #",
        "Date",
        "Item Name",
        "Qty",
        "Sale Price",
        "Purchase Price",
        "Total Sale",
        "Profit",
      ],
    ],
    body: filteredRows.map((row) => [
      row.billNo,
      row.date,
      row.itemName,
      row.qty,
      row.salePrice,
      row.purchasePrice,
      row.totalSale,
      row.profit,
    ]),
    startY: 20,
  });

  doc.save("report.pdf");
};


  const printReport = () => {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write('<html><head><title>Report</title></head><body>');
      printWindow.document.write('<h1>Report</h1>');
      printWindow.document.write('<table border="1"><thead><tr><th>Bill #</th><th>Date</th><th>Item Name</th><th>Qty</th><th>Sale Price</th><th>Purchase Price</th><th>Total Sale</th><th>Profit</th></tr></thead><tbody>');
      filteredRows.forEach(row => {
        printWindow.document.write(`<tr><td>${row.billNo}</td><td>${row.date}</td><td>${row.itemName}</td><td>${row.qty}</td><td>${row.salePrice}</td><td>${row.purchasePrice}</td><td>${row.totalSale}</td><td>${row.profit}</td></tr>`);
      });
      printWindow.document.write('</tbody></table></body></html>');
      printWindow.document.close();
      printWindow.print();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-foreground">Reports & Analytics</h2>
        <p className="text-muted-foreground">Sales, purchase, and profit analysis</p>
      </div>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Filters</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-4">
          <div>
            <Label>Start Date</Label>
            <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
          </div>
          <div>
            <Label>End Date</Label>
            <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
          </div>
          <div>
            <Label>Period</Label>
            <Select value={period} onValueChange={(v: Period) => setPeriod(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Daily">Daily</SelectItem>
                <SelectItem value="Weekly">Weekly</SelectItem>
                <SelectItem value="Monthly">Monthly</SelectItem>
                <SelectItem value="Yearly">Yearly</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Button onClick={handleFilter}>Filter</Button>
            <Button variant="outline" onClick={handleReset}>Reset</Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="shadow-card hover:shadow-elevated transition-shadow">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-success/10">
                <DollarSign className="h-5 w-5 text-success" />
              </div>
              <CardTitle className="text-lg">Total Sales</CardTitle>
            </div>
            <CardDescription>Total revenue from sales</CardDescription>
          </CardHeader>
          <CardContent>
            <h3 className="text-2xl font-bold">Rs. {totalSales.toLocaleString()}</h3>
          </CardContent>
        </Card>

        <Card className="shadow-card hover:shadow-elevated transition-shadow">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-primary/10">
                <BarChart3 className="h-5 w-5 text-primary" />
              </div>
              <CardTitle className="text-lg">Total Purchases</CardTitle>
            </div>
            <CardDescription>Total cost of purchases</CardDescription>
          </CardHeader>
          <CardContent>
            <h3 className="text-2xl font-bold">Rs. {totalPurchases.toLocaleString()}</h3>
          </CardContent>
        </Card>

        <Card className="shadow-card hover:shadow-elevated transition-shadow">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-accent/10">
                <TrendingUp className="h-5 w-5 text-accent" />
              </div>
              <CardTitle className="text-lg">Gross Profit</CardTitle>
            </div>
            <CardDescription>Sales minus cost of goods</CardDescription>
          </CardHeader>
          <CardContent>
            <h3 className="text-2xl font-bold">Rs. {grossProfit.toLocaleString()}</h3>
          </CardContent>
        </Card>

        <Card className="shadow-card hover:shadow-elevated transition-shadow">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-info/10">
                <Calendar className="h-5 w-5 text-info" />
              </div>
              <CardTitle className="text-lg">Total Bills</CardTitle>
            </div>
            <CardDescription>Number of sales invoices</CardDescription>
          </CardHeader>
          <CardContent>
            <h3 className="text-2xl font-bold">{totalBills}</h3>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>Sales vs Purchases</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="sales" fill="#82ca9d" />
                <Bar dataKey="purchases" fill="#8884d8" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>Profit Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={profitData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="profit" stroke="#82ca9d" />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle>Detailed Report</CardTitle>
          <div className="flex items-center gap-2">
            <Label>Search</Label>
            <Input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
          </div>
        </CardHeader>
        <CardContent>
          {filteredRows.length ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="cursor-pointer" onClick={() => toggleSort('billNo')}>Bill #</TableHead>
                    <TableHead className="cursor-pointer" onClick={() => toggleSort('date')}>Date</TableHead>
                    <TableHead className="cursor-pointer" onClick={() => toggleSort('itemName')}>Item Name</TableHead>
                    <TableHead className="cursor-pointer" onClick={() => toggleSort('qty')}>Qty</TableHead>
                    <TableHead className="cursor-pointer" onClick={() => toggleSort('salePrice')}>Sale Price</TableHead>
                    <TableHead className="cursor-pointer" onClick={() => toggleSort('purchasePrice')}>Purchase Price</TableHead>
                    <TableHead className="cursor-pointer" onClick={() => toggleSort('totalSale')}>Total Sale</TableHead>
                    <TableHead className="cursor-pointer" onClick={() => toggleSort('profit')}>Profit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.map((row, idx) => (
                    <TableRow key={idx}>
                      <TableCell>{row.billNo}</TableCell>
                      <TableCell>{row.date}</TableCell>
                      <TableCell>{row.itemName}</TableCell>
                      <TableCell>{row.qty}</TableCell>
                      <TableCell>Rs {row.salePrice.toLocaleString()}</TableCell>
                      <TableCell>Rs {row.purchasePrice.toLocaleString()}</TableCell>
                      <TableCell>Rs {row.totalSale.toLocaleString()}</TableCell>
                      <TableCell>Rs {row.profit.toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="text-center text-muted-foreground">No transactions available for this period.</p>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button onClick={exportCSV}><Download className="mr-2 h-4 w-4" /> Export CSV</Button>
        <Button onClick={exportPDF}><Download className="mr-2 h-4 w-4" /> Export PDF</Button>
        <Button onClick={printReport}><Printer className="mr-2 h-4 w-4" /> Print Report</Button>
      </div>
    </div>
  );
}