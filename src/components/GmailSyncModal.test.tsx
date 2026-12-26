import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_GMAIL_SYNC_CONFIG } from '../utils/gmailSync';
import { GmailSyncModal } from './GmailSyncModal';

describe('GmailSyncModal component', () => {
  it('saves valid Gmail & daily reminder schedule and builds Calendar reminder link', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSaveConfig = vi.fn();

    render(
      <GmailSyncModal
        isOpen={true}
        config={DEFAULT_GMAIL_SYNC_CONFIG}
        isSyncing={false}
        dueCount={8}
        learnedCount={40}
        onClose={onClose}
        onSaveConfig={onSaveConfig}
        onPushNow={vi.fn().mockResolvedValue('Đã lưu')}
        onPullNow={vi.fn().mockResolvedValue('Đã tải')}
        onSendTestEmail={vi.fn().mockResolvedValue('Đã gửi')}
      />,
    );

    const emailInput = screen.getByLabelText('Địa chỉ Gmail của bạn');
    await user.clear(emailInput);
    await user.type(emailInput, 'Toeic900@gmail.com');

    const timeInput = screen.getByLabelText('Giờ nhắc học mỗi ngày');
    fireEvent.change(timeInput, { target: { value: '21:15' } });

    const calLink = screen.getByTestId(
      'google-calendar-reminder-link',
    ) as HTMLAnchorElement;
    expect(calLink.href).toContain('add=toeic900%40gmail.com');
    expect(calLink.href).toContain('RRULE%3AFREQ%3DDAILY');

    await user.click(screen.getByTestId('save-gmail-config-btn'));

    expect(onSaveConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'toeic900@gmail.com',
        reminderTime: '21:15',
        reminderEnabled: true,
      }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('triggers push, pull, test email callbacks and copies Apps Script code', async () => {
    const user = userEvent.setup();
    const onPushNow = vi.fn().mockResolvedValue('Đã lưu lên Google Drive.');
    const onPullNow = vi.fn().mockResolvedValue('Đã tải từ Google Drive.');
    const onSendTestEmail = vi
      .fn()
      .mockResolvedValue('Đã gửi email nhắc thử tới user@gmail.com');

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    render(
      <GmailSyncModal
        isOpen={true}
        config={{
          ...DEFAULT_GMAIL_SYNC_CONFIG,
          email: 'user@gmail.com',
          webappUrl: 'https://script.google.com/macros/s/demo123/exec',
        }}
        isSyncing={false}
        dueCount={5}
        learnedCount={20}
        onClose={vi.fn()}
        onSaveConfig={vi.fn()}
        onPushNow={onPushNow}
        onPullNow={onPullNow}
        onSendTestEmail={onSendTestEmail}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Lưu lên mây/i }));
    expect(onPushNow).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('gmail-modal-feedback')).toHaveTextContent(
      /Đã lưu lên Google Drive/i,
    );

    await user.click(screen.getByRole('button', { name: /Tải về máy/i }));
    expect(onPullNow).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Gửi thử Gmail/i }));
    expect(onSendTestEmail).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('gmail-modal-feedback')).toHaveTextContent(
      /Đã gửi email nhắc thử/i,
    );

    // Expand setup guide and copy Google Apps Script
    await user.click(
      screen.getByRole('button', { name: /Hướng dẫn 1 phút kết nối/i }),
    );
    await user.click(screen.getByTestId('copy-gas-script-btn'));
    expect(writeTextMock).toHaveBeenCalledTimes(1);
  });

  it('closes cleanly when pressing Escape', () => {
    const onClose = vi.fn();
    render(
      <GmailSyncModal
        isOpen={true}
        config={DEFAULT_GMAIL_SYNC_CONFIG}
        isSyncing={false}
        dueCount={0}
        learnedCount={0}
        onClose={onClose}
        onSaveConfig={vi.fn()}
        onPushNow={vi.fn()}
        onPullNow={vi.fn()}
        onSendTestEmail={vi.fn()}
      />,
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
