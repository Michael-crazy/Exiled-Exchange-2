// PoE2 assistant M08: the Tencent rates the main process fetched from
// poecurrency.top (main/src/TencentRates.ts); null until it sent them.

import { shallowRef } from "vue";
import type { TencentAutoRates } from "@ipc/types";
import { Host } from "@/web/background/IPC";

export const tencentAutoRates = shallowRef<TencentAutoRates | null>(null);

export function initTencentRates() {
  Host.onEvent("MAIN->CLIENT::tencent-rates", (rates) => {
    tencentAutoRates.value = rates;
  });
}
