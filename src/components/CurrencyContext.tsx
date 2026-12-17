import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";

interface CurrencyContextType {
  exchangeRate: number | null;
  isLoading: boolean;
  isLive: boolean;
  error: string | null;
  lastUpdated: string | null;
  refreshRate: () => Promise<void>;
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

const RATE_UNAVAILABLE_ERROR = "Kurs JasTip OzDeal saat ini tidak tersedia. Coba lagi nanti.";

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [exchangeRate, setExchangeRate] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLive, setIsLive] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const applyRate = useCallback((rawRate: number) => {
    const rate = Math.round(rawRate * 100) / 100;
    console.log(`Kurs AUD saat ini: ${Math.round(rate)}`);
    setExchangeRate(rate);
    setIsLive(true);
    setError(null);
    const nowStr = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    setLastUpdated(nowStr);
    setIsLoading(false);
  }, []);

  const fetchRate = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    // Attempt 1: Wise API via backend proxy (/api/wise-rate)
    try {
      const response = await fetch("/api/wise-rate");
      if (!response.ok) throw new Error("Wise API proxy failed");
      const data = await response.json();
      if (typeof data.rate === "number" && data.rate > 0) {
        applyRate(data.rate);
        return;
      }
    } catch (e) {
      console.warn("Wise API failed, trying backup exchange rate API...", e);
    }

    // Attempt 2: open.er-api.com (backup)
    try {
      const response = await fetch("https://open.er-api.com/v6/latest/AUD");
      if (!response.ok) throw new Error("Primary backup API failed");
      const data = await response.json();
      if (data.result === "success" && data.rates && typeof data.rates.IDR === "number") {
        applyRate(data.rates.IDR);
        return;
      }
    } catch (e) {
      console.warn("Backup exchange rate API failed, trying next backup...", e);
    }

    // Attempt 3: backup exchangerate-api.com
    try {
      const response = await fetch("https://api.exchangerate-api.com/v4/latest/AUD");
      if (!response.ok) throw new Error("Backup API failed");
      const data = await response.json();
      if (data.rates && typeof data.rates.IDR === "number") {
        applyRate(data.rates.IDR);
        return;
      }
    } catch (e) {
      console.error("Backup exchange rate API failed as well", e);
    }

    // Attempt 4: jsdelivr fawazahmed0 currency-api
    try {
      const response = await fetch("https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/aud.json");
      if (!response.ok) throw new Error("Tertiary API failed");
      const data = await response.json();
      if (data.aud && typeof data.aud.idr === "number") {
        applyRate(data.aud.idr);
        return;
      }
    } catch (e) {
      console.error("Tertiary exchange rate API failed as well", e);
    }

    // No default fallback — display error state
    setExchangeRate(null);
    setIsLive(false);
    setLastUpdated(null);
    setError(RATE_UNAVAILABLE_ERROR);
    setIsLoading(false);
  }, [applyRate]);

  useEffect(() => {
    fetchRate();
  }, [fetchRate]);

  return (
    <CurrencyContext.Provider
      value={{
        exchangeRate,
        isLoading,
        isLive,
        error,
        lastUpdated,
        refreshRate: fetchRate,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const context = useContext(CurrencyContext);
  if (context === undefined) {
    throw new Error("useCurrency must be used within a CurrencyProvider");
  }
  return context;
}
