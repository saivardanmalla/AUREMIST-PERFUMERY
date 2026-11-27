import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  ClipboardList,
  CreditCard,
  FileText,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShieldCheck,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.tsx';
import { useStore } from '../../context/StoreContext.tsx';
import {
  fetchAdminNotifications,
  seedDemoDatabaseIfEmpty,
} from '../../services/firestoreService.ts';

const NAV_ITEMS = [
  { to: '/admin/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/orders', label: 'Orders', icon: ClipboardList },
  { to: '/admin/payments', label: 'Payment Queue', icon: CreditCard },
  { to: '/admin/products', label: 'Products', icon: Package },
  { to: '/admin/categories', label: 'Collections', icon: FolderTree },
  { to: '/admin/inventory', label: 'Inventory', icon: Boxes },
  { to: '/admin/coupons', label: 'Coupons', icon: Tag },
  { to: '/admin/shipping', label: 'Shipping Zones', icon: Truck },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/reports', label: 'Reports & CSV', icon: BarChart3 },
  { to: '/admin/settings', label: 'Store Settings', icon: Settings },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ShieldCheck },
];

export function AdminLayout() {
  const { user, isAdmin, loading, logout } = useAuth();
  const { isSeededInDb, refreshStorefront, pushToast } = useStore();
  const location = useLocation();

  const [unreadCount, setUnreadCount] = useState(0);
  const [seeding, setSeeding] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const pollNotifications = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const list = await fetchAdminNotifications();
      setUnreadCount(list.filter((n) => !n.isRead).length);
    } catch {
      // Ignore transient poll errors
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    void pollNotifications();
    const timer = window.setInterval(() => void pollNotifications(), 25000);
    return () => window.clearInterval(timer);
  }, [isAdmin, pollNotifications]);

  // Automatically initialize demonstration base catalogue into Firestore once on first owner sign-in
  useEffect(() => {
    if (!isAdmin || !user || isSeededInDb || seeding) return;
    const runSeed = async () => {
      setSeeding(true);
      try {
        const seeded = await seedDemoDatabaseIfEmpty(user.uid, user.email || 'owner');
        if (seeded) {
          await refreshStorefront();
          pushToast('Initialized demonstration catalogue & Pakistan zones in Firestore.', 'success');
        }
      } catch (err) {
        console.error('Auto-seed skipped:', err);
      } finally {
        setSeeding(false);
      }
    };
    void runSeed();
  }, [isAdmin, isSeededInDb, pushToast, refreshStorefront, seeding, user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center text-sm text-[#57514C]">
        Verifying administrator session...
      </div>
    );
  }

  if (!user || !isAdmin) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  const currentNav =
    NAV_ITEMS.find((item) => location.pathname.startsWith(item.to)) || NAV_ITEMS[0];

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#1F1D1B] text-[#E6DDD0]">
      <div className="h-16 px-5 border-b border-[#34302C] flex items-center justify-between">
        <Link to="/admin/dashboard" className="font-serif text-xl tracking-[0.14em] text-[#FFFCF7]">
          AUREMIST
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close admin navigation"
          className="lg:hidden p-1.5 text-[#D4C7B4]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Admin workspace navigation" className="flex-1 overflow-y-auto p-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isNotif = item.to === '/admin/notifications';
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between gap-3 px-3 py-2.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-[#422638] text-[#FFFCF7]'
                    : 'text-[#D4C7B4] hover:bg-[#2C2926] hover:text-[#FFFCF7]'
                }`
              }
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
              {isNotif && unreadCount > 0 && (
                <span className="font-mono text-[11px] bg-[#B39A68] text-[#1F1D1B] px-1.5 py-0.5 font-semibold tabular-nums">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#34302C] space-y-3 text-xs">
        <div className="truncate text-[#A99E92]">
          <p className="text-[#FFFCF7] font-medium truncate">{user.displayName || 'Store Owner'}</p>
          <p className="truncate">{user.email}</p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/"
            className="text-[#D4C7B4] hover:text-[#FFFCF7] underline whitespace-nowrap"
          >
            View Storefront
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 text-[#D4C7B4] hover:text-[#FFFCF7] whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F4EF] text-[#252321] flex">
      {/* Desktop Sidebar (248px) */}
      <aside className="hidden lg:block w-[248px] shrink-0 border-r border-[#E6DDD0]">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/40" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-64 max-w-full h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Operations Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-[#FFFCF7] border-b border-[#E6DDD0] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-2 border border-[#D4C7B4]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-[#57514C] truncate">
              <span>Operations</span>
              <span className="mx-2">/</span>
              <span className="font-medium text-[#252321]">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <a
              href="/api/v1/openapi.json"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4C7B4] text-xs font-medium text-[#252321] hover:bg-[#F7F3EB] whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>OpenAPI Spec</span>
            </a>
            <Link
              to="/admin/notifications"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#422638] text-[#FFFCF7] text-xs font-medium hover:bg-[#331C2B] whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">Inbox ({unreadCount})</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          <Outlet context={{ refreshNotifications: pollNotifications }} />
        </main>
      </div>
    </div>
  );
}
