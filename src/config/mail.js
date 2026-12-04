import nodemailer from 'nodemailer';
import { promises as fs } from 'fs';
import path from 'path';

const {
  SMTP_HOST: RAW_SMTP_HOST = '',
  SMTP_PORT: RAW_SMTP_PORT = '',
  SMTP_SECURE: RAW_SMTP_SECURE = '',
  SMTP_USER: RAW_SMTP_USER = '',
  SMTP_PASS: RAW_SMTP_PASS = '',
  SMTP_FROM_EMAIL: RAW_SMTP_FROM_EMAIL = '',
  SMTP_FROM_NAME: RAW_SMTP_FROM_NAME = '',
  SMTP_TO: RAW_SMTP_TO = '',
} = process.env;

const SMTP_HOST = RAW_SMTP_HOST.trim();
const SMTP_PORT = Number(RAW_SMTP_PORT) || 587;
const SMTP_SECURE = RAW_SMTP_SECURE.trim()
  ? RAW_SMTP_SECURE.trim().toLowerCase() === 'true'
  : SMTP_PORT === 465;
const SMTP_USER = RAW_SMTP_USER.trim();
const SMTP_PASS = RAW_SMTP_PASS.trim();
const SMTP_FROM_EMAIL = RAW_SMTP_FROM_EMAIL.trim();
const SMTP_FROM_NAME = RAW_SMTP_FROM_NAME.trim();
const SMTP_TO = RAW_SMTP_TO.trim();

let transporter = null;

function getTransporter() {
  if (!transporter && SMTP_HOST && SMTP_USER && SMTP_PASS) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
  }
  return transporter;
}

export function isMailConfigured() {
  return Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS && SMTP_FROM_EMAIL);
}

async function normalizeAttachments(list = []) {
  if (!Array.isArray(list) || !list.length) return [];
  const attachments = await Promise.all(
    list.map(async (item) => {
      if (!item) return null;
      const filename = item.filename || 'attachment';
      if (item.content && Buffer.isBuffer(item.content)) {
        return {
          filename,
          content: item.content,
          ...(item.cid ? { cid: item.cid } : {}),
          ...(item.contentType ? { contentType: item.contentType } : {}),
        };
      }
      if (!item.path) return null;
      try {
        await fs.access(item.path);
        return {
          filename: filename || path.basename(item.path),
          path: item.path,
          ...(item.cid ? { cid: item.cid } : {}),
          ...(item.contentType ? { contentType: item.contentType } : {}),
        };
      } catch {
        return null;
      }
    }),
  );
  return attachments.filter(Boolean);
}

/**
 * Sends transactional or notification email via configured SMTP relay.
 * Supports explicit `to` recipient (e.g., password resets) or falls back to SMTP_TO.
 */
export async function sendMail({ to, subject, text, html, replyTo, attachments }) {
  if (!isMailConfigured()) {
    console.warn('[Mail] SMTP not configured; skipping email:', subject);
    return { sent: false, reason: 'not_configured' };
  }

  const smtp = getTransporter();
  if (!smtp) {
    return { sent: false, reason: 'transporter_unavailable' };
  }

  const rawRecipients = to || SMTP_TO || SMTP_FROM_EMAIL;
  const toList = rawRecipients
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');

  if (!toList) {
    return { sent: false, reason: 'no_recipients' };
  }

  try {
    const normalizedAttachments = await normalizeAttachments(attachments);
    const info = await smtp.sendMail({
      from: SMTP_FROM_NAME ? `${SMTP_FROM_NAME} <${SMTP_FROM_EMAIL}>` : SMTP_FROM_EMAIL,
      to: toList,
      subject,
      text,
      html,
      replyTo,
      attachments: normalizedAttachments.length ? normalizedAttachments : undefined,
    });
    return { sent: true, messageId: info?.messageId };
  } catch (err) {
    console.error('[Mail] Send failed:', err?.message || err);
    return { sent: false, reason: err?.message || 'send_error' };
  }
}

export default sendMail;
