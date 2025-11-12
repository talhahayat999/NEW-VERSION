import { NavLink } from "react-router-dom";
import { LayoutDashboard, Package, ShoppingCart, FileText, Users, BarChart3, Database, Store, DollarSign,} from "lucide-react";
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarHeader,} from "@/components/ui/sidebar";
import logo from "../../public/taj.png"
const menuItems = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard },
  { title: "Sales", url: "/sales", icon: ShoppingCart },
  { title: "Purchase Invoices", url: "/purchases", icon: FileText },
  { title: "Vendors", url: "/vendors", icon: Users },
  { title: "Costumers", url: "/costumers", icon: Users },
  { title: "Inventory", url: "/inventory", icon: Package },
  { title: "Reports", url: "/reports", icon: BarChart3 },
  { title: "Backup/Restore", url: "/backup", icon: Database },
  { title: "ACCOUNTS", url: "/cash-flow", icon: DollarSign },
];

export function AppSidebar() {
  return (
    <Sidebar className="border-r border-sidebar-border">
      <SidebarHeader className="border-b border-sidebar-border p-4">
        <div className="flex items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sidebar-accent">
            {/* <Store className="h-6 w-6 text-sidebar-accent-foreground" /> */}
            <img src={logo} alt="TAJ AUTO" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-sidebar-foreground">Taj Autos</h2>
            <p className="text-xs text-sidebar-foreground/70">Ruby Plaza, Saddar</p>
          </div>
        </div>
      </SidebarHeader>
      
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/70">Main Menu</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.url}
                      end
                      className={({ isActive }) =>
                        isActive
                          ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                          : "text-sidebar-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground"
                      }
                    >
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
