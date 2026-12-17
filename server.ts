import "dotenv/config";
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

const PORT = Number(process.env.PORT) || 3000;

async function fetchWiseAudIdrRate(): Promise<number> {
  // Primary Wise public live rates endpoint
  try {
    const response = await fetch("https://wise.com/rates/live?source=AUD&target=IDR", {
      headers: {
        Accept: "application/json",
        "User-Agent": "OzDeal-Web/1.0",
      },
    });
    if (response.ok) {
      const data = (await response.json()) as { value?: number };
      if (typeof data.value === "number" && Number.isFinite(data.value) && data.value > 0) {
        return data.value;
      }
    }
  } catch (err) {
    console.warn("Wise live rates endpoint failed, trying Wise quotes endpoint...", err);
  }

  // Secondary Wise unauthenticated quotes endpoint
  const quoteResponse = await fetch("https://api.wise.com/v3/quotes/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "OzDeal-Web/1.0",
    },
    body: JSON.stringify({
      sourceCurrency: "AUD",
      targetCurrency: "IDR",
      sourceAmount: 100,
    }),
  });

  if (!quoteResponse.ok) {
    throw new Error(`Wise quotes API failed with status ${quoteResponse.status}`);
  }

  const quoteData = (await quoteResponse.json()) as { rate?: number };
  if (typeof quoteData.rate === "number" && Number.isFinite(quoteData.rate) && quoteData.rate > 0) {
    return quoteData.rate;
  }

  throw new Error("Invalid rate payload received from Wise API");
}

async function startServer() {
  const app = express();

  app.get("/api/wise-rate", async (_req, res) => {
    try {
      const rate = await fetchWiseAudIdrRate();
      res.setHeader("Cache-Control", "no-store, max-age=0");
      res.json({
        source: "AUD",
        target: "IDR",
        rate,
        provider: "wise",
        timestamp: Date.now(),
      });
    } catch (error) {
      console.error("Failed to fetch rate from Wise API:", error);
      res.status(502).json({
        error: "Failed to fetch live exchange rate from Wise API",
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
