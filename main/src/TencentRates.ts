import { app, net } from "electron";
import fs from "fs";
import path from "path";
import type { ServerEvents } from "./server";
import type { Logger } from "./RemoteLogger";
import type { TencentAutoRates } from "../../ipc/types";
import { TRADE_CURRENCIES } from "../../renderer/src/web/assistant/trade-currency";
import { PROTOCOL, fetchDue, refreshRates } from "../../ipc/tencent-rates";

// PoE2 assistant M08: Tencent exchange rates from poecurrency.top, fetched
// here once for the overlay, the trade window (through the overlay's
// web-preview parameters) and PoB's Trader (reads apt-data/tencent-rates.json).
// Only while the server is Tencent; at most once an hour; the file keeps the
// last good rates across restarts. Rules: ipc/tencent-rates.ts.

const CHECK_MS = 5 * 60_000;

export class TencentRates {
  private file = path.join(
    app.getPath("userData"),
    "apt-data",
    "tencent-rates.json",
  );

  private rates: TencentAutoRates | null = this.read();
  private realm: string | null = null;
  private league: string | null = null;
  private busy = false;

  constructor(
    private server: ServerEvents,
    private logger: Logger,
  ) {
    server.onEventAnyClient("CLIENT->MAIN::update-host-config", (cfg) => {
      this.realm = cfg.realm;
      this.league = cfg.leagueId || null;
      // The renderer sends its host config when it starts: send it the rates.
      this.send();
      this.check();
    });
    setInterval(() => {
      this.check();
    }, CHECK_MS);
  }

  private read(): TencentAutoRates | null {
    try {
      const data = JSON.parse(fs.readFileSync(this.file, "utf8"));
      return data?.protocol === PROTOCOL ? (data as TencentAutoRates) : null;
    } catch {
      return null;
    }
  }

  private write(rates: TencentAutoRates) {
    this.rates = rates;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(rates, null, 1));
      fs.renameSync(tmp, this.file);
    } catch (err) {
      this.logger.write(
        `warn [TencentRates] cannot save: ${(err as Error).message}`,
      );
    }
    this.send();
  }

  private send() {
    if (!this.rates) return;
    this.server.sendEventTo("broadcast", {
      name: "MAIN->CLIENT::tencent-rates",
      payload: this.rates,
    });
  }

  private check() {
    if (this.busy || this.realm !== "pc-tencent") return;
    if (!fetchDue(this.rates, this.league, Date.now())) return;
    this.busy = true;
    refreshRates(this.rates, this.league, {
      getJson,
      sleep: async (ms) => {
        await new Promise((resolve) => setTimeout(resolve, ms));
      },
      currencies: TRADE_CURRENCIES,
      nowMs: Date.now,
    })
      .then((rates) => {
        this.write(rates);
        this.logger.write(
          rates.error
            ? `warn [TencentRates] ${rates.error}`
            : `info [TencentRates] season ${rates.season}: 1 divine = ${Math.round(1 / rates.divines.exalted)} exalted`,
        );
      })
      .finally(() => {
        this.busy = false;
      });
  }
}

async function getJson(url: string, timeoutMs: number): Promise<unknown> {
  const response = await net.fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  return await response.json();
}
