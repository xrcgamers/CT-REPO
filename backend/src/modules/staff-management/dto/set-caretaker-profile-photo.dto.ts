
import { IsUrl, MaxLength } from 'class-validator';
export class SetCaretakerProfilePhotoDto {
  @IsUrl({ require_protocol: true })
  @MaxLength(2000)
  profilePhoto!: string;
}
