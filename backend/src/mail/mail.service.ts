import { Injectable, Logger } from '@nestjs/common';
import { CreatorRequestStatus } from '@prisma/client';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private isEthereal = false;

  private async getTransporter(): Promise<nodemailer.Transporter> {
    if (this.transporter) {
      return this.transporter;
    }

    const host = process.env.SMTP_HOST;
    const port = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    if (host && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      return this.transporter;
    }

    if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID) {
      this.transporter = nodemailer.createTransport({ jsonTransport: true });
      return this.transporter;
    }

    try {
      const testAccount = await nodemailer.createTestAccount();
      this.isEthereal = true;
      this.transporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: { user: testAccount.user, pass: testAccount.pass },
      });
      this.logger.log(`Ethereal test mail account ready: ${testAccount.user}`);
    } catch {
      this.logger.warn(
        'Could not create Ethereal account; falling back to JSON mail transport',
      );
      this.transporter = nodemailer.createTransport({ jsonTransport: true });
    }

    return this.transporter;
  }

  private async send(options: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }) {
    try {
      const transporter = await this.getTransporter();
      const from = process.env.MAIL_FROM || 'BeatForge <no-reply@beatforge.local>';
      const info = await transporter.sendMail({ from, ...options });
      if (this.isEthereal) {
        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) {
          this.logger.log(`Email preview URL (${options.subject}): ${previewUrl}`);
        }
      }
    } catch (error) {
      this.logger.error(`Failed to send email to ${options.to}`, error);
    }
  }

  async sendWelcomeEmail(email: string, username: string): Promise<void> {
    await this.send({
      to: email,
      subject: 'Welcome to BeatForge (Rhythm Ensemble)',
      text: `Hello ${username},\n\nWelcome to BeatForge! Start playing solo charts, create beatmaps, or form a live multi-part band.\n\nThe BeatForge Team`,
      html: `<h2>Welcome to BeatForge, ${username}!</h2><p>Start playing solo charts, author beatmaps, or form a live multi-part band.</p>`,
    });
  }

  async sendCreatorStatusEmail(
    email: string,
    username: string,
    status: CreatorRequestStatus,
    adminNote?: string | null,
  ): Promise<void> {
    const noteText = adminNote ? `\n\nAdmin Note: ${adminNote}` : '';
    await this.send({
      to: email,
      subject: `BeatForge Creator Application ${status}`,
      text: `Hello ${username},\n\nYour Verified Creator application status has been updated to: ${status}.${noteText}\n\nThe BeatForge Team`,
      html: `<h2>Creator Application: ${status}</h2><p>Hello ${username}, your Verified Creator request is now <strong>${status}</strong>.</p>${adminNote ? `<p>Note: ${adminNote}</p>` : ''}`,
    });
  }

  async sendBandRoomInviteEmail(
    toEmail: string,
    inviterUsername: string,
    roomCode: string,
    songTitle: string,
    difficulty: string,
  ): Promise<void> {
    await this.send({
      to: toEmail,
      subject: `${inviterUsername} invited you to a BeatForge Band Room (${roomCode})`,
      text: `${inviterUsername} invited you to jam on "${songTitle}" (${difficulty})!\n\nRoom Code: ${roomCode}\n\nJoin in BeatForge Band Mode.`,
      html: `<h2>Band Room Invitation</h2><p><strong>${inviterUsername}</strong> invited you to play <strong>${songTitle}</strong> (${difficulty}).</p><p>Room Code: <code>${roomCode}</code></p>`,
    });
  }
}
