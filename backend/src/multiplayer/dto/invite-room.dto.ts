import { IsEmail } from 'class-validator';

export class InviteRoomDto {
  @IsEmail()
  email: string;
}
