export type Locale = "en" | "ar";

export function parseLocale(raw: string | undefined): Locale {
  const normalized = (raw ?? "en").trim().toLowerCase() || "en";
  if (normalized === "en" || normalized === "ar") {
    return normalized;
  }
  throw new Error(`Invalid LOCALE ${JSON.stringify(raw)}. Use "en" or "ar".`);
}

export interface Messages {
  onlineAlert: (userHtml: string, timeHtml: string) => string;
  offlineAlert: (userHtml: string, timeHtml: string, durationHtml?: string) => string;
  mutualOnlineAlert: (usersHtml: string, timeHtml: string) => string;
  startupHeader: string;
  dailySummaryHeader: (dateKeyHtml: string) => string;
  dailySummaryEmpty: string;
  dailySummaryLine: (
    userHtml: string,
    sessionsCount: number,
    totalDurationHtml: string,
    lastSeenHtml: string
  ) => string;
  testAlert: string;
}

const EN_MESSAGES: Messages = {
  onlineAlert: (userHtml, timeHtml) =>
    `🟢 ${userHtml} is now <b>online</b>\n🕒 ${timeHtml}`,
  offlineAlert: (userHtml, timeHtml, durationHtml) =>
    `⚪ ${userHtml} went <b>offline</b>\n🕒 ${timeHtml}` +
    (durationHtml ? `\n⏱ Online for: <code>${durationHtml}</code>` : ""),
  mutualOnlineAlert: (usersHtml, timeHtml) =>
    `🤝 <b>Mutual online alert:</b> ${usersHtml} are online at the same time!\n🕒 ${timeHtml}`,
  startupHeader: "🚀 <b>Telegram Online Notifier started</b>",
  dailySummaryHeader: (dateKeyHtml) =>
    `📊 <b>Daily Presence Summary (${dateKeyHtml})</b>`,
  dailySummaryEmpty: "No online activity recorded today.",
  dailySummaryLine: (userHtml, sessionsCount, totalDurationHtml, lastSeenHtml) =>
    `• ${userHtml}\n` +
    `  Sessions: <code>${sessionsCount}</code> | Total: <code>${totalDurationHtml}</code>\n` +
    `  Last activity: <code>${lastSeenHtml}</code>`,
  testAlert:
    "✅ <b>tg-online-notifier test alert</b>\nYour notification delivery is working properly.",
};

const AR_MESSAGES: Messages = {
  onlineAlert: (userHtml, timeHtml) =>
    `🟢 ${userHtml} أصبح <b>متصلاً الآن (أونلاين)</b>\n🕒 ${timeHtml}`,
  offlineAlert: (userHtml, timeHtml, durationHtml) =>
    `⚪ ${userHtml} أصبح <b>غير متصل (أوفلاين)</b>\n🕒 ${timeHtml}` +
    (durationHtml ? `\n⏱ مدة التواجد: <code>${durationHtml}</code>` : ""),
  mutualOnlineAlert: (usersHtml, timeHtml) =>
    `🤝 <b>تنبيه تواجد مشترك:</b> ${usersHtml} متصلون الآن في نفس الوقت!\n🕒 ${timeHtml}`,
  startupHeader: "🚀 <b>تم تشغيل مُنبّه الأونلاين على تليجرام</b>",
  dailySummaryHeader: (dateKeyHtml) =>
    `📊 <b>الملخص اليومي للتواجد (${dateKeyHtml})</b>`,
  dailySummaryEmpty: "لم يتم تسجيل أي نشاط أونلاين اليوم.",
  dailySummaryLine: (userHtml, sessionsCount, totalDurationHtml, lastSeenHtml) =>
    `• ${userHtml}\n` +
    `  عدد المرات: <code>${sessionsCount}</code> | الإجمالي: <code>${totalDurationHtml}</code>\n` +
    `  آخر نشاط: <code>${lastSeenHtml}</code>`,
  testAlert:
    "✅ <b>رسالة تجربة من tg-online-notifier</b>\nنظام التنبيهات يعمل بنجاح.",
};

export function getMessages(locale: Locale): Messages {
  return locale === "ar" ? AR_MESSAGES : EN_MESSAGES;
}
