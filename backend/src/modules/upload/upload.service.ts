import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);

  constructor(private configService: ConfigService) {}

  async uploadFile(file: any, folder: string): Promise<any> {
    this.logger.log(`File would be uploaded to ${folder}`);
    return {
      url: 'https://example.com/file.jpg',
      key: 'file-key',
    };
  }
}