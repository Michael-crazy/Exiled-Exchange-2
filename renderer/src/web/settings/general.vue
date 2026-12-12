<template>
  <div class="max-w-md p-2">
    <ui-checkbox class="mb-1" v-model="followGame">{{
      t(":follow_game")
    }}</ui-checkbox>
    <div class="mb-4 italic text-gray-500">
      {{ t(":follow_game_hint") }}
    </div>
    <div class="mb-4" v-if="realm === 'pc-tencent'">
      <div class="mb-1 flex-1">{{ t(":language") }}</div>
      <div class="italic text-gray-500">{{ t(":tencent_language_hint") }}</div>
    </div>
    <div class="mb-4" v-else>
      <div class="mb-1 flex-1">{{ t(":language") }}</div>
      <select v-model="language" class="w-24 rounded bg-gray-700 p-1">
        <option value="en">English</option>
        <option value="ru">Русский</option>
        <option value="cmn-Hant">正體中文</option>
        <option value="ko">한국어</option>
        <option value="ja">日本語</option>
        <option value="de">Deutsch</option>
        <option value="es">Español</option>
        <option value="pt">Português (Brasil)</option>
        <option value="fr">Français</option>
        <option value="th">ภาษา</option>
      </select>
    </div>
    <div class="mb-4" v-if="language !== 'en' && realm !== 'pc-tencent'">
      <div class="mb-1 flex-1">{{ t(":preferred_trade_site") }}</div>
      <select v-model="preferredTradeSite" class="w-24 rounded bg-gray-700 p-1">
        <option value="default">{{ tradeUrl }}</option>
        <option value="www">www.pathofexile.com</option>
      </select>
    </div>
    <div class="mb-4" v-if="language === 'cmn-Hant' || realm === 'pc-tencent'">
      <div class="mb-1 flex-1">{{ t("realm") }}</div>
      <div class="flex gap-x-4">
        <ui-radio v-model="realm" value="pc-ggg">{{
          t("realm_intl")
        }}</ui-radio>
        <ui-radio v-model="realm" value="pc-garena">{{
          t("Hotcool")
        }}</ui-radio>
        <ui-radio v-model="realm" value="pc-tencent">{{
          t("realm_tencent")
        }}</ui-radio>
      </div>
    </div>
    <div class="mb-4" v-if="realm === 'pc-tencent'">
      <div class="mb-1 flex-1">{{ t(":tencent_login") }}</div>
      <div class="mb-1 flex gap-x-2">
        <button class="btn" @click="tencentLogin">
          {{ t(":tencent_login_open") }}
        </button>
        <button class="btn" @click="tencentLogout">
          {{ t(":tencent_logout") }}
        </button>
        <button class="btn" @click="tencentRates">
          {{ t(":tencent_rates") }}
        </button>
      </div>
      <div class="italic text-gray-500">
        {{ tencentLoginState || t(":tencent_login_hint") }}
      </div>
    </div>
    <div class="mb-4">
      <div class="mb-1 flex-1">{{ t(":font_size") }}</div>
      <div class="flex gap-1">
        <input
          v-model.number="fontSize"
          class="font-poe block w-16 rounded bg-gray-900 px-1 text-center"
        />
        <span>px</span>
      </div>
    </div>
    <ui-checkbox class="mb-4" v-model="restoreClipboard">{{
      t(":restore_clipboard")
    }}</ui-checkbox>
    <div class="mb-2">
      <div class="mb-1 flex-1">{{ t(":poe_log_file") }}</div>
      <input
        v-model.trim="clientLog"
        class="block w-full rounded bg-gray-900 px-1 font-sans"
        :placeholder="t(':auto_detect')"
      />
    </div>
    <div class="mb-4">
      <div class="mb-1 flex-1">{{ t(":poe_cfg_file") }}</div>
      <input
        v-model.trim="gameConfig"
        class="block w-full rounded bg-gray-900 px-1 font-sans"
        :placeholder="t(':auto_detect')"
      />
    </div>
    <hr class="mx-8 mb-4 border-gray-700" />
    <div class="mb-2">
      <div class="mb-1">{{ t(":overlay_bg") }}</div>
      <div class="flex items-baseline gap-4">
        <input
          v-model="overlayBackground"
          class="font-poe block w-48 rounded bg-gray-900 px-1 text-center"
        />
        <ui-radio v-model="overlayBackground" value="rgba(255, 255, 255, 0)">{{
          t(":overlay_bg_none")
        }}</ui-radio>
      </div>
    </div>
    <ui-checkbox
      class="mb-2"
      v-if="overlayBackground !== 'rgba(255, 255, 255, 0)'"
      v-model="overlayBackgroundClose"
      >{{ t(":overlay_bg_focus_game") }}</ui-checkbox
    >
    <ui-checkbox class="mb-4" v-model="showAttachNotification">{{
      t(":show_overlay_ready")
    }}</ui-checkbox>
    <ui-checkbox class="mb-4" v-model="overlayAlwaysClose">{{
      t(":overlay_always_close")
    }}</ui-checkbox>
    <ui-checkbox class="mb-1" v-model="hideOverlayOnBlur">{{
      t(":hide_overlay_on_blur")
    }}</ui-checkbox>
    <div class="mb-4 italic text-gray-500">
      {{ t(":hide_overlay_on_blur_hint") }}
    </div>
    <div class="mb-4">
      <div class="mb-1 flex-1">
        {{ t(":window_title") }}
        <span class="rounded bg-gray-200 px-1 text-gray-900">{{
          t("Restart required")
        }}</span>
      </div>
      <input
        v-model="windowTitle"
        :placeholder="t(':auto_detect')"
        class="font-poe mb-1 block w-full rounded bg-gray-900 px-1"
      />
    </div>
    <ui-checkbox class="mb-1" v-model="readClientLog">{{
      t(":read_client_log")
    }}</ui-checkbox>
    <div class="mb-4 italic text-gray-500">
      {{ t(":client_log_explain") }}
    </div>
    <div class="mb-4" :class="{ 'rounded bg-slate-800 p-2': enableAlphas }">
      <ui-checkbox class="mb-4" v-model="enableAlphas">{{
        t(":enable_alphas")
      }}</ui-checkbox>
      <ui-checkbox v-model="libraryAlpha" v-if="enableAlphas">{{
        t(":alpha_library")
      }}</ui-checkbox>
      <ui-checkbox v-model="betaCoeAlpha" v-if="enableAlphas">{{
        t(":alpha_beta_coe")
      }}</ui-checkbox>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, computed, ref, watch } from "vue";
import { useI18nNs } from "@/web/i18n";
import UiRadio from "@/web/ui/UiRadio.vue";
import UiCheckbox from "@/web/ui/UiCheckbox.vue";
import { configModelValue, configProp } from "./utils";
import { AppConfig } from "@/web/Config";
import {
  openTencentLogin,
  logoutTencent,
  TENCENT_LOGIN_REQUIRED,
} from "@/web/price-check/trade/tencent";
import { fetchTencentRates } from "@/web/price-check/trade/tencent-rates";
import { useLeagues } from "@/web/background/Leagues";

export default defineComponent({
  name: "settings.general",
  components: { UiRadio, UiCheckbox },
  props: configProp(),
  setup(props) {
    const { t } = useI18nNs("settings");
    const tencentLoginState = ref("");
    const libraryAlpha = ref(
      AppConfig().enableAlphas && AppConfig().alphas.includes("library"),
    );
    watch(
      libraryAlpha,
      (value) => {
        if (value) {
          props.config.alphas.push("library");
        } else {
          props.config.alphas = props.config.alphas.filter(
            (alpha) => alpha !== "library",
          );
        }
      },
      { immediate: true },
    );

    const betaCoeAlpha = ref(
      AppConfig().enableAlphas && AppConfig().alphas.includes("beta-coe"),
    );
    watch(
      betaCoeAlpha,
      (value) => {
        if (value) {
          props.config.alphas.push("beta-coe");
        } else {
          props.config.alphas = props.config.alphas.filter(
            (alpha) => alpha !== "beta-coe",
          );
        }
      },
      { immediate: true },
    );

    return {
      t,
      fontSize: configModelValue(() => props.config, "fontSize"),
      overlayBackgroundClose: configModelValue(
        () => props.config,
        "overlayBackgroundClose",
      ),
      overlayBackground: configModelValue(
        () => props.config,
        "overlayBackground",
      ),
      clientLog: configModelValue(() => props.config, "clientLog"),
      gameConfig: configModelValue(() => props.config, "gameConfig"),
      language: computed<typeof props.config.language>({
        get() {
          return props.config.language;
        },
        set(value) {
          props.config.language = value;
          AppConfig().language = value;
          if (value !== "cmn-Hant") {
            props.config.realm = "pc-ggg";
          }
        },
      }),
      tradeUrl: computed(() => {
        switch (props.config.language) {
          case "en":
            return "www.pathofexile.com";
          case "ru":
            return "ru.pathofexile.com";
          case "cmn-Hant":
            return props.config.realm === "pc-garena"
              ? "pathofexile.tw"
              : "www.pathofexile.com";
          case "ko":
            return "poe.kakaogames.com";
          case "ja":
            return "jp.pathofexile.com";
          case "de":
            return "de.pathofexile.com";
          case "es":
            return "es.pathofexile.com";
          case "pt":
            return "br.pathofexile.com";
          case "fr":
            return "fr.pathofexile.com";
          case "th":
            return "th.pathofexile.com";
        }
      }),
      preferredTradeSite: computed<typeof props.config.preferredTradeSite>({
        get() {
          return props.config.preferredTradeSite;
        },
        set(value) {
          props.config.preferredTradeSite = value;
          AppConfig().preferredTradeSite = value;
        },
      }),

      realm: computed<typeof props.config.realm>({
        get() {
          return props.config.realm;
        },
        set(value) {
          // Tencent parses P05's English translation (see uiLanguage).
          if (value === "pc-tencent") {
            props.config.language = "en";
          } else if (props.config.realm === "pc-tencent") {
            props.config.language = "cmn-Hant";
          }
          props.config.realm = value;
        },
      }),
      tencentLoginState,
      tencentLogin() {
        tencentLoginState.value = "";
        openTencentLogin();
      },
      async tencentLogout() {
        await logoutTencent();
        tencentLoginState.value = t(":tencent_logged_out");
      },
      // Also shows whether the login works: the exchange needs it.
      async tencentRates() {
        const league = useLeagues().selectedId.value;
        if (!league) return;
        tencentLoginState.value = t(":tencent_rates_loading");
        try {
          const rates = await fetchTencentRates(league, ["exalted", "chaos"]);
          tencentLoginState.value = rates.length
            ? t(":tencent_rates_result", [
                league,
                rates
                  .map(
                    (rate) =>
                      `${Math.round(1 / rate.value)} ${t(`:tencent_currency_${rate.currency}`)}`,
                  )
                  .join(" / "),
              ])
            : t(":tencent_rates_none");
        } catch (err) {
          const message = (err as Error).message;
          tencentLoginState.value =
            message === TENCENT_LOGIN_REQUIRED
              ? t(":tencent_login_required")
              : message;
        }
      },
      followGame: configModelValue(() => props.config, "followGame"),
      restoreClipboard: configModelValue(
        () => props.config,
        "restoreClipboard",
      ),
      showAttachNotification: configModelValue(
        () => props.config,
        "showAttachNotification",
      ),
      overlayAlwaysClose: configModelValue(
        () => props.config,
        "overlayAlwaysClose",
      ),
      hideOverlayOnBlur: configModelValue(
        () => props.config,
        "hideOverlayOnBlur",
      ),
      windowTitle: configModelValue(() => props.config, "windowTitle"),
      enableAlphas: configModelValue(() => props.config, "enableAlphas"),
      readClientLog: configModelValue(() => props.config, "readClientLog"),
      libraryAlpha,
      betaCoeAlpha,
    };
  },
});
</script>
