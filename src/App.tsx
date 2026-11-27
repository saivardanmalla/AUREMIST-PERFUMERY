import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { StorefrontLayout } from './components/StorefrontLayout.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { StoreProvider } from './context/StoreContext.tsx';
import { CartPage } from './pages/CartPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { CollectionPage } from './pages/CollectionPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import {
  AboutPage,
  ContactPage,
  FaqPage,
  PrivacyPolicyPage,
  ReturnsRefundsPage,
  ShippingDeliveryPage,
  TermsConditionsPage,
} from './pages/InfoPages.tsx';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { ShopPage } from './pages/ShopPage.tsx';
import { TrackOrderPage } from './pages/TrackOrderPage.tsx';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage.tsx';
import { AdminLayout } from './pages/admin/AdminLayout.tsx';
import { AdminLoginPage } from './pages/admin/AdminLoginPage.tsx';
import {
  AdminAuditLogsPage,
  AdminCategoriesPage,
  AdminCouponsPage,
  AdminInventoryPage,
  AdminNotificationsPage,
  AdminPaymentsPage,
  AdminReportsPage,
  AdminSettingsPage,
  AdminShippingPage,
} from './pages/admin/AdminOperationsPages.tsx';
import { AdminOrderDetailPage } from './pages/admin/AdminOrderDetailPage.tsx';
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage.tsx';
import { AdminProductFormPage, AdminProductsListPage } from './pages/admin/AdminProductsPages.tsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function StorefrontRoute({ children }: { children: React.ReactNode }) {
  return <StorefrontLayout>{children}</StorefrontLayout>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StoreProvider>
          <BrowserRouter>
            <ScrollToTop />
            <Routes>
              {/* Public Storefront Routes */}
              <Route path="/" element={<StorefrontRoute><HomePage /></StorefrontRoute>} />
              <Route path="/shop" element={<StorefrontRoute><ShopPage /></StorefrontRoute>} />
              <Route
                path="/collections/:slug"
                element={<StorefrontRoute><CollectionPage /></StorefrontRoute>}
              />
              <Route
                path="/products/:slug"
                element={<StorefrontRoute><ProductDetailPage /></StorefrontRoute>}
              />
              <Route path="/cart" element={<StorefrontRoute><CartPage /></StorefrontRoute>} />
              <Route
                path="/checkout"
                element={<StorefrontRoute><CheckoutPage /></StorefrontRoute>}
              />
              <Route
                path="/order-confirmation"
                element={<StorefrontRoute><OrderConfirmationPage /></StorefrontRoute>}
              />
              <Route
                path="/track-order"
                element={<StorefrontRoute><TrackOrderPage /></StorefrontRoute>}
              />
              <Route path="/about" element={<StorefrontRoute><AboutPage /></StorefrontRoute>} />
              <Route path="/contact" element={<StorefrontRoute><ContactPage /></StorefrontRoute>} />
              <Route path="/faq" element={<StorefrontRoute><FaqPage /></StorefrontRoute>} />
              <Route
                path="/shipping-delivery"
                element={<StorefrontRoute><ShippingDeliveryPage /></StorefrontRoute>}
              />
              <Route
                path="/returns-refunds"
                element={<StorefrontRoute><ReturnsRefundsPage /></StorefrontRoute>}
              />
              <Route
                path="/privacy-policy"
                element={<StorefrontRoute><PrivacyPolicyPage /></StorefrontRoute>}
              />
              <Route
                path="/terms-and-conditions"
                element={<StorefrontRoute><TermsConditionsPage /></StorefrontRoute>}
              />

              {/* Admin Login & Protected Owner Workspace */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<AdminDashboardPage />} />
                <Route path="orders" element={<AdminOrdersPage />} />
                <Route path="orders/:id" element={<AdminOrderDetailPage />} />
                <Route path="products" element={<AdminProductsListPage />} />
                <Route path="products/new" element={<AdminProductFormPage />} />
                <Route path="products/:id/edit" element={<AdminProductFormPage />} />
                <Route path="categories" element={<AdminCategoriesPage />} />
                <Route path="inventory" element={<AdminInventoryPage />} />
                <Route path="payments" element={<AdminPaymentsPage />} />
                <Route path="coupons" element={<AdminCouponsPage />} />
                <Route path="shipping" element={<AdminShippingPage />} />
                <Route path="notifications" element={<AdminNotificationsPage />} />
                <Route path="reports" element={<AdminReportsPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
                <Route path="audit-logs" element={<AdminAuditLogsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </StoreProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
