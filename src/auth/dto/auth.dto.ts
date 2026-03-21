import { IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  username!: string;
}

export class LoginDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  username!: string;
}
