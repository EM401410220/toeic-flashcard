import { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  ChevronDown,
  CloudDownload,
  CloudUpload,
  Copy,
  Mail,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { GmailSyncConfig } from '../types/vocab';
import {
  GOOGLE_APPS_SCRIPT_CODE,
  buildGoogleCalendarReminderUrl,
  formatLastSyncedAt,
  isValidGmailAddress,
  isValidSyncEndpointUrl,
} from '../utils/gmailSync';

export interface GmailSyncModalProps {
  isOpen: boolean;
  config: GmailSyncConfig;
  isSyncing: boolean;
  dueCount: number;
  learnedCount: number;
  onClose: () => void;
  onSaveConfig: (nextConfig: GmailSyncConfig) => void;
  onPushNow: (draftConfig: GmailSyncConfig) => Promise<string>;
  onPullNow: (draftConfig: GmailSyncConfig) => Promise<string>;
  onSendTestEmail: (draftConfig: GmailSyncConfig) => Promise<string>;
}

export function GmailSyncModal({
  isOpen,
  config,
  isSyncing,
  dueCount,
  learnedCount,
  onClose,
  onSaveConfig,
  onPushNow,
  onPullNow,
  onSendTestEmail,
}: GmailSyncModalProps) {
  const [draft, setDraft] = useState<GmailSyncConfig>(config);
  const [copiedScript, setCopiedScript] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(config);
      setFeedback(null);
      setCopiedScript(false);
    }
  }, [isOpen, config]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const emailTrimmed = draft.email.trim();
  const emailValid = isValidGmailAddress(emailTrimmed);
  const urlTrimmed = draft.webappUrl.trim();
  const urlValid = isValidSyncEndpointUrl(urlTrimmed);
  const canRunCloud = emailValid && urlValid && !isSyncing;

  const calendarUrl = buildGoogleCalendarReminderUrl({
    email: emailTrimmed,
    reminderTime: draft.reminderTime,
    timezone: draft.timezone,
    dueCount,
    learnedCount,
  });

  const handleToggleBrowserNotify = async () => {
    const nextValue = !draft.browserNotifyEnabled;
    if (
      nextValue &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      try {
        const perm = await Notification.requestPermission();
        if (perm === 'denied') {
          setFeedback({
            tone: 'err',
            text: 'Trình duyệt đang chặn quyền thông báo. Bạn vẫn nhận được nhắc qua Gmail & Calendar.',
          });
          return;
        }
      } catch {
        // Ignore browser permission prompt error in unsupported environments
      }
    }
    setDraft((prev) => ({ ...prev, browserNotifyEnabled: nextValue }));
  };

  const handleCopyScript = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      }
      setCopiedScript(true);
      setFeedback({
        tone: 'ok',
        text: 'Đã sao chép mã Google Apps Script vào bộ nhớ tạm.',
      });
      window.setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      setFeedback({
        tone: 'err',
        text: 'Không thể tự động sao chép. Hãy sao chép từ file scripts/google_apps_script_backend.gs.',
      });
    }
  };

  const handleSave = () => {
    if (emailTrimmed.length > 0 && !emailValid) {
      setFeedback({
        tone: 'err',
        text: 'Địa chỉ Gmail chưa đúng định dạng (ví dụ: ban@gmail.com).',
      });
      return;
    }
    if (urlTrimmed.length > 0 && !urlValid) {
      setFeedback({
        tone: 'err',
        text: 'URL Web App cần bắt đầu bằng https:// (ví dụ URL /exec của Google Apps Script).',
      });
      return;
    }
    const normalized: GmailSyncConfig = {
      ...draft,
      email: emailTrimmed.toLowerCase(),
      webappUrl: urlTrimmed,
    };
    onSaveConfig(normalized);
    onClose();
  };

  const runCloudTask = async (
    task: (cfg: GmailSyncConfig) => Promise<string>,
  ) => {
    if (!emailValid) {
      setFeedback({
        tone: 'err',
        text: 'Vui lòng nhập địa chỉ Gmail hợp lệ trước.',
      });
      return;
    }
    if (!urlValid) {
      setFeedback({
        tone: 'err',
        text: 'Vui lòng dán Google Apps Script Web App URL (/exec) để đồng bộ đám mây hoặc gửi email tự động.',
      });
      setGuideOpen(true);
      return;
    }
    setFeedback(null);
    const normalized: GmailSyncConfig = {
      ...draft,
      email: emailTrimmed.toLowerCase(),
      webappUrl: urlTrimmed,
    };
    try {
      const msg = await task(normalized);
      setDraft((prev) => ({
        ...prev,
        email: normalized.email,
        webappUrl: normalized.webappUrl,
        lastSyncedAt: Date.now(),
      }));
      setFeedback({ tone: 'ok', text: msg });
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Thao tác đồng bộ thất bại.',
      });
    }
  };

  return (
    <div
      data-testid="gmail-sync-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-scrim p-3 backdrop-blur-[2px] sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gmail-sync-modal-title"
        className="animate-modal-panel surface-card max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-bg p-5 text-ink shadow-xl sm:p-6"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-muted">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Gmail Sync & Daily Reminder</span>
            </div>
            <h2
              id="gmail-sync-modal-title"
              className="mt-1 text-base font-bold tracking-tight text-ink sm:text-lg"
            >
              Lưu tiến trình & Nhắc học mỗi ngày
            </h2>
          </div>

          <button
            type="button"
            aria-label="Đóng hộp thoại Gmail"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface text-muted transition-colors duration-150 hover:border-accent hover:bg-surface-alt hover:text-ink"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Inline Feedback Banner */}
        {feedback ? (
          <div
            role="alert"
            data-testid="gmail-modal-feedback"
            className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
              feedback.tone === 'ok'
                ? 'border-success/40 bg-success-bg text-success'
                : 'border-danger/40 bg-danger-bg text-danger'
            }`}
          >
            {feedback.text}
          </div>
        ) : null}

        {/* Section 1: Gmail & Daily Reminder Schedule */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
        >
          <div className="mt-4 space-y-3.5 rounded-xl border border-line bg-surface p-4">
            <div>
              <label
                htmlFor="gmail-sync-email"
                className="block text-xs font-semibold text-ink"
              >
                Địa chỉ Gmail của bạn
              </label>
              <input
                id="gmail-sync-email"
                type="email"
                autoComplete="email"
                value={draft.email}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, email: e.target.value }))
                }
                placeholder="ban@gmail.com"
                className="mt-1.5 h-11 w-full rounded-xl border border-border-ui bg-bg px-3.5 text-sm text-ink transition-colors duration-150 placeholder:text-muted focus:border-accent"
              />
              {emailTrimmed.length > 0 && !emailValid ? (
                <p className="mt-1 text-[11px] text-danger">
                  Vui lòng nhập đúng định dạng email (ví dụ: ban@gmail.com).
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">
                  Nhắc học mỗi ngày vào khung giờ cố định
                </p>
                <p className="text-[11px] text-muted">
                  Múi giờ: <span className="font-mono">{draft.timezone}</span>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="gmail-reminder-time" className="sr-only">
                  Giờ nhắc học mỗi ngày
                </label>
                <input
                  id="gmail-reminder-time"
                  type="time"
                  value={draft.reminderTime}
                  disabled={!draft.reminderEnabled}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      reminderTime: e.target.value,
                    }))
                  }
                  className="h-10 rounded-xl border border-border-ui bg-bg px-2.5 font-mono text-xs font-medium text-ink focus:border-accent disabled:opacity-50"
                />

                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.reminderEnabled}
                  aria-label="Bật nhắc học mỗi ngày"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      reminderEnabled: !prev.reminderEnabled,
                    }))
                  }
                  className={`inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors duration-150 ${
                    draft.reminderEnabled
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-border-ui bg-bg text-muted hover:border-accent hover:bg-surface-alt hover:text-ink'
                  }`}
                >
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{draft.reminderEnabled ? 'Đang bật' : 'Đang tắt'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3">
              <button
                type="button"
                role="switch"
                aria-checked={draft.browserNotifyEnabled}
                onClick={handleToggleBrowserNotify}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 text-left text-xs text-muted transition-colors hover:text-ink"
              >
                <span
                  className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    draft.browserNotifyEnabled
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-border-ui bg-bg'
                  }`}
                >
                  {draft.browserNotifyEnabled ? (
                    <Check
                      className="h-3 w-3"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  ) : null}
                </span>
                <span>Thông báo trình duyệt khi đến giờ mở web</span>
              </button>

              <a
                href={calendarUrl}
                target="_blank"
                rel="noreferrer"
                data-testid="google-calendar-reminder-link"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border-ui bg-bg px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tạo lịch nhắc Gmail / Calendar</span>
              </a>
            </div>
          </div>

          {/* Section 2: Serverless Google Drive Sync & Automated Daily Gmail Trigger */}
          <div className="mt-4 space-y-3.5 rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-ink">
                  Đồng bộ Google Drive & Gửi Gmail tự động 24/7
                </p>
                <p className="text-[11px] text-muted">
                  {formatLastSyncedAt(draft.lastSyncedAt)}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.autoSync}
                onClick={() =>
                  setDraft((prev) => ({ ...prev, autoSync: !prev.autoSync }))
                }
                className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors duration-150 ${
                  draft.autoSync
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-border-ui bg-bg text-muted hover:border-accent hover:bg-surface-alt hover:text-ink'
                }`}
              >
                <span>Tự động lưu</span>
              </button>
            </div>

            <div>
              <label
                htmlFor="gmail-webapp-url"
                className="block text-xs font-medium text-ink"
              >
                Google Apps Script Web App URL
              </label>
              <input
                id="gmail-webapp-url"
                type="url"
                value={draft.webappUrl}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, webappUrl: e.target.value }))
                }
                placeholder="https://script.google.com/macros/s/.../exec"
                className="mt-1 h-11 w-full rounded-xl border border-border-ui bg-bg px-3.5 font-mono text-xs text-ink transition-colors duration-150 placeholder:text-muted focus:border-accent"
              />
            </div>

            <div>
              <label
                htmlFor="gmail-sync-passcode"
                className="inline-flex items-center gap-1 text-xs font-medium text-ink"
              >
                <ShieldCheck
                  className="h-3.5 w-3.5 text-muted"
                  aria-hidden="true"
                />
                <span>Mã bảo vệ đồng bộ (Tùy chọn)</span>
              </label>
              <input
                id="gmail-sync-passcode"
                type="password"
                autoComplete="current-password"
                value={draft.syncPasscode}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    syncPasscode: e.target.value,
                  }))
                }
                placeholder="Đặt mã ngắn nếu muốn khóa file tiến trình"
                className="mt-1 h-10 w-full rounded-xl border border-border-ui bg-bg px-3.5 text-xs text-ink transition-colors duration-150 placeholder:text-muted focus:border-accent"
              />
            </div>

            {/* Cloud Action Buttons */}
            <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3">
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => runCloudTask(onPushNow)}
                className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors duration-150 ${
                  canRunCloud
                    ? 'border-accent bg-bg text-ink hover:bg-accent hover:text-accent-ink'
                    : 'border-border-ui bg-bg text-muted hover:border-accent hover:text-ink'
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lưu lên mây</span>
              </button>

              <button
                type="button"
                disabled={isSyncing}
                onClick={() => runCloudTask(onPullNow)}
                className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors duration-150 ${
                  canRunCloud
                    ? 'border-accent bg-bg text-ink hover:bg-accent hover:text-accent-ink'
                    : 'border-border-ui bg-bg text-muted hover:border-accent hover:text-ink'
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tải về máy</span>
              </button>

              <button
                type="button"
                disabled={isSyncing}
                onClick={() => runCloudTask(onSendTestEmail)}
                className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors duration-150 ${
                  canRunCloud
                    ? 'border-accent bg-bg text-ink hover:bg-accent hover:text-accent-ink'
                    : 'border-border-ui bg-bg text-muted hover:border-accent hover:text-ink'
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Gửi thử Gmail</span>
              </button>
            </div>

            {/* Collapsible 1-Minute Setup Guide + Copy Apps Script Button */}
            <div className="border-t border-line/70 pt-2.5">
              <button
                type="button"
                aria-expanded={guideOpen}
                onClick={() => setGuideOpen((prev) => !prev)}
                className="flex min-h-[38px] w-full cursor-pointer items-center justify-between text-left text-xs font-medium text-muted transition-colors hover:text-ink"
              >
                <span>
                  Hướng dẫn 1 phút kết nối Google Drive & gửi Gmail tự động miễn
                  phí
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition-transform ${
                    guideOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {guideOpen ? (
                <div className="mt-2.5 space-y-2.5 rounded-xl border border-line bg-bg p-3.5 text-xs leading-relaxed text-muted">
                  <ol className="list-decimal space-y-1.5 pl-4">
                    <li>
                      Mở{' '}
                      <a
                        href="https://script.google.com/home/start"
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-ink underline underline-offset-2"
                      >
                        script.google.com
                      </a>{' '}
                      bằng Gmail của bạn và bấm <strong>New project</strong>.
                    </li>
                    <li>
                      Bấm nút sao chép mã bên dưới, xóa mã mặc định trong trình
                      soạn thảo rồi dán vào.
                    </li>
                    <li>
                      Chọn <strong>Deploy → New deployment → Web app</strong>,
                      đặt{' '}
                      <span className="font-mono text-ink">Execute as: Me</span>{' '}
                      và{' '}
                      <span className="font-mono text-ink">
                        Who has access: Anyone
                      </span>
                      .
                    </li>
                    <li>
                      Sao chép đường dẫn kết thúc bằng{' '}
                      <span className="font-mono text-ink">/exec</span> dán vào
                      ô URL phía trên rồi bấm <strong>Lưu lên mây</strong>.
                    </li>
                  </ol>

                  <button
                    type="button"
                    data-testid="copy-gas-script-btn"
                    onClick={handleCopyScript}
                    className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-accent bg-surface px-3 py-2 text-xs font-semibold text-ink transition-colors duration-150 hover:bg-accent hover:text-accent-ink"
                  >
                    {copiedScript ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Đã sao chép mã Google Apps Script</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sao chép mã Google Apps Script</span>
                      </>
                    )}
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="mt-5 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-border-ui bg-surface px-4 py-2 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-surface-alt"
            >
              Đóng
            </button>
            <button
              type="submit"
              data-testid="save-gmail-config-btn"
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-accent bg-accent px-5 py-2 text-xs font-semibold text-accent-ink transition-opacity duration-150 hover:opacity-90"
            >
              Lưu cài đặt
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
