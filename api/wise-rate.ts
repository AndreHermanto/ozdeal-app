interface ServerlessRequest {
  method?: string;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

async function fetchWiseAudIdrRate(): Promise<number> {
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
  } catch {
    // Fall through to Wise quotes endpoint
  }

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

export default async function handler(_req: ServerlessRequest, res: ServerlessResponse) {
  try {
    const rate = await fetchWiseAudIdrRate();
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.status(200).json({
      source: "AUD",
      target: "IDR",
      rate,
      provider: "wise",
      timestamp: Date.now(),
    });
  } catch {
    res.status(502).json({
      error: "Failed to fetch live exchange rate from Wise API",
    });
  }
}
