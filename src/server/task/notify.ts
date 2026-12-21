/**
 * 任务桌面通知（best-effort）：Windows Toast / macOS osascript / Linux notify-send。
 * 由组合根注入到 TaskScheduler；失败只记日志，不影响任务收尾。
 */
import { spawn as spawnSubprocess } from '../utils/subprocess';
import type { TaskNotificationHook } from './hooks';

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** 纯函数：按平台生成桌面通知命令；不支持的平台返回 null。 */
export function buildDesktopNotifyCommand(
  platform: NodeJS.Platform,
  title: string,
  body: string,
): string[] | null {
  if (platform === 'win32') {
    const xml = `<toast><visual><binding template="ToastText02"><text id="1">${xmlEscape(title)}</text><text id="2">${xmlEscape(body)}</text></binding></visual></toast>`;
    // 使用 Base64 传递 XML，规避多层引号转义问题。
    const encoded = Buffer.from(xml, 'utf8').toString('base64');
    const ps = [
      '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null 2>&1',
      '[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] > $null 2>&1',
      `$xml = New-Object Windows.Data.Xml.Dom.XmlDocument`,
      `$xml.LoadXml([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encoded}')))`,
      '$toast = New-Object Windows.UI.Notifications.ToastNotification $xml',
      `[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('ZhiShi').Show($toast)`,
    ].join('; ');
    return ['powershell', '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps];
  }
  if (platform === 'darwin') {
    const esc = (s: string): string => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return ['osascript', '-e', `display notification "${esc(body)}" with title "${esc(title)}"`];
  }
  if (platform === 'linux') {
    return ['notify-send', title, body];
  }
  return null;
}

export async function showDesktopNotification(title: string, body: string): Promise<boolean> {
  const argv = buildDesktopNotifyCommand(process.platform, title, body);
  if (!argv) return false;
  try {
    const proc = spawnSubprocess(argv, {
      stdin: 'ignore',
      stdout: 'ignore',
      stderr: 'ignore',
      windowsHide: true,
    });
    proc.unref();
    const timer = setTimeout(() => {
      try { proc.kill(); } catch { /* ignore */ }
    }, 5_000);
    timer.unref?.();
    const code = await Promise.race([
      proc.exited,
      new Promise<number>((resolve) => setTimeout(() => resolve(-1), 4_000)),
    ]);
    clearTimeout(timer);
    return code === 0;
  } catch {
    return false;
  }
}

/** 供组合根注入的 TaskNotificationHook 实现。 */
export const desktopTaskNotifier: TaskNotificationHook = async (task, event, detail) => {
  const eventLabel =
    event === 'done' ? '已完成' : event === 'blocked' ? '已阻塞' : '命中结束条件';
  const title = `ZhiShi · 任务${eventLabel}`;
  const body = `${task.name}${detail ? `：${detail}` : ''}`;
  await showDesktopNotification(title, body.slice(0, 200));
};
