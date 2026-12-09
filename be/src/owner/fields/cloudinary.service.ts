import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';

export interface UploadedFieldImage {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

interface CloudinaryUploadResult {
  secure_url: string;
  public_id: string;
}

@Injectable()
export class CloudinaryService {
  constructor(private readonly config: ConfigService) {}

  async uploadFieldImage(file: UploadedFieldImage) {
    return this.uploadImage(file, 'sport-ground/fields');
  }

  async uploadImage(file: UploadedFieldImage, folder: string) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.mimetype)) {
      throw new UnsupportedMediaTypeException('Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP');
    }
    const credentials = this.credentials();
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = this.sign({ folder, timestamp }, credentials.apiSecret);
    const body = new FormData();
    body.append('file', new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), file.originalname);
    body.append('api_key', credentials.apiKey);
    body.append('timestamp', timestamp);
    body.append('folder', folder);
    body.append('signature', signature);

    let response: Response;
    try {
      response = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(credentials.cloudName)}/image/upload`,
        { method: 'POST', body },
      );
    } catch {
      throw new ServiceUnavailableException('Không thể kết nối dịch vụ lưu ảnh');
    }
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok || !isUploadResult(result)) {
      throw new BadGatewayException('Dịch vụ ảnh không nhận được tệp tải lên');
    }
    return { imageUrl: result.secure_url, publicId: result.public_id };
  }

  async deleteImage(publicId: string) {
    const credentials = this.credentials();
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = this.sign({ public_id: publicId, timestamp }, credentials.apiSecret);
    const body = new FormData();
    body.append('api_key', credentials.apiKey);
    body.append('timestamp', timestamp);
    body.append('public_id', publicId);
    body.append('signature', signature);
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(credentials.cloudName)}/image/destroy`,
      { method: 'POST', body },
    );
    if (!response.ok) throw new Error('Cloudinary image cleanup failed');
  }

  private credentials() {
    // Environment values copied from deployment dashboards often contain
    // accidental spaces; never include those in Cloudinary's signed request.
    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME')?.trim();
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY')?.trim();
    const apiSecret = this.config.get<string>('CLOUDINARY_API_SECRET')?.trim();
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình Cloudinary. Hãy đặt CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY và CLOUDINARY_API_SECRET trong môi trường backend rồi khởi động lại API.',
      );
    }
    return { cloudName, apiKey, apiSecret };
  }

  private sign(parameters: Record<string, string>, apiSecret: string) {
    const canonical = Object.entries(parameters)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, value]) => `${key}=${value}`)
      .join('&');
    return createHash('sha1').update(`${canonical}${apiSecret}`).digest('hex');
  }
}

function isUploadResult(value: unknown): value is CloudinaryUploadResult {
  if (typeof value !== 'object' || value === null) return false;
  return 'secure_url' in value && typeof value.secure_url === 'string' &&
    'public_id' in value && typeof value.public_id === 'string';
}
