import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';

@Injectable()
export class OtpMailer {
  private readonly logger = new Logger(OtpMailer.name);
  private readonly transport?: Transporter;
  private readonly from?: string;
  private readonly isDev: boolean;
  constructor(config: ConfigService) {
    this.isDev = config.get('NODE_ENV') === 'development';
    const user = config.get<string>('SMTP_MAIL');
    const pass = config.get<string>('SMTP_PASSWORD');
    if (!user || !pass) {
      if (config.get('NODE_ENV') === 'production')
        throw Error('SMTP_MAIL and SMTP_PASSWORD are required');
      return;
    }
    this.from = user;
    const port = config.getOrThrow<number>('SMTP_PORT');
    // Explicit host and port keep the Gmail preset from overriding STARTTLS on 587.
    this.transport = createTransport({
      host: config.getOrThrow<string>('SMTP_HOST'),
      port,
      secure: port === 465,
      requireTLS: true,
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
  }
  async send(to: string, code: string) {
    if (!this.transport || !this.from) {
      if (this.isDev) {
        this.logger.warn(
          `[DEV OTP] ${to} -> ${code} (SMTP chưa cấu hình, chỉ dùng ở local development)`,
        );
        return;
      }
      throw new ServiceUnavailableException('Email delivery unavailable');
    }
    try {
      await this.transport.sendMail({
        from: { name: 'PHY', address: this.from },
        to: { name: '', address: to },
        subject: 'Xác nhận đăng nhập PHY',
        text:
          'Mã đăng nhập của bạn là ' +
          code +
          '. Mã có hiệu lực trong 5 phút. Không chia sẻ mã. Nếu bạn không yêu cầu đăng nhập, hãy đổi mật khẩu.',
      });
    } catch {
      throw new ServiceUnavailableException('Email delivery unavailable');
    }
  }
}
