import { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import Layout from "@/components/Layout";
import Seo from "@/components/Seo";
import ProtectedRoute from "@/components/ProtectedRoute";
import { supabase } from "@/lib/supabase"; // copy the exact supabase import line from api.ts
import { usePageTracking, setTrackUser } from "@/lib/track";
import AdminReview from "./pages/AdminReview";
import AdminUpload from "./pages/AdminUpload";
import AdminJourney from "./pages/AdminJourney";
import Landing from "./pages/Landing";
import Index from "./pages/Index";
import Products from "./pages/Products";
import Suppliers from "./pages/Suppliers";
import ProfitCalculator from "./pages/ProfitCalculator";
import Tutorials from "./pages/Tutorials";
import Demo from "./pages/Demo";

import Pricing from "./pages/Pricing";

import SettingsPage from "./pages/Settings";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Terms from "./pages/Terms";
import Refund from "./pages/Refund";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

// Runs inside BrowserRouter: tracks page views and tells the tracker who is signed in.
const Tracker = () => {
  usePageTracking();
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setTrackUser(data.session?.user?.email ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setTrackUser(session?.user?.email ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);
  return null;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Seo />
          <Tracker />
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

            {/* Dashboard pages - protected + WITH sidebar */}
            <Route path="/dashboard" element={<ProtectedRoute><Layout><Index /></Layout></ProtectedRoute>} />
            {/* Products stays public on purpose: signed-out visitors browse the free top 10 (backend-gated) with Log in / Sign up in the sidebar. */}
            <Route path="/products" element={<Layout><Products /></Layout>} />
            <Route path="/settings" element={<ProtectedRoute><Layout><SettingsPage /></Layout></ProtectedRoute>} />
            <Route path="/admin/review" element={<ProtectedRoute><Layout><AdminReview /></Layout></ProtectedRoute>} />
            <Route path="/admin/upload" element={<ProtectedRoute><Layout><AdminUpload /></Layout></ProtectedRoute>} />
            <Route path="/admin/journey" element={<ProtectedRoute><Layout><AdminJourney /></Layout></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
