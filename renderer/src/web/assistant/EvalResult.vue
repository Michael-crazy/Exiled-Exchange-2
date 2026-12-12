<template>
  <div class="flex flex-col gap-y-2">
    <div>
      <div class="flex items-start gap-2">
        <div class="flex-1 text-base leading-tight" :class="nameClass">
          {{ result.item.name || result.item.base_name }}
        </div>
        <div
          v-if="result.item.price"
          class="shrink-0 whitespace-nowrap rounded bg-gray-900 px-2 text-yellow-300"
        >
          {{ priceText(result.item.price) }}
        </div>
      </div>
      <div
        v-if="
          result.item.base_name && result.item.base_name !== result.item.name
        "
        class="text-gray-400"
      >
        {{ result.item.base_name }}
      </div>
      <div class="mt-1 text-xs text-gray-500">
        BD {{ result.build?.name || "未命名" }} · 主技能
        {{ result.skill.main_skill_name || "未设置" }} ·
        <template v-if="result.skill.dps_source === 'minion'"
          >DPS 来自召唤物{{
            result.skill.minion_skill_name
              ? `（${result.skill.minion_skill_name}）`
              : ""
          }}</template
        >
        <template v-else>DPS 来自角色</template>
        <span v-if="result.build?.unsaved" class="text-yellow-500">
          · 含未保存的修改</span
        >
      </div>
      <div
        v-if="(result.build?.corrected_lines ?? 0) > 0"
        class="text-xs text-gray-500"
      >
        已自动纠正 BD 中 {{ result.build!.corrected_lines }} 行抗性写法
      </div>
      <PriceInput
        v-if="takesTypedPrice(entry)"
        :key="entry.key"
        class="mt-1"
        :amount-text="entry.amountText"
        :currency="entry.currency"
        :realm="realm"
        :autofocus="!entry.amountText"
        @update:amount-text="emit('update:amountText', $event)"
        @update:currency="emit('update:currency', $event)"
      />
    </div>

    <div v-if="unrecognized.length" class="text-yellow-400">
      <button class="text-left" @click="showUnrecognized = !showUnrecognized">
        <i
          class="fas fa-fw"
          :class="showUnrecognized ? 'fa-caret-down' : 'fa-caret-right'"
        />
        有 {{ unrecognized.length }} 行词缀未识别，结果可能不完整
      </button>
      <ul v-if="showUnrecognized" class="mt-1 pl-5 text-xs text-gray-400">
        <li v-for="line of unrecognized" :key="line.line">
          {{ line.text }}
        </li>
      </ul>
    </div>

    <div v-if="!slot" class="text-gray-400">
      这件装备不能装到当前 BD 的任何槽位。
    </div>
    <template v-else>
      <div class="rounded bg-gray-900 px-2 py-1" :class="trendClass(slotTrend)">
        {{ slot.summary }}
      </div>

      <div
        v-if="showsValue(entry)"
        class="text-gray-400"
        data-testid="value-line"
      >
        性价比（每 1 {{ currencyName(base)
        }}<template v-if="slotTabs">，{{ slot.label }}</template
        >）：
        <span v-if="value.noGain" class="text-gray-500">无提升</span>
        <template v-else-if="value.value">
          <span v-if="value.value.cheap" class="text-yellow-500"
            >价格极低（不足 {{ MIN_PRICE_DIVINES }} 神圣石），只看提升：</span
          >
          <template v-if="value.value.hasDps">
            DPS
            <span :class="gainClass(value.value.dpsPercent)">{{
              gainText(value.value.dpsPercent, "%")
            }}</span>
            ·
          </template>
          有效生命
          <span :class="gainClass(value.value.ehp)">{{
            gainText(value.value.ehp)
          }}</span>
        </template>
        <span
          v-else-if="value.inBase && !value.inBase.ok"
          class="text-yellow-500"
        >
          {{ missingRate }}
        </span>
        <span v-else class="text-gray-500">{{
          entry.fromNote ? "价格为 0" : "输入价格后显示"
        }}</span>
        <div
          v-if="value.value && value.price && value.price.currency !== base"
          class="text-xs text-gray-500"
        >
          {{ amountLabel(value.price.amount) }}
          {{ currencyName(value.price.currency) }} 约合
          {{ amountLabel(value.inBase!.ok ? value.inBase!.value : 0) }}
          {{ currencyName(base) }}
          <template v-if="rateNote">（{{ rateNote }}）</template>
        </div>
      </div>

      <div v-if="slotTabs" class="flex flex-wrap gap-1">
        <button
          v-for="s of result.slots"
          :key="s.slot"
          class="rounded px-2"
          :class="
            s.slot === slot.slot
              ? 'bg-gray-600 text-gray-100'
              : 'bg-gray-900 text-gray-400 hover:text-gray-200'
          "
          @click="emit('update:slot', s.slot)"
        >
          {{ s.label }}
          <span :class="trendClass(dpsTrendOf(s))">{{ dpsBrief(s) }}</span>
        </button>
      </div>

      <div class="text-gray-400">
        <template v-if="slot.replaced"
          >替换{{ slot.label }}：<span class="text-gray-200">{{
            slot.replaced
          }}</span></template
        >
        <template v-else>{{ slot.label }}当前为空</template>
        <div v-for="d of slot.displaced" :key="d.slot" class="text-red-400">
          会挤掉{{ d.label }}：{{ d.name }}
        </div>
      </div>

      <!-- M12: put this item into the slot of the build open in PoB -->
      <div class="flex items-start gap-2">
        <button
          class="shrink-0 rounded bg-gray-700 px-2 hover:bg-gray-600 disabled:opacity-50"
          :disabled="replaceState?.tone === 'pending'"
          data-testid="replace-in-pob"
          @click="emit('replace', slot.slot)"
        >
          替换进 PoB（{{ slot.label }}）
        </button>
        <span
          v-if="replaceState"
          class="text-xs"
          :class="{
            'text-gray-400': replaceState.tone === 'pending',
            'text-green-400': replaceState.tone === 'ok',
            'text-red-400': replaceState.tone === 'error',
          }"
          >{{ replaceState.message }}</span
        >
      </div>

      <table class="w-full">
        <tbody>
          <tr>
            <td class="pr-2 text-gray-400">DPS</td>
            <td class="text-right">{{ num(slot.dps.after) }}</td>
            <td class="pl-2 text-right" :class="trendClass(dpsTrend)">
              {{ arrow(dpsTrend) }} {{ signed(slot.dps.absolute) }}
              <template v-if="slot.dps.percent !== null"
                >（{{ slot.dps.percent > 0 ? "+" : ""
                }}{{ slot.dps.percent.toFixed(1) }}%）</template
              >
            </td>
          </tr>
          <tr v-for="m of METRICS" :key="m.key">
            <td class="pr-2 text-gray-400">{{ m.label }}</td>
            <td class="text-right">{{ num(after(m.key)) }}</td>
            <td
              class="pl-2 text-right"
              :class="trendClass(trend(slot.delta[m.key]))"
            >
              {{ arrow(trend(slot.delta[m.key])) }}
              {{ signed(slot.delta[m.key]) }}
            </td>
          </tr>
          <tr v-for="r of resists" :key="r.label">
            <td class="pr-2 text-gray-400">{{ r.label }}</td>
            <td class="text-right">
              {{ r.value }}%<span class="text-gray-500"> / {{ r.max }}%</span>
            </td>
            <td class="pl-2 text-right" :class="trendClass(trend(r.change))">
              {{ arrow(trend(r.change)) }} {{ signed(r.change) }}
              <span v-if="r.overcap > 0" class="text-gray-400"
                >（溢出 {{ r.overcap }}）</span
              >
            </td>
          </tr>
        </tbody>
      </table>

      <div>
        <span class="text-gray-400">属性需求：</span>
        <span v-if="!gaps.some((g) => g.after > 0)" class="text-gray-300"
          >满足<template v-if="gaps.some((g) => g.before > 0)">
            <span class="text-green-400">▲ 补齐了原有缺口</span></template
          ></span
        >
        <span
          v-for="g of gaps.filter((g) => g.after > 0 || g.before > 0)"
          :key="g.label"
          class="mr-2"
          :class="trendClass(trend(g.before - g.after))"
        >
          {{ g.label }}缺 {{ g.after
          }}<template v-if="g.after !== g.before"
            >（{{ arrow(trend(g.before - g.after)) }}
            {{ signed(g.after - g.before) }}）</template
          >
        </span>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  type EvalSlot,
  type Trend,
  num,
  signed,
  trend,
  priceText,
} from "./eval-result";
import {
  type Entry,
  type EntryValue,
  MIN_PRICE_DIVINES,
  currencyName,
  entrySlot,
  gainText,
  showsValue,
  takesTypedPrice,
} from "./price-value";
import PriceInput from "./PriceInput.vue";

const props = defineProps<{
  entry: Entry;
  value: EntryValue;
  // Base currency of the value line.
  base: string;
  realm: string;
  // Why the price cannot be converted (value.inBase not ok).
  missingRate: string;
  // Source of the Tencent rates (M08), "" on the international server.
  rateNote?: string;
}>();

const emit = defineEmits<{
  (
    e: "update:slot" | "update:amountText" | "update:currency" | "replace",
    value: string,
  ): void;
}>();

const METRICS = [
  { key: "TotalEHP", label: "有效生命" },
  { key: "Life", label: "生命" },
  { key: "EnergyShield", label: "能量护盾" },
  { key: "Mana", label: "魔力" },
] as const;

const result = computed(() => props.entry.result);
const showUnrecognized = ref(false);
watch(
  () => props.entry.result,
  () => {
    showUnrecognized.value = false;
  },
);

const slot = computed<EvalSlot | undefined>(() => entrySlot(props.entry));
// The replace outcome belongs to the slot it was for.
const replaceState = computed(() =>
  props.entry.replace?.slot === slot.value?.slot
    ? props.entry.replace
    : undefined,
);
const slotTabs = computed(() => result.value.slots.length > 1);
const unrecognized = computed(() => result.value.item.unrecognized ?? []);
const resists = computed(() => Object.values(slot.value!.resists));
const gaps = computed(() => Object.values(slot.value!.attribute_gaps));
const dpsTrend = computed(() => dpsTrendOf(slot.value!));
// Same verdict as the summary: DPS first, then effective life.
const slotTrend = computed<Trend>(() =>
  dpsTrend.value !== "same"
    ? dpsTrend.value
    : trend(slot.value!.delta.TotalEHP),
);

const nameClass = computed(() => {
  switch (result.value.item.rarity) {
    case "Unique":
      return "text-unique";
    case "Rare":
      return "text-rare";
    case "Magic":
      return "text-magic";
    default:
      return "text-normal";
  }
});

function after(key: string): number {
  return slot.value!.metrics[key] as number;
}

// DPS changes that round to 0.0% count as unchanged, like the summary.
function dpsTrendOf(s: EvalSlot): Trend {
  return s.dps.percent !== null
    ? trend(s.dps.percent * 10)
    : trend(s.dps.absolute);
}

function dpsBrief(s: EvalSlot): string {
  if (s.dps.percent !== null) {
    return `${s.dps.percent > 0 ? "+" : ""}${s.dps.percent.toFixed(1)}%`;
  }
  return signed(s.dps.absolute);
}

function gainClass(value: number | null): string {
  return value === null ? "text-gray-500" : "text-green-400";
}

function amountLabel(value: number): string {
  return Math.abs(value) >= 100
    ? value.toFixed(0)
    : String(Number(value.toPrecision(3)));
}

function arrow(t: Trend): string {
  return t === "up" ? "▲" : t === "down" ? "▼" : "";
}

function trendClass(t: Trend): string {
  return t === "up"
    ? "text-green-400"
    : t === "down"
      ? "text-red-400"
      : "text-gray-400";
}
</script>
