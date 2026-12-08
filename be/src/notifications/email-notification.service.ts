import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class EmailNotificationService {
  private readonly logger = new Logger(EmailNotificationService.name);
  private missingConfigWarningShown = false;

  constructor(private readonly config: ConfigService) {}

  async send(to: string, subject: string, text: string): Promise<boolean> {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('EMAIL_FROM');
    if (!apiKey || !from) {
      if (!this.missingConfigWarningShown) {
        this.logger.warn(
          'Email is disabled. Configure RESEND_API_KEY and EMAIL_FROM to enable it.',
        );
        this.missingConfigWarningShown = true;
      }
      return false;
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [to], subject, text }),
      });
      if (!response.ok) {
        this.logger.error(
          `Email provider rejected a notification (HTTP ${response.status}).`,
        );
        return false;
      }
      return true;
    } catch (error) {
      this.logger.error(
        'Email provider request failed.',
        error instanceof Error ? error.stack : undefined,
      );
      return false;
    }
  }
}
