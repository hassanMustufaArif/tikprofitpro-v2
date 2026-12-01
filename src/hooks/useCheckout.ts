import { useState } from "react";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { track } from "@/lib/track";

export function useCheckout() {
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const checkout = async (plan: string = "pro") => {
    track("upgrade_click", { plan, from: "checkout_button" });
    setLoading(true);
    try {
      await api.createCheckout(plan);
    } catch (err: any) {
      toast({
        title: "Checkout failed",
        description: err?.message || "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return { checkout, loading };
}
