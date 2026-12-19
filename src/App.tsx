import { lazy, Suspense, useState, type ReactNode } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Routes, Route } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { AuthProvider } from "@/contexts/AuthContext";
import RouteSEO from "@/components/RouteSEO";
import ProtectedRoute from "@/components/ProtectedRoute";
import { usePageTracking } from "@/lib/track";

// Route-level code splitting: each page (and the app shell) is its own chunk, so landing visitors
// don't download the dashboard, products or admin pages.
const Layout = lazy(() => import("@/components/Layout"));
const AdminReview = lazy(() => import("./pages/AdminReview"));
const AdminUpload = lazy(() => import("./pages/AdminUpload"));
const AdminJourney = lazy(() => import("./pages/AdminJourney"));
const Landing = lazy(() => import("./pages/Landing"));
const Index = lazy(() => import("./pages/Index"));
const Products = lazy(() => import("./pages/Products"));
const Suppliers = lazy(() => import("./pages/Suppliers"));
const ProfitCalculator = lazy(() => import("./pages/ProfitCalculator"));
const Tutorials = lazy(() => import("./pages/Tutorials"));
const Demo = lazy(() => import("./pages/Demo"));
const Pricing = lazy(() => import("./pages/Pricing"));
const SettingsPage = lazy(() => import("./pages/Settings"));
const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Terms = lazy(() => import("./pages/Terms"));
const Refund = lazy(() => import("./pages/Refund"));
const NotFound = lazy(() => import("./pages/NotFound"));
const ToolsHub = lazy(() => import("./pages/tools/ToolsHub"));
const ProfitCalculatorTool = lazy(() => import("./pages/tools/ProfitCalculatorTool"));
const AffiliateCommissionTool = lazy(() => import("./pages/tools/AffiliateCommissionTool"));
const MoneyCalculatorTool = lazy(() => import("./pages/tools/MoneyCalculatorTool"));
const EngagementRateTool = lazy(() => import("./pages/tools/EngagementRateTool"));
const EmbedProfitCalculator = lazy(() => import("./pages/embed/EmbedProfitCalculator"));
const BlogIndex = lazy(() => import("./pages/blog/BlogIndex"));
const BlogPost = lazy(() => import("./pages/blog/BlogPost"));
const BenchmarkReport = lazy(() => import("./pages/reports/BenchmarkReport"));
const Trending = lazy(() => import("./pages/Trending"));

// Lists are cached for a minute and not re-fetched on every tab focus (/creators is slow when cold).
const newQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false } } });

// Runs inside the router: tracks page views (the API reads who is signed in from the token).
const Tracker = () => {
  usePageTracking();
  return null;
};

const PageFallback = () => (
  <div className="min-h-[50vh] flex items-center justify-center" aria-busy="true">
    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
  </div>
);

/**
 * The whole app below the router. main.tsx wraps it in BrowserRouter; the build-time prerender
 * (src/entry-server.tsx) wraps it in StaticRouter, so both render the same tree.
 */
const App = () => {
  const [queryClient] = useState(newQueryClient);
  return (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
        <AuthProvider>
          <RouteSEO />
          <Tracker />
          <Suspense fallback={<PageFallback />}>
            <Routes>
              {/* Public pages */}
              <Route path="/" element={<Landing />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/suppliers" element={<Suppliers />} />
              <Route path="/calculator" element={<ProfitCalculator />} />
              <Route path="/tutorials" element={<Tutorials />} />
              <Route path="/demo" element={<Demo />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/forgot" element={<ForgotPassword />} />
              <Route path="/reset" element={<ResetPassword />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/refund" element={<Refund />} />

              {/* Free tools (no login), category calculators and the iframe embed */}
              <Route path="/tools" element={<ToolsHub />} />
              <Route path="/tools/tiktok-shop-profit-calculator" element={<ProfitCalculatorTool />} />
              <Route path="/tools/tiktok-shop-profit-calculator/:category" element={<ProfitCalculatorTool />} />
              <Route path="/tools/tiktok-affiliate-commission-calculator" element={<AffiliateCommissionTool />} />
              <Route path="/tools/tiktok-money-calculator" element={<MoneyCalculatorTool />} />
              <Route path="/tools/tiktok-engagement-rate-calculator" element={<EngagementRateTool />} />
              <Route path="/embed/profit-calculator" element={<EmbedProfitCalculator />} />

              {/* Blog on the main domain (canonical); posts come from GET /blog/posts on the API */}
              <Route path="/blog" element={<BlogIndex />} />
              <Route path="/blog/:slug" element={<BlogPost />} />
              <Route path="/reports/tiktok-shop-profit-benchmarks" element={<BenchmarkReport />} />
              <Route path="/trending" element={<Trending />} />

              {/* Dashboard pages - protected + WITH sidebar */}
              <Route path="/dashboard" element={<ProtectedRoute><AppPage><Index /></AppPage></ProtectedRoute>} />
              {/* Products stays public on purpose: signed-out visitors browse the free top 10 (backend-gated) with Log in / Sign up in the sidebar. */}
              <Route path="/products" element={<AppPage><Products /></AppPage>} />
              <Route path="/settings" element={<ProtectedRoute><AppPage><SettingsPage /></AppPage></ProtectedRoute>} />
              <Route path="/admin/review" element={<ProtectedRoute><AppPage><AdminReview /></AppPage></ProtectedRoute>} />
              <Route path="/admin/upload" element={<ProtectedRoute><AppPage><AdminUpload /></AppPage></ProtectedRoute>} />
              <Route path="/admin/journey" element={<ProtectedRoute><AppPage><AdminJourney /></AppPage></ProtectedRoute>} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
  );
};

// The sidebar shell renders while the page chunk loads, so navigating between app pages doesn't blank the screen.
function AppPage({ children }: { children: ReactNode }) {
  return (
    <Layout>
      <Suspense fallback={<PageFallback />}>{children}</Suspense>
    </Layout>
  );
}

export default App;
